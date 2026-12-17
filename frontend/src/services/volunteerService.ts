import type {
  Profile,
  VolunteerProfileRecord,
  VolunteerSkillRecord,
  VolunteerCredentialRecord,
  VolunteerVerificationStatus,
  CredentialVerificationStatus,
  VolunteerParticipationMode,
  VolunteerAffiliationType,
  VolunteerAvailabilityStatus,
  VolunteerSkillCategory,
  DiscoveredOpportunity,
  ReliefRequirementCategory,
} from '../types/index.ts';
import {
  getPhase2Store,
  savePhase2Store,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';
import { getPhase3Store, savePhase3Store } from './phase3VolunteerStore.ts';

export interface RegisterVolunteerInput {
  full_name: string;
  contact_phone?: string;
  contact_email?: string;
  city: string;
  district?: string;
  state: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  languages: string[];
  experience_summary?: string;
  availability_status: VolunteerAvailabilityStatus;
  availability_hours_per_week?: number;
  participation_mode: VolunteerParticipationMode;
  affiliation_type: VolunteerAffiliationType;
  affiliated_org_id?: string | null;
  preferred_activities: string[];
  consent_location_checkin: boolean;
  consent_personal_info_org: boolean;
  submitForReview?: boolean;
}

export interface AddVolunteerSkillInput {
  skill_name: string;
  category: VolunteerSkillCategory;
  experience_years?: number;
  is_hazardous_skill?: boolean;
}

export interface SubmitCredentialInput {
  skill_id?: string | null;
  credential_title: string;
  issuer_name: string;
  certificate_number?: string;
  evidence_reference?: string;
  issued_at?: string;
  expires_at?: string;
}

export interface OpportunityDiscoveryFilters {
  disasterId?: string;
  state?: string;
  city?: string;
  mode?: 'ALL' | 'FIELD' | 'CITY_REMOTE';
  category?: ReliefRequirementCategory | 'ALL';
}

function appendAudit(actorId: string, action: string, entityType: string, entityId: string, notes: string) {
  const p2 = getPhase2Store();
  p2.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      notes,
      created_at: new Date().toISOString(),
    },
    ...p2.auditLogs,
  ];
  savePhase2Store(p2);
}

function isActorAffiliatedCoordinator(actor: Profile, orgId: string | null): boolean {
  if (!orgId || actor.verification_status !== 'APPROVED') return false;
  const p2 = getPhase2Store();
  return p2.memberships.some(
    (m) =>
      m.organization_id === orgId &&
      m.profile_id === actor.id &&
      m.status === 'ACTIVE' &&
      ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'].includes(m.member_role)
  );
}

