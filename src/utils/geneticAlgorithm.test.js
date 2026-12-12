import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONSTRAINT_CONFIG,
  evaluateChromosome,
  normalizeConstraintConfig,
  repairScheduleSessionConsistency,
  runGeneticAlgorithm,
} from './geneticAlgorithm.js';
import { buildEnrollmentMap, resolveCohortIdentity } from './conflictEvaluator.js';
import { buildTimetableCSV } from './exportReport.js';
import {
  DEFAULT_EXAM_DATES,
  INITIAL_EXAMS,
  INITIAL_FACULTY,
  INITIAL_HALLS,
  INITIAL_STUDENTS,
  INITIAL_SUBJECTS,
} from './seedData.js';

test('Genetic Algorithm produces a conflict-free schedule on multi-department seed data', () => {
  const result = runGeneticAlgorithm(
    INITIAL_EXAMS,
    INITIAL_SUBJECTS,
    INITIAL_HALLS,
    INITIAL_FACULTY,
    INITIAL_STUDENTS,
    {
      populationSize: 40,
      generations: 50,
      mutationRate: 0.12,
      crossoverRate: 0.8,
      availableDates: DEFAULT_EXAM_DATES,
    }
  );

  assert.equal(result.schedule.length, INITIAL_EXAMS.length);
  assert.equal(result.conflicts.totalHardViolations, 0);
  assert.equal(result.conflicts.studentClashes, 0);
  assert.equal(result.conflicts.invigilatorConflicts, 0);
  assert.equal(result.conflicts.capacityViolations, 0);
  assert.equal(result.conflicts.hallDoubleBookings, 0);
  assert.equal(result.history.length, 50);
  assert.ok(result.bestFitness > 900);
  assert.equal(result.constraintReport.isFeasible, true);
  assert.equal(result.constraintReport.hardViolations.total, 0);
  assert.deepEqual(result.constraintReport.constraintConfigUsed, DEFAULT_CONSTRAINT_CONFIG);
});

test('buildTimetableCSV formats headers, exam rows, and chronological Sunday holiday rows properly', () => {
  const result = runGeneticAlgorithm(
    INITIAL_EXAMS,
    INITIAL_SUBJECTS,
    INITIAL_HALLS,
    INITIAL_FACULTY,
    INITIAL_STUDENTS,
    {
      populationSize: 30,
      generations: 30,
      mutationRate: 0.1,
      crossoverRate: 0.8,
      availableDates: DEFAULT_EXAM_DATES,
    }
  );

  assert.equal(result.conflicts.sundayViolations, 0);
  assert.ok(result.schedule.every((row) => row.date !== '2026-11-22'));

  const csv = buildTimetableCSV(result.schedule, { availableDates: DEFAULT_EXAM_DATES });
  const lines = csv.split('\n');
  assert.equal(lines.length, INITIAL_EXAMS.length + 2);
  assert.ok(lines[0].includes('Day'));
  assert.ok(lines[0].includes('Subject Code'));
  assert.ok(lines[0].includes('Assigned Invigilator'));
  assert.ok(lines.some((line) => line.includes('22-11-2026,Sunday') && line.includes('HOLIDAY')));
});

test('Genetic Algorithm supports SINGLE_DAY scope with one subject per department on a single date', () => {
  const selectedIds = ['sub-1', 'sub-4', 'sub-5', 'sub-6', 'sub-7', 'sub-8'];
  const result = runGeneticAlgorithm(
    INITIAL_EXAMS,
    INITIAL_SUBJECTS,
    INITIAL_HALLS,
    INITIAL_FACULTY,
    INITIAL_STUDENTS,
    {
      populationSize: 40,
      generations: 50,
      mutationRate: 0.12,
      crossoverRate: 0.8,
      availableDates: DEFAULT_EXAM_DATES,
      scope: 'SINGLE_DAY',
      selectedSubjectIds: selectedIds,
      singleDayDate: '2026-11-18',
      singleDaySession: 'BOTH',
    }
  );

  assert.equal(result.schedule.length, 6);
  assert.ok(result.schedule.every((item) => item.date === '2026-11-18'));
  assert.equal(result.conflicts.totalHardViolations, 0);
});

