import {
  SUNDAY_HOLIDAY_LABEL,
  formatDisplayDate,
  getWeekdayName,
  isSundayDate,
  parseExamDate,
  resolveCohortIdentity,
  validateBatchSessionConsistency,
} from './conflictEvaluator.js';
import { enumerateDatesInRange } from './scheduleHelpers.js';

export const CONFLICT_CATEGORY_DEFS = [
  {
    id: 'all',
    label: 'All Errors',
    shortLabel: 'All',
    group: 'all',
  },
  {
    id: 'overlapping',
    label: 'Overlapping Sessions',
    shortLabel: 'Overlaps',
    group: 'overlapping',
  },
  {
    id: 'capacity',
    label: 'Capacity Violations',
    shortLabel: 'Capacity',
    group: 'capacity',
  },
  {
    id: 'batch-session',
    label: 'Mixed Batch Sessions',
    shortLabel: 'Batch Lock',
    group: 'batch-session',
  },
  {
    id: 'date-gap',
    label: 'Date & Gap Rules',
    shortLabel: 'Date / Gap',
    group: 'date-gap',
  },
  {
    id: 'faculty',
    label: 'Invigilator Clashes',
    shortLabel: 'Faculty',
    group: 'faculty',
  },
];

function shortSession(session = '') {
  const s = String(session || '').trim().toUpperCase();
  if (s.startsWith('FN')) return 'FN';
  if (s.startsWith('AN')) return 'AN';
  return s.split(/\s+/)[0] || 'SLOT';
}

function sessionOrder(session = '') {
  const short = shortSession(session);
  if (short === 'FN') return 0;
  if (short === 'AN') return 1;
  return 2;
}

function normalizeToken(val = '') {
  return String(val ?? '').trim().toLowerCase();
}

function normalizeBatchToken(val = '') {
  return normalizeToken(val).replace(/^batch\s+/i, '').trim();
}

/**
 * Checks whether a single exam row matches the optional sidebar Academic Scope.
 */
export function matchesAcademicScope(item, selectedDepartment = 'ALL', selectedBatch = 'ALL') {
  if (!item) return false;
  const deptFilter = String(selectedDepartment || 'ALL').trim();
  const batchFilter = String(selectedBatch || 'ALL').trim();

  if (deptFilter && deptFilter.toUpperCase() !== 'ALL') {
    const itemDept = normalizeToken(item.department);
    if (itemDept !== normalizeToken(deptFilter)) return false;
  }

  if (batchFilter && batchFilter.toUpperCase() !== 'ALL') {
    const itemBatch = normalizeBatchToken(item.batch ?? item.academicYear ?? '');
    if (itemBatch !== normalizeBatchToken(batchFilter)) return false;
  }

  return true;
}

/**
 * Classifies all active hard-violation flags on an exam row into category keys.
 */
export function getExamErrorCategories(item) {
  if (!item) return [];
  const cats = [];
  if (item.hasHallDoubleBooking || item.hasStudentClash) {
    cats.push('overlapping');
  }
  if (item.hasCapacityIssue) {
    cats.push('capacity');
  }
  if (item.hasSessionConsistencyViolation) {
    cats.push('batch-session');
  }
  if (
    item.hasDepartmentDateViolation ||
    item.hasDepartmentGapViolation ||
    item.hasDepartmentIndependenceViolation ||
    item.hasSundayViolation
  ) {
    cats.push('date-gap');
  }
  if (item.hasInvigilatorConflict) {
    cats.push('faculty');
  }
  return cats;
}

/**
 * Builds deterministic real-time visualization data for ConflictDashboard
 * directly from existing schedule, conflicts, halls, and faculty records.
 */
