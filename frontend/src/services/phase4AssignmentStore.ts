import type {
  VolunteerShiftRecord,
  VolunteerApplicationRecord,
  VolunteerAssignmentRecord,
} from '../types/index.ts';

export interface Phase4AssignmentStoreState {
  shifts: VolunteerShiftRecord[];
  applications: VolunteerApplicationRecord[];
  assignments: VolunteerAssignmentRecord[];
}

const STORAGE_KEY = 'suraksha_phase4_assignment_store_v1';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

// Known city reference coordinates for offline fallback distance estimation (optional; GPS never mandatory)
export const KNOWN_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  kullu: { lat: 31.9579, lng: 77.1095 },
  bhuntar: { lat: 31.8842, lng: 77.1511 },
  mandi: { lat: 31.7087, lng: 76.9318 },
  nerchowk: { lat: 31.664, lng: 76.915 },
  shimla: { lat: 31.1048, lng: 77.1734 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  jorhat: { lat: 26.7509, lng: 94.2037 },
  delhi: { lat: 28.6139, lng: 77.209 },
};

export function createInitialPhase4State(): Phase4AssignmentStoreState {
  const now = '2026-08-14T10:00:00.000Z';
  return {
    shifts: [
      {
        id: 'shift-mandi-medical',
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        project_id: 'proj-kullu-kitchen',
        requirement_id: 'req-mandi-medical',
        location_id: 'site-mandi-hospital',
        site_city: 'Mandi',
        site_state: 'Himachal Pradesh',
        site_lat: 31.7087,
        site_lng: 76.9318,
        title: 'Mandi Hospital Emergency Triage Shift',
        description: 'Support clinical triage desk and wound care beside Mandi Trauma doctors.',
        participation_mode: 'FIELD',
        affiliation_policy: 'ANY_VERIFIED',
        required_skill_category: 'MEDICAL',
        required_credential_keyword: 'first|aid|medical|trauma|nurse|doctor|paramedic',
        safety_tier: 'QUALIFIED_ONLY',
        min_hours_required: 4,
        starts_at: '2026-08-15T09:00:00.000Z',
        ends_at: '2026-08-15T15:00:00.000Z',
        max_capacity: 2,
        assigned_count: 0,
        service_radius_km: 50,
        status: 'OPEN',
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'shift-kullu-food',
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        project_id: 'proj-kullu-kitchen',
        requirement_id: 'req-kullu-food',
        location_id: 'site-kullu-camp',
        site_city: 'Kullu',
        site_state: 'Himachal Pradesh',
        site_lat: 31.9579,
        site_lng: 77.1095,
        title: 'Kullu Camp Food & Drinking Water Dispatch',
        description: 'Distribute 500 clean meal and drinking water kits to evacuated families.',
        participation_mode: 'FIELD',
        affiliation_policy: 'ANY_VERIFIED',
        required_skill_category: 'LOGISTICS',
        required_credential_keyword: null,
        safety_tier: 'STANDARD',
        min_hours_required: 4,
        starts_at: '2026-08-15T08:00:00.000Z',
        ends_at: '2026-08-15T14:00:00.000Z',
        max_capacity: 5,
        assigned_count: 0,
        service_radius_km: 60,
        status: 'OPEN',
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'shift-jaipur-desk',
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        project_id: 'proj-kullu-kitchen',
        requirement_id: 'req-jaipur-family-desk',
        location_id: 'site-jaipur-desk',
        site_city: 'Jaipur',
        site_state: 'Rajasthan',
        site_lat: 26.9124,
        site_lng: 75.7873,
        title: 'Jaipur Remote Missing-Person Intake Desk',
        description: 'Assist families in Jaipur filing Hindi/English missing reports for relatives in Himachal.',
        participation_mode: 'CITY_REMOTE',
        affiliation_policy: 'ANY_VERIFIED',
        required_skill_category: 'FAMILY_DESK',
        required_credential_keyword: null,
        safety_tier: 'STANDARD',
        min_hours_required: 4,
        starts_at: '2026-08-15T10:00:00.000Z',
        ends_at: '2026-08-15T16:00:00.000Z',
        max_capacity: 4,
        assigned_count: 0,
        service_radius_km: 100,
        status: 'OPEN',
        created_by: 'demo-ngo',
        created_at: now,
      },
    ],
    applications: [],
    assignments: [],
  };
}

let memoryStore: Phase4AssignmentStoreState | null = null;

export function getPhase4Store(): Phase4AssignmentStoreState {
  if (hasStorage()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Phase4AssignmentStoreState;
      } catch {
        // Fallback
      }
    }
    const initial = createInitialPhase4State();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  if (!memoryStore) {
    memoryStore = createInitialPhase4State();
  }
  return memoryStore;
}

export function savePhase4Store(state: Phase4AssignmentStoreState): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryStore = state;
  }
}

export function resetPhase4AssignmentStore(): Phase4AssignmentStoreState {
  const fresh = createInitialPhase4State();
  savePhase4Store(fresh);
  return fresh;
}
import { localStorage } from '../lib/workspaceStorage.ts';
