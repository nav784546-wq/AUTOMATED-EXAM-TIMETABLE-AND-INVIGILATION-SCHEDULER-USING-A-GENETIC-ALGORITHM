"""
Streamlit Community Cloud & local Streamlit entry point for ExamGrid.

Deployment modes (auto-detected in order):
1. Hosted App Embed: Uses EXAMGRID_APP_URL / APP_URL (from Streamlit secrets or env)
   to render the deployed full-stack ExamGrid web application in an iframe.
2. Bundled React Component: Uses prebuilt `streamlit_dist/index.html` (or builds it
   via `npm run build:streamlit` if Node 20+ and npm are available) via
   `st.components.v1.declare_component`.
3. Native Python Console (Fallback): Runs ExamGrid's SQLite database and Python
   Genetic Algorithm scheduler (`backend/services/genetic_algorithm.py`) directly inside
   Streamlit, including Sunday holiday exclusion and CSV export.
"""

from __future__ import annotations

import csv
from datetime import timedelta
import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Any, Dict, List, Mapping, Optional

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.database import get_connection, init_db  # noqa: E402
from backend.services.exam_date_validation import (  # noqa: E402
    format_display_date,
    get_weekday_name,
    is_sunday_date,
    parse_exam_date,
)
from backend.services.genetic_algorithm import DEFAULT_DATES, run_genetic_algorithm  # noqa: E402

STREAMLIT_DIST_DIR = ROOT_DIR / "streamlit_dist"
SUNDAY_HOLIDAY_LABEL = "HOLIDAY – SUNDAY"
_PLACEHOLDER_URLS = {"", "MY_APP_URL", "YOUR_DEPLOYED_APP_URL"}


def resolve_hosted_app_url(
    secrets: Optional[Mapping[str, Any]] = None,
    environ: Optional[Mapping[str, str]] = None,
) -> str:
    """Return a valid hosted ExamGrid URL from Streamlit secrets or environment variables."""
    env_map = environ if environ is not None else os.environ
    for source in (secrets, env_map):
        if not source:
            continue
        for key in ("EXAMGRID_APP_URL", "APP_URL"):
            try:
                raw = source.get(key)  # type: ignore[union-attr]
            except Exception:
                raw = None
            val = str(raw or "").strip()
            if not val or val in _PLACEHOLDER_URLS:
                continue
            if val.startswith(("http://", "https://")):
                return val
    return ""


def find_prebuilt_dist_dir(root_dir: Path = ROOT_DIR) -> Optional[Path]:
    """Locate a Streamlit-compatible relative-base React build (`streamlit_dist`)."""
    candidate = root_dir / "streamlit_dist"
    if (candidate / "index.html").is_file():
        return candidate
    return None


def _node_major_version(node_bin: str) -> int:
    try:
        out = subprocess.check_output([node_bin, "--version"], text=True, timeout=5).strip()
        return int(out.lstrip("v").split(".")[0])
    except Exception:
        return 0