export function buildConflictDashboardData({
  schedule = [],
  conflicts = {},
  halls = [],
  faculty = [],
  departments = [],
  subjects = [],
  availableDates = [],
  selectedDepartment = 'ALL',
  selectedBatch = 'ALL',
} = {}) {
  const safeSchedule = Array.isArray(schedule) ? schedule.filter(Boolean) : [];
  const hallMap = new Map((Array.isArray(halls) ? halls : []).filter((h) => h?.id).map((h) => [h.id, h]));
  const facMap = new Map((Array.isArray(faculty) ? faculty : []).filter((f) => f?.id).map((f) => [f.id, f]));

  const isScoped =
    (selectedDepartment && String(selectedDepartment).toUpperCase() !== 'ALL') ||
    (selectedBatch && String(selectedBatch).toUpperCase() !== 'ALL');

  const scopedSchedule = isScoped
    ? safeSchedule.filter((item) => matchesAcademicScope(item, selectedDepartment, selectedBatch))
    : safeSchedule;

  // Build (date, session) slot buckets from full schedule so cross-department
  // hall/faculty overlaps remain visible even when scoped to a single cohort.
  const fullHallSlotMap = new Map();
  const fullInvSlotMap = new Map();
  const fullDeptDateMap = new Map();

  for (const item of safeSchedule) {
    const parsed = parseExamDate(item.date);
    const isoDate = parsed ? parsed.iso : String(item.date || '').trim();
    const sess = shortSession(item.session);
    const slotKey = `${isoDate}|${sess}`;

    if (item.hallId || item.hallNumber) {
      const hKey = `${slotKey}|${item.hallId || item.hallNumber}`;
      if (!fullHallSlotMap.has(hKey)) fullHallSlotMap.set(hKey, []);
      fullHallSlotMap.get(hKey).push(item);
    }

    const invId = item.invigilatorId || item.facultyId;
    if (invId) {
      const iKey = `${slotKey}|${invId}`;
      if (!fullInvSlotMap.has(iKey)) fullInvSlotMap.set(iKey, []);
      fullInvSlotMap.get(iKey).push(item);
    }

    if (item.department && isoDate) {
      const dKey = `${normalizeToken(item.department)}|${isoDate}`;
      if (!fullDeptDateMap.has(dKey)) fullDeptDateMap.set(dKey, []);
      fullDeptDateMap.get(dKey).push(item);
    }
  }

  // Group scoped items into timeline slots
  const slotMap = new Map();
  for (const item of scopedSchedule) {
    const parsed = parseExamDate(item.date);
    const isoDate = parsed ? parsed.iso : String(item.date || '').trim() || 'Unscheduled';
    const sess = shortSession(item.session);
    const slotKey = `${isoDate}|${sess}`;

    if (!slotMap.has(slotKey)) {
      slotMap.set(slotKey, {
        slotKey,
        date: isoDate,
        displayDate: parsed ? formatDisplayDate(isoDate) : isoDate,
        session: sess,
        fullSession: item.session || sess,
        exams: [],
        hallOverlaps: [],
        invigilatorOverlaps: [],
        studentClashCount: 0,
        capacityViolationCount: 0,
        sessionConsistencyCount: 0,
        sameDayDeptCount: 0,
        gapViolationCount: 0,
        sundayViolationCount: 0,
        parallelDeptAdvisoryCount: 0,
        totalEnrolled: 0,
        totalHallCapacity: 0,
      });
    }

    const slot = slotMap.get(slotKey);
    slot.exams.push(item);
    slot.totalEnrolled += Number(item.enrolledCount ?? 0);
    slot.totalHallCapacity += Number(item.hallCapacity ?? hallMap.get(item.hallId)?.capacity ?? 0);

    if (item.hasStudentClash) slot.studentClashCount += 1;
    if (item.hasCapacityIssue) slot.capacityViolationCount += 1;
    if (item.hasSessionConsistencyViolation) slot.sessionConsistencyCount += 1;
    if (item.hasDepartmentDateViolation) slot.sameDayDeptCount += 1;
    if (item.hasDepartmentGapViolation || item.hasDepartmentIndependenceViolation) {
      slot.gapViolationCount += 1;
    }
    if (item.hasSundayViolation || isSundayDate(isoDate)) {
      slot.sundayViolationCount += 1;
    }
    if (item.hasDepartmentWarning && !item.hasStudentClash) {
      slot.parallelDeptAdvisoryCount += 1;
    }
  }

  const slotTimelines = Array.from(slotMap.values())
    .map((slot) => {
      const seenHallKeys = new Set();
      const seenInvKeys = new Set();

      for (const item of slot.exams) {
        if (item.hallId || item.hallNumber) {
          const hId = item.hallId || item.hallNumber;
          const fullKey = `${slot.slotKey}|${hId}`;
          const peers = fullHallSlotMap.get(fullKey) || [];
          if (peers.length > 1 && !seenHallKeys.has(fullKey)) {
            seenHallKeys.add(fullKey);
            slot.hallOverlaps.push({
              hallId: item.hallId || hId,
              hallNumber: item.hallNumber || hallMap.get(item.hallId)?.hallNumber || String(hId),
              examCodes: peers.map((p) => p.subjectCode || p.examId),
              departments: Array.from(new Set(peers.map((p) => p.department).filter(Boolean))),
              combinedEnrolled: peers.reduce((sum, p) => sum + Number(p.enrolledCount ?? 0), 0),
              hallCapacity: Number(item.hallCapacity ?? hallMap.get(item.hallId)?.capacity ?? 0),
              count: peers.length,
            });
          }
        }

        const invId = item.invigilatorId || item.facultyId;
        if (invId) {
          const fullKey = `${slot.slotKey}|${invId}`;
          const peers = fullInvSlotMap.get(fullKey) || [];
          if (peers.length > 1 && !seenInvKeys.has(fullKey)) {
            seenInvKeys.add(fullKey);
            const fac = facMap.get(invId);
            slot.invigilatorOverlaps.push({
              invigilatorId: invId,
              invigilatorName: item.invigilatorName || fac?.name || String(invId),
              examCodes: peers.map((p) => p.subjectCode || p.examId),
              count: peers.length,
            });
          }
        }
      }

      const overlapCount =
        slot.hallOverlaps.length + slot.invigilatorOverlaps.length + (slot.studentClashCount > 0 ? 1 : 0);
      const totalErrorScore =
        slot.hallOverlaps.length * 3 +
        slot.studentClashCount * 3 +
        slot.capacityViolationCount * 2 +
        slot.invigilatorOverlaps.length * 2 +
        slot.sameDayDeptCount * 2 +
        slot.sundayViolationCount * 3 +
        slot.sessionConsistencyCount +
        slot.gapViolationCount;

      let severity = 'clear';
      if (
        slot.hallOverlaps.length > 0 ||
        slot.studentClashCount > 0 ||
        slot.capacityViolationCount > 0 ||
        slot.invigilatorOverlaps.length > 0 ||
        slot.sameDayDeptCount > 0 ||
        slot.sundayViolationCount > 0 ||
        slot.sessionConsistencyCount > 0 ||
        slot.gapViolationCount > 0
      ) {
        severity = 'error';
      } else if (slot.parallelDeptAdvisoryCount > 0) {
        severity = 'warning';
      }

      const loadPct =
        slot.totalHallCapacity > 0
          ? Number(((slot.totalEnrolled / slot.totalHallCapacity) * 100).toFixed(1))
          : 0;

      return {
        ...slot,
        overlapCount,
        totalErrorScore,
        severity,
        loadPct,
      };
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return sessionOrder(a.session) - sessionOrder(b.session);
    });

  // Capacity utilization records (one per scheduled exam assignment)
  const capacityBars = scopedSchedule
    .map((item) => {
      const hall = hallMap.get(item.hallId);
      const enrolled = Number(item.enrolledCount ?? 0);
      const capacity = Number(item.hallCapacity ?? hall?.capacity ?? 0);
      const isUnavailable = Boolean(hall && hall.available === false);
      const utilizationPct = capacity > 0 ? Number(((enrolled / capacity) * 100).toFixed(1)) : enrolled > 0 ? 100 : 0;
      const overflowSeats = capacity > 0 ? Math.max(0, enrolled - capacity) : 0;
      const spareSeats = capacity > 0 ? Math.max(0, capacity - enrolled) : 0;
      const isViolation = Boolean(item.hasCapacityIssue) || overflowSeats > 0 || isUnavailable;
      const isTight = !isViolation && utilizationPct >= 85;

      const parsed = parseExamDate(item.date);
      const isoDate = parsed ? parsed.iso : String(item.date || '').trim();
      const sess = shortSession(item.session);
      const slotKey = `${isoDate}|${sess}`;
      const sharedHallPeers = item.hallId
        ? (fullHallSlotMap.get(`${slotKey}|${item.hallId}`) || []).length
        : 1;

      return {
        examId: item.examId || `${item.subjectCode}-${isoDate}-${sess}`,
        subjectCode: item.subjectCode || 'EXAM',
        subjectName: item.subjectName || '',
        department: item.department || '',
        batch: item.batch ?? item.academicYear ?? '',
        date: isoDate,
        displayDate: parsed ? formatDisplayDate(isoDate) : isoDate,
        session: sess,
        slotKey,
        hallId: item.hallId || '',
        hallNumber: item.hallNumber || hall?.hallNumber || 'Unassigned',
        enrolled,
        capacity,
        utilizationPct,
        overflowSeats,
        spareSeats,
        isUnavailable,
        isDoubleBooked: sharedHallPeers > 1 || Boolean(item.hasHallDoubleBooking),
        sharedHallPeers,
        isViolation,
        isTight,
        status: isViolation ? 'violation' : isTight ? 'tight' : 'nominal',
      };
    })
    .sort((a, b) => {
      if (a.isViolation !== b.isViolation) return a.isViolation ? -1 : 1;
      if (a.isDoubleBooked !== b.isDoubleBooked) return a.isDoubleBooked ? -1 : 1;
      if (b.utilizationPct !== a.utilizationPct) return b.utilizationPct - a.utilizationPct;
      return a.hallNumber.localeCompare(b.hallNumber);
    });

  // Cohort session summary (recomputed for scoped rows if filtered)
  const cohortSessionSummary = !isScoped &&
    Array.isArray(conflicts?.cohortSessionSummary) &&
    conflicts.cohortSessionSummary.length > 0
    ? conflicts.cohortSessionSummary
    : validateBatchSessionConsistency(scopedSchedule, { departments, subjects }).cohortSessions;

  const mixedCohortCount = cohortSessionSummary.filter((c) => !c.isConsistent).length;

  // Real-time error counts (derived directly from scoped rows when filtered,
  // or synced with evaluator summary when viewing full timetable)
  const studentClashes = isScoped
    ? scopedSchedule.filter((i) => i.hasStudentClash).length
    : Number(conflicts?.studentClashes ?? scopedSchedule.filter((i) => i.hasStudentClash).length);

  const hallDoubleBookings = isScoped
    ? scopedSchedule.filter((i) => i.hasHallDoubleBooking).length
    : Number(conflicts?.hallDoubleBookings ?? scopedSchedule.filter((i) => i.hasHallDoubleBooking).length);

  const capacityViolations = isScoped
    ? capacityBars.filter((b) => b.isViolation).length
    : Number(conflicts?.capacityViolations ?? capacityBars.filter((b) => b.isViolation).length);

  const invigilatorConflicts = isScoped
    ? scopedSchedule.filter((i) => i.hasInvigilatorConflict).length
    : Number(conflicts?.invigilatorConflicts ?? scopedSchedule.filter((i) => i.hasInvigilatorConflict).length);

  const sessionConsistencyViolations = isScoped
    ? mixedCohortCount
    : Number(conflicts?.sessionConsistencyViolations ?? mixedCohortCount);

  const sameDayViolations = isScoped
    ? scopedSchedule.filter((i) => i.hasDepartmentDateViolation).length
    : Number(
        conflicts?.departmentSameDayViolations ??
          scopedSchedule.filter((i) => i.hasDepartmentDateViolation).length
      );

  const gapViolations = isScoped
    ? scopedSchedule.filter((i) => i.hasDepartmentGapViolation || i.hasDepartmentIndependenceViolation).length
    : Number(
        (conflicts?.departmentGapViolations ?? 0) + (conflicts?.departmentIndependenceViolations ?? 0)
      );

  const sundayViolations = isScoped
    ? scopedSchedule.filter((i) => i.hasSundayViolation || isSundayDate(i.date)).length
    : Number(
        conflicts?.sundayViolations ??
          scopedSchedule.filter((i) => i.hasSundayViolation || isSundayDate(i.date)).length
      );

  const overlappingSessionCount = studentClashes + hallDoubleBookings;
  const dateGapCount = sameDayViolations + gapViolations + sundayViolations;
  const totalHardErrors =
    studentClashes +
    hallDoubleBookings +
    capacityViolations +
    invigilatorConflicts +
    sessionConsistencyViolations +
    dateGapCount;

  const affectedExams = scopedSchedule.filter((item) => getExamErrorCategories(item).length > 0);
  const cleanExamCount = Math.max(0, scopedSchedule.length - affectedExams.length);
  const integrityPct =
    scopedSchedule.length > 0
      ? Number(((cleanExamCount / scopedSchedule.length) * 100).toFixed(1))
      : 100;

  const totalEnrolled = capacityBars.reduce((sum, b) => sum + b.enrolled, 0);
  const totalCapacity = capacityBars.reduce((sum, b) => sum + b.capacity, 0);
  const overallUtilizationPct =
    totalCapacity > 0 ? Number(((totalEnrolled / totalCapacity) * 100).toFixed(1)) : 0;

  const totalOverflowSeats = capacityBars.reduce((sum, b) => sum + b.overflowSeats, 0);
  const tightCapacityCount = capacityBars.filter((b) => b.isTight).length;
  const overlappingSlotCount = slotTimelines.filter((s) => s.overlapCount > 0 || s.severity === 'error').length;

  const breakdown = [
    {
      id: 'hall-double',
      categoryId: 'overlapping',
      label: 'Hall Double-Bookings',
      count: hallDoubleBookings,
      tone: 'crimson',
    },
    {
      id: 'student-clash',
      categoryId: 'overlapping',
      label: 'Student Clashes',
      count: studentClashes,
      tone: 'rose',
    },
    {
      id: 'capacity',
      categoryId: 'capacity',
      label: 'Capacity Overflows',
      count: capacityViolations,
      tone: 'amber',
    },
    {
      id: 'faculty',
      categoryId: 'faculty',
      label: 'Invigilator Clashes',
      count: invigilatorConflicts,
      tone: 'orange',
    },
    {
      id: 'batch-session',
      categoryId: 'batch-session',
      label: 'Mixed Batch Sessions',
      count: sessionConsistencyViolations,
      tone: 'red',
    },
    {
      id: 'same-day',
      categoryId: 'date-gap',
      label: 'Same-Day Dept',
      count: sameDayViolations,
      tone: 'slate',
    },
    {
      id: 'min-gap',
      categoryId: 'date-gap',
      label: 'Min-Gap Violations',
      count: gapViolations,
      tone: 'indigo',
    },
    {
      id: 'sunday-holiday',
      categoryId: 'date-gap',
      label: 'Sunday Holiday Exams',
      count: sundayViolations,
      tone: 'red',
    },
  ].map((entry) => ({
    ...entry,
    sharePct: totalHardErrors > 0 ? Number(((entry.count / totalHardErrors) * 100).toFixed(1)) : 0,
  }));

  const categoryCounts = {
    all: affectedExams.length,
    overlapping: scopedSchedule.filter((i) => i.hasHallDoubleBooking || i.hasStudentClash).length,
    capacity: scopedSchedule.filter((i) => i.hasCapacityIssue).length,
    'batch-session': scopedSchedule.filter((i) => i.hasSessionConsistencyViolation).length,
    'date-gap': scopedSchedule.filter(
      (i) =>
        i.hasDepartmentDateViolation ||
        i.hasDepartmentGapViolation ||
        i.hasDepartmentIndependenceViolation ||
        i.hasSundayViolation
    ).length,
    faculty: scopedSchedule.filter((i) => i.hasInvigilatorConflict).length,
  };

  // Unique sorted dates for matrix axis grouping (include Sundays in range as HOLIDAY – SUNDAY)
  const uniqueDateSet = new Set(slotTimelines.map((s) => s.date));
  const calendarDates = enumerateDatesInRange(safeSchedule, { availableDates });
  for (const calDay of calendarDates) {
    if (calDay?.iso && (calDay.isSunday || uniqueDateSet.has(calDay.iso))) {
      uniqueDateSet.add(calDay.iso);
    }
  }
  const uniqueDates = Array.from(uniqueDateSet).sort();
  const dateMatrix = uniqueDates.map((isoDate) => {
    const fnSlot = slotTimelines.find((s) => s.date === isoDate && s.session === 'FN') || null;
    const anSlot = slotTimelines.find((s) => s.date === isoDate && s.session === 'AN') || null;
    const otherSlots = slotTimelines.filter(
      (s) => s.date === isoDate && s.session !== 'FN' && s.session !== 'AN'
    );
    const sameDayOverlapDepts = [];
    for (const [dKey, list] of fullDeptDateMap.entries()) {
      if (dKey.endsWith(`|${isoDate}`) && list.length > 1) {
        const deptName = list[0]?.department;
        if (deptName && !sameDayOverlapDepts.includes(deptName)) {
          sameDayOverlapDepts.push(deptName);
        }
      }
    }
    const parsed = parseExamDate(isoDate);
    const isSunday = isSundayDate(isoDate);
    return {
      date: isoDate,
      displayDate: parsed ? formatDisplayDate(isoDate) : isoDate,
      dayName: getWeekdayName(isoDate),
      isSunday,
      isHoliday: isSunday && !fnSlot && !anSlot && otherSlots.length === 0,
      holidayLabel: SUNDAY_HOLIDAY_LABEL,
      fnSlot,
      anSlot,
      otherSlots,
      sameDayOverlapDepts,
    };
  });

  // Enriched issues list for drill-down inspection
  const issues = affectedExams.map((item) => {
    const cohort = resolveCohortIdentity(item, departments);
    const hall = hallMap.get(item.hallId);
    const enrolled = Number(item.enrolledCount ?? 0);
    const capacity = Number(item.hallCapacity ?? hall?.capacity ?? 0);
    const overflowSeats = capacity > 0 ? Math.max(0, enrolled - capacity) : 0;
    const parsed = parseExamDate(item.date);
    const isoDate = parsed ? parsed.iso : String(item.date || '').trim();
    const sess = shortSession(item.session);
    const slotKey = `${isoDate}|${sess}`;
    const categories = getExamErrorCategories(item);

    const details = [];
    if (item.hasHallDoubleBooking) {
      const peers = (fullHallSlotMap.get(`${slotKey}|${item.hallId || item.hallNumber}`) || [])
        .filter((p) => p.examId !== item.examId)
        .map((p) => p.subjectCode || p.examId);
      details.push(
        peers.length > 0
          ? `Hall ${item.hallNumber} double-booked with ${peers.join(', ')}`
          : `Hall ${item.hallNumber} double-booked`
      );
    }
    if (item.hasStudentClash) {
      const peerCodes = Array.isArray(item.clashPeers)
        ? item.clashPeers.map((p) => p.subjectCode).filter(Boolean)
        : [];
      details.push(
        peerCodes.length > 0
          ? `Student clash with ${peerCodes.join(', ')}`
          : 'Overlapping student cohort in same slot'
      );
    }
    if (item.hasCapacityIssue) {
      if (hall && hall.available === false) {
        details.push(`Hall ${item.hallNumber} marked unavailable`);
      } else if (overflowSeats > 0) {
        details.push(`Exceeds ${item.hallNumber} capacity by ${overflowSeats} seat${overflowSeats === 1 ? '' : 's'} (${enrolled}/${capacity})`);
      } else {
        details.push(`Capacity violation in ${item.hallNumber} (${enrolled}/${capacity})`);
      }
    }
    if (item.hasInvigilatorConflict) {
      const invId = item.invigilatorId || item.facultyId;
      const fac = facMap.get(invId);
      if (fac && fac.available === false) {
        details.push(`Invigilator ${item.invigilatorName || fac.name} is unavailable`);
      } else {
        const peers = (fullInvSlotMap.get(`${slotKey}|${invId}`) || [])
          .filter((p) => p.examId !== item.examId)
          .map((p) => p.subjectCode || p.examId);
        details.push(
          peers.length > 0
            ? `Invigilator double-booked with ${peers.join(', ')}`
            : 'Invigilator double-booked in same slot'
        );
      }
    }
    if (item.hasSessionConsistencyViolation) {
      details.push(`Mixed FN/AN session in ${cohort.department}${cohort.rawBatch ? ` Batch ${cohort.rawBatch}` : ''}`);
    }
    if (item.hasDepartmentDateViolation) {
      details.push(`Multiple ${item.department} exams on ${parsed ? formatDisplayDate(isoDate) : isoDate}`);
    }
    if (item.hasDepartmentGapViolation) {
      details.push(`Minimum intervening gap day rule breached for ${item.department}`);
    }
    if (item.hasDepartmentIndependenceViolation) {
      details.push(`Multiple departments scheduled on ${parsed ? formatDisplayDate(isoDate) : isoDate}`);
    }
    if (item.hasSundayViolation || isSundayDate(isoDate)) {
      details.push(`Scheduled on Sunday (${parsed ? formatDisplayDate(isoDate) : isoDate}) — ${SUNDAY_HOLIDAY_LABEL}`);
    }

    return {
      examId: item.examId,
      subjectCode: item.subjectCode,
      subjectName: item.subjectName,
      department: item.department,
      batch: cohort.rawBatch || '',
      date: isoDate,
      displayDate: parsed ? formatDisplayDate(isoDate) : isoDate,
      session: sess,
      fullSession: item.session,
      slotKey,
      hallId: item.hallId,
      hallNumber: item.hallNumber,
      enrolled,
      capacity,
      overflowSeats,
      invigilatorId: item.invigilatorId,
      invigilatorName: item.invigilatorName,
      categories,
      details,
      raw: item,
    };
  });

  return {
    isScoped,
    totalExams: scopedSchedule.length,
    cleanExamCount,
    affectedExamCount: affectedExams.length,
    totalHardErrors,
    integrityPct,
    overallUtilizationPct,
    totalOverflowSeats,
    tightCapacityCount,
    overlappingSessionCount,
    overlappingSlotCount,
    capacityViolations,
    hallDoubleBookings,
    studentClashes,
    invigilatorConflicts,
    sessionConsistencyViolations,
    sundayViolations,
    dateGapCount,
    breakdown,
    categoryCounts,
    slotTimelines,
    dateMatrix,
    capacityBars,
    cohortSessionSummary,
    issues,
  };
}

/**
 * Filters enriched issue records by category, selected slotKey, and search query.
 */
export function filterDashboardIssues(
  issues = [],
  { category = 'all', slotKey = null, query = '' } = {}
) {
  const q = normalizeToken(query);
  return (Array.isArray(issues) ? issues : []).filter((issue) => {
    if (category && category !== 'all' && !issue.categories.includes(category)) {
      return false;
    }
    if (slotKey && issue.slotKey !== slotKey) {
      return false;
    }
    if (q) {
      const hay = [
        issue.subjectCode,
        issue.subjectName,
        issue.department,
        issue.hallNumber,
        issue.invigilatorName,
        issue.date,
        issue.displayDate,
        issue.session,
        ...(issue.details || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
