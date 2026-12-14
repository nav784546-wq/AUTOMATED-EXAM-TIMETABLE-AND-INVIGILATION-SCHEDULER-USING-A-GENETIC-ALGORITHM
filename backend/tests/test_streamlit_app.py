import sys
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import streamlit_app  # noqa: E402


class TestStreamlitAppHelpers(unittest.TestCase):
    def test_resolve_hosted_app_url_filters_placeholders_and_accepts_valid_urls(self):
        self.assertEqual(
            streamlit_app.resolve_hosted_app_url(
                secrets={"APP_URL": "MY_APP_URL"},
                environ={"EXAMGRID_APP_URL": ""},
            ),
            "",
        )
        self.assertEqual(
            streamlit_app.resolve_hosted_app_url(
                secrets={"EXAMGRID_APP_URL": "https://examgrid.example.com"},
                environ={},
            ),
            "https://examgrid.example.com",
        )
        self.assertEqual(
            streamlit_app.resolve_hosted_app_url(
                secrets={},
                environ={"APP_URL": "http://localhost:3000"},
            ),
            "http://localhost:3000",
        )

    def test_load_sqlite_and_run_python_ga_with_sunday_holidays(self):
        data = streamlit_app.load_sqlite_overview_data()
        self.assertGreater(len(data["departments"]), 0)
        self.assertGreater(len(data["subjects"]), 0)

        out = streamlit_app.run_python_ga_for_streamlit(
            data,
            available_dates=["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-16", "2026-12-18"],
            min_gap_days=1,
            generations=25,
        )
        self.assertGreater(len(out["bestSchedule"]), 0)
        self.assertEqual(out["hardConflicts"], 0)
        sunday_rows = [r for r in out["displayRows"] if r["Day"] == "Sunday"]
        self.assertGreaterEqual(len(sunday_rows), 1)
        for s_row in sunday_rows:
            self.assertEqual(s_row["Subject / Status"], "HOLIDAY – SUNDAY")
            self.assertTrue(s_row["isHoliday"])

        csv_bytes = streamlit_app.rows_to_csv_bytes(out["displayRows"])
        self.assertIn(b"HOLIDAY", csv_bytes)


if __name__ == "__main__":
    unittest.main()
