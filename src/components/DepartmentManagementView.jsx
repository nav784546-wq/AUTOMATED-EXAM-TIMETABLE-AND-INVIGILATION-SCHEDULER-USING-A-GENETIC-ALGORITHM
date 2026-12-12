import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Search,
  Building2,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { PageHeader } from './ui/PageHeader.jsx';
import { SortableHeader } from './ui/SortableHeader.jsx';
import { PaginationBar } from './PaginationBar.jsx';
import {
  exportTableToExcel,
  exportTableToPDF,
  sortTableRows,
  toggleSortState,
} from '../utils/tableExport.js';

export const DepartmentManagementView = ({
  departments = [],
  students = [],
  faculty = [],
  subjects = [],
  onAddDepartment,
  onRenameDepartment,
  onDeleteDepartment,
}) => {
  const [newDeptName, setNewDeptName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortState, setSortState] = useState({ key: 'name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editingDept, setEditingDept] = useState(null);
  const [renameDeptValue, setRenameDeptValue] = useState('');

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    const trimmed = newDeptName.trim();
    if (!trimmed) return;
    const ok = await onAddDepartment(trimmed);
    if (ok !== false) {
      setNewDeptName('');
    }
  };

  const deptRows = useMemo(() => {
    return (departments || []).map((dept) => ({
      name: dept,
      studentCount: students.filter((s) => s.department === dept).length,
      facultyCount: faculty.filter((f) => f.department === dept).length,
      subjectCount: subjects.filter((s) => s.department === dept).length,
    }));
  }, [departments, students, faculty, subjects]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = deptRows.filter((row) =>
      q ? String(row.name).toLowerCase().includes(q) : true
    );
    return sortTableRows(list, sortState, {
      name: (r) => r.name,
      studentCount: (r) => r.studentCount,
      facultyCount: (r) => r.facultyCount,
      subjectCount: (r) => r.subjectCount,
    });
  }, [deptRows, searchQuery, sortState]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const handleExportExcel = () => {
    exportTableToExcel({
      fileName: 'ExamGrid_Departments.xlsx',
      sheetName: 'Departments',
      columns: [
        { header: 'Department Name', key: 'name', width: 32 },
        { header: 'Students', key: 'studentCount', width: 14 },
        { header: 'Faculty', key: 'facultyCount', width: 14 },
        { header: 'Subjects', key: 'subjectCount', width: 14 },
      ],
      rows: filteredRows,
    });
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      fileName: 'ExamGrid_Departments.pdf',
      title: 'Academic Departments Directory',
      subtitle: `${filteredRows.length} registered academic department(s)`,
      columns: [
        { header: 'Department Name', key: 'name' },
        { header: 'Students', key: 'studentCount' },
        { header: 'Faculty', key: 'facultyCount' },
        { header: 'Subjects', key: 'subjectCount' },
      ],
      rows: filteredRows,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid' },
          { label: 'Academic Setup' },
          { label: 'Department Management' },
        ]}
        title="Department Management"
        description="Configure academic departments and programs with linked student, faculty, and curriculum counts."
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

      {/* Create Department Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-1">Add Academic Department</h2>
        <p className="text-xs text-slate-500 mb-3.5">
          Create a new academic department or degree program for examination scheduling.
        </p>

        <form onSubmit={handleCreateDepartment} className="flex flex-wrap items-end gap-3.5">
          <div className="w-full sm:w-auto">
            <label htmlFor="dept-name-input" className="block text-xs font-medium text-slate-600 mb-1">
              Department / Program Name
            </label>
            <input
              id="dept-name-input"
              type="text"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="e.g. M.Sc. Data Science"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Department
          </button>
        </form>
      </div>

      {/* Departments Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search department..."
              aria-label="Search departments"
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {filteredRows.length} of {departments.length} department(s)
          </span>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr className="text-xs font-medium text-slate-600">
                <SortableHeader
                  label="Department Name"
                  sortKey="name"
                  sortState={sortState}
                  onSort={(k) => setSortState((prev) => toggleSortState(prev, k))}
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
                  label="Faculty"
                  sortKey="facultyCount"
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
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    <Building2 className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    No academic departments match your filter.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const dept = row.name;
                  const isEditingThisDept = editingDept === dept;

                  return (
                    <tr key={dept} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        {isEditingThisDept ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameDeptValue}
                              onChange={(e) => setRenameDeptValue(e.target.value)}
                              aria-label={`Rename department ${dept}`}
                              className="px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-lg bg-white w-full sm:w-64"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (renameDeptValue.trim()) {
                                  const ok = await onRenameDepartment(dept, renameDeptValue.trim());
                                  if (ok === false) return;
                                }
                                setEditingDept(null);
                              }}
                              aria-label="Save department name"
                              className="p-1.5 text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDept(null)}
                              aria-label="Cancel department rename"
                              className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-900">{dept}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.studentCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.facultyCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.subjectCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!isEditingThisDept && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDept(dept);
                                setRenameDeptValue(dept);
                              }}
                              aria-label={`Edit department ${dept}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                          {departments.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteDepartment(dept)}
                              aria-label={`Delete department ${dept}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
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
          totalItems={filteredRows.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="departments"
        />
      </div>
    </div>
  );
};
