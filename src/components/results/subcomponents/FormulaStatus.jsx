import React from 'react';
import { verifiedSpecimen } from './SpecimenStatus';

export default function FormulaStatus({ test, calculation, onReviewSpecimen }) {
  if (test.resultConfig?.control === 'calculated' && !test.formulaSnapshot) {
    return <small className="mt-1 block text-xs">This draft is missing its approved formula snapshot.</small>;
  }
  if (!calculation?.message) return null;
  const missingSpecimen = calculation.message.startsWith('Record the verified specimen for this output');
  const needsSpecimenReview =
    (!verifiedSpecimen(test.specimenContext) && calculation.message.includes('specimen')) ||
    calculation.message.startsWith('Incompatible specimen') ||
    calculation.status === 'AMBIGUOUS_INPUT';

  if (!needsSpecimenReview) return <div className="mt-1 text-xs"><p>{calculation.message}</p></div>;

  return <div className="formula-review-actions">
    <button type="button" className="secondary small" aria-label="Review specimen details" onClick={onReviewSpecimen}>
      Review specimen
    </button>
    <details>
      <summary>Details</summary>
      <p>{missingSpecimen ? 'Verified specimen details are required to calculate this result.' : calculation.message}</p>
    </details>
  </div>;
}
