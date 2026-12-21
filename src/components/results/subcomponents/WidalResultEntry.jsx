import React from 'react';
import {
  WIDAL_ANTIGENS,
  WIDAL_DILUTIONS,
  isCompleteWidalResult,
} from '../../../utils/widalResult';

export default function WidalResultEntry({ group, result, onChange }) {
  const setDilution = (antigen, dilution, value) => onChange({
    ...result,
    rows: {
      ...result.rows,
      [antigen]: { ...result.rows[antigen], [dilution]: value },
    },
  });
  const setInterpretation = (interpretation) => onChange({ ...result, interpretation });

  return <section className="widal-entry" aria-labelledby={`widal-entry-${group.key}`}>
    <h3 className="widal-entry-heading" id={`widal-entry-${group.key}`}>Widal Test</h3>
    <div className="widal-entry-scroll">
      <table className="widal-entry-table">
        <thead><tr><th>Test Description</th>{WIDAL_DILUTIONS.map((dilution) => <th key={dilution}>{dilution}</th>)}</tr></thead>
        <tbody>{WIDAL_ANTIGENS.map(({ key, label }) => <tr key={key}>
          <th scope="row">{label}</th>
          {WIDAL_DILUTIONS.map((dilution) => <td key={dilution}>
            <select
              aria-label={`${label} at ${dilution}`}
              value={result.rows[key][dilution]}
              onChange={(event) => setDilution(key, dilution, event.target.value)}
            >
              <option value="">Select</option>
              <option value="+">+ (Reactive)</option>
              <option value="−">− (Non-Reactive)</option>
            </select>
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <label className="widal-final-result">RESULT
      <select aria-label="Widal final result" value={result.interpretation} onChange={(event) => setInterpretation(event.target.value)}>
        <option value="">Select</option>
        <option value="Positive">Positive</option>
        <option value="Negative">Negative</option>
        <option value="Inconclusive">Inconclusive</option>
      </select>
    </label>
    {!isCompleteWidalResult(result) && <p className="widal-entry-note">All 24 dilutions and the final result are required before finalisation. Drafts may remain incomplete.</p>}
  </section>;
}
