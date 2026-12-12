import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateScheduleConflicts,
  compareExamStudentOverlap,
  validateCompleteExamTimetable,
} from './conflictEvaluator.js';

test('same department exams in different batches/semesters without shared students trigger department warning, NOT student clash', () => {
  const subjects = [
    { id: 's1', code: 'AIDS301', department: 'BCA (AI & DS)', batch: '2024', semester: 3, section: 'Section A', enrolledCount: 50 },
    { id: 's2', code: 'AIDS501', department: 'BCA (AI & DS)', batch: '2023', semester: 5, section: 'Section A', enrolledCount: 48 },
  ];
  const students = [
    { id: 'st1', regNo: '24A001', enrolledSubjectIds: ['s1'] },
    { id: 'st2', regNo: '23A001', enrolledSubjectIds: ['s2'] },
  ];
  const faculty = [
    { id: 'f1', name: 'Prof. A', available: true },
    { id: 'f2', name: 'Prof. B', available: true },
  ];
  const halls = [
    { id: 'h1', hallNumber: 'A-101', capacity: 60, available: true },
    { id: 'h2', hallNumber: 'A-102', capacity: 60, available: true },
  ];

  const schedule = [
    {
      examId: 'ex-1',
      subjectId: 's1',
      subjectCode: 'AIDS301',
      department: 'BCA (AI & DS)',
      batch: '2024',
      semester: 3,
      section: 'Section A',
      enrolledCount: 50,
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h1',
      hallCapacity: 60,
      invigilatorId: 'f1',
    },
    {
      examId: 'ex-2',
      subjectId: 's2',
      subjectCode: 'AIDS501',
      department: 'BCA (AI & DS)',
      batch: '2023',
      semester: 5,
      section: 'Section A',
      enrolledCount: 48,
      date: '2026-11-16',
      session: 'FN (09:30 - 12:30)',
      hallId: 'h2',
      hallCapacity: 60,
      invigilatorId: 'f2',
    },
  ];

  const res = evaluateScheduleConflicts(schedule, {
    faculty,
    subjects,
    students,
    halls,
    policy: { oneExamPerDeptPerDay: false, minGapDaysBetweenExams: 0 },
  });
  assert.equal(res.conflicts.studentClashes, 0);
  assert.equal(res.conflicts.totalHardViolations, 0);
  assert.equal(res.conflicts.departmentWarnings, 2);
  assert.equal(res.schedule[0].hasStudentClash, false);
  assert.equal(res.schedule[0].hasDepartmentWarning, true);

  // Under default policy, scheduling two exams in the same department on the same day triggers a hard date violation
  const defaultRes = evaluateScheduleConflicts(schedule, { faculty, subjects, students, halls });
  assert.equal(defaultRes.conflicts.departmentSameDayViolations, 1);
  assert.equal(defaultRes.schedule[0].hasDepartmentDateViolation, true);
});

test('overlapping enrolledSubjectIds across different departments triggers hard student clash', () => {
  const subjects = [
    { id: 's1', code: 'AIDS301', department: 'BCA (AI & DS)', batch: '2024', semester: 3, section: 'Section A', enrolledCount: 50 },
    { id: 's4', code: 'ELEC401', department: 'ECE', batch: '2023', semester: 5, section: 'Section B', enrolledCount: 30 },
  ];
  const students = [
    { id: 'st1', regNo: '24A001', enrolledSubjectIds: ['s1', 's4'] },
  ];
  const faculty = [
    { id: 'f1', available: true },
    { id: 'f2', available: true },
  ];
  const halls = [
    { id: 'h1', capacity: 60, available: true },
    { id: 'h2', capacity: 60, available: true },
  ];

  const schedule = [
    {
      examId: 'ex-1',
      subjectId: 's1',
      subjectCode: 'AIDS301',
      department: 'BCA (AI & DS)',
      batch: '2024',
      semester: 3,
      section: 'Section A',
      enrolledCount: 50,
      date: '2026-11-16',
      session: 'AN (14:00 - 17:00)',
      hallId: 'h1',
      hallCapacity: 60,
      invigilatorId: 'f1',
    },
    {
      examId: 'ex-2',
      subjectId: 's4',
      subjectCode: 'ELEC401',
      department: 'ECE',
      batch: '2023',
      semester: 5,
      section: 'Section B',
      enrolledCount: 30,
      date: '2026-11-16',
      session: 'AN (14:00 - 17:00)',
      hallId: 'h2',
      hallCapacity: 60,
      invigilatorId: 'f2',
    },
  ];

  const res = evaluateScheduleConflicts(schedule, { faculty, subjects, students, halls });
  assert.equal(res.conflicts.studentClashes, 2);
  assert.equal(res.conflicts.totalHardViolations, 2);
  assert.equal(res.schedule[0].hasStudentClash, true);
  assert.equal(res.schedule[1].hasStudentClash, true);
});

test('disjoint sections in same department, batch, and semester without shared students are not student clashes', () => {
  const overlap = compareExamStudentOverlap(
    {
      examId: 'e1',
      subjectId: 's1',
      department: 'BCA (AI & DS)',
      batch: '2024',
      semester: 3,
      section: 'Section A',
    },
    {
      examId: 'e2',
      subjectId: 's2',
      department: 'BCA (AI & DS)',
      batch: '2024',
      semester: 3,
      section: 'Section B',
    }
  );
  assert.equal(overlap.isStudentClash, false);
  assert.equal(overlap.isDepartmentWarning, true);
});

