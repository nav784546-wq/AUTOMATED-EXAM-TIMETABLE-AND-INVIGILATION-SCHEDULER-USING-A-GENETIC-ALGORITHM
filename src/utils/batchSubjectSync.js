/**
 * Pure cohort synchronization and strict batch isolation helpers shared across
 * subject management, student enrollment sync, GA scope filtering, and timetable views.
 */

export function normalizeCohortKey(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function getSubjectsForDepartmentAndBatch(subjects = [], department = '', batch = '') {
  const deptKey = normalizeCohortKey(department);
  const batchKey = normalizeCohortKey(batch);
  if (!deptKey || !batchKey) return [];

  return (subjects || []).filter((sub) => {
    if (!sub || typeof sub !== 'object') return false;
    const subDept = normalizeCohortKey(sub.department);
    const subBatch = normalizeCohortKey(sub.batch);
    if (deptKey !== 'all' && subDept !== deptKey) return false;
    if (batchKey !== 'all' && subBatch !== batchKey) return false;
    return true;
  });
}

export function resolveStudentEnrolledSubjectIds(student, subjects = []) {
  if (!student || typeof student !== 'object') return [];
  const deptKey = normalizeCohortKey(student.department);
  const batchKey = normalizeCohortKey(student.batch);
  if (!deptKey || !batchKey) return [];

  const matched = [];
  const seen = new Set();
  for (const sub of subjects || []) {
    if (!sub || !sub.id) continue;
    if (
      normalizeCohortKey(sub.department) === deptKey &&
      normalizeCohortKey(sub.batch) === batchKey
    ) {
      const sid = String(sub.id).trim();
      if (sid && !seen.has(sid)) {
        seen.add(sid);
        matched.push(sid);
        if (matched.length >= 50) break;
      }
    }
  }
  return matched;
}

function sameIdList(a = [], b = []) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (String(a[i]) !== String(b[i])) return false;
  }
  return true;
}

export function syncStudentsEnrolledSubjects(students = [], subjects = []) {
  const updatedStudents = [];
  const changedStudents = [];

  for (const stu of students || []) {
    if (!stu || typeof stu !== 'object') continue;
    const nextSubjectIds = resolveStudentEnrolledSubjectIds(stu, subjects);
    const currentIds = Array.isArray(stu.enrolledSubjectIds)
      ? stu.enrolledSubjectIds.map((id) => String(id).trim()).filter(Boolean)
      : [];
    if (!sameIdList(currentIds, nextSubjectIds)) {
      const updated = { ...stu, enrolledSubjectIds: nextSubjectIds };
      updatedStudents.push(updated);
      changedStudents.push(updated);
    } else {
      updatedStudents.push(stu);
    }
  }

  return { updatedStudents, changedStudents };
}

export function resolveItemBatch(item, subjectById = null) {
  if (!item || typeof item !== 'object') return '';
  const direct = String(item.batch ?? item.academicYear ?? '').trim();
  if (direct) return direct;
  if (subjectById && item.subjectId) {
    const sub = subjectById.get(item.subjectId);
    if (sub) return String(sub.batch ?? '').trim();
  }
  return '';
}

export function resolveItemDepartment(item, subjectById = null) {
  if (!item || typeof item !== 'object') return '';
  const direct = String(item.department ?? '').trim();
  if (direct) return direct;
  if (subjectById && item.subjectId) {
    const sub = subjectById.get(item.subjectId);
    if (sub) return String(sub.department ?? '').trim();
  }
  return '';
}

export function filterScheduleByDepartmentAndBatch({
  schedule = [],
  subjects = [],
  department = 'ALL',
  batch = 'ALL',
} = {}) {
  const deptKey = normalizeCohortKey(department);
  const batchKey = normalizeCohortKey(batch);
  const subjectById = new Map((subjects || []).map((s) => [s.id, s]));

  return (schedule || []).filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (deptKey && deptKey !== 'all') {
      const itemDept = normalizeCohortKey(resolveItemDepartment(item, subjectById));
      if (itemDept !== deptKey) return false;
    }
    if (batchKey && batchKey !== 'all') {
      const itemBatch = normalizeCohortKey(resolveItemBatch(item, subjectById));
      if (!itemBatch || itemBatch !== batchKey) return false;
    }
    return true;
  });
}
