import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { ClinicBookingToggle } from '../components/ClinicBookingToggle';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { normalizeDate, todayKey } from '../utils/date';

const STATUS_OPTIONS = [
  'All',
  'Waiting',
  'In consultation',
  'Completed',
  'Cancelled'
];

export function AppointmentsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [clinicStatus, setClinicStatus] = useState({
    accepting_appointments: true,
    updated_by: null
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, docs, statusData] = await Promise.all([
        apiRequest('/appointments'),
        apiRequest('/doctors'),
        apiRequest('/clinic/status')
      ]);
      setAppointments(Array.isArray(list) ? list : []);
      setDoctors(Array.isArray(docs) ? docs : []);
      if (statusData) {
        setClinicStatus(statusData);
      }
    } catch (err) {
      setError(err.message || 'Unable to fetch appointments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  async function handleStatusChange(id, status) {
    setBusyId(id);
    try {
      await apiRequest(`/appointments/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      showToast(`Status updated to ${status}.`, 'success');
      await loadAppointments();
    } catch (err) {
      showToast(err.message || 'Unable to update status.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = appointments.filter(a => {
    if (statusFilter !== 'All' && a.status !== statusFilter) return false;
    if (doctorFilter !== 'all' && String(a.doctor_id) !== doctorFilter) {
      return false;
    }
    if (dateFilter && normalizeDate(a.appointment_date) !== dateFilter) {
      return false;
    }
    if (normalizedQuery) {
      const hay = `${a.token || ''} ${a.patient_name || ''} ${a.phone || ''} ${a.doctor_name || ''} ${a.reason || ''}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  function handleExportCsv() {
    const header = [
      'Token',
      'Patient',
      'Phone',
      'Doctor',
      'Visit Type',
      'Reason',
      'Date',
      'Status',
      'Urgent'
    ];
    const rows = filtered.map(a => [
      a.token || '',
      a.patient_name || '',
      a.phone || '',
      a.doctor_name || '',
      a.visit_type || '',
      a.reason || '',
      normalizeDate(a.appointment_date),
      a.status || '',
      Number(a.urgent_flag) === 1 ? 'Yes' : 'No'
    ]);

    const csv = [header, ...rows]
      .map(cols =>
        cols
          .map(val => `"${String(val).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cueuecare-appointments-${todayKey()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} appointment record(s).`, 'info');
  }

  return (
    <Layout title="Appointments" subtitle="View, filter, and export clinic appointments">
      <ClinicBookingToggle
        acceptingAppointments={clinicStatus.accepting_appointments}
        updatedBy={clinicStatus.updated_by}
        onStatusChanged={setClinicStatus}
      />

      <section className="panel">
        <div className="panel-header">
          <h2>
            {t('Appointment Records')} ({filtered.length})
          </h2>
          <div className="btn-group">
            <button
              type="button"
              className="btn secondary sm"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
            >
              ⤓ {t('Export CSV')}
            </button>
            <Link to="/patients" className="btn sm">
              + {t('Register New Appointment')}
            </Link>
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-filters">
            <input
              type="search"
              className="toolbar-search"
              placeholder="Search token, patient, phone, doctor..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map(option => (
                <option key={option} value={option}>
                  {option === 'All' ? 'All Statuses' : t(option)}
                </option>
              ))}
            </select>

            <select
              value={doctorFilter}
              onChange={e => setDoctorFilter(e.target.value)}
              aria-label="Filter by doctor"
            >
              <option value="all">All Doctors</option>
              {doctors.map(doc => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
              aria-label="Filter by date"
            />

            <button
              type="button"
              className="btn secondary sm"
              onClick={() => setDateFilter(todayKey())}
            >
              Today
            </button>
            {(dateFilter || statusFilter !== 'All' || doctorFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('All');
                  setDoctorFilter('all');
                  setSearchQuery('');
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p>Loading appointments from database...</p>
        ) : error ? (
          <div>
            <p>Unable to load appointments: {error}</p>
            <button type="button" className="btn" onClick={loadAppointments}>
              Retry
            </button>
          </div>
        ) : (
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
                  <th>{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length > 0 ? (
                  filtered.map(appointment => (
                    <tr key={appointment.id}>
                      <td>
                        <span className="token-badge">
                          {appointment.token || ''}
                        </span>
                      </td>
                      <td>
                        <strong>{appointment.patient_name || ''}</strong>
                        {appointment.phone && (
                          <div className="muted">{appointment.phone}</div>
                        )}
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
                        <div className="btn-group">
                          <StatusPill status={appointment.status} />
                          {Number(appointment.urgent_flag) === 1 && (
                            <span className="pill urgent">Urgent</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <select
                          aria-label={`Change status for ${appointment.token}`}
                          value={appointment.status}
                          disabled={busyId === appointment.id}
                          style={{ margin: 0, width: 'auto', minWidth: '130px', padding: '6px 8px', fontSize: '12px' }}
                          onChange={e =>
                            handleStatusChange(appointment.id, e.target.value)
                          }
                        >
                          {STATUS_OPTIONS.filter(s => s !== 'All').map(s => (
                            <option key={s} value={s}>
                              {t(s)}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="empty">
                      {t('No appointments found.')}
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
