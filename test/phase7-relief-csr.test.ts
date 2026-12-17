import { resetPhase2Store, Phase2AuthorizationError } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { resetPhase4AssignmentStore as resetP4 } from '../src/services/phase4AssignmentStore.ts';
import { resetPhase6AttendanceStore } from '../src/services/phase6AttendanceStore.ts';
import { resetPhase7Store } from '../src/services/phase7Store.ts';
import { resetLocalCases } from '../src/services/caseService.ts';
import { registerOrganization, verifyOrganization, assignOrgMembership, listReliefRequirements } from '../src/services/orgService.ts';
import { createDirectAssignment as offerShift, respondToAssignment as acceptShift } from '../src/services/assignmentService.ts';
import { issueSiteChallenge, recordAttendanceEvent, reviewAndApproveAttendance } from '../src/services/attendanceService.ts';
import { submitReliefDelivery, confirmReliefDelivery, listDeliveriesForOrg } from '../src/services/reliefDeliveryService.ts';
import { getCsrImpactSummaries, getCommandCenterSummary, createSponsorAllocation } from '../src/services/csrService.ts';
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

function runPhase7Tests() {
  console.log('📊 Running Suraksha Phase 7 Relief Deliveries, Command Center & CSR Tests...\n');
  resetPhase2Store();
  resetPhase3VolunteerStore();
  resetP4();
  resetPhase6AttendanceStore(['demo-volunteer']);
  resetPhase7Store();
  resetLocalCases();

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'Admin' });
  const ngoCoordA = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'Sunil Rawat' });
  const ngoSupA = makeProfile({ id: 'demo-ngo-sup', role: 'NGO', full_name: 'Deepa Joshi' });
  const ngoCoordB = makeProfile({ id: 'ngo-b-coord', role: 'NGO', full_name: 'Other Org B' });
  const rohanVol = makeProfile({ id: 'demo-volunteer', role: 'VOLUNTEER', full_name: 'Rohan Mehra' });
  const csrSponsor = makeProfile({ id: 'demo-csr', role: 'FAMILY', full_name: 'CSR Trustee A' });
  const foreignSponsor = makeProfile({ id: 'other-csr', role: 'FAMILY', full_name: 'CSR Trustee B' });

  // Add second supervisor inside Org A so delivery has independent confirmation
  assignOrgMembership(ngoCoordA, 'org-himalayan-aid', ngoSupA.id, 'SUPERVISOR');

  // Register Org B cleanly
  const { organization: orgB } = registerOrganization(ngoCoordB, {
    name: 'Org B Shield',
    registration_number: 'ORG-B-P7',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  verifyOrganization(admin, orgB.id, 'VERIFIED');

  // 1. Relief Delivery Confirmation Workflow
  console.log('--- 1. Relief Delivery Workflow, Self-Confirm Block & Requirement Fulfillment ---');
  const initialFoodReq = listReliefRequirements('dis-hp-floods-2026').find((r) => r.id === 'req-kullu-food')!;
  const initialQty = initialFoodReq.fulfilled_quantity; // 120

  assertThrows(
    () =>
      submitReliefDelivery(ngoCoordB, orgB.id, {
        requirement_id: 'req-kullu-food',
        item_label: 'Foreign Org Packets',
        quantity: 50,
        unit: 'food packets',
        client_event_id: 'deliv-foreign',
      }),
    Phase2AuthorizationError,
    'Cross-org block: Org B cannot log deliveries on Org A unclaimed requirement'
  );

  const subRes = submitReliefDelivery(ngoCoordA, 'org-himalayan-aid', {
    requirement_id: 'req-kullu-food',
    item_label: 'Cooked Rice & Dal Packets',
    quantity: 380,
    unit: 'food packets',
    evidence_reference: 'kullu-camp-manifest-04.pdf',
    client_event_id: 'deliv-kullu-380',
  });
  assert(
    subRes.delivery.confirmation_status === 'PENDING_CONFIRMATION' && !subRes.deduplicated,
    'Delivery submitted in PENDING_CONFIRMATION state'
  );

  // Idempotent retry
  const replayDeliv = submitReliefDelivery(ngoCoordA, 'org-himalayan-aid', {
    requirement_id: 'req-kullu-food',
    item_label: 'Cooked Rice & Dal Packets',
    quantity: 380,
    unit: 'food packets',
    client_event_id: 'deliv-kullu-380',
  });
  assert(replayDeliv.deduplicated && replayDeliv.delivery.id === subRes.delivery.id, 'Replay client_event_id deduplicates delivery claim');

  // Requirement fulfilled_quantity MUST NOT increase before independent confirmation
  assert(
    listReliefRequirements('dis-hp-floods-2026').find((r) => r.id === 'req-kullu-food')!.fulfilled_quantity === initialQty,
    'Pending delivery does NOT increment requirement fulfilled_quantity or CSR totals prematurely'
  );

  // Self-confirmation blocked
  assertThrows(
    () => confirmReliefDelivery(ngoCoordA, subRes.delivery.id, true, 'Self confirm'),
    Phase2AuthorizationError,
    'Submitter cannot self-confirm their own relief delivery receipt'
  );

  // Cross-org confirmation blocked
  assertThrows(
    () => confirmReliefDelivery(ngoCoordB, subRes.delivery.id, true, 'Org B confirm'),
    Phase2AuthorizationError,
    'Cross-org block: Org B cannot confirm Org A deliveries'
  );
  assertThrows(
    () => listDeliveriesForOrg(ngoCoordB, 'org-himalayan-aid'),
    Phase2AuthorizationError,
    'Cross-org block: Org B cannot inspect Org A delivery records'
  );

  // Independent Org A Supervisor confirms 380 packets -> 120 + 380 = 500 -> FULFILLED!
  const confirmed = confirmReliefDelivery(ngoSupA, subRes.delivery.id, true, 'Counted at camp store');
  assert(
    confirmed.delivery.confirmation_status === 'CONFIRMED' &&
      confirmed.updatedFulfilledQuantity === 500 &&
      confirmed.requirementStatus === 'FULFILLED',
    'Independent supervisor confirms delivery -> requirement reaches 500/500 FULFILLED'
  );

  // Rejected second delivery adds 0 units
  const rejectedSub = submitReliefDelivery(ngoCoordA, 'org-himalayan-aid', {
    requirement_id: 'req-shimla-kits',
    item_label: 'Wet Damaged Blankets',
    quantity: 40,
    unit: 'shelter kits',
    client_event_id: 'deliv-shimla-bad',
  });
  const rejectedRes = confirmReliefDelivery(ngoSupA, rejectedSub.delivery.id, false, 'Water damaged on arrival');
  assert(
    rejectedRes.delivery.confirmation_status === 'REJECTED' &&
      rejectedRes.updatedFulfilledQuantity === 75,
    'Rejected delivery adds ZERO units to requirement progress'
  );

  // 2. Pair Verified Attendance Hours + Confirmed Relief Deliveries into Command Center & CSR Portal
  console.log('\n--- 2. Command Center Rollups & Redacted CSR Impact Accounting ---');
  const assignOffer = offerShift(ngoCoordA, 'shift-kullu-food', 'vol-rohan-himachal');
  const accepted = acceptShift(rohanVol, assignOffer.id, 'ACCEPTED').assignment;
  const chal = issueSiteChallenge(ngoCoordA, 'shift-kullu-food');
  recordAttendanceEvent(rohanVol, {
    assignment_id: accepted.id,
    event_type: 'CHECK_IN',
    client_event_id: 'p7-in',
    site_challenge_code: chal.code,
    device_recorded_at: '2026-08-15T08:00:00.000Z',
  });
  recordAttendanceEvent(rohanVol, {
    assignment_id: accepted.id,
    event_type: 'CHECK_OUT',
    client_event_id: 'p7-out',
    site_challenge_code: chal.code,
    device_recorded_at: '2026-08-15T10:30:00.000Z',
  });
  reviewAndApproveAttendance(ngoSupA, accepted.id, true, 'Verified 2.5 hrs distribution shift');

  const cmd = getCommandCenterSummary({ disasterId: 'dis-hp-floods-2026' });
  assert(
    cmd.verifiedServiceHours === 2.5 &&
      cmd.confirmedDeliveriesCount === 1 &&
      cmd.confirmedDeliveredUnits === 380 &&
      cmd.fulfilledRequirementsCount >= 1,
    'Disaster Command Center reflects live 2.5 verified hours & 380 confirmed units'
  );

  const csrList = getCsrImpactSummaries(csrSponsor);
  assert(
    csrList.length === 1 &&
      csrList[0].approved_service_hours === 2.5 &&
      csrList[0].confirmed_units_delivered === 380 &&
      csrList[0].confirmed_deliveries_count === 1 &&
      csrList[0].evidence_receipts.length === 2,
    'CSR portal shows funded project with 2.5 approved hrs, 380 confirmed units & 2 provenance receipts'
  );

  // Strict Sponsor scoping: other sponsor sees 0 funded allocations unless allocated
  assert(
    getCsrImpactSummaries(foreignSponsor).length === 0,
    'Sponsor scoping: unrelated sponsor sees 0 unallocated projects'
  );

  // Admin can allocate another project safely
  const secondAlloc = createSponsorAllocation(admin, {
    sponsor_name: 'Sponsor B Fund',
    sponsor_profile_id: foreignSponsor.id,
    project_id: 'proj-kullu-kitchen',
    reporting_period: 'Q4 2026',
  });
  assert(getCsrImpactSummaries(foreignSponsor).some((a) => a.allocation_id === secondAlloc.id), 'Admin-scoped sponsor allocation visible only to assigned sponsor');

  // Strict PII Redaction check across serialized CSR output
  const serializedCsr = JSON.stringify(csrList);
  assert(
    !serializedCsr.includes('Aarav') &&
      !serializedCsr.includes('98160') &&
      !serializedCsr.includes('Meena Mehra'),
    'CSR export contains ZERO survivor identities, phone numbers, or volunteer personal details'
  );

  if (failures > 0) {
    console.error(`\n❌ PHASE 7 TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 7 RELIEF DELIVERY, COMMAND CENTER & CSR TESTS PASSED! (0 Errors)');
}

runPhase7Tests();
