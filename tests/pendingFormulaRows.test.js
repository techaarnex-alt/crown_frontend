import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingFormulaRows } from '../src/components/results/pendingFormulaRows.js';

const meta = { _apiMessage: 'Formula previews', _success: true };
test('Result Entry lists only pending formula rows with usable definitions', () => {
  const row = { pendingAssignment: true, testId: 'cbc', parameterId: 'mcv',
    definition: { name: 'Mean Corpuscular Volume', dependencies: [] } };
  const records = { ...meta, r1: row, r2: null, r3: { ...row, definition: undefined },
    r4: { ...row, pendingAssignment: false } };
  assert.deepEqual(pendingFormulaRows(records), { r1: row });
});

test('empty responses hide the pending assignment section', () => {
  for (const records of [meta, null, undefined, {}]) assert.deepEqual(pendingFormulaRows(records), {});
});
