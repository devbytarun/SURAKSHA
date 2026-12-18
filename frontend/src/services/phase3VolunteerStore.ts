import type {
  VolunteerProfileRecord,
  VolunteerSkillRecord,
  VolunteerCredentialRecord,
} from '../types/index.ts';

export interface Phase3VolunteerStoreState {
  profiles: VolunteerProfileRecord[];
  skills: VolunteerSkillRecord[];
  credentials: VolunteerCredentialRecord[];
}

const STORAGE_KEY = 'suraksha_phase3_volunteer_store_v1';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

export function createInitialPhase3State(): Phase3VolunteerStoreState {
  const now = '2026-08-14T09:00:00.000Z';
  return {
    profiles: [
      {
        id: 'vol-rohan-himachal',
        profile_id: 'demo-volunteer',
        full_name: 'Rohan Mehra',
        contact_phone: '+91 98160 12345',
        contact_email: 'volunteer@suraksha.demo',
        city: 'Kullu',
        district: 'Kullu',
        state: 'Himachal Pradesh',
        emergency_contact_name: 'Meena Mehra',
        emergency_contact_phone: '+91 98160 99999',
        languages: ['Hindi', 'English', 'Pahari'],
        experience_summary: '2 years community flood relief coordination and shelter kit distribution.',
        availability_status: 'IMMEDIATE',
        availability_hours_per_week: 32,
        participation_mode: 'FIELD',
        affiliation_type: 'NGO_AFFILIATED',
        affiliated_org_id: 'org-himalayan-aid',
        preferred_activities: ['Food & water distribution', 'Relief camp management', 'Survivor documentation'],
        verification_status: 'VERIFIED',
        verified_by: 'demo-admin',
        verified_at: now,
        verification_notes: 'Identity & NGO endorsement verified for field support.',
        consent_location_checkin: false,
        consent_personal_info_org: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vol-ananya-jaipur',
        profile_id: 'vol-jaipur-demo',
        full_name: 'Ananya Rathore',
        contact_phone: '+91 98290 54321',
        contact_email: 'ananya.jaipur@suraksha.demo',
        city: 'Jaipur',
        district: 'Jaipur',
        state: 'Rajasthan',
        emergency_contact_name: 'Devendra Rathore',
        emergency_contact_phone: '+91 98290 11111',
        languages: ['Hindi', 'English'],
        experience_summary: 'Bilingual family helpline volunteer supporting disaster intake remotely from Jaipur.',
        availability_status: 'WEEKDAYS',
        availability_hours_per_week: 16,
        participation_mode: 'CITY_REMOTE',
        affiliation_type: 'INDEPENDENT',
        affiliated_org_id: null,
        preferred_activities: ['Missing-person assistance', 'Family communication', 'Supply coordination'],
        verification_status: 'VERIFIED',
        verified_by: 'demo-admin',
        verified_at: now,
        verification_notes: 'Independent city-desk volunteer identity checked.',
        consent_location_checkin: false,
        consent_personal_info_org: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vol-vikash-mandi',
        profile_id: 'vol-unverified-demo',
        full_name: 'Vikash Verma',
        contact_phone: '+91 98050 22334',
        contact_email: 'vikash.mandi@suraksha.demo',
        city: 'Mandi',
        district: 'Mandi',
        state: 'Himachal Pradesh',
        emergency_contact_name: 'Harish Verma',
        emergency_contact_phone: '+91 98050 88990',
        languages: ['Hindi'],
        experience_summary: 'Self-declared neighborhood first-aid helper awaiting credential inspection.',
        availability_status: 'IMMEDIATE',
        availability_hours_per_week: 24,
        participation_mode: 'FIELD',
        affiliation_type: 'INDEPENDENT',
        affiliated_org_id: null,
        preferred_activities: ['Medical assistance', 'Supply transport'],
        verification_status: 'PENDING_REVIEW',
        verified_by: null,
        verified_at: null,
        verification_notes: null,
        consent_location_checkin: false,
        consent_personal_info_org: false,
        created_at: now,
        updated_at: now,
      },
    ],
    skills: [
      {
        id: 'sk-rohan-logistics',
        volunteer_profile_id: 'vol-rohan-himachal',
        skill_name: 'Relief Camp Logistics & Inventory',
        category: 'LOGISTICS',
        experience_years: 2,
        is_hazardous_skill: false,
        created_at: now,
      },
      {
        id: 'sk-ananya-intake',
        volunteer_profile_id: 'vol-ananya-jaipur',
        skill_name: 'Bilingual Family Intake & Communication',
        category: 'FAMILY_DESK',
        experience_years: 1,
        is_hazardous_skill: false,
        created_at: now,
      },
      {
        id: 'sk-vikash-firstaid',
        volunteer_profile_id: 'vol-vikash-mandi',
        skill_name: 'Trauma First Aid (Self-Declared)',
        category: 'MEDICAL',
        experience_years: 1,
        is_hazardous_skill: true,
        created_at: now,
      },
    ],
    credentials: [
      {
        id: 'cred-rohan-camp',
        volunteer_profile_id: 'vol-rohan-himachal',
        skill_id: 'sk-rohan-logistics',
        credential_title: 'NDMA Community Relief Camp Volunteer Certificate',
        issuer_name: 'Himachal SDMA',
        certificate_number: 'HP-SDMA-2025-118',
        evidence_reference: 'sdma-cert-rohan.pdf',
        issued_at: '2025-05-10',
        expires_at: '2027-05-10',
        status: 'VERIFIED',
        verified_by: 'demo-admin',
        verified_at: now,
        review_notes: 'Verified with SDMA registry roster.',
        created_at: now,
      },
      {
        id: 'cred-vikash-med',
        volunteer_profile_id: 'vol-vikash-mandi',
        skill_id: 'sk-vikash-firstaid',
        credential_title: 'Basic First-Aid Workshop Card',
        issuer_name: 'Local Club Mandi',
        certificate_number: null,
        evidence_reference: 'uploaded-card-scan.jpg',
        issued_at: '2024-02-01',
        expires_at: '2027-02-01',
        status: 'PENDING_REVIEW',
        verified_by: null,
        verified_at: null,
        review_notes: 'Awaiting medical coordinator review; not cleared for medical triage.',
        created_at: now,
      },
    ],
  };
}

let memoryStore: Phase3VolunteerStoreState | null = null;

export function getPhase3Store(): Phase3VolunteerStoreState {
  if (hasStorage()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Phase3VolunteerStoreState;
      } catch {
        // Fallback
      }
    }
    const initial = createInitialPhase3State();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  if (!memoryStore) {
    memoryStore = createInitialPhase3State();
  }
  return memoryStore;
}

export function savePhase3Store(state: Phase3VolunteerStoreState): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryStore = state;
  }
}

export function resetPhase3VolunteerStore(): Phase3VolunteerStoreState {
  const fresh = createInitialPhase3State();
  savePhase3Store(fresh);
  return fresh;
}
import { localStorage } from '../lib/workspaceStorage.ts';
