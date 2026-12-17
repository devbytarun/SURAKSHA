import type {
  Profile,
  SiteChallengeRecord,
  AttendanceEventRecord,
  AttendanceEventType,
  ServiceLedgerEntry,
  OfflineAttendanceDraft,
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
import { getPhase4Store, savePhase4Store } from './phase4AssignmentStore.ts';
import {
  getPhase6Store,
  savePhase6Store,
  getOfflineAttendanceDraftsStore,
  saveOfflineAttendanceDraftsStore,
} from './phase6AttendanceStore.ts';

export interface RecordAttendanceInput {
  assignment_id: string;
  event_type: AttendanceEventType;
  client_event_id: string;
  site_challenge_code?: string | null;
  device_recorded_at?: string;
  is_offline_draft?: boolean;
  accuracy_meters?: number | null;
  location_note?: string | null;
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

function requireOrgSupervisor(actor: Profile, organizationId: string) {
  if (actor.role === 'ADMIN') return;
  const p2 = getPhase2Store();
  const isMember = p2.memberships.some(
    (m) =>
      m.organization_id === organizationId &&
      m.profile_id === actor.id &&
      m.status === 'ACTIVE' &&
      ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'].includes(m.member_role)
  );
  if (!isMember) {
    throw new Phase2AuthorizationError(
      'Cross-organization isolation: only authorized supervisors of the hosting NGO or ADMIN can manage attendance.'
    );
  }
}

export function issueSiteChallenge(
  actor: Profile | null | undefined,
  shiftId: string,
  ttlMinutes = 180
): SiteChallengeRecord {
  const verifiedActor = requireApprovedActor(actor);
  const p4 = getPhase4Store();
  const shift = p4.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    throw new Phase2ValidationError('Shift not found.');
  }

  requireOrgSupervisor(verifiedActor, shift.organization_id);

  if (ttlMinutes <= 0 || ttlMinutes > 1440) {
    throw new Phase2ValidationError('Challenge lifetime must be between 1 and 1440 minutes.');
  }

  const p6 = getPhase6Store();
  // Deactivate previous codes for this shift cleanly
  p6.challenges = p6.challenges.map((c) =>
    c.shift_id === shiftId ? { ...c, is_active: false } : c
  );

  const randomCode = `SRK-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date();
  const expires = new Date(now.getTime() + ttlMinutes * 60000);
  const record: SiteChallengeRecord = {
    id: newPhase2Id('chal'),
    shift_id: shiftId,
    organization_id: shift.organization_id,
    code: randomCode,
    qr_payload: `suraksha://site-checkin?shift=${shiftId}&code=${randomCode}`,
    issued_by: verifiedActor.id,
    expires_at: expires.toISOString(),
    is_active: true,
    created_at: now.toISOString(),
  };

  p6.challenges = [record, ...p6.challenges];
  savePhase6Store(p6);
  appendAudit(verifiedActor.id, 'ISSUE_SITE_CHALLENGE', 'site_challenges', record.id, `Code ${record.code} for shift ${shiftId}`);
  return record;
}

export function listActiveSiteChallengesForOrg(
  actor: Profile | null | undefined,
  organizationId: string
): SiteChallengeRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  requireOrgSupervisor(verifiedActor, organizationId);
  const now = Date.now();
  return getPhase6Store().challenges.filter(
    (c) =>
      c.organization_id === organizationId &&
      c.is_active &&
      new Date(c.expires_at).getTime() >= now
  );
}

