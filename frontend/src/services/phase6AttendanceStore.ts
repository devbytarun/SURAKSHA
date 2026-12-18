import type {
  SiteChallengeRecord,
  AttendanceEventRecord,
  ServiceLedgerEntry,
  OfflineAttendanceDraft,
} from '../types/index.ts';

export interface Phase6AttendanceStoreState {
  challenges: SiteChallengeRecord[];
  events: AttendanceEventRecord[];
  ledger: ServiceLedgerEntry[];
}

const STORAGE_KEY = 'suraksha_phase6_attendance_store_v1';
const OFFLINE_DRAFT_PREFIX = 'suraksha_offline_attendance_drafts_v1_';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

export function createInitialPhase6State(): Phase6AttendanceStoreState {
  return {
    challenges: [],
    events: [],
    ledger: [],
  };
}

let memoryStore: Phase6AttendanceStoreState | null = null;
const memoryDrafts = new Map<string, OfflineAttendanceDraft[]>();

export function getPhase6Store(): Phase6AttendanceStoreState {
  if (hasStorage()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Phase6AttendanceStoreState;
      } catch {
        // Fallback
      }
    }
    const fresh = createInitialPhase6State();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
  if (!memoryStore) {
    memoryStore = createInitialPhase6State();
  }
  return memoryStore;
}

export function savePhase6Store(state: Phase6AttendanceStoreState): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryStore = state;
  }
}

export function getOfflineAttendanceDraftsStore(profileId: string): OfflineAttendanceDraft[] {
  const key = `${OFFLINE_DRAFT_PREFIX}${profileId}`;
  if (hasStorage()) {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as OfflineAttendanceDraft[];
    } catch {
      return [];
    }
  }
  return memoryDrafts.get(profileId) || [];
}

export function saveOfflineAttendanceDraftsStore(
  profileId: string,
  drafts: OfflineAttendanceDraft[]
): void {
  const key = `${OFFLINE_DRAFT_PREFIX}${profileId}`;
  if (hasStorage()) {
    localStorage.setItem(key, JSON.stringify(drafts));
  } else {
    memoryDrafts.set(profileId, drafts);
  }
}

export function resetPhase6AttendanceStore(clearDraftProfiles: string[] = []): Phase6AttendanceStoreState {
  const fresh = createInitialPhase6State();
  savePhase6Store(fresh);
  memoryDrafts.clear();
  if (hasStorage()) {
    for (const p of clearDraftProfiles) {
      localStorage.removeItem(`${OFFLINE_DRAFT_PREFIX}${p}`);
    }
  }
  return fresh;
}
import { localStorage } from '../lib/workspaceStorage.ts';
