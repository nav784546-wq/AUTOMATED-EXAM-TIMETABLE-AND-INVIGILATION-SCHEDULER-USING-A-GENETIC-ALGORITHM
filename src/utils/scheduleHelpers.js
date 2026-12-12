import { formatExcelDateDDMMYYYY } from './excelTimetableExport.js';
import {
  SUNDAY_HOLIDAY_LABEL,
  formatDashDisplayDate,
  formatDisplayDate,
  getWeekdayName,
  getWeekdayShort,
  isSundayDate,
  parseExamDate,
} from './conflictEvaluator.js';

export const EXAM_SESSIONS = ['FN (09:30 - 12:30)', 'AN (14:00 - 17:00)'];

export function hasExamConflict(item) {
  if (!item || typeof item !== 'object' || item.isHoliday || item.isSunday) return false;
  return Boolean(
    item.hasStudentClash ||
      item.hasInvigilatorConflict ||
      item.hasCapacityIssue ||
      item.hasHallDoubleBooking ||
      item.hasSundayViolation ||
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

export function enumerateDatesInRange(datesOrItems = [], { availableDates = [], startDate = null, endDate = null } = {}) {
  const msValues = [];
  const pushDate = (val) => {
    const parsed = parseExamDate(val);
    if (parsed) msValues.push(parsed.ms);
  };

  for (const entry of datesOrItems || []) {
    pushDate(typeof entry === 'object' && entry !== null ? entry.date || entry.dateIso : entry);
  }
  for (const d of availableDates || []) {
    pushDate(d);
  }
  if (startDate) pushDate(startDate);
  if (endDate) pushDate(endDate);

  if (msValues.length === 0) return [];
  const minMs = Math.min(...msValues);
  const maxMs = Math.max(...msValues);

  const out = [];
  for (let ms = minMs; ms <= maxMs; ms += 86400000) {
    const dt = new Date(ms);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    out.push({
      iso,
      ms,
      isSunday: dt.getUTCDay() === 0,
      dayName: getWeekdayName(iso),
      dayShort: getWeekdayShort(iso),
      displayDot: formatDisplayDate(iso),
      displayDash: formatDashDisplayDate(iso),
    });
  }
  return out;
}

export function enumerateSundayHolidays(datesOrItems = [], options = {}) {
  return enumerateDatesInRange(datesOrItems, options).filter((d) => d.isSunday);
}

export function buildSundayHolidayEntry(isoDate, extra = {}) {
  return {
    examId: `holiday-${isoDate}`,
    id: `holiday-${isoDate}`,
    date: isoDate,
    dateIso: isoDate,
    dateDisplay: formatDashDisplayDate(isoDate),
    dateDisplayDot: formatDisplayDate(isoDate),
    dayName: 'Sunday',
    dayShort: 'Sun',
    subjectCode: '—',
    subjectName: SUNDAY_HOLIDAY_LABEL,
    status: SUNDAY_HOLIDAY_LABEL,
    session: '—',
    sessionDisplay: '—',
    examTime: '—',
    hallNumber: '—',
    invigilatorName: '—',
    department: extra.department || '',
    batch: extra.batch || '',
    section: '—',
    enrolledCount: null,
    hallCapacity: null,
    isHoliday: true,
    isSunday: true,
    ...extra,
  };
}

/**
 * Merges real exam rows with red-highlighted Sunday holiday rows across the
 * effective chronological timetable window, preserving stable sort order by date + session.
 */
export function expandScheduleWithSundayHolidays(
  rows = [],
  { availableDates = [], startDate = null, endDate = null, department = '', batch = '' } = {}
) {
  const realRows = (rows || []).filter((r) => r && !r.isHoliday && !r.isSunday);
  const sundays = enumerateSundayHolidays(realRows, { availableDates, startDate, endDate });
  const holidayEntries = sundays.map((s) =>
    buildSundayHolidayEntry(s.iso, { department, batch })
  );

  const combined = [...realRows, ...holidayEntries];
  combined.sort((a, b) => {
    const pA = parseExamDate(a.dateIso || a.date);
    const pB = parseExamDate(b.dateIso || b.date);
    const isoA = pA ? pA.iso : String(a.dateIso || a.date || '');
    const isoB = pB ? pB.iso : String(b.dateIso || b.date || '');
    if (isoA !== isoB) return isoA.localeCompare(isoB);

    if (Boolean(a.isHoliday) !== Boolean(b.isHoliday)) {
      return a.isHoliday ? 1 : -1;
    }

    const sA = String(a.session || '').startsWith('FN') ? 0 : String(a.session || '').startsWith('AN') ? 1 : 2;
    const sB = String(b.session || '').startsWith('FN') ? 0 : String(b.session || '').startsWith('AN') ? 1 : 2;
    if (sA !== sB) return sA - sB;

    return String(a.department || '').localeCompare(String(b.department || '')) ||
      String(a.subjectCode || a.subjectName || '').localeCompare(String(b.subjectCode || b.subjectName || ''));
  });

  return combined;
}

export { isSundayDate, getWeekdayName, getWeekdayShort, SUNDAY_HOLIDAY_LABEL };
