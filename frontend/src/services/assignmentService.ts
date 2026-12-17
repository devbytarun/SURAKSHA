import type {
  Profile,
  VolunteerShiftRecord,
  VolunteerApplicationRecord,
  VolunteerAssignmentRecord,
  ShiftMatchEvaluation,
  VolunteerProfileRecord,
  AffiliationPolicy,
  VolunteerSkillCategory,
} from '../types/index.ts';
import {
  getPhase2Store,
  savePhase2Store,
  requireApprovedActor,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';
import { getPhase3Store } from './phase3VolunteerStore.ts';
import { isCredentialActiveVerified } from './volunteerService.ts';
import {
  getPhase4Store,
  savePhase4Store,
  KNOWN_CITY_COORDS,
} from './phase4AssignmentStore.ts';

export interface CreateShiftInput {
  disaster_id: string;
  project_id?: string | null;
  requirement_id?: string | null;
  location_id?: string | null;
  site_city: string;
  site_state: string;
  site_lat?: number | null;
  site_lng?: number | null;
  title: string;
  description?: string;
  participation_mode: 'FIELD' | 'CITY_REMOTE';
  affiliation_policy?: AffiliationPolicy;
  required_skill_category?: VolunteerSkillCategory | null;
  required_credential_keyword?: string | null;
  safety_tier?: 'STANDARD' | 'QUALIFIED_ONLY';
  min_hours_required?: number;
  starts_at: string;
  ends_at: string;
  max_capacity: number;
  service_radius_km?: number;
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

function requireVerifiedOrgCoordinator(actor: Profile, organizationId: string) {
  const p2 = getPhase2Store();
  const org = p2.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new Phase2ValidationError('Organization not found.');
  }
  if (org.verification_status !== 'VERIFIED') {
    throw new Phase2AuthorizationError(`Organization "${org.name}" must be VERIFIED to manage shifts and assignments.`);
  }
  if (actor.role === 'ADMIN') return org;

  const member = p2.memberships.find(
    (m) =>
      m.organization_id === organizationId &&
      m.profile_id === actor.id &&
      m.status === 'ACTIVE' &&
      ['ORG_ADMIN', 'COORDINATOR'].includes(m.member_role)
  );
  if (!member) {
    throw new Phase2AuthorizationError(`Cross-organization access denied for organization "${org.name}".`);
  }
  return org;
}

/**
 * Haversine distance in km between two lat/lng points.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function estimateVolunteerDistanceKm(
  vp: VolunteerProfileRecord,
  shift: VolunteerShiftRecord
): number | null {
  const vKey = vp.city.trim().toLowerCase();
  const sKey = shift.site_city.trim().toLowerCase();
  const vCoord = KNOWN_CITY_COORDS[vKey];
  const sCoord =
    shift.site_lat != null && shift.site_lng != null
      ? { lat: shift.site_lat, lng: shift.site_lng }
      : KNOWN_CITY_COORDS[sKey];

  if (vCoord && sCoord) {
    return haversineKm(vCoord.lat, vCoord.lng, sCoord.lat, sCoord.lng);
  }
  if (vKey === sKey && vp.state.trim().toLowerCase() === shift.site_state.trim().toLowerCase()) {
    return 1.0;
  }
  return null;
}

function buildSafeCredentialKeywordRegex(raw: string | null | undefined): RegExp | null {
  if (!raw) return null;
  const terms = raw
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (terms.length === 0) return null;
  return new RegExp(terms.join('|'), 'i');
}

/**
 * Deterministic Eligibility-First Evaluation.
 * Evaluates verification, safety credentials, availability, org affiliation, capacity, and location BEFORE distance ranking.
 */
export function evaluateVolunteerForShift(
  vp: VolunteerProfileRecord,
  shift: VolunteerShiftRecord
): ShiftMatchEvaluation {
  const inclusion: string[] = [];
  const exclusion: string[] = [];
  const matchedCreds: string[] = [];

  const p3 = getPhase3Store();
  const p4 = getPhase4Store();
  const volSkills = p3.skills.filter((s) => s.volunteer_profile_id === vp.id);
  const volCreds = p3.credentials.filter((c) => c.volunteer_profile_id === vp.id);
  const activeVerifiedCreds = volCreds.filter((c) => isCredentialActiveVerified(c));

  // 1. Identity verification gate
  if (vp.verification_status !== 'VERIFIED') {
    exclusion.push(
      `Identity not verified (current status: ${vp.verification_status}). Unverified or pending volunteers cannot be shortlisted.`
    );
  } else {
    inclusion.push('Identity verification confirmed');
  }

  // 2. Safety & Verified Credential gate (missing info NEVER counts positively)
  if (shift.safety_tier === 'QUALIFIED_ONLY' || shift.required_credential_keyword) {
    const keywordRegex = buildSafeCredentialKeywordRegex(shift.required_credential_keyword);
    const now = new Date();

    for (const c of activeVerifiedCreds) {
      const linkedSkill = volSkills.find((s) => s.id === c.skill_id);
      const categoryMatches = Boolean(
        shift.required_skill_category && linkedSkill?.category === shift.required_skill_category
      );
      const keywordMatches = Boolean(keywordRegex && keywordRegex.test(c.credential_title));
      if (categoryMatches || keywordMatches) {
        matchedCreds.push(`${c.credential_title} (${c.issuer_name})`);
      }
    }

    if (matchedCreds.length === 0) {
      let pendingStatus = '';
      const pendingOrDeclared = volCreds.find((c) => {
        const linkedSkill = volSkills.find((s) => s.id === c.skill_id);
        const effectiveStatus =
          c.status === 'EXPIRED' ||
          (c.status === 'VERIFIED' && c.expires_at && new Date(c.expires_at).getTime() < now.getTime())
            ? 'EXPIRED'
            : c.status;
        if (
          effectiveStatus !== 'PENDING_REVIEW' &&
          effectiveStatus !== 'SELF_DECLARED' &&
          effectiveStatus !== 'EXPIRED'
        ) {
          return false;
        }
        const categoryMatches = Boolean(
          shift.required_skill_category && linkedSkill?.category === shift.required_skill_category
        );
        const keywordMatches = Boolean(keywordRegex && keywordRegex.test(c.credential_title));
        if (categoryMatches || keywordMatches) {
          pendingStatus = effectiveStatus;
          return true;
        }
        return false;
      });
      if (pendingOrDeclared) {
        exclusion.push(
          `Excluded: Credential "${pendingOrDeclared.credential_title}" is ${pendingStatus} (only active VERIFIED credentials qualify for ${shift.safety_tier} shifts).`
        );
      } else {
        exclusion.push(
          `Excluded: Missing active verified credential for ${shift.required_skill_category || 'qualified role'}.`
        );
      }
    } else {
      inclusion.push(`Verified qualification matched: ${matchedCreds[0]}`);
    }
  } else if (shift.required_skill_category) {
    const hasSkill = volSkills.some((s) => s.category === shift.required_skill_category);
    if (hasSkill) {
      inclusion.push(`Relevant skill declared (${shift.required_skill_category})`);
    }
  }

  // 3. Organization affiliation policy gate
  if (shift.affiliation_policy === 'NGO_ONLY') {
    if (vp.affiliation_type !== 'NGO_AFFILIATED' || vp.affiliated_org_id !== shift.organization_id) {
      exclusion.push('Shift restricted to verified volunteers affiliated with the hosting NGO.');
    } else {
      inclusion.push('Affiliated with hosting NGO');
    }
  } else if (shift.affiliation_policy === 'INDEPENDENT_ONLY' && vp.affiliation_type !== 'INDEPENDENT') {
    exclusion.push('Shift designated specifically for independent community volunteers.');
  }

  // 4. Availability & Capacity check
  if (vp.availability_status === 'UNAVAILABLE') {
    exclusion.push('Volunteer availability is currently set to UNAVAILABLE.');
  } else if (vp.availability_hours_per_week < shift.min_hours_required) {
    exclusion.push(
      `Declared weekly availability (${vp.availability_hours_per_week}h) is below minimum shift window (${shift.min_hours_required}h).`
    );
  } else {
    inclusion.push(`Available (${vp.availability_status}, ${vp.availability_hours_per_week}h/wk)`);
  }

  if (shift.status !== 'OPEN' || shift.assigned_count >= shift.max_capacity) {
    exclusion.push(`Shift capacity full (${shift.assigned_count}/${shift.max_capacity}).`);
  }

  const alreadyAssigned = p4.assignments.some(
    (a) =>
      a.shift_id === shift.id &&
      a.volunteer_profile_id === vp.id &&
      (a.status === 'OFFERED' || a.status === 'ACCEPTED')
  );
  if (alreadyAssigned) {
    exclusion.push('Volunteer already holds an active assignment/offer for this shift.');
  }

  // 5. Location & Participation Mode feasibility
  const distKm = estimateVolunteerDistanceKm(vp, shift);
  if (shift.participation_mode === 'FIELD') {
    if (vp.participation_mode === 'CITY_REMOTE') {
      exclusion.push(
        `Mode mismatch: on-site FIELD deployment required; volunteer registered for CITY_REMOTE only.`
      );
    } else if (distKm !== null && distKm > shift.service_radius_km) {
      exclusion.push(
        `Outside field service radius (${distKm} km > ${shift.service_radius_km} km limit).`
      );
    } else if (distKm === null && vp.state.trim().toLowerCase() !== shift.site_state.trim().toLowerCase()) {
      exclusion.push(
        `Location mismatch: volunteer state (${vp.state}) differs from field site (${shift.site_state}).`
      );
    } else {
      inclusion.push(
        distKm !== null ? `Within field deployment radius (${distKm} km)` : `Matches state corridor (${vp.state})`
      );
    }
  } else {
    // CITY_REMOTE allows volunteers in other cities cleanly when participation_mode is CITY_REMOTE or BOTH
    if (vp.participation_mode === 'FIELD') {
      exclusion.push('Mode mismatch: remote city desk requires CITY_REMOTE or BOTH preference.');
    } else {
      inclusion.push('Eligible for remote city-based desk coordination');
    }
  }

  const eligible = exclusion.length === 0;

  // Deterministic ranking score computed strictly for eligible candidates
  let score = 0;
  if (eligible) {
    score = 60;
    if (matchedCreds.length > 0) score += 20;
    if (distKm !== null && shift.participation_mode === 'FIELD') {
      score += Math.max(0, Math.round(20 - Math.min(20, distKm / 3)));
    } else {
      score += 10;
    }
    score += Math.min(10, Math.floor(vp.availability_hours_per_week / 4));
  }

  return {
    volunteer_profile_id: vp.id,
    volunteer_name: vp.full_name,
    city: vp.city,
    state: vp.state,
    eligible,
    distance_km: distKm,
    suitability_rank_score: score,
    inclusion_reasons: inclusion,
    exclusion_reasons: exclusion,
    verified_credentials_matched: matchedCreds,
  };
}

/**
 * Ranks ELIGIBLE candidates first (by suitability + proximity), followed by excluded candidates with reasons.
 */
export function matchVolunteersForShift(
  actor: Profile | null | undefined,
  shiftId: string
): ShiftMatchEvaluation[] {
  const verifiedActor = requireApprovedActor(actor);
  const p4 = getPhase4Store();
  const shift = p4.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    throw new Phase2ValidationError('Shift not found.');
  }

  requireVerifiedOrgCoordinator(verifiedActor, shift.organization_id);

  const p3 = getPhase3Store();
  const evaluations = p3.profiles.map((vp) => evaluateVolunteerForShift(vp, shift));

  return evaluations.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.eligible && b.eligible) {
      if (b.suitability_rank_score !== a.suitability_rank_score) {
        return b.suitability_rank_score - a.suitability_rank_score;
      }
      const distA = a.distance_km ?? 9999;
      const distB = b.distance_km ?? 9999;
      if (distA !== distB) return distA - distB;
    }
    return a.volunteer_profile_id.localeCompare(b.volunteer_profile_id);
  });
}