export function recordAttendanceEvent(
  actor: Profile | null | undefined,
  input: RecordAttendanceInput
): { event: AttendanceEventRecord; deduplicated: boolean } {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required for shift check-in/out.');
  }
  if (!input.client_event_id.trim()) {
    throw new Phase2ValidationError('Stable unique client_event_id is required.');
  }

  const p4 = getPhase4Store();
  const assign = p4.assignments.find((a) => a.id === input.assignment_id);
  if (!assign) {
    throw new Phase2ValidationError('Assignment not found.');
  }

  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.id === assign.volunteer_profile_id);
  if (!vp || vp.profile_id !== actor.id) {
    throw new Phase2AuthorizationError('Unauthorized: only the assigned volunteer can check in or check out.');
  }

  if (assign.status !== 'ACCEPTED') {
    throw new Phase2ValidationError(
      `Attendance requires an ACCEPTED assignment (current status: ${assign.status}).`
    );
  }

  const p6 = getPhase6Store();

  // 1. Idempotent replay protection by client_event_id
  const replayed = p6.events.find(
    (e) =>
      e.volunteer_profile_id === vp.id &&
      e.client_event_id === input.client_event_id.trim()
  );
  if (replayed) {
    return { event: replayed, deduplicated: true };
  }

  // 2. Duplicate CHECK_IN / CHECK_OUT guard per assignment
  if (
    p6.events.some(
      (e) => e.assignment_id === assign.id && e.event_type === input.event_type
    )
  ) {
    throw new Phase2ValidationError(
      `Duplicate ${input.event_type} rejected for assignment ${assign.id}.`
    );
  }

  const recordedAtIso = input.device_recorded_at || new Date().toISOString();
  const recordedTimeMs = new Date(recordedAtIso).getTime();
  if (Number.isNaN(recordedTimeMs)) {
    throw new Phase2ValidationError('Invalid timestamp format on attendance event.');
  }

  // 3. Ordering & duration validation for CHECK_OUT
  if (input.event_type === 'CHECK_OUT') {
    const checkInEv = p6.events.find(
      (e) => e.assignment_id === assign.id && e.event_type === 'CHECK_IN'
    );
    if (!checkInEv) {
      throw new Phase2ValidationError('Cannot record CHECK_OUT before CHECK_IN.');
    }
    const diffMinutes = (recordedTimeMs - new Date(checkInEv.device_recorded_at).getTime()) / 60000;
    if (diffMinutes <= 0) {
      throw new Phase2ValidationError('Invalid duration: CHECK_OUT time must be after CHECK_IN time.');
    }
    if (diffMinutes > 1440) {
      throw new Phase2ValidationError('Invalid duration: single shift duration cannot exceed 24 hours.');
    }
  }

  // 4. Online Site Challenge / QR code verification (if site challenges exist for shift or code provided)
  if (!input.is_offline_draft && input.site_challenge_code) {
    const rawCode = input.site_challenge_code.trim();
    const extractedCode = rawCode.includes('code=')
      ? rawCode.split('code=').pop()?.split('&')[0] || rawCode
      : rawCode;

    const nowMs = Date.now();
    const validChal = p6.challenges.find(
      (c) =>
        c.shift_id === assign.shift_id &&
        c.code === extractedCode &&
        c.is_active &&
        new Date(c.expires_at).getTime() >= nowMs
    );
    if (!validChal) {
      throw new Phase2ValidationError('Invalid, mismatched, or expired site verification code.');
    }
  }

  const event: AttendanceEventRecord = {
    id: newPhase2Id('att'),
    assignment_id: assign.id,
    shift_id: assign.shift_id,
    volunteer_profile_id: vp.id,
    organization_id: assign.organization_id,
    event_type: input.event_type,
    client_event_id: input.client_event_id.trim(),
    site_challenge_code: input.site_challenge_code?.trim() || null,
    device_recorded_at: recordedAtIso,
    server_received_at: new Date().toISOString(),
    is_offline_draft: Boolean(input.is_offline_draft),
    accuracy_meters: input.accuracy_meters ?? null,
    location_note: input.location_note?.trim() || null,
    // Always enters PENDING_REVIEW; never auto-approved or credited hours upon submit
    verification_status: 'PENDING_REVIEW',
    reviewed_by: null,
    reviewed_at: null,
    review_notes: null,
  };

  p6.events = [event, ...p6.events];
  savePhase6Store(p6);
  return { event, deduplicated: false };
}

