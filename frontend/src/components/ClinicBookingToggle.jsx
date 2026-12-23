import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { ConfirmDialog } from './ConfirmDialog';

export function ClinicBookingToggle({
  acceptingAppointments,
  updatedBy,
  onStatusChanged
}) {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function updateClinicStatus(nextAccepting) {
    setSaving(true);
    try {
      const result = await apiRequest('/clinic/appointments-status', {
        method: 'PUT',
        body: JSON.stringify({ accepting_appointments: nextAccepting })
      });
      setConfirmOpen(false);
      showToast(result.message, nextAccepting ? 'success' : 'info');
      onStatusChanged?.(result);
    } catch (err) {
      showToast(
        err.message || 'Unable to update appointment intake status.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section
        className="panel"
        style={{
          borderColor: acceptingAppointments ? '#bbf7d0' : '#fecaca',
          background: acceptingAppointments
            ? 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%)'
            : 'linear-gradient(135deg, #fef2f2 0%, #fffbeb 100%)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span
                className={`pill ${acceptingAppointments ? 'done' : 'urgent'}`}
              >
                <span className="pill-dot" aria-hidden="true" />
                {acceptingAppointments
                  ? t('Accepting Appointments')
                  : t('Appointments Stopped')}
              </span>
              {updatedBy && (
                <span className="muted">Updated by {updatedBy}</span>
              )}
            </div>
            <p className="muted" style={{ marginTop: '6px', marginBottom: 0 }}>
              {acceptingAppointments
                ? 'Patients can book new clinic appointments. Click below to pause new bookings while keeping running appointments active.'
                : 'Patients are currently blocked from booking new appointments. Existing waiting and in-consultation appointments continue normally.'}
            </p>
          </div>

          {acceptingAppointments ? (
            <button
              type="button"
              className="btn danger-solid"
              disabled={saving}
              onClick={() => setConfirmOpen(true)}
            >
              ⏸ {t('Stop Taking Appointments')}
            </button>
          ) : (
            <button
              type="button"
              className="btn green"
              disabled={saving}
              onClick={() => updateClinicStatus(true)}
            >
              {saving ? 'Resuming...' : `▶ ${t('Resume Taking Appointments')}`}
            </button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title={t('Stop Taking Appointments')}
        message="Patients will no longer be able to book new appointments. All currently waiting and in-consultation appointments will keep running normally."
        confirmLabel="Stop Taking Appointments"
        busy={saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => updateClinicStatus(false)}
      />
    </>
  );
}