export function registerOrUpdateVolunteerProfile(
  actor: Profile | null | undefined,
  input: RegisterVolunteerInput
): VolunteerProfileRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to register volunteer profile.');
  }

  if (!input.full_name.trim() || !input.city.trim() || !input.state.trim()) {
    throw new Phase2ValidationError('Full name, city, and state are required.');
  }

  if (input.affiliation_type === 'NGO_AFFILIATED') {
    if (!input.affiliated_org_id) {
      throw new Phase2ValidationError('NGO-affiliated volunteers must select an organization.');
    }
    const p2 = getPhase2Store();
    if (!p2.organizations.some((o) => o.id === input.affiliated_org_id)) {
      throw new Phase2ValidationError('Selected NGO organization does not exist.');
    }
  }

  const hours = input.availability_hours_per_week ?? 8;
  if (hours < 0 || hours > 168) {
    throw new Phase2ValidationError('Weekly availability hours must be between 0 and 168.');
  }

  const store = getPhase3Store();
  const idx = store.profiles.findIndex((vp) => vp.profile_id === actor.id);
  const now = new Date().toISOString();

  // Volunteers NEVER auto-verify or elevate themselves on registration/update
  const existing = idx >= 0 ? store.profiles[idx] : null;
  const nextStatus: VolunteerVerificationStatus = existing
    ? existing.verification_status === 'VERIFIED' &&
      existing.affiliation_type === input.affiliation_type &&
      existing.affiliated_org_id === (input.affiliated_org_id || null)
      ? 'VERIFIED'
      : input.submitForReview
      ? 'PENDING_REVIEW'
      : existing.verification_status === 'SUSPENDED' || existing.verification_status === 'REJECTED'
      ? existing.verification_status
      : 'PENDING_REVIEW'
    : input.submitForReview
    ? 'PENDING_REVIEW'
    : 'UNVERIFIED';

  const record: VolunteerProfileRecord = {
    id: existing ? existing.id : newPhase2Id('vol'),
    profile_id: actor.id,
    full_name: input.full_name.trim(),
    contact_phone: input.contact_phone?.trim() || null,
    contact_email: input.contact_email?.trim() || null,
    city: input.city.trim(),
    district: (input.district || input.city).trim(),
    state: input.state.trim(),
    emergency_contact_name: input.emergency_contact_name?.trim() || null,
    emergency_contact_phone: input.emergency_contact_phone?.trim() || null,
    languages: input.languages.map((l) => l.trim()).filter(Boolean),
    experience_summary: input.experience_summary?.trim() || '',
    availability_status: input.availability_status,
    availability_hours_per_week: hours,
    participation_mode: input.participation_mode,
    affiliation_type: input.affiliation_type,
    affiliated_org_id: input.affiliation_type === 'NGO_AFFILIATED' ? input.affiliated_org_id || null : null,
    preferred_activities: input.preferred_activities.map((a) => a.trim()).filter(Boolean),
    verification_status: nextStatus,
    verified_by: nextStatus === 'VERIFIED' && existing ? existing.verified_by : null,
    verified_at: nextStatus === 'VERIFIED' && existing ? existing.verified_at : null,
    verification_notes: nextStatus === 'VERIFIED' && existing ? existing.verification_notes : null,
    consent_location_checkin: Boolean(input.consent_location_checkin),
    consent_personal_info_org: Boolean(input.consent_personal_info_org),
    created_at: existing ? existing.created_at : now,
    updated_at: now,
  };

  if (idx >= 0) {
    store.profiles[idx] = record;
  } else {
    store.profiles = [record, ...store.profiles];
  }
  savePhase3Store(store);
  return record;
}

export function updateVolunteerAvailability(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  availabilityStatus: VolunteerAvailabilityStatus,
  hoursPerWeek: number
): VolunteerProfileRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required.');
  }
  if (hoursPerWeek < 0 || hoursPerWeek > 168) {
    throw new Phase2ValidationError('Weekly hours must be between 0 and 168.');
  }

  const store = getPhase3Store();
  const idx = store.profiles.findIndex((vp) => vp.id === volunteerProfileId);
  if (idx === -1) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  const target = store.profiles[idx];
  if (target.profile_id !== actor.id && actor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only the volunteer themselves (or ADMIN) can update availability.');
  }

  const updated: VolunteerProfileRecord = {
    ...target,
    availability_status: availabilityStatus,
    availability_hours_per_week: hoursPerWeek,
    updated_at: new Date().toISOString(),
  };
  store.profiles[idx] = updated;
  savePhase3Store(store);
  return updated;
}

export function addVolunteerSkill(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  input: AddVolunteerSkillInput
): VolunteerSkillRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required.');
  }
  if (!input.skill_name.trim()) {
    throw new Phase2ValidationError('Skill name is required.');
  }

  const store = getPhase3Store();
  const vp = store.profiles.find((p) => p.id === volunteerProfileId);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }
  if (vp.profile_id !== actor.id) {
    throw new Phase2AuthorizationError('Only the volunteer owner can declare skills on their profile.');
  }

  const skill: VolunteerSkillRecord = {
    id: newPhase2Id('sk'),
    volunteer_profile_id: volunteerProfileId,
    skill_name: input.skill_name.trim(),
    category: input.category,
    experience_years: Math.max(0, input.experience_years ?? 0),
    is_hazardous_skill: Boolean(
      input.is_hazardous_skill || input.category === 'MEDICAL' || input.category === 'RESCUE'
    ),
    created_at: new Date().toISOString(),
  };

  store.skills = [...store.skills, skill];
  savePhase3Store(store);
  return skill;
}