export function listShifts(organizationId?: string): VolunteerShiftRecord[] {
  const p4 = getPhase4Store();
  if (!organizationId) return p4.shifts;
  return p4.shifts.filter((s) => s.organization_id === organizationId);
}

export function createVolunteerShift(
  actor: Profile | null | undefined,
  organizationId: string,
  input: CreateShiftInput
): VolunteerShiftRecord {
  const verifiedActor = requireApprovedActor(actor);
  requireVerifiedOrgCoordinator(verifiedActor, organizationId);

  if (!input.title.trim() || input.max_capacity <= 0) {
    throw new Phase2ValidationError('Shift title and positive capacity are required.');
  }
  if (new Date(input.ends_at).getTime() <= new Date(input.starts_at).getTime()) {
    throw new Phase2ValidationError('Shift end time must be after start time.');
  }

  const p4 = getPhase4Store();
  const now = new Date().toISOString();
  const shift: VolunteerShiftRecord = {
    id: newPhase2Id('shift'),
    disaster_id: input.disaster_id,
    organization_id: organizationId,
    project_id: input.project_id || null,
    requirement_id: input.requirement_id || null,
    location_id: input.location_id || null,
    site_city: input.site_city.trim(),
    site_state: input.site_state.trim(),
    site_lat: input.site_lat ?? KNOWN_CITY_COORDS[input.site_city.trim().toLowerCase()]?.lat ?? null,
    site_lng: input.site_lng ?? KNOWN_CITY_COORDS[input.site_city.trim().toLowerCase()]?.lng ?? null,
    title: input.title.trim(),
    description: input.description?.trim() || '',
    participation_mode: input.participation_mode,
    affiliation_policy: input.affiliation_policy || 'ANY_VERIFIED',
    required_skill_category: input.required_skill_category ?? null,
    required_credential_keyword: input.required_credential_keyword?.trim() || null,
    safety_tier: input.safety_tier || 'STANDARD',
    min_hours_required: input.min_hours_required ?? 4,
    starts_at: input.starts_at,
    ends_at: input.ends_at,
    max_capacity: input.max_capacity,
    assigned_count: 0,
    service_radius_km: input.service_radius_km ?? 50,
    status: 'OPEN',
    created_by: verifiedActor.id,
    created_at: now,
  };

  p4.shifts = [shift, ...p4.shifts];
  savePhase4Store(p4);
  appendAudit(verifiedActor.id, 'CREATE_VOLUNTEER_SHIFT', 'volunteer_shifts', shift.id, `${shift.title} (cap ${shift.max_capacity})`);
  return shift;
}

