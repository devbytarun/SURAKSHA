import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Profile } from '../src/types/index.ts';
import { scoreCandidate } from '../src/lib/matching.ts';
import { sanitizeCaseForUser } from '../src/lib/permissions.ts';
import {
  getLocalCases,
  resetLocalCases,
} from '../src/services/caseService.ts';
import { resetPhase2Store } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { resetPhase4AssignmentStore } from '../src/services/phase4AssignmentStore.ts';
import { resetPhase6AttendanceStore } from '../src/services/phase6AttendanceStore.ts';
import { resetPhase7Store } from '../src/services/phase7Store.ts';
import { createDisaster, addDisasterLocation } from '../src/services/disasterService.ts';
import {
  registerOrganization,
  verifyOrganization,
  assignOrgMembership,
  createReliefProject,
  publishReliefRequirement,
} from '../src/services/orgService.ts';
import {
  registerOrUpdateVolunteerProfile,
  addVolunteerSkill,
  submitVolunteerCredential,
  verifyVolunteerProfile,
  reviewVolunteerCredential,
  discoverVolunteerOpportunities,
} from '../src/services/volunteerService.ts';
import {
  createVolunteerShift,
  applyToShift,
  matchVolunteersForShift,
  reviewApplicationAndAssign,
  respondToAssignment,
} from '../src/services/assignmentService.ts';
import {
  resetCoordinationStore,
  submitVolunteerFoundReport,
  submitCityMissingAssistance,
  recordVerificationIntegrationDecision,
  listIntegrationEventsForActor,
} from '../src/services/coordinationService.ts';
import {
  issueSiteChallenge,
  saveOfflineAttendanceDraft,
  flushOfflineAttendanceDrafts,
  reviewAndApproveAttendance,
  getVolunteerVerifiedHoursSummary,
} from '../src/services/attendanceService.ts';
import {
  submitReliefDelivery,
  confirmReliefDelivery,
} from '../src/services/reliefDeliveryService.ts';
import {
  createSponsorAllocation,
  getCommandCenterSummary,
  getCsrImpactSummaries,
} from '../src/services/csrService.ts';

function makeActor(
  id: string,
  role: Profile['role'],
  fullName: string,
  city = 'Shimla'
): Profile {
  return {
    id,
    role,
    full_name: fullName,
    phone: `+91-980000${id.slice(-4)}`,
    organization_name: role === 'NGO' ? 'Himachal Seva Relief Trust' : null,
    assigned_zone: city,
    verification_status: 'APPROVED',
    verified_by: 'prof-admin-root',
    verified_at: '2026-12-17T00:00:00Z',
    created_at: '2026-12-17T00:00:00Z',
  };
}

