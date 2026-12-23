import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { AvailabilityModal } from '../components/AvailabilityModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusPill } from '../components/StatusPill';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';

const AVAILABILITY_OPTIONS = ['Available', 'On break', 'Unavailable'];

export function DoctorsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('All');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [speciality, setSpeciality] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingDoctor, setEditingDoctor] = useState(null);
  const [savingDoctor, setSavingDoctor] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest('/doctors');
      setDoctors(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast(err.message || 'Unable to fetch doctors.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  async function handleAddDoctor(event) {
    event.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest('/doctors', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          speciality: speciality.trim()
        })
      });

      setName('');
      setEmail('');
      setPassword('');
      setSpeciality('');
      showToast('Doctor added successfully!', 'success');
      await fetchDoctors();
    } catch (err) {
      showToast(err.message || 'Failed to add doctor.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickAvailability(id, availability) {
    try {
      await apiRequest(`/doctors/${id}/availability`, {
        method: 'PUT',
        body: JSON.stringify({ availability })
      });
      showToast(`Availability updated to ${availability}.`, 'success');
      await fetchDoctors();
    } catch (err) {
      showToast(err.message || 'Failed to update availability.', 'error');
    }
  }

  async function handleSaveDoctor(id, updates) {
    setSavingDoctor(true);
    try {
      await apiRequest(`/doctors/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
      setEditingDoctor(null);
      showToast('Doctor profile updated successfully!', 'success');
      await fetchDoctors();
    } catch (err) {
      showToast(err.message || 'Failed to update doctor.', 'error');
    } finally {
      setSavingDoctor(false);
    }
  }

  async function handleConfirmRemove() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiRequest(`/doctors/${removeTarget.id}`, { method: 'DELETE' });
      showToast('Doctor removed successfully!', 'success');
      setRemoveTarget(null);
      await fetchDoctors();
    } catch (err) {
      showToast(err.message || 'Unable to remove doctor.', 'error');
    } finally {
      setRemoving(false);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredDoctors = doctors.filter(doctor => {
    if (
      availabilityFilter !== 'All' &&
      doctor.availability !== availabilityFilter
    ) {
      return false;
    }
    if (normalizedQuery) {
      const hay = `${doctor.name} ${doctor.speciality} ${doctor.email}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  return (
    <Layout
      title="Doctor Management"
      subtitle="Add doctors, update their availability and remove doctors"
    >
      <section className="panel">
        <h2>{t('Add Doctor')}</h2>

        <form onSubmit={handleAddDoctor}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="doctorName">{t('Doctor Name')}</label>
              <input
                id="doctorName"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Dr. Example"
              />
            </div>

            <div className="field">
              <label htmlFor="doctorEmail">{t('Email')}</label>
              <input
                id="doctorEmail"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="doctor@example.com"
              />
            </div>

            <div className="field">
              <label htmlFor="doctorPassword">{t('Password')}</label>
              <input
                id="doctorPassword"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div className="field">
              <label htmlFor="doctorSpeciality">{t('Speciality')}</label>
              <input
                id="doctorSpeciality"
                required
                value={speciality}
                onChange={e => setSpeciality(e.target.value)}
                placeholder="General Physician"
              />
            </div>
          </div>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : t('Add Doctor')}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>{t('Doctor Directory')}</h2>
          <div className="filter-pills">
            {['All', ...AVAILABILITY_OPTIONS].map(option => (
              <button
                key={option}
                type="button"
                className={`filter-pill ${availabilityFilter === option ? 'active' : ''}`}
                onClick={() => setAvailabilityFilter(option)}
              >
                {option === 'All' ? 'All' : t(option)}
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-filters">
            <input
              type="search"
              className="toolbar-search"
              placeholder="Search by doctor name, speciality, or email..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading doctors...</p>
        ) : filteredDoctors.length > 0 ? (
          <div className="doctor-list">
            {filteredDoctors.map(doctor => (
              <div className="card doctor-card" key={doctor.id}>
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '8px'
                    }}
                  >
                    <h3 style={{ margin: 0 }}>{doctor.name}</h3>
                    <StatusPill status={doctor.availability} />
                  </div>
                  <p style={{ margin: '6px 0 2px', fontWeight: 500 }}>
                    {doctor.speciality}
                  </p>
                  <p className="muted" style={{ margin: 0 }}>
                    {doctor.email}
                  </p>
                  <p className="muted" style={{ marginTop: '8px' }}>
                    Today: <b>{doctor.waiting_count || 0}</b> waiting · Serving{' '}
                    <b>{doctor.current_token || '—'}</b>
                  </p>
                </div>

                <div>
                  <div className="segmented" style={{ marginBottom: '12px' }}>
                    {AVAILABILITY_OPTIONS.map(option => (
                      <button
                        key={option}
                        type="button"
                        className={doctor.availability === option ? 'active' : ''}
                        onClick={() =>
                          handleQuickAvailability(doctor.id, option)
                        }
                      >
                        {t(option)}
                      </button>
                    ))}
                  </div>

                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn secondary sm"
                      onClick={() => setEditingDoctor(doctor)}
                    >
                      {t('Edit')}
                    </button>
                    <button
                      type="button"
                      className="btn danger sm"
                      onClick={() => setRemoveTarget(doctor)}
                    >
                      {t('Remove')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">{t('No doctors added.')}</p>
        )}
      </section>

      <AvailabilityModal
        doctor={editingDoctor}
        onClose={() => setEditingDoctor(null)}
        onSave={handleSaveDoctor}
        saving={savingDoctor}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Doctor"
        message={`${t('Are you sure you want to remove this doctor?')} (${removeTarget?.name || ''})`}
        confirmLabel="Remove"
        busy={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
      />
    </Layout>
  );
}