export function applyToShift(
  actor: Profile | null | undefined,
  shiftId: string,
  note?: string
): VolunteerApplicationRecord {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to apply for a shift.');
  }

  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.profile_id === actor.id);
  if (!vp) {
    throw new Phase2ValidationError('Complete your volunteer profile before applying to shifts.');
  }

  const p4 = getPhase4Store();
  const shift = p4.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    throw new Phase2ValidationError('Shift not found.');
  }

  if (shift.status !== 'OPEN' || shift.assigned_count >= shift.max_capacity) {
    throw new Phase2ValidationError(`Shift "${shift.title}" has no remaining capacity (${shift.assigned_count}/${shift.max_capacity}).`);
  }

  if (p4.applications.some((a) => a.shift_id === shiftId && a.volunteer_profile_id === vp.id && a.status !== 'WITHDRAWN')) {
    throw new Phase2ValidationError('You have already submitted an application for this shift.');
  }

  const evalResult = evaluateVolunteerForShift(vp, shift);
  const app: VolunteerApplicationRecord = {
    id: newPhase2Id('app'),
    shift_id: shiftId,
    volunteer_profile_id: vp.id,
    application_note: note?.trim() || null,
    eligible_at_apply: evalResult.eligible,
    eligibility_summary: evalResult.eligible
      ? evalResult.inclusion_reasons.join('; ')
      : evalResult.exclusion_reasons.join('; '),
    status: 'PENDING',
    reviewed_by: null,
    reviewed_at: null,
    decision_reason: null,
    created_at: new Date().toISOString(),
  };

  p4.applications = [app, ...p4.applications];
  savePhase4Store(p4);
  return app;
}