test('evaluateChromosome penalizes same-day cohort overlaps and respects enforceMaxDuties toggle', () => {
  const exams = [
    { id: 'ex-1', subjectId: 'sub-a' },
    { id: 'ex-2', subjectId: 'sub-b' },
  ];
  const subjects = [
    { id: 'sub-a', code: 'CS101', name: 'A', department: 'CSE', batch: '2024', section: 'Section A', semester: 3, enrolledCount: 40 },
    { id: 'sub-b', code: 'CS102', name: 'B', department: 'CSE', batch: '2024', section: 'Section A', semester: 3, enrolledCount: 40 },
  ];
  const halls = [
    { id: 'h-1', hallNumber: 'H1', capacity: 60, available: true },
    { id: 'h-2', hallNumber: 'H2', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f-1', name: 'F1', available: true, maxDuties: 1 },
    { id: 'f-2', name: 'F2', available: true, maxDuties: 1 },
  ];
  const students = [
    { id: 's-1', regNo: '24CS001', enrolledSubjectIds: ['sub-a', 'sub-b'] },
  ];

  const examsMap = new Map(exams.map((e) => [e.id, e]));
  const subjectsMap = new Map(subjects.map((s) => [s.id, s]));
  const hallsMap = new Map(halls.map((h) => [h.id, h]));
  const facultyMap = new Map(faculty.map((f) => [f.id, f]));
  const enrollmentMap = buildEnrollmentMap(students);

  // Two exams for same student on the same date (FN & AN) with same faculty (exceeds maxDuties=1)
  const chrom = [
    { examId: 'ex-1', date: '2026-11-16', session: 'FN (09:30 - 12:30)', hallId: 'h-1', invigilatorId: 'f-1' },
    { examId: 'ex-2', date: '2026-11-16', session: 'AN (14:00 - 17:00)', hallId: 'h-2', invigilatorId: 'f-1' },
  ];

  const strictEval = evaluateChromosome(
    chrom,
    examsMap,
    subjectsMap,
    hallsMap,
    facultyMap,
    enrollmentMap,
    normalizeConstraintConfig({
      enforceMaxDuties: true,
      sameDayCohortPenalty: 40,
      allowSameDayFnAnPerDept: true,
    })
  );
  assert.equal(strictEval.sameDayCohortOverlaps, 1);
  assert.equal(strictEval.invigilatorConflicts, 1);

  const relaxedEval = evaluateChromosome(
    chrom,
    examsMap,
    subjectsMap,
    hallsMap,
    facultyMap,
    enrollmentMap,
    normalizeConstraintConfig({
      enforceMaxDuties: false,
      preventSameCohortDoubleExamPerDay: false,
      allowSameDayFnAnPerDept: true,
    })
  );
  assert.equal(relaxedEval.invigilatorConflicts, 0);
  assert.ok(relaxedEval.fitness > strictEval.fitness);
});

test('runGeneticAlgorithm spreads overlapping cohort exams across separate dates when enabled', () => {
  const exams = [
    { id: 'ex-1', subjectId: 'sub-1' },
    { id: 'ex-2', subjectId: 'sub-2' },
  ];
  const subjects = [
    { id: 'sub-1', code: 'CS201', name: 'DSA', department: 'CSE', batch: '2024', section: 'Section A', semester: 3, enrolledCount: 45 },
    { id: 'sub-2', code: 'CS202', name: 'DBMS', department: 'CSE', batch: '2024', section: 'Section A', semester: 3, enrolledCount: 45 },
  ];
  const halls = [
    { id: 'h-1', hallNumber: 'A-101', capacity: 60, available: true },
    { id: 'h-2', hallNumber: 'A-102', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f-1', name: 'Prof A', department: 'CSE', available: true, maxDuties: 3 },
    { id: 'f-2', name: 'Prof B', department: 'CSE', available: true, maxDuties: 3 },
  ];
  const students = [
    { id: 'stu-1', regNo: '24CS001', enrolledSubjectIds: ['sub-1', 'sub-2'] },
  ];

  const result = runGeneticAlgorithm(exams, subjects, halls, faculty, students, {
    populationSize: 40,
    generations: 60,
    mutationRate: 0.15,
    crossoverRate: 0.8,
    availableDates: ['2026-11-16', '2026-11-17', '2026-11-18'],
    constraintConfig: {
      sameDayCohortPenalty: 80,
      preventSameCohortDoubleExamPerDay: true,
    },
  });

  assert.equal(result.conflicts.totalHardViolations, 0);
  assert.equal(result.constraintReport.softMetrics.sameDayCohortOverlaps, 0);
  assert.notEqual(result.schedule[0].date, result.schedule[1].date);
});

test('runGeneticAlgorithm applies custom elitismCount, tournamentSize, and earlyStopGenerations', () => {
  const result = runGeneticAlgorithm(
    INITIAL_EXAMS,
    INITIAL_SUBJECTS,
    INITIAL_HALLS,
    INITIAL_FACULTY,
    INITIAL_STUDENTS,
    {
      populationSize: 25,
      generations: 60,
      mutationRate: 0.14,
      crossoverRate: 0.85,
      elitismCount: 4,
      tournamentSize: 5,
      earlyStopGenerations: 6,
      availableDates: DEFAULT_EXAM_DATES,
    }
  );

  assert.deepEqual(result.gaParametersUsed, {
    populationSize: 25,
    generations: 60,
    mutationRate: 0.14,
    crossoverRate: 0.85,
    elitismCount: 4,
    tournamentSize: 5,
    earlyStopGenerations: 6,
  });
  assert.equal(result.conflicts.totalHardViolations, 0);
  assert.ok(result.history.length <= 60);
  assert.ok(result.history.length >= 1);
});

test('runGeneticAlgorithm scope=SELECTED isolates batches strictly even with identical subject codes', () => {
  const subjects = [
    { id: 'bca-24-py', code: 'PY101', name: 'Python Programming', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca-24-db', code: 'DB102', name: 'DBMS', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca-25-py', code: 'PY101', name: 'Java & Python Bridge', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 45 },
    { id: 'aids-24-ml', code: 'ML201', name: 'Machine Learning', department: 'BCA (AI & DS)', batch: '2024', semester: 3, enrolledCount: 35 },
  ];
  const exams = subjects.map((s, i) => ({ id: `ex-${i + 1}`, subjectId: s.id }));
  const halls = [
    { id: 'h-1', hallNumber: 'H-101', capacity: 60, available: true },
    { id: 'h-2', hallNumber: 'H-102', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f-1', name: 'Prof. A', department: 'BCA', available: true, maxDuties: 4 },
    { id: 'f-2', name: 'Prof. B', department: 'BCA (AI & DS)', available: true, maxDuties: 4 },
  ];
  const students = [
    { id: 's-1', regNo: '24BCA001', department: 'BCA', batch: '2024', enrolledSubjectIds: ['bca-24-py', 'bca-24-db'] },
    { id: 's-2', regNo: '25BCA001', department: 'BCA', batch: '2025', enrolledSubjectIds: ['bca-25-py'] },
    { id: 's-3', regNo: '24AIDS001', department: 'BCA (AI & DS)', batch: '2024', enrolledSubjectIds: ['aids-24-ml'] },
  ];

  // Dept + Batch filter
  const bca2024 = runGeneticAlgorithm(exams, subjects, halls, faculty, students, {
    populationSize: 20,
    generations: 25,
    availableDates: ['2026-11-16', '2026-11-18', '2026-11-20'],
    scope: 'SELECTED',
    selectedDepartments: ['BCA'],
    selectedBatches: ['2024'],
  });
  assert.deepEqual(
    bca2024.schedule.map((item) => item.subjectId).sort(),
    ['bca-24-db', 'bca-24-py']
  );
  assert.ok(bca2024.schedule.every((item) => item.batch === '2024' && item.department === 'BCA'));

  // Batch-only filter (empty selectedDepartments)
  const all2024 = runGeneticAlgorithm(exams, subjects, halls, faculty, students, {
    populationSize: 20,
    generations: 25,
    availableDates: ['2026-11-16', '2026-11-18', '2026-11-20'],
    scope: 'SELECTED',
    selectedDepartments: [],
    selectedBatches: ['2024'],
  });
  assert.deepEqual(
    all2024.schedule.map((item) => item.subjectId).sort(),
    ['aids-24-ml', 'bca-24-db', 'bca-24-py']
  );

  // Empty cohort throws explicit error rather than falling back
  assert.throws(
    () =>
      runGeneticAlgorithm(exams, subjects, halls, faculty, students, {
        populationSize: 10,
        generations: 10,
        availableDates: ['2026-11-16'],
        scope: 'SELECTED',
        selectedDepartments: ['BCA (AI & DS)'],
        selectedBatches: ['2025'],
      }),
    /no subjects match/i
  );
});

test('runGeneticAlgorithm assigns 100% consistent session per (department, batch) across 5-subject cohort while keeping cohorts independent', () => {
  const subjects = [
    { id: 'bca24-1', code: 'TAM1', name: 'Tamil', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca24-2', code: 'ENG1', name: 'English', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca24-3', code: 'MAT1', name: 'Maths', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca24-4', code: 'SCI1', name: 'Science', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca24-5', code: 'SOC1', name: 'Social Science', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'bca25-1', code: 'JAV1', name: 'Java', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 45 },
    { id: 'bca25-2', code: 'DSA1', name: 'Data Structures', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 45 },
  ];
  const exams = subjects.map((s, idx) => ({ id: `ex-c-${idx + 1}`, subjectId: s.id }));
  const halls = [
    { id: 'h-1', hallNumber: 'H-101', capacity: 60, available: true },
    { id: 'h-2', hallNumber: 'H-102', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f-1', name: 'Prof. One', department: 'BCA', available: true, maxDuties: 6 },
    { id: 'f-2', name: 'Prof. Two', department: 'BCA', available: true, maxDuties: 6 },
  ];
  const students = [
    { id: 'stu-24', regNo: '24BCA01', department: 'BCA', batch: '2024', enrolledSubjectIds: ['bca24-1', 'bca24-2', 'bca24-3', 'bca24-4', 'bca24-5'] },
    { id: 'stu-25', regNo: '25BCA01', department: 'BCA', batch: '2025', enrolledSubjectIds: ['bca25-1', 'bca25-2'] },
  ];

  const dates = ['2026-11-16', '2026-11-19', '2026-11-22', '2026-11-25', '2026-11-28', '2026-12-01', '2026-12-04'];
  const result = runGeneticAlgorithm(exams, subjects, halls, faculty, students, {
    populationSize: 30,
    generations: 40,
    availableDates: dates,
  });

  assert.equal(result.conflicts.sessionConsistencyViolations, 0);
  assert.equal(result.conflicts.totalHardViolations, 0);
  assert.equal(result.constraintReport.hardViolations.sessionConsistencyViolations, 0);

  const bca24Sessions = new Set(result.schedule.filter((r) => r.batch === '2024').map((r) => r.session));
  const bca25Sessions = new Set(result.schedule.filter((r) => r.batch === '2025').map((r) => r.session));
  assert.equal(bca24Sessions.size, 1);
  assert.equal(bca25Sessions.size, 1);
});

test('evaluateChromosome flags mixed FN/AN sessions within same department and batch as a hard constraint violation', () => {
  const exams = [
    { id: 'e1', subjectId: 's1' },
    { id: 'e2', subjectId: 's2' },
  ];
  const subjects = [
    { id: 's1', code: 'TAM', name: 'Tamil', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 's2', code: 'ENG', name: 'English', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
  ];
  const halls = [{ id: 'h1', hallNumber: 'H1', capacity: 60, available: true }];
  const faculty = [
    { id: 'f1', name: 'F1', available: true, maxDuties: 4 },
    { id: 'f2', name: 'F2', available: true, maxDuties: 4 },
  ];

  const examsMap = new Map(exams.map((e) => [e.id, e]));
  const subjectsMap = new Map(subjects.map((s) => [s.id, s]));
  const hallsMap = new Map(halls.map((h) => [h.id, h]));
  const facultyMap = new Map(faculty.map((f) => [f.id, f]));
  const enrollmentMap = new Map();

  const mixed = [
    { examId: 'e1', date: '2026-11-16', session: 'FN (09:30 - 12:30)', hallId: 'h1', invigilatorId: 'f1' },
    { examId: 'e2', date: '2026-11-20', session: 'AN (14:00 - 17:00)', hallId: 'h1', invigilatorId: 'f2' },
  ];
  const consistent = [
    { examId: 'e1', date: '2026-11-16', session: 'AN (14:00 - 17:00)', hallId: 'h1', invigilatorId: 'f1' },
    { examId: 'e2', date: '2026-11-20', session: 'AN (14:00 - 17:00)', hallId: 'h1', invigilatorId: 'f2' },
  ];

  const mixedEval = evaluateChromosome(mixed, examsMap, subjectsMap, hallsMap, facultyMap, enrollmentMap);
  const okEval = evaluateChromosome(consistent, examsMap, subjectsMap, hallsMap, facultyMap, enrollmentMap);

  assert.equal(mixedEval.sessionConsistencyViolations, 1);
  assert.equal(mixedEval.geneFlags[0].hasSessionConsistencyViolation, true);
  assert.equal(mixedEval.geneFlags[1].hasSessionConsistencyViolation, true);
  assert.equal(okEval.sessionConsistencyViolations, 0);
  assert.ok(okEval.fitness > mixedEval.fitness);
});

test('repairScheduleSessionConsistency unifies mixed cohorts, preserves independent cohorts, and resolves slot collisions', () => {
  const subjects = [
    { id: 's1', code: 'TAM', name: 'Tamil', department: 'BCA', batch: '2024', enrolledCount: 40 },
    { id: 's2', code: 'ENG', name: 'English', department: 'BCA', batch: '2024', enrolledCount: 40 },
    { id: 's3', code: 'MAT', name: 'Maths', department: 'BCA', batch: '2024', enrolledCount: 40 },
    { id: 's4', code: 'JV1', name: 'Java', department: 'BCA', batch: '2025', enrolledCount: 40 },
    { id: 's5', code: 'OS1', name: 'OS', department: 'BCA', batch: '2025', enrolledCount: 40 },
  ];
  const halls = [
    { id: 'h1', hallNumber: 'A-101', capacity: 60, available: true },
    { id: 'h2', hallNumber: 'A-102', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f1', name: 'F1', department: 'CSE', available: true, maxDuties: 6 },
    { id: 'f2', name: 'F2', department: 'ECE', available: true, maxDuties: 6 },
  ];
  const mixedSchedule = [
    { examId: 'e1', subjectId: 's1', department: 'BCA', batch: '', date: '2026-11-16', session: 'AN (14:00 - 17:00)', hallId: 'h1', invigilatorId: 'f1' },
    { examId: 'e2', subjectId: 's2', department: 'BCA', batch: '2024', date: '2026-11-19', session: 'FN (09:30 - 12:30)', hallId: 'h1', invigilatorId: 'f1' },
    { examId: 'e3', subjectId: 's3', department: 'BCA', batch: '2024', date: '2026-11-23', session: 'AN (14:00 - 17:00)', hallId: 'h1', invigilatorId: 'f1' },
    { examId: 'e4', subjectId: 's4', department: 'BCA', batch: '2025', date: '2026-11-17', session: 'FN (09:30 - 12:30)', hallId: 'h2', invigilatorId: 'f2' },
    { examId: 'e5', subjectId: 's5', department: 'BCA', batch: '2025', date: '2026-11-20', session: 'FN (09:30 - 12:30)', hallId: 'h2', invigilatorId: 'f2' },
  ];

  // Empty batch string on schedule item still resolves to subject.batch ('2024')
  const cohort = resolveCohortIdentity(mixedSchedule[0], [{ id: 'd1', name: 'BCA' }], new Map(subjects.map((s) => [s.id, s])));
  assert.equal(cohort.normBatch, '2024');

  const repaired = repairScheduleSessionConsistency(mixedSchedule, {
    departments: [{ id: 'd1', name: 'BCA' }],
    subjects,
    halls,
    faculty,
  });

  const bca24 = new Set(repaired.slice(0, 3).map((r) => r.session));
  const bca25 = new Set(repaired.slice(3).map((r) => r.session));
  assert.equal(bca24.size, 1);
  assert.equal(bca25.size, 1);
  assert.equal(repaired[3].session, 'FN (09:30 - 12:30)');
});

test('runGeneticAlgorithm maintains 100% per-cohort session consistency even under max mutationRate and crossoverRate', () => {
  const subjects = [
    { id: 'b24-1', code: 'T1', name: 'Tamil', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'b24-2', code: 'E1', name: 'English', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'b24-3', code: 'M1', name: 'Maths', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 40 },
    { id: 'b25-1', code: 'J1', name: 'Java', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 40 },
    { id: 'b25-2', code: 'D1', name: 'DS', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 40 },
    { id: 'ai24-1', code: 'P1', name: 'Python', department: 'BCA (AI & DS)', batch: '2024', semester: 3, enrolledCount: 35 },
    { id: 'ai24-2', code: 'S1', name: 'Stats', department: 'BCA (AI & DS)', batch: '2024', semester: 3, enrolledCount: 35 },
  ];
  const exams = subjects.map((s, idx) => ({ id: `ex-ext-${idx + 1}`, subjectId: s.id }));
  const halls = [
    { id: 'h-1', hallNumber: 'H-101', capacity: 60, available: true },
    { id: 'h-2', hallNumber: 'H-102', capacity: 60, available: true },
  ];
  const faculty = [
    { id: 'f-1', name: 'Prof. One', department: 'EEE', available: true, maxDuties: 8 },
    { id: 'f-2', name: 'Prof. Two', department: 'ECE', available: true, maxDuties: 8 },
  ];
  const dates = ['2026-11-16', '2026-11-19', '2026-11-23', '2026-11-26', '2026-11-30', '2026-12-03'];

  const result = runGeneticAlgorithm(exams, subjects, halls, faculty, [], {
    populationSize: 24,
    generations: 30,
    mutationRate: 1.0,
    crossoverRate: 1.0,
    availableDates: dates,
  });

  assert.equal(result.conflicts.sessionConsistencyViolations, 0);
  const byCohort = new Map();
  for (const row of result.schedule) {
    const key = `${row.department}::${row.batch}`;
    if (!byCohort.has(key)) byCohort.set(key, new Set());
    byCohort.get(key).add(row.session);
  }
  assert.equal(byCohort.size, 3);
  for (const sessionsSet of byCohort.values()) {
    assert.equal(sessionsSet.size, 1);
  }
});



