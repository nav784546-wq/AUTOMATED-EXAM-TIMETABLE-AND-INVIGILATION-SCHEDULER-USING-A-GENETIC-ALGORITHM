import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export function SortableHeader({
  label,
  sortKey,
  sortState,
  onSort,
  align = 'left',
  className = '',
}) {
  const isActive = sortState?.key === sortKey;
  const direction = isActive ? sortState.direction : null;

  return (
    <th
      aria-sort={isActive ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`py-3 px-4 select-none whitespace-nowrap ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort?.(sortKey)}
        className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
          align === 'right' ? 'flex-row-reverse' : ''
        } ${isActive ? 'text-blue-800' : 'text-slate-600 hover:text-slate-900'}`}
      >
        <span>{label}</span>
        {isActive ? (
          direction === 'asc' ? (
            <ArrowUp className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
        )}
      </button>
    </th>
  );
}
