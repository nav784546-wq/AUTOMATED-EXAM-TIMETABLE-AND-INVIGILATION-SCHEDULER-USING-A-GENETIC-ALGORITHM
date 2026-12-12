import test from 'node:test';
import assert from 'node:assert/strict';
import { sortTableRows, toggleSortState } from './tableExport.js';

test('sortTableRows sorts strings, numbers, and nullish values deterministically', () => {
  const rows = [
    { code: 'CS501', capacity: 45, name: 'Compilers' },
    { code: 'CS102', capacity: 120, name: 'Data Structures' },
    { code: 'CS201', capacity: null, name: 'Algorithms' },
    { code: 'CS101', capacity: 60, name: 'Programming' },
  ];

  const byCodeAsc = sortTableRows(rows, { key: 'code', direction: 'asc' });
  assert.deepEqual(
    byCodeAsc.map((r) => r.code),
    ['CS101', 'CS102', 'CS201', 'CS501']
  );

  const byCapDesc = sortTableRows(rows, { key: 'capacity', direction: 'desc' });
  assert.deepEqual(
    byCapDesc.map((r) => r.code),
    ['CS102', 'CS101', 'CS501', 'CS201']
  );
});

test('sortTableRows supports custom accessor functions', () => {
  const rows = [
    { id: '1', first: 'Asha', last: 'Rao' },
    { id: '2', first: 'Vikram', last: 'Anand' },
  ];
  const sorted = sortTableRows(
    rows,
    { key: 'fullName', direction: 'asc' },
    { fullName: (r) => `${r.last} ${r.first}` }
  );
  assert.deepEqual(
    sorted.map((r) => r.id),
    ['2', '1']
  );
});

test('toggleSortState flips direction on same key and resets to asc on new key', () => {
  let state = { key: 'name', direction: 'asc' };
  state = toggleSortState(state, 'name');
  assert.deepEqual(state, { key: 'name', direction: 'desc' });
  state = toggleSortState(state, 'name');
  assert.deepEqual(state, { key: 'name', direction: 'asc' });
  state = toggleSortState(state, 'capacity');
  assert.deepEqual(state, { key: 'capacity', direction: 'asc' });
});
