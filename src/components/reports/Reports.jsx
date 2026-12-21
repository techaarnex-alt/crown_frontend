import React from 'react';
import { useApp } from '../../context/AppContext';
import { useReportEdit } from './useReportEdit';
import ResultForm from '../results/ResultForm';
import ReportList from './ReportList';
import EditReportModal from './EditReportModal';
import './Reports.css';

export default function Reports() {
  const { finalReports, data, openReport, finalise } = useApp();
  const { editingReport, setEditingReport, editError, onEdit } = useReportEdit();
  const editingPatient = editingReport
    ? data.patients.find(
        (p) => p.id === editingReport.patientId || p.backendId === editingReport.patientId
      )
    : null;

  if (editingReport?.completing) return <div className="page-container result-entry-container">
    <button type="button" className="secondary" onClick={() => setEditingReport(null)}>Back to reports</button>
    <ResultForm key={editingReport.id} report={editingReport} patient={editingPatient || editingReport.patientSnapshot} onFinalise={finalise} />
  </div>;

  return (
    <div className="page-container reports-container">
      <header className="page-head">
        <div>
          <span className="eyebrow">REPORTS</span>
        </div>
      </header>
      <section className="panel reports-panel">
        {editError && <div className="catalogue-error-banner" role="alert">{editError}</div>}
        <ReportList
          reports={finalReports}
          patients={data.patients}
          onOpen={openReport}
          onEdit={onEdit}
        />
      </section>

      {editingReport && (
        <EditReportModal
          report={editingReport}
          patient={editingPatient}
          isOpen={Boolean(editingReport)}
          onClose={() => setEditingReport(null)}
        />
      )}
    </div>
  );
}
