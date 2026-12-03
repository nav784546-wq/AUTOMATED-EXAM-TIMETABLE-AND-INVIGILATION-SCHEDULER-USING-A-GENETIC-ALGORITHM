import { formatExcelDateDDMMYYYY } from './excelTimetableExport.js';

export const EXAM_SESSIONS = ['FN (09:30 - 12:30)', 'AN (14:00 - 17:00)'];

export function hasExamConflict(item) {
  if (!item || typeof item !== 'object') return false;
  return Boolean(
    item.hasStudentClash ||
      item.hasInvigilatorConflict ||
      item.hasCapacityIssue ||
      item.hasHallDoubleBooking ||
      item.hasDepartmentDateViolation ||
      item.hasDepartmentGapViolation ||
      item.hasDepartmentIndependenceViolation ||
      item.hasSessionConsistencyViolation
  );
}

export function formatShortDisplayDate(rawDate) {
  const formatted = formatExcelDateDDMMYYYY(rawDate);
  return formatted || String(rawDate || '—');
}
