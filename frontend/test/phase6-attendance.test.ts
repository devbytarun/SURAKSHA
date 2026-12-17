import { resetPhase2Store, Phase2AuthorizationError, Phase2ValidationError } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { resetPhase4AssignmentStore } from '../src/services/phase4AssignmentStore.ts';
import { resetPhase6AttendanceStore } from '../src/services/phase6AttendanceStore.ts';
import { registerOrganization, verifyOrganization } from '../src/services/orgService.ts';
import { createDirectAssignment, respondToAssignment } from '../src/services/assignmentService.ts';
import {
  issueSiteChallenge,
  recordAttendanceEvent,
  saveOfflineAttendanceDraft,
  listOfflineAttendanceDrafts,
  flushOfflineAttendanceDrafts,
  reviewAndApproveAttendance,
  reverseServiceLedgerEntry,
  getVolunteerVerifiedHoursSummary,
} from '../src/services/attendanceService.ts';
import type { Profile } from '../src/types/index.ts';

function makeProfile(overrides: Partial<Profile> & { id: string; role: Profile['role'] }): Profile {
  return {
    auth_user_id: overrides.id,
    full_name: 'Test User',
    organization_name: null,
    organization_type: overrides.role,
    verification_status: 'APPROVED',
    phone: '+91 90000 00000',
    created_at: '2026-08-14T00:00:00.000Z',
    ...overrides,
  };
}

let failures = 0;

function assert(cond: boolean, name: string) {
  if (cond) {
    console.log(`  ✅ PASS: ${name}`);
  } else {
    console.error(`  ❌ FAIL: ${name}`);
    failures++;
  }
}

function assertThrows(fn: () => void, expectedClass: any, name: string) {
  try {
    fn();
    console.error(`  ❌ FAIL: ${name} (did not throw)`);
    failures++;
  } catch (err) {
    if (err instanceof expectedClass) {
      console.log(`  ✅ PASS: ${name}`);
    } else {
      console.error(`  ❌ FAIL: ${name} (wrong error: ${String(err)})`);
      failures++;
    }
  }
}

