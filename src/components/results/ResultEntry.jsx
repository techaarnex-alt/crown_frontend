import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { patientName } from '../../utils/helpers';
import ReportList from '../reports/ReportList';
import ResultForm from './ResultForm';
import { api } from '../../api';
import { normalizeReportItems } from '../../utils/reportRows';
import './ResultEntry.css';

function ResultLoader({children}) {
  return <div role="status" className="result-loader">
    <span aria-hidden="true" className="result-loader-spinner" />
    {children}
  </div>;
}

export default function ResultEntry() {
  const { data, finalise, queueStatus, syncWithBackend } = useApp();
  const [search, setSearch] = useState('');
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);

  const patientsById = new Map(data.patients.map((patient) => [patient.id, patient]));
  const pendingReports = data.reports
    .filter((report) => report.status === 'Draft' || report.status === 'Pending')
    .map((report) => {
      const patient = patientsById.get(report.patientId) || report.patientSnapshot;
      return { report, patient, name: patientName(patient) };
    });
  const selected = pendingReports.find(({ report }) => report.id === selectedReportId);
  const backendId = selected?.report.backendId;
  useEffect(() => {
    if (!backendId) return;
    const controller = new AbortController();
    setLoaded(null);
    setLoadError('');
    api.getReport(backendId, controller.signal).then((report) => {
      if (!controller.signal.aborted) setLoaded(report);
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(error.message);
    });
    return () => controller.abort();
  }, [backendId, loadAttempt]);
  const fresh = loaded?._id === backendId ? loaded : null;
  const editableReport = selected && (fresh && (fresh.version >= selected.report.version || selected.report.queueSummary) ? {
    ...selected.report,
    patientSnapshot: fresh.patientSnapshot ?? selected.report.patientSnapshot,
    doctorSnapshot: fresh.doctorSnapshot,
    doctorId: fresh.doctorId,
    doctorPercentage: fresh.doctorSnapshot?.referralPercentage || 0,
    registeredOn: fresh.registeredOn || selected.report.registeredOn,
    collectedOn: fresh.collectedOn || '',
    reportedOn: fresh.reportedOn || '',
    sampleType: fresh.sampleType || selected.report.sampleType,
    fee: fresh.fee,
    discount: fresh.discount,
    paid: fresh.paid,
    paymentMethod: fresh.paymentMethod,
    invoice: fresh.invoice,
    queueSummary: false,
    version: fresh.version,
    bookedServices: fresh.bookedServices ?? selected.report.bookedServices,
    hasCustomItemOrder: fresh.hasCustomItemOrder,
    calculationInputs: fresh.calculationInputs || [],
    tests: normalizeReportItems(fresh.items || []),
  } : selected.report);
  const query = search.trim().toLowerCase();
  const visibleReports = pendingReports.filter(({ report, patient, name }) =>
    [name, report.number, patient?.patientNumber || report.patientId, patient?.mobile]
      .some((value) => String(value ?? '').toLowerCase().includes(query))
  );

  return (
    <div className="page-container result-entry-container">
      <header className="page-head">
        <div>
          <span className="eyebrow">RESULT ENTRY</span>
        </div>
      </header>

      {selected ? (
        <>
          <button type="button" className="result-entry-back" onClick={() => {
            setSelectedReportId(null);
            setLoaded(null);
            setLoadError('');
          }}>
            Back to pending results
          </button>
          {backendId && !fresh ? (loadError ? <div role="alert">
            <p>{loadError}</p>
            <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry report load</button>
          </div> : <ResultLoader>Loading report results…</ResultLoader>) : fresh && !['Draft', 'Pending'].includes(fresh.status)
            ? <p role="status">This report is no longer available for result entry.</p> : <ResultForm
            key={selected.report.id}
            report={editableReport}
            patient={editableReport.patientSnapshot ? {
              ...selected.patient, ...editableReport.patientSnapshot, id: editableReport.patientId
            } : selected.patient}
            onFinalise={finalise}
          />}
        </>
      ) : (
        <section className="panel result-queue" aria-busy={queueStatus === 'loading'}>
          <div className="result-queue-header">
            <h2>Pending results{queueStatus === 'ready' && ` (${pendingReports.length})`}</h2>
            <label>
              Search pending results
              <input
                type="search"
                disabled={queueStatus !== 'ready'}
                placeholder="Patient name, ID, mobile or report number"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
          {queueStatus === 'loading' ? <ResultLoader>Loading pending results…</ResultLoader>
            : queueStatus === 'error' ? <div className="result-loader" role="alert">
              Could not load pending results.
              <button type="button" className="secondary" onClick={() => syncWithBackend('results')}>Retry</button>
            </div> : <ReportList
            reports={visibleReports.map(({ report }) => report)}
            patients={data.patients}
            onResults={(report) => setSelectedReportId(report.id)}
            emptyMessage={pendingReports.length ? 'No pending reports match your search.' : 'No reports waiting for results.'}
          />}
        </section>
      )}
    </div>
  );
}