test('mixed FN/AN sessions within same department and batch trigger mandatory session consistency violation', () => {
  const mixedSchedule = [
    { examId: 't1', subjectCode: 'TAM', subjectName: 'Tamil', department: 'BCA', batch: '2024', date: '2026-11-16', session: 'AN (14:00 - 17:00)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 't2', subjectCode: 'ENG', subjectName: 'English', department: 'BCA', batch: '2024', date: '2026-11-19', session: 'FN (09:30 - 12:30)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 't3', subjectCode: 'MAT', subjectName: 'Maths', department: 'BCA', batch: '2024', date: '2026-11-22', session: 'FN (09:30 - 12:30)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 't4', subjectCode: 'SCI', subjectName: 'Science', department: 'BCA', batch: '2024', date: '2026-11-25', session: 'AN (14:00 - 17:00)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 't5', subjectCode: 'SOC', subjectName: 'Social Science', department: 'BCA', batch: '2024', date: '2026-11-28', session: 'FN (09:30 - 12:30)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
  ];

  const faculty = [{ id: 'f1', available: true }];
  const halls = [{ id: 'h1', capacity: 60, available: true }];
  const complete = validateCompleteExamTimetable(mixedSchedule, { halls, faculty });
  assert.equal(complete.isValid, false);
  assert.equal(complete.batchSessionConsistency.valid, false);
  assert.equal(complete.batchSessionConsistency.count, 1);
  assert.equal(complete.conflicts.sessionConsistencyViolations, 1);
  assert.ok(complete.schedule.every((row) => row.hasSessionConsistencyViolation === true));
});

test('independent sessions per department and batch pass validation when each cohort is internally consistent', () => {
  const validSchedule = [
    // BCA 2024 -> all AN
    { examId: 'b24-1', subjectCode: 'PY1', subjectName: 'Python', department: 'BCA', batch: '2024', date: '2026-11-16', session: 'AN (14:00 - 17:00)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 'b24-2', subjectCode: 'DB1', subjectName: 'DBMS', department: 'BCA', batch: '2024', date: '2026-11-19', session: 'AN (14:00 - 17:00)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    // BCA 2025 -> all FN (Nov 23 is Monday)
    { examId: 'b25-1', subjectCode: 'JV1', subjectName: 'Java', department: 'BCA', batch: '2025', date: '2026-11-23', session: 'FN (09:30 - 12:30)', hallId: 'h2', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f2' },
    { examId: 'b25-2', subjectCode: 'OS1', subjectName: 'Operating Systems', department: 'BCA', batch: '2025', date: '2026-11-26', session: 'FN (09:30 - 12:30)', hallId: 'h2', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f2' },
    // BCA (AI & DS) 2024 -> all FN
    { examId: 'ai24-1', subjectCode: 'ML1', subjectName: 'ML', department: 'BCA (AI & DS)', batch: '2024', date: '2026-11-16', session: 'FN (09:30 - 12:30)', hallId: 'h2', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f2' },
  ];

  const faculty = [{ id: 'f1', available: true }, { id: 'f2', available: true }];
  const halls = [{ id: 'h1', capacity: 60, available: true }, { id: 'h2', capacity: 60, available: true }];
  const complete = validateCompleteExamTimetable(validSchedule, { halls, faculty });
  assert.equal(complete.isValid, true);
  assert.equal(complete.conflicts.sessionConsistencyViolations, 0);
  const bca2024 = complete.batchSessionConsistency.cohortSessions.find((c) => c.department === 'BCA' && c.batch === '2024');
  const bca2025 = complete.batchSessionConsistency.cohortSessions.find((c) => c.department === 'BCA' && c.batch === '2025');
  assert.equal(bca2024?.consistentSession, 'AN');
  assert.equal(bca2025?.consistentSession, 'FN');
});

test('Sunday examinations in either FN or AN are flagged as mandatory holiday violations', () => {
  const sundaySchedule = [
    { examId: 'sun-fn', subjectCode: 'TAM1', subjectName: 'Tamil', department: 'BCA', batch: '2024', date: '2026-12-13', session: 'FN (09:30 - 12:30)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
    { examId: 'mon-an', subjectCode: 'ENG1', subjectName: 'English', department: 'BCA', batch: '2025', date: '2026-12-14', session: 'AN (14:00 - 17:00)', hallId: 'h2', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f2' },
    { examId: 'sun-an', subjectCode: 'MAT1', subjectName: 'Maths', department: 'B.Com', batch: '2024', date: '2026-11-22', session: 'AN (14:00 - 17:00)', hallId: 'h1', hallCapacity: 60, enrolledCount: 40, invigilatorId: 'f1' },
  ];
  const faculty = [{ id: 'f1', available: true }, { id: 'f2', available: true }];
  const halls = [{ id: 'h1', capacity: 60, available: true }, { id: 'h2', capacity: 60, available: true }];
  const complete = validateCompleteExamTimetable(sundaySchedule, { halls, faculty });

  assert.equal(complete.isValid, false);
  assert.equal(complete.conflicts.sundayViolations, 2);
  assert.equal(complete.sundayScheduling.valid, false);
  assert.equal(complete.schedule.find((r) => r.examId === 'sun-fn')?.hasSundayViolation, true);
  assert.equal(complete.schedule.find((r) => r.examId === 'sun-an')?.hasSundayViolation, true);
  assert.equal(complete.schedule.find((r) => r.examId === 'mon-an')?.hasSundayViolation, false);
});

