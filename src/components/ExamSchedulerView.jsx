import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  Pencil,
  Check,
  X,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Download,
  Building2,
  LayoutGrid,
  ShieldCheck,
  ChevronDown,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { downloadTimetableCSV } from '../utils/exportReport.js';
import { exportDepartmentTimetableToExcel } from '../utils/excelTimetableExport.js';
import { exportTableToPDF } from '../utils/tableExport.js';
import { PrintableTimetableView } from './PrintableTimetableView.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import { PageHeader } from './ui/PageHeader.jsx';
import { ViewDetailsModal } from './ui/FormModal.jsx';
import {
  SUNDAY_HOLIDAY_LABEL,
  formatDisplayDate,
  getWeekdayName,
  isSundayDate,
  parseExamDate,
  validateCompleteExamTimetable,
} from '../utils/conflictEvaluator.js';
import {
  getSessionBadgeClasses,
  getSessionColumnTintClasses,
  getSessionHeaderClasses,
} from '../utils/sessionStyles.js';
import {
  EXAM_SESSIONS,
  enumerateDatesInRange,
  expandScheduleWithSundayHolidays,
  hasExamConflict,
} from '../utils/scheduleHelpers.js';
import {
  filterScheduleByDepartmentAndBatch,
  resolveItemBatch,
} from '../utils/batchSubjectSync.js';

const SESSIONS = EXAM_SESSIONS;

function shortSess(session = '') {
  const s = String(session || '').trim().toUpperCase();
  return s.startsWith('FN') ? 0 : s.startsWith('AN') ? 1 : 2;
}

