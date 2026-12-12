import React from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Consistent top-of-page header used across every ExamGrid module.
 * Provides breadcrumb navigation, page title, concise description, and action slot.
 */
export function PageHeader({
  breadcrumbs = [],
  title,
  description,
  actions = null,
  onNavigate,
  testId,
}) {
  return (
    <div
      data-testid={testId}
      className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 no-print"
    >
      <div className="min-w-0 space-y-1">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-xs text-slate-500">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  {(crumb.onClick || (crumb.tabId && onNavigate)) && !isLast ? (
                    <button
                      type="button"
                      onClick={() => (crumb.onClick ? crumb.onClick() : onNavigate(crumb.tabId))}
                      className="hover:text-blue-700 hover:underline cursor-pointer font-medium"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className={isLast ? 'text-slate-700 font-medium' : ''}>
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}
        <h2 className="font-display text-lg font-bold text-slate-900 tracking-tight truncate">
          {title}
        </h2>
        {description && (
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">{description}</p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}
