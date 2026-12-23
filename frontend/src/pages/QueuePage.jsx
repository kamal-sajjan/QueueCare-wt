import { useCallback, useState } from 'react';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { LiveSyncControl } from '../components/LiveSyncControl';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ClinicBookingToggle } from '../components/ClinicBookingToggle';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { apiRequest } from '../services/api';
import { normalizeDate, todayKey } from '../utils/date';

const AVAILABILITY_OPTIONS = ['Available', 'On break', 'Unavailable'];

export function QueuePage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [doctors, setDoctors] = useState([]);
  const [queue, setQueue] = useState([]);
  const [clinicStatus, setClinicStatus] = useState({
    accepting_appointments: true,
    updated_by: null
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [callingDoctorId, setCallingDoctorId] = useState(null);

  const [selectedDoctor, setSelectedDoctor] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);

  const fetchQueue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setError('');
    }
    try {
      const [doctorsList, queueList, statusData] = await Promise.all([
        apiRequest('/doctors'),
        apiRequest('/queue'),
        apiRequest('/clinic/status')
      ]);
      setDoctors(Array.isArray(doctorsList) ? doctorsList : []);
      setQueue(Array.isArray(queueList) ? queueList : []);
      if (statusData) {
        setClinicStatus(statusData);
      }
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Unable to fetch queue.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sync = useAutoRefresh(fetchQueue, 15000);

  async function handleStatusUpdate(id, status) {
    setBusyId(id);
    try {
      await apiRequest(`/appointments/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      showToast(`Appointment updated to ${status}.`, 'success');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Status update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUrgent(id) {
    setBusyId(id);
    try {
      await apiRequest(`/appointments/${id}/urgent`, { method: 'PUT' });
      showToast('Urgent flag updated.', 'info');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Unable to update urgent flag.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCallNext(doctorId) {
    setCallingDoctorId(doctorId);
    try {
      const res = await apiRequest(`/queue/doctor/${doctorId}/call-next`, {
        method: 'POST'
      });
      showToast(res.message, res.calledToken ? 'success' : 'info');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Unable to call next patient.', 'error');
    } finally {
      setCallingDoctorId(null);
    }
  }

  async function handleDoctorAvailability(doctorId, availability) {
    try {
      await apiRequest(`/doctors/${doctorId}/availability`, {
        method: 'PUT',
        body: JSON.stringify({ availability })
      });
      showToast(`Doctor availability set to ${availability}.`, 'success');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Failed to update availability.', 'error');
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
        title="Live Queue"
        subtitle="Separate queues for each doctor"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Loading Doctor Queues...</h2>
          <p>Fetching live queue data from database.</p>
        </section>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout
        title="Live Queue"
        subtitle="Separate queues for each doctor"
        headerExtra={headerSync}
      >
        <section className="panel">
          <h2>Queue Error</h2>
          <p>{error}</p>
          <button type="button" className="btn" onClick={sync.refreshNow}>
            Retry
          </button>
        </section>
      </Layout>
    );
  }

  const today = todayKey();
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredQueue = queue.filter(entry => {
    if (statusFilter === 'active') {
      if (!['Waiting', 'In consultation'].includes(entry.status)) return false;
    } else if (statusFilter === 'today') {
      if (normalizeDate(entry.appointment_date) !== today) return false;
    }

    if (normalizedSearch) {
      const hay = `${entry.token || ''} ${entry.patient_name || ''} ${entry.visit_type || ''}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }

    return true;
  });

  const visibleDoctors =
    selectedDoctor === 'all'
      ? doctors
      : doctors.filter(d => String(d.id) === selectedDoctor);

  const doctorQueues = visibleDoctors.map(doctor => ({
    doctor,
    patients: filteredQueue.filter(
      p => Number(p.doctor_id) === Number(doctor.id)
    )
  }));

  return (
    <Layout
      title="Live Queue"
      subtitle="Separate queues for each doctor"
      headerExtra={headerSync}
    >
      <ClinicBookingToggle
        acceptingAppointments={clinicStatus.accepting_appointments}
        updatedBy={clinicStatus.updated_by}
        onStatusChanged={setClinicStatus}
      />

      <section className="panel" style={{ padding: '16px 20px' }}>
        <div className="toolbar" style={{ marginBottom: '12px' }}>
          <div className="toolbar-filters">
            <input
              type="search"
              className="toolbar-search"
              placeholder="Search token or patient name..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              aria-label="Queue status filter"
            >
              <option value="active">Active Queue (Waiting & Consulting)</option>
              <option value="today">All Today</option>
              <option value="all">All Non-Cancelled</option>
            </select>
          </div>
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`filter-pill ${selectedDoctor === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedDoctor('all')}
          >
            All Doctors
            <span className="pill-count">{filteredQueue.length}</span>
          </button>
          {doctors.map(doctor => {
            const count = filteredQueue.filter(
              p => Number(p.doctor_id) === Number(doctor.id)
            ).length;
            return (
              <button
                type="button"
                key={doctor.id}
                className={`filter-pill ${selectedDoctor === String(doctor.id) ? 'active' : ''}`}
                onClick={() => setSelectedDoctor(String(doctor.id))}
              >
                {doctor.name}
                <span className="pill-count">{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="doctor-queues">
        {doctorQueues.map(({ doctor, patients }) => {
          const waitingCount = patients.filter(
            p => p.status === 'Waiting'
          ).length;
          const consultingCount = patients.filter(
            p => p.status === 'In consultation'
          ).length;

          return (
            <section className="panel" key={doctor.id}>
              <div className="panel-header">
                <div>
                  <h2 style={{ marginBottom: '2px' }}>{doctor.name}</h2>
                  <p className="muted" style={{ margin: 0 }}>
                    {doctor.speciality || ''} · {waitingCount} waiting ·{' '}
                    {consultingCount} in consultation
                  </p>
                </div>

                <div className="btn-group">
                  <div className="segmented" aria-label="Quick availability">
                    {AVAILABILITY_OPTIONS.map(option => (
                      <button
                        key={option}
                        type="button"
                        className={doctor.availability === option ? 'active' : ''}
                        onClick={() => handleDoctorAvailability(doctor.id, option)}
                      >
                        {t(option)}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn green sm"
                    disabled={callingDoctorId === doctor.id}
                    onClick={() => handleCallNext(doctor.id)}
                  >
                    {callingDoctorId === doctor.id
                      ? 'Advancing...'
                      : `⚡ ${t('Call Next')}`}
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('Token')}</th>
                      <th>{t('Patient')}</th>
                      <th>{t('Visit Type')}</th>
                      <th>{t('Status')}</th>
                      <th>{t('Staff Flag')}</th>
                      <th>{t('Action')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patients.length > 0 ? (
                      patients.map(entry => {
                        const isUrgent =
                          Number(entry.urgent_flag) === 1 ||
                          entry.urgent_flag === true;
                        const isBusy = busyId === entry.id;

                        return (
                          <tr key={entry.id}>
                            <td>
                              <span className="token-badge">
                                {entry.token || ''}
                              </span>
                            </td>
                            <td>
                              <strong>{entry.patient_name || ''}</strong>
                              {entry.patient_phone && (
                                <div className="muted">{entry.patient_phone}</div>
                              )}
                            </td>
                            <td>
                              <div>{t(entry.visit_type || '')}</div>
                              {entry.reason && (
                                <div className="muted">{entry.reason}</div>
                              )}
                            </td>
                            <td>
                              <StatusPill status={entry.status} />
                            </td>
                            <td>
                              {isUrgent ? (
                                <span className="pill urgent">
                                  <span className="pill-dot" />
                                  {t('Urgent attention')}
                                </span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              <div className="btn-group">
                                {entry.status === 'Waiting' && (
                                  <button
                                    type="button"
                                    className="btn sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusUpdate(
                                        entry.id,
                                        'In consultation'
                                      )
                                    }
                                  >
                                    {t('Call In')}
                                  </button>
                                )}

                                {entry.status === 'In consultation' && (
                                  <button
                                    type="button"
                                    className="btn green sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusUpdate(entry.id, 'Completed')
                                    }
                                  >
                                    {t('Complete')}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="btn secondary sm"
                                  disabled={isBusy}
                                  onClick={() => handleToggleUrgent(entry.id)}
                                >
                                  {isUrgent ? 'Unflag' : t('Flag')}
                                </button>

                                {entry.status === 'Waiting' && (
                                  <button
                                    type="button"
                                    className="btn danger sm"
                                    disabled={isBusy}
                                    onClick={() => setCancelTarget(entry)}
                                  >
                                    {t('Cancel')}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="empty">
                          {t("No patients in this doctor's queue.")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      <div className="notice">
        {t('Urgent flags are for staff attention only.')} They do not replace
        professional assessment.
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Queue Entry"
        message={`Cancel token ${cancelTarget?.token || ''} for ${cancelTarget?.patient_name || ''}?`}
        confirmLabel="Cancel"
        busy={busyId === cancelTarget?.id}
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          const targetId = cancelTarget.id;
          setCancelTarget(null);
          await handleStatusUpdate(targetId, 'Cancelled');
        }}
      />
    </Layout>
  );
}
