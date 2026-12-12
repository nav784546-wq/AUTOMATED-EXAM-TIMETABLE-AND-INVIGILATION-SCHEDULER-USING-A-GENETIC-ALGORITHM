import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Layers,
  Pencil,
  Trash2,
  Eye,
  FileSpreadsheet,
  FileText,
  FilterX,
} from 'lucide-react';
import { PageHeader } from './ui/PageHeader.jsx';
import { SortableHeader } from './ui/SortableHeader.jsx';
import { FormField, FormModal, ViewDetailsModal } from './ui/FormModal.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import {
  exportTableToExcel,
  exportTableToPDF,
  sortTableRows,
  toggleSortState,
} from '../utils/tableExport.js';

export const BatchManagementView = ({
  batches = [],
  departments = [],
  subjects = [],
  students = [],
  schedule = [],
  onAddBatch,
  onEditBatch,
  onDeleteBatch,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortState, setSortState] = useState({ key: 'name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [modalMode, setModalMode] = useState(null); // null | 'add' | 'edit'
  const [editingBatch, setEditingBatch] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [detailsBatch, setDetailsBatch] = useState(null);

  const batchRows = useMemo(() => {
    return (batches || []).map((batchName) => {
      const batchSubjects = (subjects || []).filter((s) => String(s.batch || '') === String(batchName));
      const batchStudents = (students || []).filter((st) => String(st.batch || '') === String(batchName));
      const batchExams = (schedule || []).filter((ex) => String(ex.batch || '') === String(batchName));
      const deptSet = new Set([
        ...batchSubjects.map((s) => s.department).filter(Boolean),
        ...batchStudents.map((st) => st.department).filter(Boolean),
      ]);
      return {
        name: batchName,
        subjectCount: batchSubjects.length,
        studentCount: batchStudents.length,
        examCount: batchExams.length,
        departmentCount: deptSet.size,
        subjects: batchSubjects,
        students: batchStudents,
      };
    });
  }, [batches, subjects, students, schedule]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = batchRows.filter((row) =>
      q ? String(row.name).toLowerCase().includes(q) : true
    );
    return sortTableRows(list, sortState, {
      name: (r) => r.name,
      subjectCount: (r) => r.subjectCount,
      studentCount: (r) => r.studentCount,
      examCount: (r) => r.examCount,
      departmentCount: (r) => r.departmentCount,
    });
  }, [batchRows, searchQuery, sortState]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const openAddModal = () => {
    setModalMode('add');
    setEditingBatch('');
    setBatchInput('');
    setFormError('');
  };

  const openEditModal = (batchName) => {
    setModalMode('edit');
    setEditingBatch(batchName);
    setBatchInput(batchName);
    setFormError('');
  };

  const closeModal = () => {
    if (submitting) return;
    setModalMode(null);
    setEditingBatch('');
    setBatchInput('');
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = batchInput.trim();
    if (!trimmed) {
      setFormError('Academic batch name is required (e.g., 2024, 2025, 2026).');
      return;
    }
    const duplicate = batches.some(
      (b) =>
        b.toLowerCase() === trimmed.toLowerCase() &&
        (modalMode === 'add' || b.toLowerCase() !== editingBatch.toLowerCase())
    );
    if (duplicate) {
      setFormError(`Batch "${trimmed}" already exists.`);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      let ok = false;
      if (modalMode === 'add') {
        ok = await onAddBatch?.(trimmed);
      } else if (modalMode === 'edit') {
        if (trimmed === editingBatch) {
          closeModal();
          return;
        }
        ok = await onEditBatch?.(editingBatch, trimmed);
      }
      if (ok !== false) {
        closeModal();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportExcel = () => {
    exportTableToExcel({
      fileName: 'ExamGrid_Batches.xlsx',
      sheetName: 'Academic Batches',
      columns: [
        { header: 'Academic Batch', key: 'name', width: 20 },
        { header: 'Active Departments', key: 'departmentCount', width: 20 },
        { header: 'Assigned Subjects', key: 'subjectCount', width: 20 },
        { header: 'Enrolled Students', key: 'studentCount', width: 20 },
        { header: 'Scheduled Exams', key: 'examCount', width: 18 },
      ],
      rows: filteredRows,
    });
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      fileName: 'ExamGrid_Batches.pdf',
      title: 'Academic Batch Directory',
      subtitle: `${filteredRows.length} batch(es) configured across ${departments.length} department(s)`,
      columns: [
        { header: 'Batch', key: 'name' },
        { header: 'Departments', key: 'departmentCount' },
        { header: 'Subjects', key: 'subjectCount' },
        { header: 'Students', key: 'studentCount' },
        { header: 'Scheduled Exams', key: 'examCount' },
      ],
      rows: filteredRows,
    });
  };

  return (
    <div className="space-y-5" data-testid="batch-management-view">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', onClick: () => onNavigate?.('overview') },
          { label: 'Academic Setup' },
          { label: 'Batch Management' },
        ]}
        title="Academic Batch Management"
        description="Maintain academic cohort batches (e.g., 2024, 2025, 2026) with isolated subject allocations and student rosters."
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
            <button
              type="button"
              onClick={openAddModal}
              data-testid="batch-add-open-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Batch
            </button>
          </>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search academic batch..."
                aria-label="Search academic batches"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {filteredRows.length} of {batchRows.length} batch(es)
          </span>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse" data-testid="batch-table">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr className="text-xs font-medium text-slate-600">
                <SortableHeader
                  label="Academic Batch"
                  sortKey="name"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Departments"
                  sortKey="departmentCount"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Subjects"
                  sortKey="subjectCount"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Students"
                  sortKey="studentCount"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Scheduled Exams"
                  sortKey="examCount"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  align="right"
                  className="py-3 px-4"
                />
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center px-4">
                    <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      {searchQuery
                        ? 'No academic batches match your search.'
                        : 'No academic batches created yet.'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-3">
                      Add academic intake batches such as 2024, 2025, or 2026 to isolate subject allocations.
                    </p>
                    {!searchQuery && (
                      <button
                        type="button"
                        onClick={openAddModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Create First Batch
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr
                    key={row.name}
                    data-testid={`batch-row-${row.name}`}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      Batch {row.name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.departmentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.subjectCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.studentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.examCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailsBatch(row)}
                          aria-label={`View Batch ${row.name} details`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(row.name)}
                          aria-label={`Edit Batch ${row.name}`}
                          className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBatch?.(row.name)}
                          aria-label={`Delete Batch ${row.name}`}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
          itemLabel="batches"
        />
      </div>

      <FormModal
        open={Boolean(modalMode)}
        title={modalMode === 'edit' ? `Rename Batch ${editingBatch}` : 'Add Academic Batch'}
        subtitle="Changes cascade cleanly across batch subjects and student records."
        submitLabel={modalMode === 'edit' ? 'Save Batch Name' : 'Create Batch'}
        submitting={submitting}
        onSubmit={handleSubmit}
        onClose={closeModal}
        testId="batch-form-modal"
      >
        <FormField
          label="Batch Year / Identifier"
          htmlFor="batch-name-input"
          required
          error={formError}
          hint="Use cohort intake year such as 2024, 2025, or 2026."
        >
          <input
            id="batch-name-input"
            type="text"
            value={batchInput}
            onChange={(e) => {
              setBatchInput(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="e.g., 2026"
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </FormField>
      </FormModal>

      <ViewDetailsModal
        open={Boolean(detailsBatch)}
        title={detailsBatch ? `Batch ${detailsBatch.name} Summary` : ''}
        subtitle="Cohort subjects and student roster breakdown"
        onClose={() => setDetailsBatch(null)}
        fields={
          detailsBatch
            ? [
                { label: 'Batch Identifier', value: `Batch ${detailsBatch.name}`, mono: true },
                { label: 'Active Departments', value: String(detailsBatch.departmentCount), mono: true },
                { label: 'Assigned Subjects', value: String(detailsBatch.subjectCount), mono: true },
                { label: 'Enrolled Students', value: String(detailsBatch.studentCount), mono: true },
              ]
            : []
        }
      >
        {detailsBatch && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
              Subjects in Batch {detailsBatch.name} ({detailsBatch.subjects.length})
            </div>
            {detailsBatch.subjects.length === 0 ? (
              <p className="p-4 text-center text-slate-500">
                No subjects assigned to Batch {detailsBatch.name} yet.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                {detailsBatch.subjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">{sub.code}</span>
                      <span className="text-slate-700 ml-2">{sub.name}</span>
                    </div>
                    <span className="text-slate-500">{sub.department}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ViewDetailsModal>
    </div>
  );
};
