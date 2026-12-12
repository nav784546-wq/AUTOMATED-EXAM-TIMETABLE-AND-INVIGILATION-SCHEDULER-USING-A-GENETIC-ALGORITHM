import React from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Clock, MinusCircle } from 'lucide-react';

const TONE_MAP = {
  scheduled: {
    text: 'text-emerald-700',
    bg: 'bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  conflict: {
    text: 'text-red-700',
    bg: 'bg-red-50 border-red-200',
    Icon: AlertTriangle,
  },
  pending: {
    text: 'text-amber-700',
    bg: 'bg-amber-50 border-amber-200',
    Icon: Clock,
  },
  active: {
    text: 'text-blue-700',
    bg: 'bg-blue-50 border-blue-200',
    Icon: Calendar,
  },
  inactive: {
    text: 'text-slate-600',
    bg: 'bg-slate-100 border-slate-200',
    Icon: MinusCircle,
  },
};

export function StatusBadge({ tone = 'inactive', label, boxed = false, className = '' }) {
  const cfg = TONE_MAP[tone] || TONE_MAP.inactive;
  const Icon = cfg.Icon;

  if (boxed) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap ${cfg.bg} ${cfg.text} ${className}`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${cfg.text} ${className}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
