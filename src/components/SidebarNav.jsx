import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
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
  collapsed = false,
  onToggleCollapse,
}) => {
  const { matchingCount, totalCount, isFiltered, scopeLabel } = computeCohortSubjectStats(
    subjects,
    selectedDepartment,
    selectedBatch
  );

  let lastGroup = null;

  return (
    <aside
      ref={mobileNavRef}
      role={isMobileNavOpen ? 'dialog' : undefined}
      aria-modal={isMobileNavOpen ? 'true' : undefined}
      aria-label="Sidebar Navigation"
      tabIndex={-1}
      data-testid="sidebar-nav"
      className={`fixed inset-y-0 left-0 z-50 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 no-print transition-all duration-200 ease-out focus:outline-none lg:inset-auto lg:sticky lg:top-0 lg:h-screen lg:self-start lg:translate-x-0 ${
        isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
      } ${collapsed ? 'w-64 lg:w-[72px]' : 'w-64'}`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-slate-200 shrink-0 ${
            collapsed ? 'px-3 lg:justify-center' : 'px-4 lg:px-5 justify-between gap-2'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
            </div>
            <div className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
              <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap block leading-tight">
                ExamGrid
              </span>
              <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider block leading-tight">
                Control Suite
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleCollapse && !collapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar navigation"
                aria-expanded={!collapsed}
                data-testid="sidebar-collapse-btn"
                title="Collapse sidebar"
                className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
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
        </div>

        {/* Expand button when collapsed on desktop */}
        {collapsed && onToggleCollapse && (
          <div className="hidden lg:flex justify-center py-2.5 border-b border-slate-200 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar navigation"
              aria-expanded={false}
              data-testid="sidebar-expand-btn"
              title="Expand sidebar & scope filters"
              className="p-2 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Compact Scope Icon Trigger when collapsed */}
        {collapsed && (
          <div className="hidden lg:flex justify-center py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
            <button
              type="button"
              onClick={() => onToggleCollapse?.()}
              title={`Academic Scope: ${scopeLabel} (${matchingCount}/${totalCount} subj)`}
              aria-label="Open Academic Scope filters"
              className={`relative p-2 rounded-lg cursor-pointer transition-colors ${
                isFiltered
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {isFiltered && (
                <span className="sr-only">Active scope filter</span>
              )}
            </button>
          </div>
        )}

        {/* Persisted Department & Academic Batch Filter */}
        <section
          aria-label="Department and Academic Batch Scope"
          data-testid="sidebar-cohort-filter"
          className={`px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0 ${
            collapsed ? 'lg:hidden' : ''
          }`}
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

          <div className="space-y-1.5">
            <div>
              <label
                htmlFor="sidebar-dept-select"
                className="block text-[11px] font-medium text-slate-600 mb-0.5"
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
                className="block text-[11px] font-medium text-slate-600 mb-0.5"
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
            className="pt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-600"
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
        <nav
          className={`py-3 space-y-0.5 overflow-y-auto flex-1 min-h-0 ${
            collapsed ? 'px-3 lg:px-2.5' : 'px-3'
          }`}
          aria-label="Main Navigation"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showSubjectCount = item.id === 'subjects' && totalCount > 0;
            const showGroupHeader = item.group && item.group !== lastGroup;
            if (item.group) {
              lastGroup = item.group;
            }

            return (
              <React.Fragment key={item.id}>
                {showGroupHeader && (
                  <div
                    className={`px-2.5 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 select-none ${
                      collapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  data-testid={`nav-${item.id}`}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  onClick={() => {
                    onSelectTab?.(item.id);
                    onCloseMobileNav?.();
                  }}
                  className={`w-full flex items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    collapsed ? 'gap-3 px-3 py-2 lg:justify-center lg:px-0 lg:py-2.5' : 'gap-2.5 px-2.5 py-2'
                  } ${
                    active
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className={active ? 'text-blue-700 shrink-0' : 'text-slate-500 shrink-0'}>
                    {item.icon}
                  </span>
                  <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                  {showSubjectCount && (
                    <span
                      data-testid="sidebar-subjects-count"
                      className={`ml-auto font-mono text-xs tabular-nums ${
                        active ? 'text-blue-700 font-semibold' : 'text-slate-500'
                      } ${collapsed ? 'lg:hidden' : ''}`}
                    >
                      {matchingCount}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Controller Footer */}
      <div
        className={`p-3 border-t border-slate-200 space-y-2 shrink-0 ${
          collapsed ? 'lg:px-2.5' : ''
        }`}
      >
        <div className={`px-2 ${collapsed ? 'lg:hidden' : ''}`}>
          <div className="text-xs font-medium text-slate-900 truncate">{adminEmail}</div>
          <div className="text-[11px] text-slate-500">Examination Controller</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          title={collapsed ? 'Sign Out' : undefined}
          aria-label="Sign Out"
          className={`w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer ${
            collapsed ? 'lg:justify-center lg:px-0' : ''
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className={collapsed ? 'lg:hidden' : ''}>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
