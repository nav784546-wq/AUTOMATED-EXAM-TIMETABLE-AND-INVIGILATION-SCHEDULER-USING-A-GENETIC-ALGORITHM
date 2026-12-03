import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterScheduleByDepartmentAndBatch,
  getSubjectsForDepartmentAndBatch,
  resolveItemBatch,
  resolveStudentEnrolledSubjectIds,
  syncStudentsEnrolledSubjects,
} from './batchSubjectSync.js';

const SAMPLE_SUBJECTS = [
  { id: 'sub-bca-24-1', code: 'PY101', name: 'Python', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 50 },
  { id: 'sub-bca-24-2', code: 'C102', name: 'C Programming', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 50 },
  { id: 'sub-bca-24-3', code: 'DB103', name: 'DBMS', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 50 },
  { id: 'sub-bca-25-1', code: 'JV101', name: 'Java', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 55 },
  { id: 'sub-bca-25-2', code: 'DS102', name: 'Data Structures', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 55 },
  { id: 'sub-aids-24-1', code: 'PY101', name: 'Python', department: 'BCA (AI & DS)', batch: '2024', semester: 3, enrolledCount: 60 },
  { id: 'sub-aids-25-1', code: 'AI101', name: 'AI', department: 'BCA (AI & DS)', batch: '2025', semester: 1, enrolledCount: 60 },
];

test('getSubjectsForDepartmentAndBatch strictly separates batches even in the same department', () => {
  const bca2024 = getSubjectsForDepartmentAndBatch(SAMPLE_SUBJECTS, 'BCA', '2024');
  assert.deepEqual(bca2024.map((s) => s.name), ['Python', 'C Programming', 'DBMS']);

  const bca2025 = getSubjectsForDepartmentAndBatch(SAMPLE_SUBJECTS, 'BCA', '2025');
  assert.deepEqual(bca2025.map((s) => s.name), ['Java', 'Data Structures']);

  const aids2024 = getSubjectsForDepartmentAndBatch(SAMPLE_SUBJECTS, 'BCA (AI & DS)', '2024');
  assert.deepEqual(aids2024.map((s) => s.id), ['sub-aids-24-1']);

  assert.deepEqual(getSubjectsForDepartmentAndBatch(SAMPLE_SUBJECTS, '', '2024'), []);
  assert.deepEqual(getSubjectsForDepartmentAndBatch(SAMPLE_SUBJECTS, 'BCA', ''), []);
});

test('resolveStudentEnrolledSubjectIds and syncStudentsEnrolledSubjects auto-assign strictly by student department & batch', () => {
  const students = [
    { id: 'stu-1', regNo: '24BCA001', department: 'BCA', batch: '2024', enrolledSubjectIds: ['sub-bca-25-1'] },
    { id: 'stu-2', regNo: '25BCA001', department: 'BCA', batch: '2025', enrolledSubjectIds: [] },
    { id: 'stu-3', regNo: '24AIDS001', department: 'BCA (AI & DS)', batch: '2024', enrolledSubjectIds: ['sub-aids-24-1'] },
  ];

  assert.deepEqual(
    resolveStudentEnrolledSubjectIds(students[0], SAMPLE_SUBJECTS),
    ['sub-bca-24-1', 'sub-bca-24-2', 'sub-bca-24-3']
  );

  const { updatedStudents, changedStudents } = syncStudentsEnrolledSubjects(students, SAMPLE_SUBJECTS);
  assert.equal(changedStudents.length, 2); // stu-1 and stu-2 updated, stu-3 unchanged
  assert.deepEqual(updatedStudents[0].enrolledSubjectIds, ['sub-bca-24-1', 'sub-bca-24-2', 'sub-bca-24-3']);
  assert.deepEqual(updatedStudents[1].enrolledSubjectIds, ['sub-bca-25-1', 'sub-bca-25-2']);
  assert.deepEqual(updatedStudents[2].enrolledSubjectIds, ['sub-aids-24-1']);
});

test('filterScheduleByDepartmentAndBatch isolates batch timetables and rejects rows missing batch when batch filter is set', () => {
  const schedule = [
    { examId: 'e1', subjectId: 'sub-bca-24-1', department: 'BCA', batch: '2024' },
    { examId: 'e2', subjectId: 'sub-bca-25-1', department: 'BCA', batch: '2025' },
    { examId: 'e3', subjectId: 'sub-aids-24-1', department: 'BCA (AI & DS)' }, // missing batch resolved via subjectId
    { examId: 'e4', subjectId: 'unknown', department: 'BCA' }, // no batch anywhere
  ];

  const subjectById = new Map(SAMPLE_SUBJECTS.map((s) => [s.id, s]));
  assert.equal(resolveItemBatch(schedule[2], subjectById), '2024');
  assert.equal(resolveItemBatch(schedule[3], subjectById), '');

  const bca2024Rows = filterScheduleByDepartmentAndBatch({
    schedule,
    subjects: SAMPLE_SUBJECTS,
    department: 'BCA',
    batch: '2024',
  });
  assert.deepEqual(bca2024Rows.map((r) => r.examId), ['e1']);

  const allDept2024Rows = filterScheduleByDepartmentAndBatch({
    schedule,
    subjects: SAMPLE_SUBJECTS,
    department: 'ALL',
    batch: '2024',
  });
  assert.deepEqual(allDept2024Rows.map((r) => r.examId), ['e1', 'e3']);
});
