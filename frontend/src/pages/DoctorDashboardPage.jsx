import { useCallback, useState } from 'react';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { LiveSyncControl } from '../components/LiveSyncControl';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { apiRequest } from '../services/api';
import { normalizeDate } from '../utils/date';

const AVAILABILITY_OPTIONS = ['Available', 'On break', 'Unavailable'];

export function DoctorDashboardPage() {
  const { user, updateUser } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [queue, setQueue] = useState([]);
  const [availability, setAvailability] = useState(
    user?.availability || 'Available'
  );
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [callingNext, setCallingNext] = useState(false);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [filterMode, setFilterMode] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDoctorQueue = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const [queueList, doctorsList] = await Promise.all([
          apiRequest('/queue'),
          apiRequest('/doctors')
        ]);
        setQueue(Array.isArray(queueList) ? queueList : []);

        const currentDoc = Array.isArray(doctorsList)
          ? doctorsList.find(d => Number(d.id) === Number(user?.id))
          : null;
        if (currentDoc?.availability) {
          setAvailability(currentDoc.availability);
          updateUser({ availability: currentDoc.availability });
        }
      } catch (err) {
        if (!silent) {
          showToast(err.message || 'Unable to load doctor queue.', 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [user?.id, updateUser, showToast]
  );

  const sync = useAutoRefresh(fetchDoctorQueue, 15000);

  async function handleAvailabilityChange(nextAvailability) {
    setSavingAvailability(true);
    try {
      await apiRequest(`/doctors/${user.id}/availability`, {
        method: 'PUT',
        body: JSON.stringify({ availability: nextAvailability })
      });
      setAvailability(nextAvailability);
      updateUser({ availability: nextAvailability });
      showToast(`Availability set to ${nextAvailability}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to update availability.', 'error');
    } finally {
      setSavingAvailability(false);
    }
  }

  async function handleStatusUpdate(id, status) {
    setBusyId(id);
    try {
      await apiRequest(`/appointments/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      showToast(`Updated appointment to ${status}.`, 'success');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Unable to update appointment status.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCallNext() {
    setCallingNext(true);
    try {
      const res = await apiRequest(`/queue/doctor/${user.id}/call-next`, {
        method: 'POST'
      });
      showToast(res.message, res.calledToken ? 'success' : 'info');
      await sync.refreshNow();
    } catch (err) {
      showToast(err.message || 'Unable to advance queue.', 'error');
    } finally {
      setCallingNext(false);
    }
  }

  const waitingCount = queue.filter(q => q.status === 'Waiting').length;
  const consultingEntry = queue.find(q => q.status === 'In consultation');
  const consultingCount = queue.filter(
    q => q.status === 'In consultation'
  ).length;
  const completedCount = queue.filter(q => q.status === 'Completed').length;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleQueue = queue.filter(entry => {
    if (
      filterMode === 'active' &&
      !['Waiting', 'In consultation'].includes(entry.status)
    ) {
      return false;
    }
    if (normalizedQuery) {
      const hay = `${entry.token || ''} ${entry.patient_name || ''} ${entry.visit_type || ''}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const headerSync = (
    <LiveSyncControl
      autoRefresh={sync.autoRefresh}
      onToggleAutoRefresh={sync.toggleAutoRefresh}
      onRefresh={sync.refreshNow}
      lastUpdated={sync.lastUpdated}
      refreshing={sync.refreshing}
    />
  );

  return (
    <Layout
      title="Doctor Dashboard"
      subtitle="Manage your availability and patient queue"
      headerExtra={headerSync}
    >
      <section className="now-serving-banner">
        <div>
          <small>Currently In Consultation</small>
          {consultingEntry ? (
            <>
              <h2>
                {consultingEntry.token} — {consultingEntry.patient_name}
              </h2>
              <div style={{ color: '#dbeafe', fontSize: '13px' }}>
                {t(consultingEntry.visit_type || '')}
                {consultingEntry.reason ? ` · ${consultingEntry.reason}` : ''}
                {consultingEntry.patient_phone
                  ? ` · ${consultingEntry.patient_phone}`
                  : ''}
              </div>
            </>
          ) : (
            <>
              <h2>Ready for Next Patient</h2>
              <div style={{ color: '#dbeafe', fontSize: '13px' }}>
                {waitingCount > 0
                  ? `${waitingCount} patient(s) waiting in your queue.`
                  : 'No waiting patients right now.'}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn green"
          disabled={callingNext}
          onClick={handleCallNext}
        >
          {callingNext
            ? 'Updating...'
            : consultingEntry
              ? `⚡ ${t('Complete & Call Next')}`
              : `⚡ ${t('Call Next')}`}
        </button>
      </section>

      <div className="cards">
        <div className="card kpi-card amber">
          <small>{t('Waiting')}</small>
          <strong>{waitingCount}</strong>
          <div className="kpi-foot">Patients ahead in queue</div>
        </div>
        <div className="card kpi-card">
          <small>{t('In consultation')}</small>
          <strong>{consultingCount}</strong>
          <div className="kpi-foot">Currently with you</div>
        </div>
        <div className="card kpi-card green">
          <small>{t('Completed')}</small>
          <strong>{completedCount}</strong>
          <div className="kpi-foot">Consultations completed</div>
        </div>
        <div className="card kpi-card navy">
          <small>{t('Availability')}</small>
          <div style={{ marginTop: '12px' }}>
            <div className="segmented">
              {AVAILABILITY_OPTIONS.map(option => (
                <button
                  key={option}
                  type="button"
                  disabled={savingAvailability}
                  className={availability === option ? 'active' : ''}
                  onClick={() => handleAvailabilityChange(option)}
                >
                  {t(option)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2>{t('Patient Queue')}</h2>
          <div className="btn-group">
            <div className="segmented">
              <button
                type="button"
                className={filterMode === 'active' ? 'active' : ''}
                onClick={() => setFilterMode('active')}
              >
                Active Queue ({waitingCount + consultingCount})
              </button>
              <button
                type="button"
                className={filterMode === 'all' ? 'active' : ''}
                onClick={() => setFilterMode('all')}
              >
                All Records ({queue.length})
              </button>
            </div>
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-filters">
            <input
              type="search"
              className="toolbar-search"
              placeholder="Search token, patient name, visit type..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading queue...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Token')}</th>
                  <th>{t('Patient')}</th>
                  <th>{t('Visit Type')}</th>
                  <th>{t('Date')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Staff Flag')}</th>
                  <th>{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleQueue.length > 0 ? (
                  visibleQueue.map(entry => {
                    const isUrgent =
                      Number(entry.urgent_flag) === 1 ||
                      entry.urgent_flag === true;
                    const isBusy = busyId === entry.id;

                    return (
                      <tr key={entry.id}>
                        <td>
                          <span className="token-badge">{entry.token}</span>
                        </td>
                        <td>
                          <strong>{entry.patient_name}</strong>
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
                        <td>{normalizeDate(entry.appointment_date)}</td>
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
                            '—'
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
                            {entry.status === 'Completed' && (
                              <span className="muted">{t('Done')}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="empty">
                      {t("No patients in this doctor's queue.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}
