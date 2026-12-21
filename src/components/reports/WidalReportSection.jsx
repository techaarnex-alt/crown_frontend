import React from 'react';
import { WIDAL_ANTIGENS, WIDAL_DILUTIONS } from '../../utils/widalResult';

export default function WidalReportSection({ result }) {
  return <>
    <table className="report-table widal-report-table">
    <colgroup>
      <col className="widal-description-column" />
      {WIDAL_DILUTIONS.map((dilution) => <col className="widal-dilution-column" key={dilution} />)}
    </colgroup>
    <thead><tr><th className="widal-description-cell">Test Description</th>{WIDAL_DILUTIONS.map((dilution) => <th className="widal-dilution-cell" key={dilution}>{dilution}</th>)}</tr></thead>
    <tbody>
      {WIDAL_ANTIGENS.map(({ key, label }) => <tr key={key}>
        <td className="widal-description-cell">{label}</td>{WIDAL_DILUTIONS.map((dilution) => <td className="widal-dilution-cell" key={dilution}><span className="widal-result-symbol">{result.rows[key][dilution] || '—'}</span></td>)}
      </tr>)}
      <tr className="widal-final-result-row"><td colSpan="7"><b>RESULT: {result.interpretation ? result.interpretation.toUpperCase() : '—'}</b></td></tr>
    </tbody>
    </table>
  </>;
}
