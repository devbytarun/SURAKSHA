import type {
  Profile,
  IntegrationEventRecord,
  CommunicationStatus,
  CaseStatus,
  SourceType,
} from '../types/index.ts';
import { hasPermission } from '../lib/permissions.ts';
import {
  getLocalCases,
  submitCaseReport,
  updateCaseStatus,
} from './caseService.ts';
import {
  getPhase2Store,
  savePhase2Store,
  requireApprovedActor,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';
import { getPhase3Store } from './phase3VolunteerStore.ts';

const STORAGE_KEY = 'suraksha_integration_events_v1';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

let memoryEvents: IntegrationEventRecord[] = [];

function getEventsStore(): IntegrationEventRecord[] {
  if (!hasStorage()) {
    return memoryEvents;
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as IntegrationEventRecord[];
  } catch {
    return [];
  }
}

function saveEventsStore(events: IntegrationEventRecord[]): void {
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } else {
    memoryEvents = events;
  }
}

export function resetCoordinationStore(): void {
  saveEventsStore([]);
}

export function replaceIntegrationEvents(events: IntegrationEventRecord[]): void {
  saveEventsStore(events);
}

export function getIntegrationEventsStore(): IntegrationEventRecord[] {
  return getEventsStore();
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

export interface VolunteerFoundReportInput {
  disaster_id: string;
  location_id: string | null;
  organization_id?: string | null;
  comm_status: CommunicationStatus;
  found_location: string;
  full_name?: string;
  approximate_age?: number;
  gender: string;
  clothing: string;
  identifying_clue?: string;
  report_notes?: string;
  photoAttached?: boolean;
  photoConsentGranted?: boolean;
  client_event_id?: string;
}

export interface CityMissingAssistanceInput {
  disaster_id: string;
  location_id?: string | null;
  family_consent_recorded: boolean;
  full_name: string;
  age?: number;
  gender: string;
  last_seen_location: string;
  clothing: string;
  identifying_clue?: string;
  report_notes?: string;
  client_event_id?: string;
}

export async function submitVolunteerFoundReport(
  actor: Profile | null | undefined,
  input: VolunteerFoundReportInput
): Promise<{ caseId: string; caseUid: string; event: IntegrationEventRecord; deduplicated: boolean }> {
  const verifiedActor = requireApprovedActor(actor);

  const p2 = getPhase2Store();
  if (!p2.disasters.some((d) => d.id === input.disaster_id)) {
    throw new Phase2ValidationError('Referenced active disaster not found.');
  }
  if (!input.found_location.trim()) {
    throw new Phase2ValidationError('Relief camp or rescue location is required.');
  }
  if (input.photoAttached && !input.photoConsentGranted) {
    throw new Phase2ValidationError(
      'Safeguard policy: consent and dignity clearance must be confirmed before attaching survivor photographs.'
    );
  }

  let volunteerProfileId: string | null = null;
  let orgId = input.organization_id || null;

  if (verifiedActor.role === 'VOLUNTEER') {
    const vp = getPhase3Store().profiles.find((p) => p.profile_id === verifiedActor.id);
    if (!vp || vp.verification_status !== 'VERIFIED') {
      throw new Phase2AuthorizationError(
        'Only VERIFIED field volunteers can submit disaster found-person reports.'
      );
    }
    if (vp.participation_mode !== 'FIELD' && vp.participation_mode !== 'BOTH') {
      throw new Phase2AuthorizationError(
        `Participation mode "${vp.participation_mode}" cannot submit on-site field found-person reports.`
      );
    }
    volunteerProfileId = vp.id;
    orgId = orgId || vp.affiliated_org_id;
  } else if (!['NGO', 'ADMIN', 'HOSPITAL'].includes(verifiedActor.role)) {
    throw new Phase2AuthorizationError('Unauthorized role for found-person disaster intake.');
  }

  // Idempotency guard for offline retry safety
  if (input.client_event_id) {
    const existingCase = getLocalCases().find(
      (c) =>
        c.report.client_event_id === input.client_event_id &&
        c.report.reporter_id === verifiedActor.id
    );
    const existingEv = getEventsStore().find(
      (ev) => existingCase && ev.case_id === existingCase.case.id
    );
    if (existingCase && existingEv) {
      return {
        caseId: existingCase.case.id,
        caseUid: existingCase.case.case_uid || existingCase.case.id,
        event: existingEv,
        deduplicated: true,
      };
    }
  }

  const res = await submitCaseReport({
    p_case_type: 'FOUND',
    p_source_type: (verifiedActor.role === 'VOLUNTEER' ? 'VOLUNTEER' : verifiedActor.role) as SourceType,
    p_comm_status: input.comm_status,
    p_found_location: input.found_location.trim(),
    p_full_name: input.full_name?.trim() || undefined,
    p_approximate_age: input.approximate_age,
    p_gender: input.gender,
    p_clothing: input.clothing.trim(),
    p_identifying_clue: input.identifying_clue?.trim() || undefined,
    p_report_notes: input.report_notes?.trim() || undefined,
    p_referral_info: volunteerProfileId
      ? `Volunteer Intake (${verifiedActor.full_name || 'Verified Volunteer'})`
      : verifiedActor.organization_name || verifiedActor.full_name || undefined,
    p_disaster_id: input.disaster_id,
    p_disaster_location_id: input.location_id,
    p_reporting_organization_id: orgId,
    p_volunteer_profile_id: volunteerProfileId,
    p_created_by_profile_id: verifiedActor.id,
    p_photo_consent_granted: Boolean(input.photoConsentGranted),
    p_client_event_id: input.client_event_id || null,
  });

  if (!res.success || !res.caseId) {
    throw new Error(res.error || 'Failed to submit found-person report.');
  }

  const event: IntegrationEventRecord = {
    id: newPhase2Id('iev'),
    event_type: volunteerProfileId ? 'VOLUNTEER_FOUND_REPORT' : 'DIRECT_DISASTER_CASE_REPORT',
    disaster_id: input.disaster_id,
    location_id: input.location_id,
    organization_id: orgId,
    volunteer_profile_id: volunteerProfileId,
    case_id: res.caseId,
    case_uid: res.caseUid || res.caseId,
    actor_profile_id: verifiedActor.id,
    review_status: 'SUBMITTED',
    notes: 'Entered SURAKSHA found-person workflow as SUBMITTED (pending evidence matching & review).',
    created_at: new Date().toISOString(),
  };

  saveEventsStore([event, ...getEventsStore()]);
  appendAudit(
    verifiedActor.id,
    'VOLUNTEER_FOUND_REPORT_SUBMITTED',
    'cases',
    res.caseId,
    `UID ${event.case_uid} linked to disaster ${input.disaster_id}`
  );

  return {
    caseId: res.caseId,
    caseUid: res.caseUid || res.caseId,
    event,
    deduplicated: false,
  };
}

export async function submitCityMissingAssistance(
  actor: Profile | null | undefined,
  input: CityMissingAssistanceInput
): Promise<{ caseId: string; caseUid: string; event: IntegrationEventRecord }> {
  const verifiedActor = requireApprovedActor(actor);

  if (!input.family_consent_recorded) {
    throw new Phase2ValidationError(
      'Family knowledge and explicit consent must be recorded before submitting an assisted missing-person report.'
    );
  }
  if (!input.full_name.trim() || !input.last_seen_location.trim()) {
    throw new Phase2ValidationError('Missing person name and last seen location are required.');
  }

  const p2 = getPhase2Store();
  if (!p2.disasters.some((d) => d.id === input.disaster_id)) {
    throw new Phase2ValidationError('Referenced active disaster not found.');
  }

  let volunteerProfileId: string | null = null;
  if (verifiedActor.role === 'VOLUNTEER') {
    const vp = getPhase3Store().profiles.find((p) => p.profile_id === verifiedActor.id);
    if (!vp || vp.verification_status !== 'VERIFIED') {
      throw new Phase2AuthorizationError(
        'Only VERIFIED city-remote volunteers can submit family-assisted missing-person reports.'
      );
    }
    if (vp.participation_mode !== 'CITY_REMOTE' && vp.participation_mode !== 'BOTH') {
      throw new Phase2AuthorizationError(
        `Participation mode "${vp.participation_mode}" is not configured for remote city family assistance.`
      );
    }
    volunteerProfileId = vp.id;
  } else if (!['NGO', 'ADMIN'].includes(verifiedActor.role)) {
    throw new Phase2AuthorizationError('Unauthorized role for assisted missing-person intake.');
  }

  const res = await submitCaseReport({
    p_case_type: 'MISSING',
    p_source_type: verifiedActor.role === 'VOLUNTEER' ? 'VOLUNTEER' : verifiedActor.role === 'NGO' ? 'NGO' : 'ADMIN',
    p_comm_status: 'CAN_COMMUNICATE',
    p_full_name: input.full_name.trim(),
    p_age: input.age,
    p_gender: input.gender,
    p_found_location: input.last_seen_location.trim(),
    p_clothing: input.clothing.trim(),
    p_identifying_clue: input.identifying_clue?.trim() || undefined,
    p_report_notes: input.report_notes?.trim() || 'Submitted via assisted family intake desk with consent.',
    p_disaster_id: input.disaster_id,
    p_disaster_location_id: input.location_id || null,
    p_volunteer_profile_id: volunteerProfileId,
    p_created_by_profile_id: verifiedActor.id,
    p_family_consent_recorded: true,
    p_client_event_id: input.client_event_id || null,
  });

  if (!res.success || !res.caseId) {
    throw new Error(res.error || 'Failed to submit assisted missing-person report.');
  }

  const event: IntegrationEventRecord = {
    id: newPhase2Id('iev'),
    event_type: volunteerProfileId ? 'CITY_VOLUNTEER_MISSING_ASSIST' : 'DIRECT_DISASTER_CASE_REPORT',
    disaster_id: input.disaster_id,
    location_id: input.location_id || null,
    organization_id: null,
    volunteer_profile_id: volunteerProfileId,
    case_id: res.caseId,
    case_uid: res.caseUid || res.caseId,
    actor_profile_id: verifiedActor.id,
    review_status: 'SUBMITTED',
    notes: 'Family-assisted missing report filed with recorded family consent.',
    created_at: new Date().toISOString(),
  };

  saveEventsStore([event, ...getEventsStore()]);
  appendAudit(
    verifiedActor.id,
    'CITY_MISSING_ASSIST_SUBMITTED',
    'cases',
    res.caseId,
    `UID ${event.case_uid} linked to disaster ${input.disaster_id}`
  );

  return {
    caseId: res.caseId,
    caseUid: res.caseUid || res.caseId,
    event,
  };
}

export function recordVerificationIntegrationDecision(
  actor: Profile | null | undefined,
  sourceCaseId: string,
  candidateCaseId: string,
  action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED',
  reason: string
): IntegrationEventRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (!hasPermission(verifiedActor.role, 'REVIEW_MATCH') && !hasPermission(verifiedActor.role, 'APPROVE_MATCH')) {
    throw new Phase2AuthorizationError(
      `Role "${verifiedActor.role}" is prohibited from independently approving or reviewing identity matches.`
    );
  }

  let nextStatus: CaseStatus = 'SEARCHING';
  if (action === 'VERIFIED') {
    nextStatus = 'VERIFIED_MATCH';
    updateCaseStatus(sourceCaseId, 'VERIFIED_MATCH');
    updateCaseStatus(candidateCaseId, 'VERIFIED_MATCH');
  } else if (action === 'REJECTED') {
    nextStatus = 'SEARCHING';
    updateCaseStatus(sourceCaseId, 'SEARCHING');
  } else {
    nextStatus = 'MORE_INFO_NEEDED';
    updateCaseStatus(sourceCaseId, 'MORE_INFO_NEEDED');
  }

  const allCases = getLocalCases();
  const srcCase = allCases.find((c) => c.case.id === sourceCaseId);
  const candCase = allCases.find((c) => c.case.id === candidateCaseId);

  const disasterId = srcCase?.report.disaster_id || candCase?.report.disaster_id || null;

  // Sync review_status cleanly on matching integration events for those cases
  const events = getEventsStore().map((ev) =>
    ev.case_id === sourceCaseId || ev.case_id === candidateCaseId
      ? { ...ev, review_status: nextStatus }
      : ev
  );

  const decisionEvent: IntegrationEventRecord = {
    id: newPhase2Id('iev'),
    event_type: 'MATCH_VERIFICATION_DECISION',
    disaster_id: disasterId,
    location_id: candCase?.report.disaster_location_id || null,
    organization_id: candCase?.report.reporting_organization_id || null,
    volunteer_profile_id: candCase?.report.volunteer_profile_id || srcCase?.report.volunteer_profile_id || null,
    case_id: sourceCaseId,
    case_uid: `${srcCase?.case.case_uid || sourceCaseId} <-> ${candCase?.case.case_uid || candidateCaseId}`,
    actor_profile_id: verifiedActor.id,
    review_status: nextStatus,
    notes: `${action}: ${reason.trim() || 'Reviewed by verification authority'}`,
    created_at: new Date().toISOString(),
  };

  saveEventsStore([decisionEvent, ...events]);
  appendAudit(
    verifiedActor.id,
    `MATCH_${action}`,
    'cases',
    sourceCaseId,
    `${decisionEvent.case_uid} -> ${nextStatus}`
  );
  return decisionEvent;
}

