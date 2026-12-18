// ============================================================
// Suraksha - Disaster Blackout Offline Sync Engine
// Queues disaster reports during cellular blackouts and
// safely batch-synchronizes with the Suraksha backend API upon reconnection.
// ============================================================

import type { Case, CreateCaseWithReportInput, PersonAttributes, Report } from '../types/index.ts';
import { apiRequest, canUseBackendApi } from './apiClient.ts';
import { notifyStoreUpdated } from './storeEvents.ts';
import { getLocalCases, replaceLocalCases, type FullCaseData } from '../services/caseService.ts';

export interface OfflineQueuedReport {
  id: string; // client-generated temporary ID
  queuedAt: string;
  payload: CreateCaseWithReportInput;
  syncStatus: 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED';
  error?: string;
  serverCaseUid?: string;
}

const STORAGE_KEY = 'suraksha_offline_queue_v1';

/**
 * Storage adapter that works in both browser localStorage and memory (for Node/tests).
 */
class OfflineStorageAdapter {
  private memStore: Map<string, string> = new Map();

  getItem(key: string): string | null {
    if (typeof window !== 'undefined' && localStorage) {
      return localStorage.getItem(key);
    }
    return this.memStore.get(key) || null;
  }

  setItem(key: string, value: string): void {
    if (typeof window !== 'undefined' && localStorage) {
      localStorage.setItem(key, value);
    } else {
      this.memStore.set(key, value);
    }
  }

  clear(): void {
    if (typeof window !== 'undefined' && localStorage) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      this.memStore.clear();
    }
  }
}

export const offlineStorage = new OfflineStorageAdapter();

/**
 * Adds an intake report to the offline queue when internet is unavailable.
 */
export function enqueueOfflineReport(report: CreateCaseWithReportInput): OfflineQueuedReport {
  const queued: OfflineQueuedReport = {
    id: `OFFLINE-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    queuedAt: new Date().toISOString(),
    payload: report,
    syncStatus: 'PENDING',
  };

  const current = getOfflineQueue();
  current.push(queued);
  offlineStorage.setItem(STORAGE_KEY, JSON.stringify(current));

  return queued;
}

/**
 * Retrieves all currently queued offline reports.
 */
export function getOfflineQueue(): OfflineQueuedReport[] {
  const raw = offlineStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as OfflineQueuedReport[];
  } catch {
    return [];
  }
}

/**
 * Returns count of pending offline reports awaiting synchronization.
 */
export function getPendingOfflineCount(): number {
  return getOfflineQueue().filter((q) => q.syncStatus === 'PENDING' || q.syncStatus === 'FAILED').length;
}

export interface SyncBatchResult {
  totalProcessed: number;
  syncedCount: number;
  failedCount: number;
  syncedReports: { offlineId: string; serverCaseUid: string }[];
  errors: { offlineId: string; error: string }[];
}

/**
 * Synchronizes all pending offline reports with the backend API.
 * Calls POST /api/cases for each item with p_client_event_id idempotency and updates local status.
 */
export async function flushOfflineQueue(): Promise<SyncBatchResult> {
  const queue = getOfflineQueue();
  const pending = queue.filter((item) => item.syncStatus === 'PENDING' || item.syncStatus === 'FAILED');

  const result: SyncBatchResult = {
    totalProcessed: pending.length,
    syncedCount: 0,
    failedCount: 0,
    syncedReports: [],
    errors: [],
  };

  if (pending.length === 0) return result;

  if (!canUseBackendApi()) {
    for (const item of pending) {
      item.syncStatus = 'FAILED';
      item.error = 'Backend API unavailable in non-browser environment.';
      result.failedCount++;
      result.errors.push({ offlineId: item.id, error: item.error });
    }
    offlineStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    return result;
  }

  for (const item of pending) {
    item.syncStatus = 'SYNCING';
    try {
      const res = await apiRequest<{
        success: boolean;
        caseId?: string;
        caseUid?: string;
        case?: Case;
        report?: Report;
        attributes?: PersonAttributes;
      }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          ...item.payload,
          p_client_event_id: item.payload.p_client_event_id || item.id,
        }),
      });

      const caseUid = res.caseUid || res.case?.case_uid || 'SURAKSHA-ASSIGNED';
      if (res.case && res.report && res.attributes) {
        const bundle: FullCaseData = {
          case: res.case,
          report: res.report,
          attributes: res.attributes,
        };
        const current = getLocalCases().filter((c) => c.case.id !== bundle.case.id);
        replaceLocalCases([bundle, ...current]);
      }

      item.syncStatus = 'SYNCED';
      item.serverCaseUid = caseUid;
      item.error = undefined;
      result.syncedCount++;
      result.syncedReports.push({ offlineId: item.id, serverCaseUid: caseUid });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      item.syncStatus = 'FAILED';
      item.error = msg;
      result.failedCount++;
      result.errors.push({ offlineId: item.id, error: msg });
    }
  }

  offlineStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  if (result.syncedCount > 0) {
    notifyStoreUpdated();
  }
  return result;
}

/**
 * Initializes automatic background sync on browser reconnection.
 */
export function initAutoSync(onSyncComplete?: (result: SyncBatchResult) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = async () => {
    if (getPendingOfflineCount() > 0) {
      const result = await flushOfflineQueue();
      if (onSyncComplete) onSyncComplete(result);
    }
  };

  window.addEventListener('online', handleOnline);
  return () => window.removeEventListener('online', handleOnline);
}
import { localStorage } from './workspaceStorage.ts';
