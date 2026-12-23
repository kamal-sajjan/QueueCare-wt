import { useLanguage } from '../context/LanguageContext';

export function LiveSyncControl({
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
  lastUpdated,
  refreshing = false
}) {
  const { t } = useLanguage();

  return (
    <div className="sync-bar">
      <span
        className={`live-dot ${autoRefresh ? '' : 'paused'}`}
        aria-hidden="true"
      />
      <button
        type="button"
        className="btn secondary sm"
        style={{ minHeight: '26px', padding: '2px 8px', borderRadius: '999px' }}
        onClick={onToggleAutoRefresh}
        title="Toggle 15-second live polling"
      >
        {autoRefresh ? t('Live Sync ON') : t('Live Sync OFF')}
      </button>
      {lastUpdated && (
        <span className="tabular" style={{ fontSize: '11px' }}>
          {lastUpdated}
        </span>
      )}
      <button
        type="button"
        className="btn secondary sm"
        style={{ minHeight: '26px', padding: '2px 9px', borderRadius: '999px' }}
        disabled={refreshing}
        onClick={onRefresh}
      >
        {refreshing ? '...' : t('Refresh')}
      </button>
    </div>
  );
}
