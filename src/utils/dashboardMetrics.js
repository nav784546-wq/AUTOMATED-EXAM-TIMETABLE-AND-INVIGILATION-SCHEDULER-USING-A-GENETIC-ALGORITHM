/**
 * Pure dashboard metric & chart data builders for OverviewDashboard,
 * DashboardSummary, and DashboardWidget.
 */
import { normalizeCohortKey, resolveItemBatch } from './batchSubjectSync.js';

export function abbreviateDepartment(departmentName) {
  const name = String(departmentName || '').trim();
  if (!name) return 'General';
  if (name === 'B.Sc. Computer Science (B.Sc. CSE)') return 'B.Sc. CSE';
  if (name.length <= 16) return name;
  return `${name.slice(0, 14)}…`;
}

export function computeDashboardSummary({
  schedule = [],
  halls = [],
  faculty = [],
  students = [],
  departments = [],
}) {
  const facultyById = new Map(faculty.map((f) => [f.id, f]));

  const totalScheduledExams = schedule.length;
  const totalClassrooms = halls.length;
  const availableClassrooms = halls.filter((h) => Boolean(h.available)).length;

  const pendingInvigilations = schedule.filter((item) => {
    const invId = item.invigilatorId || item.facultyId;
    if (!invId || !item.invigilatorName || item.invigilatorName === 'N/A') {
      return true;
    }
    if (item.hasInvigilatorConflict) {
      return true;
    }
    const fac = facultyById.get(invId);
    if (fac && !fac.available) {
      return true;
    }
    return false;
  }).length;

  return {
    totalScheduledExams,
    availableClassrooms,
    totalClassrooms,
    pendingInvigilations,
    totalStudents: students.length,
    activeDepartments: departments.length,
    totalFaculty: faculty.length,
  };
}

export function resolveItemSemester(item, subjectById) {
  if (!item) return null;
  if (item.semester !== undefined && item.semester !== null && item.semester !== '') {
    return Number(item.semester);
  }
  const sub = subjectById?.get(item.subjectId);
  if (sub && sub.semester !== undefined && sub.semester !== null && sub.semester !== '') {
    return Number(sub.semester);
  }
  return null;
}

export function filterScheduleByDepartmentAndSemester({
  schedule = [],
  subjects = [],
  department = 'ALL',
  semester = 'ALL',
  batch = 'ALL',
}) {
  const subjectById = new Map((subjects || []).map((s) => [s.id, s]));
  const batchKey = normalizeCohortKey(batch);
  return (schedule || []).filter((item) => {
    if (department && department !== 'ALL' && item.department !== department) {
      return false;
    }
    if (batchKey && batchKey !== 'all') {
      const itemBatch = normalizeCohortKey(resolveItemBatch(item, subjectById));
      if (!itemBatch || itemBatch !== batchKey) {
        return false;
      }
    }
    if (semester && semester !== 'ALL') {
      const itemSem = resolveItemSemester(item, subjectById);
      if (Number(itemSem) !== Number(semester)) {
        return false;
      }
    }
    return true;
  });
}

