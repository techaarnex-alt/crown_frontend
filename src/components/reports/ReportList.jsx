import { isInterpretation } from '../../utils/interpretations';
import React from 'react';
import { patientName } from '../../utils/helpers';
import { LuSquarePen } from 'react-icons/lu';

function investigationNames(tests = []) {
  const rows = tests || [];
  const services = new Set(rows.filter(row => !isInterpretation(row)).map(row => row?.bookedServiceId));
  return rows.map(row => {
    if (!isInterpretation(row)) return typeof row === 'object' ? row?.name : row;
    if (services.has(row.bookedServiceId)) return '';
    services.add(row.bookedServiceId);
    return row.parentPanelName;
  }).filter(Boolean);
}

function formatInvestigations(tests) {
  const names = investigationNames(tests);
  return names.length <= 2 ? names.join(', ') : names.slice(0,2).join(', ') + ', .....';
}

function allInvestigations(tests) {
  return investigationNames(tests).join(', ');
}

export default function ReportList({
  reports,
  patients,
  onOpen,
  onResults,
  onEdit,
  emptyMessage = 'No reports created yet.',
}) {
  return (
    <div className="table-scroll">
      <table className="app-table report-list-table">
        <thead>
          <tr>
            <th>Report no.</th>
            <th>Patient</th>
            <th>Investigations</th>
            <th>Created</th>
            <th>Status</th>
            <th style={{ textAlign: 'center' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {reports.length ? (
            reports.map((report) => {
              const patient = patients.find(
                (item) => item.id === report.patientId
              ) || report.patientSnapshot;
              return (
                <tr key={report.id}>
                  <td className="report-number-cell">
                    <b>{report.number}</b>
                  </td>
                  <td className="report-patient-cell">{patientName(patient) || 'Patient unavailable'}</td>
                  <td>
                    {report.testGroups?.length ? (
                      <small className="group-summary">
                        Groups: {report.testGroups.join(' · ')}
                      </small>
                    ) : null}
                    <span
                      title={allInvestigations(report.tests)}
                      style={{
                        cursor: (report.tests?.length || 0) > 2 ? 'help' : 'inherit',
                      }}
                    >
                      {formatInvestigations(report.tests)}
                    </span>
                  </td>
                  <td className="report-created-cell">{report.createdOn}</td>
                  <td className="report-status-cell">
                    <span className={`status ${report.isPartial ? 'partial' : report.status.toLowerCase()}`}>
                      {report.isPartial ? 'Partial' : report.status}
                    </span>
                  </td>
                  <td className="report-actions-cell">
                    <div className="report-actions">
                      {report.status === 'Final' ? (
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() => onOpen(report)}
                          title="Preview report"
                        >
                          Preview
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() => onResults?.(report)}
                          title="Enter results"
                        >
                          Enter results
                        </button>
                      )}
                      {onEdit && (
                        <button
                          type="button"
                          className="secondary small report-edit-btn"
                          onClick={() => onEdit(report)}
                          title="Edit report details & observed results"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        >
                          <LuSquarePen size={13} />
                          {report.isPartial ? 'Complete results' : 'Edit'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan="6" className="empty">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
