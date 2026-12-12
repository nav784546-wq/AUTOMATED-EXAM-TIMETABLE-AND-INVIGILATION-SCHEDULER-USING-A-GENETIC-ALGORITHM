import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  X,
  ArrowUpRight,
  Building2,
  CalendarClock,
} from 'lucide-react';
import {
  CONFLICT_CATEGORY_DEFS,
  buildConflictDashboardData,
  filterDashboardIssues,
} from '../utils/conflictDashboardMetrics.js';

const TONE_BAR_CLASSES = {
  crimson: 'bg-red-600',
  rose: 'bg-rose-500',
  amber: 'bg-amber-500',
  orange: 'bg-orange-500',
  red: 'bg-red-800',
  slate: 'bg-slate-700',
  indigo: 'bg-indigo-600',
};

const TONE_TEXT_CLASSES = {
  crimson: 'text-red-700',
  rose: 'text-rose-700',
  amber: 'text-amber-700',
  orange: 'text-orange-700',
  red: 'text-red-800',
  slate: 'text-slate-700',
  indigo: 'text-indigo-700',
};

const MAX_VISIBLE_CAPACITY_BARS = 10;

export const ConflictDashboard = ({
  schedule = [],
  conflicts = {},
  halls = [],
  faculty = [],
  departments = [],
  subjects = [],
  availableDates = [],
  selectedDepartment = 'ALL',
  selectedBatch = 'ALL',
  onUpdateScheduledExam,
  onOverrideFaculty,
  onNavigateToScheduler,
}) => {
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedSlotKey, setSelectedSlotKey] = useState(null);
  const [capacityFilterMode, setCapacityFilterMode] = useState('all');
  const [showAllCapacityBars, setShowAllCapacityBars] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingExamId, setUpdatingExamId] = useState(null);

  const data = useMemo(
    () =>
      buildConflictDashboardData({
        schedule,
        conflicts,
        halls,
        faculty,
        departments,
        subjects,
        availableDates,
        selectedDepartment,
        selectedBatch,
      }),
    [schedule, conflicts, halls, faculty, departments, subjects, availableDates, selectedDepartment, selectedBatch]
  );

  const activeSlot = useMemo(() => {
    if (!selectedSlotKey) return null;
    return data.slotTimelines.find((s) => s.slotKey === selectedSlotKey) || null;
  }, [data.slotTimelines, selectedSlotKey]);

  const filteredIssues = useMemo(
    () =>
      filterDashboardIssues(data.issues, {
        category: activeCategory,
        slotKey: selectedSlotKey,
        query: searchQuery,
      }),
    [data.issues, activeCategory, selectedSlotKey, searchQuery]
  );

  const visibleCapacityBars = useMemo(() => {
    const base =
      capacityFilterMode === 'flagged'
        ? data.capacityBars.filter((b) => b.isViolation || b.isTight || b.isDoubleBooked)
        : data.capacityBars;
    if (showAllCapacityBars) return base;
    return base.slice(0, MAX_VISIBLE_CAPACITY_BARS);
  }, [data.capacityBars, capacityFilterMode, showAllCapacityBars]);

  const totalFilteredCapacityCount = useMemo(() => {
    return capacityFilterMode === 'flagged'
      ? data.capacityBars.filter((b) => b.isViolation || b.isTight || b.isDoubleBooked).length
      : data.capacityBars.length;
  }, [data.capacityBars, capacityFilterMode]);

  const maxBarScalePct = useMemo(() => {
    const highest = data.capacityBars.reduce((max, b) => Math.max(max, b.utilizationPct), 100);
    return Math.max(120, Math.ceil(highest / 10) * 10);
  }, [data.capacityBars]);

  const thresholdLeftPct = Number(((100 / maxBarScalePct) * 100).toFixed(2));

  const activeBreakdownItems = useMemo(
    () => data.breakdown.filter((item) => item.count > 0),
    [data.breakdown]
  );

  const hasErrors = data.totalHardErrors > 0;
  const availableHalls = useMemo(
    () => (Array.isArray(halls) ? halls.filter((h) => h && h.id) : []),
    [halls]
  );

  const handleHallQuickChange = async (examItem, nextHallId) => {
    if (!onUpdateScheduledExam || !nextHallId || nextHallId === examItem.hallId) return;
    setUpdatingExamId(examItem.examId);
    try {
      await onUpdateScheduledExam(examItem.examId, {
        date: examItem.date,
        session: examItem.fullSession || examItem.session,
        hallId: nextHallId,
        invigilatorId: examItem.invigilatorId,
      });
    } finally {
      setUpdatingExamId(null);
    }
  };

  if (data.totalExams === 0) {
    return (
      <section
        data-testid="conflict-dashboard"
        aria-label="Real-time timetable conflict dashboard"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live Timetable Conflict Monitor
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {data.isScoped
                ? 'No examinations are scheduled for the selected department and batch scope.'
                : 'Generate or schedule examinations to inspect overlapping sessions and hall capacity load.'}
            </p>
          </div>
          {onNavigateToScheduler && (
            <button
              type="button"
              onClick={onNavigateToScheduler}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Exam Scheduler
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="conflict-dashboard"
      aria-label="Real-time timetable conflict dashboard"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header & Real-Time Integrity Strip */}
      <div className="px-6 py-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                Live Timetable Conflict Monitor
              </h2>
              <span
                data-testid="conflict-dashboard-status-label"
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  hasErrors ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {hasErrors ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {data.totalHardErrors} active error{data.totalHardErrors === 1 ? '' : 's'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    All slots verified
                  </>
                )}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="font-mono tabular-nums text-slate-700 font-medium">
                {data.integrityPct}% integrity
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {data.affectedExamCount}/{data.totalExams} exams flagged
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {data.overlappingSlotCount} slot{data.overlappingSlotCount === 1 ? '' : 's'} with errors
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {data.overallUtilizationPct}% avg hall load
                {data.totalOverflowSeats > 0 ? ` (+${data.totalOverflowSeats} overflow seats)` : ''}
              </span>
              {data.isScoped && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-medium">
                    Scope: {selectedDepartment !== 'ALL' ? selectedDepartment : 'All Depts'}
                    {selectedBatch !== 'ALL' ? ` / Batch ${selectedBatch}` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          {onNavigateToScheduler && (
            <button
              type="button"
              onClick={onNavigateToScheduler}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              Edit in Scheduler
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Proportional Error Distribution Bar */}
        <div className="space-y-2" data-testid="conflict-distribution-bar">
          <div
            className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex"
            role="img"
            aria-label={
              hasErrors
                ? `Distribution of ${data.totalHardErrors} timetable errors across categories`
                : `100 percent of ${data.totalExams} scheduled examinations verified without errors`
            }
          >
            {hasErrors ? (
              activeBreakdownItems.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() =>
                    setActiveCategory((prev) => (prev === seg.categoryId ? 'all' : seg.categoryId))
                  }
                  title={`${seg.label}: ${seg.count} (${seg.sharePct}%)`}
                  style={{ width: `${Math.max(seg.sharePct, 4)}%` }}
                  className={`${TONE_BAR_CLASSES[seg.tone]} h-full transition-opacity hover:opacity-85 cursor-pointer border-r border-white last:border-r-0`}
                  aria-label={`Filter by ${seg.label}: ${seg.count}`}
                />
              ))
            ) : (
              <div className="w-full h-full bg-emerald-500" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            {hasErrors ? (
              activeBreakdownItems.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() =>
                    setActiveCategory((prev) => (prev === seg.categoryId ? 'all' : seg.categoryId))
                  }
                  className="inline-flex items-center gap-1.5 text-left hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-xs ${TONE_BAR_CLASSES[seg.tone]} shrink-0`}
                  />
                  <span className="text-slate-600">{seg.label}</span>
                  <span className={`font-mono tabular-nums font-semibold ${TONE_TEXT_CLASSES[seg.tone]}`}>
                    {seg.count}
                  </span>
                </button>
              ))
            ) : (
              <span className="text-slate-500 font-mono tabular-nums">
                {data.totalExams} verified exams across {data.slotTimelines.length} active time slot
                {data.slotTimelines.length === 1 ? '' : 's'} · 0 overlaps · 0 capacity breaches
              </span>
            )}
          </div>
        </div>

        {/* Interactive Category Segmented Filter & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            role="tablist"
            aria-label="Filter conflicts by category"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {CONFLICT_CATEGORY_DEFS.map((cat) => {
              const count = data.categoryCounts[cat.id] ?? 0;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`conflict-filter-${cat.id}`}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{cat.shortLabel}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      count > 0 && cat.id !== 'all'
                        ? 'text-red-700 font-semibold'
                        : isActive
                        ? 'text-slate-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, hall, dept..."
              aria-label="Search timetable conflicts"
              data-testid="conflict-dashboard-search"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear conflict search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Two-Column Visual Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Overlapping Sessions Timeline Matrix */}
        <div
          className="lg:col-span-6 p-6 space-y-4"
          data-testid="overlapping-sessions-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-slate-500 shrink-0" />
                Session Overlap Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any slot to inspect simultaneous exams, hall collisions, and shared invigilators.
              </p>
            </div>
            {selectedSlotKey && (
              <button
                type="button"
                onClick={() => setSelectedSlotKey(null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Clear slot
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3 w-28">Exam Date</th>
                  <th className="py-2 px-2">FN (09:30 – 12:30)</th>
                  <th className="py-2 pl-2">AN (14:00 – 17:00)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dateMatrix.map((row) => (
                  <tr
                    key={row.date}
                    data-testid={row.isSunday ? `conflict-matrix-sunday-${row.date}` : undefined}
                    className={row.isSunday ? 'bg-red-50 text-red-700 font-semibold' : undefined}
                  >
                    <td className="py-2.5 pr-3 pl-2 align-top whitespace-nowrap">
                      <div
                        className={`font-mono tabular-nums font-medium ${
                          row.isSunday ? 'text-red-700 font-bold' : 'text-slate-900'
                        }`}
                      >
                        {row.displayDate}
                      </div>
                      <div
                        className={`text-[11px] ${
                          row.isSunday ? 'text-red-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {row.dayName}
                      </div>
                      {row.sameDayOverlapDepts.length > 0 && (
                        <div className="text-[11px] text-red-700 font-medium mt-0.5 truncate max-w-[112px]">
                          Same-day: {row.sameDayOverlapDepts.join(', ')}
                        </div>
                      )}
                    </td>
                    {row.isHoliday ? (
                      <td colSpan={2} className="py-2 px-2 align-middle">
                        <div className="h-14 rounded-lg border border-red-200 bg-red-100/70 flex items-center justify-between px-4 text-xs font-semibold text-red-700">
                          <span>{row.holidayLabel}</span>
                          <span className="font-mono text-red-700">—</span>
                        </div>
                      </td>
                    ) : (
                      [row.fnSlot, row.anSlot].map((slot, colIdx) => {
                      const colLabel = colIdx === 0 ? 'FN' : 'AN';
                      if (!slot) {
                        return (
                          <td key={`${row.date}-${colLabel}`} className="py-2 px-2 align-top">
                            <div className="h-14 rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                              Open
                            </div>
                          </td>
                        );
                      }
                      const isSelected = selectedSlotKey === slot.slotKey;
                      const cellStyle =
                        slot.severity === 'error'
                          ? isSelected
                            ? 'bg-red-100 border-red-500 text-red-950 ring-2 ring-red-500/20'
                            : 'bg-red-50 border-red-200 text-red-950 hover:border-red-400'
                          : slot.severity === 'warning'
                          ? isSelected
                            ? 'bg-amber-100 border-amber-500 text-amber-950 ring-2 ring-amber-500/20'
                            : 'bg-amber-50 border-amber-200 text-amber-950 hover:border-amber-400'
                          : isSelected
                          ? 'bg-blue-50 border-blue-500 text-slate-900 ring-2 ring-blue-500/20'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300';

                      const flags = [];
                      if (slot.hallOverlaps.length > 0) {
                        flags.push(`${slot.hallOverlaps.length} hall clash`);
                      }
                      if (slot.studentClashCount > 0) {
                        flags.push(`${slot.studentClashCount} stu clash`);
                      }
                      if (slot.invigilatorOverlaps.length > 0) {
                        flags.push(`${slot.invigilatorOverlaps.length} inv clash`);
                      }
                      if (slot.capacityViolationCount > 0) {
                        flags.push(`${slot.capacityViolationCount} cap over`);
                      }
                      if (slot.sessionConsistencyCount > 0) {
                        flags.push(`session mix`);
                      }
                      if (slot.sameDayDeptCount > 0) {
                        flags.push(`same-day dept`);
                      }
                      if (slot.gapViolationCount > 0) {
                        flags.push(`gap rule`);
                      }
                      if (flags.length === 0 && slot.parallelDeptAdvisoryCount > 0) {
                        flags.push(`parallel cohort`);
                      }

                      return (
                        <td key={slot.slotKey} className="py-2 px-2 align-top">
                          <button
                            type="button"
                            data-testid={`slot-cell-${slot.date}-${slot.session}`}
                            onClick={() =>
                              setSelectedSlotKey((prev) =>
                                prev === slot.slotKey ? null : slot.slotKey
                              )
                            }
                            aria-pressed={isSelected}
                            className={`w-full min-h-14 text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${cellStyle}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono tabular-nums font-semibold text-xs">
                                {slot.exams.length} exam{slot.exams.length === 1 ? '' : 's'}
                              </span>
                              <span
                                className={`font-mono tabular-nums text-[11px] ${
                                  slot.severity === 'error'
                                    ? 'text-red-700 font-semibold'
                                    : slot.severity === 'warning'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-emerald-700 font-medium'
                                }`}
                              >
                                {slot.severity === 'error'
                                  ? 'Conflict'
                                  : slot.severity === 'warning'
                                  ? 'Advisory'
                                  : `${slot.loadPct}% load`}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] truncate text-slate-600">
                              {flags.length > 0
                                ? flags.join(' · ')
                                : slot.exams.map((e) => e.subjectCode).join(', ')}
                            </div>
                          </button>
                        </td>
                      );
                    })
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Hall Capacity & Load Visualization */}
        <div
          className="lg:col-span-6 p-6 space-y-4"
          data-testid="capacity-violations-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                Hall Capacity Utilization
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by fill ratio against the <span className="font-mono tabular-nums">100%</span> hall seating limit.
              </p>
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCapacityFilterMode('all')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  capacityFilterMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({data.capacityBars.length})
              </button>
              <button
                type="button"
                data-testid="capacity-filter-flagged"
                onClick={() => setCapacityFilterMode('flagged')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  capacityFilterMode === 'flagged'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Flagged ({data.capacityBars.filter((b) => b.isViolation || b.isTight || b.isDoubleBooked).length})
              </button>
            </div>
          </div>

          {visibleCapacityBars.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No capacity violations or tight-fit halls detected in this view.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Scale Header */}
              <div className="relative h-4 text-[10px] font-mono tabular-nums text-slate-400">
                <span className="absolute left-0">0%</span>
                <span
                  style={{ left: `${thresholdLeftPct}%` }}
                  className="absolute -translate-x-1/2 text-slate-600 font-semibold"
                >
                  100% limit
                </span>
                <span className="absolute right-0">{maxBarScalePct}%</span>
              </div>

              <div className="space-y-2.5">
                {visibleCapacityBars.map((bar) => {
                  const widthPct = Math.min(100, (bar.utilizationPct / maxBarScalePct) * 100);
                  const isSlotSelected = selectedSlotKey === bar.slotKey;
                  const fillClass = bar.isViolation
                    ? 'bg-red-600'
                    : bar.isDoubleBooked
                    ? 'bg-rose-500'
                    : bar.isTight
                    ? 'bg-amber-500'
                    : 'bg-blue-600';

                  return (
                    <button
                      key={bar.examId}
                      type="button"
                      data-testid={`capacity-bar-${bar.subjectCode}`}
                      onClick={() =>
                        setSelectedSlotKey((prev) => (prev === bar.slotKey ? null : bar.slotKey))
                      }
                      className={`w-full text-left py-1.5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer ${
                        isSlotSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <div className="truncate text-slate-900">
                          <span className="font-mono font-semibold">{bar.hallNumber}</span>
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                          <span className="font-medium">{bar.subjectCode}</span>
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                          <span className="text-slate-500 font-mono tabular-nums">
                            {bar.displayDate} {bar.session}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
                          <span className="text-slate-600">
                            {bar.enrolled}/{bar.capacity}
                          </span>
                          {bar.isUnavailable ? (
                            <span className="text-red-700 font-semibold">Unavailable</span>
                          ) : bar.overflowSeats > 0 ? (
                            <span className="text-red-700 font-semibold">
                              +{bar.overflowSeats} over ({bar.utilizationPct}%)
                            </span>
                          ) : bar.isDoubleBooked ? (
                            <span className="text-red-700 font-semibold">
                              Shared ({bar.sharedHallPeers}x)
                            </span>
                          ) : bar.isTight ? (
                            <span className="text-amber-700 font-medium">
                              {bar.utilizationPct}% tight
                            </span>
                          ) : (
                            <span className="text-slate-500">{bar.utilizationPct}%</span>
                          )}
                        </div>
                      </div>

                      <div className="relative w-full h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          style={{ width: `${Math.max(widthPct, 2)}%` }}
                          className={`h-full rounded-sm ${fillClass}`}
                        />
                        <div
                          aria-hidden="true"
                          style={{ left: `${thresholdLeftPct}%` }}
                          className="absolute top-0 bottom-0 w-px bg-slate-400"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {totalFilteredCapacityCount > MAX_VISIBLE_CAPACITY_BARS && (
                <button
                  type="button"
                  onClick={() => setShowAllCapacityBars((prev) => !prev)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  {showAllCapacityBars
                    ? 'Show top 10 assignments'
                    : `Show all ${totalFilteredCapacityCount} assignments`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Selected Slot Inspector OR Live Filtered Error Drill-Down */}
      {(activeSlot || filteredIssues.length > 0 || activeCategory !== 'all' || searchQuery) && (
        <div
          data-testid="conflict-inspector-panel"
          className="border-t border-slate-200 px-6 py-4 bg-slate-50/60 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900">
              {activeSlot
                ? `Slot Inspector: ${activeSlot.displayDate} · ${activeSlot.fullSession} (${activeSlot.exams.length} exam${activeSlot.exams.length === 1 ? '' : 's'})`
                : `Filtered Error Details (${filteredIssues.length})`}
            </div>
            {(activeSlot || activeCategory !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSlotKey(null);
                  setActiveCategory('all');
                  setSearchQuery('');
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {activeSlot && (activeSlot.hallOverlaps.length > 0 || activeSlot.invigilatorOverlaps.length > 0) && (
            <div className="space-y-1 text-xs text-red-800">
              {activeSlot.hallOverlaps.map((ho) => (
                <div key={ho.hallId} className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                  <span>
                    Hall <strong className="font-mono">{ho.hallNumber}</strong> assigned to{' '}
                    <span className="font-mono font-medium">{ho.examCodes.join(' & ')}</span> simultaneously
                    {' · '}combined <span className="font-mono tabular-nums">{ho.combinedEnrolled}/{ho.hallCapacity}</span> seats
                  </span>
                </div>
              ))}
              {activeSlot.invigilatorOverlaps.map((io) => (
                <div key={io.invigilatorId} className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                  <span>
                    Invigilator <strong>{io.invigilatorName}</strong> double-booked on{' '}
                    <span className="font-mono font-medium">{io.examCodes.join(' & ')}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeSlot && filteredIssues.length === 0 ? (
            <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
              {activeSlot.exams.map((exam) => (
                <div key={exam.examId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-900">{exam.subjectCode}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-800">{exam.subjectName}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500">
                      {exam.department}
                      {exam.batch ? ` Batch ${exam.batch}` : ''}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-600">
                    Hall {exam.hallNumber} ({exam.enrolledCount}/{exam.hallCapacity}) · {exam.invigilatorName}
                  </div>
                </div>
              ))}
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              No errors match the current filter criteria.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
              {filteredIssues.map((issue) => (
                <div
                  key={issue.examId}
                  data-testid={`conflict-issue-row-${issue.subjectCode}`}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-900">
                      <span className="font-mono font-semibold">{issue.subjectCode}</span>
                      <span className="font-medium">{issue.subjectName}</span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        {issue.department}
                        {issue.batch ? ` Batch ${issue.batch}` : ''}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {issue.displayDate} {issue.session}
                      </span>
                    </div>
                    <div className="mt-0.5 text-red-700 font-medium">
                      {issue.details.join(' · ')}
                    </div>
                  </div>

                  {/* Quick Inline Hall Reassignment for Capacity / Hall Clashes */}
                  {onUpdateScheduledExam &&
                    availableHalls.length > 0 &&
                    (issue.categories.includes('capacity') ||
                      issue.categories.includes('overlapping')) && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          htmlFor={`quick-hall-${issue.examId}`}
                          className="text-[11px] text-slate-500 whitespace-nowrap"
                        >
                          Hall:
                        </label>
                        <select
                          id={`quick-hall-${issue.examId}`}
                          value={issue.hallId || ''}
                          disabled={updatingExamId === issue.examId}
                          onChange={(e) => handleHallQuickChange(issue, e.target.value)}
                          aria-label={`Reassign hall for ${issue.subjectCode}`}
                          className="px-2 py-1 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 disabled:opacity-50"
                        >
                          {availableHalls.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.hallNumber} ({h.capacity}){h.available === false ? ' - Off' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                  {/* Quick Inline Faculty Override for Invigilator Clashes */}
                  {onOverrideFaculty &&
                    faculty.length > 0 &&
                    issue.categories.includes('faculty') && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          htmlFor={`quick-fac-${issue.examId}`}
                          className="text-[11px] text-slate-500 whitespace-nowrap"
                        >
                          Invigilator:
                        </label>
                        <select
                          id={`quick-fac-${issue.examId}`}
                          value={issue.invigilatorId || ''}
                          onChange={(e) => onOverrideFaculty(issue.examId, e.target.value)}
                          aria-label={`Quick override invigilator for ${issue.subjectCode}`}
                          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                        >
                          {faculty.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}{!f.available ? ' - Leave' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
