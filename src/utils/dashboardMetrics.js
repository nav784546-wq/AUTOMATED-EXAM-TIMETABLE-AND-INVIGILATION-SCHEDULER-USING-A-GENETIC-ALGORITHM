/**
 * Pure dashboard metric & chart data builders for OverviewDashboard,
 * DashboardSummary, and DashboardWidget.
 */
import { normalizeCohortKey, resolveItemBatch } from './batchSubjectSync.js';
import { enumerateDatesInRange, hasExamConflict } from './scheduleHelpers.js';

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
  batches = [],
  subjects = [],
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

  const batchSet = new Set(
    (batches || []).map((b) => String(b || '').trim()).filter(Boolean)
  );
  for (const s of subjects || []) {
    const b = String(s?.batch || '').trim();
    if (b) batchSet.add(b);
  }
  for (const st of students || []) {
    const b = String(st?.batch || '').trim();
    if (b) batchSet.add(b);
  }

  return {
    totalScheduledExams,
    availableClassrooms,
    totalClassrooms,
    pendingInvigilations,
    totalStudents: students.length,
    activeDepartments: departments.length,
    totalFaculty: faculty.length,
    totalBatches: batchSet.size,
    totalSubjects: subjects.length,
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
  batches = [],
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

  const filteredSubjects = isFiltered
    ? (subjects || []).filter((sub) => {
        if (selectedDepartment !== 'ALL' && sub.department !== selectedDepartment) {
          return false;
        }
        if (batchKey && batchKey !== 'all' && normalizeCohortKey(sub.batch) !== batchKey) {
          return false;
        }
        if (selectedSemester !== 'ALL' && sub.semester !== undefined && sub.semester !== null) {
          return Number(sub.semester) === Number(selectedSemester);
        }
        return true;
      })
    : subjects;

  const base = computeDashboardSummary({
    schedule: filteredSchedule,
    halls,
    faculty,
    students: filteredStudents,
    departments,
    batches,
    subjects: filteredSubjects,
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
      item.hasSundayViolation ||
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

export function computeOverviewAnalytics({
  schedule = [],
  students = [],
  subjects = [],
  halls = [],
  departments = [],
  batches = [],
  availableDates = [],
  selectedDepartment = 'ALL',
  selectedBatch = 'ALL',
  selectedSemester = 'ALL',
}) {
  const batchKey = normalizeCohortKey(selectedBatch);
  const scopedSchedule = filterScheduleByDepartmentAndSemester({
    schedule,
    subjects,
    department: selectedDepartment,
    semester: selectedSemester,
    batch: selectedBatch,
  });

  const scopedStudents = (students || []).filter((st) => {
    if (selectedDepartment !== 'ALL' && st.department !== selectedDepartment) return false;
    if (batchKey && batchKey !== 'all' && normalizeCohortKey(st.batch) !== batchKey) return false;
    if (
      selectedSemester !== 'ALL' &&
      st.semester !== undefined &&
      st.semester !== null &&
      Number(st.semester) !== Number(selectedSemester)
    ) {
      return false;
    }
    return true;
  });

  // Department-wise student distribution (filtered by selectedBatch / semester only so users can click any dept)
  const deptCounts = new Map();
  for (const dept of departments || []) {
    const name = typeof dept === 'string' ? dept : dept?.name;
    if (name) deptCounts.set(name, 0);
  }
  for (const st of students || []) {
    if (batchKey && batchKey !== 'all' && normalizeCohortKey(st.batch) !== batchKey) continue;
    const dept = st.department || 'Unassigned';
    deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
  }
  const studentByDepartment = Array.from(deptCounts.entries()).map(([department, count]) => ({
    department,
    shortDept: abbreviateDepartment(department),
    count,
  }));

  // Batch-wise student distribution (respects selectedDepartment)
  const batchCounts = new Map();
  for (const b of batches || []) {
    const val = String(b || '').trim();
    if (val) batchCounts.set(val, 0);
  }
  for (const st of students || []) {
    if (selectedDepartment !== 'ALL' && st.department !== selectedDepartment) continue;
    const b = String(st.batch || 'Unassigned').trim();
    batchCounts.set(b, (batchCounts.get(b) || 0) + 1);
  }
  const studentByBatch = Array.from(batchCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([batch, count]) => ({ batch, count }));

  // FN vs AN Session Distribution
  let fnCount = 0;
  let anCount = 0;
  for (const item of scopedSchedule) {
    if (String(item.session || '').startsWith('FN')) fnCount += 1;
    else if (String(item.session || '').startsWith('AN')) anCount += 1;
  }
  const sessionTotal = fnCount + anCount;
  const sessionDistribution = {
    fnCount,
    anCount,
    total: sessionTotal,
    fnPercent: sessionTotal > 0 ? Math.round((fnCount / sessionTotal) * 100) : 0,
    anPercent: sessionTotal > 0 ? Math.round((anCount / sessionTotal) * 100) : 0,
  };

  // Hall utilization chart data (peak slot fill rate per hall)
  const hallSlotTotals = new Map();
  for (const item of scopedSchedule) {
    if (!item.hallNumber) continue;
    const key = `${item.hallNumber}||${item.date}||${item.session}`;
    hallSlotTotals.set(key, (hallSlotTotals.get(key) || 0) + Number(item.enrolledCount || 0));
  }
  const hallUtilization = (halls || []).map((hall) => {
    const hallExams = scopedSchedule.filter(
      (ex) => ex.hallId === hall.id || ex.hallNumber === hall.hallNumber
    );
    let peakEnrolled = 0;
    for (const ex of hallExams) {
      const slotLoad = hallSlotTotals.get(`${hall.hallNumber}||${ex.date}||${ex.session}`) || 0;
      if (slotLoad > peakEnrolled) peakEnrolled = slotLoad;
    }
    const cap = Number(hall.capacity || 0);
    const utilizationPct = cap > 0 ? Math.min(100, Math.round((peakEnrolled / cap) * 100)) : 0;
    return {
      id: hall.id,
      hallNumber: hall.hallNumber,
      building: hall.building || '',
      capacity: cap,
      available: Boolean(hall.available),
      examCount: hallExams.length,
      peakEnrolled,
      utilizationPct,
    };
  });

  // Calendar days across active window (preserving Sundays as holidays)
  const dateEntries = enumerateDatesInRange(scopedSchedule, { availableDates });
  const examsByDate = new Map();
  for (const item of scopedSchedule) {
    if (!item.date) continue;
    if (!examsByDate.has(item.date)) examsByDate.set(item.date, []);
    examsByDate.get(item.date).push(item);
  }
  const calendarDays = dateEntries.map((entry) => {
    const dayExams = examsByDate.get(entry.iso) || [];
    return {
      ...entry,
      totalExams: dayExams.length,
      fnExams: dayExams.filter((ex) => String(ex.session || '').startsWith('FN')).length,
      anExams: dayExams.filter((ex) => String(ex.session || '').startsWith('AN')).length,
      hasConflict: dayExams.some((ex) => hasExamConflict(ex)),
      exams: dayExams,
    };
  });

  // Chronological upcoming exams
  const upcomingExams = [...scopedSchedule]
    .filter((ex) => !ex.isHoliday && !ex.isSunday)
    .sort((a, b) => {
      const d = String(a.date || '').localeCompare(String(b.date || ''));
      if (d !== 0) return d;
      const sa = String(a.session || '').startsWith('FN') ? 0 : 1;
      const sb = String(b.session || '').startsWith('FN') ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return String(a.subjectCode || '').localeCompare(String(b.subjectCode || ''));
    });

  return {
    scopedStudentCount: scopedStudents.length,
    studentByDepartment,
    studentByBatch,
    sessionDistribution,
    hallUtilization,
    calendarDays,
    upcomingExams,
  };
}
