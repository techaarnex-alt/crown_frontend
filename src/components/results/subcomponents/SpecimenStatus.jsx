import React from 'react';
import { LuChevronDown, LuCircleCheck, LuTestTubeDiagonal } from 'react-icons/lu';
import './SpecimenStatus.css';
import { sameContext } from '../../../utils/formulaEngine/formulaDependency.js';

export function verifiedSpecimen(context) {
  return Boolean(context?.recordedBy && context.recordedAt && sameContext(context, context));
}

export default function SpecimenStatus({ specimens, pending, open, onReview }) {
  return <div className="specimen-bar">
    <div className="specimen-identifiers">
      <strong><LuTestTubeDiagonal size={16} aria-hidden="true" /> Specimen</strong>
      {specimens.map(({ specimenContext: sample, reportItemId }) =>
        <span key={reportItemId}>{sample.specimenId} · {sample.specimenType}</span>)}
    </div>
    {pending > 0 ? (
      <button type="button" className="secondary small" aria-expanded={open}
        aria-controls="specimen-review" onClick={onReview}>
        {open ? 'Close review' : 'Review specimen and inputs'}
        <span className="specimen-count">{pending}</span>
        <LuChevronDown size={15} aria-hidden="true" />
      </button>
    ) : <span className="specimen-verified"><LuCircleCheck size={15} aria-hidden="true" /> Verified</span>}
  </div>;
}