def try_build_streamlit_dist(root_dir: Path = ROOT_DIR) -> Optional[Path]:
    """Build `streamlit_dist` when Node.js >= 20 and npm are installed in the container."""
    existing = find_prebuilt_dist_dir(root_dir)
    if existing is not None:
        return existing

    node_bin = shutil.which("node")
    npm_bin = shutil.which("npm")
    if not node_bin or not npm_bin:
        return None
    if _node_major_version(node_bin) < 20:
        return None

    try:
        if not (root_dir / "node_modules").exists():
            subprocess.run(
                [npm_bin, "install", "--no-audit", "--no-fund"],
                cwd=str(root_dir),
                check=True,
                timeout=300,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
        subprocess.run(
            [npm_bin, "run", "build:streamlit"],
            cwd=str(root_dir),
            check=True,
            timeout=180,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
    except Exception:
        return None

    return find_prebuilt_dist_dir(root_dir)


def load_sqlite_overview_data() -> Dict[str, Any]:
    """Initialize SQLite if needed and load normalized academic entities."""
    init_db()
    conn = get_connection()
    c = conn.cursor()

    depts = [r["name"] for r in c.execute("SELECT name FROM departments ORDER BY name ASC").fetchall()]
    batches = [r["name"] for r in c.execute("SELECT name FROM batches ORDER BY name ASC").fetchall()]
    subjects = [
        {
            "id": r["id"],
            "code": r["code"],
            "name": r["name"],
            "department": r["department"],
            "batch": r["batch"],
            "section": r["section"],
            "semester": r["semester"],
            "enrolledCount": r["enrolled_count"],
        }
        for r in c.execute("SELECT * FROM subjects ORDER BY department, batch, code").fetchall()
    ]
    halls = [
        {
            "id": r["id"],
            "hallNumber": r["hall_number"],
            "building": r["building"],
            "capacity": r["capacity"],
            "available": bool(r["available"]),
        }
        for r in c.execute("SELECT * FROM halls ORDER BY hall_number").fetchall()
    ]
    faculty = [
        {
            "id": r["id"],
            "employeeId": r["employee_id"],
            "name": r["name"],
            "department": r["department"],
            "designation": r["designation"],
            "available": bool(r["available"]),
            "maxDuties": r["max_duties"],
        }
        for r in c.execute("SELECT * FROM faculty ORDER BY name").fetchall()
    ]
    students = [
        {
            "id": r["id"],
            "regNo": r["reg_no"],
            "name": r["name"],
            "department": r["department"],
            "section": r["section"],
            "batch": r["batch"],
            "semester": r["semester"],
        }
        for r in c.execute("SELECT * FROM students ORDER BY reg_no").fetchall()
    ]
    conn.close()

    return {
        "departments": depts,
        "batches": batches,
        "subjects": subjects,
        "halls": halls,
        "faculty": faculty,
        "students": students,
    }


def build_timetable_rows_with_sundays(
    schedule: List[Dict[str, Any]],
    candidate_dates: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    """Expand scheduled exams chronologically and insert red-highlighted Sunday holiday rows."""
    sorted_items = sorted(
        schedule or [],
        key=lambda item: (
            str(item.get("date") or ""),
            0 if "FN" in str(item.get("session") or "").upper() else 1,
            str(item.get("department") or ""),
            str(item.get("batch") or ""),
            str(item.get("subjectCode") or ""),
        ),
    )

    all_dates = [
        dt
        for dt in (
            parse_exam_date(d)
            for d in ([item.get("date") for item in sorted_items] + list(candidate_dates or []))
        )
        if dt is not None
    ]
    sunday_isos: List[str] = []
    if all_dates:
        start_dt = min(all_dates)
        end_dt = max(all_dates)
        cur = start_dt
        while cur <= end_dt:
            if cur.weekday() == 6:
                sunday_isos.append(cur.isoformat())
            cur += timedelta(days=1)

    rows: List[Dict[str, Any]] = []
    for item in sorted_items:
        iso = str(item.get("date") or "").strip()
        rows.append(
            {
                "sortDate": iso,
                "Date": format_display_date(iso),
                "Day": get_weekday_name(iso) or "—",
                "Session": "FN" if "FN" in str(item.get("session") or "").upper() else "AN",
                "Course Code": item.get("subjectCode") or "—",
                "Subject / Status": item.get("subjectName") or "—",
                "Department": item.get("department") or "—",
                "Batch": item.get("batch") or "—",
                "Hall": item.get("hallNumber") or "—",
                "Invigilator": item.get("invigilatorName") or "—",
                "isHoliday": is_sunday_date(iso),
            }
        )

    existing_dates = {r["sortDate"] for r in rows}
    for sun_iso in sunday_isos:
        if sun_iso not in existing_dates:
            rows.append(
                {
                    "sortDate": sun_iso,
                    "Date": format_display_date(sun_iso),
                    "Day": "Sunday",
                    "Session": "—",
                    "Course Code": "—",
                    "Subject / Status": SUNDAY_HOLIDAY_LABEL,
                    "Department": "—",
                    "Batch": "—",
                    "Hall": "—",
                    "Invigilator": "—",
                    "isHoliday": True,
                }
            )

    rows.sort(key=lambda r: (r["sortDate"], 2 if r["isHoliday"] else (0 if r["Session"] == "FN" else 1)))
    return rows


def rows_to_csv_bytes(rows: List[Dict[str, Any]]) -> bytes:
    """Serialize timetable display rows (including Sunday holidays) to UTF-8 CSV."""
    output = io.StringIO()
    headers = ["Date", "Day", "Session", "Course Code", "Subject / Status", "Department", "Batch", "Hall", "Invigilator"]
    writer = csv.DictWriter(output, fieldnames=headers, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return output.getvalue().encode("utf-8-sig")


def run_python_ga_for_streamlit(
    data: Dict[str, Any],
    *,
    department_filter: str = "ALL",
    batch_filter: str = "ALL",
    available_dates: Optional[List[str]] = None,
    min_gap_days: int = 2,
    population_size: int = 40,
    generations: int = 60,
) -> Dict[str, Any]:
    """Run ExamGrid's Python Genetic Algorithm scheduler over SQLite entities."""
    subjects = list(data.get("subjects") or [])
    if department_filter != "ALL":
        subjects = [s for s in subjects if s.get("department") == department_filter]
    if batch_filter != "ALL":
        subjects = [s for s in subjects if str(s.get("batch") or "") == str(batch_filter)]

    exams = [
        {"id": f"exam-{idx + 1}", "subjectId": sub["id"], "durationMinutes": 180}
        for idx, sub in enumerate(subjects)
    ]
    dates = list(available_dates or DEFAULT_DATES)

    result = run_genetic_algorithm(
        exams=exams,
        subjects=subjects,
        halls=list(data.get("halls") or []),
        faculty=list(data.get("faculty") or []),
        config={
            "populationSize": population_size,
            "generations": generations,
            "availableDates": dates,
            "policy": {
                "oneExamPerDeptPerDay": True,
                "minGapDaysBetweenExams": min_gap_days,
                "independentDeptScheduling": True,
                "allowSameDayFnAnPerDept": False,
                "allowMultipleDeptsSameDate": True,
            },
        },
        students=list(data.get("students") or []),
        departments=list(data.get("departments") or []),
    )
    rows = build_timetable_rows_with_sundays(result.get("bestSchedule") or [], result.get("effectiveDates"))
    return {**result, "displayRows": rows}


def _render_python_console(st: Any, components: Any) -> None:
    st.title("ExamGrid GA — Examination Control Console")
    st.caption(
        "Running in Python Streamlit mode (SQLite + Python Genetic Algorithm). "
        "To load the full React web dashboard inside Streamlit, set EXAMGRID_APP_URL in Secrets "
        "or commit/build `streamlit_dist` via `npm run build:streamlit`."
    )

    with st.sidebar:
        st.subheader("Deployment Mode")
        manual_url = st.text_input(
            "Hosted ExamGrid App URL (optional)",
            placeholder="https://your-app.example.com",
            help="Paste your Cloud Run / Render / AI Studio URL to embed the full React dashboard.",
        )
        if manual_url.strip().startswith(("http://", "https://")):
            st.session_state["examgrid_override_url"] = manual_url.strip()

    override_url = st.session_state.get("examgrid_override_url", "")
    if override_url:
        components.iframe(override_url, height=900, scrolling=True)
        return

    data = load_sqlite_overview_data()

    col1, col2, col3, col4, col5 = st.columns(5)
    col1.metric("Departments", len(data["departments"]))
    col2.metric("Academic Batches", len(data["batches"]))
    col3.metric("Subjects", len(data["subjects"]))
    col4.metric("Exam Halls", len(data["halls"]))
    col5.metric("Faculty", len(data["faculty"]))

    st.divider()
    st.subheader("Genetic Algorithm Timetable Generator")

    c1, c2, c3, c4 = st.columns(4)
    dept_choice = c1.selectbox("Department Scope", ["ALL"] + data["departments"])
    batch_choice = c2.selectbox("Academic Batch Scope", ["ALL"] + data["batches"])
    min_gap = c3.number_input("Minimum Gap Days", min_value=0, max_value=7, value=2)
    generations = c4.number_input("GA Generations", min_value=10, max_value=150, value=60, step=10)

    if st.button("Run GA Scheduler", type="primary") or "ga_output" not in st.session_state:
        with st.spinner("Optimizing timetable with Sunday exclusion and batch-wise session lock..."):
            st.session_state["ga_output"] = run_python_ga_for_streamlit(
                data,
                department_filter=dept_choice,
                batch_filter=batch_choice,
                min_gap_days=int(min_gap),
                generations=int(generations),
            )

    ga_output = st.session_state["ga_output"]
    m1, m2, m3 = st.columns(3)
    m1.metric("Scheduled Examinations", len(ga_output.get("bestSchedule") or []))
    m2.metric("Hard Violations", int(ga_output.get("hardConflicts") or 0))
    m3.metric("Best Fitness Score", ga_output.get("fitness", 0))

    display_rows = ga_output.get("displayRows") or []
    if display_rows:
        visible_cols = [
            "Date",
            "Day",
            "Session",
            "Course Code",
            "Subject / Status",
            "Department",
            "Batch",
            "Hall",
            "Invigilator",
        ]
        table_records = [{k: row[k] for k in visible_cols} for row in display_rows]

        try:
            import pandas as pd  # type: ignore

            df = pd.DataFrame(table_records)

            def _highlight_sunday(s: Any) -> List[str]:
                if str(s.get("Day")) == "Sunday":
                    return ["background-color: #FEF2F2; color: #B91C1C; font-weight: 700"] * len(s)
                return [""] * len(s)

            st.dataframe(df.style.apply(_highlight_sunday, axis=1), use_container_width=True, hide_index=True)
        except ImportError:
            st.table(table_records)

        st.download_button(
            label="Download Timetable CSV",
            data=rows_to_csv_bytes(display_rows),
            file_name="examgrid_timetable.csv",
            mime="text/csv",
        )
    else:
        st.info("No subjects match the selected department/batch scope.")


def main() -> None:
    import streamlit as st  # noqa: WPS433
    import streamlit.components.v1 as components  # noqa: WPS433

    st.set_page_config(
        page_title="ExamGrid GA — Examination Control Suite",
        layout="wide",
        initial_sidebar_state="collapsed",
    )

    try:
        secrets_obj = st.secrets
    except Exception:
        secrets_obj = None

    hosted_url = resolve_hosted_app_url(secrets=secrets_obj)
    if hosted_url:
        st.markdown(
            "<style>.block-container{padding-top:0.75rem;padding-bottom:0.5rem;max-width:100%;}</style>",
            unsafe_allow_html=True,
        )
        components.iframe(hosted_url, height=920, scrolling=True)
        return

    @st.cache_resource(show_spinner="Preparing ExamGrid frontend bundle...")
    def _get_dist_path() -> Optional[str]:
        built = try_build_streamlit_dist(ROOT_DIR)
        return str(built) if built is not None else None

    dist_path = _get_dist_path()
    if dist_path:
        st.markdown(
            "<style>.block-container{padding:0.5rem 0.75rem;max-width:100%;}</style>",
            unsafe_allow_html=True,
        )
        examgrid_component = components.declare_component("examgrid_ui", path=dist_path)
        examgrid_component(default=None)
        return

    _render_python_console(st, components)


if __name__ == "__main__":
    main()
