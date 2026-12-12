import React from 'react';
import { Loader2, X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';

export function FormField({ label, htmlFor, required = false, error = '', hint = '', children }) {
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-semibold text-slate-700">
          {label}
          {required && (
            <span className="text-red-600 ml-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-[11px] font-medium text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormModal({
  open,
  title,
  subtitle = '',
  submitLabel = 'Save',
  submitting = false,
  onSubmit,
  onClose,
  maxWidthClass = 'max-w-lg',
  testId,
  children,
}) {
  const modalRef = useFocusTrap({
    isOpen: Boolean(open),
    onClose: () => {
      if (!submitting && onClose) onClose();
    },
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting && onClose) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="eg-form-modal-title"
        tabIndex={-1}
        data-testid={testId}
        className={`bg-white border border-slate-200 rounded-xl w-full ${maxWidthClass} max-h-[90vh] flex flex-col shadow-xl focus:outline-none`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 id="eg-form-modal-title" className="font-display text-base font-bold text-slate-900">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">{children}</div>

          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5 rounded-b-xl shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? 'Saving...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ViewDetailsModal({ open, title, subtitle = '', onClose, fields = [], footer = null, testId }) {
  const modalRef = useFocusTrap({
    isOpen: Boolean(open),
    onClose,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="eg-view-modal-title"
        tabIndex={-1}
        data-testid={testId}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-xl focus:outline-none"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 id="eg-view-modal-title" className="font-display text-base font-bold text-slate-900">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map((f) => (
              <div
                key={f.label}
                className={`border border-slate-200 rounded-lg p-3 ${f.fullWidth ? 'sm:col-span-2' : ''}`}
              >
                <div className="text-[11px] text-slate-500 font-medium">{f.label}</div>
                <div className={`mt-1 text-slate-900 font-semibold ${f.mono ? 'font-mono tabular-nums' : ''}`}>
                  {f.value || '—'}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 rounded-b-xl shrink-0">
          {footer}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