export function saveOfflineAttendanceDraft(
  actor: Profile | null | undefined,
  input: Omit<RecordAttendanceInput, 'client_event_id'> & { client_event_id?: string }
): OfflineAttendanceDraft {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to save account-scoped offline drafts.');
  }

  const draft: OfflineAttendanceDraft = {
    id: newPhase2Id('odraft'),
    account_profile_id: actor.id,
    assignment_id: input.assignment_id,
    event_type: input.event_type,
    client_event_id: input.client_event_id || newPhase2Id('evt'),
    site_challenge_code: input.site_challenge_code || null,
    device_recorded_at: input.device_recorded_at || new Date().toISOString(),
    accuracy_meters: input.accuracy_meters ?? null,
    location_note: input.location_note || null,
    sync_state: 'LOCAL_DRAFT',
    created_at: new Date().toISOString(),
  };

  const existing = getOfflineAttendanceDraftsStore(actor.id);
  saveOfflineAttendanceDraftsStore(actor.id, [draft, ...existing]);
  return draft;
}

export function listOfflineAttendanceDrafts(actor: Profile | null | undefined): OfflineAttendanceDraft[] {
  if (!actor) return [];
  return getOfflineAttendanceDraftsStore(actor.id);
}

export function flushOfflineAttendanceDrafts(
  actor: Profile | null | undefined
): { processed: number; syncedCount: number; failedCount: number; drafts: OfflineAttendanceDraft[] } {
  if (!actor) {
    throw new Phase2AuthorizationError('Authentication required to flush offline attendance drafts.');
  }

  const drafts = getOfflineAttendanceDraftsStore(actor.id);
  // Process in chronological order so CHECK_IN flushes before CHECK_OUT
  const sortedAsc = [...drafts].sort(
    (a, b) => new Date(a.device_recorded_at).getTime() - new Date(b.device_recorded_at).getTime()
  );

  let processed = 0;
  let syncedCount = 0;
  let failedCount = 0;

  const updatedMap = new Map<string, OfflineAttendanceDraft>();
  for (const d of sortedAsc) {
    if (d.sync_state === 'SYNCED_PENDING_REVIEW') {
      updatedMap.set(d.id, d);
      continue;
    }
    processed++;
    try {
      recordAttendanceEvent(actor, {
        assignment_id: d.assignment_id,
        event_type: d.event_type,
        client_event_id: d.client_event_id,
        site_challenge_code: d.site_challenge_code,
        device_recorded_at: d.device_recorded_at,
        is_offline_draft: true,
        accuracy_meters: d.accuracy_meters,
        location_note: d.location_note,
      });
      syncedCount++;
      updatedMap.set(d.id, { ...d, sync_state: 'SYNCED_PENDING_REVIEW', failure_reason: undefined });
    } catch (err) {
      failedCount++;
      updatedMap.set(d.id, {
        ...d,
        sync_state: 'FAILED',
        failure_reason: err instanceof Error ? err.message : 'Sync validation error',
      });
    }
  }

  const nextDrafts = drafts.map((d) => updatedMap.get(d.id) || d);
  saveOfflineAttendanceDraftsStore(actor.id, nextDrafts);
  return { processed, syncedCount, failedCount, drafts: nextDrafts };
}

