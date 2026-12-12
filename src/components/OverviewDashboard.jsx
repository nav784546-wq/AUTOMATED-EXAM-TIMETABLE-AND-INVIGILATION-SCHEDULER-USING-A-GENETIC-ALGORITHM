import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Search,
  FilterX,
  Pencil,
  Crosshair,
  Eye,
  X,
  Clock,
  Loader2,
  Users,
  BarChart3,
  CalendarDays,
  Building2,
  Activity,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { DashboardSummary } from './DashboardSummary.jsx';
import { DashboardWidget } from './DashboardWidget.jsx';
import { ConflictHeatmapWidget } from './ConflictHeatmapWidget.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import { PageHeader } from './ui/PageHeader.jsx';
import { SortableHeader } from './ui/SortableHeader.jsx';
import {
  computeOverviewAnalytics,
  computeScopedDashboardSummary,
  filterScheduleByDepartmentAndSemester,
} from '../utils/dashboardMetrics.js';
import {
  EXAM_SESSIONS,
  SUNDAY_HOLIDAY_LABEL,
  formatShortDisplayDate,
  hasExamConflict,
  isSundayDate,
} from '../utils/scheduleHelpers.js';
import { sortTableRows, toggleSortState } from '../utils/tableExport.js';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { getSessionBadgeClasses } from '../utils/sessionStyles.js';
import { fetchSystemAuditLogs } from '../services/auditService.js';

const SESSIONS = EXAM_SESSIONS;

function isAssignmentPending(row, facultyById) {
  const invId = row.invigilatorId || row.facultyId;
  if (!invId || !row.invigilatorName || row.invigilatorName === 'N/A') return true;
  if (row.hasInvigilatorConflict) return true;
  const fac = facultyById.get(invId);
  if (fac && !fac.available) return true;
  return false;
}

const hasAssignmentConflict = hasExamConflict;

function StudentDistTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs">
      <div className="font-semibold text-slate-900">
        {d.department || `Batch ${d.batch}`}
      </div>
      <div className="text-slate-600 mt-0.5 font-mono tabular-nums">
        {d.count} student{d.count === 1 ? '' : 's'}
      </div>
    </div>
  );
}