export function reviewApplicationAndAssign(
  actor: Profile | null | undefined,
  applicationId: string,
  decision: 'APPROVED' | 'REJECTED',
  reason?: string
): { application: VolunteerApplicationRecord; assignment: VolunteerAssignmentRecord | null } {
  const verifiedActor = requireApprovedActor(actor);
  const p4 = getPhase4Store();
  const appIdx = p4.applications.findIndex((a) => a.id === applicationId);
  if (appIdx === -1) {
    throw new Phase2ValidationError('Application not found.');
  }

  const app = p4.applications[appIdx];
  const shift = p4.shifts.find((s) => s.id === app.shift_id);
  if (!shift) {
    throw new Phase2ValidationError('Associated shift not found.');
  }

  requireVerifiedOrgCoordinator(verifiedActor, shift.organization_id);

  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.id === app.volunteer_profile_id);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  // Re-run eligibility check at review time so unqualified/ineligible candidates cannot be approved cleanly
  if (decision === 'APPROVED') {
    const freshEval = evaluateVolunteerForShift(vp, shift);
    if (!freshEval.eligible) {
      throw new Phase2AuthorizationError(
        `Eligibility check failed: ${freshEval.exclusion_reasons.join(' ')}`
      );
    }
  }

  const now = new Date().toISOString();
  const updatedApp: VolunteerApplicationRecord = {
    ...app,
    status: decision,
    reviewed_by: verifiedActor.id,
    reviewed_at: now,
    decision_reason: reason?.trim() || null,
  };
  p4.applications[appIdx] = updatedApp;

  let assignment: VolunteerAssignmentRecord | null = null;
  if (decision === 'APPROVED') {
    assignment = {
      id: newPhase2Id('assign'),
      shift_id: shift.id,
      volunteer_profile_id: vp.id,
      organization_id: shift.organization_id,
      application_id: updatedApp.id,
      assigned_by: verifiedActor.id,
      status: 'OFFERED',
      accepted_at: null,
      declined_at: null,
      created_at: now,
    };
    p4.assignments = [assignment, ...p4.assignments];
  }

  savePhase4Store(p4);
  appendAudit(verifiedActor.id, `APPLICATION_${decision}`, 'volunteer_applications', updatedApp.id, reason || decision);
  return { application: updatedApp, assignment };
}

