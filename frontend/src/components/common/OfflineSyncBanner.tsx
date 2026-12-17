import React, { useState, useEffect } from 'react';
import { getOfflineQueue, flushOfflineQueue, OfflineQueuedReport } from '../../lib/offline-sync.ts';
import { Database, RefreshCw, CheckCircle2, X } from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

export const OfflineSyncBanner: React.FC = () => {
  const [queue, setQueue] = useState<OfflineQueuedReport[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const refreshQueue = () => {
    try {
      const items = getOfflineQueue();
      setQueue(items.filter((i) => i.syncStatus !== 'SYNCED'));
    } catch {
      setQueue([]);
    }
  };

  useEffect(() => {
    refreshQueue();
    const interval = setInterval(refreshQueue, 5000);
    return () => clearInterval(interval);
  }, []);

  if (queue.length === 0 && !syncResult) {
    return null;
  }

  const handleSyncAll = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const results = await flushOfflineQueue();
      setSyncResult(`Synchronized ${results.syncedCount} of ${results.totalProcessed} offline reports.`);
      refreshQueue();
    } catch {
      setSyncResult('Sync interrupted. Reports remain saved in local storage.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-[#fdf6e7] border-b border-[#ebd4a4] text-[#855200] px-4 py-2.5 text-xs" role="status" aria-live="polite">
      <div className="container-suraksha flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Database className="w-4 h-4 text-[#855200] shrink-0" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#141814]">Offline Blackout Queue:</span>{' '}
            <span>
              {queue.length} report{queue.length === 1 ? '' : 's'} queued locally during network disruption.
            </span>
          </div>
          <Badge variant="pending" size="sm">
            Local Storage
          </Badge>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {syncResult ? (
            <div className="flex items-center gap-1.5 text-[#1d5e2c] font-medium text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{syncResult}</span>
              <button
                type="button"
                onClick={() => setSyncResult(null)}
                className="text-[#646a63] hover:text-[#141814] p-1 rounded"
                aria-label="Dismiss sync notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <Button
              variant="brand"
              size="sm"
              isLoading={syncing}
              onClick={handleSyncAll}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync to Grid
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
