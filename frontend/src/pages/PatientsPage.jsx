import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { StatusPill } from '../components/StatusPill';
import { ClinicBookingToggle } from '../components/ClinicBookingToggle';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { normalizeDate, todayKey } from '../utils/date';

const VISIT_TYPES = [
  'General Consultation',
  'Follow-up',
  'Vaccination',
  'Other'
];

export function PatientsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [clinicStatus, setClinicStatus] = useState({
    accepting_appointments: true,
    updated_by: null
  });
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('visits');
  const [searchQuery, setSearchQuery] = useState('');
  const [returningPatientId, setReturningPatientId] = useState('');
  const [issuedPass, setIssuedPass] = useState(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitType, setVisitType] = useState('General Consultation');
  const [appointmentDate, setAppointmentDate] = useState(todayKey());
  const [reason, setReason] = useState('');
  const [email, setEmail] = useState('');
  const [urgentFlag, setUrgentFlag] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [doctorsList, appointmentsList, patientsList, statusData] = await Promise.all([
        apiRequest('/doctors'),
        apiRequest('/appointments'),
        apiRequest('/patients'),
        apiRequest('/clinic/status')
      ]);
      setDoctors(Array.isArray(doctorsList) ? doctorsList : []);
      setAppointments(Array.isArray(appointmentsList) ? appointmentsList : []);
      setPatients(Array.isArray(patientsList) ? patientsList : []);
      if (statusData) {
        setClinicStatus(statusData);
      }
    } catch (err) {
      showToast(err.message || 'Unable to load patient management.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const availableDoctors = doctors.filter(d => d.availability === 'Available');

  function handleSelectReturningPatient(selectedId) {
    setReturningPatientId(selectedId);
    if (!selectedId) return;
    const match = patients.find(p => String(p.id) === selectedId);
    if (match) {
      setName(match.name || '');
      setPhone(match.phone || '');
      setEmail(
        match.email && !match.email.endsWith('@cueuecare.local')
          ? match.email
          : ''
      );
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIssuedPass(null);

    if (availableDoctors.length === 0) {
      showToast(t('Please add an available doctor first.'), 'error');
      return;
    }

    const numericDoctorId = Number(doctorId);
    const chosenDoctor = availableDoctors.find(
      d => Number(d.id) === numericDoctorId
    );
    if (!chosenDoctor) {
      showToast(t('Please select a valid doctor.'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest('/patients/staff-register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          doctor_id: numericDoctorId,
          visit_type: visitType,
          reason: reason.trim(),
          appointment_date: appointmentDate || todayKey(),
          urgent_flag: urgentFlag
        })
      });

      setIssuedPass({
        token: result.token,
        patientName: name.trim(),
        doctorName: chosenDoctor.name,
        returningPatient: Boolean(result.returningPatient)
      });

      showToast(
        `${t('Patient registered! Token:')} ${result.token}`,
        'success'
      );

      setReturningPatientId('');
      setName('');
      setPhone('');
      setDoctorId('');
      setVisitType('General Consultation');
      setAppointmentDate(todayKey());
      setReason('');
      setEmail('');
      setUrgentFlag(false);
      await loadData();
    } catch (err) {
      showToast(err.message || 'Patient registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAppointments = appointments.filter(a => {
    if (!normalizedQuery) return true;
    const hay = `${a.token || ''} ${a.patient_name || ''} ${a.phone || ''} ${a.doctor_name || ''}`.toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const filteredPatients = patients.filter(p => {
    if (!normalizedQuery) return true;
    const hay = `${p.name || ''} ${p.phone || ''} ${p.email || ''}`.toLowerCase();
    return hay.includes(normalizedQuery);
  });

  return (
    <Layout
      title="Patient Management"
      subtitle="Register walk-ins, queue returning patients, and browse the patient directory"
    >
      {!clinicStatus.accepting_appointments && (
        <ClinicBookingToggle
          acceptingAppointments={clinicStatus.accepting_appointments}
          updatedBy={clinicStatus.updated_by}
          onStatusChanged={setClinicStatus}
        />
      )}

      {issuedPass && (
        <section className="panel queue-highlight" style={{ marginBottom: '18px' }}>
          <div className="queue-hero-top">
            <div>
              <small>
                {issuedPass.returningPatient
                  ? 'Returning Patient Queued'
                  : 'New Patient Token Issued'}
              </small>
              <div className="queue-token-big">{issuedPass.token}</div>
              <p style={{ margin: '8px 0 0' }}>
                <strong>{issuedPass.patientName}</strong> assigned to{' '}
                <strong>{issuedPass.doctorName}</strong>
              </p>
            </div>
            <button
              type="button"
              className="btn secondary sm"
              onClick={() => setIssuedPass(null)}
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2>{t('Register New Patient')}</h2>
          <div style={{ minWidth: '240px' }}>
            <select
              aria-label="Quick fill returning patient"
              value={returningPatientId}
              onChange={e => handleSelectReturningPatient(e.target.value)}
              style={{ margin: 0 }}
            >
              <option value="">
                Quick-fill returning patient (optional)...
              </option>
              {patients.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.phone})
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="patientName">{t('Patient Name')}</label>
              <input
                id="patientName"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Full name"
              />
            </div>

            <div className="field">
              <label htmlFor="patientPhone">{t('Phone Number')}</label>
              <input
                id="patientPhone"
                type="tel"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="field">
              <label htmlFor="patientDoctor">{t('Select Doctor')}</label>
              <select
                id="patientDoctor"
                required
                value={doctorId}
                onChange={e => setDoctorId(e.target.value)}
              >
                <option value="">{t('Choose a doctor')}</option>
                {availableDoctors.map(doctor => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctor.name}
                    {doctor.speciality ? ` - ${doctor.speciality}` : ''} (
                    {doctor.waiting_count || 0} waiting)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="patientVisit">{t('Visit Type')}</label>
              <select
                id="patientVisit"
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
              <label htmlFor="patientDate">{t('Date')}</label>
              <input
                id="patientDate"
                type="date"
                required
                value={appointmentDate}
                min={todayKey()}
                onChange={e => setAppointmentDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="patientEmail">{t('Patient Email (optional)')}</label>
              <input
                id="patientEmail"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Patient email"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="patientReason">Notes / Symptoms (optional)</label>
            <input
              id="patientReason"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Brief reason for visit"
            />
          </div>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={urgentFlag}
              onChange={e => setUrgentFlag(e.target.checked)}
            />
            <span>{t('Flag for urgent staff attention')}</span>
          </label>

          <p className="muted">
            {t('Only authorised staff should assign this flag.')}
          </p>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Registering...' : t('Register Patient & Get Token')}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div className="segmented">
            <button
              type="button"
              className={activeTab === 'visits' ? 'active' : ''}
              onClick={() => setActiveTab('visits')}
            >
              {t('Registered Patients')} ({appointments.length})
            </button>
            <button
              type="button"
              className={activeTab === 'directory' ? 'active' : ''}
              onClick={() => setActiveTab('directory')}
            >
              {t('Patient Directory')} ({patients.length})
            </button>
          </div>

          <input
            type="search"
            className="toolbar-search"
            style={{ margin: 0 }}
            placeholder="Search token, name, phone, or doctor..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>

        {loading ? (
          <p className="muted">Loading patients...</p>
        ) : activeTab === 'visits' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Token')}</th>
                  <th>{t('Name')}</th>
                  <th>{t('Phone')}</th>
                  <th>{t('Doctor')}</th>
                  <th>{t('Date')}</th>
                  <th>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.length > 0 ? (
                  filteredAppointments.map(appointment => (
                    <tr key={appointment.id}>
                      <td>
                        <span className="token-badge">
                          {appointment.token || ''}
                        </span>
                      </td>
                      <td>
                        <strong>{appointment.patient_name || ''}</strong>
                      </td>
                      <td>{appointment.phone || ''}</td>
                      <td>{appointment.doctor_name || ''}</td>
                      <td>{normalizeDate(appointment.appointment_date)}</td>
                      <td>
                        <StatusPill status={appointment.status} />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      {t('No patients registered yet.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Name')}</th>
                  <th>{t('Phone')}</th>
                  <th>{t('Email Address')}</th>
                  <th>Total Visits</th>
                  <th>Last Visit</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.length > 0 ? (
                  filteredPatients.map(patient => (
                    <tr key={patient.id}>
                      <td>
                        <strong>{patient.name}</strong>
                      </td>
                      <td>{patient.phone}</td>
                      <td>{patient.email}</td>
                      <td className="tabular">{patient.total_visits}</td>
                      <td>
                        {patient.last_visit_date
                          ? normalizeDate(patient.last_visit_date)
                          : '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="empty">
                      {t('No patients registered yet.')}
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