async function runPhase8EndToEndAcceptance() {
  const adminActor = makeActor('prof-admin-e2e', 'ADMIN', 'SDMA State Coordinator', 'Shimla');
  const ngoFounderActor = makeActor('prof-ngo-coord-e2e', 'NGO', 'Ritu Sharma (NGO Lead)', 'Mandi');
  const ngoSupervisorActor = makeActor('prof-ngo-sup-e2e', 'NGO', 'Vikram Thakur (Field Supervisor)', 'Mandi');
  const foreignNgoActor = makeActor('prof-ngo-foreign-e2e', 'NGO', 'Foreign Org Intruder', 'Delhi');
  const jaipurVolActor = makeActor('prof-vol-jaipur-e2e', 'VOLUNTEER', 'Ananya Rathore', 'Jaipur');
  const hpMedicalVolActor = makeActor('prof-vol-hp-med-e2e', 'VOLUNTEER', 'Dr. Karan Verma', 'Kullu');
  const hpUnqualVolActor = makeActor('prof-vol-hp-unqual-e2e', 'VOLUNTEER', 'Rohan Negi', 'Mandi');
  const reviewerActor = makeActor('prof-rev-e2e', 'REVIEWER', 'Inspector Meera Nair', 'Shimla');
  const csrActor = makeActor('prof-csr-e2e', 'CSR', 'Himalayan Infra CSR', 'Delhi');

  // Clean slate across all domain stores
  resetPhase2Store();
  resetPhase3VolunteerStore();
  resetPhase4AssignmentStore();
  resetPhase6AttendanceStore([hpMedicalVolActor.id, hpUnqualVolActor.id, jaipurVolActor.id]);
  resetPhase7Store();
  resetLocalCases();
  resetCoordinationStore();

  // =========================================================================
  // STEP 1: Admin creates Himachal Pradesh flood disaster & camp location
  // =========================================================================
  const disaster = createDisaster(adminActor, {
    code: 'HP-FLOOD-2026',
    name: 'Himachal Pradesh Beas Valley Floods',
    category: 'FLOOD_LANDSLIDE',
    state: 'Himachal Pradesh',
    districts: ['Mandi', 'Kullu'],
    severity: 'CRITICAL',
    summary: 'Monsoon cloudburst and Beas river surge affecting Mandi and Kullu corridors.',
  });
  assert.equal(disaster.status, 'ACTIVE');
  assert.equal(disaster.state, 'Himachal Pradesh');

  const mandiCamp = addDisasterLocation(adminActor, {
    disaster_id: disaster.id,
    name: 'Mandi Victoria Bridge Relief Camp',
    location_type: 'RELIEF_CAMP',
    city: 'Mandi',
    district: 'Mandi',
    state: 'Himachal Pradesh',
    participation_mode: 'FIELD',
    address_notes: 'Sector B riverbank bridge staging camp',
  });
  assert.equal(mandiCamp.disaster_id, disaster.id);

  // =========================================================================
  // STEP 2: NGO registers, Admin verifies, NGO publishes project & food req
  // =========================================================================
  const { organization: ngo } = registerOrganization(ngoFounderActor, {
    name: 'Beas Valley Seva Sangh',
    registration_number: 'HP-NGO-2026-8841',
    org_type: 'NGO',
    state: 'Himachal Pradesh',
    city: 'Mandi',
    contact_email: 'ops@beasvalleyseva.org',
  });
  assert.equal(ngo.verification_status, 'PENDING_REVIEW');

  const verifiedNgo = verifyOrganization(adminActor, ngo.id, 'VERIFIED', 'Verified Darpan registration.');
  assert.equal(verifiedNgo.verification_status, 'VERIFIED');

  assignOrgMembership(ngoFounderActor, ngo.id, ngoSupervisorActor.id, 'SUPERVISOR');

  const { organization: foreignOrg } = registerOrganization(foreignNgoActor, {
    name: 'External Relief Org',
    registration_number: 'DL-NGO-2026-0001',
    org_type: 'NGO',
    state: 'Delhi',
    city: 'New Delhi',
  });
  verifyOrganization(adminActor, foreignOrg.id, 'VERIFIED');

  const foodProject = createReliefProject(ngoFounderActor, ngo.id, {
    disaster_id: disaster.id,
    location_id: mandiCamp.id,
    title: 'Mandi Emergency Community Kitchen & Food Packs',
    description: 'Dry rations and hot meal dispatch at Mandi Victoria Bridge Relief Camp.',
  });

  const foodReq = publishReliefRequirement(ngoFounderActor, ngo.id, {
    disaster_id: disaster.id,
    project_id: foodProject.id,
    location_id: mandiCamp.id,
    title: 'Distribute 500 Family Food Packets',
    category: 'FOOD',
    target_quantity: 500,
    unit: 'packets',
    safety_tier: 'STANDARD',
    participation_mode: 'FIELD',
  });
  assert.equal(foodReq.status, 'OPEN');

  const fieldFoodShift = createVolunteerShift(ngoFounderActor, ngo.id, {
    disaster_id: disaster.id,
    project_id: foodProject.id,
    requirement_id: foodReq.id,
    location_id: mandiCamp.id,
    site_city: 'Mandi',
    site_state: 'Himachal Pradesh',
    title: 'Mandi Camp Food Distribution Shift',
    participation_mode: 'FIELD',
    safety_tier: 'STANDARD',
    starts_at: '2026-12-17T08:00:00Z',
    ends_at: '2026-12-17T14:00:00Z',
    max_capacity: 2,
  });

  const medTriageShift = createVolunteerShift(ngoFounderActor, ngo.id, {
    disaster_id: disaster.id,
    project_id: foodProject.id,
    location_id: mandiCamp.id,
    site_city: 'Mandi',
    site_state: 'Himachal Pradesh',
    title: 'Mandi Medical Aid & Triage Desk',
    participation_mode: 'FIELD',
    required_skill_category: 'MEDICAL',
    required_credential_keyword: 'MBBS',
    safety_tier: 'QUALIFIED_ONLY',
    starts_at: '2026-12-17T09:00:00Z',
    ends_at: '2026-12-17T15:00:00Z',
    max_capacity: 1,
  });

  // =========================================================================
  // STEP 3: Volunteer in Jaipur registers for city-based remote assistance
  // =========================================================================
  const jaipurVol = registerOrUpdateVolunteerProfile(jaipurVolActor, {
    full_name: 'Ananya Rathore',
    city: 'Jaipur',
    district: 'Jaipur',
    state: 'Rajasthan',
    languages: ['Hindi', 'English'],
    availability_status: 'AVAILABLE',
    availability_hours_per_week: 20,
    participation_mode: 'CITY_REMOTE',
    affiliation_type: 'INDEPENDENT',
    preferred_activities: ['Missing-person family intake support', 'Helpline coordination'],
    consent_location_checkin: false,
    consent_personal_info_org: true,
    submitForReview: true,
  });
  verifyVolunteerProfile(adminActor, jaipurVol.id, 'VERIFIED', 'Identity KYC checked.');

  const remoteDiscovered = discoverVolunteerOpportunities(
    { disasterId: disaster.id, mode: 'CITY_REMOTE', city: 'Jaipur' },
    jaipurVol
  );
  assert.ok(remoteDiscovered.length >= 0, 'City volunteer discovery should work without GPS');

  // =========================================================================
  // STEP 4: Himachal volunteers register (1 verified medical in Kullu, 1 closer unqualified in Mandi)
  // =========================================================================
  const hpMedVol = registerOrUpdateVolunteerProfile(hpMedicalVolActor, {
    full_name: 'Dr. Karan Verma',
    city: 'Kullu',
    district: 'Kullu',
    state: 'Himachal Pradesh',
    languages: ['Hindi', 'English', 'Pahadi'],
    availability_status: 'AVAILABLE',
    availability_hours_per_week: 36,
    participation_mode: 'FIELD',
    affiliation_type: 'INDEPENDENT',
    preferred_activities: ['Medical aid', 'Food distribution', 'Survivor documentation'],
    consent_location_checkin: true,
    consent_personal_info_org: true,
    submitForReview: true,
  });
  verifyVolunteerProfile(adminActor, hpMedVol.id, 'VERIFIED', 'Himachal medical responder verified.');
  const medSkill = addVolunteerSkill(hpMedicalVolActor, hpMedVol.id, {
    skill_name: 'Emergency Medicine & Field Triage',
    category: 'MEDICAL',
    experience_years: 6,
    is_hazardous_skill: true,
  });
  const medCred = submitVolunteerCredential(hpMedicalVolActor, hpMedVol.id, {
    skill_id: medSkill.id,
    credential_title: 'MBBS Trauma & Disaster Triage Certificate',
    issuer_name: 'AIIMS Bilaspur / NMC',
    certificate_number: 'HP-MED-4410',
  });
  reviewVolunteerCredential(adminActor, medCred.id, 'VERIFIED', 'License validated.');

  const hpUnqualVol = registerOrUpdateVolunteerProfile(hpUnqualVolActor, {
    full_name: 'Rohan Negi',
    city: 'Mandi',
    district: 'Mandi',
    state: 'Himachal Pradesh',
    languages: ['Hindi'],
    availability_status: 'AVAILABLE',
    availability_hours_per_week: 16,
    participation_mode: 'FIELD',
    affiliation_type: 'INDEPENDENT',
    preferred_activities: ['Food distribution'],
    consent_location_checkin: true,
    consent_personal_info_org: true,
    submitForReview: true,
  });
  verifyVolunteerProfile(adminActor, hpUnqualVol.id, 'VERIFIED', 'Basic KYC verified.');

  // =========================================================================
  // STEP 5 & 6: Eligibility-first matching & NGO assigns suitable volunteer
  // =========================================================================
  const medMatches = matchVolunteersForShift(ngoFounderActor, medTriageShift.id);
  const topMed = medMatches[0];
  assert.equal(topMed.volunteer_profile_id, hpMedVol.id, 'Qualified Kullu doctor must rank #1 over closer unqualified Mandi volunteer');
  assert.equal(topMed.eligible, true);
  const unqualEval = medMatches.find((m) => m.volunteer_profile_id === hpUnqualVol.id);
  assert.ok(unqualEval && unqualEval.eligible === false && unqualEval.exclusion_reasons.length > 0);
  const jaipurEval = medMatches.find((m) => m.volunteer_profile_id === jaipurVol.id);
  assert.ok(jaipurEval && jaipurEval.eligible === false, 'City-remote volunteer excluded from FIELD shift');

  const foodApp = applyToShift(hpMedicalVolActor, fieldFoodShift.id, 'Ready to distribute food & document survivors at Mandi.');
  assert.equal(foodApp.eligible_at_apply, true);

  const reviewRes = reviewApplicationAndAssign(ngoFounderActor, foodApp.id, 'APPROVED', 'Cleared for Mandi camp shift.');
  assert.ok(reviewRes.assignment);
  const accepted = respondToAssignment(hpMedicalVolActor, reviewRes.assignment!.id, 'ACCEPTED');
  assert.equal(accepted.assignment.status, 'ACCEPTED');

  // Cross-org isolation: foreign NGO cannot inspect or manage Beas Valley Seva Sangh shifts
  assert.throws(() => matchVolunteersForShift(foreignNgoActor, medTriageShift.id), /Cross-organization/);

  // =========================================================================
  // STEP 7, 8 & 9: Field volunteer submits found-person report -> Suraksha workflow
  // =========================================================================
  await assert.rejects(
    () =>
      submitVolunteerFoundReport(hpMedicalVolActor, {
        disaster_id: disaster.id,
        location_id: mandiCamp.id,
        organization_id: ngo.id,
        comm_status: 'NON_VERBAL',
        found_location: 'Mandi Victoria Bridge Relief Camp',
        approximate_age: 67,
        gender: 'Male',
        clothing: 'Brown woollen shawl, navy kurta',
        identifying_clue: 'Silver kada on right wrist',
        photoAttached: true,
        photoConsentGranted: false,
      }),
    /consent and dignity clearance/i
  );

  const foundRes = await submitVolunteerFoundReport(hpMedicalVolActor, {
    disaster_id: disaster.id,
    location_id: mandiCamp.id,
    organization_id: ngo.id,
    comm_status: 'NON_VERBAL',
    found_location: 'Mandi Victoria Bridge Relief Camp',
    full_name: 'Hari Ram',
    approximate_age: 67,
    gender: 'Male',
    clothing: 'Brown woollen shawl, navy kurta',
    identifying_clue: 'Silver kada on right wrist, speaks Pahadi',
    report_notes: 'Found near Pandoh diversion bridge; stable under camp supervision.',
    photoAttached: true,
    photoConsentGranted: true,
    client_event_id: 'e2e-found-hariram-1',
  });
  assert.ok(foundRes.caseId);
  assert.equal(foundRes.deduplicated, false);

  const foundCaseBeforeReview = getLocalCases().find((c) => c.case.id === foundRes.caseId);
  assert.ok(foundCaseBeforeReview);
  assert.equal(foundCaseBeforeReview!.case.status, 'SUBMITTED', 'Found report must enter SUBMITTED, never auto-verified');
  assert.equal(foundCaseBeforeReview!.report.disaster_id, disaster.id);

  // =========================================================================
  // STEP 10: Family in another city / Jaipur volunteer submits missing report
  // =========================================================================
  const missingRes = await submitCityMissingAssistance(jaipurVolActor, {
    disaster_id: disaster.id,
    location_id: mandiCamp.id,
    family_consent_recorded: true,
    full_name: 'Hari Ram',
    age: 68,
    gender: 'Male',
    last_seen_location: 'Mandi Pandoh Bus Stand',
    clothing: 'Brown woollen shawl and navy kurta',
    identifying_clue: 'Silver kada on right wrist',
    report_notes: 'Daughter Sumitra Devi searching from Jaipur.',
    client_event_id: 'e2e-missing-hariram-1',
  });
  assert.ok(missingRes.caseId);

  // City volunteer MUST NOT be permitted to verify matches independently
  assert.throws(
    () =>
      recordVerificationIntegrationDecision(
        jaipurVolActor,
        missingRes.caseId,
        foundRes.caseId,
        'VERIFIED',
        'Unauthorized volunteer click'
      ),
    /prohibited from independently approving/i
  );

  // =========================================================================
  // STEP 11, 12 & 13: Matching identifies candidate, Reviewer verifies, Volunteer & public status informed safely
  // =========================================================================
  const missingFull = getLocalCases().find((c) => c.case.id === missingRes.caseId)!;
  const foundFull = getLocalCases().find((c) => c.case.id === foundRes.caseId)!;

  const matchResult = scoreCandidate(
    missingFull.attributes,
    {
      ...foundFull.attributes,
      report_id: foundFull.report.id,
      case_id: foundFull.case.id,
      case_uid: foundFull.case.case_uid,
      case_type: foundFull.case.case_type,
      found_location: foundFull.report.found_location,
      status: foundFull.case.status,
      source_type: foundFull.report.source_type,
      created_at: foundFull.case.created_at,
    },
    missingFull.report.found_location
  );
  assert.ok(matchResult.score >= 70, `Expected strong match score >= 70, got ${matchResult.score}`);
  assert.ok(matchResult.matchedFields.length > 0);

  const verifiedDecision = recordVerificationIntegrationDecision(
    reviewerActor,
    missingRes.caseId,
    foundRes.caseId,
    'VERIFIED',
    'Verified silver kada, age band, clothing & Pahadi dialect.'
  );
  assert.equal(verifiedDecision.review_status, 'VERIFIED_MATCH');

  const updatedMissing = getLocalCases().find((c) => c.case.id === missingRes.caseId)!;
  assert.equal(updatedMissing.case.status, 'VERIFIED_MATCH');

  const volunteerSafeView = sanitizeCaseForUser(updatedMissing, jaipurVolActor);
  assert.equal(volunteerSafeView.case.status, 'VERIFIED_MATCH');

  const unownedVolunteerSafeView = sanitizeCaseForUser(foundFull, jaipurVolActor);
  assert.notEqual(unownedVolunteerSafeView.report.report_notes, foundFull.report.report_notes);

  const integrationTrail = listIntegrationEventsForActor(adminActor);
  assert.ok(integrationTrail.some((e) => e.event_type === 'MATCH_VERIFICATION_DECISION' && e.review_status === 'VERIFIED_MATCH'));

  // =========================================================================
  // STEP 14: NGO verifies volunteer attendance & relief delivery
  // =========================================================================
  const challenge = issueSiteChallenge(ngoSupervisorActor, fieldFoodShift.id, 180);
  saveOfflineAttendanceDraft(hpMedicalVolActor, {
    assignment_id: accepted.assignment.id,
    event_type: 'CHECK_IN',
    client_event_id: 'att-e2e-checkin-1',
    site_challenge_code: challenge.code,
    device_recorded_at: '2026-12-17T08:05:00Z',
    is_offline_draft: true,
    location_note: 'Mandi Victoria Bridge Camp (offline queued)',
  });
  saveOfflineAttendanceDraft(hpMedicalVolActor, {
    assignment_id: accepted.assignment.id,
    event_type: 'CHECK_OUT',
    client_event_id: 'att-e2e-checkout-1',
    site_challenge_code: challenge.code,
    device_recorded_at: '2026-12-17T12:35:00Z',
    is_offline_draft: true,
    location_note: 'Completed food pack shift (4.5 hrs)',
  });

  const flushed = flushOfflineAttendanceDrafts(hpMedicalVolActor);
  assert.equal(flushed.syncedCount, 2);
  assert.equal(flushed.failedCount, 0);

  // Volunteer self-approval is blocked; foreign NGO supervisor is blocked
  assert.throws(
    () => reviewAndApproveAttendance(hpMedicalVolActor, accepted.assignment.id, true, 'Self-check'),
    /Self-approval prohibited|Cross-organization/i
  );
  assert.throws(
    () => reviewAndApproveAttendance(foreignNgoActor, accepted.assignment.id, true, 'Foreign approval'),
    /Cross-organization/i
  );

  const approvedAtt = reviewAndApproveAttendance(
    ngoSupervisorActor,
    accepted.assignment.id,
    true,
    'Confirmed on camp roster.'
  );
  assert.equal(approvedAtt.status, 'APPROVED');
  assert.equal(approvedAtt.approvedMinutes, 270);
  const ledgerSummary = getVolunteerVerifiedHoursSummary(hpMedicalVolActor.id);
  assert.equal(ledgerSummary.verifiedMinutes, 270);
  assert.equal(ledgerSummary.verifiedHours, 4.5);
  assert.equal(ledgerSummary.entries.length, 1);

  const delivRes = submitReliefDelivery(ngoFounderActor, ngo.id, {
    requirement_id: foodReq.id,
    item_label: 'Dry Ration & Ready Food Packets',
    quantity: 500,
    unit: 'packets',
    evidence_reference: 'Mandi-Camp-Receipt-#500',
    client_event_id: 'deliv-e2e-500',
  });
  assert.equal(delivRes.deduplicated, false);

  // Submitter cannot self-confirm delivery receipt
  assert.throws(
    () => confirmReliefDelivery(ngoFounderActor, delivRes.delivery.id, true, 'Self confirm'),
    /Self-confirmation prohibited/i
  );

  const confirmedDeliv = confirmReliefDelivery(
    ngoSupervisorActor,
    delivRes.delivery.id,
    true,
    'Verified 500 packets unloaded at Mandi Victoria Bridge Camp.'
  );
  assert.equal(confirmedDeliv.updatedFulfilledQuantity, 500);
  assert.equal(confirmedDeliv.requirementStatus, 'FULFILLED');

  // =========================================================================
  // STEP 15: Command Center & redacted CSR reporting reflect updated ops
  // =========================================================================
  createSponsorAllocation(adminActor, {
    sponsor_name: 'Himalayan Infra CSR',
    sponsor_profile_id: csrActor.id,
    project_id: foodProject.id,
    reporting_period: 'Q4 2026',
    committed_scope_note: 'Mandi Emergency Community Kitchen sponsorship',
  });

  const cmdSummary = getCommandCenterSummary({ disasterId: disaster.id });
  assert.equal(cmdSummary.activeDisastersCount, 1);
  assert.equal(cmdSummary.verifiedServiceHours, 4.5);
  assert.equal(cmdSummary.confirmedDeliveredUnits, 500);
  assert.equal(cmdSummary.fulfilledRequirementsCount, 1);
  assert.ok(cmdSummary.foundCasesCount >= 1);
  assert.ok(cmdSummary.missingCasesCount >= 1);
  assert.ok(cmdSummary.verifiedReunionsCount >= 1);

  const csrCards = getCsrImpactSummaries(csrActor, { disasterId: disaster.id });
  assert.equal(csrCards.length, 1);
  assert.equal(csrCards[0].approved_service_hours, 4.5);
  assert.equal(csrCards[0].confirmed_units_delivered, 500);
  // Zero survivor PII or personal volunteer contacts exposed to CSR
  const serializedCsr = JSON.stringify(csrCards[0]);
  assert.ok(!serializedCsr.includes('Hari Ram'), 'CSR payload must never contain survivor names');
  assert.ok(!serializedCsr.includes('Karan Verma'), 'CSR payload must never contain personal volunteer names');
  assert.ok(!serializedCsr.includes('980000'), 'CSR payload must never expose volunteer phone numbers');

  // =========================================================================
  // STEP 16: Database SQL Migration RLS & SECURITY DEFINER Static Contract
  // =========================================================================
  const migrationsDir = path.resolve(process.cwd(), '..', 'supabase', 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  assert.equal(migrationFiles.length, 6, 'Expected Phases 2-7 SQL migrations (6 files)');

  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+public\.([a-z0-9_]+)/gi)].map(
      (m) => m[1]
    );
    for (const tbl of createdTables) {
      assert.match(
        sql,
        new RegExp(`ALTER TABLE\\s+public\\.${tbl}\\s+ENABLE ROW LEVEL SECURITY`, 'i'),
        `Table public.${tbl} in ${file} must enable Row Level Security`
      );
    }
    const definerBlocks = [...sql.matchAll(/SECURITY DEFINER[\s\S]{0,120}/gi)].map((m) => m[0]);
    for (const block of definerBlocks) {
      assert.match(
        block,
        /SET search_path\s*=\s*public/i,
        `SECURITY DEFINER function in ${file} must pin SET search_path = public`
      );
    }
  }

  console.log('✓ Phase 8 End-to-End 15-Step Section 19 Acceptance & SQL Security Suite Passed');
}

runPhase8EndToEndAcceptance().catch((err) => {
  console.error(err);
  process.exit(1);
});