export function createDirectAssignment(
  actor: Profile | null | undefined,
  shiftId: string,
  volunteerProfileId: string
): VolunteerAssignmentRecord {
  const verifiedActor = requireApprovedActor(actor);
  const p4 = getPhase4Store();
  const shift = p4.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    throw new Phase2ValidationError('Shift not found.');
  }

  requireVerifiedOrgCoordinator(verifiedActor, shift.organization_id);

  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.id === volunteerProfileId);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  const evalResult = evaluateVolunteerForShift(vp, shift);
  if (!evalResult.eligible) {
    throw new Phase2AuthorizationError(
      `Cannot assign ineligible volunteer "${vp.full_name}": ${evalResult.exclusion_reasons.join(' ')}`
    );
  }

  const assignment: VolunteerAssignmentRecord = {
    id: newPhase2Id('assign'),
    shift_id: shift.id,
    volunteer_profile_id: vp.id,
    organization_id: shift.organization_id,
    application_id: null,
    assigned_by: verifiedActor.id,
    status: 'OFFERED',
    accepted_at: null,
    declined_at: null,
    created_at: new Date().toISOString(),
  };

  p4.assignments = [assignment, ...p4.assignments];
  savePhase4Store(p4);
  appendAudit(verifiedActor.id, 'OFFER_ASSIGNMENT', 'volunteer_assignments', assignment.id, `Offered shift ${shift.id} to ${vp.full_name}`);
  return assignment;
}

