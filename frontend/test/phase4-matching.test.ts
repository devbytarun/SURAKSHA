import { resetPhase2Store, Phase2AuthorizationError, Phase2ValidationError } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { resetPhase4AssignmentStore } from '../src/services/phase4AssignmentStore.ts';
import { registerOrganization, verifyOrganization } from '../src/services/orgService.ts';
import {
  registerOrUpdateVolunteerProfile,
  submitVolunteerCredential,
  verifyVolunteerProfile,
  reviewVolunteerCredential,
} from '../src/services/volunteerService.ts';
import {
  matchVolunteersForShift,
  createVolunteerShift,
  applyToShift,
  reviewApplicationAndAssign,
  createDirectAssignment,
  respondToAssignment,
  listApplicationsForOrg,
} from '../src/services/assignmentService.ts';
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
      console.error(`  ❌ FAIL: ${name} (threw wrong error: ${String(err)})`);
      failures++;
    }
  }
}

function runPhase4Tests() {
  console.log('🎯 Running Suraksha Phase 4 Eligibility-First Matching & Capacity Tests...\n');
  resetPhase2Store();
  resetPhase3VolunteerStore();
  resetPhase4AssignmentStore();

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'Admin' });
  const ngoACoord = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'NGO A Coordinator' });
  const ngoBCoord = makeProfile({ id: 'ngo-b-coord', role: 'NGO', full_name: 'NGO B Coordinator' });

  const volCloseUnqualified = makeProfile({ id: 'vol-unverified-demo', role: 'VOLUNTEER', full_name: 'Vikash Verma' });
  const volNerchowkMed = makeProfile({ id: 'vol-nerchowk-med', role: 'VOLUNTEER', full_name: 'Dr. Kavita Sen' });
  const volKulluMed = makeProfile({ id: 'vol-kullu-med', role: 'VOLUNTEER', full_name: 'Amit Negi' });

  // Register & verify NGO B for cross-org isolation tests
  const { organization: orgB } = registerOrganization(ngoBCoord, {
    name: 'Org B Relief',
    registration_number: 'ORG-B-P4',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  verifyOrganization(admin, orgB.id, 'VERIFIED');

  // Register Dr. Kavita Sen in Nerchowk (~5.4 km from Mandi) with VERIFIED medical credential
  const vpKavita = registerOrUpdateVolunteerProfile(volNerchowkMed, {
    full_name: 'Dr. Kavita Sen',
    city: 'Nerchowk',
    state: 'Himachal Pradesh',
    languages: ['Hindi', 'English'],
    availability_status: 'IMMEDIATE',
    availability_hours_per_week: 24,
    participation_mode: 'FIELD',
    affiliation_type: 'INDEPENDENT',
    preferred_activities: ['Emergency triage'],
    consent_location_checkin: true,
    consent_personal_info_org: false,
    submitForReview: true,
  });
  verifyVolunteerProfile(admin, vpKavita.id, 'VERIFIED');
  const kavitaCred = submitVolunteerCredential(volNerchowkMed, vpKavita.id, {
    credential_title: 'Verified Medical Triage & Trauma Support',
    issuer_name: 'AIIMS Trauma Network',
    evidence_reference: 'kavita-med.pdf',
    expires_at: '2028-12-31',
  });
  reviewVolunteerCredential(admin, kavitaCred.id, 'VERIFIED');

  // Register Amit Negi in Kullu (~31 km from Mandi) also VERIFIED medical credential
  const vpAmit = registerOrUpdateVolunteerProfile(volKulluMed, {
    full_name: 'Amit Negi',
    city: 'Kullu',
    state: 'Himachal Pradesh',
    languages: ['Hindi'],
    availability_status: 'IMMEDIATE',
    availability_hours_per_week: 24,
    participation_mode: 'FIELD',
    affiliation_type: 'INDEPENDENT',
    preferred_activities: ['First aid'],
    consent_location_checkin: true,
    consent_personal_info_org: false,
    submitForReview: true,
  });
  verifyVolunteerProfile(admin, vpAmit.id, 'VERIFIED');
  const amitCred = submitVolunteerCredential(volKulluMed, vpAmit.id, {
    credential_title: 'Certified First Aid Responder',
    issuer_name: 'Red Cross',
    evidence_reference: 'amit-fa.pdf',
    expires_at: '2028-12-31',
  });
  reviewVolunteerCredential(admin, amitCred.id, 'VERIFIED');

  // 1. Eligibility-first vs Distance + Exclusion explanations
  console.log('--- 1. Eligibility-First Matching & Distance Tie-Breaking ---');
  const mandiResults = matchVolunteersForShift(ngoACoord, 'shift-mandi-medical');
  const closeEval = mandiResults.find((r) => r.volunteer_name === 'Vikash Verma')!;
  const kavitaEval = mandiResults.find((r) => r.volunteer_name === 'Dr. Kavita Sen')!;
  const amitEval = mandiResults.find((r) => r.volunteer_name === 'Amit Negi')!;

  assert(
    kavitaEval.eligible && amitEval.eligible,
    'Qualified verified medical volunteers pass eligibility gates'
  );
  assert(
    !closeEval.eligible && closeEval.exclusion_reasons.some((msg) => /PENDING_REVIEW|not verified/i.test(msg)),
    'Closer volunteer in Mandi without verified credential is excluded with clear reason'
  );
  assert(
    mandiResults[0].volunteer_profile_id === vpKavita.id &&
      mandiResults.indexOf(kavitaEval) < mandiResults.indexOf(amitEval),
    'Among eligible volunteers, closer Nerchowk candidate ranks ahead of farther Kullu candidate'
  );
  assert(
    mandiResults.indexOf(amitEval) < mandiResults.indexOf(closeEval),
    'Farther qualified volunteer ranks ahead of closer unqualified candidate'
  );

  // Jaipur city shift matching
  const jaipurResults = matchVolunteersForShift(ngoACoord, 'shift-jaipur-desk');
  const ananyaEval = jaipurResults.find((r) => r.volunteer_name === 'Ananya Rathore')!;
  const rohanOnJaipur = jaipurResults.find((r) => r.volunteer_name === 'Rohan Mehra')!;
  assert(ananyaEval.eligible, 'Jaipur CITY_REMOTE volunteer is eligible for Jaipur remote desk');
  assert(
    !rohanOnJaipur.eligible &&
      rohanOnJaipur.exclusion_reasons.some((m) => /Mode mismatch/i.test(m)),
    'FIELD-only volunteer excluded from CITY_REMOTE shift with mode explanation'
  );

  // 2. Volunteer Applications, NGO Review & Ineligible Block
  console.log('\n--- 2. Shift Applications, NGO Review & Cross-Org Isolation ---');
  assertThrows(
    () => matchVolunteersForShift(ngoBCoord, 'shift-mandi-medical'),
    Phase2AuthorizationError,
    'Cross-org block: NGO B cannot evaluate shortlist for NGO A shift'
  );

  // Vikash applies to medical shift cleanly (records ineligible snapshot); NGO review MUST reject approving Vikash!
  const vikashApp = applyToShift(volCloseUnqualified, 'shift-mandi-medical', 'I live in Mandi');
  assert(vikashApp.eligible_at_apply === false, 'Application captures ineligible state transparently');
  assertThrows(
    () => reviewApplicationAndAssign(ngoACoord, vikashApp.id, 'APPROVED'),
    Phase2AuthorizationError,
    'NGO coordinator blocked from approving ineligible applicant for qualified medical shift'
  );

  // Cross-org block on NGO A's applications
  assertThrows(
    () => listApplicationsForOrg(ngoBCoord, 'org-himalayan-aid'),
    Phase2AuthorizationError,
    'Cross-org block: NGO B cannot inspect NGO A applications'
  );

  // 3. Capacity Protection & Assignment Acceptance
  console.log('\n--- 3. Assignment Acceptance & Strict Capacity Protection ---');
  const cap1Shift = createVolunteerShift(ngoACoord, 'org-himalayan-aid', {
    disaster_id: 'dis-hp-floods-2026',
    site_city: 'Mandi',
    site_state: 'Himachal Pradesh',
    title: 'Single-Seat ICU Triage Backup',
    participation_mode: 'FIELD',
    required_skill_category: 'MEDICAL',
    required_credential_keyword: 'medical|first aid',
    safety_tier: 'QUALIFIED_ONLY',
    starts_at: '2026-08-16T08:00:00.000Z',
    ends_at: '2026-08-16T14:00:00.000Z',
    max_capacity: 1,
  });

  // Amit applies, NGO approves; meanwhile NGO also extends direct offer to Kavita
  const amitApp = applyToShift(volKulluMed, cap1Shift.id, 'Can drive from Kullu');
  assert(amitApp.eligible_at_apply === true, 'Verified Kullu paramedic/first-aider passes shift check');

  const { assignment: amitOffer } = reviewApplicationAndAssign(ngoACoord, amitApp.id, 'APPROVED');
  const kavitaOffer = createDirectAssignment(ngoACoord, cap1Shift.id, vpKavita.id);
  assert(amitOffer !== null && kavitaOffer.status === 'OFFERED', 'Both eligible candidates hold offered slots');

  // Stranger cannot accept Amit's offer
  assertThrows(
    () => respondToAssignment(volNerchowkMed, amitOffer!.id, 'ACCEPTED'),
    Phase2AuthorizationError,
    'Volunteer cannot accept another volunteer assignment'
  );

  // Kavita accepts first -> fills capacity 1/1
  const acceptedRes = respondToAssignment(volNerchowkMed, kavitaOffer.id, 'ACCEPTED');
  assert(
    acceptedRes.assignment.status === 'ACCEPTED' &&
      acceptedRes.shift.assigned_count === 1 &&
      acceptedRes.shift.status === 'FILLED',
    'First accepted volunteer fills single-seat shift (1/1 FILLED)'
  );

  // Amit tries to accept after capacity reached -> strictly blocked!
  assertThrows(
    () => respondToAssignment(volKulluMed, amitOffer!.id, 'ACCEPTED'),
    Phase2ValidationError,
    'Capacity protection blocks oversubscription when shift is already 1/1 FILLED'
  );

  if (failures > 0) {
    console.error(`\n❌ PHASE 4 MATCHING & ASSIGNMENT TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 4 MATCHING, ASSIGNMENT & CAPACITY TESTS PASSED! (0 Errors)');
}

runPhase4Tests();
