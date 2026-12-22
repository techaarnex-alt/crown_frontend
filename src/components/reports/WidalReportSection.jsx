import React from 'react';
import { WIDAL_ANTIGENS, WIDAL_DILUTIONS } from '../../utils/widalResult';

export default function WidalReportSection({ department, result }) {
  const interpretation = result.interpretation?.toUpperCase() || '—';
  return (
    <section className="widal-report">
      {department && <div className="widal-report-department">{department}</div>}
      <table className="widal-report-table">
        <caption>WIDAL TEST</caption>
        <colgroup>
          <col className="widal-description-column" />
          <col span={WIDAL_DILUTIONS.length} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Test Description</th>
            {WIDAL_DILUTIONS.map(dilution => <th scope="col" key={dilution}>{dilution}</th>)}
          </tr>
        </thead>
        <tbody>
          {WIDAL_ANTIGENS.map(({ key, label }) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {WIDAL_DILUTIONS.map(dilution => (
                <td key={dilution}>
                  <span className="widal-result-symbol">{result.rows[key][dilution] || '—'}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="widal-final-result-row">
        RESULT: {interpretation === 'POSITIVE' ? <strong>{interpretation}</strong> : interpretation}
      </div>
    </section>
  );
}