export function listVolunteerAssistedCaseStatuses(actor: Profile | null | undefined): {
  case_id: string;
  case_uid: string | null;
  case_type: 'MISSING' | 'FOUND';
  status: CaseStatus;
  disaster_id: string | null;
  created_at: string;
}[] {
  const verifiedActor = requireApprovedActor(actor);
  const vp = getPhase3Store().profiles.find((p) => p.profile_id === verifiedActor.id);

  return getLocalCases()
    .filter(
      (c) =>
        c.case.created_by === verifiedActor.id ||
        (vp && c.report.volunteer_profile_id === vp.id)
    )
    .map((c) => ({
      case_id: c.case.id,
      case_uid: c.case.case_uid,
      case_type: c.case.case_type,
      status: c.case.status,
      disaster_id: c.report.disaster_id ?? null,
      created_at: c.case.created_at,
    }));
}

export function listIntegrationEventsForActor(actor: Profile | null | undefined): IntegrationEventRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  const all = getEventsStore();

  if (verifiedActor.role === 'ADMIN' || verifiedActor.role === 'REVIEWER') {
    return all;
  }

  if (verifiedActor.role === 'VOLUNTEER') {
    const vp = getPhase3Store().profiles.find((p) => p.profile_id === verifiedActor.id);
    return all.filter(
      (ev) =>
        ev.actor_profile_id === verifiedActor.id ||
        (vp && ev.volunteer_profile_id === vp.id)
    );
  }

  if (verifiedActor.role === 'NGO' || verifiedActor.role === 'HOSPITAL') {
    const myOrgIds = new Set(
      getPhase2Store()
        .memberships.filter((m) => m.profile_id === verifiedActor.id && m.status === 'ACTIVE')
        .map((m) => m.organization_id)
    );
    return all.filter(
      (ev) =>
        ev.actor_profile_id === verifiedActor.id ||
        (ev.organization_id && myOrgIds.has(ev.organization_id))
    );
  }

  return all.filter((ev) => ev.actor_profile_id === verifiedActor.id);
}
import { localStorage } from '../lib/workspaceStorage.ts';
