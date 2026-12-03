import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardSummary,
  computeScopedDashboardSummary,
  filterScheduleByDepartmentAndSemester,
  getAvailableBatches,
  getAvailableSemesters,
  buildDepartmentExamDistribution,
  resolveItemSemester,
} from './dashboardMetrics.js';

test('computeDashboardSummary computes scheduled exams, available classrooms, and pending invigilations', () => {
  const halls = [
    { id: 'h1', available: true },
    { id: 'h2', available: false },
    { id: 'h3', available: true },
  ];
  const faculty = [
    { id: 'f1', available: true },
    { id: 'f2', available: false },
  ];
  const schedule = [
    { examId: 'e1', invigilatorId: 'f1', invigilatorName: 'Dr. A', hasInvigilatorConflict: false },
    { examId: 'e2', invigilatorId: 'f2', invigilatorName: 'Prof. B', hasInvigilatorConflict: false },
    { examId: 'e3', invigilatorId: '', invigilatorName: '', hasInvigilatorConflict: false },
    { examId: 'e4', invigilatorId: 'f1', invigilatorName: 'Dr. A', hasInvigilatorConflict: true },
  ];

  const summary = computeDashboardSummary({
    schedule,
    halls,
    faculty,
    students: [{ id: 's1' }, { id: 's2' }],
    departments: ['BCA (AI & DS)', 'B.Tech'],
  });

  assert.equal(summary.totalScheduledExams, 4);
  assert.equal(summary.availableClassrooms, 2);
  assert.equal(summary.totalClassrooms, 3);
  assert.equal(summary.pendingInvigilations, 3); // unavailable f2, missing id, conflict
  assert.equal(summary.totalStudents, 2);
  assert.equal(summary.activeDepartments, 2);
  assert.equal(summary.totalFaculty, 2);
});

test('buildDepartmentExamDistribution aggregates scheduled exams by department and filters by semester', () => {
  const departments = ['BCA (AI & DS)', 'BCA (DT)', 'B.Sc. Computer Science (B.Sc. CSE)'];
  const subjects = [
    { id: 'sub-1', semester: 3 },
    { id: 'sub-2', semester: 3 },
    { id: 'sub-3', semester: 5 },
  ];
  const schedule = [
    { examId: 'e1', subjectId: 'sub-1', department: 'BCA (AI & DS)', enrolledCount: 50, semester: 3 },
    { examId: 'e2', subjectId: 'sub-2', department: 'BCA (DT)', enrolledCount: 45 },
    { examId: 'e3', subjectId: 'sub-3', department: 'BCA (AI & DS)', enrolledCount: 40, semester: 5 },
  ];

  const allDist = buildDepartmentExamDistribution({
    schedule,
    departments,
    subjects,
    semester: 'ALL',
  });
  assert.equal(allDist.length, 3);
  assert.equal(allDist.find((d) => d.department === 'BCA (AI & DS)').scheduledExams, 2);
  assert.equal(allDist.find((d) => d.department === 'BCA (DT)').scheduledExams, 1);
  assert.equal(allDist.find((d) => d.department === 'B.Sc. Computer Science (B.Sc. CSE)').shortDept, 'B.Sc. CSE');
  assert.equal(allDist.find((d) => d.department === 'B.Sc. Computer Science (B.Sc. CSE)').scheduledExams, 0);

  const sem3Dist = buildDepartmentExamDistribution({
    schedule,
    departments,
    subjects,
    semester: 3,
  });
  assert.equal(sem3Dist.find((d) => d.department === 'BCA (AI & DS)').scheduledExams, 1);
  assert.equal(sem3Dist.find((d) => d.department === 'BCA (DT)').scheduledExams, 1);
});

test('getAvailableSemesters returns sorted unique semester numbers', () => {
  const sems = getAvailableSemesters({
    subjects: [{ semester: 5 }, { semester: 1 }, { semester: 3 }, { semester: 3 }],
    schedule: [{ semester: 7 }],
  });
  assert.deepEqual(sems, [1, 3, 5, 7]);
});