export function computeScopedDashboardSummary({
  schedule = [],
  halls = [],
  faculty = [],
  students = [],
  departments = [],
  subjects = [],
  conflicts = {},
  selectedDepartment = 'ALL',
  selectedSemester = 'ALL',
  selectedBatch = 'ALL',
}) {
  const isFiltered =
    selectedDepartment !== 'ALL' ||
    selectedSemester !== 'ALL' ||
    (selectedBatch && selectedBatch !== 'ALL');
  const filteredSchedule = isFiltered
    ? filterScheduleByDepartmentAndSemester({
        schedule,
        subjects,
        department: selectedDepartment,
        semester: selectedSemester,
        batch: selectedBatch,
      })
    : schedule;

  const batchKey = normalizeCohortKey(selectedBatch);
  const filteredStudents = isFiltered
    ? (students || []).filter((st) => {
        if (selectedDepartment !== 'ALL' && st.department !== selectedDepartment) {
          return false;
        }
        if (batchKey && batchKey !== 'all' && normalizeCohortKey(st.batch) !== batchKey) {
          return false;
        }
        if (selectedSemester !== 'ALL' && st.semester !== undefined && st.semester !== null) {
          return Number(st.semester) === Number(selectedSemester);
        }
        return true;
      })
    : students;

  const base = computeDashboardSummary({
    schedule: filteredSchedule,
    halls,
    faculty,
    students: filteredStudents,
    departments,
  });

  if (!isFiltered) {
    return {
      ...base,
      isFiltered: false,
      totalHardViolations: conflicts?.totalHardViolations ?? 0,
      departmentWarnings: conflicts?.departmentWarnings ?? 0,
      hallUtilizationRate: conflicts?.utilizationRate ?? 0,
      filteredSchedule,
    };
  }

  let scopedEnrolled = 0;
  let scopedCapacity = 0;
  let scopedViolations = 0;
  let scopedWarnings = 0;

  for (const item of filteredSchedule) {
    scopedEnrolled += Number(item.enrolledCount || 0);
    scopedCapacity += Number(item.hallCapacity || 0);
    if (
      item.hasStudentClash ||
      item.hasInvigilatorConflict ||
      item.hasCapacityIssue ||
      item.hasHallDoubleBooking ||
      item.hasDepartmentDateViolation ||
      item.hasDepartmentGapViolation ||
      item.hasDepartmentIndependenceViolation ||
      item.hasSessionConsistencyViolation
    ) {
      scopedViolations += 1;
    }
    if (item.hasDepartmentWarning) {
      scopedWarnings += 1;
    }
  }

  const scopedUtilization =
    scopedCapacity > 0 ? Math.round(Math.min(100, (scopedEnrolled / scopedCapacity) * 100) * 10) / 10 : 0;

  return {
    ...base,
    isFiltered: true,
    totalHardViolations: scopedViolations,
    departmentWarnings: scopedWarnings,
    hallUtilizationRate: scopedUtilization,
    filteredSchedule,
  };
}

export function getAvailableSemesters({ schedule = [], subjects = [] }) {
  const semesterSet = new Set();
  for (const sub of subjects) {
    if (sub.semester !== undefined && sub.semester !== null && sub.semester !== '') {
      semesterSet.add(Number(sub.semester));
    }
  }
  for (const item of schedule) {
    if (item.semester !== undefined && item.semester !== null && item.semester !== '') {
      semesterSet.add(Number(item.semester));
    }
  }
  return Array.from(semesterSet)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

export function getAvailableBatches({ schedule = [], subjects = [], batches = [] }) {
  const batchSet = new Set();
  for (const b of batches || []) {
    const val = String(b || '').trim();
    if (val) batchSet.add(val);
  }
  for (const sub of subjects || []) {
    const val = String(sub?.batch || '').trim();
    if (val) batchSet.add(val);
  }
  for (const item of schedule || []) {
    const val = String(item?.batch || item?.academicYear || '').trim();
    if (val) batchSet.add(val);
  }
  return Array.from(batchSet).sort((a, b) => a.localeCompare(b));
}

export function buildDepartmentExamDistribution({
  schedule = [],
  departments = [],
  subjects = [],
  semester = 'ALL',
  batch = 'ALL',
}) {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const counts = new Map();
  const batchKey = normalizeCohortKey(batch);

  for (const dept of departments) {
    const deptName = typeof dept === 'string' ? dept : dept?.name;
    if (deptName) {
      counts.set(deptName, { scheduledExams: 0, enrolledStudents: 0 });
    }
  }

  for (const item of schedule) {
    const itemSemester =
      item.semester ?? subjectById.get(item.subjectId)?.semester ?? null;

    if (semester !== 'ALL' && Number(itemSemester) !== Number(semester)) {
      continue;
    }

    if (batchKey && batchKey !== 'all') {
      const itemBatch = normalizeCohortKey(resolveItemBatch(item, subjectById));
      if (!itemBatch || itemBatch !== batchKey) {
        continue;
      }
    }

    const dept = item.department || 'General';
    if (!counts.has(dept)) {
      counts.set(dept, { scheduledExams: 0, enrolledStudents: 0 });
    }
    const entry = counts.get(dept);
    entry.scheduledExams += 1;
    entry.enrolledStudents += Number(item.enrolledCount || 0);
  }

  return Array.from(counts.entries()).map(([department, stats]) => ({
    department,
    shortDept: abbreviateDepartment(department),
    scheduledExams: stats.scheduledExams,
    enrolledStudents: stats.enrolledStudents,
  }));
}