export function submitVolunteerCredential(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  input: SubmitCredentialInput
): VolunteerCredentialRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required.');
  }
  if (!input.credential_title.trim() || !input.issuer_name.trim()) {
    throw new Phase2ValidationError('Credential title and issuer name are required.');
  }

  const store = getPhase3Store();
  const vp = store.profiles.find((p) => p.id === volunteerProfileId);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }
  if (vp.profile_id !== actor.id) {
    throw new Phase2AuthorizationError('Only the volunteer owner can submit credentials.');
  }

  const hasEvidence = Boolean(input.evidence_reference?.trim() || input.certificate_number?.trim());
  const cred: VolunteerCredentialRecord = {
    id: newPhase2Id('cred'),
    volunteer_profile_id: volunteerProfileId,
    skill_id: input.skill_id || null,
    credential_title: input.credential_title.trim(),
    issuer_name: input.issuer_name.trim(),
    certificate_number: input.certificate_number?.trim() || null,
    evidence_reference: input.evidence_reference?.trim() || null,
    issued_at: input.issued_at || null,
    expires_at: input.expires_at || null,
    // Strictly never auto-verified
    status: hasEvidence ? 'PENDING_REVIEW' : 'SELF_DECLARED',
    verified_by: null,
    verified_at: null,
    review_notes: hasEvidence
      ? 'Submitted with evidence reference; awaiting independent verification.'
      : 'Self-declared entry only; supporting evidence needed before verification.',
    created_at: new Date().toISOString(),
  };

  store.credentials = [cred, ...store.credentials];
  savePhase3Store(store);
  return cred;
}

export function verifyVolunteerProfile(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  nextStatus: VolunteerVerificationStatus,
  notes?: string
): VolunteerProfileRecord {
  if (!actor || actor.verification_status !== 'APPROVED' || actor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only approved ADMIN officers can verify or suspend volunteer profiles.');
  }

  const store = getPhase3Store();
  const idx = store.profiles.findIndex((vp) => vp.id === volunteerProfileId);
  if (idx === -1) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  const target = store.profiles[idx];
  if (target.profile_id === actor.id && nextStatus === 'VERIFIED') {
    throw new Phase2AuthorizationError('Self-verification prohibited: user cannot verify their own volunteer profile.');
  }

  const now = new Date().toISOString();
  const updated: VolunteerProfileRecord = {
    ...target,
    verification_status: nextStatus,
    verified_by: actor.id,
    verified_at: now,
    verification_notes: notes?.trim() || null,
    updated_at: now,
  };
  store.profiles[idx] = updated;
  savePhase3Store(store);
  appendAudit(actor.id, 'VERIFY_VOLUNTEER_PROFILE', 'volunteer_profiles', volunteerProfileId, `${updated.full_name} -> ${nextStatus}`);
  return updated;
}

export function reviewVolunteerCredential(
  actor: Profile | null | undefined,
  credentialId: string,
  nextStatus: CredentialVerificationStatus,
  notes?: string
): VolunteerCredentialRecord {
  if (!actor || actor.verification_status !== 'APPROVED') {
    throw new Phase2AuthorizationError('Approved verifier account required.');
  }

  const store = getPhase3Store();
  const idx = store.credentials.findIndex((c) => c.id === credentialId);
  if (idx === -1) {
    throw new Phase2ValidationError('Credential not found.');
  }

  const targetCred = store.credentials[idx];
  const vp = store.profiles.find((p) => p.id === targetCred.volunteer_profile_id);
  if (!vp) {
    throw new Phase2ValidationError('Associated volunteer profile not found.');
  }

  if (vp.profile_id === actor.id) {
    throw new Phase2AuthorizationError('Self-approval prohibited: volunteers cannot verify their own credentials.');
  }

  const isAdmin = actor.role === 'ADMIN';
  const isAffiliatedNgo =
    vp.affiliation_type === 'NGO_AFFILIATED' &&
    vp.consent_personal_info_org &&
    isActorAffiliatedCoordinator(actor, vp.affiliated_org_id);

  if (!isAdmin && !isAffiliatedNgo) {
    throw new Phase2AuthorizationError(
      'Cross-organization isolation: only ADMIN or the consented affiliated NGO coordinator can review this credential.'
    );
  }

  const now = new Date().toISOString();
  const updated: VolunteerCredentialRecord = {
    ...targetCred,
    status: nextStatus,
    verified_by: actor.id,
    verified_at: now,
    review_notes: notes?.trim() || null,
  };
  store.credentials[idx] = updated;
  savePhase3Store(store);
  appendAudit(actor.id, 'REVIEW_VOLUNTEER_CREDENTIAL', 'volunteer_credentials', credentialId, `${updated.credential_title} -> ${nextStatus}`);
  return updated;
}

