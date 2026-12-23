import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api';
import { earningsForPeriod, startOfDay } from '../../utils/helpers';
import './Doctors.css';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

function EarningsCells({ doctor, reports, balances }) {
  const id = doctor.backendId || (/^[a-f\d]{24}$/i.test(doctor.id) ? doctor.id : null);
  let amounts;
  if (id) {
    const row = balances?.get(id);
    if (row?.todayPendingPaise == null) {
      return <td colSpan={5} role="status">{balances ? 'Earnings unavailable' : 'Loading earnings…'}</td>;
    }
    amounts = [row.todayPendingPaise, row.monthPendingPaise, row.yearPendingPaise,
      row.pendingPaise, row.earnedPaise].map(value => value / 100);
  } else {
    // Local-only doctors cannot have server settlements.
    const now = new Date();
    const year = now.getFullYear();
    const starts = [startOfDay(now), new Date(year, now.getMonth(), 1), new Date(year, 0, 1), new Date(0)];
    amounts = starts.map(since => earningsForPeriod(reports, doctor.id, since));
    amounts.push(amounts[3]);
  }
  return amounts.map((amount, index) => (
    <td className="doctor-earning" key={index}>{rupees.format(amount)}</td>
  ));
}
export function DoctorRow({ doctor, onSave, onDelete, balances, reports = [] }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (!window.confirm(`Delete ${doctor.name} (${doctor.doctorCode}) from referring doctors? Existing reports and settlement history will be kept.`)) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(doctor);
    } catch (err) {
      setError(err.message || 'Could not delete doctor.');
    } finally {
      setDeleting(false);
    }
  }
  const [draft, setDraft] = useState(doctor);
  useEffect(() => setDraft(doctor), [doctor]);

  const update = (field, value) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const isChanged = [
    'name',
    'specialty',
    'mobile',
    'address',
    'referralPercentage',
  ].some(
    (field) => String(draft[field] ?? '') !== String(doctor[field] ?? '')
  );

  return (
    <tr>
      <td>
        <input
          aria-label={`Name for ${doctor.name}`}
          value={draft.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder="Doctor or clinic name"
        />
        <small>{doctor.doctorCode} · Referring doctor</small>
      </td>
      <td>
        <input
          aria-label={`Specialty for ${doctor.name}`}
          value={draft.specialty}
          onChange={(event) => update('specialty', event.target.value)}
          placeholder="Specialty"
        />
      </td>
      <td>
        <input
          aria-label={`Mobile for ${doctor.name}`}
          value={draft.mobile}
          onChange={(event) => update('mobile', event.target.value)}
          inputMode="numeric"
          placeholder="Mobile number"
        />
      </td>
      <td>
        <input
          aria-label={`Clinic address for ${doctor.name}`}
          value={draft.address}
          onChange={(event) => update('address', event.target.value)}
          placeholder="Clinic / hospital address"
        />
      </td>
      <td>
        <input type="number" min="0" max="100" step="any"
          aria-label={`Referral percentage for ${doctor.name}`}
          value={draft.referralPercentage ?? 0}
          onChange={(event) => update('referralPercentage', event.target.value)} />
      </td>
      <EarningsCells balances={balances} doctor={doctor} reports={reports} />
      <td>
        <button
          type="button"
          className="secondary percentage-save"
          disabled={deleting || !isChanged || draft.referralPercentage === '' ||
            draft.referralPercentage < 0 || draft.referralPercentage > 100}
          onClick={() => onSave(doctor.id, draft)}
        >
          Save
        </button>
        {onDelete && <button type="button" className="secondary doctor-delete"
          aria-label={`Delete ${doctor.name}`} disabled={deleting} onClick={remove}>
          {deleting ? 'Deleting…' : 'Delete'}
        </button>}
        {error && <div role="alert">{error}</div>}
      </td>
    </tr>
  );
}

export default function Doctors({
  doctors: propDoctors,
  onSave: propOnSave,
}) {
  const app = useApp();
  const doctors = propDoctors || app.data.doctors;
  const [balances, setBalances] = useState(null);
  useEffect(() => {
    let active = true;
    api.doctorBalances()
      .then(rows => {
        if (active) setBalances(new Map(rows.map(row => [row._id, row])));
      })
      .catch(() => { if (active) setBalances(new Map()); });
    return () => { active = false; };
  }, [doctors]);
  const onSave = propOnSave || app.updateDoctor;
  const addDoctor = app.addDoctor;

  return (
    <div className="page-container doctors-container">
      <header className="page-head">
        <div>
          <span className="eyebrow">REFERRING DOCTORS</span>
        </div>
      </header>

      <form className="panel catalogue-form doctor-form" onSubmit={addDoctor}>
        <header>
          <div>
            <h2>Add referring doctor</h2>
            <p>
              Save the clinic contact details for future reference.
            </p>
          </div>
        </header>
        <div className="form-grid doctor-add-grid">
          <label>
            Doctor name
            <input
              name="name"
              placeholder="e.g. Dr. A. Sharma"
              required
            />
          </label>
          <label>
            Specialty
            <input
              name="specialty"
              placeholder="e.g. General Medicine"
            />
          </label>
          <label>
            Mobile
            <input
              name="mobile"
              inputMode="numeric"
              placeholder="10-digit mobile number"
            />
          </label>
          <label>
            Referral %
            <input name="referralPercentage" type="number" min="0" max="100"
              step="any" defaultValue="0" required />
          </label>
          <label className="wide">
            Clinic address
            <input
              name="address"
              placeholder="Clinic / hospital address"
            />
          </label>
        </div>
        <button className="doctor-save-button">Save doctor</button>
      </form>

      <section className="panel doctor-directory">
        <header className="doctor-directory-head">
          <div>
            <h2>Saved referring doctors</h2>
            <p>
              Today, Monthly and Yearly show unpaid earnings in IST. Settlements clear the oldest earnings first. Total Earnings includes all payments.
            </p>
          </div>
          <span className="directory-count">{doctors.length} saved</span>
        </header>

        <div className="table-scroll">
          <table className="app-table doctors-table">
            <thead>
              <tr>
                <th>Doctor / organisation</th>
                <th>Specialty</th>
                <th>Mobile</th>
                <th>Clinic address</th>
                <th>Referral %</th>
                <th>Today</th>
                <th>Monthly</th>
                <th>Yearly</th>
                <th>Total Pending</th>
                <th>Total Earnings</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {doctors.length ? (
                doctors.map((doctor) => (
                  <DoctorRow
                    key={doctor.id}
                    doctor={doctor}
                    onDelete={['administrator', 'receptionist'].includes(app.currentUser?.role) ? app.deleteDoctor : undefined}
                    balances={balances}
                    reports={app.data.reports}
                    onSave={onSave}
                  />
                ))
              ) : (
                <tr>
                  <td colSpan="11" className="empty">
                    No referring doctors saved yet. Add a doctor above to see
                    them in this directory.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
