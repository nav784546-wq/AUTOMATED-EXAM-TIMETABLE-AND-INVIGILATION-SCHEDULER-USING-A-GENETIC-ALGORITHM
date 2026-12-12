import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConflictDashboardData,
  filterDashboardIssues,
  getExamErrorCategories,
  matchesAcademicScope,
} from './conflictDashboardMetrics.js';
import { evaluateScheduleConflicts } from './conflictEvaluator.js';

const HALLS = [
  { id: 'h1', hallNumber: 'A-101', capacity: 60, available: true },
  { id: 'h2', hallNumber: 'B-202', capacity: 45, available: true },
  { id: 'h3', hallNumber: 'C-301', capacity: 70, available: false },
];

const FACULTY = [
  { id: 'f1', name: 'Dr. Arvind Krishnan', department: 'BCA', available: true },
  { id: 'f2', name: 'Prof. Meera Nair', department: 'ECE', available: true },
  { id: 'f3', name: 'Prof. On Leave', department: 'EEE', available: false },
];

test('empty schedule yields 100% integrity and zero errors', () => {
  const data = buildConflictDashboardData({ schedule: [], conflicts: {}, halls: HALLS, faculty: FACULTY });
  assert.equal(data.totalExams, 0);
  assert.equal(data.totalHardErrors, 0);
  assert.equal(data.integrityPct, 100);
  assert.equal(data.slotTimelines.length, 0);
  assert.equal(data.capacityBars.length, 0);
  assert.equal(data.issues.length, 0);
});

test('detects overlapping sessions (hall double-booking, student clash, invigilator overlap) and capacity overflow', () => {
  const rawSchedule = [
    {
      examId: 'e1',
      subjectId: 's1',
      subjectCode: 'BCA101',
      subjectName: 'Python Programming',
      department: 'BCA',
      batch: '2024',
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h2',
      hallNumber: 'B-202',
      hallCapacity: 45,
      enrolledCount: 60, // +15 over capacity
      invigilatorId: 'f1',
      invigilatorName: 'Dr. Arvind Krishnan',
    },
    {
      examId: 'e2',
      subjectId: 's2',
      subjectCode: 'ECE201',
      subjectName: 'Signals & Systems',
      department: 'ECE',
      batch: '2024',
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h2', // double-booked hall
      hallNumber: 'B-202',
      hallCapacity: 45,
      enrolledCount: 40, // tight fit (88.9%)
      invigilatorId: 'f1', // double-booked faculty
      invigilatorName: 'Dr. Arvind Krishnan',
    },
    {
      examId: 'e3',
      subjectId: 's3',
      subjectCode: 'EEE301',
      subjectName: 'Power Electronics',
      department: 'EEE',
      batch: '2024',
      date: '2026-11-18',
      session: 'AN (14:00 - 17:00)',
      hallId: 'h3', // unavailable hall
      hallNumber: 'C-301',
      hallCapacity: 70,
      enrolledCount: 35,
      invigilatorId: 'f2',
      invigilatorName: 'Prof. Meera Nair',
    },
  ];

  const evaluated = evaluateScheduleConflicts(rawSchedule, {
    halls: HALLS,
    faculty: FACULTY,
  });

  const data = buildConflictDashboardData({
    schedule: evaluated.schedule,
    conflicts: evaluated.conflicts,
    halls: HALLS,
    faculty: FACULTY,
  });

  assert.equal(data.totalExams, 3);
  assert.equal(data.hallDoubleBookings, 2);
  assert.equal(data.invigilatorConflicts, 2);
  assert.equal(data.capacityViolations, 2); // e1 overflow + e3 unavailable hall
  assert.equal(data.totalOverflowSeats, 15);
  assert.equal(data.tightCapacityCount, 1); // e2 40/45 = 88.9%

  // First timeline slot should highlight both hall and invigilator overlaps
  const nov16Fn = data.slotTimelines.find((s) => s.slotKey === '2026-11-16|FN');
  assert.ok(nov16Fn);
  assert.equal(nov16Fn.severity, 'error');
  assert.equal(nov16Fn.hallOverlaps.length, 1);
  assert.equal(nov16Fn.hallOverlaps[0].hallNumber, 'B-202');
  assert.equal(nov16Fn.hallOverlaps[0].combinedEnrolled, 100);
  assert.equal(nov16Fn.invigilatorOverlaps.length, 1);
  assert.equal(nov16Fn.invigilatorOverlaps[0].invigilatorName, 'Dr. Arvind Krishnan');

  // Capacity bars should sort violations first, then highest utilization %
  assert.equal(data.capacityBars[0].subjectCode, 'BCA101');
  assert.equal(data.capacityBars[0].isViolation, true);
  assert.equal(data.capacityBars[0].overflowSeats, 15);
  assert.equal(data.capacityBars[0].utilizationPct, 133.3);
  assert.equal(data.capacityBars[1].subjectCode, 'EEE301');
  assert.equal(data.capacityBars[1].isUnavailable, true);
  assert.equal(data.capacityBars[2].subjectCode, 'ECE201');
  assert.equal(data.capacityBars[2].isTight, true);
});

