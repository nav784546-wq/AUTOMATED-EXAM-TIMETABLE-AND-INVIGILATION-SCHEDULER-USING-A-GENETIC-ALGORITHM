import React from 'react';
import { LogOut, RotateCcw, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { computeCohortSubjectStats } from '../utils/cohortFilterStorage.js';

export const SidebarNav = ({
  navItems = [],
  activeTab,
  onSelectTab,
  departments = [],
  batches = [],
  subjects = [],
  selectedDepartment = 'ALL',
  selectedBatch = 'ALL',
  onChangeDepartment,
  onChangeBatch,
  onResetCohortFilter,
  adminEmail = '',
  onSignOut,
  isMobileNavOpen = false,
  onCloseMobileNav,
  mobileNavRef,
}) => {
  const { matchingCount, totalCount, isFiltered, scopeLabel } = computeCohortSubjectStats(
    subjects,
    selectedDepartment,
    selectedBatch
  );

  return (
    <aside
      ref={mobileNavRef}
      role={isMobileNavOpen ? 'dialog' : undefined}
      aria-modal={isMobileNavOpen ? 'true' : undefined}
      aria-label="Sidebar Navigation"
      tabIndex={-1}
      data-testid="sidebar-nav"
      className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 no-print transition-transform duration-200 ease-out focus:outline-none lg:static lg:translate-x-0 ${
        isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div className="h-16 px-5 lg:px-6 flex items-center justify-between gap-2.5 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              ExamGrid GA
            </span>
          </div>
          {onCloseMobileNav && (
            <button
              type="button"
              onClick={onCloseMobileNav}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Persisted Department & Academic Batch Filter */}
        <section
          aria-label="Department and Academic Batch Scope"
          data-testid="sidebar-cohort-filter"
          className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              Academic Scope
            </span>
            {isFiltered && onResetCohortFilter && (
              <button
                type="button"
                data-testid="sidebar-cohort-reset"
                onClick={onResetCohortFilter}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div>
              <label
                htmlFor="sidebar-dept-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Department
              </label>
              <select
                id="sidebar-dept-select"
                data-testid="sidebar-dept-filter"
                aria-label="Sidebar filter by department"
                value={selectedDepartment}
                onChange={(e) => onChangeDepartment?.(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sidebar-batch-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Academic Batch
              </label>
              <select
                id="sidebar-batch-select"
                data-testid="sidebar-batch-filter"
                aria-label="Sidebar filter by academic batch"
                value={selectedBatch}
                onChange={(e) => onChangeBatch?.(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-medium font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">All Batches</option>
                {batches.map((b) => (
                  <option key={b} value={b}>
                    Batch {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            data-testid="sidebar-subject-scope-summary"
            className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-600"
          >
            <span className="truncate" title={scopeLabel}>
              {scopeLabel}
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap shrink-0">
              {matchingCount}/{totalCount} subj
            </span>
          </div>
        </section>

        {/* Primary Navigation Links */}
        <nav className="p-4 space-y-1 overflow-y-auto flex-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showSubjectCount = item.id === 'subjects' && totalCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => {
                  onSelectTab?.(item.id);
                  onCloseMobileNav?.();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
                {showSubjectCount && (
                  <span
                    data-testid="sidebar-subjects-count"
                    className={`ml-auto font-mono text-xs tabular-nums ${
                      active ? 'text-blue-700 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {matchingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Controller Footer */}
      <div className="p-4 border-t border-slate-200 space-y-3 shrink-0">
        <div className="px-2">
          <div className="text-xs font-medium text-slate-900 truncate">{adminEmail}</div>
          <div className="text-xs text-slate-500">Examination Controller</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </aside>
  );
};
