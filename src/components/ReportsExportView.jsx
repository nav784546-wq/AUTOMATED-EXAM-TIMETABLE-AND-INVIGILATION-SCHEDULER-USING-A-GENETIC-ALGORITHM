import React, { useMemo, useState } from 'react';
import { Download, FileDown, FileSpreadsheet, Presentation, Printer, Search, Table2 } from 'lucide-react';
import { downloadTimetableCSV } from '../utils/exportReport.js';
import {
  exportDepartmentTimetableToExcel,
  formatExcelDateDDMMYYYY,
} from '../utils/excelTimetableExport.js';
import { downloadTimetablePDF } from '../utils/timetablePrintPdf.js';
import { getSessionBadgeClasses } from '../utils/sessionStyles.js';
import { PrintableTimetableView } from './PrintableTimetableView.jsx';
import { filterScheduleByDepartmentAndBatch, resolveItemBatch } from '../utils/batchSubjectSync.js';
import {
  expandScheduleWithSundayHolidays,
  getWeekdayName,
  SUNDAY_HOLIDAY_LABEL,
  enumerateDatesInRange,
} from '../utils/scheduleHelpers.js';
import { formatDisplayDate, parseExamDate } from '../utils/conflictEvaluator.js';
import { PageHeader } from './ui/PageHeader.jsx';

