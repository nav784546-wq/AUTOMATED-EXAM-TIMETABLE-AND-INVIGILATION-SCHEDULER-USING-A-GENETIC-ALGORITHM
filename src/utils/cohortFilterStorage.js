import { getSubjectsForDepartmentAndBatch, normalizeCohortKey } from './batchSubjectSync.js';

export const COHORT_FILTER_STORAGE_KEY = 'examgrid_active_cohort_filter_v1';

export const DEFAULT_COHORT_FILTER = Object.freeze({
  department: 'ALL',
  batch: 'ALL',
});

function matchOption(rawValue, options = []) {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return 'ALL';
  if (!Array.isArray(options) || options.length === 0) return trimmed;
  const targetKey = normalizeCohortKey(trimmed);
  const found = options.find((opt) => normalizeCohortKey(opt) === targetKey);
  return found || 'ALL';
}

export function normalizePersistedCohortFilter(
  raw,
  availableDepartments = [],
  availableBatches = []
) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_COHORT_FILTER };
  }
  return {
    department: matchOption(raw.department, availableDepartments),
    batch: matchOption(raw.batch, availableBatches),
  };
}

export function loadCohortFilter(
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  availableDepartments = [],
  availableBatches = []
) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_COHORT_FILTER };
  }
  try {
    const rawText = storage.getItem(COHORT_FILTER_STORAGE_KEY);
    if (!rawText) return { ...DEFAULT_COHORT_FILTER };
    const parsed = JSON.parse(rawText);
    return normalizePersistedCohortFilter(parsed, availableDepartments, availableBatches);
  } catch {
    return { ...DEFAULT_COHORT_FILTER };
  }
}

export function saveCohortFilter(
  filter,
  storage = typeof window !== 'undefined' ? window.localStorage : null
) {
  const normalized = normalizePersistedCohortFilter(filter);
  if (!storage || typeof storage.setItem !== 'function') {
    return normalized;
  }
  try {
    storage.setItem(COHORT_FILTER_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return normalized;
}

export function clearCohortFilter(
  storage = typeof window !== 'undefined' ? window.localStorage : null
) {
  return saveCohortFilter(DEFAULT_COHORT_FILTER, storage);
}

export function computeCohortSubjectStats(subjects = [], department = 'ALL', batch = 'ALL') {
  const list = Array.isArray(subjects) ? subjects : [];
  const dept = String(department || 'ALL').trim() || 'ALL';
  const yr = String(batch || 'ALL').trim() || 'ALL';
  const isFiltered = dept !== 'ALL' || yr !== 'ALL';
  const matchingSubjects = isFiltered
    ? getSubjectsForDepartmentAndBatch(list, dept, yr)
    : list;

  const parts = [];
  if (dept !== 'ALL') parts.push(dept);
  if (yr !== 'ALL') parts.push(`Batch ${yr}`);

  return {
    matchingSubjects,
    matchingCount: matchingSubjects.length,
    totalCount: list.length,
    isFiltered,
    scopeLabel: parts.length > 0 ? parts.join(' · ') : 'All Departments & Batches',
  };
}