function QuickEditExamModal({
  exam,
  halls,
  faculty,
  saving,
  errorMessage,
  allowOverride,
  onToggleOverride,
  onSave,
  onClose,
}) {
  const [date, setDate] = useState(exam?.date || '');
  const [session, setSession] = useState(exam?.session || SESSIONS[0]);
  const [hallId, setHallId] = useState(exam?.hallId || '');
  const [invigilatorId, setInvigilatorId] = useState(
    exam?.invigilatorId || exam?.facultyId || ''
  );

  useEffect(() => {
    if (!exam) return;
    setDate(exam.date || '');
    setSession(exam.session || SESSIONS[0]);
    setHallId(exam.hallId || '');
    setInvigilatorId(exam.invigilatorId || exam.facultyId || '');
  }, [exam]);

  const modalRef = useFocusTrap({
    isOpen: Boolean(exam),
    onClose: () => {
      if (!saving) onClose();
    },
  });

  if (!exam) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSave(
      exam.examId,
      {
        date,
        session,
        hallId,
        invigilatorId,
      },
      { allowOverride }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-edit-exam-title"
        tabIndex={-1}
        data-testid="quick-edit-exam-modal"
        className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl focus:outline-none"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <h3 id="quick-edit-exam-title" className="text-base font-semibold text-slate-900">
              Quick Edit Assignment
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 font-mono">
              {exam.subjectCode} · {exam.subjectName}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close quick edit dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label htmlFor="qe-date" className="block font-medium text-slate-700 mb-1">
              Exam Date
            </label>
            <input
              id="qe-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {isSundayDate(date) && (
              <p className="mt-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                {SUNDAY_HOLIDAY_LABEL}: Examinations cannot be scheduled on Sundays.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="qe-session" className="block font-medium text-slate-700 mb-1">
              Session
            </label>
            <select
              id="qe-session"
              value={session}
              onChange={(e) => setSession(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {SESSIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {session !== exam.session && (
              <p className="mt-1 text-[11px] text-blue-700">
                Changing session will sync all subjects in {exam.department}
                {exam.batch ? ` (Batch ${exam.batch})` : ''}.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="qe-hall" className="block font-medium text-slate-700 mb-1">
              Examination Hall
            </label>
            <select
              id="qe-hall"
              value={hallId}
              onChange={(e) => setHallId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hallNumber} ({h.building}, Cap: {h.capacity}){h.available === false ? ' [Unavailable]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="qe-invigilator" className="block font-medium text-slate-700 mb-1">
              Assigned Invigilator
            </label>
            <select
              id="qe-invigilator"
              value={invigilatorId}
              onChange={(e) => setInvigilatorId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Unassigned</option>
              {faculty.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.department}){f.available === false ? ' [On Leave]' : ''}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <div
              data-testid="quick-edit-error-banner"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 space-y-2"
            >
              <div className="flex items-start gap-1.5 font-medium">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              {!isSundayDate(date) && (
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(allowOverride)}
                    onChange={(e) => onToggleOverride?.(e.target.checked)}
                    className="rounded text-red-700"
                  />
                  <span>Authorize policy override for this edit</span>
                </label>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="quick-edit-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Assignment'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ExamDetailsModal({ exam, students = [], onClose }) {
  const modalRef = useFocusTrap({
    isOpen: Boolean(exam),
    onClose,
  });

  const matchingStudents = useMemo(() => {
    if (!exam) return [];
    const byEnrolled = students.filter(
      (st) => Array.isArray(st.enrolledSubjectIds) && st.enrolledSubjectIds.includes(exam.subjectId)
    );
    if (byEnrolled.length > 0) return byEnrolled;
    return students.filter((st) => {
      if (exam.department && st.department !== exam.department) return false;
      if (exam.batch && st.batch && st.batch !== exam.batch) return false;
      if (exam.section && st.section && st.section !== exam.section) return false;
      return true;
    });
  }, [exam, students]);

  if (!exam) return null;

  const hasIssue = hasAssignmentConflict(exam);
  const issues = [];
  if (exam.hasStudentClash) issues.push('Student cohort timetable clash');
  if (exam.hasInvigilatorConflict) issues.push('Invigilator unavailable or double-booked');
  if (exam.hasCapacityIssue) issues.push('Enrolled students exceed hall seating capacity');
  if (exam.hasHallDoubleBooking) issues.push('Examination hall double-booked in this slot');
  if (exam.hasDepartmentDateViolation)
    issues.push('Multiple examinations scheduled in same department on this calendar date');
  if (exam.hasDepartmentGapViolation)
    issues.push('Minimum gap days between consecutive examinations of this department violated');
  if (exam.hasDepartmentIndependenceViolation)
    issues.push('Multiple departments scheduled on the same date (disallowed by active policy)');
  if (exam.hasSessionConsistencyViolation)
    issues.push('Mixed FN/AN session within the same department and batch');
  if (exam.hasSundayViolation || isSundayDate(exam.date))
    issues.push(`Scheduled on Sunday (${SUNDAY_HOLIDAY_LABEL} — Sundays excluded)`);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-details-title"
        tabIndex={-1}
        data-testid="exam-details-modal"
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[86vh] flex flex-col shadow-xl focus:outline-none"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h3 id="exam-details-title" className="text-base font-semibold text-slate-900">
              {exam.subjectCode} · {exam.subjectName}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {exam.department}
              {exam.batch ? ` · Batch ${exam.batch}` : ''}
              {exam.semester ? ` · Sem ${exam.semester}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam details dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Scheduled Slot</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {exam.date} · {exam.session}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Assigned Hall &amp; Occupancy</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {exam.hallNumber} ({exam.enrolledCount} / {exam.hallCapacity} seats)
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Invigilator</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {exam.invigilatorName || 'Unassigned'}
                {exam.invigilatorDept ? ` · ${exam.invigilatorDept}` : ''}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Constraint Status</div>
              <div className="mt-0.5">
                {hasIssue ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                    <AlertTriangle className="w-3.5 h-3.5" /> Conflict Detected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Slot
                  </span>
                )}
              </div>
            </div>
          </div>

          {issues.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-900 space-y-1">
              <div className="font-semibold">Active Violations:</div>
              {issues.map((msg) => (
                <div key={msg} className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-700" />
                Matching Student Roster ({matchingStudents.length})
              </span>
              {matchingStudents.length > 50 && (
                <span className="text-slate-500">Showing first 50 students</span>
              )}
            </div>
            {matchingStudents.length === 0 ? (
              <div className="p-4 text-center text-slate-500">
                No individual student records matched this subject/cohort. Enrolled count: {exam.enrolledCount}.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3">Reg. No</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Batch · Section</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {matchingStudents.slice(0, 50).map((stu) => (
                      <tr key={stu.id}>
                        <td className="py-1.5 px-3 font-mono text-slate-800">{stu.regNo}</td>
                        <td className="py-1.5 px-3 text-slate-900">{stu.name}</td>
                        <td className="py-1.5 px-3 text-slate-600">
                          Batch {stu.batch} · {stu.section}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/60 flex justify-end rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export const OverviewDashboard = ({
  gaResult,
  halls,
  faculty,
  students,
  departments,
  departmentRecords = [],
  batches = [],
  subjects = [],
  policy = {},
  availableDates = [],
  optimizationRuns = [],
  adminEmail = '',
  adminUid = '',
  isGARunning = false,
  onRunGA,
  onUpdateScheduledExam,
  onBatchApplyQuickFix,
  onNavigate,
  selectedDepartment: controlledDepartment,
  onSelectDepartment,
  selectedBatch: controlledBatch,
  onSelectBatch,
}) => {
  const [localDepartment, setLocalDepartment] = useState('ALL');
  const [selectedSemester, setSelectedSemester] = useState('ALL');
  const [localBatch, setLocalBatch] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortState, setSortState] = useState({ key: 'date', direction: 'asc' });

  const [studentChartMode, setStudentChartMode] = useState('department');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null);
  const [auditActivities, setAuditActivities] = useState(null);

  const selectedDepartment =
    controlledDepartment !== undefined ? controlledDepartment : localDepartment;
  const selectedBatch =
    controlledBatch !== undefined ? controlledBatch : localBatch;

  const setSelectedDepartment = (nextDept) => {
    if (onSelectDepartment) {
      onSelectDepartment(nextDept);
    } else {
      setLocalDepartment(nextDept);
    }
  };

  const setSelectedBatch = (nextBatch) => {
    if (onSelectBatch) {
      onSelectBatch(nextBatch);
    } else {
      setLocalBatch(nextBatch);
    }
  };

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [locateCellRequest, setLocateCellRequest] = useState(null);
  const [quickEditExam, setQuickEditExam] = useState(null);
  const [quickEditSaving, setQuickEditSaving] = useState(false);
  const [quickEditError, setQuickEditError] = useState('');
  const [quickEditAllowOverride, setQuickEditAllowOverride] = useState(false);
  const [detailsExam, setDetailsExam] = useState(null);

  useEffect(() => {
    let active = true;
    if (!adminEmail && !adminUid) return undefined;
    fetchSystemAuditLogs({
      requesterEmail: adminEmail,
      requesterUid: adminUid,
      limit: 6,
    })
      .then((res) => {
        if (active && Array.isArray(res?.logs)) {
          setAuditActivities(res.logs);
        }
      })
      .catch(() => {
        // Non-Super-Admin accounts cleanly fall back to optimization run history
      });
    return () => {
      active = false;
    };
  }, [adminEmail, adminUid]);

  const facultyById = useMemo(
    () => new Map((faculty || []).map((f) => [f.id, f])),
    [faculty]
  );

  const summaryStats = useMemo(
    () =>
      computeScopedDashboardSummary({
        schedule: gaResult.schedule,
        halls,
        faculty,
        students,
        departments,
        batches,
        subjects,
        conflicts: gaResult.conflicts,
        selectedDepartment,
        selectedSemester,
        selectedBatch,
      }),
    [
      gaResult.schedule,
      gaResult.conflicts,
      halls,
      faculty,
      students,
      departments,
      batches,
      subjects,
      selectedDepartment,
      selectedSemester,
      selectedBatch,
    ]
  );

  const analytics = useMemo(
    () =>
      computeOverviewAnalytics({
        schedule: gaResult.schedule,
        students,
        subjects,
        halls,
        departments,
        batches,
        availableDates,
        selectedDepartment,
        selectedBatch,
        selectedSemester,
      }),
    [
      gaResult.schedule,
      students,
      subjects,
      halls,
      departments,
      batches,
      availableDates,
      selectedDepartment,
      selectedBatch,
      selectedSemester,
    ]
  );

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const scoped = filterScheduleByDepartmentAndSemester({
      schedule: gaResult.schedule,
      subjects,
      department: selectedDepartment,
      semester: selectedSemester,
      batch: selectedBatch,
    });
    const matched = scoped.filter((row) => {
      const hasConflict = hasAssignmentConflict(row);
      const isPending = isAssignmentPending(row, facultyById);

      if (statusFilter === 'CONFLICT' && !hasConflict) return false;
      if (statusFilter === 'PENDING' && !isPending) return false;
      if (statusFilter === 'VERIFIED' && (hasConflict || isPending)) return false;

      if (!q) return true;
      return (
        String(row.subjectName || '').toLowerCase().includes(q) ||
        String(row.subjectCode || '').toLowerCase().includes(q) ||
        String(row.hallNumber || '').toLowerCase().includes(q) ||
        String(row.invigilatorName || '').toLowerCase().includes(q) ||
        String(row.department || '').toLowerCase().includes(q) ||
        String(row.batch || '').toLowerCase().includes(q)
      );
    });
    return sortTableRows(matched, sortState, {
      date: (r) => `${r.date || ''} ${String(r.session || '').startsWith('FN') ? '0' : '1'}`,
      subject: (r) => r.subjectName || r.subjectCode || '',
      students: (r) => Number(r.enrolledCount || 0),
      hall: (r) => r.hallNumber || '',
      capacity: (r) => Number(r.hallCapacity || 0),
      invigilator: (r) => r.invigilatorName || '',
    });
  }, [
    gaResult.schedule,
    subjects,
    selectedDepartment,
    selectedSemester,
    selectedBatch,
    statusFilter,
    searchQuery,
    facultyById,
    sortState,
  ]);

  useEffect(() => {
    setPage(1);
  }, [selectedDepartment, selectedSemester, selectedBatch, statusFilter, searchQuery]);

  const paginatedAssignments = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAssignments.slice(start, start + pageSize);
  }, [filteredAssignments, page, pageSize]);

  const displayedUpcomingExams = useMemo(() => {
    if (!selectedCalendarDate) return analytics.upcomingExams.slice(0, 6);
    return analytics.upcomingExams.filter((ex) => ex.date === selectedCalendarDate);
  }, [analytics.upcomingExams, selectedCalendarDate]);

  const recentActivities = useMemo(() => {
    if (Array.isArray(auditActivities) && auditActivities.length > 0) {
      return auditActivities.slice(0, 6).map((log) => ({
        id: log.id,
        title: log.summary || log.action,
        actor: log.actorEmail || 'Administrator',
        category: log.category || 'SYSTEM',
        outcome: log.outcome || 'SUCCESS',
        timestamp: log.createdAt || '',
      }));
    }
    return (optimizationRuns || []).slice(0, 6).map((run) => ({
      id: run.id,
      title: `GA Timetable Run · Fitness ${run.bestFitness ?? 0} (${run.scheduledCount ?? 0} exams)`,
      actor: run.actorEmail || 'GA Engine',
      category: 'TIMETABLE',
      outcome: (run.totalHardViolations || 0) === 0 ? 'SUCCESS' : 'WARNING',
      timestamp: run.createdAt || '',
    }));
  }, [auditActivities, optimizationRuns]);

  const handleLocateInHeatmap = (row) => {
    setLocateCellRequest({
      examId: row.examId,
      slotKey: `${row.date}|${row.session}`,
      nonce: Date.now(),
    });
    const el = document.querySelector('[data-testid="conflict-heatmap-widget"]');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSaveQuickEdit = async (examId, updates, opts = {}) => {
    if (!onUpdateScheduledExam) return;
    setQuickEditSaving(true);
    setQuickEditError('');
    try {
      const ok = await onUpdateScheduledExam(examId, updates, {
        allowOverride: Boolean(opts.allowOverride),
        onValidationError: (msg) => setQuickEditError(msg || 'Invalid assignment update.'),
      });
      if (ok !== false) {
        setQuickEditExam(null);
        setQuickEditError('');
        setQuickEditAllowOverride(false);
      }
    } finally {
      setQuickEditSaving(false);
    }
  };

  const studentChartData =
    studentChartMode === 'department'
      ? analytics.studentByDepartment
      : analytics.studentByBatch;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: 'ExamGrid' }, { label: 'Examination Control Overview' }]}
        title="Examination Control Overview"
        description="Monitor timetable integrity, department and batch distributions, hall utilization, and upcoming exam schedules."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate?.('reports')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Reports &amp; Exports
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('exam-scheduler')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Visual Scheduler
            </button>
          </>
        }
      />

      {/* Consolidated Primary 4-KPI Row + Secondary 6-Card Academic Inventory Grid */}
      <DashboardSummary
        totalStudents={summaryStats.totalStudents}
        activeDepartments={summaryStats.activeDepartments}
        totalBatches={summaryStats.totalBatches}
        totalSubjects={summaryStats.totalSubjects}
        scheduledExams={summaryStats.totalScheduledExams}
        totalFaculty={summaryStats.totalFaculty}
        availableClassrooms={summaryStats.availableClassrooms}
        totalClassrooms={summaryStats.totalClassrooms}
        pendingInvigilations={summaryStats.pendingInvigilations}
        hallUtilizationRate={summaryStats.hallUtilizationRate}
        totalHardViolations={summaryStats.totalHardViolations}
        departmentWarnings={summaryStats.departmentWarnings}
        bestFitness={gaResult.bestFitness ?? 0}
        convergedAtGeneration={gaResult.convergedAtGeneration ?? 0}
        executionTimeMs={gaResult.executionTimeMs ?? 0}
        workloadStdDev={gaResult.conflicts?.workloadStdDev ?? 0}
        isFiltered={summaryStats.isFiltered}
      />

      {/* Synchronized Department, Batch & Semester Cross-Filter Indicator */}
      {(selectedDepartment !== 'ALL' || selectedSemester !== 'ALL' || selectedBatch !== 'ALL') && (
        <div
          data-testid="active-department-filter-banner"
          className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Active Dashboard Scope:</span>
            {selectedDepartment !== 'ALL' && (
              <span className="font-semibold bg-white border border-blue-200 px-2.5 py-0.5 rounded-md text-blue-800">
                {selectedDepartment}
              </span>
            )}
            {selectedBatch !== 'ALL' && (
              <span className="font-semibold bg-white border border-blue-200 px-2.5 py-0.5 rounded-md text-blue-800 font-mono">
                Batch {selectedBatch}
              </span>
            )}
            {selectedSemester !== 'ALL' && (
              <span className="font-semibold bg-white border border-blue-200 px-2.5 py-0.5 rounded-md text-blue-800">
                Semester {selectedSemester}
              </span>
            )}
            <span className="text-blue-800 font-mono tabular-nums">
              ({filteredAssignments.length} matching assignment{filteredAssignments.length === 1 ? '' : 's'})
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedDepartment('ALL');
              setSelectedBatch('ALL');
              setSelectedSemester('ALL');
            }}
            data-testid="clear-department-filter-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-blue-800 bg-white border border-blue-300 rounded-lg hover:bg-blue-100 cursor-pointer"
          >
            <FilterX className="w-3.5 h-3.5" />
            Clear Filters
          </button>
        </div>
      )}

      {/* Interactive Department Exam Distribution Chart */}
      <DashboardWidget
        schedule={gaResult.schedule}
        departments={departments}
        subjects={subjects}
        batches={batches}
        selectedDepartment={selectedDepartment}
        onSelectDepartment={setSelectedDepartment}
        selectedSemester={selectedSemester}
        onSelectSemester={setSelectedSemester}
        selectedBatch={selectedBatch}
        onSelectBatch={setSelectedBatch}
      />

      {/* Analytics Row 1: Student Distribution + FN/AN Session Split & Hall Utilization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Student Distribution by Department or Batch */}
        <section
          aria-label="Student Distribution Analytics"
          data-testid="overview-student-distribution"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-700" />
                Student Distribution
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any bar to cross-filter by {studentChartMode === 'department' ? 'department' : 'academic batch'}
              </p>
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setStudentChartMode('department')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  studentChartMode === 'department'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Department
              </button>
              <button
                type="button"
                onClick={() => setStudentChartMode('batch')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  studentChartMode === 'batch'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Batch
              </button>
            </div>
          </div>

          {studentChartData.length === 0 ? (
            <div className="h-44 border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-500">
              No enrolled student records available for the current filter.
            </div>
          ) : (
            <div className="h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={studentChartData}
                  margin={{ top: 6, right: 12, left: 0, bottom: 4 }}
                  barCategoryGap="24%"
                  onClick={(state) => {
                    const item = state?.activePayload?.[0]?.payload;
                    if (!item) return;
                    if (studentChartMode === 'department' && item.department) {
                      setSelectedDepartment(
                        selectedDepartment === item.department ? 'ALL' : item.department
                      );
                    } else if (studentChartMode === 'batch' && item.batch) {
                      setSelectedBatch(selectedBatch === item.batch ? 'ALL' : item.batch);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey={studentChartMode === 'department' ? 'shortDept' : 'batch'}
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={30}
                  />
                  <Tooltip content={<StudentDistTooltip />} />
                  <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={42}>
                    {studentChartData.map((entry, idx) => {
                      const active =
                        studentChartMode === 'department'
                          ? selectedDepartment === entry.department
                          : selectedBatch === entry.batch;
                      return (
                        <Cell
                          key={entry.department || entry.batch || idx}
                          fill={active ? '#0F172A' : '#1E3A8A'}
                          className="cursor-pointer"
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* FN vs AN Session Distribution & Top Hall Utilization */}
        <section
          aria-label="Session Split and Hall Utilization"
          data-testid="overview-session-hall-panel"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-700" />
                FN &amp; AN Session Distribution
              </h2>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {analytics.sessionDistribution.total} total slot
                {analytics.sessionDistribution.total === 1 ? '' : 's'}
              </span>
            </div>

            <div className="space-y-2">
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  style={{ width: `${analytics.sessionDistribution.fnPercent}%` }}
                  className="bg-blue-700 transition-all"
                  title={`FN: ${analytics.sessionDistribution.fnCount}`}
                />
                <div
                  style={{ width: `${analytics.sessionDistribution.anPercent}%` }}
                  className="bg-[#0F172A] transition-all"
                  title={`AN: ${analytics.sessionDistribution.anCount}`}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-700 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-700 inline-block" />
                  FN Forenoon: {analytics.sessionDistribution.fnCount} ({analytics.sessionDistribution.fnPercent}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0F172A] inline-block" />
                  AN Afternoon: {analytics.sessionDistribution.anCount} ({analytics.sessionDistribution.anPercent}%)
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-700" />
                Examination Hall Peak Utilization
              </h3>
              <button
                type="button"
                onClick={() => onNavigate?.('halls')}
                className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Manage Halls
              </button>
            </div>
            {analytics.hallUtilization.length === 0 ? (
              <p className="text-xs text-slate-500">No examination halls configured yet.</p>
            ) : (
              <div className="space-y-2.5">
                {analytics.hallUtilization.slice(0, 4).map((hall) => (
                  <div key={hall.id || hall.hallNumber} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-slate-800">
                        {hall.hallNumber}{' '}
                        <span className="font-sans text-slate-500">· {hall.examCount} exams</span>
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {hall.peakEnrolled}/{hall.capacity} ({hall.utilizationPct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${hall.utilizationPct}%` }}
                        className={`h-full rounded-full ${
                          hall.utilizationPct >= 95
                            ? 'bg-red-600'
                            : hall.utilizationPct >= 75
                            ? 'bg-blue-700'
                            : 'bg-emerald-600'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Analytics Row 2: Interactive Schedule Calendar + Upcoming Exams + Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Interactive Examination Schedule Calendar + Filtered Upcoming List */}
        <section
          aria-label="Examination Schedule Calendar and Upcoming Exams"
          data-testid="overview-calendar-panel"
          className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-blue-700" />
                Examination Schedule Calendar
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click a date to inspect scheduled sessions · Sundays are highlighted as holidays
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedCalendarDate && (
                <button
                  type="button"
                  onClick={() => setSelectedCalendarDate(null)}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Show All Dates
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate?.('exam-scheduler')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Open Visual Scheduler
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {analytics.calendarDays.length === 0 ? (
            <div className="py-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
              No examination dates configured yet. Configure date slots in the GA Scheduler.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-2">
              {analytics.calendarDays.map((day) => {
                const isSelected = selectedCalendarDate === day.iso;
                const compactDate = new Date(`${day.iso}T00:00:00Z`).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  timeZone: 'UTC',
                });
                if (day.isSunday) {
                  return (
                    <div
                      key={day.iso}
                      title={`${day.displayDot} · ${SUNDAY_HOLIDAY_LABEL}`}
                      data-testid={`overview-calendar-sunday-${day.iso}`}
                      className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-red-700"
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                        <span className="font-mono tabular-nums whitespace-nowrap">{compactDate}</span>
                        <span className="shrink-0">Sun</span>
                      </div>
                      <div className="mt-1.5 text-[10px] font-bold tracking-tight leading-tight">
                        {SUNDAY_HOLIDAY_LABEL}
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={day.iso}
                    type="button"
                    title={day.displayDot}
                    onClick={() =>
                      setSelectedCalendarDate(isSelected ? null : day.iso)
                    }
                    className={`text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50'
                        : day.hasConflict
                        ? 'border-amber-300 bg-amber-50/70 hover:bg-amber-50'
                        : day.totalExams > 0
                        ? 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50/60 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {compactDate}
                      </span>
                      <span className="text-slate-500 shrink-0">{day.dayShort}</span>
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] tabular-nums">
                      {day.totalExams > 0 ? (
                        <span className={day.hasConflict ? 'text-amber-800 font-semibold' : 'text-blue-700 font-semibold'}>
                          {day.totalExams} exam{day.totalExams === 1 ? '' : 's'}
                          {day.fnExams > 0 || day.anExams > 0
                            ? ` · ${day.fnExams}F/${day.anExams}A`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400">Open date</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Upcoming Examinations Strip */}
          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-800">
                {selectedCalendarDate
                  ? `Examinations on ${formatShortDisplayDate(selectedCalendarDate)}`
                  : 'Upcoming Examinations'}
              </h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {displayedUpcomingExams.length} shown
              </span>
            </div>
            {displayedUpcomingExams.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No scheduled examinations for the selected date filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {displayedUpcomingExams.slice(0, 6).map((ex) => (
                  <button
                    key={ex.examId}
                    type="button"
                    onClick={() => setDetailsExam(ex)}
                    className="text-left border border-slate-200 rounded-lg px-3 py-2 hover:bg-slate-50 hover:border-blue-300 transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {ex.subjectCode} · {ex.subjectName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {ex.department}
                        {ex.batch ? ` · Batch ${ex.batch}` : ''} · Hall {ex.hallNumber}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                      <div className="text-slate-800 font-medium">{formatShortDisplayDate(ex.date)}</div>
                      <div className="text-blue-700 font-semibold">
                        {String(ex.session || '').startsWith('FN') ? 'FN' : 'AN'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Recent Administrative Activities */}
        <section
          aria-label="Recent Administrative Activities"
          data-testid="overview-recent-activities"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-blue-700" />
                Recent Activities
              </h2>
              <button
                type="button"
                onClick={() => onNavigate?.('admin-management')}
                className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Audit Trail
              </button>
            </div>

            {recentActivities.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No recent optimization runs or administrative events recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentActivities.map((act) => (
                  <li key={act.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-xs font-medium text-slate-900 leading-snug">
                      {act.title}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{act.actor}</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {act.category}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Need conflict diagnostics?</span>
            <button
              type="button"
              onClick={() => onNavigate?.('conflicts')}
              className="font-medium text-blue-700 hover:underline cursor-pointer"
            >
              View Conflict Report
            </button>
          </div>
        </section>
      </div>

      {/* Synchronized Conflict Heatmap + Quick Fix & Batch Auto-Resolve */}
      <ConflictHeatmapWidget
        schedule={gaResult.schedule}
        subjects={subjects}
        students={students}
        halls={halls}
        faculty={faculty}
        departments={departmentRecords.length > 0 ? departmentRecords : departments}
        policy={policy}
        availableDates={availableDates}
        selectedDepartment={selectedDepartment}
        onSelectDepartment={setSelectedDepartment}
        locateCellRequest={locateCellRequest}
        onApplyQuickFix={onUpdateScheduledExam}
        onBatchApplyQuickFix={onBatchApplyQuickFix}
        onNavigate={onNavigate}
      />

      {/* Real-Time Room & Invigilation Assignments Table with Search, Filter, Actions & Pagination */}
      <div
        data-testid="overview-assignments-card"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Real-Time Room &amp; Invigilation Assignments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live timetable allocations synchronized with department filters and conflict resolution
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                View Full Report
              </button>
              <button
                type="button"
                disabled={isGARunning}
                onClick={onRunGA}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {isGARunning ? 'Optimizing...' : 'Re-Run Optimizer'}
              </button>
            </div>
          </div>

          {/* Search & Status Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subject, code, hall, invigilator..."
                  aria-label="Search assignments table"
                  data-testid="assignments-search-input"
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <label htmlFor="assignments-status-filter" className="sr-only">
                Filter assignments by status
              </label>
              <select
                id="assignments-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                data-testid="assignments-status-filter"
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">All Assignments</option>
                <option value="CONFLICT">Conflicts Only</option>
                <option value="VERIFIED">Verified Assignments</option>
                <option value="PENDING">Pending Assignments</option>
              </select>

              {(searchQuery || statusFilter !== 'ALL' || selectedDepartment !== 'ALL' || selectedBatch !== 'ALL' || selectedSemester !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setSelectedDepartment('ALL');
                    setSelectedBatch('ALL');
                    setSelectedSemester('ALL');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
              )}
            </div>

            <span className="text-xs text-slate-600 font-mono tabular-nums">
              {filteredAssignments.length} of {gaResult.schedule.length} assignment(s)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr className="text-xs font-medium text-slate-600">
                <SortableHeader
                  label="Date & Session"
                  sortKey="date"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Subject"
                  sortKey="subject"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Students"
                  sortKey="students"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Hall"
                  sortKey="hall"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Capacity"
                  sortKey="capacity"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Invigilator"
                  sortKey="invigilator"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {paginatedAssignments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-600">
                    No room or invigilation assignments match the current search and filters.
                  </td>
                </tr>
              ) : (
                paginatedAssignments.map((row) => {
                  const hasIssue = hasAssignmentConflict(row);
                  const isPending = isAssignmentPending(row, facultyById);

                  return (
                    <tr
                      key={row.examId}
                      data-testid={`assignment-row-${row.subjectCode}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatShortDisplayDate(row.date)}
                        </div>
                        <span
                          className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[11px] font-semibold ${getSessionBadgeClasses(
                            row.session
                          )}`}
                        >
                          {row.session}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{row.subjectName}</div>
                        <div className="text-xs text-slate-600 font-mono">
                          {row.subjectCode} · {row.department}
                          {row.batch ? ` · Batch ${row.batch}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.enrolledCount}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {row.hallNumber}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.hallCapacity}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900">{row.invigilatorName || 'Unassigned'}</div>
                        <div className="text-xs text-slate-600">{row.invigilatorDept || '—'}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {hasIssue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Conflict
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            Pending
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setQuickEditError('');
                              setQuickEditAllowOverride(false);
                              setQuickEditExam(row);
                            }}
                            title="Quick edit date, session, hall, or invigilator"
                            aria-label={`Quick edit ${row.subjectCode}`}
                            data-testid={`quick-edit-btn-${row.subjectCode}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLocateInHeatmap(row)}
                            title="Locate slot in Conflict Heatmap"
                            aria-label={`Locate ${row.subjectCode} in heatmap`}
                            data-testid={`locate-heatmap-btn-${row.subjectCode}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Crosshair className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Locate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailsExam(row)}
                            title="View full assignment details"
                            aria-label={`View details for ${row.subjectCode}`}
                            data-testid={`view-details-btn-${row.subjectCode}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={filteredAssignments.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="assignments"
        />
      </div>

      <QuickEditExamModal
        exam={quickEditExam}
        halls={halls}
        faculty={faculty}
        saving={quickEditSaving}
        errorMessage={quickEditError}
        allowOverride={quickEditAllowOverride}
        onToggleOverride={setQuickEditAllowOverride}
        onSave={handleSaveQuickEdit}
        onClose={() => {
          setQuickEditExam(null);
          setQuickEditError('');
          setQuickEditAllowOverride(false);
        }}
      />

      <ExamDetailsModal
        exam={detailsExam}
        students={students}
        onClose={() => setDetailsExam(null)}
      />
    </div>
  );
};