export function reviewAndApproveAttendance(
  actor: Profile | null | undefined,
  assignmentId: string,
  approve: boolean,
  notes?: string
): { ledgerEntry: ServiceLedgerEntry | null; approvedMinutes: number; status: 'APPROVED' | 'REJECTED' } {
  const verifiedActor = requireApprovedActor(actor);
  const p4 = getPhase4Store();
  const aIdx = p4.assignments.findIndex((a) => a.id === assignmentId);
  if (aIdx === -1) {
    throw new Phase2ValidationError('Assignment not found.');
  }

  const assign = p4.assignments[aIdx];
  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.id === assign.volunteer_profile_id);
  if (!vp) {
    throw new Phase2ValidationError('Volunteer profile not found.');
  }

  // Strictly block self-approval
  if (vp.profile_id === verifiedActor.id) {
    throw new Phase2AuthorizationError(
      'Self-approval prohibited: volunteer cannot approve their own service attendance.'
    );
  }

  requireOrgSupervisor(verifiedActor, assign.organization_id);

  const p6 = getPhase6Store();

  // Duplicate approval guard
  if (p6.ledger.some((l) => l.assignment_id === assignmentId && !l.is_reversed)) {
    throw new Phase2AuthorizationError(
      'Duplicate approval blocked: verified service ledger entry already exists for this assignment.'
    );
  }

  const checkIn = p6.events.find((e) => e.assignment_id === assignmentId && e.event_type === 'CHECK_IN');
  const checkOut = p6.events.find((e) => e.assignment_id === assignmentId && e.event_type === 'CHECK_OUT');

  if (!checkIn || !checkOut) {
    throw new Phase2ValidationError(
      'Both CHECK_IN and CHECK_OUT events must be synchronized before supervisor review.'
    );
  }

  const now = new Date().toISOString();

  if (!approve) {
    p6.events = p6.events.map((e) =>
      e.assignment_id === assignmentId
        ? {
            ...e,
            verification_status: 'REJECTED',
            reviewed_by: verifiedActor.id,
            reviewed_at: now,
            review_notes: notes?.trim() || 'Rejected by supervisor',
          }
        : e
    );
    savePhase6Store(p6);
    appendAudit(verifiedActor.id, 'REJECT_ATTENDANCE', 'volunteer_assignments', assignmentId, notes || 'Rejected');
    return { ledgerEntry: null, approvedMinutes: 0, status: 'REJECTED' };
  }

  const minutes = Math.floor(
    (new Date(checkOut.device_recorded_at).getTime() - new Date(checkIn.device_recorded_at).getTime()) /
      60000
  );
  if (minutes <= 0 || minutes > 1440) {
    throw new Phase2ValidationError(`Invalid attendance duration (${minutes} minutes).`);
  }

  const shift = p4.shifts.find((s) => s.id === assign.shift_id);
  if (!shift) {
    throw new Phase2ValidationError('Associated shift not found.');
  }

  const entry: ServiceLedgerEntry = {
    id: newPhase2Id('slg'),
    assignment_id: assignmentId,
    shift_id: assign.shift_id,
    organization_id: assign.organization_id,
    disaster_id: shift.disaster_id,
    volunteer_profile_id: vp.id,
    check_in_event_id: checkIn.id,
    check_out_event_id: checkOut.id,
    approved_minutes: minutes,
    approved_by: verifiedActor.id,
    approval_notes: notes?.trim() || null,
    approved_at: now,
    is_reversed: false,
    reversed_reason: null,
  };

  p6.events = p6.events.map((e) =>
    e.assignment_id === assignmentId
      ? {
          ...e,
          verification_status: 'APPROVED',
          reviewed_by: verifiedActor.id,
          reviewed_at: now,
          review_notes: notes?.trim() || 'Verified & approved',
        }
      : e
  );
  p6.ledger = [entry, ...p6.ledger];
  savePhase6Store(p6);

  p4.assignments[aIdx] = { ...assign, status: 'COMPLETED' };
  savePhase4Store(p4);

  appendAudit(
    verifiedActor.id,
    'APPROVE_SERVICE_HOURS',
    'service_ledger',
    entry.id,
    `Credited ${minutes} minutes for assignment ${assignmentId}`
  );
  return { ledgerEntry: entry, approvedMinutes: minutes, status: 'APPROVED' };
}

