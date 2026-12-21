import test from 'node:test';
import assert from 'node:assert/strict';
import { hasReportableResult, usesResultBasedVisibility } from '../src/utils/reportVisibility.js';
import { groupReportRows, planReportPages } from '../src/utils/reportPagination.js';

test('result visibility keeps valid manual and qualitative observations, including zero', () => {
  for (const value of [0, '0', '2.50', 'Negative', 'Non-Reactive', 'Nil']) {
    assert.equal(hasReportableResult({ value }), true, String(value));
  }
});

test('result visibility hides empty, placeholder, and non-finite observations', () => {
  for (const value of ['', '  ', null, undefined, 'NaN', 'Infinity', 'Pending', 'Select result', '—']) {
    assert.equal(hasReportableResult({ value }), false, String(value));
  }
});

test('only current successful calculations are reportable', () => {
  const row = { value: '12.3', formulaSnapshot: { definition: {} }, calculation: { status: 'CALCULATED' } };
  assert.equal(hasReportableResult(row), true);
  assert.equal(hasReportableResult({ ...row, calculation: { status: 'MISSING_INPUT' } }), false);
  assert.equal(hasReportableResult({ ...row, value: '' }), false);
});

test('draft pagination filters report rows without changing the original investigation list', () => {
  const report = {
    status: 'Draft',
    bookedServices: [
      { serviceId: 'a', name: 'Panel A', parameterDefIds: ['a1', 'a2'] },
      { serviceId: 'b', name: 'Panel B', parameterDefIds: ['b1'] },
    ],
    tests: [
      { reportItemId: 'a1', bookedServiceId: 'a', parameterDefId: 'a1', name: 'Zero', value: '0' },
      { reportItemId: 'a2', bookedServiceId: 'a', parameterDefId: 'a2', name: 'Blank', value: ' ' },
      { reportItemId: 'b1', bookedServiceId: 'b', parameterDefId: 'b1', name: 'Failed calculation', value: '4', formulaSnapshot: {}, calculation: { status: 'MISSING_INPUT' } },
    ],
  };
  const sections = groupReportRows(report);
  assert.deepEqual(sections.map((section) => section.rows.map(({ row }) => row.reportItemId)), [['a1']]);
  assert.equal(report.tests.length, 3);
  assert.deepEqual(planReportPages(report).flatMap((page) => page.rows.map(({ row }) => row.reportItemId)), ['a1']);
});

test('finalized reports retain their historical row layout', () => {
  const report = {
    status: 'Final',
    bookedServices: [{ serviceId: 'a', name: 'Panel A', parameterDefIds: ['a1', 'a2'] }],
    tests: [
      { reportItemId: 'a1', bookedServiceId: 'a', parameterDefId: 'a1', name: 'Observed', value: 'Positive' },
      { reportItemId: 'a2', bookedServiceId: 'a', parameterDefId: 'a2', name: 'Historic blank', value: '' },
    ],
  };
  assert.equal(usesResultBasedVisibility(report), false);
  assert.deepEqual(groupReportRows(report)[0].rows.map(({ row }) => row.reportItemId), ['a1', 'a2']);
});