function runPhase6Tests() {
  console.log('⏱️ Running Suraksha Phase 6 Attendance, Site-Code & Service Ledger Tests...\n');
  resetPhase2Store();
  resetPhase3VolunteerStore();
  resetPhase4AssignmentStore();
  resetPhase6AttendanceStore(['demo-volunteer', 'vol-jaipur-demo']);

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'Admin' });
  const ngoACoord = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'NGO A Supervisor' });
  const ngoBCoord = makeProfile({ id: 'ngo-b-sup', role: 'NGO', full_name: 'NGO B Supervisor' });
  const rohanUser = makeProfile({ id: 'demo-volunteer', role: 'VOLUNTEER', full_name: 'Rohan Mehra' });
  const jaipurUser = makeProfile({ id: 'vol-jaipur-demo', role: 'VOLUNTEER', full_name: 'Ananya Rathore' });

  const { organization: orgB } = registerOrganization(ngoBCoord, {
    name: 'Other Org B',
    registration_number: 'ORG-B-P6',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  verifyOrganization(admin, orgB.id, 'VERIFIED');

  // Setup accepted assignment for Rohan on Kullu shift & Ananya on Jaipur shift
  const rohanOffer = createDirectAssignment(ngoACoord, 'shift-kullu-food', 'vol-rohan-himachal');
  const rohanAssign = respondToAssignment(rohanUser, rohanOffer.id, 'ACCEPTED').assignment;

  const ananyaOffer = createDirectAssignment(ngoACoord, 'shift-jaipur-desk', 'vol-ananya-jaipur');
  const ananyaAssign = respondToAssignment(jaipurUser, ananyaOffer.id, 'ACCEPTED').assignment;

  // 1. Site Challenges, Invalid Codes & Ordering Guards
  console.log('--- 1. Site Verification Code, Ordering & Duplicate Protections ---');
  assertThrows(
    () => issueSiteChallenge(ngoBCoord, 'shift-kullu-food'),
    Phase2AuthorizationError,
    'Cross-org block: NGO B cannot issue site code for NGO A shift'
  );

  const challenge = issueSiteChallenge(ngoACoord, 'shift-kullu-food', 120);
  assert(challenge.code.startsWith('SRK-') && challenge.qr_payload.includes(challenge.code), 'NGO A issues valid QR/short-lived site challenge');

  assertThrows(
    () =>
      recordAttendanceEvent(rohanUser, {
        assignment_id: rohanAssign.id,
        event_type: 'CHECK_IN',
        client_event_id: 'evt-bad-code',
        site_challenge_code: 'SRK-0000',
      }),
    Phase2ValidationError,
    'Invalid site code rejected on online Check-In'
  );

  assertThrows(
    () =>
      recordAttendanceEvent(rohanUser, {
        assignment_id: rohanAssign.id,
        event_type: 'CHECK_OUT',
        client_event_id: 'evt-early-out',
        site_challenge_code: challenge.code,
      }),
    Phase2ValidationError,
    'Check-Out before Check-In strictly rejected'
  );

  assertThrows(
    () =>
      recordAttendanceEvent(jaipurUser, {
        assignment_id: rohanAssign.id,
        event_type: 'CHECK_IN',
        client_event_id: 'evt-wrong-actor',
        site_challenge_code: challenge.code,
      }),
    Phase2AuthorizationError,
    'Other volunteer cannot check in on Rohan assignment'
  );

  const checkInRes = recordAttendanceEvent(rohanUser, {
    assignment_id: rohanAssign.id,
    event_type: 'CHECK_IN',
    client_event_id: 'evt-rohan-in-1',
    site_challenge_code: challenge.qr_payload,
    device_recorded_at: '2026-08-15T09:00:00.000Z',
  });
  assert(checkInRes.event.verification_status === 'PENDING_REVIEW' && !checkInRes.deduplicated, 'Check-In accepted as PENDING_REVIEW');

  // Replayed identical client_event_id deduplicates safely
  const replayIn = recordAttendanceEvent(rohanUser, {
    assignment_id: rohanAssign.id,
    event_type: 'CHECK_IN',
    client_event_id: 'evt-rohan-in-1',
    site_challenge_code: challenge.code,
  });
  assert(replayIn.deduplicated && replayIn.event.id === checkInRes.event.id, 'Replayed Check-In client_event_id deduplicated cleanly');

  // Different client_event_id attempting second CHECK_IN fails
  assertThrows(
    () =>
      recordAttendanceEvent(rohanUser, {
        assignment_id: rohanAssign.id,
        event_type: 'CHECK_IN',
        client_event_id: 'evt-rohan-in-2',
        site_challenge_code: challenge.code,
      }),
    Phase2ValidationError,
    'Duplicate CHECK_IN with new event ID blocked'
  );

  // Reversed CHECK_OUT timestamp (before 09:00) rejected
  assertThrows(
    () =>
      recordAttendanceEvent(rohanUser, {
        assignment_id: rohanAssign.id,
        event_type: 'CHECK_OUT',
        client_event_id: 'evt-rohan-rev-out',
        site_challenge_code: challenge.code,
        device_recorded_at: '2026-08-15T08:30:00.000Z',
      }),
    Phase2ValidationError,
    'Reversed Check-Out timestamp before Check-In blocked'
  );

  const checkOutRes = recordAttendanceEvent(rohanUser, {
    assignment_id: rohanAssign.id,
    event_type: 'CHECK_OUT',
    client_event_id: 'evt-rohan-out-1',
    site_challenge_code: challenge.code,
    device_recorded_at: '2026-08-15T11:00:00.000Z',
  });
  assert(checkOutRes.event.verification_status === 'PENDING_REVIEW', 'Check-Out accepted as PENDING_REVIEW');

  // Before supervisor approval, verified hours MUST remain 0
  assert(
    getVolunteerVerifiedHoursSummary(rohanUser.id).verifiedMinutes === 0,
    'Completed check-in/out earns ZERO verified hours prior to independent supervisor approval'
  );

  // 2. Self-Approval Block, Cross-Org Block & Independent Supervisor Approval
  console.log('\n--- 2. Supervisor Approval, Self-Approval Block & Duplicate Protection ---');
  assertThrows(
    () => reviewAndApproveAttendance(rohanUser, rohanAssign.id, true, 'Self approving'),
    Phase2AuthorizationError,
    'Volunteer strictly blocked from self-approving their own hours'
  );
  assertThrows(
    () => reviewAndApproveAttendance(ngoBCoord, rohanAssign.id, true, 'Wrong NGO'),
    Phase2AuthorizationError,
    'Cross-org block: NGO B cannot approve NGO A volunteer attendance'
  );

  const approval = reviewAndApproveAttendance(ngoACoord, rohanAssign.id, true, 'Verified 09:00-11:00 camp kit shift');
  assert(
    approval.status === 'APPROVED' && approval.approvedMinutes === 120 && approval.ledgerEntry !== null,
    'Independent supervisor approves paired attendance -> credits 120 verified minutes (2.0 hrs)'
  );
  assert(
    getVolunteerVerifiedHoursSummary(rohanUser.id).verifiedHours === 2.0,
    'Volunteer verified summary reflects 2.0 approved hours'
  );

  // Duplicate approval attempt blocked
  assertThrows(
    () => reviewAndApproveAttendance(ngoACoord, rohanAssign.id, true, 'Replay approval'),
    Phase2AuthorizationError,
    'Duplicate approval for already-credited assignment blocked'
  );

  // 3. Account-Scoped Offline Blackout Drafts & Idempotent Flush
  console.log('\n--- 3. Account-Scoped Offline Attendance Drafts & Re-Flush Safety ---');
  saveOfflineAttendanceDraft(jaipurUser, {
    assignment_id: ananyaAssign.id,
    event_type: 'CHECK_IN',
    client_event_id: 'off-jaipur-in',
    device_recorded_at: '2026-08-15T10:00:00.000Z',
  });
  saveOfflineAttendanceDraft(jaipurUser, {
    assignment_id: ananyaAssign.id,
    event_type: 'CHECK_OUT',
    client_event_id: 'off-jaipur-out',
    device_recorded_at: '2026-08-15T12:30:00.000Z',
  });

  // Account isolation check
  assert(
    listOfflineAttendanceDrafts(rohanUser).length === 0 &&
      listOfflineAttendanceDrafts(jaipurUser).length === 2,
    'Offline attendance drafts remain strictly isolated per user account'
  );

  const flush1 = flushOfflineAttendanceDrafts(jaipurUser);
  assert(
    flush1.syncedCount === 2 &&
      flush1.failedCount === 0 &&
      getVolunteerVerifiedHoursSummary(jaipurUser.id).verifiedMinutes === 0,
    'Offline draft flush syncs into PENDING_REVIEW without auto-crediting service hours'
  );

  // Re-flushing must process 0 duplicate records
  const flush2 = flushOfflineAttendanceDrafts(jaipurUser);
  assert(flush2.processed === 0, 'Retry-safe flush skips already synchronized drafts');

  const jaipurApproval = reviewAndApproveAttendance(ngoACoord, ananyaAssign.id, true, 'Remote desk log corroborated');
  assert(jaipurApproval.approvedMinutes === 150, 'Supervisor approval credits offline-synced shift accurately (150 min)');

  // Audit reversal test
  const reversed = reverseServiceLedgerEntry(admin, approval.ledgerEntry!.id, 'Duplicate manual adjustment');
  assert(
    reversed.is_reversed && getVolunteerVerifiedHoursSummary(rohanUser.id).verifiedMinutes === 0,
    'Service ledger reversal deducts minutes cleanly with audit trail preserved'
  );

  if (failures > 0) {
    console.error(`\n❌ PHASE 6 ATTENDANCE TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 6 ATTENDANCE, SITE-CODE & LEDGER TESTS PASSED! (0 Errors)');
}

runPhase6Tests();