export function reverseServiceLedgerEntry(
  actor: Profile | null | undefined,
  ledgerId: string,
  reason: string
): ServiceLedgerEntry {
  const verifiedActor = requireApprovedActor(actor);
  if (!reason.trim()) {
    throw new Phase2ValidationError('Audit reason is required to reverse a verified service entry.');
  }

  const p6 = getPhase6Store();
  const idx = p6.ledger.findIndex((l) => l.id === ledgerId);
  if (idx === -1) {
    throw new Phase2ValidationError('Service ledger entry not found.');
  }

  const entry = p6.ledger[idx];
  requireOrgSupervisor(verifiedActor, entry.organization_id);

  const updated: ServiceLedgerEntry = {
    ...entry,
    is_reversed: true,
    reversed_reason: reason.trim(),
  };
  p6.ledger[idx] = updated;
  savePhase6Store(p6);
  appendAudit(verifiedActor.id, 'REVERSE_SERVICE_LEDGER', 'service_ledger', ledgerId, reason.trim());
  return updated;
}

export function listAttendanceEventsForAssignment(assignmentId: string): AttendanceEventRecord[] {
  return getPhase6Store().events.filter((e) => e.assignment_id === assignmentId);
}

export function listOrgPendingAttendanceAssignments(
  actor: Profile | null | undefined,
  organizationId: string
): {
  assignment_id: string;
  shift_title: string;
  volunteer_name: string;
  volunteer_profile_id: string;
  check_in: AttendanceEventRecord | null;
  check_out: AttendanceEventRecord | null;
  ledger: ServiceLedgerEntry | null;
}[] {
  const verifiedActor = requireApprovedActor(actor);
  requireOrgSupervisor(verifiedActor, organizationId);

  const p4 = getPhase4Store();
  const p3 = getPhase3Store();
  const p6 = getPhase6Store();

  return p4.assignments
    .filter((a) => a.organization_id === organizationId && (a.status === 'ACCEPTED' || a.status === 'COMPLETED'))
    .map((a) => {
      const sh = p4.shifts.find((s) => s.id === a.shift_id);
      const vp = p3.profiles.find((p) => p.id === a.volunteer_profile_id);
      const evs = p6.events.filter((e) => e.assignment_id === a.id);
      const checkIn = evs.find((e) => e.event_type === 'CHECK_IN') || null;
      const checkOut = evs.find((e) => e.event_type === 'CHECK_OUT') || null;
      const ledger = p6.ledger.find((l) => l.assignment_id === a.id && !l.is_reversed) || null;
      return {
        assignment_id: a.id,
        shift_title: sh?.title || a.shift_id,
        volunteer_name: vp?.full_name || a.volunteer_profile_id,
        volunteer_profile_id: a.volunteer_profile_id,
        check_in: checkIn,
        check_out: checkOut,
        ledger,
      };
    })
    .filter((row) => row.check_in !== null || row.check_out !== null);
}

export function getVolunteerVerifiedHoursSummary(profileId: string): {
  verifiedMinutes: number;
  verifiedHours: number;
  pendingAssignmentsCount: number;
  entries: ServiceLedgerEntry[];
} {
  const p3 = getPhase3Store();
  const vp = p3.profiles.find((p) => p.profile_id === profileId);
  if (!vp) {
    return { verifiedMinutes: 0, verifiedHours: 0, pendingAssignmentsCount: 0, entries: [] };
  }
  const p6 = getPhase6Store();
  const entries = p6.ledger.filter((l) => l.volunteer_profile_id === vp.id && !l.is_reversed);
  const verifiedMinutes = entries.reduce((sum, e) => sum + e.approved_minutes, 0);

  const pendingAssignments = new Set(
    p6.events
      .filter((e) => e.volunteer_profile_id === vp.id && e.verification_status === 'PENDING_REVIEW')
      .map((e) => e.assignment_id)
  );

  return {
    verifiedMinutes,
    verifiedHours: Math.round((verifiedMinutes / 60) * 10) / 10,
    pendingAssignmentsCount: pendingAssignments.size,
    entries,
  };
}