export const ReportsExportView = ({
  gaResult,
  departments = [],
  batches = [],
  subjects = [],
  availableDates: configDates = [],
  activeDepartmentFilter,
  activeBatchFilter,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState(activeDepartmentFilter || 'ALL');
  const [batchFilter, setBatchFilter] = useState(activeBatchFilter || 'ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'print'
  const [exportFeedback, setExportFeedback] = useState(null);

  React.useEffect(() => {
    if (activeDepartmentFilter !== undefined) {
      setDeptFilter(activeDepartmentFilter || 'ALL');
    }
  }, [activeDepartmentFilter]);

  React.useEffect(() => {
    if (activeBatchFilter !== undefined) {
      setBatchFilter(activeBatchFilter || 'ALL');
    }
  }, [activeBatchFilter]);

  const schedule = gaResult.schedule || [];
  const subjectById = useMemo(
    () => new Map((subjects || []).map((s) => [s.id, s])),
    [subjects]
  );

  const availableDepts = useMemo(() => {
    const set = new Set(departments || []);
    schedule.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return Array.from(set).filter(Boolean).sort();
  }, [departments, schedule]);

  const availableBatches = useMemo(() => {
    const set = new Set(batches || []);
    schedule.forEach((r) => {
      const b = resolveItemBatch(r, subjectById);
      if (b) set.add(b);
    });
    return Array.from(set).filter(Boolean).sort();
  }, [batches, schedule, subjectById]);

  const availableDates = useMemo(() => {
    const calendarDates = enumerateDatesInRange(schedule, { availableDates: configDates });
    if (calendarDates.length > 0) {
      return calendarDates.map((d) => d.iso);
    }
    return Array.from(new Set(schedule.map((r) => r.date).filter(Boolean))).sort();
  }, [schedule, configDates]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cohortScoped = filterScheduleByDepartmentAndBatch({
      schedule,
      subjects,
      department: deptFilter,
      batch: batchFilter,
    });
    return cohortScoped.filter((row) => {
      if (dateFilter !== 'ALL' && row.date !== dateFilter) return false;
      if (!q) return true;
      return (
        String(row.subjectCode || '').toLowerCase().includes(q) ||
        String(row.subjectName || '').toLowerCase().includes(q) ||
        String(row.hallNumber || '').toLowerCase().includes(q) ||
        String(row.invigilatorName || '').toLowerCase().includes(q) ||
        String(row.department || '').toLowerCase().includes(q) ||
        String(resolveItemBatch(row, subjectById) || '').toLowerCase().includes(q)
      );
    });
  }, [schedule, subjects, subjectById, search, deptFilter, batchFilter, dateFilter]);

  const displayedReportRows = useMemo(() => {
    if (search.trim()) return filteredRows;
    const expanded = expandScheduleWithSundayHolidays(filteredRows, {
      availableDates: dateFilter === 'ALL' ? configDates : [],
    });
    if (dateFilter !== 'ALL') {
      const parsedFilter = parseExamDate(dateFilter);
      if (parsedFilter?.isSunday) {
        return expandScheduleWithSundayHolidays([], {
          startDate: parsedFilter.iso,
          endDate: parsedFilter.iso,
        });
      }
      return filteredRows;
    }
    return expanded;
  }, [filteredRows, search, dateFilter, configDates]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', tabId: 'overview' },
          { label: 'Administration' },
          { label: 'Reports and Exports' },
        ]}
        onNavigate={onNavigate}
        title="Reports & Timetable Exports"
        description="Filter examination timetables by department, academic batch, or exam date and export print-ready PDF, Excel, or CSV reports."
        actions={
          onNavigate ? (
            <button
              type="button"
              data-testid="reports-open-presentation-btn"
              onClick={() => onNavigate('presentation')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-3.5 h-3.5 text-blue-700" />
              Project Slideshow
            </button>
          ) : null
        }
      />
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search course, hall, invigilator..."
              aria-label="Search timetable report"
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Department Filter */}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter by department"
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Departments</option>
            {availableDepts.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          {/* Batch / Academic Year Filter */}
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            aria-label="Filter by academic year batch"
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Academic Years</option>
            {availableBatches.map((b) => (
              <option key={b} value={b}>
                Batch {b}
              </option>
            ))}
          </select>

          {/* Date Filter */}
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by exam date"
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
          >
            <option value="ALL">All Exam Dates</option>
            {availableDates.map((d) => {
              const parsed = parseExamDate(d);
              return (
                <option key={d} value={d}>
                  {parsed?.isSunday ? `${d} (Sun · HOLIDAY)` : d}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              data-testid="reports-view-table-btn"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-blue-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table View
            </button>
            <button
              type="button"
              data-testid="reports-view-print-btn"
              onClick={() => setViewMode('print')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'print'
                  ? 'bg-white text-blue-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              Print Preview
            </button>
          </div>
          {viewMode !== 'print' && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </button>
              <button
                type="button"
                data-testid="reports-export-pdf-btn"
                disabled={filteredRows.length === 0}
                onClick={() => {
                  setExportFeedback(null);
                  try {
                    const res = downloadTimetablePDF(filteredRows, {
                      layoutMode: 'department',
                      includeVenueAndInvigilator: true,
                      orientation: 'landscape',
                      departmentFilter: deptFilter,
                      academicBatch: batchFilter !== 'ALL' ? batchFilter : undefined,
                      availableDates: configDates,
                    });
                    setExportFeedback({
                      type: 'success',
                      message: `Downloaded ${res.filename} (${res.rowCount} examinations).`,
                    });
                  } catch (err) {
                    setExportFeedback({
                      type: 'error',
                      message: err instanceof Error ? err.message : 'PDF export failed.',
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                Download PDF
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              downloadTimetableCSV(filteredRows, 'examgrid_full_timetable.csv', {
                availableDates: configDates,
              })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            data-testid="reports-export-excel-btn"
            disabled={filteredRows.length === 0}
            onClick={async () => {
              setExportFeedback(null);
              try {
                const res = await exportDepartmentTimetableToExcel(filteredRows, availableDepts, {
                  exportScope: deptFilter !== 'ALL' ? 'CURRENT' : 'ALL',
                  currentDepartment: deptFilter,
                  academicBatch: batchFilter !== 'ALL' ? batchFilter : undefined,
                  availableDates: configDates,
                });
                if (res.warnings?.length) {
                  setExportFeedback({
                    type: 'warning',
                    message: `${res.warnings.length} exam(s) skipped due to missing/invalid dates: ${res.warnings[0]}`,
                  });
                }
              } catch (err) {
                setExportFeedback({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Excel export failed validation.',
                });
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export to Excel (.xlsx)
          </button>
        </div>
        {exportFeedback && (
          <div
            role={exportFeedback.type === 'error' ? 'alert' : 'status'}
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              exportFeedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : exportFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {exportFeedback.message}
          </div>
        )}
      </div>

      {viewMode === 'print' ? (
        <PrintableTimetableView
          schedule={filteredRows}
          allScheduleCount={schedule.length}
          departmentFilter={deptFilter}
          batchFilter={batchFilter}
          availableDates={configDates}
          onClearFilters={() => {
            setSearch('');
            setDeptFilter('ALL');
            setBatchFilter('ALL');
            setDateFilter('ALL');
          }}
        />
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm no-print">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Examination Timetable &amp; Invigilation Duty Report
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Showing {filteredRows.length} of {schedule.length} scheduled examinations · Utilization{' '}
              <span className="font-mono tabular-nums">{gaResult.conflicts?.utilizationRate || 0}%</span>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Date</th>
                <th className="py-3 px-4 whitespace-nowrap">Day</th>
                <th className="py-3 px-4 whitespace-nowrap">Session</th>
                <th className="py-3 px-4 whitespace-nowrap">Course Code</th>
                <th className="py-3 px-4">Subject Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 whitespace-nowrap">Year / Batch</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Students</th>
                <th className="py-3 px-4 whitespace-nowrap">Hall</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Capacity</th>
                <th className="py-3 px-4">Invigilator</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedReportRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-600">
                    No scheduled examinations match the selected filters.
                  </td>
                </tr>
              ) : (
                displayedReportRows.map((row) => {
                  if (row.isHoliday) {
                    return (
                      <tr
                        key={row.examId}
                        data-testid={`reports-sunday-row-${row.date}`}
                        className="bg-red-50 text-red-700 font-semibold"
                      >
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          {formatExcelDateDDMMYYYY(row.date) || formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">Sunday</td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">—</td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">—</td>
                        <td className="py-3 px-4">{row.subjectName || SUNDAY_HOLIDAY_LABEL}</td>
                        <td className="py-3 px-4 whitespace-nowrap">—</td>
                        <td className="py-3 px-4 whitespace-nowrap">—</td>
                        <td className="py-3 px-4 text-right font-mono whitespace-nowrap">—</td>
                        <td className="py-3 px-4 whitespace-nowrap">—</td>
                        <td className="py-3 px-4 text-right font-mono whitespace-nowrap">—</td>
                        <td className="py-3 px-4 whitespace-nowrap">—</td>
                        <td className="py-3 px-4 whitespace-nowrap">{SUNDAY_HOLIDAY_LABEL}</td>
                      </tr>
                    );
                  }
                  const hasViolation =
                    row.hasStudentClash ||
                    row.hasInvigilatorConflict ||
                    row.hasCapacityIssue ||
                    row.hasHallDoubleBooking ||
                    row.hasSundayViolation;
                  return (
                    <tr key={row.examId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                        {formatExcelDateDDMMYYYY(row.date) || row.date}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {getWeekdayName(row.date) || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[11px] font-semibold ${getSessionBadgeClasses(
                            row.session
                          )}`}
                        >
                          {row.session}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{row.subjectCode}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{row.subjectName}</td>
                      <td className="py-3 px-4 text-slate-700">{row.department}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.batch || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
                        {row.enrolledCount}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">{row.hallNumber}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 whitespace-nowrap">{row.hallCapacity}</td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900">{row.invigilatorName}</span>
                        <span className="text-slate-600"> ({row.invigilatorDept})</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {hasViolation ? (
                          <span className="inline-flex items-center gap-1 text-red-700 font-medium">Conflict</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">Verified</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PrintableTimetableView
        compactPrintOnly
        schedule={filteredRows}
        allScheduleCount={schedule.length}
        departmentFilter={deptFilter}
        batchFilter={batchFilter}
        availableDates={configDates}
      />
        </>
      )}
    </div>
  );
};
