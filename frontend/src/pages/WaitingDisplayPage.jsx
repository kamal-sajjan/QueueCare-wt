import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../services/api';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { LiveSyncControl } from '../components/LiveSyncControl';
import { StatusPill } from '../components/StatusPill';

export function WaitingDisplayPage() {
  const { isAuthenticated, role } = useAuth();
  const { t } = useLanguage();
  const [data, setData] = useState({
    accepting_appointments: true,
    doctors: [],
    queue: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchPublicQueue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setError('');
    }
    try {
      const result = await apiRequest('/queue/public');
      setData({
        accepting_appointments:
          result.accepting_appointments !== undefined
            ? Boolean(result.accepting_appointments)
            : true,
        doctors: Array.isArray(result.doctors) ? result.doctors : [],
        queue: Array.isArray(result.queue) ? result.queue : []
      });
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Unable to load waiting room display.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sync = useAutoRefresh(fetchPublicQueue, 10000);

  const portalTarget = !isAuthenticated
    ? '/'
    : role === 'admin'
      ? '/dashboard'
      : role === 'doctor'
        ? '/doctor-dashboard'
        : '/patient-dashboard';

  function handleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  return (
    <div className="display-page">
      <header className="display-header">
        <div>
          <h1 style={{ margin: 0, fontSize: '24px' }}>
            <span style={{ color: '#34d399' }}>✚</span> CueueCare ·{' '}
            {t('Waiting Display')}
          </h1>
          <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '13px' }}>
            Live Patient Token Board (masked names for privacy)
          </p>
        </div>

        <div className="btn-group">
          <span
            className={`pill ${data.accepting_appointments ? 'done' : 'urgent'}`}
          >
            <span className="pill-dot" aria-hidden="true" />
            {data.accepting_appointments
              ? t('Accepting Appointments')
              : t('Appointments Stopped')}
          </span>
          <LiveSyncControl
            autoRefresh={sync.autoRefresh}
            onToggleAutoRefresh={sync.toggleAutoRefresh}
            onRefresh={sync.refreshNow}
            lastUpdated={sync.lastUpdated}
            refreshing={sync.refreshing}
          />
          <button
            type="button"
            className="btn secondary sm"
            onClick={handleFullscreen}
          >
            Fullscreen
          </button>
          <Link to={portalTarget} className="btn sm">
            {isAuthenticated ? 'Back to Portal' : 'Sign In'}
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="display-card" style={{ maxWidth: '1360px', margin: '0 auto' }}>
          <p>Loading live clinic queue...</p>
        </div>
      ) : error ? (
        <div className="display-card" style={{ maxWidth: '1360px', margin: '0 auto' }}>
          <p>{error}</p>
          <button type="button" className="btn" onClick={sync.refreshNow}>
            Retry
          </button>
        </div>
      ) : (
        <div className="display-grid">
          {data.doctors.map(doctor => {
            const entries = data.queue.filter(
              q => Number(q.doctor_id) === Number(doctor.id)
            );
            const serving = entries.find(q => q.status === 'In consultation');
            const waiting = entries.filter(q => q.status === 'Waiting');

            return (
              <section className="display-card" key={doctor.id}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px'
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: '20px' }}>{doctor.name}</h2>
                    <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '2px' }}>
                      {doctor.speciality}
                    </div>
                  </div>
                  <StatusPill status={doctor.availability} />
                </div>

                <div className="display-serving">
                  <div>
                    <div
                      style={{
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: '#93c5fd',
                        fontWeight: 700
                      }}
                    >
                      Now Serving
                    </div>
                    <div style={{ fontSize: '16px', fontWeight: 600, marginTop: '4px' }}>
                      {serving
                        ? serving.patient_display
                        : 'Ready for next patient'}
                    </div>
                  </div>
                  <div className="display-token">
                    {serving ? serving.token : '—'}
                  </div>
                </div>

                <div
                  style={{
                    fontSize: '12px',
                    color: '#94a3b8',
                    fontWeight: 700,
                    marginBottom: '8px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em'
                  }}
                >
                  Up Next ({waiting.length})
                </div>

                <div className="display-upnext">
                  {waiting.length > 0 ? (
                    waiting.slice(0, 5).map(entry => (
                      <div className="display-row" key={entry.id}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <strong
                            className="tabular"
                            style={{ color: '#93c5fd', fontSize: '15px' }}
                          >
                            {entry.token}
                          </strong>
                          <span>{entry.patient_display}</span>
                        </div>
                        <div className="btn-group">
                          {entry.urgent_flag && (
                            <span className="pill urgent">Priority</span>
                          )}
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                            {t(entry.visit_type)}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: '#64748b', fontSize: '13px', padding: '6px 0' }}>
                      No patients waiting
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
