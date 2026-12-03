import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COHORT_FILTER_STORAGE_KEY,
  DEFAULT_COHORT_FILTER,
  clearCohortFilter,
  computeCohortSubjectStats,
  loadCohortFilter,
  normalizePersistedCohortFilter,
  saveCohortFilter,
} from './cohortFilterStorage.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, val) {
      store.set(key, String(val));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test('normalizePersistedCohortFilter validates options case-insensitively and falls back safely', () => {
  const depts = ['BCA', 'BCA (AI & DS)'];
  const batches = ['2024', '2025'];

  assert.deepEqual(
    normalizePersistedCohortFilter({ department: 'bca', batch: '2024' }, depts, batches),
    { department: 'BCA', batch: '2024' }
  );

  assert.deepEqual(
    normalizePersistedCohortFilter({ department: 'DeletedDept', batch: '2025' }, depts, batches),
    { department: 'ALL', batch: '2025' }
  );

  assert.deepEqual(normalizePersistedCohortFilter(null, depts, batches), DEFAULT_COHORT_FILTER);
});

test('saveCohortFilter, loadCohortFilter, and clearCohortFilter persist state reliably', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadCohortFilter(storage), DEFAULT_COHORT_FILTER);

  saveCohortFilter({ department: 'BCA (AI & DS)', batch: '2025' }, storage);
  assert.deepEqual(
    loadCohortFilter(storage, ['BCA', 'BCA (AI & DS)'], ['2024', '2025']),
    { department: 'BCA (AI & DS)', batch: '2025' }
  );

  clearCohortFilter(storage);
  assert.deepEqual(loadCohortFilter(storage), DEFAULT_COHORT_FILTER);

  // Corrupted JSON does not throw
  const corruptStorage = createMemoryStorage({
    [COHORT_FILTER_STORAGE_KEY]: '{invalid-json',
  });
  assert.deepEqual(loadCohortFilter(corruptStorage), DEFAULT_COHORT_FILTER);
});

test('computeCohortSubjectStats filters subjects strictly by department and batch', () => {
  const subjects = [
    { id: '1', code: 'PY101', name: 'Python', department: 'BCA', batch: '2024' },
    { id: '2', code: 'JV101', name: 'Java', department: 'BCA', batch: '2025' },
    { id: '3', code: 'ML201', name: 'ML', department: 'BCA (AI & DS)', batch: '2024' },
  ];

  const allStats = computeCohortSubjectStats(subjects, 'ALL', 'ALL');
  assert.equal(allStats.isFiltered, false);
  assert.equal(allStats.matchingCount, 3);
  assert.equal(allStats.totalCount, 3);

  const bca24 = computeCohortSubjectStats(subjects, 'BCA', '2024');
  assert.equal(bca24.isFiltered, true);
  assert.equal(bca24.matchingCount, 1);
  assert.equal(bca24.matchingSubjects[0].code, 'PY101');
  assert.equal(bca24.scopeLabel, 'BCA · Batch 2024');

  const batch24Only = computeCohortSubjectStats(subjects, 'ALL', '2024');
  assert.equal(batch24Only.matchingCount, 2);
  assert.deepEqual(
    batch24Only.matchingSubjects.map((s) => s.code),
    ['PY101', 'ML201']
  );
});
