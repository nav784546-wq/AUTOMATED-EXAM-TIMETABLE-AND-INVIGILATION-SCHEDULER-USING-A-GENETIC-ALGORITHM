import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Search,
  Layers,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { getSubjectsForDepartmentAndBatch } from '../utils/batchSubjectSync.js';
import { PageHeader } from './ui/PageHeader.jsx';
import { SortableHeader } from './ui/SortableHeader.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import {
  exportTableToExcel,
  exportTableToPDF,
  sortTableRows,
  toggleSortState,
} from '../utils/tableExport.js';

export const SubjectManagementView = ({
  departments = [],
  batches = ['2024', '2025', '2026'],
  subjects = [],
  activeDepartmentFilter = 'ALL',
  activeBatchFilter = 'ALL',
  onChangeCohortFilter,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const availableBatches = useMemo(() => {
    const set = new Set(batches.length > 0 ? batches : ['2024', '2025', '2026']);
    subjects.forEach((s) => {
      if (s?.batch) set.add(String(s.batch).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [batches, subjects]);

  const [selectedDept, setSelectedDept] = useState(
    activeDepartmentFilter !== 'ALL' && departments.includes(activeDepartmentFilter)
      ? activeDepartmentFilter
      : departments[0] || 'BCA (AI & DS)'
  );
  const [selectedBatch, setSelectedBatch] = useState(
    activeBatchFilter !== 'ALL' && availableBatches.includes(activeBatchFilter)
      ? activeBatchFilter
      : availableBatches[0] || '2024'
  );

  React.useEffect(() => {
    if (
      activeDepartmentFilter &&
      activeDepartmentFilter !== 'ALL' &&
      (departments.length === 0 || departments.includes(activeDepartmentFilter))
    ) {
      setSelectedDept(activeDepartmentFilter);
    }
  }, [activeDepartmentFilter, departments]);

  React.useEffect(() => {
    if (
      activeDepartmentFilter === 'ALL' &&
      departments.length > 0 &&
      !departments.includes(selectedDept)
    ) {
      setSelectedDept(departments[0]);
    }
  }, [activeDepartmentFilter, departments, selectedDept]);

  React.useEffect(() => {
    if (
      activeBatchFilter &&
      activeBatchFilter !== 'ALL' &&
      (availableBatches.length === 0 || availableBatches.includes(activeBatchFilter))
    ) {
      setSelectedBatch(activeBatchFilter);
    }
  }, [activeBatchFilter, availableBatches]);

  React.useEffect(() => {
    if (
      activeBatchFilter === 'ALL' &&
      availableBatches.length > 0 &&
      !availableBatches.includes(selectedBatch)
    ) {
      setSelectedBatch(availableBatches[0]);
    }
  }, [activeBatchFilter, availableBatches, selectedBatch]);

  const handleSelectDept = (nextDept) => {
    setSelectedDept(nextDept);
    setEditingId(null);
    setPage(1);
    if (activeDepartmentFilter !== 'ALL' && onChangeCohortFilter) {
      onChangeCohortFilter({ department: nextDept });
    }
  };

  const handleSelectBatch = (nextBatch) => {
    setSelectedBatch(nextBatch);
    setEditingId(null);
    setPage(1);
    if (activeBatchFilter !== 'ALL' && onChangeCohortFilter) {
      onChangeCohortFilter({ batch: nextBatch });
    }
  };

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [semester, setSemester] = useState(3);
  const [enrolledCount, setEnrolledCount] = useState(50);
  const [search, setSearch] = useState('');
  const [sortState, setSortState] = useState({ key: 'code', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({
    code: '',
    name: '',
    department: '',
    batch: '',
    semester: 3,
    enrolledCount: 50,
  });

  const cohortSubjects = useMemo(
    () => getSubjectsForDepartmentAndBatch(subjects, selectedDept, selectedBatch),
    [subjects, selectedDept, selectedBatch]
  );

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? cohortSubjects
      : cohortSubjects.filter(
          (s) =>
            String(s.code || '').toLowerCase().includes(q) ||
            String(s.name || '').toLowerCase().includes(q)
        );
    return sortTableRows(list, sortState, {
      code: (s) => s.code || '',
      name: (s) => s.name || '',
      semester: (s) => Number(s.semester || 0),
      enrolledCount: (s) => Number(s.enrolledCount || 0),
    });
  }, [cohortSubjects, search, sortState]);

  const pagedSubjects = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSubjects.slice(start, start + pageSize);
  }, [filteredSubjects, page, pageSize]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !selectedDept || !selectedBatch) return;
    const ok = await onAddSubject({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      department: selectedDept,
      batch: selectedBatch,
      semester: Number(semester) || 1,
      enrolledCount: Number(enrolledCount) || 40,
    });
    if (ok !== false) {
      setCode('');
      setName('');
    }
  };

  const startEdit = (sub) => {
    setEditingId(sub.id);
    setEditValues({
      code: sub.code,
      name: sub.name,
      department: sub.department,
      batch: sub.batch || selectedBatch,
      semester: sub.semester || 3,
      enrolledCount: sub.enrolledCount,
    });
  };

  const saveEdit = async (id) => {
    if (!editValues.code.trim() || !editValues.name.trim()) return;
    const ok = await onUpdateSubject(id, {
      code: editValues.code.trim().toUpperCase(),
      name: editValues.name.trim(),
      department: editValues.department,
      batch: editValues.batch,
      semester: Number(editValues.semester) || 1,
      enrolledCount: Number(editValues.enrolledCount) || 40,
    });
    if (ok !== false) {
      setEditingId(null);
    }
  };

  const handleExportExcel = () => {
    exportTableToExcel({
      fileName: `ExamGrid_Subjects_${selectedDept.replace(/[^a-zA-Z0-9]+/g, '_')}_${selectedBatch}.xlsx`,
      sheetName: `Batch ${selectedBatch}`,
      columns: [
        { header: 'Code', key: 'code', width: 14 },
        { header: 'Subject Name', key: 'name', width: 32 },
        { header: 'Department', key: 'department', width: 24 },
        { header: 'Batch', key: 'batch', width: 12 },
        { header: 'Semester', key: 'semester', width: 12 },
        { header: 'Enrolled', key: 'enrolledCount', width: 12 },
      ],
      rows: filteredSubjects,
    });
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      fileName: `ExamGrid_Subjects_${selectedBatch}.pdf`,
      title: `Subject Directory — ${selectedDept} (Batch ${selectedBatch})`,
      subtitle: `${filteredSubjects.length} subject(s) assigned`,
      columns: [
        { header: 'Code', key: 'code' },
        { header: 'Subject Name', key: 'name' },
        { header: 'Department', key: 'department' },
        { header: 'Batch', key: 'batch' },
        { header: 'Sem', key: 'semester' },
        { header: 'Enrolled', key: 'enrolledCount' },
      ],
      rows: filteredSubjects,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid' },
          { label: 'Academic Setup' },
          { label: 'Subject Management' },
        ]}
        title="Subject Management"
        description="Manage batch-isolated subject allocations per academic department and cohort year."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredSubjects.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={filteredSubjects.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-red-700" />
              Export PDF
            </button>
          </>
        }
      />

      {/* Step 1 & Step 2: Department & Academic Batch Cohort Selector */}
      <div
        data-testid="subject-cohort-selector"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-700" />
              Department &amp; Academic Batch Subject Allocation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a department and academic batch first. Each batch maintains an independent curriculum with zero cross-batch mixing.
            </p>
          </div>
          <span
            data-testid="active-cohort-badge"
            className="text-xs font-mono font-semibold text-blue-800"
          >
            {selectedDept} · Batch {selectedBatch} · {cohortSubjects.length} subjects
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label
              htmlFor="sm-cohort-dept"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              1. Select Department
            </label>
            <select
              id="sm-cohort-dept"
              data-testid="subject-cohort-dept-select"
              value={selectedDept}
              onChange={(e) => handleSelectDept(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="sm-cohort-batch"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              2. Select Academic Batch
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="sm-cohort-batch"
                data-testid="subject-cohort-batch-select"
                value={selectedBatch}
                onChange={(e) => handleSelectBatch(e.target.value)}
                className="flex-1 min-w-[140px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {availableBatches.map((b) => (
                  <option key={b} value={b}>
                    Batch {b}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-1">
                {availableBatches.map((b) => {
                  const count = getSubjectsForDepartmentAndBatch(subjects, selectedDept, b).length;
                  const active = b === selectedBatch;
                  return (
                    <button
                      key={b}
                      type="button"
                      data-testid={`subject-batch-tab-${b}`}
                      onClick={() => handleSelectBatch(b)}
                      className={`px-2.5 py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-700 text-white border-blue-700 font-semibold'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {b} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Subject Form Scoped to Selected Department & Batch */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-1">
          Add Subject to {selectedDept} — Batch {selectedBatch}
        </h3>
        <p className="text-xs text-slate-500 mb-3.5">
          Subjects registered here are bound strictly to {selectedDept} (Batch {selectedBatch}) and auto-assigned to matching students.
        </p>

        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="sm-code" className="block text-xs font-medium text-slate-600 mb-1">
              Subject Code
            </label>
            <input
              id="sm-code"
              data-testid="subject-add-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. PY101"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-32 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="w-full sm:w-auto flex-1 min-w-[200px]">
            <label htmlFor="sm-name" className="block text-xs font-medium text-slate-600 mb-1">
              Subject Name
            </label>
            <input
              id="sm-name"
              data-testid="subject-add-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Python Programming"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-full focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="sm-sem" className="block text-xs font-medium text-slate-600 mb-1">
              Semester
            </label>
            <input
              id="sm-sem"
              type="number"
              min={1}
              max={8}
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-20 font-mono"
            />
          </div>

          <div>
            <label htmlFor="sm-enrolled" className="block text-xs font-medium text-slate-600 mb-1">
              Enrolled
            </label>
            <input
              id="sm-enrolled"
              type="number"
              min={5}
              max={300}
              value={enrolledCount}
              onChange={(e) => setEnrolledCount(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-24 font-mono"
            />
          </div>

          <button
            type="submit"
            data-testid="subject-add-submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add to Batch {selectedBatch}
          </button>
        </form>
      </div>

      {/* Cohort Subjects Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={`Search ${selectedDept} (${selectedBatch}) subjects...`}
                aria-label="Search batch subjects"
                className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {filteredSubjects.length} of {cohortSubjects.length} subject(s) in {selectedDept} · Batch {selectedBatch}
          </span>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse" data-testid="subject-cohort-table">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr className="text-xs font-medium text-slate-600">
                <SortableHeader
                  label="Code"
                  sortKey="code"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Subject Name"
                  sortKey="name"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Batch</th>
                <SortableHeader
                  label="Semester"
                  sortKey="semester"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Enrolled"
                  sortKey="enrolledCount"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedSubjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                    No subjects assigned to {selectedDept} — Batch {selectedBatch}. Add subjects using the form above.
                  </td>
                </tr>
              ) : (
                pagedSubjects.map((sub) => {
                  const isEditing = editingId === sub.id;
                  return (
                    <tr key={sub.id} data-testid={`subject-row-${sub.id}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editValues.code}
                            onChange={(e) => setEditValues({ ...editValues, code: e.target.value })}
                            aria-label="Edit subject code"
                            className="px-2 py-1 text-xs border border-slate-300 rounded w-24 font-mono bg-white"
                          />
                        ) : (
                          sub.code
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editValues.name}
                            onChange={(e) => setEditValues({ ...editValues, name: e.target.value })}
                            aria-label="Edit subject name"
                            className="px-2 py-1 text-xs border border-slate-300 rounded w-56 bg-white"
                          />
                        ) : (
                          sub.name
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {isEditing ? (
                          <select
                            value={editValues.department}
                            onChange={(e) =>
                              setEditValues({ ...editValues, department: e.target.value })
                            }
                            aria-label="Edit subject department"
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {departments.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        ) : (
                          sub.department
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                        {isEditing ? (
                          <select
                            value={editValues.batch}
                            onChange={(e) =>
                              setEditValues({ ...editValues, batch: e.target.value })
                            }
                            aria-label="Edit subject batch"
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
                          >
                            {availableBatches.map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                          </select>
                        ) : (
                          sub.batch
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={editValues.semester}
                            onChange={(e) =>
                              setEditValues({ ...editValues, semester: Number(e.target.value) })
                            }
                            aria-label="Edit semester"
                            className="px-2 py-1 text-xs border border-slate-300 rounded w-16 font-mono bg-white text-right"
                          />
                        ) : (
                          sub.semester
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min={5}
                            max={300}
                            value={editValues.enrolledCount}
                            onChange={(e) =>
                              setEditValues({
                                ...editValues,
                                enrolledCount: Number(e.target.value),
                              })
                            }
                            aria-label="Edit enrolled count"
                            className="px-2 py-1 text-xs border border-slate-300 rounded w-20 font-mono bg-white text-right"
                          />
                        ) : (
                          sub.enrolledCount
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(sub.id)}
                              aria-label={`Save subject ${sub.code}`}
                              className="inline-flex items-center p-1.5 text-white bg-blue-700 hover:bg-blue-800 rounded mr-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel edit"
                              className="inline-flex items-center p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(sub)}
                              aria-label={`Edit subject ${sub.code}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-blue-700 mr-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSubject(sub.id)}
                              aria-label={`Delete subject ${sub.code}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={filteredSubjects.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="subjects"
        />
      </div>
    </div>
  );
};
