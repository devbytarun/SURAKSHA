import { resetPhase2Store, Phase2AuthorizationError, Phase2ValidationError } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { resetLocalCases, getLocalCases } from '../src/services/caseService.ts';
import { sanitizeCaseForUser } from '../src/lib/permissions.ts';
import { scoreCandidate } from '../src/lib/matching.ts';
import { registerOrganization, verifyOrganization } from '../src/services/orgService.ts';
import {
  resetCoordinationStore,
  submitVolunteerFoundReport,
  submitCityMissingAssistance,
  recordVerificationIntegrationDecision,
  listVolunteerAssistedCaseStatuses,
  listIntegrationEventsForActor,
} from '../src/services/coordinationService.ts';
import type { Profile, CandidateRow } from '../src/types/index.ts';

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

async function assertRejects(fn: () => Promise<any>, expectedClass: any, name: string) {
  try {
    await fn();
    console.error(`  ❌ FAIL: ${name} (did not reject)`);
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

function assertThrowsSync(fn: () => any, expectedClass: any, name: string) {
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

async function runPhase5Tests() {
  console.log('🔗 Running Suraksha Phase 5 SURAKSHA Case & Volunteer Integration Tests...\n');
  resetPhase2Store();
  resetPhase3VolunteerStore();
  resetLocalCases();
  resetCoordinationStore();

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'Admin' });
  const reviewer = makeProfile({ id: 'demo-reviewer', role: 'REVIEWER', full_name: 'Kavita Nair' });
  const fieldVolRohan = makeProfile({ id: 'demo-volunteer', role: 'VOLUNTEER', full_name: 'Rohan Mehra' });
  const cityVolJaipur = makeProfile({ id: 'vol-jaipur-demo', role: 'VOLUNTEER', full_name: 'Ananya Rathore' });
  const unverifiedVol = makeProfile({ id: 'vol-unverified-demo', role: 'VOLUNTEER', full_name: 'Vikash Verma' });
  const ngoACoord = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'Sunil Rawat' });
  const ngoBCoord = makeProfile({ id: 'ngo-b-coord', role: 'VOLUNTEER', full_name: 'Stranger Volunteer' });

  const { organization: orgB } = registerOrganization(ngoACoord, {
    name: 'Separate Org B',
    registration_number: 'ORG-B-P5',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  verifyOrganization(admin, orgB.id, 'VERIFIED');

  // 1. Safeguards & Track Gating
  console.log('--- 1. Verification, Mode, Photo & Consent Safeguards ---');
  await assertRejects(
    () =>
      submitVolunteerFoundReport(unverifiedVol, {
        disaster_id: 'dis-hp-floods-2026',
        location_id: 'site-kullu-camp',
        comm_status: 'CANNOT_COMMUNICATE',
        found_location: 'Kullu Camp',
        gender: 'Male',
        clothing: 'Blue jacket',
      }),
    Phase2AuthorizationError,
    'Unverified volunteer blocked from submitting found-person report'
  );

  await assertRejects(
    () =>
      submitVolunteerFoundReport(cityVolJaipur, {
        disaster_id: 'dis-hp-floods-2026',
        location_id: 'site-kullu-camp',
        comm_status: 'CANNOT_COMMUNICATE',
        found_location: 'Kullu Camp',
        gender: 'Male',
        clothing: 'Blue jacket',
      }),
    Phase2AuthorizationError,
    'City-remote volunteer blocked from field found-person camp submission'
  );

  await assertRejects(
    () =>
      submitVolunteerFoundReport(fieldVolRohan, {
        disaster_id: 'dis-hp-floods-2026',
        location_id: 'site-kullu-camp',
        comm_status: 'CANNOT_COMMUNICATE',
        found_location: 'Kullu Camp',
        gender: 'Male',
        clothing: 'Blue jacket',
        photoAttached: true,
        photoConsentGranted: false,
      }),
    Phase2ValidationError,
    'Photo safeguard blocks attachment without explicit consent'
  );

  await assertRejects(
    () =>
      submitCityMissingAssistance(fieldVolRohan, {
        disaster_id: 'dis-hp-floods-2026',
        family_consent_recorded: true,
        full_name: 'Suresh Thakur',
        gender: 'Male',
        last_seen_location: 'Kullu',
        clothing: 'Red parka',
      }),
    Phase2AuthorizationError,
    'Field-only volunteer blocked from city-remote missing-person desk'
  );

  await assertRejects(
    () =>
      submitCityMissingAssistance(cityVolJaipur, {
        disaster_id: 'dis-hp-floods-2026',
        family_consent_recorded: false,
        full_name: 'Suresh Thakur',
        gender: 'Male',
        last_seen_location: 'Kullu',
        clothing: 'Red parka',
      }),
    Phase2ValidationError,
    'City missing assistance requires recorded family knowledge & consent'
  );

  // 2. Himachal Found Report + Jaipur Assisted Missing Report + Authoritative Matching
  console.log('\n--- 2. End-to-End Volunteer Found + City Missing -> Matching -> Reviewer Approval ---');
  const foundRes = await submitVolunteerFoundReport(fieldVolRohan, {
    disaster_id: 'dis-hp-floods-2026',
    location_id: 'site-kullu-camp',
    comm_status: 'CANNOT_COMMUNICATE',
    found_location: 'Kullu Valley Primary Relief Shelter',
    full_name: 'Suresh Thakur',
    approximate_age: 42,
    gender: 'Male',
    clothing: 'Red waterproof parka, grey trekking pants',
    identifying_clue: 'Crescent scar on left cheek, brass Kada bracelet',
    report_notes: 'Confidential camp note: mildly hypothermic, treated by camp medic.',
    client_event_id: 'evt-kullu-found-001',
  });
  assert(
    foundRes.event.review_status === 'SUBMITTED' &&
      foundRes.event.disaster_id === 'dis-hp-floods-2026' &&
      foundRes.event.volunteer_profile_id === 'vol-rohan-himachal' &&
      !foundRes.deduplicated,
    'Field volunteer submits FOUND report with SUBMITTED status & disaster provenance'
  );

  // Offline replay idempotency
  const replayRes = await submitVolunteerFoundReport(fieldVolRohan, {
    disaster_id: 'dis-hp-floods-2026',
    location_id: 'site-kullu-camp',
    comm_status: 'CANNOT_COMMUNICATE',
    found_location: 'Kullu Valley Primary Relief Shelter',
    gender: 'Male',
    clothing: 'Red waterproof parka, grey trekking pants',
    client_event_id: 'evt-kullu-found-001',
  });
  assert(
    replayRes.deduplicated && replayRes.caseId === foundRes.caseId,
    'Duplicate client_event_id deduplicates without creating duplicate case'
  );

  const missingRes = await submitCityMissingAssistance(cityVolJaipur, {
    disaster_id: 'dis-hp-floods-2026',
    location_id: 'site-jaipur-desk',
    family_consent_recorded: true,
    full_name: 'Suresh Thakur',
    age: 42,
    gender: 'Male',
    last_seen_location: 'Kullu Bus Stand, Beas Bridge',
    clothing: 'Red waterproof parka, grey trekking pants',
    identifying_clue: 'Crescent scar on left cheek, brass Kada bracelet',
    report_notes: 'Assisted family from Jaipur on helpline.',
  });
  assert(
    missingRes.event.event_type === 'CITY_VOLUNTEER_MISSING_ASSIST' &&
      missingRes.event.review_status === 'SUBMITTED',
    'Jaipur city volunteer logs MISSING assistance report with consent'
  );

  const allCases = getLocalCases();
  const storedFound = allCases.find((c) => c.case.id === foundRes.caseId)!;
  const storedMissing = allCases.find((c) => c.case.id === missingRes.caseId)!;

  assert(
    storedFound.report.disaster_id === 'dis-hp-floods-2026' &&
      storedFound.report.volunteer_profile_id === 'vol-rohan-himachal' &&
      storedMissing.report.volunteer_profile_id === 'vol-ananya-jaipur',
    'Cases carry disaster_id, location_id, and volunteer_profile_id provenance'
  );

  // Authoritative matching engine aligns them cleanly
  const candidateRow: CandidateRow = {
    report_id: storedFound.report.id,
    case_id: storedFound.case.id,
    case_uid: storedFound.case.case_uid,
    case_type: storedFound.case.case_type,
    found_location: storedFound.report.found_location,
    full_name: storedFound.attributes.full_name,
    alternative_names: storedFound.attributes.alternative_names,
    age: storedFound.attributes.age,
    approximate_age: storedFound.attributes.approximate_age,
    gender: storedFound.attributes.gender,
    blood_group: storedFound.attributes.blood_group,
    height_cm: storedFound.attributes.height_cm,
    weight_kg: storedFound.attributes.weight_kg,
    build: storedFound.attributes.build,
    hair_description: storedFound.attributes.hair_description,
    hair_colour: storedFound.attributes.hair_colour,
    eye_colour: storedFound.attributes.eye_colour,
    skin_description: storedFound.attributes.skin_description,
    birthmarks: storedFound.attributes.birthmarks,
    scars: storedFound.attributes.scars,
    tattoos: storedFound.attributes.tattoos,
    anatomical_features: storedFound.attributes.anatomical_features,
    clothing: storedFound.attributes.clothing,
    footwear: storedFound.attributes.footwear,
    accessories: storedFound.attributes.accessories,
    belongings: storedFound.attributes.belongings,
    identifying_clue: storedFound.attributes.identifying_clue,
    condition_status: storedFound.attributes.condition_status,
  };
  const matchEval = scoreCandidate(
    storedMissing.attributes,
    candidateRow,
    storedMissing.report.found_location
  );
  assert(
    matchEval.score >= 70 && matchEval.confidenceTier === 'HIGH',
    `Authoritative matching scores Suresh missing vs found pair high (${matchEval.score})`
  );

  // 3. Permission-Controlled Information Exchange & Reviewer Isolation
  console.log('\n--- 3. Verification Boundary & PII Masking Isolation ---');
  assertThrowsSync(
    () =>
      recordVerificationIntegrationDecision(
        cityVolJaipur,
        missingRes.caseId,
        foundRes.caseId,
        'VERIFIED',
        'Volunteer attempt'
      ),
    Phase2AuthorizationError,
    'City volunteer strictly blocked from approving identity matches'
  );
  assertThrowsSync(
    () =>
      recordVerificationIntegrationDecision(
        fieldVolRohan,
        missingRes.caseId,
        foundRes.caseId,
        'VERIFIED',
        'Field volunteer attempt'
      ),
    Phase2AuthorizationError,
    'Field volunteer strictly blocked from approving identity matches'
  );

  // PII sanitization keeps private report_notes hidden from other volunteers
  const sanitizedForStranger = sanitizeCaseForUser(storedFound, ngoBCoord);
  assert(
    sanitizedForStranger.report.report_notes !== storedFound.report.report_notes,
    'Sensitive camp notes masked from non-owner volunteers'
  );

  // Authorized REVIEWER verifies match
  const verifyEv = recordVerificationIntegrationDecision(
    reviewer,
    missingRes.caseId,
    foundRes.caseId,
    'VERIFIED',
    'Verified scar and brass Kada match by Kullu camp officer'
  );
  assert(verifyEv.review_status === 'VERIFIED_MATCH', 'Authorized REVIEWER verifies reunification pair');

  // City volunteer tracks own assisted case status safely
  const jaipurTracked = listVolunteerAssistedCaseStatuses(cityVolJaipur);
  assert(
    jaipurTracked.some((c) => c.case_id === missingRes.caseId && c.status === 'VERIFIED_MATCH'),
    'City volunteer tracks high-level VERIFIED_MATCH status of their assisted case'
  );

  // Reviewer/Admin see integration events; Jaipur volunteer sees only own
  const jaipurEvents = listIntegrationEventsForActor(cityVolJaipur);
  assert(
    jaipurEvents.every((ev) => ev.volunteer_profile_id === 'vol-ananya-jaipur'),
    'Volunteer integration event query scoped strictly to own volunteer provenance'
  );
  assert(
    listIntegrationEventsForActor(reviewer).length >= 3,
    'REVIEWER inspects complete non-PII integration provenance stream'
  );

  if (failures > 0) {
    console.error(`\n❌ PHASE 5 INTEGRATION TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 5 SURAKSHA CASE & VOLUNTEER INTEGRATION TESTS PASSED! (0 Errors)');
}

runPhase5Tests();
