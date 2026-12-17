import type {
  DisasterRecord,
  DisasterLocationRecord,
  OrganizationRecord,
  OrganizationMembershipRecord,
  ReliefProjectRecord,
  ReliefRequirementRecord,
  RequirementUpdateRecord,
  Phase2AuditLogRecord,
  Profile,
} from '../types/index.ts';

export class Phase2AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Phase2AuthorizationError';
  }
}

export class Phase2ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Phase2ValidationError';
  }
}

export interface Phase2StoreState {
  disasters: DisasterRecord[];
  locations: DisasterLocationRecord[];
  organizations: OrganizationRecord[];
  memberships: OrganizationMembershipRecord[];
  projects: ReliefProjectRecord[];
  requirements: ReliefRequirementRecord[];
  updates: RequirementUpdateRecord[];
  auditLogs: Phase2AuditLogRecord[];
}

const STORAGE_KEY = 'suraksha_phase2_store_v1';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

export function createInitialPhase2State(): Phase2StoreState {
  const now = '2026-08-14T08:00:00.000Z';
  return {
    disasters: [
      {
        id: 'dis-hp-floods-2026',
        code: 'DIS-HP-2026',
        name: 'Himachal Pradesh Monsoon Floods',
        category: 'FLOOD_LANDSLIDE',
        state: 'Himachal Pradesh',
        districts: ['Kullu', 'Mandi', 'Shimla', 'Kinnaur'],
        severity: 'HIGH',
        status: 'ACTIVE',
        summary:
          'Severe flash floods and road washouts across Beas and Sutlej valleys displacing families across highland and riverside settlements.',
        started_at: '2026-08-14',
        created_by: 'demo-admin',
        created_at: now,
        isSimulationBaseline: true,
      },
      {
        id: 'dis-uk-watershed-2026',
        code: 'DIS-UK-2026',
        name: 'Uttarakhand Valley Landslide Watch',
        category: 'FLOOD_LANDSLIDE',
        state: 'Uttarakhand',
        districts: ['Nainital', 'Chamoli', 'Rudraprayag'],
        severity: 'MODERATE',
        status: 'STABILIZING',
        summary:
          'Localized slope instability and highway blockages requiring shelter monitoring, hospital transfers, and family helpline desk coverage.',
        started_at: '2026-08-10',
        created_by: 'demo-admin',
        created_at: now,
        isSimulationBaseline: true,
      },
    ],
    locations: [
      {
        id: 'site-kullu-camp',
        disaster_id: 'dis-hp-floods-2026',
        name: 'Kullu Valley Primary Relief Shelter',
        location_type: 'RELIEF_CAMP',
        city: 'Kullu',
        district: 'Kullu',
        state: 'Himachal Pradesh',
        participation_mode: 'FIELD',
        address_notes: 'Primary arrival camp for displaced riverside families and unaccompanied survivor registration.',
        is_active: true,
        created_by: 'demo-admin',
        created_at: now,
      },
      {
        id: 'site-mandi-hospital',
        disaster_id: 'dis-hp-floods-2026',
        name: 'Mandi Zonal Trauma & Triage Center',
        location_type: 'HOSPITAL',
        city: 'Mandi',
        district: 'Mandi',
        state: 'Himachal Pradesh',
        participation_mode: 'FIELD',
        address_notes: 'Handles critical trauma transfers and non-verbal patient identification logging.',
        is_active: true,
        created_by: 'demo-admin',
        created_at: now,
      },
      {
        id: 'site-shimla-hub',
        disaster_id: 'dis-hp-floods-2026',
        name: 'Shimla State Supply & Logistics Node',
        location_type: 'SUPPLY_HUB',
        city: 'Shimla',
        district: 'Shimla',
        state: 'Himachal Pradesh',
        participation_mode: 'FIELD',
        address_notes: 'Staging point for blankets, drinking water cartons, and district transport convoys.',
        is_active: true,
        created_by: 'demo-admin',
        created_at: now,
      },
      {
        id: 'site-jaipur-desk',
        disaster_id: 'dis-hp-floods-2026',
        name: 'Jaipur City Family Assistance & Dispatch Desk',
        location_type: 'CITY_DESK',
        city: 'Jaipur',
        district: 'Jaipur',
        state: 'Rajasthan',
        participation_mode: 'REMOTE_CITY',
        address_notes: 'City-based volunteers help out-of-state relatives file missing-person reports and supply leads.',
        is_active: true,
        created_by: 'demo-admin',
        created_at: now,
      },
    ],
    organizations: [
      {
        id: 'org-himalayan-aid',
        name: 'Red Cross Society / Himalayan Relief Alliance',
        registration_number: 'NGO-HP-2019-4412',
        org_type: 'NGO',
        state: 'Himachal Pradesh',
        city: 'Kullu',
        contact_email: 'ops@himalayan-relief.demo',
        contact_phone: '+91 98100 00002',
        verification_status: 'VERIFIED',
        verified_by: 'demo-admin',
        verified_at: now,
        verification_notes: 'Baseline verified humanitarian partner for scenario operations.',
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'org-seva-jaipur',
        name: 'Jaipur Citizen Relief Foundation',
        registration_number: 'NGO-RJ-2023-8820',
        org_type: 'NGO',
        state: 'Rajasthan',
        city: 'Jaipur',
        contact_email: 'desk@jaipur-seva.demo',
        contact_phone: '+91 98290 11223',
        verification_status: 'PENDING_REVIEW',
        verified_by: null,
        verified_at: null,
        verification_notes: null,
        created_by: 'demo-volunteer',
        created_at: now,
      },
    ],
    memberships: [
      {
        id: 'mem-1',
        organization_id: 'org-himalayan-aid',
        profile_id: 'demo-ngo',
        member_role: 'ORG_ADMIN',
        status: 'ACTIVE',
        granted_by: 'demo-admin',
        created_at: now,
      },
      {
        id: 'mem-2',
        organization_id: 'org-himalayan-aid',
        profile_id: 'demo-army_rescue',
        member_role: 'COORDINATOR',
        status: 'ACTIVE',
        granted_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'mem-3',
        organization_id: 'org-seva-jaipur',
        profile_id: 'demo-volunteer',
        member_role: 'ORG_ADMIN',
        status: 'ACTIVE',
        granted_by: 'demo-volunteer',
        created_at: now,
      },
    ],
    projects: [
      {
        id: 'proj-kullu-kitchen',
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-kullu-camp',
        title: 'Kullu Valley Food & Shelter Operations',
        description: 'Daily cooked meals, bottled drinking water, and shelter registration desk.',
        is_general_humanitarian: false,
        status: 'ACTIVE',
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'proj-himalayan-internal-draft',
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-shimla-hub',
        title: 'Confidential Cold-Weather Medical Cache Allocation',
        description: 'Internal pre-positioning plan visible strictly to Himalayan Relief Alliance members and ADMIN.',
        is_general_humanitarian: false,
        status: 'DRAFT',
        created_by: 'demo-ngo',
        created_at: now,
      },
    ],
    requirements: [
      {
        id: 'req-mandi-medical',
        disaster_id: 'dis-hp-floods-2026',
        project_id: 'proj-kullu-kitchen',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-mandi-hospital',
        title: 'Certified Emergency First-Aid & Triage Support',
        category: 'MEDICAL',
        target_quantity: 6,
        unit: 'verified medical volunteers',
        fulfilled_quantity: 1,
        required_verified_skill: 'Verified Medical / First-Aid Credential',
        safety_tier: 'QUALIFIED_ONLY',
        participation_mode: 'FIELD',
        status: 'OPEN',
        claimed_by_org_id: null,
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'req-kullu-food',
        disaster_id: 'dis-hp-floods-2026',
        project_id: 'proj-kullu-kitchen',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-kullu-camp',
        title: 'Food Packet & Clean Water Distribution Shift',
        category: 'FOOD_WATER',
        target_quantity: 500,
        unit: 'food packets',
        fulfilled_quantity: 120,
        required_verified_skill: null,
        safety_tier: 'STANDARD',
        participation_mode: 'FIELD',
        status: 'PARTIAL',
        claimed_by_org_id: 'org-himalayan-aid',
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'req-jaipur-family-desk',
        disaster_id: 'dis-hp-floods-2026',
        project_id: 'proj-kullu-kitchen',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-jaipur-desk',
        title: 'Bilingual Missing-Person Intake & Family Help Desk',
        category: 'MISSING_DESK',
        target_quantity: 8,
        unit: 'city desk volunteers',
        fulfilled_quantity: 0,
        required_verified_skill: null,
        safety_tier: 'STANDARD',
        participation_mode: 'CITY_REMOTE',
        status: 'OPEN',
        claimed_by_org_id: null,
        created_by: 'demo-ngo',
        created_at: now,
      },
      {
        id: 'req-shimla-kits',
        disaster_id: 'dis-hp-floods-2026',
        project_id: 'proj-kullu-kitchen',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-shimla-hub',
        title: 'Blanket & Dry Ration Shelter Kits',
        category: 'LOGISTICS',
        target_quantity: 200,
        unit: 'shelter kits',
        fulfilled_quantity: 75,
        required_verified_skill: null,
        safety_tier: 'STANDARD',
        participation_mode: 'FIELD',
        status: 'PARTIAL',
        claimed_by_org_id: 'org-himalayan-aid',
        created_by: 'demo-ngo',
        created_at: now,
      },
    ],
    updates: [
      {
        id: 'upd-init-1',
        requirement_id: 'req-kullu-food',
        organization_id: 'org-himalayan-aid',
        actor_profile_id: 'demo-ngo',
        update_type: 'PROGRESS',
        quantity_delta: 120,
        note: 'First convoy of 120 packets staged at Kullu camp warehouse.',
        created_at: now,
      },
    ],
    auditLogs: [],
  };
}

let memoryStore: Phase2StoreState | null = null;

export function getPhase2Store(): Phase2StoreState {
  if (hasStorage()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Phase2StoreState;
      } catch {
        // Fallback to clean baseline
      }
    }
    const initial = createInitialPhase2State();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  if (!memoryStore) {
    memoryStore = createInitialPhase2State();
  }
  return memoryStore;
}

export function savePhase2Store(state: Phase2StoreState): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryStore = state;
  }
}

export function resetPhase2Store(): Phase2StoreState {
  const fresh = createInitialPhase2State();
  savePhase2Store(fresh);
  return fresh;
}

export function requireApprovedActor(actor: Profile | null | undefined): Profile {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required for this operation.');
  }
  if (actor.verification_status !== 'APPROVED') {
    throw new Phase2AuthorizationError(
      `Account verification status "${actor.verification_status}" cannot perform operational actions.`
    );
  }
  return actor;
}

export function newPhase2Id(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
