import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';

const AVAILABILITY_OPTIONS = ['Available', 'On break', 'Unavailable'];

export function AvailabilityModal({ doctor, onClose, onSave, saving }) {
  const { t } = useLanguage();
  const [name, setName] = useState(doctor?.name || '');
  const [speciality, setSpeciality] = useState(doctor?.speciality || '');
  const [availability, setAvailability] = useState(
    doctor?.availability || 'Available'
  );

  useEffect(() => {
    if (doctor) {
      setName(doctor.name || '');
      setSpeciality(doctor.speciality || '');
      setAvailability(doctor.availability || 'Available');
    }
  }, [doctor]);

  if (!doctor) return null;

  function handleSubmit(event) {
    event.preventDefault();
    onSave(doctor.id, {
      name: name.trim(),
      speciality: speciality.trim(),
      availability
    });
  }

  return (
    <div
      className="modal-backdrop"
      onClick={event => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <section className="panel modal-panel" role="dialog" aria-modal="true">
        <h2>{t('Edit Doctor Profile')}</h2>
        <p className="muted" style={{ marginTop: '-4px' }}>
          {doctor.email}
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="editDoctorName">{t('Doctor Name')}</label>
            <input
              id="editDoctorName"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={saving}
            />
          </div>

          <div className="field">
            <label htmlFor="editDoctorSpeciality">{t('Speciality')}</label>
            <input
              id="editDoctorSpeciality"
              required
              value={speciality}
              onChange={e => setSpeciality(e.target.value)}
              disabled={saving}
            />
          </div>

          <div className="field">
            <label htmlFor="availabilityChoice">
              {t('Select availability status')}
            </label>
            <select
              id="availabilityChoice"
              value={availability}
              onChange={event => setAvailability(event.target.value)}
              disabled={saving}
            >
              {AVAILABILITY_OPTIONS.map(option => (
                <option key={option} value={option}>
                  {t(option)}
                </option>
              ))}
            </select>
          </div>

          <div className="btn-group" style={{ justifyContent: 'flex-end', marginTop: '12px' }}>
            <button
              type="button"
              className="btn secondary"
              onClick={onClose}
              disabled={saving}
            >
              {t('Cancel')}
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Saving...' : t('Save')}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
