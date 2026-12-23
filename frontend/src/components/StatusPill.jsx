import { useLanguage } from '../context/LanguageContext';

const PILL_CLASS_MAP = {
  Completed: 'done',
  'In consultation': 'consult',
  Cancelled: 'cancelled',
  Waiting: 'waiting',
  Available: 'done',
  'On break': 'waiting',
  Unavailable: 'cancelled'
};

export function StatusPill({ status }) {
  const { t } = useLanguage();
  const cssClass = PILL_CLASS_MAP[status] || 'waiting';

  return (
    <span className={`pill ${cssClass}`}>
      <span className="pill-dot" aria-hidden="true" />
      {t(status)}
    </span>
  );
}
