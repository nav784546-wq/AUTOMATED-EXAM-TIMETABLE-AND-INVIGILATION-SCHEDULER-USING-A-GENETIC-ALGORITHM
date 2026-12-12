import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  GraduationCap,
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
import { getSubjectsForDepartmentAndBatch } from '../utils/batchSubjectSync.js';
import {
  exportTableToExcel,
  exportTableToPDF,
  sortTableRows,
  toggleSortState,
} from '../utils/tableExport.js';

export const StudentManagementView = ({
  departments = [],
  batches = [],
  sectionsByDept = {},
  subjects = [],
  students = [],
  activeDepartmentFilter = 'ALL',
  activeBatchFilter = 'ALL',
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState(activeDepartmentFilter || 'ALL');
  const [batchFilter, setBatchFilter] = useState(activeBatchFilter || 'ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [sortState, setSortState] = useState({ key: 'regNo', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [modalMode, setModalMode] = useState(null); // null | 'add' | 'edit'
  const [editingId, setEditingId] = useState(null);
  const [formState, setFormState] = useState({
    regNo: '',
    name: '',
    department: departments[0] || '',
    batch: batches[0] || '2024',
    section: 'Section A',
    email: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [detailsStudent, setDetailsStudent] = useState(null);

  useEffect(() => {
    setDeptFilter(activeDepartmentFilter || 'ALL');
    setSectionFilter('ALL');
  }, [activeDepartmentFilter]);

  useEffect(() => {
    setBatchFilter(activeBatchFilter || 'ALL');
  }, [activeBatchFilter]);

  const availableSectionsForFilter = useMemo(() => {
    const set = new Set();
    if (deptFilter !== 'ALL' && Array.isArray(sectionsByDept[deptFilter])) {
      sectionsByDept[deptFilter].forEach((sec) => set.add(sec));
    } else {
      Object.values(sectionsByDept || {}).forEach((arr) => {
        (arr || []).forEach((sec) => set.add(sec));
      });
    }
    students.forEach((st) => {
      if ((deptFilter === 'ALL' || st.department === deptFilter) && st.section) {
        set.add(st.section);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [deptFilter, sectionsByDept, students]);

  const subjectById = useMemo(
    () => new Map((subjects || []).map((s) => [s.id, s])),
    [subjects]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (students || []).filter((st) => {
      if (deptFilter !== 'ALL' && st.department !== deptFilter) return false;
      if (batchFilter !== 'ALL' && String(st.batch || '') !== String(batchFilter)) return false;
      if (sectionFilter !== 'ALL' && String(st.section || '') !== String(sectionFilter)) return false;
      if (!q) return true;
      return (
        String(st.regNo || '').toLowerCase().includes(q) ||
        String(st.name || '').toLowerCase().includes(q) ||
        String(st.email || '').toLowerCase().includes(q) ||
        String(st.department || '').toLowerCase().includes(q)
      );
    });
    return sortTableRows(list, sortState, {
      regNo: (s) => s.regNo || '',
      name: (s) => s.name || '',
      department: (s) => s.department || '',
      batch: (s) => s.batch || '',
      section: (s) => s.section || '',
    });
  }, [students, deptFilter, batchFilter, sectionFilter, searchQuery, sortState]);

  useEffect(() => {
    setPage(1);
  }, [deptFilter, batchFilter, sectionFilter, searchQuery]);

  const pagedStudents = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, page, pageSize]);

  const getStudentSubjects = (student) => {
    const cohortMatched = getSubjectsForDepartmentAndBatch(
      subjects,
      student.department,
      student.batch
    );
    if (cohortMatched.length > 0) return cohortMatched;
    return (student.enrolledSubjectIds || [])
      .map((id) => subjectById.get(id))
      .filter(Boolean);
  };

  const modalDepartmentSections = useMemo(() => {
    const list = sectionsByDept?.[formState.department];
    return Array.isArray(list) && list.length > 0 ? list : ['Section A'];
  }, [sectionsByDept, formState.department]);

  const previewCohortSubjects = useMemo(
    () => getSubjectsForDepartmentAndBatch(subjects, formState.department, formState.batch),
    [subjects, formState.department, formState.batch]
  );

  const openAddModal = () => {
    const defaultDept = deptFilter !== 'ALL' ? deptFilter : departments[0] || '';
    const defaultBatch = batchFilter !== 'ALL' ? batchFilter : batches[0] || '2024';
    const defaultSecs = sectionsByDept?.[defaultDept] || ['Section A'];
    setModalMode('add');
    setEditingId(null);
    setFormState({
      regNo: '',
      name: '',
      department: defaultDept,
      batch: defaultBatch,
      section: defaultSecs[0] || 'Section A',
      email: '',
    });
    setErrors({});
  };

  const openEditModal = (stu) => {
    setModalMode('edit');
    setEditingId(stu.id);
    setFormState({
      regNo: stu.regNo || '',
      name: stu.name || '',
      department: stu.department || departments[0] || '',
      batch: stu.batch || batches[0] || '2024',
      section: stu.section || 'Section A',
      email: stu.email || '',
    });
    setErrors({});
  };

  const closeModal = () => {
    if (submitting) return;
    setModalMode(null);
    setEditingId(null);
    setErrors({});
  };

  const validateForm = () => {
    const next = {};
    if (!formState.regNo.trim()) next.regNo = 'Registration number is required.';
    if (!formState.name.trim()) next.name = 'Student name is required.';
    if (!formState.department.trim()) next.department = 'Department is required.';
    if (!formState.batch.trim()) next.batch = 'Academic batch is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setSubmitting(true);
    try {
      const payload = {
        regNo: formState.regNo.trim().toUpperCase(),
        name: formState.name.trim(),
        department: formState.department,
        batch: formState.batch,
        section: formState.section || 'Section A',
        email: formState.email.trim(),
      };
      const ok =
        modalMode === 'edit' && editingId
          ? await onUpdateStudent?.(editingId, payload)
          : await onAddStudent?.(payload);
      if (ok !== false) {
        closeModal();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportExcel = () => {
    exportTableToExcel({
      fileName: 'ExamGrid_Students.xlsx',
      sheetName: 'Students',
      columns: [
        { header: 'Reg. Number', key: 'regNo', width: 18 },
        { header: 'Student Name', key: 'name', width: 26 },
        { header: 'Department', key: 'department', width: 24 },
        { header: 'Academic Batch', key: 'batch', width: 14 },
        { header: 'Section', key: 'section', width: 14 },
        { header: 'Assigned Subjects', key: 'subjectList', width: 32 },
      ],
      rows: filteredStudents.map((st) => ({
        ...st,
        subjectList: getStudentSubjects(st)
          .map((s) => s.code)
          .join(', '),
      })),
    });
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      fileName: 'ExamGrid_Students.pdf',
      title: 'Student Enrollment Roster',
      subtitle: `${filteredStudents.length} student record(s)`,
      columns: [
        { header: 'Reg. No', key: 'regNo' },
        { header: 'Name', key: 'name' },
        { header: 'Department', key: 'department' },
        { header: 'Batch', key: 'batch' },
        { header: 'Section', key: 'section' },
        { header: 'Subjects', key: 'subjectList' },
      ],
      rows: filteredStudents.map((st) => ({
        ...st,
        subjectList: getStudentSubjects(st)
          .map((s) => s.code)
          .join(', '),
      })),
    });
  };

  const hasFilters =
    Boolean(searchQuery) ||
    deptFilter !== 'ALL' ||
    batchFilter !== 'ALL' ||
    sectionFilter !== 'ALL';

  return (
    <div className="space-y-5" data-testid="student-management-view">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', onClick: () => onNavigate?.('overview') },
          { label: 'Academic Setup' },
          { label: 'Student Management' },
        ]}
        title="Student Management"
        description="Manage student enrollments by department, academic batch, and section with automatic batch subject assignment."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredStudents.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={filteredStudents.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-red-700" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={openAddModal}
              data-testid="student-add-open-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Student
            </button>
          </>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reg no, name, email..."
                aria-label="Search students"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              aria-label="Filter students by department"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setSectionFilter('ALL');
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
              aria-label="Filter students by academic batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium font-mono border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b} value={b}>
                  Batch {b}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter students by section"
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Sections</option>
              {availableSectionsForFilter.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDeptFilter('ALL');
                  setBatchFilter('ALL');
                  setSectionFilter('ALL');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>

          <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
            {filteredStudents.length} of {students.length} student(s)
          </span>
        </div>

        <div className="overflow-x-auto max-h-[560px]">
          <table className="w-full text-left border-collapse" data-testid="student-table">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr className="text-xs font-medium text-slate-600">
                <SortableHeader
                  label="Reg. Number"
                  sortKey="regNo"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Student Name"
                  sortKey="name"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Department"
                  sortKey="department"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Batch"
                  sortKey="batch"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <SortableHeader
                  label="Section"
                  sortKey="section"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
                  className="py-3 px-4"
                />
                <th className="py-3 px-4">Assigned Batch Subjects</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center px-4">
                    <GraduationCap className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      No students match the selected department, batch, or search filters.
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-3">
                      Register a new student or clear filters to inspect enrolled cohorts.
                    </p>
                    <button
                      type="button"
                      onClick={openAddModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Register Student
                    </button>
                  </td>
                </tr>
              ) : (
                pagedStudents.map((st) => {
                  const matchedSubjects = getStudentSubjects(st);
                  return (
                    <tr
                      key={st.id}
                      data-testid={`student-row-${st.regNo}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {st.regNo}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{st.name}</div>
                        {st.email && (
                          <div className="text-xs text-slate-500">{st.email}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{st.department}</td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                        {st.batch || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {st.section || '—'}
                      </td>
                      <td className="py-3 px-4">
                        {matchedSubjects.length === 0 ? (
                          <span className="text-xs text-slate-400">No batch subjects mapped</span>
                        ) : (
                          <span className="font-mono text-xs text-slate-700">
                            {matchedSubjects.map((s) => s.code).join(' · ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailsStudent(st)}
                            aria-label={`View ${st.regNo}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            aria-label={`Edit ${st.regNo}`}
                            className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudent?.(st.id)}
                            aria-label={`Delete ${st.regNo}`}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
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
          totalItems={filteredStudents.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="students"
        />
      </div>

      <FormModal
        open={Boolean(modalMode)}
        title={modalMode === 'edit' ? `Edit Student ${formState.regNo}` : 'Register New Student'}
        subtitle="Subjects are automatically synchronized based on the selected department and batch."
        submitLabel={modalMode === 'edit' ? 'Save Student' : 'Register Student'}
        submitting={submitting}
        onSubmit={handleSubmit}
        onClose={closeModal}
        testId="student-form-modal"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="Registration Number" htmlFor="stu-regno" required error={errors.regNo}>
            <input
              id="stu-regno"
              type="text"
              value={formState.regNo}
              onChange={(e) => {
                setFormState((p) => ({ ...p, regNo: e.target.value }));
                if (errors.regNo) setErrors((p) => ({ ...p, regNo: '' }));
              }}
              placeholder="e.g., 24BCA012"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </FormField>

          <FormField label="Full Name" htmlFor="stu-name" required error={errors.name}>
            <input
              id="stu-name"
              type="text"
              value={formState.name}
              onChange={(e) => {
                setFormState((p) => ({ ...p, name: e.target.value }));
                if (errors.name) setErrors((p) => ({ ...p, name: '' }));
              }}
              placeholder="e.g., Ananya Nair"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </FormField>

          <FormField label="Department" htmlFor="stu-dept" required error={errors.department}>
            <select
              id="stu-dept"
              value={formState.department}
              onChange={(e) => {
                const nextDept = e.target.value;
                const nextSecs = sectionsByDept?.[nextDept] || ['Section A'];
                setFormState((p) => ({
                  ...p,
                  department: nextDept,
                  section: nextSecs[0] || 'Section A',
                }));
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Academic Batch" htmlFor="stu-batch" required error={errors.batch}>
            <select
              id="stu-batch"
              value={formState.batch}
              onChange={(e) => setFormState((p) => ({ ...p, batch: e.target.value }))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {batches.map((b) => (
                <option key={b} value={b}>
                  Batch {b}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Section" htmlFor="stu-section">
            <select
              id="stu-section"
              value={formState.section}
              onChange={(e) => setFormState((p) => ({ ...p, section: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {modalDepartmentSections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Email Address" htmlFor="stu-email">
            <input
              id="stu-email"
              type="email"
              value={formState.email}
              onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
              placeholder="student@university.edu"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </FormField>
        </div>

        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-1">
          <div className="text-xs font-semibold text-slate-800">
            Auto-Assigned Subjects ({previewCohortSubjects.length})
          </div>
          {previewCohortSubjects.length === 0 ? (
            <p className="text-xs text-slate-500">
              No subjects currently assigned to {formState.department} Batch {formState.batch}.
            </p>
          ) : (
            <p className="text-xs font-mono text-slate-700">
              {previewCohortSubjects.map((s) => `${s.code} (${s.name})`).join(' · ')}
            </p>
          )}
        </div>
      </FormModal>

      <ViewDetailsModal
        open={Boolean(detailsStudent)}
        title={detailsStudent ? `${detailsStudent.regNo} · ${detailsStudent.name}` : ''}
        subtitle={detailsStudent ? `${detailsStudent.department} · Batch ${detailsStudent.batch}` : ''}
        onClose={() => setDetailsStudent(null)}
        fields={
          detailsStudent
            ? [
                { label: 'Registration No', value: detailsStudent.regNo, mono: true },
                { label: 'Full Name', value: detailsStudent.name },
                { label: 'Department', value: detailsStudent.department },
                { label: 'Academic Batch', value: `Batch ${detailsStudent.batch}`, mono: true },
                { label: 'Section', value: detailsStudent.section || '—' },
                { label: 'Email', value: detailsStudent.email || '—' },
              ]
            : []
        }
      >
        {detailsStudent && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
              Enrolled Cohort Subjects
            </div>
            <div className="divide-y divide-slate-100">
              {getStudentSubjects(detailsStudent).length === 0 ? (
                <p className="p-3 text-slate-500 text-center">No subjects assigned to this batch yet.</p>
              ) : (
                getStudentSubjects(detailsStudent).map((sub) => (
                  <div key={sub.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">{sub.code}</span>
                    <span className="text-slate-700">{sub.name}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ViewDetailsModal>
    </div>
  );
};
