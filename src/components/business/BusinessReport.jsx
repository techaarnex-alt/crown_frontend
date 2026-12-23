import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api';
import {
  LuBanknote, LuQrCode, LuCreditCard, LuLandmark, LuWallet, LuBadgeIndianRupee,
  LuArrowRightLeft, LuGlobe, LuFilePenLine, LuEllipsis, LuArrowUpRight,
} from 'react-icons/lu';
import './BusinessReport.css';

const defaultFilters = { datePreset: 'thisMonth', patientName: '', invoiceNumber: '', paymentMode: 'All', paymentStatus: 'All', startDate: '', endDate: '' };
const TABS = [['overview', 'Business Overview'], ['transactions', 'All Transactions'], ['modes', 'Payment Mode Summary'], ['patients', 'Patient-wise Payments'], ['outstanding', 'Outstanding Dues'], ['daily', 'Daily Collections'], ['staff', 'Staff-wise Collections'], ['doctors', 'Doctor-wise Business'], ['tests', 'Test-wise Revenue'], ['adjustments', 'Discounts & Refunds'], ['settlements', 'Settlement History']];
const MODES = ['Cash', 'UPI', 'Card', 'Net Banking', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Online Payment', 'Cheque', 'Other'];
const PRESETS = [['all', 'All dates'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['thisWeek', 'This Week'], ['lastWeek', 'Last Week'], ['thisMonth', 'This Month'], ['lastMonth', 'Last Month'], ['financialYear', 'This Financial Year'], ['custom', 'Custom range']];
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0));
const dateTime = (value) => value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : 'Not Recorded';
const dateOnly = (value) => value ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : 'Not Recorded';
const patientLabel = (patient) => patient ? `${patient.patientNumber || '—'} · ${[patient.title, patient.name].filter(Boolean).join(' ')}` : 'Not Recorded';
const requestId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const settlementDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const settlementTime = new Intl.DateTimeFormat('en-IN', { timeStyle: 'medium', hour12: true, timeZone: 'Asia/Kolkata' });

