import {
  DEFAULT_SCHEDULING_POLICY,
  buildEnrollmentMap,
  compareExamStudentOverlap,
  getNextEligibleNonSundayDate,
  isSundayDate,
  normalizeSchedulingPolicy,
  parseExamDate,
  resolveCohortIdentity,
  resolveDepartmentIdentity,
  validateCompleteExamTimetable,
} from './conflictEvaluator.js';

const SESSIONS = ['FN (09:30 - 12:30)', 'AN (14:00 - 17:00)'];

export const DEFAULT_CONSTRAINT_CONFIG = {
  hardConstraintWeight: 1000,
  workloadBalanceWeight: 15,
  sameDayCohortPenalty: 25,
  hallUtilizationWeight: 0.5,
  enforceMaxDuties: true,
  preventSameCohortDoubleExamPerDay: true,
  ...DEFAULT_SCHEDULING_POLICY,
};

function clampFinite(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizeConstraintConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const policy = normalizeSchedulingPolicy(src);
  return {
    hardConstraintWeight: clampFinite(
      src.hardConstraintWeight,
      100,
      10000,
      DEFAULT_CONSTRAINT_CONFIG.hardConstraintWeight
    ),
    workloadBalanceWeight: clampFinite(
      src.workloadBalanceWeight,
      0,
      200,
      DEFAULT_CONSTRAINT_CONFIG.workloadBalanceWeight
    ),
    sameDayCohortPenalty: clampFinite(
      src.sameDayCohortPenalty,
      0,
      500,
      DEFAULT_CONSTRAINT_CONFIG.sameDayCohortPenalty
    ),
    hallUtilizationWeight: clampFinite(
      src.hallUtilizationWeight,
      0,
      25,
      DEFAULT_CONSTRAINT_CONFIG.hallUtilizationWeight
    ),
    enforceMaxDuties:
      src.enforceMaxDuties === undefined
        ? DEFAULT_CONSTRAINT_CONFIG.enforceMaxDuties
        : Boolean(src.enforceMaxDuties),
    preventSameCohortDoubleExamPerDay:
      src.preventSameCohortDoubleExamPerDay === undefined
        ? DEFAULT_CONSTRAINT_CONFIG.preventSameCohortDoubleExamPerDay
        : Boolean(src.preventSameCohortDoubleExamPerDay),
    ...policy,
  };
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shortSessionToken(session = '') {
  const s = String(session || '').trim().toUpperCase();
  if (s.startsWith('FN')) return 'FN';
  if (s.startsWith('AN')) return 'AN';
  return s.split(/\s+/)[0] || 'SLOT';
}

function subjectsShareStudents(subA, subB, enrollmentMap) {
  return compareExamStudentOverlap(subA, subB, { enrollmentMap }).isStudentClash;
}

function toDayNumber(dateStr, cache) {
  if (cache && cache.has(dateStr)) return cache.get(dateStr);
  const parsed = parseExamDate(dateStr);
  const val = parsed ? Math.round(parsed.ms / 86400000) : null;
  if (cache) cache.set(dateStr, val);
  return val;
}

function countMaxSpacedDates(sortedIsoDates, stepDays) {
  let count = 0;
  let lastDay = null;
  const safeStep = Math.max(1, Number(stepDays) || 1);
  for (const iso of sortedIsoDates || []) {
    const parsed = parseExamDate(iso);
    if (!parsed) continue;
    const dayNum = Math.round(parsed.ms / 86400000);
    if (lastDay === null || dayNum - lastDay >= safeStep) {
      count += 1;
      lastDay = dayNum;
    }
  }
  return count;
}

function extendDatesIfNeeded(baseDates, effectiveExams, subjectsMap, departments, minGapDays, isSingleDay) {
  const rawList = Array.from(new Set((baseDates || []).filter(Boolean))).sort();
  if (isSingleDay) {
    const seedDate = rawList[0] || '2026-11-16';
    return [getNextEligibleNonSundayDate(seedDate)];
  }

  const nonSundayIso = [];
  for (const d of rawList) {
    const parsed = parseExamDate(d);
    if (parsed && !isSundayDate(parsed.iso)) {
      nonSundayIso.push(parsed.iso);
    }
  }
  nonSundayIso.sort();

  if (nonSundayIso.length === 0) {
    const seed = rawList[0] ? getNextEligibleNonSundayDate(rawList[0]) : '2026-11-16';
    nonSundayIso.push(seed);
  }

  const deptExamCounts = new Map();
  for (const exam of effectiveExams) {
    const sub = subjectsMap.get(exam.subjectId);
    const deptKey = sub
      ? resolveDepartmentIdentity(sub, departments, subjectsMap).key
      : 'general';
    deptExamCounts.set(deptKey, (deptExamCounts.get(deptKey) || 0) + 1);
  }

  const maxDeptExams = Math.max(1, ...Array.from(deptExamCounts.values()));
  const stepDays = minGapDays > 0 ? minGapDays + 1 : 1;
  const minRequiredSpanDays =
    maxDeptExams <= 1 ? 1 : (maxDeptExams - 1) * stepDays + 1;

  const existingSet = new Set(nonSundayIso);
  const out = [...nonSundayIso];
  const firstMs = parseExamDate(nonSundayIso[0]).ms;
  let lastMs = parseExamDate(nonSundayIso[nonSundayIso.length - 1]).ms;

  let guard = 0;
  while (guard < 365) {
    guard += 1;
    const spanDays = Math.round((lastMs - firstMs) / 86400000) + 1;
    if (
      spanDays >= minRequiredSpanDays &&
      out.length >= maxDeptExams &&
      countMaxSpacedDates(out, stepDays) >= maxDeptExams
    ) {
      break;
    }
    lastMs += 86400000;
    if (new Date(lastMs).getUTCDay() === 0) {
      // Skip Sunday when extending candidate exam dates
      continue;
    }
    const nextIso = new Date(lastMs).toISOString().slice(0, 10);
    if (!existingSet.has(nextIso)) {
      existingSet.add(nextIso);
      out.push(nextIso);
    }
  }

  return out;
}

function pickSpacedDatesForDept(count, effectiveDates, minGapDays, onePerDay, allowSameDay) {
  if (count <= 0) return [];
  const sortedDates = [...effectiveDates].sort();
  if (!onePerDay || allowSameDay) {
    if (minGapDays <= 0) {
      return Array.from({ length: count }, () => randomChoice(sortedDates));
    }
  }

  const stepDays = minGapDays > 0 ? minGapDays + 1 : 1;
  const parsedDates = sortedDates.map((d) => ({ iso: d, parsed: parseExamDate(d) }));
  const collectGreedyFrom = (startIndex) => {
    const out = [];
    let lastDay = null;
    for (let idx = startIndex; idx < parsedDates.length && out.length < count; idx++) {
      const { iso, parsed } = parsedDates[idx];
      if (lastDay === null || !parsed) {
        out.push(iso);
        lastDay = parsed ? Math.round(parsed.ms / 86400000) : null;
      } else {
        const dayNum = Math.round(parsed.ms / 86400000);
        if (dayNum - lastDay >= stepDays) {
          out.push(iso);
          lastDay = dayNum;
        }
      }
    }
    return out;
  };

  const startMax = Math.max(0, Math.min(2, parsedDates.length - 1));
  const startIdx = Math.floor(Math.random() * (startMax + 1));
  let picked = collectGreedyFrom(startIdx);

  // If random start offset missed feasible spacing, restart deterministically from index 0
  if (picked.length < count && startIdx > 0) {
    const fullGreedy = collectGreedyFrom(0);
    if (fullGreedy.length > picked.length) {
      picked = fullGreedy;
    }
  }

  if (picked.length < count) {
    const used = new Set(picked);
    for (const { iso, parsed } of parsedDates) {
      if (picked.length >= count) break;
      if (used.has(iso)) continue;
      if (
        !parsed ||
        picked.every((p) => {
          const pp = parseExamDate(p);
          return !pp || Math.abs(Math.round(parsed.ms / 86400000) - Math.round(pp.ms / 86400000)) >= stepDays;
        })
      ) {
        picked.push(iso);
        used.add(iso);
      }
    }
  }

  while (picked.length < count) {
    picked.push(randomChoice(sortedDates));
  }
  return picked;
}

export function evaluateChromosome(
  chromosome,
  examsMap,
  subjectsMap,
  hallsMap,
  facultyMap,
  enrollmentMap,
  rawConstraintConfig = DEFAULT_CONSTRAINT_CONFIG,
  options = {}
) {
  const constraintConfig = normalizeConstraintConfig(rawConstraintConfig);
  const isSingleDay = Boolean(options?.isSingleDay);
  const departments = Array.isArray(options?.departments) ? options.departments : [];
  const dayCache = options?.dayCache instanceof Map ? options.dayCache : new Map();

  let studentClashes = 0;
  let invigilatorConflicts = 0;
  let capacityViolations = 0;
  let hallDoubleBookings = 0;
  let sameDayCohortOverlaps = 0;
  let sundayViolations = 0;
  let departmentSameDayViolations = 0;
  let departmentGapViolations = 0;
  let departmentIndependenceViolations = 0;
  let sessionConsistencyViolations = 0;

  const geneFlags = chromosome.map(() => ({
    hasStudentClash: false,
    hasInvigilatorConflict: false,
    hasCapacityIssue: false,
    hasHallDoubleBooking: false,
    hasSundayViolation: false,
    hasDepartmentDateViolation: false,
    hasDepartmentGapViolation: false,
    hasDepartmentIndependenceViolation: false,
    hasSessionConsistencyViolation: false,
  }));

  const facultyDutyCount = new Map();
  let totalEnrolled = 0;
  let totalCapacity = 0;

  const byDeptDate = new Map();
  const byDept = new Map();
  const byCohort = new Map();
  const deptsByDate = new Map();
  const indicesByDate = new Map();

  for (let i = 0; i < chromosome.length; i++) {
    const gene = chromosome[i];
    const exam = examsMap.get(gene.examId);
    const subject = exam ? subjectsMap.get(exam.subjectId) : undefined;
    const hall = hallsMap.get(gene.hallId);
    const fac = facultyMap.get(gene.invigilatorId);

    if (isSundayDate(gene.date)) {
      sundayViolations++;
      geneFlags[i].hasSundayViolation = true;
    }

    if (subject && hall) {
      totalEnrolled += subject.enrolledCount;
      totalCapacity += hall.capacity;
      if (!hall.available || hall.capacity < subject.enrolledCount) {
        capacityViolations++;
        geneFlags[i].hasCapacityIssue = true;
      }
    }

    if (fac) {
      facultyDutyCount.set(fac.id, (facultyDutyCount.get(fac.id) || 0) + 1);
      if (!fac.available) {
        invigilatorConflicts++;
        geneFlags[i].hasInvigilatorConflict = true;
      }
    }

    const cohort = resolveCohortIdentity(subject || exam || {}, departments, subjectsMap);
    const shortSess = shortSessionToken(gene.session);
    if (!byCohort.has(cohort.cohortKey)) {
      byCohort.set(cohort.cohortKey, { indices: [], sessionCounts: new Map() });
    }
    const cohortBucket = byCohort.get(cohort.cohortKey);
    cohortBucket.indices.push(i);
    if (shortSess && shortSess !== 'SLOT') {
      cohortBucket.sessionCounts.set(shortSess, (cohortBucket.sessionCounts.get(shortSess) || 0) + 1);
    }

    const dayNum = toDayNumber(gene.date, dayCache);
    if (dayNum !== null) {
      const deptKey = cohort.departmentKey;
      const dateIso = gene.date;
      const ddKey = `${deptKey}::${dateIso}`;
      if (!byDeptDate.has(ddKey)) byDeptDate.set(ddKey, []);
      byDeptDate.get(ddKey).push(i);

      if (!byDept.has(deptKey)) byDept.set(deptKey, []);
      byDept.get(deptKey).push({ idx: i, dayNum, session: gene.session });

      if (!deptsByDate.has(dateIso)) deptsByDate.set(dateIso, new Set());
      deptsByDate.get(dateIso).add(deptKey);

      if (!indicesByDate.has(dateIso)) indicesByDate.set(dateIso, []);
      indicesByDate.get(dateIso).push(i);
    }
  }

  for (let i = 0; i < chromosome.length; i++) {
    for (let j = i + 1; j < chromosome.length; j++) {
      const g1 = chromosome[i];
      const g2 = chromosome[j];
      if (g1.date !== g2.date) continue;

      const ex1 = examsMap.get(g1.examId);
      const ex2 = examsMap.get(g2.examId);
      const sub1 = ex1 ? subjectsMap.get(ex1.subjectId) : undefined;
      const sub2 = ex2 ? subjectsMap.get(ex2.subjectId) : undefined;
      const hasStudentOverlap = Boolean(
        sub1 && sub2 && subjectsShareStudents(sub1, sub2, enrollmentMap)
      );

      if (g1.session === g2.session) {
        if (g1.hallId === g2.hallId) {
          hallDoubleBookings++;
          geneFlags[i].hasHallDoubleBooking = true;
          geneFlags[j].hasHallDoubleBooking = true;
        }

        if (g1.invigilatorId === g2.invigilatorId) {
          invigilatorConflicts++;
          geneFlags[i].hasInvigilatorConflict = true;
          geneFlags[j].hasInvigilatorConflict = true;
        }

        if (hasStudentOverlap) {
          studentClashes++;
          geneFlags[i].hasStudentClash = true;
          geneFlags[j].hasStudentClash = true;
        }
      } else if (hasStudentOverlap) {
        // Same date, different session (FN & AN) for the same student cohort
        sameDayCohortOverlaps++;
      }
    }
  }

  // Hard Constraint 1: One examination per department per calendar date (unless overridden)
  const enforceOnePerDay =
    Boolean(constraintConfig.oneExamPerDeptPerDay) && !Boolean(constraintConfig.allowSameDayFnAnPerDept);
  if (enforceOnePerDay) {
    for (const idxs of byDeptDate.values()) {
      if (idxs.length > 1) {
        departmentSameDayViolations += idxs.length - 1;
        for (const idx of idxs) {
          geneFlags[idx].hasDepartmentDateViolation = true;
        }
      }
    }
  }

  // Hard Constraint 2: Minimum N complete days gap between consecutive exams of same department
  const effectiveMinGap = isSingleDay ? 0 : constraintConfig.minGapDaysBetweenExams;
  if (effectiveMinGap > 0) {
    const minDayDiff = effectiveMinGap + 1;
    for (const items of byDept.values()) {
      if (items.length <= 1) continue;
      items.sort((a, b) => a.dayNum - b.dayNum);
      for (let k = 1; k < items.length; k++) {
        const diff = items[k].dayNum - items[k - 1].dayNum;
        if (diff > 0 && diff < minDayDiff) {
          departmentGapViolations += 1;
          geneFlags[items[k - 1].idx].hasDepartmentGapViolation = true;
          geneFlags[items[k].idx].hasDepartmentGapViolation = true;
        }
      }
    }
  }

  // Hard Constraint 3: Optional strict prohibition on different departments sharing dates
  if (!constraintConfig.allowMultipleDeptsSameDate) {
    for (const [dateIso, deptSet] of deptsByDate.entries()) {
      if (deptSet.size > 1) {
        departmentIndependenceViolations += 1;
        for (const idx of indicesByDate.get(dateIso) || []) {
          geneFlags[idx].hasDepartmentIndependenceViolation = true;
        }
      }
    }
  }

  // Hard Constraint 4 (Mandatory): Batch-wise session consistency (each department + batch uses exclusively FN or AN)
  for (const { indices, sessionCounts } of byCohort.values()) {
    if (sessionCounts.size > 1) {
      sessionConsistencyViolations += 1;
      for (const idx of indices) {
        geneFlags[idx].hasSessionConsistencyViolation = true;
      }
    }
  }

  if (constraintConfig.enforceMaxDuties) {
    for (const [facId, count] of facultyDutyCount.entries()) {
      const fac = facultyMap.get(facId);
      if (fac && count > fac.maxDuties) {
        invigilatorConflicts += count - fac.maxDuties;
      }
    }
  }

  const availableFaculty = Array.from(facultyMap.values()).filter((f) => f.available);
  const counts = availableFaculty.map((f) => facultyDutyCount.get(f.id) || 0);
  const mean = counts.length > 0 ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  const variance =
    counts.length > 0
      ? counts.reduce((acc, c) => acc + Math.pow(c - mean, 2), 0) / counts.length
      : 0;
  const workloadStdDev = Math.sqrt(variance);

  const utilizationRate = totalCapacity > 0 ? Math.min(100, (totalEnrolled / totalCapacity) * 100) : 0;

  const totalHardViolations =
    studentClashes +
    invigilatorConflicts +
    capacityViolations +
    hallDoubleBookings +
    sundayViolations +
    departmentSameDayViolations +
    departmentGapViolations +
    departmentIndependenceViolations +
    sessionConsistencyViolations;

  const effectiveSameDayPenalty =
    !isSingleDay && constraintConfig.preventSameCohortDoubleExamPerDay
      ? constraintConfig.sameDayCohortPenalty
      : 0;

  const hardPenalty = totalHardViolations * constraintConfig.hardConstraintWeight;
  const softPenalty =
    workloadStdDev * constraintConfig.workloadBalanceWeight +
    sameDayCohortOverlaps * effectiveSameDayPenalty +
    (100 - utilizationRate) * constraintConfig.hallUtilizationWeight;

  const fitness =
    totalHardViolations === 0
      ? Math.max(500, 1000 - softPenalty)
      : Math.max(0.1, Number((500 / (1 + hardPenalty / 250 + softPenalty / 1000)).toFixed(4)));

  return {
    fitness,
    studentClashes,
    invigilatorConflicts,
    capacityViolations,
    hallDoubleBookings,
    sameDayCohortOverlaps,
    sundayViolations,
    departmentSameDayViolations,
    departmentGapViolations,
    departmentIndependenceViolations,
    sessionConsistencyViolations,
    totalHardViolations,
    workloadStdDev,
    utilizationRate,
    hardPenalty,
    softPenalty,
    geneFlags,
  };
}

export function enforceCohortSessionConsistency(
  chromosome,
  cohortIndexGroups,
  effectiveSessions = SESSIONS
) {
  if (!Array.isArray(chromosome) || chromosome.length === 0) return chromosome;
  const allowedTokens = new Set(effectiveSessions.map((s) => shortSessionToken(s)));

  // Precompute slot occupancy outside each cohort so we choose lowest-conflict session
  for (const [, indices] of cohortIndexGroups.entries()) {
    if (indices.length === 0) continue;
    const sessionCounts = new Map();
    const indexSet = new Set(indices);

    let needsRepair = false;
    for (const idx of indices) {
      const tok = shortSessionToken(chromosome[idx]?.session);
      if (!tok || tok === 'SLOT' || !allowedTokens.has(tok)) needsRepair = true;
      sessionCounts.set(tok, (sessionCounts.get(tok) || 0) + 1);
    }
    if (sessionCounts.size <= 1 && !needsRepair) continue;

    // Evaluate each session option in effectiveSessions by counting slot collisions with other cohorts
    let bestSessions = [effectiveSessions[0]];
    let bestCollisionScore = Infinity;
    let bestCount = -1;

    for (const candSess of effectiveSessions) {
      const candTok = shortSessionToken(candSess);
      let collisions = 0;

      for (const idx of indices) {
        const g = chromosome[idx];
        for (let otherIdx = 0; otherIdx < chromosome.length; otherIdx++) {
          if (otherIdx === idx || indexSet.has(otherIdx)) continue;
          const og = chromosome[otherIdx];
          if (og.date !== g.date || shortSessionToken(og.session) !== candTok) continue;
          if (og.hallId === g.hallId) collisions += 1;
          if (og.invigilatorId === g.invigilatorId) collisions += 1;
        }
      }

      const existingCount = sessionCounts.get(candTok) || 0;
      if (
        collisions < bestCollisionScore ||
        (collisions === bestCollisionScore && existingCount > bestCount)
      ) {
        bestCollisionScore = collisions;
        bestCount = existingCount;
        bestSessions = [candSess];
      } else if (collisions === bestCollisionScore && existingCount === bestCount) {
        bestSessions.push(candSess);
      }
    }

    const chosenSession = randomChoice(bestSessions);
    for (const idx of indices) {
      chromosome[idx].session = chosenSession;
    }
  }

  return chromosome;
}

export function repairScheduleSessionConsistency(
  schedule = [],
  { departments = [], subjects = [], halls = [], faculty = [], effectiveSessions = SESSIONS } = {}
) {
  if (!Array.isArray(schedule) || schedule.length === 0) return [];
  const subjectMap = new Map((subjects || []).filter((s) => s?.id).map((s) => [s.id, s]));
  const cohortIndexGroups = new Map();
  const working = schedule.map((item) => ({ ...item }));

  working.forEach((item, idx) => {
    const cohort = resolveCohortIdentity(item, departments, subjectMap);
    if (!cohortIndexGroups.has(cohort.cohortKey)) {
      cohortIndexGroups.set(cohort.cohortKey, []);
    }
    cohortIndexGroups.get(cohort.cohortKey).push(idx);
  });

  enforceCohortSessionConsistency(working, cohortIndexGroups, effectiveSessions);

  const hallPool = (halls || []).filter((h) => h.available !== false);
  const facultyPool = (faculty || []).filter((f) => f.available !== false);
  const hallLookup = hallPool.length > 0 ? hallPool : halls || [];
  const facLookup = facultyPool.length > 0 ? facultyPool : faculty || [];

  for (let idx = 0; idx < working.length; idx++) {
    const g = working[idx];
    const gTok = shortSessionToken(g.session);
    const usedHalls = new Set();
    const usedFac = new Set();
    let hallBusy = false;
    let facBusy = false;
    for (let o = 0; o < working.length; o++) {
      if (o === idx) continue;
      const og = working[o];
      if (og.date === g.date && shortSessionToken(og.session) === gTok) {
        if (og.hallId) usedHalls.add(og.hallId);
        const ogFac = og.invigilatorId || og.facultyId;
        if (ogFac) usedFac.add(ogFac);
        if (g.hallId && og.hallId === g.hallId) hallBusy = true;
        const gFac = g.invigilatorId || g.facultyId;
        if (gFac && ogFac === gFac) facBusy = true;
      }
    }
    if (hallBusy && hallLookup.length > 0) {
      const needed = Number(g.enrolledCount || subjectMap.get(g.subjectId)?.enrolledCount || 0);
      const freeHall =
        hallLookup.find((h) => !usedHalls.has(h.id) && Number(h.capacity || 0) >= needed) ||
        hallLookup.find((h) => !usedHalls.has(h.id));
      if (freeHall) {
        g.hallId = freeHall.id;
        g.hallNumber = freeHall.hallNumber;
        g.hallCapacity = freeHall.capacity;
      }
    }
    if (facBusy && facLookup.length > 0) {
      const freeFac = facLookup.find((f) => !usedFac.has(f.id));
      if (freeFac) {
        g.invigilatorId = freeFac.id;
        g.facultyId = freeFac.id;
        g.invigilatorName = freeFac.name;
        g.invigilatorDept = freeFac.department;
      }
    }
  }

  return working;
}

export function runGeneticAlgorithm(exams, subjects, halls, faculty, students, config = {}, options = {}) {
  const startTime = performance.now();
  const onProgress = typeof options?.onProgress === 'function' ? options.onProgress : null;
  const shouldCancel = typeof options?.shouldCancel === 'function' ? options.shouldCancel : null;
  const departments = Array.isArray(options?.departments)
    ? options.departments
    : Array.isArray(config?.departments)
    ? config.departments
    : [];

  const populationSize = Math.max(4, Math.min(500, Math.floor(Number(config?.populationSize) || 40)));
  const generations = Math.max(
    1,
    Math.min(1000, Math.floor(Number(config?.generations ?? config?.maxGenerations) || 50))
  );
  const mutationRate = clampFinite(config?.mutationRate, 0, 1, 0.12);
  const crossoverRate = clampFinite(config?.crossoverRate, 0, 1, 0.8);
  const maxElitism = Math.min(10, Math.max(1, Math.floor(populationSize / 2)));
  const elitismCount = Math.max(
    1,
    Math.min(maxElitism, Math.floor(Number(config?.elitismCount) || 2))
  );
  const tournamentSize = Math.max(
    2,
    Math.min(10, populationSize, Math.floor(Number(config?.tournamentSize) || 3))
  );
  const earlyStopGenerations = Math.max(
    0,
    Math.min(500, Math.floor(Number(config?.earlyStopGenerations) || 0))
  );
  const constraintConfig = normalizeConstraintConfig(config?.constraintConfig);

  const availableHalls = halls.filter((h) => h.available !== false);
  const availableFaculty = faculty.filter((f) => f.available !== false);
  const configDates = Array.isArray(config?.availableDates) ? config.availableDates : [];
  const dates = configDates.length > 0 ? configDates : ['2026-11-16'];

  let targetSubjects = subjects;
  let targetStudents = students;
  let effectiveDates = dates;
  let effectiveSessions = SESSIONS;

  if (config.scope === 'SINGLE_DAY' && Array.isArray(config.selectedSubjectIds) && config.selectedSubjectIds.length > 0) {
    const selectedIdSet = new Set(config.selectedSubjectIds);
    targetSubjects = subjects.filter((s) => selectedIdSet.has(s.id));
    const singleDate = getNextEligibleNonSundayDate(config.singleDayDate || dates[0]);
    effectiveDates = [singleDate];
    if (config.singleDaySession && config.singleDaySession !== 'BOTH') {
      effectiveSessions = [config.singleDaySession];
    }
    targetStudents = students.filter((st) =>
      (st.enrolledSubjectIds || []).some((sid) => selectedIdSet.has(sid))
    );
  } else if (config.scope === 'SELECTED') {
    const hasDeptFilter = Array.isArray(config.selectedDepartments) && config.selectedDepartments.length > 0;
    const hasBatchFilter = Array.isArray(config.selectedBatches) && config.selectedBatches.length > 0;
    const hasCourseFilter = Array.isArray(config.selectedCourses) && config.selectedCourses.length > 0;
    const hasSectionFilter = Array.isArray(config.selectedSections) && config.selectedSections.length > 0;

    const deptSet = hasDeptFilter ? new Set(config.selectedDepartments) : null;
    const batchSet = hasBatchFilter ? new Set(config.selectedBatches) : null;
    const courseSet = hasCourseFilter ? new Set(config.selectedCourses) : null;
    const secSet = hasSectionFilter ? new Set(config.selectedSections) : null;

    targetSubjects = subjects.filter((s) => {
      if (deptSet && !deptSet.has(s.department)) return false;
      if (batchSet && !batchSet.has(s.batch)) return false;
      if (courseSet && !courseSet.has(s.code) && !courseSet.has(s.name) && !courseSet.has(s.id)) return false;
      if (secSet && !secSet.has(s.section)) return false;
      return true;
    });

    targetStudents = students.filter((st) => {
      if (deptSet && !deptSet.has(st.department)) return false;
      if (batchSet && !batchSet.has(st.batch)) return false;
      if (secSet && !secSet.has(st.section)) return false;
      return true;
    });
  }

  const targetSubjectIds = new Set(targetSubjects.map((s) => s.id));
  const examBySubjectId = new Map(exams.map((e) => [e.subjectId, e]));
  const isScopedRun = config.scope === 'SELECTED' || config.scope === 'SINGLE_DAY';
  let effectiveExams;
  if (isScopedRun) {
    if (targetSubjects.length === 0) {
      throw new Error('No subjects match the selected department and academic batch scope.');
    }
    effectiveExams = targetSubjects.map(
      (sub) =>
        examBySubjectId.get(sub.id) || {
          id: `exam-${sub.id}`,
          subjectId: sub.id,
          durationMinutes: 180,
        }
    );
  } else {
    const activeExams = exams.filter((e) => targetSubjectIds.has(e.subjectId));
    effectiveExams = activeExams.length > 0 ? activeExams : exams;
  }

  const examsMap = new Map(effectiveExams.map((e) => [e.id, e]));
  const subjectsMap = new Map(subjects.map((s) => [s.id, s]));
  const hallsMap = new Map(halls.map((h) => [h.id, h]));
  const facultyMap = new Map(faculty.map((f) => [f.id, f]));
  const enrollmentMap = buildEnrollmentMap(targetStudents);

  const hallPool = availableHalls.length > 0 ? availableHalls : halls;
  const facultyPool = availableFaculty.length > 0 ? availableFaculty : faculty;
  const isSingleDay = config.scope === 'SINGLE_DAY';
  const dayCache = new Map();

  effectiveDates = extendDatesIfNeeded(
    effectiveDates,
    effectiveExams,
    subjectsMap,
    departments,
    constraintConfig.minGapDaysBetweenExams,
    isSingleDay
  );

  // Pre-group exams by department (spacing/gaps) and by (department, batch) cohort (session consistency)
  const examsByDept = new Map();
  const cohortIndexGroups = new Map();
  const cohortKeyByIndex = new Array(effectiveExams.length);

  effectiveExams.forEach((exam, idx) => {
    const sub = subjectsMap.get(exam.subjectId);
    const cohort = resolveCohortIdentity(sub || exam, departments, subjectsMap);
    const deptKey = cohort.departmentKey;
    if (!examsByDept.has(deptKey)) examsByDept.set(deptKey, []);
    examsByDept.get(deptKey).push({ idx, exam });

    if (!cohortIndexGroups.has(cohort.cohortKey)) cohortIndexGroups.set(cohort.cohortKey, []);
    cohortIndexGroups.get(cohort.cohortKey).push(idx);
    cohortKeyByIndex[idx] = cohort.cohortKey;
  });

  const createRandomChromosome = () => {
    const genes = new Array(effectiveExams.length);
    const cohortSessionMap = new Map();
    for (const cKey of cohortIndexGroups.keys()) {
      cohortSessionMap.set(cKey, randomChoice(effectiveSessions));
    }

    if (isSingleDay) {
      effectiveExams.forEach((exam, idx) => {
        const subject = subjectsMap.get(exam.subjectId);
        const fittingHalls = subject
          ? hallPool.filter((h) => h.capacity >= subject.enrolledCount)
          : hallPool;
        const chosenHall =
          fittingHalls.length > 0 ? randomChoice(fittingHalls) : randomChoice(hallPool);
        genes[idx] = {
          examId: exam.id,
          date: effectiveDates[0],
          session: cohortSessionMap.get(cohortKeyByIndex[idx]) || randomChoice(effectiveSessions),
          hallId: chosenHall.id,
          invigilatorId: randomChoice(facultyPool).id,
        };
      });
      return genes;
    }

    for (const deptEntries of examsByDept.values()) {
      const pickedDates = pickSpacedDatesForDept(
        deptEntries.length,
        effectiveDates,
        constraintConfig.minGapDaysBetweenExams,
        constraintConfig.oneExamPerDeptPerDay,
        constraintConfig.allowSameDayFnAnPerDept
      );
      deptEntries.forEach(({ idx, exam }, pos) => {
        const subject = subjectsMap.get(exam.subjectId);
        const fittingHalls = subject
          ? hallPool.filter((h) => h.capacity >= subject.enrolledCount)
          : hallPool;
        const chosenHall =
          fittingHalls.length > 0 ? randomChoice(fittingHalls) : randomChoice(hallPool);
        const preferred =
          exam.preferredDate && !isSundayDate(exam.preferredDate) ? exam.preferredDate : null;
        genes[idx] = {
          examId: exam.id,
          date: preferred || pickedDates[pos],
          session: cohortSessionMap.get(cohortKeyByIndex[idx]) || randomChoice(effectiveSessions),
          hallId: chosenHall.id,
          invigilatorId: randomChoice(facultyPool).id,
        };
      });
    }

    return genes;
  };

  let population = Array.from({ length: populationSize }, () =>
    createRandomChromosome()
  );

  const history = [];
  let globalBestChromosome = population[0];
  let globalBestEval = evaluateChromosome(
    globalBestChromosome,
    examsMap,
    subjectsMap,
    hallsMap,
    facultyMap,
    enrollmentMap,
    constraintConfig,
    { isSingleDay, departments, dayCache }
  );
  let convergedAtGeneration = 1;

  for (let gen = 1; gen <= generations; gen++) {
    if (shouldCancel && shouldCancel()) {
      const cancelErr = new Error('Genetic Algorithm optimization was cancelled.');
      cancelErr.cancelled = true;
      throw cancelErr;
    }

    const evaluated = population.map((chrom) => ({
      chrom,
      eval: evaluateChromosome(
        chrom,
        examsMap,
        subjectsMap,
        hallsMap,
        facultyMap,
        enrollmentMap,
        constraintConfig,
        { isSingleDay, departments, dayCache }
      ),
    }));

    evaluated.sort((a, b) => {
      const aSessOk = a.eval.sessionConsistencyViolations === 0 ? 1 : 0;
      const bSessOk = b.eval.sessionConsistencyViolations === 0 ? 1 : 0;
      if (aSessOk !== bSessOk) return bSessOk - aSessOk;
      return b.eval.fitness - a.eval.fitness;
    });

    const bestInGen = evaluated[0];
    const bestConsistentOk =
      bestInGen.eval.sessionConsistencyViolations <= globalBestEval.sessionConsistencyViolations;
    if (
      bestConsistentOk &&
      (bestInGen.eval.sessionConsistencyViolations < globalBestEval.sessionConsistencyViolations ||
        bestInGen.eval.fitness > globalBestEval.fitness)
    ) {
      globalBestChromosome = bestInGen.chrom;
      globalBestEval = bestInGen.eval;
      convergedAtGeneration = gen;
    }

    const avgFitness =
      evaluated.reduce((sum, item) => sum + item.eval.fitness, 0) / evaluated.length;

    history.push({
      generation: gen,
      bestFitness: Number(bestInGen.eval.fitness.toFixed(1)),
      avgFitness: Number(avgFitness.toFixed(1)),
      studentClashes: bestInGen.eval.studentClashes,
      invigilatorConflicts: bestInGen.eval.invigilatorConflicts,
      capacityViolations: bestInGen.eval.capacityViolations,
      sundayViolations: bestInGen.eval.sundayViolations,
      departmentSameDayViolations: bestInGen.eval.departmentSameDayViolations,
      departmentGapViolations: bestInGen.eval.departmentGapViolations,
      sessionConsistencyViolations: bestInGen.eval.sessionConsistencyViolations,
    });

    if (onProgress) {
      onProgress({
        generation: gen,
        totalGenerations: generations,
        percent: Math.round((gen / Math.max(1, generations)) * 100),
        bestFitness: Number(globalBestEval.fitness.toFixed(1)),
        avgFitness: Number(avgFitness.toFixed(1)),
        conflictCount: bestInGen.eval.totalHardViolations,
        studentClashes: bestInGen.eval.studentClashes,
        invigilatorConflicts: bestInGen.eval.invigilatorConflicts,
        capacityViolations: bestInGen.eval.capacityViolations,
        hallDoubleBookings: bestInGen.eval.hallDoubleBookings,
        sundayViolations: bestInGen.eval.sundayViolations,
        departmentSameDayViolations: bestInGen.eval.departmentSameDayViolations,
        departmentGapViolations: bestInGen.eval.departmentGapViolations,
        sessionConsistencyViolations: bestInGen.eval.sessionConsistencyViolations,
        sameDayCohortOverlaps: bestInGen.eval.sameDayCohortOverlaps,
      });
    }

    if (
      earlyStopGenerations > 0 &&
      globalBestEval.totalHardViolations === 0 &&
      gen - convergedAtGeneration >= earlyStopGenerations
    ) {
      break;
    }

    const nextPop = [];
    for (let e = 0; e < elitismCount; e++) {
      const eliteChrom = evaluated[e]?.chrom || evaluated[0].chrom;
      nextPop.push(eliteChrom.map((g) => ({ ...g })));
    }

    while (nextPop.length < populationSize) {
      const isBetterCandidate = (contender, currentBest) => {
        if (contender.eval.sessionConsistencyViolations !== currentBest.eval.sessionConsistencyViolations) {
          return contender.eval.sessionConsistencyViolations < currentBest.eval.sessionConsistencyViolations;
        }
        return contender.eval.fitness > currentBest.eval.fitness;
      };

      const tournamentSelect = () => {
        let best = randomChoice(evaluated);
        for (let t = 1; t < tournamentSize; t++) {
          const contender = randomChoice(evaluated);
          if (isBetterCandidate(contender, best)) best = contender;
        }
        return best.chrom;
      };

      const parentA = tournamentSelect();
      const parentB = tournamentSelect();

      let child;
      if (Math.random() < crossoverRate && parentA.length > 1) {
        const split = Math.floor(Math.random() * parentA.length);
        child = [...parentA.slice(0, split), ...parentB.slice(split)].map((g) => ({ ...g }));

        // Cohort-level session inheritance during crossover: preserve whole-cohort session from parentA or parentB
        for (const indices of cohortIndexGroups.values()) {
          if (indices.length === 0) continue;
          const donor = Math.random() < 0.5 ? parentA : parentB;
          const donorSession = donor[indices[0]]?.session;
          if (donorSession) {
            for (const idx of indices) {
              child[idx].session = donorSession;
            }
          }
        }
      } else {
        child = parentA.map((g) => ({ ...g }));
      }

      // Preserve cohort session consistency after crossover
      enforceCohortSessionConsistency(child, cohortIndexGroups, effectiveSessions);

      // Gene-level mutation on date, hall, and invigilator (session remains cohort-locked)
      for (let i = 0; i < child.length; i++) {
        if (Math.random() < mutationRate) {
          const mutationType = Math.floor(Math.random() * 3);
          if (mutationType === 0 && !isSingleDay) {
            child[i].date = randomChoice(effectiveDates);
          } else if (mutationType === 1) {
            const ex = examsMap.get(child[i].examId);
            const sub = ex ? subjectsMap.get(ex.subjectId) : undefined;
            const fitting = sub ? hallPool.filter((h) => h.capacity >= sub.enrolledCount) : hallPool;
            child[i].hallId = (fitting.length > 0 ? randomChoice(fitting) : randomChoice(hallPool)).id;
          } else {
            child[i].invigilatorId = randomChoice(facultyPool).id;
          }
        }
      }

      // Cohort-level session mutation (evolves whole department+batch session cleanly without mixing)
      if (effectiveSessions.length > 1) {
        for (const indices of cohortIndexGroups.values()) {
          if (indices.length > 0 && Math.random() < mutationRate * 0.5) {
            const nextSession = randomChoice(effectiveSessions);
            for (const idx of indices) {
              child[idx].session = nextSession;
            }
          }
        }
      }

      // Final repair invariant guard on child
      enforceCohortSessionConsistency(child, cohortIndexGroups, effectiveSessions);

      nextPop.push(child);
    }

    population = nextPop;
  }

  // Final post-GA validation & lowest-conflict repair for Sunday exclusion and batch session consistency
  globalBestChromosome = globalBestChromosome.map((g) => ({ ...g }));

  let postRepairNeeded = false;
  for (let idx = 0; idx < globalBestChromosome.length; idx++) {
    const g = globalBestChromosome[idx];
    if (isSundayDate(g.date)) {
      postRepairNeeded = true;
      const ex = examsMap.get(g.examId);
      const sub = ex ? subjectsMap.get(ex.subjectId) : undefined;
      const deptKey = resolveCohortIdentity(sub || ex || {}, departments, subjectsMap).departmentKey;
      const gTok = shortSessionToken(g.session);
      const minStep = constraintConfig.minGapDaysBetweenExams > 0 ? constraintConfig.minGapDaysBetweenExams + 1 : 1;

      const peerDeptDays = globalBestChromosome
        .filter((og, oIdx) => {
          if (oIdx === idx || isSundayDate(og.date)) return false;
          const oEx = examsMap.get(og.examId);
          const oSub = oEx ? subjectsMap.get(oEx.subjectId) : undefined;
          return resolveCohortIdentity(oSub || oEx || {}, departments, subjectsMap).departmentKey === deptKey;
        })
        .map((og) => toDayNumber(og.date, dayCache))
        .filter((n) => n !== null);

      let chosenDate = effectiveDates.find((cand) => {
        if (isSundayDate(cand)) return false;
        const candDay = toDayNumber(cand, dayCache);
        if (candDay === null) return false;
        const gapOk = peerDeptDays.every((pd) => Math.abs(candDay - pd) >= minStep);
        const slotFree = !globalBestChromosome.some(
          (og, oIdx) =>
            oIdx !== idx &&
            og.date === cand &&
            shortSessionToken(og.session) === gTok &&
            (og.hallId === g.hallId || og.invigilatorId === g.invigilatorId)
        );
        return gapOk && slotFree;
      });
      if (!chosenDate) {
        chosenDate =
          effectiveDates.find((cand) => {
            if (isSundayDate(cand)) return false;
            const candDay = toDayNumber(cand, dayCache);
            return candDay !== null && peerDeptDays.every((pd) => Math.abs(candDay - pd) >= minStep);
          }) ||
          effectiveDates.find((cand) => !isSundayDate(cand)) ||
          getNextEligibleNonSundayDate(g.date);
      }
      g.date = chosenDate;
    }
  }

  enforceCohortSessionConsistency(globalBestChromosome, cohortIndexGroups, effectiveSessions);

  const preFinalCheck = evaluateChromosome(
    globalBestChromosome,
    examsMap,
    subjectsMap,
    hallsMap,
    facultyMap,
    enrollmentMap,
    constraintConfig,
    { isSingleDay, departments, dayCache }
  );
  if (postRepairNeeded || preFinalCheck.sessionConsistencyViolations > 0) {
    enforceCohortSessionConsistency(globalBestChromosome, cohortIndexGroups, effectiveSessions);
    // If unifying cohort session or shifting off Sunday created any hall/faculty double booking, reassign free resource
    for (let idx = 0; idx < globalBestChromosome.length; idx++) {
      const g = globalBestChromosome[idx];
      const ex = examsMap.get(g.examId);
      const sub = ex ? subjectsMap.get(ex.subjectId) : undefined;
      const gTok = shortSessionToken(g.session);
      const usedHalls = new Set();
      const usedFac = new Set();
      let hallBusy = false;
      let facBusy = false;
      for (let o = 0; o < globalBestChromosome.length; o++) {
        if (o === idx) continue;
        const og = globalBestChromosome[o];
        if (og.date === g.date && shortSessionToken(og.session) === gTok) {
          usedHalls.add(og.hallId);
          usedFac.add(og.invigilatorId);
          if (og.hallId === g.hallId) hallBusy = true;
          if (og.invigilatorId === g.invigilatorId) facBusy = true;
        }
      }
      if (hallBusy) {
        const needed = Number(sub?.enrolledCount || 0);
        const freeHall =
          hallPool.find((h) => !usedHalls.has(h.id) && Number(h.capacity || 0) >= needed) ||
          hallPool.find((h) => !usedHalls.has(h.id));
        if (freeHall) g.hallId = freeHall.id;
      }
      if (facBusy) {
        const freeFac = facultyPool.find((f) => !usedFac.has(f.id));
        if (freeFac) g.invigilatorId = freeFac.id;
      }
    }
  }
  globalBestEval = evaluateChromosome(
    globalBestChromosome,
    examsMap,
    subjectsMap,
    hallsMap,
    facultyMap,
    enrollmentMap,
    constraintConfig,
    { isSingleDay, departments, dayCache }
  );

  const rawSchedule = globalBestChromosome
    .map((gene, idx) => {
      const exam = examsMap.get(gene.examId);
      const subject = subjectsMap.get(exam.subjectId);
      const hall = hallsMap.get(gene.hallId);
      const fac = facultyMap.get(gene.invigilatorId);
      const flags = globalBestEval.geneFlags[idx];

      return {
        examId: exam.id,
        subjectId: subject.id,
        subjectCode: subject.code,
        subjectName: subject.name,
        department: subject.department,
        ...(subject.departmentId ? { departmentId: subject.departmentId } : {}),
        batch: subject.batch,
        section: subject.section,
        semester: subject.semester,
        enrolledCount: subject.enrolledCount,
        date: gene.date,
        session: gene.session,
        hallId: hall.id,
        hallNumber: hall.hallNumber,
        hallCapacity: hall.capacity,
        invigilatorId: fac.id,
        invigilatorName: fac.name,
        invigilatorDept: fac.department,
        ...flags,
      };
    })
    .sort((a, b) =>
      a.date === b.date
        ? a.session === b.session
          ? String(a.subjectCode || '').localeCompare(String(b.subjectCode || ''))
          : a.session.localeCompare(b.session)
        : a.date.localeCompare(b.date)
    );

  const effectivePolicy = isSingleDay
    ? { ...constraintConfig, minGapDaysBetweenExams: 0 }
    : constraintConfig;

  const validation = validateCompleteExamTimetable(rawSchedule, {
    departments,
    subjects,
    students: targetStudents,
    halls,
    faculty,
    policy: effectivePolicy,
  });

  const conflicts = {
    ...validation.conflicts,
    utilizationRate: Number(globalBestEval.utilizationRate.toFixed(1)),
    workloadStdDev: Number(globalBestEval.workloadStdDev.toFixed(2)),
  };

  const constraintReport = {
    isFeasible: conflicts.totalHardViolations === 0,
    hardViolations: {
      studentClashes: conflicts.studentClashes,
      invigilatorConflicts: conflicts.invigilatorConflicts,
      capacityViolations: conflicts.capacityViolations,
      hallDoubleBookings: conflicts.hallDoubleBookings,
      sundayViolations: conflicts.sundayViolations,
      departmentSameDayViolations: conflicts.departmentSameDayViolations,
      departmentGapViolations: conflicts.departmentGapViolations,
      departmentIndependenceViolations: conflicts.departmentIndependenceViolations,
      sessionConsistencyViolations: conflicts.sessionConsistencyViolations,
      total: conflicts.totalHardViolations,
    },
    softMetrics: {
      workloadStdDev: conflicts.workloadStdDev,
      utilizationRate: conflicts.utilizationRate,
      sameDayCohortOverlaps: globalBestEval.sameDayCohortOverlaps,
      hardPenalty: Number(globalBestEval.hardPenalty.toFixed(1)),
      softPenalty: Number(globalBestEval.softPenalty.toFixed(1)),
    },
    validationWarnings: validation.warnings,
    departmentTimelines: validation.departmentTimelines,
    cohortSessionSummary: validation.batchSessionConsistency?.cohortSessions || [],
    constraintConfigUsed: constraintConfig,
  };

  return {
    schedule: validation.schedule,
    bestFitness: Number(globalBestEval.fitness.toFixed(1)),
    history,
    conflicts,
    validation,
    constraintReport,
    constraintConfig,
    gaParametersUsed: {
      populationSize,
      generations,
      mutationRate,
      crossoverRate,
      elitismCount,
      tournamentSize,
      earlyStopGenerations,
    },
    convergedAtGeneration,
    executionTimeMs: Math.round(performance.now() - startTime),
  };
}
