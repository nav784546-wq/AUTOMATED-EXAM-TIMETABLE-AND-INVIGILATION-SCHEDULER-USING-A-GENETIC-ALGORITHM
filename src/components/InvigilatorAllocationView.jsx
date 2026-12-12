import React, { useMemo, useState } from 'react';
import {
  Search,
  UserCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  FilterX,
} from 'lucide-react';
import { PageHeader } from './ui/PageHeader.jsx';
import { SortableHeader } from './ui/SortableHeader.jsx';
import { ViewDetailsModal } from './ui/FormModal.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import { formatShortDisplayDate, hasExamConflict } from '../utils/scheduleHelpers.js';
import { getSessionBadgeClasses } from '../utils/sessionStyles.js';
import {
  exportTableToExcel,
  exportTableToPDF,
  sortTableRows,
  toggleSortState,
} from '../utils/tableExport.js';

export const InvigilatorAllocationView = ({
  schedule = [],
  faculty = [],
  departments = [],
  activeDepartmentFilter = 'ALL',
  onOverrideFaculty,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState(activeDepartmentFilter || 'ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortState, setSortState] = useState({ key: 'date', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [busyExamId, setBusyExamId] = useState(null);
  const [inspectRow, setInspectRow] = useState(null);

  const facultyById = useMemo(
    () => new Map((faculty || []).map((f) => [f.id, f])),
    [faculty]
  );

  const dutyCounts = useMemo(() => {
    const counts = new Map();
    for (const exam of schedule || []) {
      const fid = exam.invigilatorId || exam.facultyId;
      if (fid) counts.set(fid, (counts.get(fid) || 0) + 1);
    }
    return counts;
  }, [schedule]);

  const availableDates = useMemo(() => {
    return Array.from(
      new Set((schedule || []).map((ex) => ex.date).filter(Boolean))
    ).sort();
  }, [schedule]);

  const enrichedRows = useMemo(() => {
    return (schedule || []).map((row) => {
      const fid = row.invigilatorId || row.facultyId || '';
      const fac = fid ? facultyById.get(fid) : null;
      const missing = !fid || !row.invigilatorName || row.invigilatorName === 'N/A';
      const hasInvConflict = Boolean(row.hasInvigilatorConflict || (fac && fac.available === false));
      const status = hasInvConflict ? 'CONFLICT' : missing ? 'PENDING' : 'ASSIGNED';
      const assignedDuties = fid ? dutyCounts.get(fid) || 0 : 0;
      const maxDuties = fac?.maxDuties || 6;
      return {
        ...row,
        resolvedFacultyId: fid,
        status,
        assignedDuties,
        maxDuties,
        hasOtherConflict: hasExamConflict(row),
      };
    });
  }, [schedule, facultyById, dutyCounts]);

  const stats = useMemo(() => {
    const total = enrichedRows.length;
    const assigned = enrichedRows.filter((r) => r.status === 'ASSIGNED').length;
    const pendingOrConflict = total - assigned;
    const availFac = (faculty || []).filter((f) => f.available !== false).length;
    return { total, assigned, pendingOrConflict, availFac };
  }, [enrichedRows, faculty]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedRows.filter((row) => {
      if (deptFilter !== 'ALL' && row.department !== deptFilter) return false;
      if (dateFilter !== 'ALL' && row.date !== dateFilter) return false;
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(row.subjectCode || '').toLowerCase().includes(q) ||
        String(row.subjectName || '').toLowerCase().includes(q) ||
        String(row.hallNumber || '').toLowerCase().includes(q) ||
        String(row.invigilatorName || '').toLowerCase().includes(q) ||
        String(row.department || '').toLowerCase().includes(q)
      );
    });
    return sortTableRows(list, sortState, {
      date: (r) => `${r.date || ''} ${String(r.session || '').startsWith('FN') ? '0' : '1'}`,
      subject: (r) => r.subjectCode || r.subjectName || '',
      hall: (r) => r.hallNumber || '',
      invigilator: (r) => r.invigilatorName || '',
      status: (r) => r.status,
    });
  }, [enrichedRows, deptFilter, dateFilter, statusFilter, searchQuery, sortState]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const handleAssignFaculty = async (examId, newFacultyId) => {
    if (!onOverrideFaculty || !newFacultyId) return;
    setBusyExamId(examId);
    try {
      await onOverrideFaculty(examId, newFacultyId);
    } finally {
      setBusyExamId(null);
    }
  };

  const handleExportExcel = () => {
    exportTableToExcel({
      fileName: 'ExamGrid_Invigilator_Allocations.xlsx',
      sheetName: 'Invigilation Duties',
      columns: [
        { header: 'Exam Date', key: 'date', width: 14 },
        { header: 'Session', key: 'session', width: 20 },
        { header: 'Subject Code', key: 'subjectCode', width: 14 },
        { header: 'Subject Name', key: 'subjectName', width: 28 },
        { header: 'Department', key: 'department', width: 22 },
        { header: 'Hall', key: 'hallNumber', width: 14 },
        { header: 'Invigilator', key: 'invigilatorName', width: 24 },
        { header: 'Status', key: 'status', width: 14 },
      ],
      rows: filteredRows,
    });
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      fileName: 'ExamGrid_Invigilator_Allocations.pdf',
      title: 'Invigilator Duty Allocation Report',
      subtitle: `${filteredRows.length} scheduled examination slot(s)`,
      columns: [
        { header: 'Date', key: 'date' },
        { header: 'Session', key: 'session' },
        { header: 'Code', key: 'subjectCode' },
        { header: 'Hall', key: 'hallNumber' },
        { header: 'Invigilator', key: 'invigilatorName' },
        { header: 'Status', key: 'status' },
      ],
      rows: filteredRows.map((r) => ({
        ...r,
        invigilatorName: r.invigilatorName || 'Unassigned',
      })),
    });
  };

  const hasFilters =
    Boolean(searchQuery) || deptFilter !== 'ALL' || dateFilter !== 'ALL' || statusFilter !== 'ALL';

  return (
    <div className="space-y-5" data-testid="invigilator-allocation-view">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', onClick: () => onNavigate?.('overview') },
          { label: 'Scheduling & Operations' },
          { label: 'Invigilator Allocation' },
        ]}
        title="Invigilator Allocation"
        description="Review duty workload balance across faculty members and reassign invigilators with real-time clash checks."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-red-700" />
              Export PDF
            </button>
          </>
        }
      />

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-600">Total Exam Slots</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-600">Verified Assignments</div>
          <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            {stats.assigned}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-600">Pending / Conflicts</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              stats.pendingOrConflict > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {stats.pendingOrConflict}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-600">Available Faculty</div>
          <div className="text-2xl font-bold font-mono text-blue-700 tabular-nums mt-1">
            {stats.availFac}/{faculty.length}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search subject, hall, or faculty..."
                aria-label="Search invigilator allocations"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              aria-label="Filter allocations by department"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter allocations by date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium font-mono border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Dates</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {formatShortDisplayDate(d)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter allocations by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="PENDING">Pending</option>
              <option value="CONFLICT">Conflict</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDeptFilter('ALL');
                  setDateFilter('ALL');
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>

          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {filteredRows.length} slot(s)
          </span>
        </div>

        <div className="overflow-x-auto max-h-[560px]">
          <table className="w-full text-left border-collapse" data-testid="invigilator-table">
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
                  label="Examination"
                  sortKey="subject"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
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
                  label="Status"
                  sortKey="status"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Assigned Invigilator"
                  sortKey="invigilator"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center px-4">
                    <UserCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      {schedule.length === 0
                        ? 'No examination slots generated yet.'
                        : 'No invigilator slots match the active filters.'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Run the GA Scheduler to generate examination sessions and auto-assign faculty duties.
                    </p>
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr
                    key={row.examId}
                    data-testid={`invigilator-row-${row.subjectCode}`}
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
                      <div className="font-medium text-slate-900">
                        {row.subjectCode} · {row.subjectName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {row.department}
                        {row.batch ? ` · Batch ${row.batch}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                      {row.hallNumber}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {row.status === 'CONFLICT' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Conflict
                        </span>
                      ) : row.status === 'PENDING' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Assigned
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 min-w-[230px]">
                      <select
                        aria-label={`Assign invigilator for ${row.subjectCode}`}
                        value={row.resolvedFacultyId}
                        disabled={busyExamId === row.examId}
                        onChange={(e) => handleAssignFaculty(row.examId, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                      >
                        <option value="">Select Invigilator...</option>
                        {row.resolvedFacultyId && !facultyById.has(row.resolvedFacultyId) && (
                          <option value={row.resolvedFacultyId}>
                            {row.invigilatorName || row.resolvedFacultyId}
                            {row.invigilatorDept ? ` (${row.invigilatorDept})` : ''}
                          </option>
                        )}
                        {faculty.map((fac) => {
                          const cnt = dutyCounts.get(fac.id) || 0;
                          const max = fac.maxDuties || 6;
                          return (
                            <option key={fac.id} value={fac.id}>
                              {fac.name} ({fac.department}) · {cnt}/{max} duties
                              {fac.available === false ? ' [On Leave]' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {row.resolvedFacultyId && (
                        <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                          Load: {row.assignedDuties}/{row.maxDuties} assigned duties
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setInspectRow(row)}
                        aria-label={`Inspect ${row.subjectCode} duty details`}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={filteredRows.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="duty slots"
        />
      </div>

      <ViewDetailsModal
        open={Boolean(inspectRow)}
        title={inspectRow ? `${inspectRow.subjectCode} · ${inspectRow.subjectName}` : ''}
        subtitle={inspectRow ? `${formatShortDisplayDate(inspectRow.date)} · ${inspectRow.session}` : ''}
        onClose={() => setInspectRow(null)}
        fields={
          inspectRow
            ? [
                { label: 'Department', value: inspectRow.department },
                { label: 'Batch', value: inspectRow.batch ? `Batch ${inspectRow.batch}` : '—', mono: true },
                { label: 'Examination Hall', value: inspectRow.hallNumber, mono: true },
                {
                  label: 'Invigilator',
                  value: inspectRow.invigilatorName || 'Unassigned',
                },
                {
                  label: 'Duty Status',
                  value: inspectRow.status,
                },
                {
                  label: 'Duty Load',
                  value: `${inspectRow.assignedDuties} / ${inspectRow.maxDuties}`,
                  mono: true,
                },
              ]
            : []
        }
      />
    </div>
  );
};
