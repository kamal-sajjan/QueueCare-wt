import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { LiveSyncControl } from '../components/LiveSyncControl';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { apiRequest } from '../services/api';
import { normalizeDate, todayKey } from '../utils/date';

const VISIT_TYPES = [
  'General Consultation',
  'Follow-up',
  'Vaccination',
  'Other'
];

export function PatientDashboardPage() {
  const { user, updateUser } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [clinicStatus, setClinicStatus] = useState({
    accepting_appointments: true
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [doctorId, setDoctorId] = useState('');
  const [visitType, setVisitType] = useState('General Consultation');
  const [appointmentDate, setAppointmentDate] = useState(todayKey());
  const [reason, setReason] = useState('');
  const [booking, setBooking] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const [historyFilter, setHistoryFilter] = useState('All');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfileName(user?.name || '');
    setProfilePhone(user?.phone || '');
  }, [user?.name, user?.phone]);

  const fetchDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setError('');
    }
    try {
      const [appointmentsList, doctorsList, statusData] = await Promise.all([
        apiRequest('/appointments'),
        apiRequest('/doctors'),
        apiRequest('/clinic/status')
      ]);
      setAppointments(Array.isArray(appointmentsList) ? appointmentsList : []);
      setDoctors(Array.isArray(doctorsList) ? doctorsList : []);
      if (statusData) {
        setClinicStatus(statusData);
      }
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Unable to load your data from the database.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sync = useAutoRefresh(fetchDashboard, 15000);

  async function handleBookAppointment(event) {
    event.preventDefault();

    const numericDoctorId = Number(doctorId);
    if (!Number.isInteger(numericDoctorId) || numericDoctorId <= 0) {
      showToast(t('Please select a valid doctor.'), 'error');
      return;
    }

    setBooking(true);
    try {
      const result = await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctor_id: numericDoctorId,
          visit_type: visitType,
          reason: reason.trim() || visitType,
          appointment_date: appointmentDate || todayKey()
        })
      });

      setDoctorId('');
      setVisitType('General Consultation');
      setAppointmentDate(todayKey());
      setReason('');
      showToast(
        `Appointment booked! Token: ${result.token || 'confirmed'}`,
        'success'
      );
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Booking failed.', 'error');
      if (err.status === 403) {
        await sync.refreshNow();
      }
    } finally {
      setBooking(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/appointments/${cancelTarget.id}/cancel`, {
        method: 'PUT'
      });
      showToast(`Appointment ${cancelTarget.token} cancelled.`, 'info');
      setCancelTarget(null);
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Unable to cancel appointment.', 'error');
    } finally {
      setCancelling(false);
    }
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest('/auth/me', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileName.trim(),
          phone: profilePhone.trim()
        })
      });
      updateUser(res.user);
      setEditingProfile(false);
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  const headerSync = (
    <LiveSyncControl
      autoRefresh={sync.autoRefresh}
      onToggleAutoRefresh={sync.toggleAutoRefresh}
      onRefresh={sync.refreshNow}
      lastUpdated={sync.lastUpdated}
      refreshing={sync.refreshing}
    />
  );

  if (loading) {
    return (
      <Layout
        title="Patient Dashboard"
        subtitle="Welcome to your personal clinic portal"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Loading Patient Dashboard...</h2>
          <p>Fetching your appointments from the database.</p>
        </section>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout
        title="Patient Dashboard"
        subtitle="Welcome to your personal clinic portal"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Dashboard Error</h2>
          <p>Unable to load your data from the database.</p>
          <p className="muted">{error}</p>
          <button type="button" className="btn" onClick={sync.refreshNow}>
            Retry
          </button>
        </section>
      </Layout>
    );
  }

  const activeAppointments = appointments.filter(a =>
    ['Waiting', 'In consultation'].includes(a.status)
  );
  const waitingAppointments = appointments.filter(a => a.status === 'Waiting');
  const completedAppointments = appointments.filter(
    a => a.status === 'Completed'
  );
  const availableDoctors = doctors.filter(d => d.availability === 'Available');
  const latestActive = activeAppointments[0] || null;

  const aheadCount =
    latestActive && typeof latestActive.patients_ahead === 'number'
      ? latestActive.patients_ahead
      : 0;
  const waitMinutes =
    latestActive && typeof latestActive.estimated_wait_minutes === 'number'
      ? latestActive.estimated_wait_minutes
      : aheadCount * 10;
  const progressPercent =
    latestActive?.status === 'In consultation'
      ? 100
      : Math.max(15, 100 - aheadCount * 15);

  const filteredHistory =
    historyFilter === 'All'
      ? appointments
      : appointments.filter(a => a.status === historyFilter);

  return (
    <Layout
      title="Patient Dashboard"
      subtitle="Welcome to your personal clinic portal"
      headerExtra={headerSync}
    >
      <div className="cards">
        <div className="card kpi-card navy">
          <small>{t('My Active Visits')}</small>
          <strong>{activeAppointments.length}</strong>
          <div className="kpi-foot">
            {latestActive ? `Active token: ${latestActive.token}` : 'No active visit'}
          </div>
        </div>

        <div className="card kpi-card amber">
          <small>{t('Waiting Visits')}</small>
          <strong>{waitingAppointments.length}</strong>
          <div className="kpi-foot">In clinic queue</div>
        </div>

        <div className="card kpi-card green">
          <small>{t('Completed Visits')}</small>
          <strong>{completedAppointments.length}</strong>
          <div className="kpi-foot">Past consultations</div>
        </div>

        <div className="card kpi-card">
          <small>{t('Estimated Waiting Time')}</small>
          <strong>{latestActive ? `~${waitMinutes}m` : '—'}</strong>
          <div className="kpi-foot">
            {latestActive
              ? `${aheadCount} patient(s) ahead`
              : 'Book a visit for token'}
          </div>
        </div>
      </div>

      <div className="grid2">
        <section className="panel">
          <div className="panel-header">
            <h2>{t('Book an Appointment')}</h2>
            <span
              className={`pill ${clinicStatus.accepting_appointments ? 'done' : 'urgent'}`}
            >
              <span className="pill-dot" aria-hidden="true" />
              {clinicStatus.accepting_appointments
                ? t('Accepting Appointments')
                : t('Appointments Stopped')}
            </span>
          </div>

          {!clinicStatus.accepting_appointments ? (
            <div
              className="notice"
              style={{
                marginTop: 0,
                background: '#fef2f2',
                borderColor: '#fecaca',
                color: '#991b1b'
              }}
            >
              <strong>{t('Appointments Stopped')}</strong>
              <br />
              The clinic has temporarily stopped taking new appointments. Your
              existing running appointments will continue normally.
              {latestActive && (
                <>
                  <br />
                  <br />
                  Your current active token is <b>{latestActive.token}</b> with{' '}
                  <b>{latestActive.doctor_name}</b>.
                </>
              )}
            </div>
          ) : latestActive ? (
            <div className="notice" style={{ marginTop: 0 }}>
              <strong>Active Appointment in Progress ({latestActive.token})</strong>
              <br />
              You currently have an active visit with{' '}
              <b>{latestActive.doctor_name}</b>. Complete or cancel your active
              booking before booking another visit.
            </div>
          ) : (
            <form onSubmit={handleBookAppointment}>
              <div className="field">
                <label htmlFor="bookingDoctor">{t('Select Doctor')}</label>
                <select
                  id="bookingDoctor"
                  required
                  value={doctorId}
                  onChange={e => setDoctorId(e.target.value)}
                >
                  <option value="">{t('Choose a doctor')}</option>
                  {availableDoctors.map(doctor => {
                    const waitCount = Number(doctor.waiting_count || 0);
                    return (
                      <option key={doctor.id} value={doctor.id}>
                        {doctor.name}
                        {doctor.speciality ? ` · ${doctor.speciality}` : ''} (
                        {waitCount} waiting, ~{waitCount * 10}m)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="bookingVisit">{t('Reason for Visit')}</label>
                  <select
                    id="bookingVisit"
                    required
                    value={visitType}
                    onChange={e => setVisitType(e.target.value)}
                  >
                    {VISIT_TYPES.map(type => (
                      <option key={type} value={type}>
                        {t(type)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="bookingDate">{t('Date')}</label>
                  <input
                    id="bookingDate"
                    type="date"
                    required
                    value={appointmentDate}
                    min={todayKey()}
                    onChange={e => setAppointmentDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="bookingReason">
                  Symptoms / Additional Notes (optional)
                </label>
                <input
                  id="bookingReason"
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="E.g. fever since 2 days, routine follow-up..."
                />
              </div>

              <button className="btn" type="submit" disabled={booking}>
                {booking ? 'Booking...' : t('Book Appointment & Get Token')}
              </button>
            </form>
          )}
        </section>

        <section className="panel">
          <h2>{t('My Current Queue Status')}</h2>

          {latestActive ? (
            <div className="card queue-highlight">
              <div className="queue-hero-top">
                <div>
                  <small>{t('Your Queue Token')}</small>
                  <div className="queue-token-big">
                    {latestActive.token || ''}
                  </div>
                </div>
                <StatusPill status={latestActive.status} />
              </div>

              <div className="stepper" aria-label="Queue progress">
                <div className="step-item done">1. Token Issued</div>
                <div
                  className={`step-item ${latestActive.status === 'In consultation' ? 'done' : 'active'}`}
                >
                  2. Waiting in Queue
                </div>
                <div
                  className={`step-item ${latestActive.status === 'In consultation' ? 'active' : ''}`}
                >
                  3. In Consultation
                </div>
              </div>

              <p style={{ margin: '8px 0 4px' }}>
                <b>{t('Doctor')}:</b> {latestActive.doctor_name || ''}
              </p>
              <p style={{ margin: '4px 0' }}>
                <b>{t('Visit Type')}:</b> {t(latestActive.visit_type || '')}
                {latestActive.reason ? ` — ${latestActive.reason}` : ''}
              </p>
              <p style={{ margin: '4px 0' }}>
                <b>{t('Date')}:</b> {normalizeDate(latestActive.appointment_date)}
              </p>

              <div className="queue-stats">
                <div>
                  <span className="queue-number">{aheadCount}</span>
                  <b>{t('Patients Ahead of You')}</b>
                </div>
                <div>
                  <span className="queue-number">
                    {latestActive.status === 'In consultation'
                      ? '0'
                      : `~${waitMinutes}`}
                  </span>
                  <b>
                    {t('Estimated Waiting Time')} ({t('minutes')})
                  </b>
                </div>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {latestActive.status === 'In consultation' && (
                <p>
                  <b>{t('You are currently in consultation.')}</b>
                </p>
              )}

              <p className="muted">
                {t('Waiting time is an estimate and may change.')}
              </p>

              {latestActive.status === 'Waiting' ? (
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => setCancelTarget(latestActive)}
                >
                  {t('Cancel Booking')}
                </button>
              ) : (
                <p className="muted">
                  {t('Cancellation is unavailable once consultation has started.')}
                </p>
              )}
            </div>
          ) : (
            <p className="empty">
              {t(
                'You have no active appointments. Book a visit to get your token.'
              )}
            </p>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 style={{ marginBottom: '2px' }}>{t('My Profile')}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {user?.name} · {user?.email}
              {user?.phone ? ` · ${user.phone}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="btn secondary sm"
            onClick={() => setEditingProfile(prev => !prev)}
          >
            {editingProfile ? t('Cancel') : t('Edit')}
          </button>
        </div>

        {editingProfile && (
          <form onSubmit={handleSaveProfile} style={{ marginTop: '14px' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="profileName">{t('Full Name')}</label>
                <input
                  id="profileName"
                  required
                  value={profileName}
                  onChange={e => setProfileName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="profilePhone">{t('Phone Number')}</label>
                <input
                  id="profilePhone"
                  type="tel"
                  required
                  value={profilePhone}
                  onChange={e => setProfilePhone(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn sm" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : t('Save Profile')}
            </button>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>{t('My Appointment History')}</h2>
          <div className="filter-pills">
            {['All', 'Waiting', 'In consultation', 'Completed', 'Cancelled'].map(
              st => (
                <button
                  key={st}
                  type="button"
                  className={`filter-pill ${historyFilter === st ? 'active' : ''}`}
                  onClick={() => setHistoryFilter(st)}
                >
                  {st === 'All' ? 'All' : t(st)}
                </button>
              )
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('Token')}</th>
                <th>{t('Doctor')}</th>
                <th>{t('Visit Type')}</th>
                <th>{t('Date')}</th>
                <th>{t('Status')}</th>
                <th>{t('Action')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length > 0 ? (
                filteredHistory.map(appointment => (
                  <tr key={appointment.id}>
                    <td>
                      <span className="token-badge">
                        {appointment.token || ''}
                      </span>
                    </td>
                    <td>{appointment.doctor_name || ''}</td>
                    <td>
                      <div>{t(appointment.visit_type || '')}</div>
                      {appointment.reason && (
                        <div className="muted">{appointment.reason}</div>
                      )}
                    </td>
                    <td>{normalizeDate(appointment.appointment_date)}</td>
                    <td>
                      <StatusPill status={appointment.status} />
                    </td>
                    <td>
                      {appointment.status === 'Waiting' ? (
                        <button
                          type="button"
                          className="btn danger sm"
                          onClick={() => setCancelTarget(appointment)}
                        >
                          {t('Cancel')}
                        </button>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    {t('No appointment history available.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="notice">
        If you believe you need urgent medical attention, contact clinic staff
        directly. Do not rely on an online queue token.
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={`Are you sure you want to cancel appointment ${cancelTarget?.token || ''}?`}
        confirmLabel="Cancel Booking"
        busy={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </Layout>
  );
}