export function getVolunteerProfileForActor(
  actor: Profile | null | undefined,
  volunteerProfileId: string
): VolunteerProfileRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to view detailed volunteer profiles.');
  }

  const store = getPhase3Store();
  const vp = store.profiles.find((p) => p.id === volunteerProfileId);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  const isSelf = vp.profile_id === actor.id;
  const isAdmin = actor.role === 'ADMIN' && actor.verification_status === 'APPROVED';
  const isConsentedOrg =
    vp.consent_personal_info_org && isActorAffiliatedCoordinator(actor, vp.affiliated_org_id);

  if (!isSelf && !isAdmin && !isConsentedOrg) {
    throw new Phase2AuthorizationError(
      'Privacy & consent boundary: private volunteer profile requires owner, ADMIN, or consented NGO affiliation.'
    );
  }

  return vp;
}

export function getOwnVolunteerBundle(profileId: string): {
  profile: VolunteerProfileRecord | null;
  skills: VolunteerSkillRecord[];
  credentials: VolunteerCredentialRecord[];
} {
  const store = getPhase3Store();
  const profile = store.profiles.find((vp) => vp.profile_id === profileId) || null;
  if (!profile) {
    return { profile: null, skills: [], credentials: [] };
  }
  return {
    profile,
    skills: store.skills.filter((s) => s.volunteer_profile_id === profile.id),
    credentials: store.credentials.filter((c) => c.volunteer_profile_id === profile.id),
  };
}

export function listVolunteersForReview(actor: Profile | null | undefined): {
  profile: VolunteerProfileRecord;
  skills: VolunteerSkillRecord[];
  credentials: VolunteerCredentialRecord[];
}[] {
  if (!actor || actor.verification_status !== 'APPROVED') {
    throw new Phase2AuthorizationError('Approved reviewer account required.');
  }

  const store = getPhase3Store();
  const visible = store.profiles.filter((vp) => {
    if (actor.role === 'ADMIN') return true;
    return vp.consent_personal_info_org && isActorAffiliatedCoordinator(actor, vp.affiliated_org_id);
  });

  return visible.map((vp) => ({
    profile: vp,
    skills: store.skills.filter((s) => s.volunteer_profile_id === vp.id),
    credentials: store.credentials.filter((c) => c.volunteer_profile_id === vp.id),
  }));
}

export function isCredentialActiveVerified(cred: VolunteerCredentialRecord, asOfDate = new Date()): boolean {
  if (cred.status !== 'VERIFIED') return false;
  if (!cred.expires_at) return true;
  const expiry = new Date(cred.expires_at);
  return expiry.getTime() >= asOfDate.getTime();
}

