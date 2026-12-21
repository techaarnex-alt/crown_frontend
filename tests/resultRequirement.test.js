import test from 'node:test';
import assert from 'node:assert/strict';
import { isResultRequired } from '../src/utils/resultRequirement.js';

test('booked optional result fields do not receive native required validation', () => {
  assert.equal(isResultRequired({ optional: true }), false);
  assert.equal(isResultRequired({ optional: true, resultConfig: { required: true } }), false);
});

test('approved optional result configuration overrides an otherwise required row', () => {
  assert.equal(isResultRequired({ optional: false, resultConfig: { required: false } }), false);
  assert.equal(isResultRequired({ optional: false, resultConfig: { required: true } }), true);
  assert.equal(isResultRequired({ optional: false }), true);
});
