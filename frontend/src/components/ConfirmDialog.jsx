import { useLanguage } from '../context/LanguageContext';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel
}) {
  const { t } = useLanguage();

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={event => {
        if (event.target === event.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <section
        className="panel modal-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmDialogTitle"
      >
        <h2 id="confirmDialogTitle">{title}</h2>
        <p className="muted" style={{ fontSize: '14px', lineHeight: 1.6 }}>
          {message}
        </p>

        <div className="btn-group" style={{ justifyContent: 'flex-end', marginTop: '20px' }}>
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {t(cancelLabel)}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'danger-solid' : ''}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Working...' : t(confirmLabel)}
          </button>
        </div>
      </section>
    </div>
  );
}