export function respondToAssignment(
  actor: Profile | null | undefined,
  assignmentId: string,
  response: 'ACCEPTED' | 'DECLINED'
): { assignment: VolunteerAssignmentRecord; shift: VolunteerShiftRecord } {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to respond to assignment.');
  }

  const p4 = getPhase4Store();
  const aIdx = p4.assignments.findIndex((a) => a.id === assignmentId);
  if (aIdx === -1) {
    throw new Phase2ValidationError('Assignment not found.');
  }

  const assign = p4.assignments[aIdx];
  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.id === assign.volunteer_profile_id);
  if (!vp || vp.profile_id !== actor.id) {
    throw new Phase2AuthorizationError('Only the assigned volunteer can accept or decline this assignment.');
  }

  if (assign.status !== 'OFFERED') {
    throw new Phase2ValidationError(`Assignment already resolved with status "${assign.status}".`);
  }

  const sIdx = p4.shifts.findIndex((s) => s.id === assign.shift_id);
  if (sIdx === -1) {
    throw new Phase2ValidationError('Shift not found.');
  }

  const shift = p4.shifts[sIdx];
  const now = new Date().toISOString();

  if (response === 'ACCEPTED') {
    // Re-check capacity strictly at acceptance time
    if (shift.status !== 'OPEN' || shift.assigned_count >= shift.max_capacity) {
      throw new Phase2ValidationError(
        `Capacity protection triggered: shift "${shift.title}" is already full (${shift.assigned_count}/${shift.max_capacity}).`
      );
    }
    const nextCount = shift.assigned_count + 1;
    p4.shifts[sIdx] = {
      ...shift,
      assigned_count: nextCount,
      status: nextCount >= shift.max_capacity ? 'FILLED' : 'OPEN',
    };
    p4.assignments[aIdx] = {
      ...assign,
      status: 'ACCEPTED',
      accepted_at: now,
    };
  } else {
    p4.assignments[aIdx] = {
      ...assign,
      status: 'DECLINED',
      declined_at: now,
    };
  }

  savePhase4Store(p4);
  appendAudit(actor.id, `ASSIGNMENT_${response}`, 'volunteer_assignments', assignmentId, `Shift ${shift.id}`);
  return { assignment: p4.assignments[aIdx], shift: p4.shifts[sIdx] };
}

export function listApplicationsForOrg(
  actor: Profile | null | undefined,
  organizationId: string
): VolunteerApplicationRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  requireVerifiedOrgCoordinator(verifiedActor, organizationId);
  const p4 = getPhase4Store();
  const orgShiftIds = new Set(
    p4.shifts.filter((s) => s.organization_id === organizationId).map((s) => s.id)
  );
  return p4.applications.filter((a) => orgShiftIds.has(a.shift_id));
}

export function listVolunteerApplicationsAndAssignments(profileId: string): {
  applications: VolunteerApplicationRecord[];
  assignments: VolunteerAssignmentRecord[];
} {
  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.profile_id === profileId);
  if (!vp) {
    return { applications: [], assignments: [] };
  }
  const p4 = getPhase4Store();
  return {
    applications: p4.applications.filter((a) => a.volunteer_profile_id === vp.id),
    assignments: p4.assignments.filter((a) => a.volunteer_profile_id === vp.id),
  };
}
