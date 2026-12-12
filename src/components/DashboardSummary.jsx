import React from 'react';
import {
  GraduationCap,
  Building2,
  CalendarCheck,
  Users,
  DoorOpen,
  ClipboardClock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Percent,
  Layers,
  BookOpen,
} from 'lucide-react';

export const DashboardSummary = ({
  totalStudents = 0,
  activeDepartments = 0,
  totalBatches = 0,
  totalSubjects = 0,
  scheduledExams = 0,
  totalFaculty = 0,
  availableClassrooms = 0,
  totalClassrooms = 0,
  pendingInvigilations = 0,
  hallUtilizationRate = 0,
  totalHardViolations = 0,
  departmentWarnings = 0,
  bestFitness = 0,
  convergedAtGeneration = 0,
  executionTimeMs = 0,
  workloadStdDev = 0,
  isFiltered = false,
}) => {
  const allInvigilationsAssigned = pendingInvigilations === 0;
  const isConflictFree = totalHardViolations === 0;

  const primaryCards = [
    {
      id: 'schedule-integrity',
      label: 'Schedule Integrity & Conflicts',
      value: isConflictFree ? '0 Conflicts' : `${totalHardViolations} Issues`,
      subtext: isConflictFree ? (
        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Fitness {bestFitness} · {executionTimeMs}ms
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-red-700 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Hard constraint violation(s)
        </span>
      ),
      icon: isConflictFree ? (
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
      ) : (
        <AlertTriangle className="w-4 h-4 text-red-600" />
      ),
      tone: isConflictFree ? 'text-emerald-700' : 'text-red-700',
    },
    {
      id: 'scheduled-exams',
      label: 'Total Scheduled Examinations',
      value: scheduledExams,
      subtext:
        departmentWarnings > 0
          ? `${departmentWarnings} parallel dept advisory`
          : 'Active examination timetable',
      icon: <CalendarCheck className="w-4 h-4 text-blue-700" />,
      tone: 'text-slate-900',
    },
    {
      id: 'hall-utilization',
      label: 'Examination Hall Utilization',
      value: `${hallUtilizationRate}%`,
      subtext: `${availableClassrooms} of ${totalClassrooms} halls active · Gen ${convergedAtGeneration}`,
      icon: <Percent className="w-4 h-4 text-blue-700" />,
      tone: 'text-slate-900',
    },
    {
      id: 'pending-invigilations',
      label: 'Pending Invigilator Allocations',
      value: pendingInvigilations,
      subtext: allInvigilationsAssigned ? (
        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          All duties assigned
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Requires faculty assignment
        </span>
      ),
      icon: <ClipboardClock className="w-4 h-4 text-blue-700" />,
      tone: allInvigilationsAssigned ? 'text-slate-900' : 'text-amber-700',
    },
  ];

  const secondaryCards = [
    {
      id: 'total-students',
      label: isFiltered ? 'Students (Filtered)' : 'Total Students',
      value: totalStudents,
      icon: <GraduationCap className="w-4 h-4 text-blue-700" />,
    },
    {
      id: 'active-departments',
      label: 'Active Departments',
      value: activeDepartments,
      icon: <Building2 className="w-4 h-4 text-blue-700" />,
    },
    {
      id: 'total-batches',
      label: 'Total Academic Batches',
      value: totalBatches,
      icon: <Layers className="w-4 h-4 text-blue-700" />,
    },
    {
      id: 'total-faculty',
      label: 'Total Faculty',
      value: totalFaculty,
      sub: `σ ${workloadStdDev}`,
      icon: <Users className="w-4 h-4 text-blue-700" />,
    },
    {
      id: 'available-halls',
      label: 'Available Examination Halls',
      value: `${availableClassrooms}/${totalClassrooms}`,
      icon: <DoorOpen className="w-4 h-4 text-blue-700" />,
    },
    {
      id: 'total-subjects',
      label: isFiltered ? 'Subjects (Filtered)' : 'Total Subjects',
      value: totalSubjects,
      icon: <BookOpen className="w-4 h-4 text-blue-700" />,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Primary Single-Row KPI Strip (4 Core Operational Metrics) */}
      <section
        aria-label="Dashboard Primary KPIs"
        data-testid="primary-kpi-row"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
      >
        {primaryCards.map((card) => (
          <div
            key={card.id}
            data-testid={`kpi-card-${card.id}`}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 text-slate-600 text-xs font-medium mb-1.5">
              <span className="truncate">{card.label}</span>
              {card.icon}
            </div>
            <div className={`text-2xl font-bold font-mono tabular-nums leading-tight ${card.tone}`}>
              {card.value}
            </div>
            <div className="text-xs text-slate-600 mt-1.5 truncate">{card.subtext}</div>
          </div>
        ))}
      </section>

      {/* Secondary 6-Card Academic Inventory Grid */}
      <section
        aria-label="Institution Inventory KPIs"
        data-testid="secondary-kpi-grid"
        className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3"
      >
        {secondaryCards.map((item) => (
          <div
            key={item.id}
            data-testid={`kpi-secondary-${item.id}`}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 flex flex-col justify-between min-w-0"
          >
            <div className="flex items-start justify-between gap-2 text-[11px] font-medium text-slate-600 leading-tight">
              <span title={item.label}>
                {item.label}
              </span>
              <span className="shrink-0 mt-0.5">{item.icon}</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                {item.value}
              </span>
              {item.sub && (
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {item.sub}
                </span>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
