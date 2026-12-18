import type { ReliefDeliveryRecord, SponsorAllocationRecord } from '../types/index.ts';

export interface Phase7OpsStoreState {
  deliveries: ReliefDeliveryRecord[];
  allocations: SponsorAllocationRecord[];
}

const STORAGE_KEY = 'suraksha_phase7_ops_store_v1';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

export function createInitialPhase7State(): Phase7OpsStoreState {
  const now = '2026-08-14T11:00:00.000Z';
  return {
    deliveries: [],
    allocations: [
      {
        id: 'alloc-hp-kullu-csr',
        sponsor_name: 'Himalayan Stewardship CSR Trust (Baseline)',
        sponsor_profile_id: 'demo-csr',
        project_id: 'proj-kullu-kitchen',
        organization_id: 'org-himalayan-aid',
        disaster_id: 'dis-hp-floods-2026',
        reporting_period: 'Q3 2026',
        committed_scope_note: 'Kullu Valley emergency food kitchen & hydration support.',
        created_by: 'demo-admin',
        created_at: now,
      },
    ],
  };
}

let memoryStore: Phase7OpsStoreState | null = null;

export function getPhase7Store(): Phase7OpsStoreState {
  if (hasStorage()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Phase7OpsStoreState;
      } catch {
        // Fallback
      }
    }
    const fresh = createInitialPhase7State();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
  if (!memoryStore) {
    memoryStore = createInitialPhase7State();
  }
  return memoryStore;
}

export function savePhase7Store(state: Phase7OpsStoreState): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryStore = state;
  }
}

export function resetPhase7Store(): Phase7OpsStoreState {
  const fresh = createInitialPhase7State();
  savePhase7Store(fresh);
  return fresh;
}
import { localStorage } from '../lib/workspaceStorage.ts';
