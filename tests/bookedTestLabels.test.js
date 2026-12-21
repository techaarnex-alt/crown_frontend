import test from 'node:test';
import assert from 'node:assert/strict';
import { bookedTestLabels } from '../src/components/results/bookedTestLabels.js';

test('header uses booked order and each parameter resolves by booking identity', () => {
  const report = {
    bookedServices: [
      { serviceId: 'a', name: 'Complete Blood Count (CBC)' },
      { serviceId: 'b', name: 'Kidney Function Test (KFT)' },
      { serviceId: 'c', name: 'Liver Function Test (LFT)', bookableTestId: 'liver' },
    ],
    tests: [
      { name: 'Shared', bookedServiceId: 'b', category: 'Biochemistry' },
      { name: 'Haemoglobin', bookedServiceId: 'a', category: 'Haematology' },
      { name: 'Shared', bookableTestId: 'liver', category: 'Biochemistry' },
    ],
  };
  const labels = bookedTestLabels(report);
  assert.equal(labels.summary, 'CBC, KFT, LFT');
  assert.deepEqual(report.tests.map(labels.labelFor), ['KFT', 'CBC', 'LFT']);
  assert.equal(labels.labelFor({ category: 'Haematology' }), '');
});

test('legacy labels use panel and catalogue names without listing their child rows', () => {
  const tests = [{ parentPanelName: 'Panel A' }, { parentPanelName: 'Panel A' },
    { bookableTestId: 'b' }, { name: 'Standalone', testType: 'single_parameter' }];
  const labels = bookedTestLabels({ tests }, [{ panels: [{ _id: 'b', name: 'Glucose (FASTING)' }] }]);
  assert.equal(labels.summary, 'Panel A, Glucose (FASTING), Standalone');
});