test('resolveItemSemester, filterScheduleByDepartmentAndSemester, and computeScopedDashboardSummary synchronize KPIs', () => {
  const subjects = [
    { id: 's1', semester: 3 },
    { id: 's2', semester: 5 },
  ];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  assert.equal(resolveItemSemester({ subjectId: 's2' }, subjectMap), 5);

  const schedule = [
    {
      examId: 'e1',
      subjectId: 's1',
      department: 'CSE',
      enrolledCount: 40,
      hallCapacity: 80,
      invigilatorId: 'f1',
      invigilatorName: 'Dr. A',
      hasStudentClash: false,
    },
    {
      examId: 'e2',
      subjectId: 's2',
      department: 'CSE',
      enrolledCount: 60,
      hallCapacity: 60,
      invigilatorId: '',
      invigilatorName: '',
      hasStudentClash: true,
    },
    {
      examId: 'e3',
      subjectId: 's1',
      department: 'ECE',
      enrolledCount: 30,
      hallCapacity: 60,
      invigilatorId: 'f1',
      invigilatorName: 'Dr. A',
      hasStudentClash: false,
    },
  ];
  const students = [
    { id: 'st1', department: 'CSE', semester: 3 },
    { id: 'st2', department: 'CSE', semester: 5 },
    { id: 'st3', department: 'ECE', semester: 3 },
  ];
  const halls = [{ id: 'h1', available: true }];
  const faculty = [{ id: 'f1', available: true }];
  const departments = ['CSE', 'ECE'];

  const scopedSem3Cse = filterScheduleByDepartmentAndSemester({
    schedule,
    subjects,
    department: 'CSE',
    semester: '3',
  });
  assert.deepEqual(scopedSem3Cse.map((i) => i.examId), ['e1']);

  const scopedSummary = computeScopedDashboardSummary({
    schedule,
    halls,
    faculty,
    students,
    departments,
    subjects,
    conflicts: { totalHardViolations: 9, utilizationRate: 77 },
    selectedDepartment: 'CSE',
    selectedSemester: '5',
  });

  assert.equal(scopedSummary.isFiltered, true);
  assert.equal(scopedSummary.totalScheduledExams, 1);
  assert.equal(scopedSummary.totalStudents, 1);
  assert.equal(scopedSummary.pendingInvigilations, 1);
  assert.equal(scopedSummary.totalHardViolations, 1);
  assert.equal(scopedSummary.hallUtilizationRate, 100);
});

test('dashboardMetrics strictly filters schedule, summary KPIs, and department chart by academic batch', () => {
  const subjects = [
    { id: 's24', batch: '2024', semester: 3 },
    { id: 's25', batch: '2025', semester: 1 },
  ];
  const schedule = [
    {
      examId: 'e24',
      subjectId: 's24',
      department: 'BCA',
      batch: '2024',
      enrolledCount: 40,
      hallCapacity: 50,
      invigilatorId: 'f1',
      invigilatorName: 'Prof. A',
    },
    {
      examId: 'e25',
      subjectId: 's25',
      department: 'BCA',
      enrolledCount: 45,
      hallCapacity: 60,
      invigilatorId: '',
      invigilatorName: '',
    },
    {
      examId: 'eMissing',
      department: 'BCA',
      enrolledCount: 20,
      hallCapacity: 50,
    },
  ];
  const students = [
    { id: 'st1', department: 'BCA', batch: '2024', semester: 3 },
    { id: 'st2', department: 'BCA', batch: '2025', semester: 1 },
  ];

  assert.deepEqual(
    getAvailableBatches({ subjects, schedule, batches: ['2026', '2024'] }),
    ['2024', '2025', '2026']
  );

  const only2025 = filterScheduleByDepartmentAndSemester({
    schedule,
    subjects,
    department: 'BCA',
    batch: '2025',
  });
  assert.deepEqual(only2025.map((i) => i.examId), ['e25']);

  const dist2024 = buildDepartmentExamDistribution({
    schedule,
    departments: ['BCA'],
    subjects,
    batch: '2024',
  });
  assert.equal(dist2024[0].scheduledExams, 1);
  assert.equal(dist2024[0].enrolledStudents, 40);

  const summary2024 = computeScopedDashboardSummary({
    schedule,
    halls: [{ id: 'h1', available: true }],
    faculty: [{ id: 'f1', available: true }],
    students,
    departments: ['BCA'],
    subjects,
    selectedDepartment: 'BCA',
    selectedBatch: '2024',
  });
  assert.equal(summary2024.isFiltered, true);
  assert.equal(summary2024.totalScheduledExams, 1);
  assert.equal(summary2024.totalStudents, 1);
  assert.equal(summary2024.pendingInvigilations, 0);
});

