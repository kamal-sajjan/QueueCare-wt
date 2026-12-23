import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { LiveSyncControl } from '../components/LiveSyncControl';
import { ClinicBookingToggle } from '../components/ClinicBookingToggle';
import { useLanguage } from '../context/LanguageContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { apiRequest } from '../services/api';
import { normalizeDate, todayKey } from '../utils/date';

export function AdminDashboardPage() {
  const { t } = useLanguage();
  const [data, setData] = useState({
    appointments: [],
    doctors: [],
    patients: [],
    clinicStatus: { accepting_appointments: true, updated_by: null }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setError('');
    }
    try {
      const [appointments, doctors, patients, clinicStatus] = await Promise.all([
        apiRequest('/appointments'),
        apiRequest('/doctors'),
        apiRequest('/patients'),
        apiRequest('/clinic/status')
      ]);
      setData({
        appointments: Array.isArray(appointments) ? appointments : [],
        doctors: Array.isArray(doctors) ? doctors : [],
        patients: Array.isArray(patients) ? patients : [],
        clinicStatus: clinicStatus || { accepting_appointments: true }
      });
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Unable to load dashboard data from database.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sync = useAutoRefresh(fetchDashboard, 15000);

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
        title="Admin Dashboard"
        subtitle="Overview of clinic operations"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Loading Dashboard...</h2>
          <p>Fetching live data from database.</p>
        </section>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout
        title="Admin Dashboard"
        subtitle="Overview of clinic operations"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Dashboard Error</h2>
          <p>Unable to load dashboard data from database.</p>
          <p className="muted">{error}</p>
          <button type="button" className="btn" onClick={sync.refreshNow}>
            Retry
          </button>
        </section>
      </Layout>
    );
  }

  const today = todayKey();
  const todaysAppointments = data.appointments.filter(
    appointment =>
      normalizeDate(appointment.appointment_date || appointment.created_at) ===
      today
  );

  const countByStatus = status =>
    todaysAppointments.filter(
      a => String(a.status || '').trim().toLowerCase() === status
    ).length;

  const waiting = countByStatus('waiting');
  const consulting = countByStatus('in consultation');
  const completed = countByStatus('completed');
  const cancelled = countByStatus('cancelled');
  const activeToday = waiting + consulting;
  const nonCancelledToday = Math.max(1, waiting + consulting + completed);
  const completionRate = Math.round((completed / nonCancelledToday) * 100);

  const availableDoctors = data.doctors.filter(
    d => d.availability === 'Available'
  ).length;

  const patientMap = new Map(
    data.patients.map(p => [String(p.id), p.name || 'Unknown Patient'])
  );

  const recentAppointments = [...data.appointments]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, 6);

  const maxDoctorLoad = Math.max(
    1,
    ...data.doctors.map(
      d => Number(d.waiting_count || 0) + Number(d.consulting_count || 0)
    )
  );

  return (
    <Layout
      title="Admin Dashboard"
      subtitle="Overview of clinic operations"
      headerExtra={headerSync}
    >
      <ClinicBookingToggle
        acceptingAppointments={data.clinicStatus.accepting_appointments}
        updatedBy={data.clinicStatus.updated_by}
        onStatusChanged={next =>
          setData(prev => ({ ...prev, clinicStatus: next }))
        }
      />

      <div className="cards">
        <div className="card kpi-card navy">
          <small>{t('Total Patients')}</small>
          <strong>{data.patients.length}</strong>
          <div className="kpi-foot">Registered in clinic directory</div>
        </div>

        <div className="card kpi-card amber">
          <small>{t('Waiting Patients')}</small>
          <strong>{waiting}</strong>
          <div className="kpi-foot">{consulting} in consultation right now</div>
        </div>

        <div className="card kpi-card green">
          <small>{t('Doctors Available')}</small>
          <strong>
            {availableDoctors} / {data.doctors.length}
          </strong>
          <div className="kpi-foot">Ready for walk-ins & bookings</div>
        </div>

        <div className="card kpi-card">
          <small>{t('Completed Visits')}</small>
          <strong>{completed}</strong>
          <div className="kpi-foot">
            {todaysAppointments.length > 0
              ? `${completionRate}% of today's active visits`
              : 'No visits recorded today'}
          </div>
        </div>
      </div>

      <div className="grid2">
        <section className="panel">
          <h2>{t('Quick Actions')}</h2>
          <div className="action-grid">
            <Link className="action-tile" to="/queue">
              <strong>{t('Manage Queue')}</strong>
              <span>Call next patient & toggle urgent</span>
            </Link>
            <Link className="action-tile" to="/patients">
              <strong>{t('Register Patient')}</strong>
              <span>Walk-in & returning token pass</span>
            </Link>
            <Link className="action-tile" to="/doctors">
              <strong>{t('Manage Doctors')}</strong>
              <span>Availability & staff roster</span>
            </Link>
            <Link className="action-tile" to="/display">
              <strong>{t('Waiting Display')}</strong>
              <span>Public live token TV screen</span>
            </Link>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>{t("Today's Summary")}</h2>
            <span className="pill consult">
              {activeToday} active · {todaysAppointments.length} total today
            </span>
          </div>

          <div className="bar-row">
            <div className="bar-label">
              <span>{t('Waiting')}</span>
              <strong className="tabular">{waiting}</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill amber"
                style={{
                  width: `${Math.round((waiting / Math.max(1, todaysAppointments.length)) * 100)}%`
                }}
              />
            </div>
          </div>

          <div className="bar-row">
            <div className="bar-label">
              <span>{t('In consultation')}</span>
              <strong className="tabular">{consulting}</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill blue"
                style={{
                  width: `${Math.round((consulting / Math.max(1, todaysAppointments.length)) * 100)}%`
                }}
              />
            </div>
          </div>

          <div className="bar-row">
            <div className="bar-label">
              <span>{t('Completed')}</span>
              <strong className="tabular">{completed}</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round((completed / Math.max(1, todaysAppointments.length)) * 100)}%`
                }}
              />
            </div>
          </div>

          {cancelled > 0 && (
            <div className="muted" style={{ marginTop: '8px' }}>
              {t('Cancelled')}: {cancelled}
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2>Doctor Queue Load (Today)</h2>
          <Link to="/queue" className="btn secondary sm">
            Open Live Queue →
          </Link>
        </div>

        <div className="doctor-list">
          {data.doctors.map(doctor => {
            const docWaiting = Number(doctor.waiting_count || 0);
            const docServing = doctor.current_token;
            const loadPct = Math.round(
              ((docWaiting + Number(doctor.consulting_count || 0)) /
                maxDoctorLoad) *
                100
            );
            return (
              <div
                className="card"
                key={doctor.id}
                style={{ marginBottom: 0, padding: '16px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '8px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{doctor.name}</div>
                    <div className="muted">{doctor.speciality}</div>
                  </div>
                  <StatusPill status={doctor.availability} />
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: '12px',
                    fontSize: '12px'
                  }}
                >
                  <span>
                    Serving:{' '}
                    <b>{docServing || '—'}</b>
                  </span>
                  <span>
                    Waiting: <b>{docWaiting}</b>
                  </span>
                </div>

                <div className="progress-track" style={{ marginBottom: 0 }}>
                  <div
                    className="progress-fill blue"
                    style={{ width: `${Math.max(loadPct, docWaiting > 0 ? 15 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>{t('Recent Patients')}</h2>
          <Link to="/appointments" className="btn secondary sm">
            View All Records →
          </Link>
        </div>

        {recentAppointments.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Token')}</th>
                  <th>{t('Patient')}</th>
                  <th>{t('Doctor')}</th>
                  <th>{t('Visit Type')}</th>
                  <th>{t('Date')}</th>
                  <th>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {recentAppointments.map(appointment => {
                  const patientName =
                    appointment.patient_name ||
                    patientMap.get(String(appointment.patient_id)) ||
                    'Unknown Patient';

                  return (
                    <tr key={appointment.id}>
                      <td>
                        <span className="token-badge">
                          {appointment.token || ''}
                        </span>
                      </td>
                      <td>
                        <strong>{patientName}</strong>
                      </td>
                      <td>{appointment.doctor_name || ''}</td>
                      <td>{t(appointment.visit_type || '')}</td>
                      <td>{normalizeDate(appointment.appointment_date)}</td>
                      <td>
                        <StatusPill status={appointment.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">{t('No appointments registered yet.')}</p>
        )}
      </section>

      <div className="notice">
        Emergency cases must be assessed by qualified clinic personnel. This
        application does not perform medical triage.
      </div>
    </Layout>
  );
}