export const ExamSchedulerView = ({
  departments,
  departmentRecords = [],
  batches,
  dates,
  halls,
  faculty,
  subjects = [],
  students = [],
  schedule,
  policy = {},
  scheduleValidation = null,
  timetableConfirmed = false,
  onConfirmFinalizeTimetable,
  onUpdateScheduledExam,
  activeDepartmentFilter,
  activeBatchFilter,
}) => {
  const [filterDept, setFilterDept] = useState(activeDepartmentFilter || 'ALL');
  const [filterBatch, setFilterBatch] = useState(activeBatchFilter || 'ALL');
  const [filterSubject, setFilterSubject] = useState('ALL');
  const [filterDate, setFilterDate] = useState('ALL');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'calendar' | 'department' | 'print'
  const [inspectCalendarExam, setInspectCalendarExam] = useState(null);

  useEffect(() => {
    if (activeDepartmentFilter !== undefined) {
      setFilterDept(activeDepartmentFilter || 'ALL');
    }
  }, [activeDepartmentFilter]);

  useEffect(() => {
    if (activeBatchFilter !== undefined) {
      setFilterBatch(activeBatchFilter || 'ALL');
    }
  }, [activeBatchFilter]);

  const [editingExamId, setEditingExamId] = useState(null);
  const [editValues, setEditValues] = useState({
    date: '',
    session: SESSIONS[0],
    hallId: '',
    invigilatorId: '',
  });
  const [editError, setEditError] = useState('');
  const [editAllowOverride, setEditAllowOverride] = useState(false);

  const [authorizeFinalizeOverride, setAuthorizeFinalizeOverride] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [selectedExportDepts, setSelectedExportDepts] = useState([]);
  const [exportStatusMsg, setExportStatusMsg] = useState('');
  const [exportErrorMsg, setExportErrorMsg] = useState('');
  const [exportWarnings, setExportWarnings] = useState([]);
  const exportMenuRef = useRef(null);

  const exportDepartmentNames = useMemo(() => {
    const set = new Set();
    for (const d of departments || []) {
      const name = typeof d === 'string' ? d.trim() : String(d?.name || '').trim();
      if (name) set.add(name);
    }
    for (const item of schedule || []) {
      if (item?.department) set.add(String(item.department).trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, schedule]);

  useEffect(() => {
    setSelectedExportDepts((prev) => {
      if (prev.length === 0) return exportDepartmentNames;
      const valid = prev.filter((d) => exportDepartmentNames.includes(d));
      return valid.length > 0 ? valid : exportDepartmentNames;
    });
  }, [exportDepartmentNames]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  const resolvedValidation = useMemo(() => {
    if (scheduleValidation) return scheduleValidation;
    return validateCompleteExamTimetable(schedule || [], {
      departments: departmentRecords.length > 0 ? departmentRecords : departments,
      subjects,
      students,
      halls,
      faculty,
      policy,
    });
  }, [
    scheduleValidation,
    schedule,
    departmentRecords,
    departments,
    subjects,
    students,
    halls,
    faculty,
    policy,
  ]);

  const timelineMapByExamId = useMemo(() => {
    const map = new Map();
    const timelines = resolvedValidation?.departmentTimelines || {};
    for (const entries of Object.values(timelines)) {
      for (const entry of entries || []) {
        if (entry?.examId) map.set(entry.examId, entry);
      }
    }
    return map;
  }, [resolvedValidation]);

  const cohortSessionsByDept = useMemo(() => {
    const map = new Map();
    const list = resolvedValidation?.batchSessionConsistency?.cohortSessions || [];
    for (const cs of list) {
      if (filterBatch !== 'ALL' && cs.batch && cs.batch.toLowerCase() !== filterBatch.toLowerCase()) {
        continue;
      }
      const deptName = cs.department || 'General';
      if (!map.has(deptName)) map.set(deptName, []);
      map.get(deptName).push(cs);
    }
    return map;
  }, [resolvedValidation, filterBatch]);

  // Extract unique subjects and dates available for the active department/batch filter
  const availableSubjects = useMemo(() => {
    const scoped = filterScheduleByDepartmentAndBatch({
      schedule,
      subjects,
      department: filterDept,
      batch: filterBatch,
    });
    const map = new Map();
    scoped.forEach((item) => {
      if (item.subjectCode && !map.has(item.subjectCode)) {
        const b = resolveItemBatch(item);
        const batchSuffix = b ? ` (Batch ${b})` : '';
        map.set(item.subjectCode, `${item.subjectCode} - ${item.subjectName}${batchSuffix}`);
      }
    });
    return Array.from(map.entries());
  }, [schedule, subjects, filterDept, filterBatch]);

  useEffect(() => {
    if (filterSubject !== 'ALL' && !availableSubjects.some(([code]) => code === filterSubject)) {
      setFilterSubject('ALL');
    }
  }, [filterSubject, availableSubjects]);

  const availableDates = useMemo(() => {
    const enumerated = enumerateDatesInRange(schedule, { availableDates: dates }).map(
      (entry) => entry.iso
    );
    if (enumerated.length > 0) return enumerated;
    const set = new Set(dates);
    schedule.forEach((item) => {
      if (item.date) set.add(item.date);
    });
    return Array.from(set).sort();
  }, [dates, schedule]);

  const filteredSchedule = useMemo(() => {
    const cohortScoped = filterScheduleByDepartmentAndBatch({
      schedule,
      subjects,
      department: filterDept,
      batch: filterBatch,
    });
    return cohortScoped.filter((item) => {
      if (filterSubject !== 'ALL' && item.subjectCode !== filterSubject) return false;
      if (filterDate !== 'ALL' && item.date !== filterDate) return false;
      return true;
    });
  }, [schedule, subjects, filterDept, filterBatch, filterSubject, filterDate]);

  const [gridDatePage, setGridDatePage] = useState(1);
  const [gridDatesPerPage, setGridDatesPerPage] = useState(10);

  // Group filtered schedule chronologically by department for department-wise preview
  const departmentGrouped = useMemo(() => {
    const groups = new Map();
    filteredSchedule.forEach((item) => {
      const dept = item.department || 'General';
      if (!groups.has(dept)) groups.set(dept, []);
      groups.get(dept).push(item);
    });
    for (const items of groups.values()) {
      items.sort((a, b) => {
        const dA = parseExamDate(a.date)?.iso || String(a.date || '');
        const dB = parseExamDate(b.date)?.iso || String(b.date || '');
        if (dA !== dB) return dA.localeCompare(dB);
        return shortSess(a.session) - shortSess(b.session);
      });
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredSchedule]);

  const filteredGridDates = useMemo(() => {
    if (filterDate !== 'ALL') return availableDates.filter((d) => d === filterDate);
    return availableDates;
  }, [availableDates, filterDate]);

  useEffect(() => {
    setGridDatePage(1);
  }, [filterDept, filterBatch, filterSubject, filterDate]);

  const paginatedGridDates = useMemo(() => {
    const start = (gridDatePage - 1) * gridDatesPerPage;
    return filteredGridDates.slice(start, start + gridDatesPerPage);
  }, [filteredGridDates, gridDatePage, gridDatesPerPage]);

  const startEdit = (item) => {
    setEditingExamId(item.examId);
    setEditError('');
    setEditAllowOverride(false);
    setEditValues({
      date: item.date,
      session: item.session,
      hallId: item.hallId,
      invigilatorId: item.invigilatorId || item.facultyId || '',
    });
  };

  const cancelEdit = () => {
    setEditingExamId(null);
    setEditError('');
    setEditAllowOverride(false);
  };

  const saveEdit = async (examId) => {
    setEditError('');
    const ok = await onUpdateScheduledExam(examId, editValues, {
      allowOverride: editAllowOverride,
      onValidationError: (msg) => {
        setEditError(msg || 'Invalid schedule edit rejected by department policy.');
      },
    });
    if (ok !== false) {
      setEditingExamId(null);
      setEditError('');
      setEditAllowOverride(false);
    }
  };

  const handleFinalizeClick = async () => {
    if (!onConfirmFinalizeTimetable || finalizing) return;
    setFinalizing(true);
    try {
      await onConfirmFinalizeTimetable({ allowOverride: authorizeFinalizeOverride });
    } finally {
      setFinalizing(false);
    }
  };

  const deptSourceForExport = departmentRecords.length > 0 ? departmentRecords : departments;

  const runExcelExport = async (mode) => {
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    setExportStatusMsg('');
    setExportErrorMsg('');
    setExportWarnings([]);
    try {
      const baseData = mode === 'SELECTED' || mode === 'ALL_UNFILTERED' ? schedule : filteredSchedule;
      const options = {
        subjects,
        departments: deptSourceForExport,
        academicBatch: filterBatch !== 'ALL' ? filterBatch : undefined,
        availableDates: dates,
      };

      if (mode === 'CURRENT' && filterDept !== 'ALL') {
        options.exportScope = 'CURRENT';
        options.currentDepartment = filterDept;
      } else if (mode === 'SELECTED') {
        if (selectedExportDepts.length === 0) return;
        options.exportScope = 'SELECTED';
        options.selectedDepartments = selectedExportDepts;
      } else {
        options.exportScope = 'ALL';
      }

      const result = await exportDepartmentTimetableToExcel(
        baseData,
        deptSourceForExport,
        options
      );
      setExportMenuOpen(false);
      if (Array.isArray(result.warnings) && result.warnings.length > 0) {
        setExportWarnings(result.warnings);
      }
      setExportStatusMsg(
        `Exported ${result.rowCount} exam(s) across ${result.sheetNames.length} worksheet(s) (${result.filename})`
      );
    } catch (err) {
      setExportErrorMsg(
        err instanceof Error ? err.message : 'Unable to export Excel timetable.'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  const toggleExportDept = (deptName) => {
    setSelectedExportDepts((prev) =>
      prev.includes(deptName) ? prev.filter((d) => d !== deptName) : [...prev, deptName]
    );
  };

  const handleQuickPdfExport = () => {
    const rows = expandScheduleWithSundayHolidays(filteredSchedule, {
      availableDates: dates,
    });
    exportTableToPDF({
      fileName: 'ExamGrid_Timetable.pdf',
      title: 'Examination Timetable Schedule',
      subtitle: `${filteredSchedule.length} scheduled examination(s) · Sundays excluded (HOLIDAY – SUNDAY)`,
      columns: [
        { header: 'Date', key: 'dateDisplay' },
        { header: 'Day', key: 'dayName' },
        { header: 'Subject / Status', key: 'subjectDisplay' },
        { header: 'Department', key: 'deptDisplay' },
        { header: 'Session', key: 'sessionDisplay' },
        { header: 'Hall', key: 'hallNumber' },
      ],
      rows: rows.map((r) => ({
        dateDisplay: r.dateDisplay || formatDisplayDate(r.date),
        dayName: r.dayName || getWeekdayName(r.date) || '—',
        subjectDisplay: r.isHoliday
          ? SUNDAY_HOLIDAY_LABEL
          : `${r.subjectCode || ''} - ${r.subjectName || ''}`,
        deptDisplay: r.isHoliday ? '—' : `${r.department || ''}${r.batch ? ` (${r.batch})` : ''}`,
        sessionDisplay: r.isHoliday ? '—' : r.session || '—',
        hallNumber: r.isHoliday ? '—' : r.hallNumber || '—',
      })),
    });
  };

  const calendarWeeks = useMemo(() => {
    if (availableDates.length === 0) return [];
    const parsedDates = availableDates
      .map((iso) => parseExamDate(iso))
      .filter(Boolean)
      .sort((a, b) => a.ms - b.ms);
    if (parsedDates.length === 0) return [];
    const firstMs = parsedDates[0].ms;
    const lastMs = parsedDates[parsedDates.length - 1].ms;
    const firstDay = new Date(firstMs).getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = firstDay === 0 ? -6 : 1 - firstDay;
    const startMs = firstMs + mondayOffset * 86400000;
    const lastDay = new Date(lastMs).getUTCDay();
    const sundayOffset = lastDay === 0 ? 0 : 7 - lastDay;
    const endMs = lastMs + sundayOffset * 86400000;

    const examsByIso = new Map();
    for (const ex of filteredSchedule) {
      if (!ex.date) continue;
      if (!examsByIso.has(ex.date)) examsByIso.set(ex.date, []);
      examsByIso.get(ex.date).push(ex);
    }

    const weeks = [];
    let currentWeek = [];
    for (let ms = startMs; ms <= endMs; ms += 86400000) {
      const dt = new Date(ms);
      const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      const isSun = dt.getUTCDay() === 0;
      const inRange = ms >= firstMs && ms <= lastMs;
      const dayExams = (examsByIso.get(iso) || []).sort(
        (a, b) => shortSess(a.session) - shortSess(b.session)
      );
      currentWeek.push({
        iso,
        display: formatDisplayDate(iso),
        dayNum: dt.getUTCDate(),
        monthShort: dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
        isSunday: isSun,
        inRange,
        exams: dayExams,
      });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }
    if (currentWeek.length > 0) weeks.push(currentWeek);
    return weeks;
  }, [availableDates, filteredSchedule]);

  const isScheduleValid = Boolean(resolvedValidation?.isValid);
  const validationWarnings = resolvedValidation?.warnings || [];
  const requiredGapDays = resolvedValidation?.policy?.minGapDaysBetweenExams ?? 2;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid' },
          { label: 'Scheduling & Operations' },
          { label: 'Visual Exam Scheduler' },
        ]}
        title="Visual Examination Scheduler"
        description="Inspect and edit timetables across Calendar, Date Grid, Department-Wise, and Printable views with Sunday holidays automatically blocked."
        actions={
          <button
            type="button"
            onClick={handleQuickPdfExport}
            disabled={filteredSchedule.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer no-print"
          >
            <FileText className="w-3.5 h-3.5 text-red-700" />
            Export PDF
          </button>
        }
      />

      {/* Timetable Policy Verification & Finalization Banner */}
      {schedule.length > 0 && (
        <div
          data-testid="timetable-validation-banner"
          className={`rounded-xl border p-4 shadow-sm no-print ${
            isScheduleValid
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-950'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {isScheduleValid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Department-Wise Schedule Policy Verified</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                    <span>
                      Schedule Validation Failed ({validationWarnings.length} issue
                      {validationWarnings.length === 1 ? '' : 's'})
                    </span>
                  </>
                )}
                {timetableConfirmed && (
                  <span
                    data-testid="timetable-confirmed-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded-md"
                  >
                    <ShieldCheck className="w-3 h-3" /> Finalized
                  </span>
                )}
              </div>

              {isScheduleValid ? (
                <p className="text-xs text-emerald-800">
                  Every department follows 1 examination per calendar day (across FN &amp; AN) with at least{' '}
                  <strong className="font-mono">{requiredGapDays}</strong> complete intervening gap day
                  {requiredGapDays === 1 ? '' : 's'} between consecutive papers.
                </p>
              ) : (
                <div className="space-y-1 text-xs text-red-800" data-testid="validation-warning-list">
                  {validationWarnings.slice(0, 5).map((warn, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                      <span>{warn}</span>
                    </div>
                  ))}
                  {validationWarnings.length > 5 && (
                    <div className="text-[11px] text-red-700 font-medium">
                      +{validationWarnings.length - 5} more violation(s) shown in Conflict Report.
                    </div>
                  )}
                </div>
              )}
            </div>

            {onConfirmFinalizeTimetable && (
              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                {!isScheduleValid && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-red-900 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="authorize-override-checkbox"
                      checked={authorizeFinalizeOverride}
                      onChange={(e) => setAuthorizeFinalizeOverride(e.target.checked)}
                      className="rounded text-red-700"
                    />
                    <span>Authorized Manual Override</span>
                  </label>
                )}
                <button
                  type="button"
                  data-testid="confirm-finalize-timetable-btn"
                  disabled={finalizing || (!isScheduleValid && !authorizeFinalizeOverride)}
                  onClick={handleFinalizeClick}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isScheduleValid
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                      : authorizeFinalizeOverride
                      ? 'bg-amber-700 hover:bg-amber-800 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {finalizing
                    ? 'Finalizing...'
                    : timetableConfirmed
                    ? 'Re-Confirm Final Timetable'
                    : isScheduleValid
                    ? 'Confirm & Finalize Timetable'
                    : 'Finalize with Override'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top Filter & View Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mr-1">
              <Calendar className="w-4 h-4 text-blue-700" />
              Filter By:
            </span>

            {/* Department */}
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              aria-label="Filter exam grid by department"
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            {/* Course / Subject */}
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              aria-label="Filter exam grid by course / subject"
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 max-w-[180px] truncate"
            >
              <option value="ALL">All Courses/Subjects</option>
              {availableSubjects.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>

            {/* Academic Year / Batch */}
            <select
              value={filterBatch}
              onChange={(e) => setFilterBatch(e.target.value)}
              aria-label="Filter exam grid by batch"
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Years/Batches</option>
              {batches.map((b) => (
                <option key={b} value={b}>
                  Batch {b}
                </option>
              ))}
            </select>

            {/* Date */}
            <select
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              aria-label="Filter exam grid by date"
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 font-mono"
            >
              <option value="ALL">All Dates</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {isSundayDate(d) ? `${d} (Sun · HOLIDAY)` : d}
                </option>
              ))}
            </select>
          </div>

          {/* View Mode Toggle & Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
            <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg max-w-full">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white text-blue-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Date Grid
              </button>
              <button
                type="button"
                data-testid="view-mode-calendar-btn"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'calendar'
                    ? 'bg-white text-blue-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Calendar
              </button>
              <button
                type="button"
                data-testid="view-mode-department-btn"
                onClick={() => setViewMode('department')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'department'
                    ? 'bg-white text-blue-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Department-Wise
              </button>
              <button
                type="button"
                data-testid="view-mode-print-btn"
                onClick={() => setViewMode('print')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'print'
                    ? 'bg-white text-blue-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                Print View
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewMode !== 'print' && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
              )}

              <div className="relative" ref={exportMenuRef}>
                <div className="inline-flex items-stretch rounded-lg overflow-hidden border border-blue-800 shadow-xs">
                  <button
                    type="button"
                    data-testid="export-excel-btn"
                    disabled={isExportingExcel || filteredSchedule.length === 0}
                    onClick={() => runExcelExport(filterDept !== 'ALL' ? 'CURRENT' : 'ALL')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    {isExportingExcel ? 'Exporting...' : 'Export to Excel'}
                  </button>
                  <button
                    type="button"
                    data-testid="export-excel-options-btn"
                    aria-label="Excel export options"
                    aria-expanded={exportMenuOpen}
                    onClick={() => setExportMenuOpen((prev) => !prev)}
                    className="inline-flex items-center px-2 py-1.5 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 border-l border-blue-600 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {exportMenuOpen && (
                  <div
                    data-testid="export-excel-menu"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2.5rem)] bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 z-40 space-y-3 text-xs text-slate-700"
                  >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-semibold text-slate-900">Excel Timetable Export Options</span>
                    <button
                      type="button"
                      onClick={() => setExportMenuOpen(false)}
                      aria-label="Close export options"
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      data-testid="export-all-depts-btn"
                      disabled={isExportingExcel || schedule.length === 0}
                      onClick={() => runExcelExport('ALL_UNFILTERED')}
                      className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="font-semibold text-slate-900">Export All Departments (.xlsx)</div>
                      <div className="text-[11px] text-slate-500">
                        Consolidated Timetable + separate worksheet per department
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="export-current-dept-btn"
                      disabled={isExportingExcel || filterDept === 'ALL' || filteredSchedule.length === 0}
                      onClick={() => runExcelExport('CURRENT')}
                      className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="font-semibold text-slate-900">
                        Export Current Department (.xlsx)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {filterDept !== 'ALL'
                          ? `Selected filter: ${filterDept}`
                          : 'Choose a department in "Filter By" above to enable'}
                      </div>
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">Selected Departments</span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSelectedExportDepts(exportDepartmentNames)}
                          className="text-blue-700 hover:underline cursor-pointer"
                        >
                          All
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedExportDepts([])}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {exportDepartmentNames.map((deptName) => (
                        <label
                          key={deptName}
                          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedExportDepts.includes(deptName)}
                            onChange={() => toggleExportDept(deptName)}
                            className="rounded text-blue-700"
                          />
                          <span className="truncate text-slate-700">{deptName}</span>
                        </label>
                      ))}
                    </div>

                    <button
                      type="button"
                      data-testid="export-selected-depts-btn"
                      disabled={isExportingExcel || selectedExportDepts.length === 0 || schedule.length === 0}
                      onClick={() => runExcelExport('SELECTED')}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Selected ({selectedExportDepts.length}) (.xlsx)
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      data-testid="export-csv-fallback-btn"
                      onClick={() => {
                        downloadTimetableCSV(filteredSchedule, 'department_exam_timetable.csv', {
                          availableDates: dates,
                        });
                        setExportMenuOpen(false);
                      }}
                      className="w-full text-left px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded cursor-pointer"
                    >
                      Download Plain CSV (.csv)
                    </button>
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing <strong className="text-slate-800 tabular-nums">{filteredSchedule.length}</strong> of{' '}
              <strong className="text-slate-800 tabular-nums">{schedule.length}</strong> scheduled examinations
            </span>
            {exportStatusMsg && (
              <span data-testid="excel-export-status" className="text-emerald-700 font-medium">
                {exportStatusMsg}
              </span>
            )}
            {exportErrorMsg && (
              <span
                role="alert"
                data-testid="excel-export-error"
                className="text-red-700 font-medium"
              >
                {exportErrorMsg}
              </span>
            )}
          </div>
          {(filterDept !== 'ALL' || filterBatch !== 'ALL' || filterSubject !== 'ALL' || filterDate !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setFilterDept('ALL');
                setFilterBatch('ALL');
                setFilterSubject('ALL');
                setFilterDate('ALL');
              }}
              className="text-xs text-blue-700 hover:underline font-medium cursor-pointer"
            >
              Clear All Filters
            </button>
          )}
        </div>

        {exportWarnings.length > 0 && (
          <div
            role="status"
            data-testid="excel-export-warning"
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-1"
          >
            <div className="font-semibold">
              {exportWarnings.length} scheduled examination(s) skipped during Excel export due to invalid/missing dates:
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {exportWarnings.slice(0, 3).map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* PRINT-FRIENDLY VIEW */}
      {viewMode === 'print' && (
        <PrintableTimetableView
          schedule={filteredSchedule}
          allScheduleCount={schedule.length}
          availableDates={dates}
          departmentFilter={filterDept}
          batchFilter={filterBatch}
          timetableConfirmed={timetableConfirmed}
          onClearFilters={() => {
            setFilterDept('ALL');
            setFilterBatch('ALL');
            setFilterSubject('ALL');
            setFilterDate('ALL');
          }}
        />
      )}

      {/* DEPARTMENT-WISE VIEW */}
      {viewMode === 'department' && (
        <div className="space-y-6 no-print" data-testid="department-wise-schedule-view">
          {departmentGrouped.map(([dept, items]) => {
            const deptHasViolation = items.some(
              (item) =>
                item.hasSundayViolation ||
                item.hasDepartmentDateViolation ||
                item.hasDepartmentGapViolation ||
                item.hasDepartmentIndependenceViolation ||
                item.hasSessionConsistencyViolation
            );
            const deptCohortBadges = cohortSessionsByDept.get(dept) || [];
            const expandedItems = expandScheduleWithSundayHolidays(items, {
              availableDates: dates,
              department: dept,
            });
            const realExamIndexById = new Map();
            items.forEach((ex, i) => realExamIndexById.set(ex.examId, i));
            const editingSundaySelected = isSundayDate(editValues.date);
            return (
              <div
                key={dept}
                className={`bg-white border rounded-xl overflow-hidden shadow-sm ${
                  deptHasViolation ? 'border-red-300' : 'border-slate-200'
                }`}
              >
                <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700" />
                    <h3 className="text-sm font-bold text-slate-900">{dept}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {deptCohortBadges.map((cs) => {
                      const batchLabel = cs.batch ? `Batch ${cs.batch}` : 'Batch Unassigned';
                      const badgeText = cs.isConsistent
                        ? `${batchLabel} · ${cs.consistentSession || 'FN'}`
                        : `${batchLabel} · Mixed`;
                      return (
                        <span
                          key={cs.cohortKey}
                          data-testid={`dept-batch-session-badge-${dept}-${cs.batchLabel}`}
                          className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                            cs.isConsistent
                              ? 'bg-white border-slate-200 text-slate-700'
                              : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          {cs.isConsistent ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 text-red-700" />
                          )}
                          {badgeText}
                        </span>
                      );
                    })}
                    {deptHasViolation ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded">
                        <AlertTriangle className="w-3.5 h-3.5" /> Policy Violation
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Gap &amp; Session Compliant
                      </span>
                    )}
                    <span className="text-xs font-mono font-medium text-slate-600 bg-white px-2.5 py-0.5 rounded border border-slate-200">
                      {items.length} Exam(s) Scheduled
                    </span>
                  </div>
                </div>

                {editError && items.some((item) => item.examId === editingExamId) && (
                  <div
                    role="alert"
                    data-testid="inline-edit-validation-error"
                    className="bg-red-50 border-b border-red-200 px-5 py-3 text-xs text-red-900 flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="inline-flex items-start gap-2 font-medium flex-1 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{editError}</span>
                    </span>
                    {!editingSundaySelected && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-red-900 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={editAllowOverride}
                          onChange={(e) => setEditAllowOverride(e.target.checked)}
                          className="rounded text-red-700"
                        />
                        <span>Authorize Override on Next Save</span>
                      </label>
                    )}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-medium">
                        <th className="py-2.5 px-4">Date &amp; Session</th>
                        <th className="py-2.5 px-4">Gap from Previous Exam</th>
                        <th className="py-2.5 px-4">Course / Subject</th>
                        <th className="py-2.5 px-4">Year / Batch</th>
                        <th className="py-2.5 px-4 text-right">Students</th>
                        <th className="py-2.5 px-4">Exam Hall</th>
                        <th className="py-2.5 px-4">Assigned Invigilator</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right no-print">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expandedItems.map((item) => {
                        if (item.isHoliday) {
                          return (
                            <tr
                              key={`${dept}-${item.examId}`}
                              data-testid={`dept-sunday-row-${dept}-${item.date}`}
                              className="bg-red-50 text-red-700 font-semibold"
                            >
                              <td className="py-3 px-3 font-mono whitespace-nowrap text-red-700">
                                <div className="font-semibold text-red-700">
                                  {formatDisplayDate(item.date)}
                                </div>
                                <div className="text-[11px] font-sans font-semibold text-red-600">
                                  Sunday
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-red-700">—</td>
                              <td className="py-3 px-4 text-red-700 font-semibold">
                                {SUNDAY_HOLIDAY_LABEL}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-red-700">—</td>
                              <td className="py-3 px-4 text-right font-mono text-red-700">—</td>
                              <td className="py-3 px-3 whitespace-nowrap text-red-700">—</td>
                              <td className="py-3 px-3 whitespace-nowrap text-red-700">—</td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded border border-red-200 bg-red-100/70 text-[11px] font-semibold text-red-700">
                                  {SUNDAY_HOLIDAY_LABEL}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right no-print whitespace-nowrap text-red-700">
                                —
                              </td>
                            </tr>
                          );
                        }

                        const realIdx = realExamIndexById.get(item.examId) ?? 0;
                        const isEditing = editingExamId === item.examId;
                        const timelineInfo = timelineMapByExamId.get(item.examId);
                        let completeGapDays = timelineInfo?.completeGapDaysFromPrev ?? null;
                        if (completeGapDays === null && realIdx > 0) {
                          const prevMs = parseExamDate(items[realIdx - 1].date)?.ms;
                          const currMs = parseExamDate(item.date)?.ms;
                          if (prevMs !== undefined && currMs !== undefined) {
                            const diffDays = Math.round((currMs - prevMs) / 86400000);
                            completeGapDays = diffDays > 0 ? Math.max(0, diffDays - 1) : 0;
                          }
                        }

                        const hasConflict = hasExamConflict(item);
                        const weekdayLabel = getWeekdayName(item.date);

                        return (
                          <React.Fragment key={item.examId}>
                            <tr
                              data-testid={`dept-exam-row-${item.subjectCode}`}
                              className={
                                item.hasSundayViolation
                                  ? 'bg-red-50 text-red-900'
                                  : hasConflict
                                  ? 'bg-red-50/40'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3 px-3 font-mono whitespace-nowrap">
                                {isEditing ? (
                                  <div className="space-y-1.5 w-36">
                                    <input
                                      type="date"
                                      aria-label={`Exam date for ${item.subjectCode}`}
                                      data-testid={`dept-edit-date-${item.subjectCode}`}
                                      value={editValues.date}
                                      onChange={(e) =>
                                        setEditValues({ ...editValues, date: e.target.value })
                                      }
                                      className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
                                    />
                                    {isSundayDate(editValues.date) && (
                                      <div className="text-[10px] font-sans font-semibold text-red-700 whitespace-normal leading-tight">
                                        Sundays are mandatory holidays ({SUNDAY_HOLIDAY_LABEL}). Choose another date.
                                      </div>
                                    )}
                                    <select
                                      aria-label={`Exam session for ${item.subjectCode}`}
                                      data-testid={`dept-edit-session-${item.subjectCode}`}
                                      value={editValues.session}
                                      onChange={(e) =>
                                        setEditValues({ ...editValues, session: e.target.value })
                                      }
                                      className="block w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                    >
                                      {SESSIONS.map((s) => (
                                        <option key={s} value={s}>
                                          {s}
                                        </option>
                                      ))}
                                    </select>
                                    {editValues.session !== item.session && (
                                      <div className="text-[10px] font-sans text-blue-700 whitespace-normal leading-tight">
                                        Syncs all subjects in {item.department}
                                        {item.batch ? ` · ${item.batch}` : ''}.
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    <div className="font-semibold text-slate-900">
                                      {formatDisplayDate(item.date)}
                                    </div>
                                    {weekdayLabel && (
                                      <div
                                        className={`text-[11px] font-sans ${
                                          item.hasSundayViolation
                                            ? 'text-red-700 font-semibold'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        {weekdayLabel}
                                      </div>
                                    )}
                                    <span
                                      className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] font-semibold ${getSessionBadgeClasses(
                                        item.session
                                      )}`}
                                    >
                                      {item.session}
                                    </span>
                                  </>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {realIdx === 0 || completeGapDays === null ? (
                                  <span className="font-mono text-slate-600">First Exam</span>
                                ) : item.hasDepartmentDateViolation ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-red-700">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    Same Day (0 days)
                                  </span>
                                ) : item.hasDepartmentGapViolation ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-red-700">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    {completeGapDays} complete day{completeGapDays === 1 ? '' : 's'} (Min {requiredGapDays})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-mono text-emerald-700">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    {completeGapDays} complete day{completeGapDays === 1 ? '' : 's'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{item.subjectName}</div>
                                <div className="font-mono text-[11px] text-slate-600">
                                  {item.subjectCode}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                                {item.batch ? `Batch ${item.batch}` : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-medium text-slate-900">
                                {item.enrolledCount}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {isEditing ? (
                                  <select
                                    aria-label={`Exam hall for ${item.subjectCode}`}
                                    value={editValues.hallId}
                                    onChange={(e) =>
                                      setEditValues({ ...editValues, hallId: e.target.value })
                                    }
                                    className="w-28 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                  >
                                    {halls.map((h) => (
                                      <option key={h.id} value={h.id}>
                                        {h.hallNumber} ({h.capacity})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div>
                                    <span className="font-medium text-slate-900">{item.hallNumber}</span>
                                    <span className="text-[11px] text-slate-600">
                                      {' '}
                                      (Cap: {item.hallCapacity})
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {isEditing ? (
                                  <select
                                    aria-label={`Invigilator for ${item.subjectCode}`}
                                    value={editValues.invigilatorId}
                                    onChange={(e) =>
                                      setEditValues({
                                        ...editValues,
                                        invigilatorId: e.target.value,
                                      })
                                    }
                                    className="w-44 max-w-[176px] px-2 py-1 text-xs border border-slate-300 rounded bg-white truncate"
                                  >
                                    {faculty.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name} ({f.department})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div>
                                    <span className="font-medium text-slate-900">
                                      {item.invigilatorName}
                                    </span>
                                    <span className="text-[11px] text-slate-600">
                                      {' '}
                                      · {item.invigilatorDept}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {hasConflict ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                    <AlertTriangle className="w-3.5 h-3.5" />{' '}
                                    {item.hasSundayViolation
                                      ? 'Sunday Violation'
                                      : item.hasSessionConsistencyViolation
                                      ? 'Mixed Session'
                                      : item.hasDepartmentDateViolation
                                      ? 'Same-Day Violation'
                                      : item.hasDepartmentGapViolation
                                      ? 'Gap Violation'
                                      : 'Conflict'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right no-print whitespace-nowrap">
                                {isEditing ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      data-testid={`dept-edit-save-${item.subjectCode}`}
                                      onClick={() => saveEdit(item.examId)}
                                      className="p-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                      title="Save changes"
                                      aria-label={`Save changes for ${item.subjectCode}`}
                                    >
                                      <Check className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelEdit}
                                      className="p-1 rounded bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                                      title="Cancel"
                                      aria-label={`Cancel editing ${item.subjectCode}`}
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    data-testid={`dept-edit-btn-${item.subjectCode}`}
                                    onClick={() => startEdit(item)}
                                    aria-label={`Edit ${item.subjectCode}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50 rounded cursor-pointer font-medium"
                                  >
                                    <Pencil className="w-3 h-3" /> Edit
                                  </button>
                                )}
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VISUAL DATE GRID VIEW */}
      {viewMode === 'grid' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm no-print">
          {/* Mobile / Tablet Stacked Card Layout */}
          <div className="lg:hidden divide-y divide-slate-200" data-testid="mobile-date-grid">
            {paginatedGridDates.map((date) => {
              const isSunday = isSundayDate(date);
              const weekday = getWeekdayName(date);
              const dateExams = filteredSchedule.filter((item) => item.date === date);
              if (isSunday && dateExams.length === 0) {
                return (
                  <div
                    key={date}
                    data-testid={`mobile-grid-sunday-${date}`}
                    className="p-4 space-y-2 bg-red-50 text-red-700 border-l-4 border-red-400"
                  >
                    <div className="flex items-center justify-between border-b border-red-200 pb-2">
                      <span className="font-mono text-xs font-bold text-red-700">
                        {formatDisplayDate(date)} ({date}) · Sunday
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                        {SUNDAY_HOLIDAY_LABEL}
                      </span>
                    </div>
                    <div className="py-2.5 px-3 border border-red-200 bg-red-100/60 rounded-lg text-xs font-semibold text-red-700 text-center">
                      {SUNDAY_HOLIDAY_LABEL} · Session: — · Hall: — · Invigilator: —
                    </div>
                  </div>
                );
              }

              return (
              <div key={date} className={`p-4 space-y-3 ${isSunday ? 'bg-red-50/70' : ''}`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className={`font-mono text-xs font-bold ${isSunday ? 'text-red-700' : 'text-slate-900'}`}>
                    {formatDisplayDate(date)} ({date}){weekday ? ` · ${weekday}` : ''}
                  </span>
                  {isSunday && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                      Sunday Violation
                    </span>
                  )}
                </div>
                {SESSIONS.map((session) => {
                  const slotExams = dateExams.filter((item) => item.session === session);
                  return (
                    <div key={session} className="space-y-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${getSessionBadgeClasses(
                          session
                        )}`}
                      >
                        {session}
                      </span>
                      {slotExams.length === 0 ? (
                        <div className="py-2.5 px-3 border border-dashed border-slate-200 rounded-lg text-xs text-slate-600 text-center">
                          No examination scheduled
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {slotExams.map((item) => {
                            const hasConflict = hasExamConflict(item);
                            return (
                              <div
                                key={item.examId}
                                className={`p-3 rounded-lg border text-xs ${
                                  hasConflict
                                    ? 'bg-red-50/60 border-red-200'
                                    : 'bg-slate-50/80 border-slate-200'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-semibold text-slate-900">{item.subjectName}</div>
                                    <div className="font-mono text-[11px] text-slate-600">
                                      {item.subjectCode} · {item.department}
                                    </div>
                                  </div>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-200/80 text-slate-800 shrink-0">
                                    {item.enrolledCount} stus
                                  </span>
                                </div>
                                <div className="mt-2 pt-1.5 border-t border-slate-200/70 grid grid-cols-2 gap-1 text-[11px] text-slate-700">
                                  <div>
                                    <span className="text-slate-600">Hall: </span>
                                    <span className="font-semibold text-slate-900">
                                      {item.hallNumber} ({item.hallCapacity})
                                    </span>
                                  </div>
                                  <div className="truncate">
                                    <span className="text-slate-600">Inv: </span>
                                    <span className="font-medium text-slate-900">{item.invigilatorName}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              );
            })}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-36">Exam Date</th>
                  {SESSIONS.map((session) => (
                    <th key={session} className={`py-3 px-4 ${getSessionHeaderClasses(session)}`}>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-xs font-semibold ${getSessionBadgeClasses(
                          session
                        )}`}
                      >
                        {session}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedGridDates.map((date) => {
                  const isSunday = isSundayDate(date);
                  const weekday = getWeekdayName(date);
                  const dateExams = filteredSchedule.filter((item) => item.date === date);
                  if (isSunday && dateExams.length === 0) {
                    return (
                      <tr
                        key={date}
                        data-testid={`grid-sunday-row-${date}`}
                        className="bg-red-50 text-red-700 font-semibold"
                      >
                        <td className="py-4 px-4 font-mono text-xs font-bold text-red-700 bg-red-50 whitespace-nowrap">
                          <div>{formatDisplayDate(date)}</div>
                          <div className="text-[11px] font-sans font-semibold text-red-600 mt-0.5">
                            Sunday ({date})
                          </div>
                        </td>
                        <td
                          colSpan={SESSIONS.length}
                          className="py-4 px-4 text-center text-red-700 bg-red-50"
                        >
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="text-xs font-bold tracking-wide text-red-700">
                              {SUNDAY_HOLIDAY_LABEL}
                            </span>
                            <span className="text-[11px] font-normal text-red-600">
                              Session: — · Halls: — · Invigilators: —
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                  <tr key={date} className={`align-top ${isSunday ? 'bg-red-50/50' : ''}`}>
                    <td
                      className={`py-4 px-4 font-mono text-xs font-bold whitespace-nowrap ${
                        isSunday ? 'text-red-700 bg-red-50' : 'text-slate-900 bg-slate-50/50'
                      }`}
                    >
                      <div>{formatDisplayDate(date)}</div>
                      {weekday && (
                        <div
                          className={`text-[11px] font-sans mt-0.5 ${
                            isSunday ? 'font-semibold text-red-600' : 'font-normal text-slate-500'
                          }`}
                        >
                          {weekday} ({date})
                        </div>
                      )}
                    </td>
                    {SESSIONS.map((session) => {
                      const slotExams = dateExams.filter((item) => item.session === session);

                      return (
                        <td
                          key={session}
                          className={`py-3 px-4 min-w-[300px] ${getSessionColumnTintClasses(session)}`}
                        >
                          {slotExams.length === 0 ? (
                            <div className="py-4 px-3 border border-dashed border-slate-200 rounded-lg text-xs text-slate-600 text-center">
                              No examination scheduled
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {slotExams.map((item) => {
                                const isEditing = editingExamId === item.examId;
                                const hasConflict = hasExamConflict(item);

                                return (
                                  <div
                                    key={item.examId}
                                    className={`p-3 rounded-lg border text-xs transition-all ${
                                      hasConflict
                                        ? 'bg-red-50/60 border-red-200'
                                        : 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2 mb-1.5">
                                      <div>
                                        <span className="font-semibold text-slate-900 text-xs">
                                          {item.subjectName}
                                        </span>
                                        <div className="font-mono text-[11px] text-slate-600">
                                          {item.subjectCode} · {item.department}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-200/80 text-slate-700">
                                          {item.enrolledCount} stus
                                        </span>
                                        {!isEditing && (
                                          <button
                                            type="button"
                                            onClick={() => startEdit(item)}
                                            aria-label={`Edit ${item.subjectCode}`}
                                            className="p-1 rounded text-slate-600 hover:text-blue-700 hover:bg-slate-200 cursor-pointer no-print"
                                            title="Edit date/session/hall/invigilator"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Inline Editing Form */}
                                    {isEditing ? (
                                      <div className="mt-2 pt-2 border-t border-slate-200 space-y-2">
                                        <div>
                                          <label
                                            htmlFor={`grid-date-${item.examId}`}
                                            className="block text-[10px] font-semibold text-slate-600 mb-0.5"
                                          >
                                            Date:
                                          </label>
                                          <input
                                            id={`grid-date-${item.examId}`}
                                            type="date"
                                            aria-label={`Edit date for ${item.subjectCode}`}
                                            value={editValues.date}
                                            onChange={(e) =>
                                              setEditValues({ ...editValues, date: e.target.value })
                                            }
                                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
                                          />
                                          {isSundayDate(editValues.date) && (
                                            <p className="mt-1 text-[10px] font-semibold text-red-700 leading-tight">
                                              Sundays are mandatory holidays ({SUNDAY_HOLIDAY_LABEL}).
                                            </p>
                                          )}
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`grid-session-${item.examId}`}
                                            className="block text-[10px] font-semibold text-slate-600 mb-0.5"
                                          >
                                            Session:
                                          </label>
                                          <select
                                            id={`grid-session-${item.examId}`}
                                            aria-label={`Edit session for ${item.subjectCode}`}
                                            value={editValues.session}
                                            onChange={(e) =>
                                              setEditValues({ ...editValues, session: e.target.value })
                                            }
                                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                          >
                                            {SESSIONS.map((s) => (
                                              <option key={s} value={s}>
                                                {s}
                                              </option>
                                            ))}
                                          </select>
                                          {editValues.session !== item.session && (
                                            <p className="mt-1 text-[10px] text-blue-700 leading-tight">
                                              Saving syncs all subjects in {item.department}
                                              {item.batch ? ` (Batch ${item.batch})` : ''}.
                                            </p>
                                          )}
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`grid-hall-${item.examId}`}
                                            className="block text-[10px] font-semibold text-slate-600 mb-0.5"
                                          >
                                            Hall:
                                          </label>
                                          <select
                                            id={`grid-hall-${item.examId}`}
                                            aria-label={`Edit hall for ${item.subjectCode}`}
                                            value={editValues.hallId}
                                            onChange={(e) =>
                                              setEditValues({ ...editValues, hallId: e.target.value })
                                            }
                                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                          >
                                            {halls.map((h) => (
                                              <option key={h.id} value={h.id}>
                                                {h.hallNumber} ({h.capacity})
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`grid-inv-${item.examId}`}
                                            className="block text-[10px] font-semibold text-slate-600 mb-0.5"
                                          >
                                            Invigilator:
                                          </label>
                                          <select
                                            id={`grid-inv-${item.examId}`}
                                            aria-label={`Edit invigilator for ${item.subjectCode}`}
                                            value={editValues.invigilatorId}
                                            onChange={(e) =>
                                              setEditValues({
                                                ...editValues,
                                                invigilatorId: e.target.value,
                                              })
                                            }
                                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                          >
                                            {faculty.map((f) => (
                                              <option key={f.id} value={f.id}>
                                                {f.name} ({f.department})
                                              </option>
                                            ))}
                                          </select>
                                        </div>

                                        {editError && (
                                          <div className="p-2 rounded bg-red-50 border border-red-200 text-[11px] text-red-900 space-y-1">
                                            <div className="font-medium">{editError}</div>
                                            {!isSundayDate(editValues.date) && (
                                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={editAllowOverride}
                                                  onChange={(e) =>
                                                    setEditAllowOverride(e.target.checked)
                                                  }
                                                  className="rounded text-red-700"
                                                />
                                                <span>Authorize Override</span>
                                              </label>
                                            )}
                                          </div>
                                        )}

                                        <div className="flex items-center gap-1.5 pt-1">
                                          <button
                                            type="button"
                                            onClick={() => saveEdit(item.examId)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer"
                                          >
                                            <Check className="w-3 h-3" /> Save
                                          </button>
                                          <button
                                            type="button"
                                            onClick={cancelEdit}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-200 hover:bg-slate-300 rounded cursor-pointer"
                                          >
                                            <X className="w-3 h-3" /> Cancel
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                                        <div>
                                          <span className="text-slate-600">Hall: </span>
                                          <span className="font-semibold text-slate-800">
                                            {item.hallNumber}
                                          </span>
                                          <span className="text-[10px] text-slate-600">
                                            {' '}
                                            ({item.hallCapacity})
                                          </span>
                                        </div>
                                        <div className="truncate">
                                          <span className="text-slate-600">Inv: </span>
                                          <span
                                            className="font-medium text-slate-800"
                                            title={item.invigilatorName}
                                          >
                                            {item.invigilatorName}
                                          </span>
                                        </div>
                                        {item.batch && (
                                          <div>
                                            <span className="text-slate-600">Batch: </span>
                                            <span className="text-slate-700">{item.batch}</span>
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* Conflict Flags if any */}
                                    {hasConflict && !isEditing && (
                                      <div className="mt-2 pt-1.5 border-t border-red-200 text-[10px] text-red-700 flex flex-col gap-0.5">
                                        {item.hasSundayViolation && (
                                          <span>• Scheduled on Sunday (mandatory holiday)</span>
                                        )}
                                        {item.hasStudentClash && <span>• Student timetable overlap</span>}
                                        {item.hasInvigilatorConflict && <span>• Invigilator double-booking</span>}
                                        {item.hasCapacityIssue && <span>• Hall capacity exceeded</span>}
                                        {item.hasHallDoubleBooking && <span>• Hall double-booked</span>}
                                        {item.hasSessionConsistencyViolation && (
                                          <span>• Mixed FN/AN session within batch</span>
                                        )}
                                        {item.hasDepartmentDateViolation && (
                                          <span>• Multiple exams in same department on this date</span>
                                        )}
                                        {item.hasDepartmentGapViolation && (
                                          <span>• Minimum department exam gap violated</span>
                                        )}
                                        {item.hasDepartmentIndependenceViolation && (
                                          <span>• Multiple departments share this date</span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredGridDates.length > 10 && (
            <PaginationBar
              totalItems={filteredGridDates.length}
              page={gridDatePage}
              pageSize={gridDatesPerPage}
              onPageChange={setGridDatePage}
              onPageSizeChange={setGridDatesPerPage}
              pageSizeOptions={[10, 25, 50]}
              itemLabel="exam dates"
            />
          )}
        </div>
      )}

      {/* CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div
          className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm no-print"
          data-testid="scheduler-calendar-view"
        >
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-900">
              Examination Schedule Calendar ({calendarWeeks.length} week{calendarWeeks.length === 1 ? '' : 's'})
            </span>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                Verified Slot
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" />
                FN Session
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-800" />
                AN Session
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                Pending Invigilator
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-600" />
                Conflict / Sunday Holiday
              </span>
            </div>
          </div>

          {calendarWeeks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No dates available in the examination schedule range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-[14.28%]">Monday</th>
                    <th className="py-2.5 px-3 w-[14.28%]">Tuesday</th>
                    <th className="py-2.5 px-3 w-[14.28%]">Wednesday</th>
                    <th className="py-2.5 px-3 w-[14.28%]">Thursday</th>
                    <th className="py-2.5 px-3 w-[14.28%]">Friday</th>
                    <th className="py-2.5 px-3 w-[14.28%]">Saturday</th>
                    <th className="py-2.5 px-3 w-[14.28%] text-red-700 bg-red-50/70">Sunday (Holiday)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {calendarWeeks.map((week, wIdx) => (
                    <tr key={wIdx} className="divide-x divide-slate-200 align-top">
                      {week.map((day) => {
                        if (day.isSunday) {
                          return (
                            <td
                              key={day.iso}
                              data-testid={`calendar-sunday-cell-${day.iso}`}
                              className="p-2.5 min-h-[112px] bg-red-50 text-red-700"
                            >
                              <div className="flex items-center justify-between text-xs font-mono font-bold">
                                <span>{day.dayNum} {day.monthShort}</span>
                                <span>Sun</span>
                              </div>
                              <div className="mt-3 rounded border border-red-200 bg-red-100/70 px-2 py-2 text-[10px] font-bold text-center text-red-700">
                                {SUNDAY_HOLIDAY_LABEL}
                              </div>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={day.iso}
                            className={`p-2.5 min-h-[112px] align-top ${
                              day.inRange ? 'bg-white' : 'bg-slate-50/60 opacity-70'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs mb-2">
                              <span className="font-mono font-semibold text-slate-900">
                                {day.dayNum} {day.monthShort}
                              </span>
                              {day.exams.length > 0 && (
                                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                  {day.exams.length} exam{day.exams.length === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>

                            {day.exams.length === 0 ? (
                              <div className="text-[11px] text-slate-400 py-2">
                                {day.inRange ? 'No exam' : ''}
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {day.exams.map((ex) => {
                                  const hasConflict = hasExamConflict(ex);
                                  const pendingInv = !ex.invigilatorId && !ex.facultyId;
                                  const isFN = String(ex.session || '').startsWith('FN');
                                  return (
                                    <button
                                      key={ex.examId}
                                      type="button"
                                      onClick={() => setInspectCalendarExam(ex)}
                                      className={`w-full text-left px-2 py-1.5 rounded border text-[11px] transition-colors cursor-pointer ${
                                        hasConflict
                                          ? 'bg-red-50 border-red-300 text-red-900 hover:bg-red-100'
                                          : pendingInv
                                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                          : isFN
                                          ? 'bg-blue-50 border-blue-200 text-blue-900 hover:bg-blue-100'
                                          : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1 font-mono font-semibold">
                                        <span className="truncate">{ex.subjectCode}</span>
                                        <span>{isFN ? 'FN' : 'AN'}</span>
                                      </div>
                                      <div className="truncate font-sans text-[10px] opacity-90">
                                        {ex.department}
                                        {ex.batch ? ` (${ex.batch})` : ''} · {ex.hallNumber}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewMode !== 'print' && (
        <PrintableTimetableView
          compactPrintOnly
          schedule={filteredSchedule}
          allScheduleCount={schedule.length}
          availableDates={dates}
          departmentFilter={filterDept}
          batchFilter={filterBatch}
          timetableConfirmed={timetableConfirmed}
        />
      )}

      <ViewDetailsModal
        open={Boolean(inspectCalendarExam)}
        title={
          inspectCalendarExam
            ? `${inspectCalendarExam.subjectCode} · ${inspectCalendarExam.subjectName}`
            : ''
        }
        subtitle={
          inspectCalendarExam
            ? `${formatDisplayDate(inspectCalendarExam.date)} · ${inspectCalendarExam.session}`
            : ''
        }
        onClose={() => setInspectCalendarExam(null)}
        fields={
          inspectCalendarExam
            ? [
                { label: 'Department', value: inspectCalendarExam.department },
                {
                  label: 'Academic Batch',
                  value: inspectCalendarExam.batch ? `Batch ${inspectCalendarExam.batch}` : '—',
                  mono: true,
                },
                { label: 'Examination Hall', value: inspectCalendarExam.hallNumber, mono: true },
                {
                  label: 'Students / Capacity',
                  value: `${inspectCalendarExam.enrolledCount} / ${inspectCalendarExam.hallCapacity}`,
                  mono: true,
                },
                {
                  label: 'Invigilator',
                  value: inspectCalendarExam.invigilatorName || 'Unassigned',
                },
                {
                  label: 'Status',
                  value: hasExamConflict(inspectCalendarExam) ? 'Conflict Detected' : 'Verified Slot',
                },
              ]
            : []
        }
      />
    </div>
  );
};
