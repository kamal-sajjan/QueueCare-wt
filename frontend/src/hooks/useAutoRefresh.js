import { useCallback, useEffect, useState } from 'react';

function formatTime(date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * Coordinates manual refresh, 15-second auto-polling, and last-updated display
 * without triggering blocking loading screens during silent refreshes.
 */
export function useAutoRefresh(fetcher, intervalMs = 15000) {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');

  const triggerRefresh = useCallback(
    async (silent = false) => {
      if (!silent) {
        setRefreshing(true);
      }
      try {
        await fetcher({ silent });
        setLastUpdated(formatTime(new Date()));
      } finally {
        if (!silent) {
          setRefreshing(false);
        }
      }
    },
    [fetcher]
  );

  useEffect(() => {
    triggerRefresh(false);
  }, [triggerRefresh]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      triggerRefresh(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoRefresh, intervalMs, triggerRefresh]);

  return {
    autoRefresh,
    toggleAutoRefresh: () => setAutoRefresh(prev => !prev),
    refreshing,
    lastUpdated,
    refreshNow: () => triggerRefresh(false)
  };
}