test('scoping by department and batch isolates metrics while retaining cross-department overlap visibility', () => {
  const rawSchedule = [
    {
      examId: 'e1',
      subjectCode: 'BCA101',
      subjectName: 'Python',
      department: 'BCA',
      batch: '2024',
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h1',
      hallNumber: 'A-101',
      hallCapacity: 60,
      enrolledCount: 50,
      invigilatorId: 'f1',
      invigilatorName: 'Dr. Arvind Krishnan',
    },
    {
      examId: 'e2',
      subjectCode: 'ECE201',
      subjectName: 'DSP',
      department: 'ECE',
      batch: '2025',
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h1', // cross-department hall collision
      hallNumber: 'A-101',
      hallCapacity: 60,
      enrolledCount: 40,
      invigilatorId: 'f2',
      invigilatorName: 'Prof. Meera Nair',
    },
  ];

  const evaluated = evaluateScheduleConflicts(rawSchedule, { halls: HALLS, faculty: FACULTY });
  const scoped = buildConflictDashboardData({
    schedule: evaluated.schedule,
    conflicts: evaluated.conflicts,
    halls: HALLS,
    faculty: FACULTY,
    selectedDepartment: 'BCA',
    selectedBatch: '2024',
  });

  assert.equal(scoped.isScoped, true);
  assert.equal(scoped.totalExams, 1);
  assert.equal(scoped.hallDoubleBookings, 1);
  assert.equal(scoped.slotTimelines[0].hallOverlaps.length, 1);
  assert.deepEqual(scoped.slotTimelines[0].hallOverlaps[0].examCodes, ['BCA101', 'ECE201']);
  assert.equal(matchesAcademicScope(rawSchedule[0], 'BCA', 'Batch 2024'), true);
  assert.equal(matchesAcademicScope(rawSchedule[1], 'BCA', '2024'), false);
});

test('filterDashboardIssues filters by category, slotKey, and search query', () => {
  const rawSchedule = [
    {
      examId: 'e1',
      subjectCode: 'CAP101',
      subjectName: 'Database Systems',
      department: 'BCA',
      batch: '2024',
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h2',
      hallNumber: 'B-202',
      hallCapacity: 45,
      enrolledCount: 55,
      invigilatorId: 'f1',
      invigilatorName: 'Dr. Arvind Krishnan',
    },
    {
      examId: 'e2',
      subjectCode: 'FAC201',
      subjectName: 'Operating Systems',
      department: 'ECE',
      batch: '2024',
      date: '2026-11-19',
      session: 'AN (14:00 - 17:00)',
      hallId: 'h1',
      hallNumber: 'A-101',
      hallCapacity: 60,
      enrolledCount: 40,
      invigilatorId: 'f3', // unavailable faculty
      invigilatorName: 'Prof. On Leave',
    },
  ];

  const evaluated = evaluateScheduleConflicts(rawSchedule, { halls: HALLS, faculty: FACULTY });
  const data = buildConflictDashboardData({
    schedule: evaluated.schedule,
    conflicts: evaluated.conflicts,
    halls: HALLS,
    faculty: FACULTY,
  });

  assert.deepEqual(getExamErrorCategories(evaluated.schedule[0]), ['capacity']);
  assert.equal(filterDashboardIssues(data.issues, { category: 'capacity' }).length, 1);
  assert.equal(filterDashboardIssues(data.issues, { category: 'faculty' }).length, 1);
  assert.equal(filterDashboardIssues(data.issues, { slotKey: '2026-11-19|AN' }).length, 1);
  assert.equal(filterDashboardIssues(data.issues, { query: 'database' }).length, 1);
  assert.equal(filterDashboardIssues(data.issues, { query: 'nonexistent' }).length, 0);
});