function SettlementHistory({ revision, refresh }) {
  const [entries, setEntries] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setEntries(null);
    setError('');
    api.doctorSettlements()
      .then(data => { if (active) setEntries(data); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [revision]);

  const choices = new Map();
  for (const entry of entries || []) choices.set(entry.doctorId, entry);
  const visible = entries?.filter(entry => !filter || entry.doctorId === filter);
  const format = value => value == null ? 'Not recorded' : money(value / 100);
  return <section className="panel ip-history">
    <header>
      <h2>Settlement History</h2><button className="secondary" onClick={refresh}>Refresh</button>
      <select aria-label="Filter history by doctor" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All doctors</option>
        {[...choices].map(([id, d]) => <option key={id} value={id}>{d.name || id} {d.doctorCode}</option>)}
      </select>
    </header>
    {error ? <p role="alert">History unavailable. {error}</p>
      : !visible ? <p>Loading history…</p>
      : !visible.length ? <p>No settlements recorded.</p>
      : <div className="table-scroll">
        <table className="app-table" aria-label="Doctor settlement history">
          <thead><tr><th>Date</th><th>Time (IST)</th><th>Doctor</th><th>Type</th><th>Pending before</th>
            <th>Paid now</th><th>Remaining</th><th>Total settled to date</th><th>Recorded by</th></tr></thead>
          <tbody>{visible.map(entry => <tr key={entry._id}>
            <td>{entry.createdAt ? settlementDate.format(new Date(entry.createdAt)) : 'Not recorded'}</td>
            <td>{entry.createdAt ? settlementTime.format(new Date(entry.createdAt)) : 'Not recorded'}</td>
            <td>{entry.name || entry.doctorId}<small>{entry.doctorCode}</small></td>
            <td>{entry.remainingPaise == null ? 'Not recorded' : entry.remainingPaise > 0 ? 'Split' : 'Full'}</td>
            <td>{format(entry.pendingBeforePaise)}</td>
            <td>{format(entry.amountPaise)}</td>
            <td>{format(entry.remainingPaise)}</td>
            <td>{format(entry.settledToDatePaise)}</td>
            <td>{entry.recordedBy || 'Not recorded'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}

function DoctorIP({ canSettle, onSettled }) {
  const dialog = useRef(null);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [amount, setAmount] = useState('');
  const paise = /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : 0;
  const validAmount = selectedDoctor && paise > 0 && paise <= selectedDoctor.pendingPaise;

  async function refresh() {
    setSelectedDoctor(null);
    setBusy('loading');
    setError('');
    setNotice('');
    setRows([]);
    try {
      setRows((await api.doctorBalances()).filter(row => row.isActive !== false));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function settle(row, amountPaise) {
    if (!window.confirm(`Record ${money(amountPaise / 100)} as paid to ${row.name} (${row.doctorCode})?`)) return;
    setBusy(row._id);
    setNotice('');
    try {
      const updated = await api.settleDoctor(row, amountPaise);
      onSettled();
      setRows(current => current.map(item => item._id === updated._id ? updated : item));
      setNotice(`${row.name} settled for ${money(amountPaise / 100)}. Pending ${money(updated.pendingPaise / 100)}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSelectedDoctor(null);
      setBusy('');
    }
  }

  return <>
    <button type="button" className="doctor-ip-open" onClick={() => {
      dialog.current.showModal();
      refresh();
    }}>Doctor IP</button>
    <dialog className="doctor-ip" ref={dialog} aria-labelledby="doctor-ip-title"
      onCancel={event => { if (busy && busy !== 'loading') event.preventDefault(); }}>
      <header>
        <h2 id="doctor-ip-title">Doctor IP</h2>
        <button className="secondary" disabled={!!busy} onClick={refresh}>Refresh</button>
        <button className="secondary" disabled={!!busy && busy !== 'loading'} onClick={() => dialog.current.close()}>Close</button>
      </header>
      <p>Referral earnings across all dates. Settle records a payment already made to the doctor.</p>
      {error && <p role="alert">{error}</p>}
      <div role="status">{busy === 'loading' ? 'Loading balances…' : notice}</div>
      {selectedDoctor && <form className="ip-settlement" onSubmit={event => {
        event.preventDefault();
        if (validAmount && !busy) settle(selectedDoctor, paise);
      }}>
        <label>Settlement amount (₹) for {selectedDoctor.name} ({selectedDoctor.doctorCode})
          <input autoFocus onFocus={event => event.target.select()} inputMode="decimal" placeholder="0.00" value={amount}
            disabled={!!busy} onChange={event => setAmount(event.target.value.trim())} />
        </label>
        <span>{validAmount ? `Remaining ${money((selectedDoctor.pendingPaise - paise) / 100)}`
          : `Enter ₹0.01 to ${money(selectedDoctor.pendingPaise / 100)}`}</span>
        <button disabled={!!busy || !validAmount}>Confirm payment</button>
        <button type="button" className="secondary" disabled={!!busy} onClick={() => setSelectedDoctor(null)}>Cancel</button>
      </form>}
      {!busy && !error && !rows.length && <p>No referring doctors found.</p>}
      {!!rows.length && <div className="table-scroll ip-balances">
        <table className="app-table">
          <thead><tr><th>Doctor</th><th>Earned</th><th>Settled</th><th>Pending</th><th>Last settled</th>{canSettle && <th>Action</th>}</tr></thead>
          <tbody>{rows.map(row => <tr key={row._id}>
            <td>{row.name}<small>{row.doctorCode}</small></td>
            <td>{money(row.earnedPaise / 100)}</td>
            <td>{money(row.settledPaise / 100)}</td>
            <td><strong>{money(row.pendingPaise / 100)}</strong></td>
            <td>{row.lastSettlement ? dateTime(row.lastSettlement) : '—'}</td>
            {canSettle && <td>
              <button disabled={!!busy || !!error || !!selectedDoctor || row.pendingPaise <= 0}
                onClick={() => {
                  setNotice('');
                  setAmount((row.pendingPaise / 100).toFixed(2));
                  setSelectedDoctor(row);
                }}>Settle</button>
            </td>}
          </tr>)}</tbody>
        </table>
      </div>}

    </dialog>
  </>;
}
function HistoryModal({ invoiceId, onClose }) {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { let live = true; api.getPaymentHistory(invoiceId).then((result) => live && setData(result)).catch((err) => live && setError(err.message || 'Could not load payment history.')); return () => { live = false; }; }, [invoiceId]);
  return <div className="business-modal-backdrop" onMouseDown={onClose}><section className="business-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}><header><div><span className="eyebrow">PAYMENT HISTORY</span><h2>{data?.invoice?.invoiceNumber || 'Loading…'}</h2></div><button className="secondary" onClick={onClose}>Close</button></header>{error && <p className="business-error">{error}</p>}{!data && !error && <p className="business-loading">Loading transaction timeline…</p>}{data && <><div className="history-total"><span>Original bill <b>{money(data.invoice.total)}</b></span><span>Net payable <b>{money(data.invoice.netPayable)}</b></span><span>Current balance <b>{money(data.invoice.pending)}</b></span></div><ol className="payment-timeline">{data.timeline.length ? data.timeline.map((entry) => <li className={entry.kind === 'Refund' ? 'refund' : ''} key={entry.id}><div><b>{entry.kind} · {entry.method}</b><small>{dateTime(entry.paidAt)} · Ref: {entry.reference}</small><small>Collected by: {entry.receivedBy?.name || entry.receivedBy?.username || 'Not Recorded'}</small></div><div><b>{entry.kind === 'Refund' ? '-' : '+'}{money(entry.amount)}</b><small>Balance: {money(entry.balanceAfter)}</small></div></li>) : <li className="empty">No payment transaction is recorded for this invoice.</li>}</ol></>}</section></div>;
}

function PaymentModal({ invoice, refund = false, onClose, onSaved }) {
  const [clientRequestId] = useState(requestId);
  const [amount, setAmount] = useState(refund ? invoice.received : invoice.pending); const [method, setMethod] = useState(refund ? 'Other' : 'Cash'); const [reference, setReference] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const submit = async (event) => { event.preventDefault(); setSaving(true); setError(''); try { const payload = { amount: Number(amount), method, reference, clientRequestId }; if (refund) await api.recordRefund(invoice.id, payload); else await api.recordPayment(invoice.id, payload); onSaved(); } catch (err) { setError(err.message || 'Transaction could not be recorded.'); } finally { setSaving(false); } };
  return <div className="business-modal-backdrop" onMouseDown={onClose}><form className="business-modal payment-dialog" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}><header><div><span className="eyebrow">{refund ? 'REFUND' : 'RECEIVE PAYMENT'}</span><h2>{invoice.invoiceNumber}</h2><p>{patientLabel(invoice.patient)}</p></div><button type="button" className="secondary" onClick={onClose}>Close</button></header><div className="payment-dialog-summary"><span>Net payable <b>{money(invoice.netPayable)}</b></span><span>Received <b>{money(invoice.received)}</b></span><span>{refund ? 'Refundable' : 'Pending'} <b>{money(refund ? invoice.received : invoice.pending)}</b></span></div><label>Amount<input required type="number" min="0.01" max={refund ? invoice.received : invoice.pending} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><label>Payment mode<select value={method} onChange={(e) => setMethod(e.target.value)}>{MODES.map((item) => <option key={item}>{item}</option>)}</select></label><label>Transaction / reference ID<input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional reference" /></label>{error && <p className="business-error">{error}</p>}<button disabled={saving}>{saving ? 'Saving…' : refund ? 'Record refund' : 'Record payment'}</button></form></div>;
}

function TransactionTable({ rows, onHistory, page, setPage }) {
  const size = 25;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  return <section className="panel business-table-panel"><h2>Payment transactions ({rows.length})</h2>
  {pages > 1 && <nav className="transaction-pages" aria-label="Transaction pages">
    <button className="secondary small" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
    Page {page} of {pages}
    <button className="secondary small" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
  </nav>}<div className="table-scroll"><table className="app-table"><thead><tr><th>Date & time (IST)</th><th>Invoice</th><th>Patient</th><th>Mode</th><th>Reference</th><th>Amount</th><th>Collected by</th><th /></tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={row.id} className={Math.floor(index / size) + 1 === page ? undefined : "other-transaction-page"}><td>{dateTime(row.paidAt)}</td><td>{row.invoice?.invoiceNumber || 'Not Recorded'}</td><td>{patientLabel(row.invoice?.patientId)}</td><td><span className="business-pill">{row.kind} · {row.method}</span></td><td>{row.reference}</td><td className={row.kind === 'Refund' ? 'amount-negative' : 'amount-positive'}>{row.kind === 'Refund' ? '-' : '+'}{money(row.amount)}</td><td>{row.receivedBy?.name || row.receivedBy?.username || 'Not Recorded'}</td><td><button className="secondary small" onClick={() => onHistory(row.invoice?._id)}>History</button></td></tr>) : <tr><td colSpan="8" className="empty">No transactions match the filters.</td></tr>}</tbody></table></div></section>; }
function InvoiceTable({ rows, onHistory, onRefund }) { return <section className="panel business-table-panel"><h2>Patient-wise payment details</h2><div className="table-scroll"><table className="app-table"><thead><tr><th>Patient</th><th>Invoice</th><th>Tests</th><th>Gross</th><th>Discount</th><th>Received</th><th>Pending</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id}><td><b>{patientLabel(row.patient)}</b><small>{row.patient?.mobile || 'No mobile'}</small></td><td>{row.invoiceNumber}<small>{dateOnly(row.issuedAt)}</small></td><td>{row.tests?.join(', ') || 'Not Recorded'}</td><td>{money(row.total)}</td><td>{money(row.discount)}</td><td>{money(row.received)}</td><td>{money(row.pending)}</td><td><span className={`business-status ${row.status.toLowerCase()}`}>{row.status}</span></td><td><button className="secondary small" onClick={() => onHistory(row.id)}>History</button>{onRefund && row.received > 0 && <button className="secondary small" onClick={() => onRefund(row)}>Refund</button>}</td></tr>) : <tr><td colSpan="9" className="empty">No invoice matches the selected filters.</td></tr>}</tbody></table></div></section>; }
function OutstandingTable({ rows, onHistory, onPay }) { return <section className="panel business-table-panel"><h2>Outstanding dues</h2><div className="table-scroll"><table className="app-table"><thead><tr><th>Patient</th><th>Invoice</th><th>Net payable</th><th>Received</th><th>Due</th><th>Last payment</th><th>Actions</th></tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id}><td>{patientLabel(row.patient)}</td><td>{row.invoiceNumber}</td><td>{money(row.netPayable)}</td><td>{money(row.received)}</td><td className="amount-negative">{money(row.pending)}</td><td>{dateTime(row.lastPaymentAt)}</td><td>{onPay && <button className="small" onClick={() => onPay(row)}>Receive payment</button>}<button className="secondary small" onClick={() => onHistory(row.id)}>History</button></td></tr>) : <tr><td colSpan="7" className="empty">There are no outstanding dues for these filters.</td></tr>}</tbody></table></div></section>; }
function DailyTable({ rows }) { return <section className="panel business-table-panel"><h2>Daily collection register</h2><div className="table-scroll"><table className="app-table"><thead><tr><th>Date</th><th>Transactions</th><th>Received</th><th>Refunds</th><th>Net collection</th></tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.date}><td>{dateOnly(`${row.date}T00:00:00+05:30`)}</td><td>{row.transactions}</td><td>{money(row.received)}</td><td>{money(row.refunds)}</td><td><b>{money(row.net)}</b></td></tr>) : <tr><td colSpan="5" className="empty">No collection is recorded in this period.</td></tr>}</tbody></table></div></section>; }
function SummaryTable({ title, rows, amountKey, countKey }) { return <section className="panel business-table-panel"><h2>{title}</h2><div className="table-scroll"><table className="app-table"><thead><tr><th>Name</th><th>Count</th><th>Amount</th></tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.name}><td>{row.name}</td><td>{row[countKey]}</td><td><b>{money(row[amountKey])}</b></td></tr>) : <tr><td colSpan="3" className="empty">No data is recorded in this period.</td></tr>}</tbody></table></div></section>; }

export default function BusinessReport() {
  const { currentUser } = useApp();
  const [tab, setTab] = useState('overview'); const [filters, setFilters] = useState(defaultFilters); const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [historyId, setHistoryId] = useState(null); const [paymentInvoice, setPaymentInvoice] = useState(null); const [refundInvoice, setRefundInvoice] = useState(null);
  const [revision, setRevision] = useState(0);
  const refreshHistory = () => setRevision(value => value + 1);
  const showHistory = tab === 'settlements';
  const request = useRef(0);
  const [page, setPage] = useState(1);
  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError('');
    try {
      const result = await api.getBusinessReport({ ...filters, includeAllTransactions: true });
      if (id === request.current) {
        setData(result);
        setPage(1);
      }
    } catch (err) {
      if (id === request.current) setError(err.message || 'Business report could not be loaded.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [filters]);
  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => { clearTimeout(timer); request.current++; };
  }, [load]);
  const reset = () => setFilters(defaultFilters);
  const setFilter = (name, value) => setFilters(current => ({
    ...current,
    ...(name === 'datePreset' && { startDate: '', endDate: '' }),
    [name]: value,
  }));
  const canRefund = ['administrator', 'billing'].includes(currentUser?.role);
  const canPay = canRefund || currentUser?.role === 'receptionist';
  const closeTransaction = () => { setPaymentInvoice(null); setRefundInvoice(null); load(); };
  const openRecords = (target, updates = {}) => {
    setFilters(current => ({ ...(updates.datePreset === 'today' ? defaultFilters : current), ...updates }));
    setTab(target);
  };
  const exportReport = excel => download(reportRows(tab, data), tab, excel);
  const overview = data?.overview;
  return <div className="page-container business-container"><header className="page-head business-page-head"><div><span className="eyebrow">FINANCE / BUSINESS REPORTS</span><h1>Business Reports & Payment Management</h1><p>{showHistory ? 'Doctor settlements across all dates. All times are in IST.' : 'Transactions use payment dates. Bills and dues use invoice dates. All times are in IST.'}</p></div><DoctorIP canSettle={canRefund} onSettled={refreshHistory} /></header>{!showHistory && <section className="business-filter-bar panel"><label>Date range<select value={filters.datePreset} onChange={(e) => setFilter('datePreset', e.target.value)}>{PRESETS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>{filters.datePreset === 'custom' && <><label>From<input type="date" value={filters.startDate} onChange={(e) => setFilter('startDate', e.target.value)} /></label><label>To<input type="date" value={filters.endDate} onChange={(e) => setFilter('endDate', e.target.value)} /></label></>}<label>Patient<input value={filters.patientName} placeholder="Name, ID or mobile" onChange={(e) => setFilter('patientName', e.target.value)} /></label><label>Invoice<input value={filters.invoiceNumber} placeholder="Invoice number" onChange={(e) => setFilter('invoiceNumber', e.target.value)} /></label><label>Mode<select value={filters.paymentMode} onChange={(e) => setFilter('paymentMode', e.target.value)}><option>All</option>{MODES.map((item) => <option key={item}>{item}</option>)}</select></label><label>Status<select value={filters.paymentStatus} onChange={(e) => setFilter('paymentStatus', e.target.value)}><option>All</option><option>Paid</option><option>Partially Paid</option><option>Unpaid</option><option>Refunded</option></select></label><div className="business-filter-actions"><button className="secondary" onClick={reset}>Clear</button><button className="secondary" onClick={load}>Refresh</button><button className="secondary" disabled={!data || loading || !!error} onClick={() => exportReport(false)}>CSV</button><button className="secondary" disabled={!data || loading || !!error} onClick={() => exportReport(true)}>Excel</button><button onClick={() => window.print()}>Print / PDF</button></div></section>}<nav className="business-tabs">{TABS.map(([id, label]) => <button type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)} key={id}>{label}</button>)}</nav>{showHistory ? <SettlementHistory revision={revision} refresh={refreshHistory} /> : <>{loading && <section className="panel business-loading">Loading financial records…</section>}{error && <section className="panel business-error">{error}</section>}{!loading && !error && data && <>{tab === 'overview' && <Overview overview={overview} data={data} onOpen={openRecords} />}{tab === 'transactions' && <TransactionTable page={page} setPage={setPage} rows={data.transactions.rows} onHistory={setHistoryId} />}{tab === 'modes' && <PaymentModes rows={data.paymentModes} selected={filters.paymentMode} onOpen={openRecords} />}{tab === 'patients' && <InvoiceTable
        rows={data.invoices}
        onHistory={setHistoryId}
        // onRefund={canRefund ? setRefundInvoice : null}
      />}{tab === 'outstanding' && <OutstandingTable rows={data.outstanding} onHistory={setHistoryId} onPay={canPay ? setPaymentInvoice : null} />}{tab === 'daily' && <DailyTable rows={data.dailyCollections} />}{tab === 'staff' && <SummaryTable title="Staff-wise collections" rows={data.charts.staffCollections} amountKey="amount" countKey="count" />}{tab === 'doctors' && <SummaryTable title="Doctor-wise business" rows={data.charts.doctorRevenue} amountKey="amount" countKey="invoices" />}{tab === 'tests' && <SummaryTable title="Test-wise revenue" rows={data.charts.testRevenue} amountKey="amount" countKey="count" />}{tab === 'adjustments' && <section className="panel business-adjustments"><h2>Discounts & Refunds</h2><div className="business-adjustment-cards"><span>Discount given <b>{money(overview.totalDiscount)}</b></span><span>Refunds issued <b>{money(overview.totalRefund)}</b></span></div><InvoiceTable rows={data.invoices.filter((row) => row.discount > 0 || row.refunded > 0)} onHistory={setHistoryId} onRefund={canRefund ? setRefundInvoice : null} /></section>}</>}</>}{historyId && <HistoryModal invoiceId={historyId} onClose={() => setHistoryId(null)} />}{paymentInvoice && <PaymentModal invoice={paymentInvoice} onClose={() => setPaymentInvoice(null)} onSaved={closeTransaction} />}{refundInvoice && <PaymentModal invoice={refundInvoice} refund onClose={() => setRefundInvoice(null)} onSaved={closeTransaction} />}</div>;
}

function Overview({ overview, data, onOpen }) { const cards = [['Today’s total billing', overview.todayBilling, 'patients', { datePreset: 'today' }], ['Today’s received payment', overview.todayReceived, 'transactions', { datePreset: 'today' }], ['Today’s pending payment', overview.todayPending, 'outstanding', { datePreset: 'today' }], ['Total revenue', overview.totalReceived, 'transactions', {}], ['Total outstanding dues', overview.totalOutstanding, 'outstanding', {}], ['Total discount given', overview.totalDiscount, 'adjustments', {}], ['Total refund amount', overview.totalRefund, 'adjustments', {}], ['Total patients', overview.totalPatients, 'patients', {}, true], ['Fully paid bills', overview.fullyPaidBills, 'patients', { paymentStatus: 'Paid' }, true], ['Partially paid bills', overview.partiallyPaidBills, 'patients', { paymentStatus: 'Partially Paid' }, true], ['Unpaid bills', overview.unpaidBills, 'patients', { paymentStatus: 'Unpaid' }, true], ['Refunded bills', overview.refundedBills, 'patients', { paymentStatus: 'Refunded' }, true]]; const highest = Math.max(...data.charts.revenueTrend.map((row) => row.received), 1); return <><section className="business-metrics-grid">{cards.map(([label, value, target, filters, count]) => <button type="button" className="business-metric-card" onClick={() => onOpen(target, filters)} key={label}><span>{label}</span><b>{count ? value : money(value)}</b><small>View records →</small></button>)}</section><section className="business-grid-two"><article className="panel business-chart"><h2>Collection trend</h2>{data.charts.revenueTrend.length ? data.charts.revenueTrend.map((row) => <div className="business-bar-row" key={row.date}><span>{dateOnly(`${row.date}T00:00:00+05:30`)}</span><i><em style={{ width: `${Math.max(3, row.received / highest * 100)}%` }} /></i><b>{money(row.received)}</b></div>) : <p className="empty">No collection in this period.</p>}</article><article className="panel business-chart"><h2>Payment mode distribution</h2>{data.paymentModes.length ? data.paymentModes.map((row) => <div className="business-mode-row" key={row.method}><span>{row.method}<small>{row.count} transaction{row.count === 1 ? '' : 's'}</small></span><b>{money(row.amount)}</b></div>) : <p className="empty">No successful payment was recorded.</p>}</article></section></>; }

function reportRows(tab, data) {
  const invoices = rows => [
    ['Invoice', 'Patient', 'Gross bill', 'Discount', 'Net payable', 'Received', 'Refunded', 'Pending', 'Status'],
    ...rows.map(r => [r.invoiceNumber, patientLabel(r.patient), r.total, r.discount, r.netPayable, r.received, r.refunded, r.pending, r.status]),
  ];
  switch (tab) {
    case 'transactions':
      return [
        ['Date (IST)', 'Invoice', 'Patient', 'Type', 'Mode', 'Reference', 'Amount', 'Collected by'],
        ...data.transactions.rows.map(r => [dateTime(r.paidAt), r.invoice?.invoiceNumber, patientLabel(r.invoice?.patientId),
          r.kind, r.method, r.reference, r.kind === 'Refund' ? -r.amount : r.amount, r.receivedBy?.name || r.receivedBy?.username]),
      ];
    case 'patients': return invoices(data.invoices);
    case 'outstanding': return invoices(data.outstanding);
    case 'adjustments': return invoices(data.invoices.filter(r => r.discount > 0 || r.refunded > 0));
    case 'daily': return [['Date', 'Transactions', 'Received', 'Refunds', 'Net'],
      ...data.dailyCollections.map(r => [r.date, r.transactions, r.received, r.refunds, r.net])];
    case 'modes': return [['Mode', 'Payments', 'Received'], ...data.paymentModes.map(r => [r.method, r.count, r.amount])];
    case 'doctors': return [['Doctor', 'Invoices', 'Amount'], ...data.charts.doctorRevenue.map(r => [r.name, r.invoices, r.amount])];
    case 'tests': return [['Test', 'Count', 'Amount'], ...data.charts.testRevenue.map(r => [r.name, r.count, r.amount])];
    case 'staff': return [['Staff', 'Payments', 'Received'], ...data.charts.staffCollections.map(r => [r.name, r.count, r.amount])];
    default: return [['Metric', 'Value'], ...Object.entries(data.overview)];
  }
}

function download(rows, tab, excel) {
  const csvCell = value => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const xmlCell = value => {
    const text = String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return '<Cell><Data ss:Type="' + (typeof value === 'number' ? 'Number' : 'String') + '">' + text + '</Data></Cell>';
  };
  const content = excel
    ? '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="Business Report"><Table>' +
      rows.map(row => '<Row>' + row.map(xmlCell).join('') + '</Row>').join('') +
      '</Table></Worksheet></Workbook>'
    : '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: excel ? 'application/vnd.ms-excel' : 'text/csv;charset=utf-8' }));
  link.download = 'CrownPathology-' + tab + (excel ? '.xml' : '.csv');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const modeIcons = {
  Cash: LuBanknote, UPI: LuQrCode, Card: LuCreditCard, 'Net Banking': LuLandmark,
  'Debit Card': LuWallet, 'Credit Card': LuBadgeIndianRupee, 'Bank Transfer': LuArrowRightLeft,
  'Online Payment': LuGlobe, Cheque: LuFilePenLine, Other: LuEllipsis,
};
const paymentCount = n => n + (n === 1 ? ' payment' : ' payments');

function PaymentModes({ rows, selected, onOpen }) {
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const modes = selected === 'All' ? MODES : [selected];
  return (
    <section className="payment-modes" aria-label="Payment mode summary">
      <div className="mode-summary">
        <div>
          <h2>Payments by mode</h2>
          <span>Share of collections before refunds</span>
        </div>
        <div>
          <strong>{money(total)}</strong>
          <span>{paymentCount(count)}</span>
        </div>
      </div>
      <div className="business-mode-grid">
        {modes.map(method => {
          const { amount = 0, count = 0 } = rows.find(row => row.method === method) || {};
          const share = total ? 100 * amount / total : 0;
          const Icon = modeIcons[method];
          return (
            <button key={method} type="button" className="mode-card"
              disabled={!count} title={count ? 'View transactions for ' + method : undefined}
              onClick={() => onOpen('transactions', { paymentMode: method })}>
              <span className="mode-name">
                <span className="mode-icon"><Icon size={18} aria-hidden="true" /></span>
                {method}
                {!!count && <LuArrowUpRight className="mode-link" aria-hidden="true" />}
              </span>
              <strong>{money(amount)}</strong>
              <span className="mode-detail">
                {paymentCount(count)}
                <b>{share > 0 && share < 0.1 ? '<0.1' : Number(share.toFixed(1))}%</b>
              </span>
              <span className="mode-track" aria-hidden="true"><span style={{ width: share + '%' }} /></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