export function discoverVolunteerOpportunities(
  filters: OpportunityDiscoveryFilters,
  volunteerContext?: {
    profile: VolunteerProfileRecord;
    credentials: VolunteerCredentialRecord[];
  } | null
): DiscoveredOpportunity[] {
  const p2 = getPhase2Store();

  const results: DiscoveredOpportunity[] = [];
  for (const req of p2.requirements) {
    if (req.status === 'FULFILLED' || req.status === 'CLOSED') continue;
    if (filters.disasterId && filters.disasterId !== 'ALL' && req.disaster_id !== filters.disasterId) {
      continue;
    }
    if (filters.mode && filters.mode !== 'ALL' && req.participation_mode !== filters.mode) {
      continue;
    }
    if (filters.category && filters.category !== 'ALL' && req.category !== filters.category) {
      continue;
    }

    const disaster = p2.disasters.find((d) => d.id === req.disaster_id);
    const site = p2.locations.find((l) => l.id === req.location_id);
    const city = site?.city || disaster?.districts[0] || 'Multiple';
    const state = site?.state || disaster?.state || 'India';

    if (filters.state && filters.state !== 'ALL' && !state.toLowerCase().includes(filters.state.toLowerCase())) {
      continue;
    }
    if (filters.city && filters.city.trim() && !city.toLowerCase().includes(filters.city.trim().toLowerCase())) {
      continue;
    }

    const reasons: string[] = [];
    let preliminary: DiscoveredOpportunity['preliminary_eligibility'] = 'LIKELY_ELIGIBLE';

    if (volunteerContext) {
      const { profile: vp, credentials } = volunteerContext;
      const verifiedCreds = credentials.filter((c) => isCredentialActiveVerified(c));

      if (vp.verification_status !== 'VERIFIED') {
        preliminary = 'NEEDS_VERIFICATION';
        reasons.push(`Volunteer profile is ${vp.verification_status}; identity verification required before assignment.`);
      }

      if (
        vp.participation_mode !== 'BOTH' &&
        vp.participation_mode !== req.participation_mode
      ) {
        preliminary = 'MODE_MISMATCH';
        reasons.push(
          `Opportunity requires ${req.participation_mode} participation; your profile is set to ${vp.participation_mode}.`
        );
      }

      if (req.safety_tier === 'QUALIFIED_ONLY') {
        const volSkills = getPhase3Store().skills.filter((s) => s.volunteer_profile_id === vp.id);
        const SKILL_MATCH_STOPWORDS = new Set([
          'verified',
          'skill',
          'credential',
          'credentials',
          'qualified',
          'required',
          'support',
          'only',
          'certificate',
          'certification',
          'license',
          'training',
          'card',
        ]);
        const requiredPhrase = (req.required_verified_skill || '').trim().toLowerCase();
        const requiredText = (req.required_verified_skill || req.title || '').toLowerCase();
        const requiredTokens = requiredText
          .split(/[^a-z0-9]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 3 && !SKILL_MATCH_STOPWORDS.has(t));
        const hasVerifiedMedicalOrMatching = verifiedCreds.some((c) => {
          const linkedSkill = volSkills.find((s) => s.id === c.skill_id);
          if (linkedSkill && linkedSkill.category === req.category) return true;
          if (req.category === 'MEDICAL') {
            return /first|aid|medical|trauma|nurse|doctor|paramedic|emt|clinical/i.test(c.credential_title);
          }
          const credAndSkillText = `${c.credential_title} ${linkedSkill?.skill_name || ''}`.toLowerCase();
          if (requiredPhrase && credAndSkillText.includes(requiredPhrase)) return true;
          if (requiredTokens.length === 0) return false;
          return requiredTokens.some((tok) => credAndSkillText.includes(tok));
        });
        if (!hasVerifiedMedicalOrMatching) {
          preliminary = 'UNSAFE_RESTRICTED';
          reasons.push(
            `Hazardous / clinical restriction: requires verified "${req.required_verified_skill || 'qualified credential'}". Self-declared or pending skills do not qualify.`
          );
        }
      }

      if (reasons.length === 0) {
        reasons.push(`Matches ${req.participation_mode} track and safety tier requirements.`);
      }
    } else {
      reasons.push(
        req.safety_tier === 'QUALIFIED_ONLY'
          ? `Restricted shift: requires ${req.required_verified_skill || 'verified qualification'}.`
          : 'Open for verified Field or Independent volunteers.'
      );
    }

    results.push({
      requirement_id: req.id,
      disaster_id: req.disaster_id,
      disaster_name: disaster?.name || 'Active Disaster',
      site_name: site?.name || disaster?.name || 'Relief Sector',
      city,
      state,
      title: req.title,
      category: req.category,
      participation_mode: req.participation_mode,
      safety_tier: req.safety_tier,
      required_verified_skill: req.required_verified_skill,
      target_quantity: req.target_quantity,
      fulfilled_quantity: req.fulfilled_quantity,
      unit: req.unit,
      status: req.status,
      preliminary_eligibility: preliminary,
      eligibility_reasons: reasons,
    });
  }

  return results;
}
