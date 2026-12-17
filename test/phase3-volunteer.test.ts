import { resetPhase2Store, Phase2AuthorizationError, Phase2ValidationError } from '../src/services/phase2Store.ts';
import { resetPhase3VolunteerStore } from '../src/services/phase3VolunteerStore.ts';
import { registerOrganization, verifyOrganization } from '../src/services/orgService.ts';
import {
  registerOrUpdateVolunteerProfile,
  updateVolunteerAvailability,
  addVolunteerSkill,
  submitVolunteerCredential,
  verifyVolunteerProfile,
  reviewVolunteerCredential,
  getVolunteerProfileForActor,
  listVolunteersForReview,
  discoverVolunteerOpportunities,
  isCredentialActiveVerified,
  getOwnVolunteerBundle,
} from '../src/services/volunteerService.ts';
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

function runPhase3Tests() {
  console.log('🤝 Running Suraksha Phase 3 Volunteer Ecosystem & Consent Tests...\n');
  resetPhase2Store();
  resetPhase3VolunteerStore();

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'Admin' });
  const ngoAUser = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'NGO A Coordinator' });
  const ngoBUser = makeProfile({ id: 'ngo-b-coord', role: 'NGO', full_name: 'NGO B Coordinator' });
  const newVolUser = makeProfile({ id: 'vol-new-user', role: 'VOLUNTEER', full_name: 'Karthik Rao' });

  // Setup verified Org B cleanly for cross-org credential test
  const { organization: orgB } = registerOrganization(ngoBUser, {
    name: 'Separate Welfare Trust',
    registration_number: 'ORG-B-2026',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  verifyOrganization(admin, orgB.id, 'VERIFIED');

  // 1. Registration, categories, availability, self-declared vs verified distinction
  console.log('--- 1. Registration, Skills, Credentials & Self-Approval Prevention ---');
  assertThrows(
    () =>
      registerOrUpdateVolunteerProfile(newVolUser, {
        full_name: 'Karthik Rao',
        city: 'Kullu',
        state: 'Himachal Pradesh',
        languages: ['Hindi'],
        availability_status: 'IMMEDIATE',
        participation_mode: 'FIELD',
        affiliation_type: 'NGO_AFFILIATED',
        affiliated_org_id: null,
        preferred_activities: ['Shelter support'],
        consent_location_checkin: false,
        consent_personal_info_org: false,
      }),
    Phase2ValidationError,
    'NGO-affiliated volunteer requires selecting an affiliated organization'
  );

  const vp = registerOrUpdateVolunteerProfile(newVolUser, {
    full_name: 'Karthik Rao',
    city: 'Kullu',
    state: 'Himachal Pradesh',
    emergency_contact_name: 'Suresh Rao',
    emergency_contact_phone: '+91 98111 44556',
    languages: ['Hindi', 'English'],
    availability_status: 'IMMEDIATE',
    availability_hours_per_week: 20,
    participation_mode: 'BOTH',
    affiliation_type: 'NGO_AFFILIATED',
    affiliated_org_id: 'org-himalayan-aid',
    preferred_activities: ['Medical support', 'Camp operations'],
    consent_location_checkin: false,
    consent_personal_info_org: false,
    submitForReview: true,
  });

  assert(vp.verification_status === 'PENDING_REVIEW', 'New volunteer registration never auto-verifies');

  const selfSkill = addVolunteerSkill(newVolUser, vp.id, {
    skill_name: 'Wilderness First Aid',
    category: 'MEDICAL',
    experience_years: 3,
  });
  assert(selfSkill.is_hazardous_skill === true, 'Medical/Rescue skill flagged as hazardous qualification');

  const selfDeclaredNoFile = submitVolunteerCredential(newVolUser, vp.id, {
    credential_title: 'Trauma Certificate',
    issuer_name: 'Red Cross',
  });
  assert(
    selfDeclaredNoFile.status === 'SELF_DECLARED',
    'Credential without evidence stays SELF_DECLARED'
  );

  const pendingWithEvidence = submitVolunteerCredential(newVolUser, vp.id, {
    credential_title: 'Certified Paramedic License',
    issuer_name: 'HP Medical Council',
    certificate_number: 'HP-PM-2026',
    evidence_reference: 'paramedic-license.pdf',
    expires_at: '2028-01-01',
  });
  assert(
    pendingWithEvidence.status === 'PENDING_REVIEW',
    'Credential with evidence enters PENDING_REVIEW (never auto-VERIFIED)'
  );

  // Self-verification & self-credential review must fail
  assertThrows(
    () => verifyVolunteerProfile(newVolUser, vp.id, 'VERIFIED'),
    Phase2AuthorizationError,
    'Volunteer cannot self-verify their own profile'
  );
  assertThrows(
    () => reviewVolunteerCredential(newVolUser, pendingWithEvidence.id, 'VERIFIED'),
    Phase2AuthorizationError,
    'Volunteer cannot self-approve their own credential'
  );

  // Availability updates by owner succeed; stranger blocked
  const availUpd = updateVolunteerAvailability(newVolUser, vp.id, 'WEEKENDS', 12);
  assert(availUpd.availability_status === 'WEEKENDS' && availUpd.availability_hours_per_week === 12, 'Volunteer updates own availability');
  assertThrows(
    () => updateVolunteerAvailability(ngoBUser, vp.id, 'UNAVAILABLE', 0),
    Phase2AuthorizationError,
    'Third-party NGO B cannot mutate volunteer availability'
  );

  // 2. Consent & Cross-Organization Privacy Isolation
  console.log('\n--- 2. Consent & Cross-Organization Privacy Isolation ---');
  assertThrows(
    () => getVolunteerProfileForActor(ngoAUser, vp.id),
    Phase2AuthorizationError,
    'Affiliated NGO A cannot inspect personal volunteer details without consent_personal_info_org'
  );
  assertThrows(
    () => reviewVolunteerCredential(ngoAUser, pendingWithEvidence.id, 'VERIFIED'),
    Phase2AuthorizationError,
    'Affiliated NGO A cannot review credentials before volunteer grants consent'
  );

  // Volunteer enables NGO consent
  const consentedVp = registerOrUpdateVolunteerProfile(newVolUser, {
    full_name: 'Karthik Rao',
    city: 'Kullu',
    state: 'Himachal Pradesh',
    languages: ['Hindi', 'English'],
    availability_status: 'WEEKENDS',
    availability_hours_per_week: 12,
    participation_mode: 'BOTH',
    affiliation_type: 'NGO_AFFILIATED',
    affiliated_org_id: 'org-himalayan-aid',
    preferred_activities: ['Medical support'],
    consent_location_checkin: true,
    consent_personal_info_org: true,
    submitForReview: true,
  });

  // Unrelated NGO B STILL blocked even after consent to Org A
  assertThrows(
    () => getVolunteerProfileForActor(ngoBUser, consentedVp.id),
    Phase2AuthorizationError,
    'Unrelated NGO B remains blocked even when volunteer consents to Org A'
  );
  assertThrows(
    () => reviewVolunteerCredential(ngoBUser, pendingWithEvidence.id, 'VERIFIED'),
    Phase2AuthorizationError,
    'Cross-org block: NGO B cannot verify credential of volunteer affiliated with Org A'
  );

  // Affiliated Org A coordinator CAN inspect & verify credential after consent
  const visibleToNgoA = listVolunteersForReview(ngoAUser);
  assert(
    visibleToNgoA.some((entry) => entry.profile.id === consentedVp.id),
    'Affiliated NGO A sees consented volunteer profile'
  );
  assert(
    listVolunteersForReview(ngoBUser).every((entry) => entry.profile.id !== consentedVp.id),
    'NGO B list excludes Org A volunteers'
  );

  const verifiedVp = verifyVolunteerProfile(admin, consentedVp.id, 'VERIFIED', 'Admin ID check complete');
  const verifiedCred = reviewVolunteerCredential(ngoAUser, pendingWithEvidence.id, 'VERIFIED', 'Paramedic license confirmed');
  assert(verifiedVp.verification_status === 'VERIFIED', 'ADMIN verifies volunteer identity');
  assert(verifiedCred.status === 'VERIFIED', 'Affiliated NGO A verifies submitted credential');

  // Expired credential must NOT count as active verified
  const expiredCred = submitVolunteerCredential(newVolUser, vp.id, {
    credential_title: 'Expired First Aid',
    issuer_name: 'Old Org',
    evidence_reference: 'old.pdf',
    expires_at: '2020-01-01',
  });
  const approvedExpired = reviewVolunteerCredential(admin, expiredCred.id, 'VERIFIED');
  assert(!isCredentialActiveVerified(approvedExpired), 'Expired credential is rejected as inactive');

  // 3. Opportunity Discovery (Manual browsing without GPS, Field vs City, Eligibility checks)
  console.log('\n--- 3. Opportunity Discovery (No Mandatory GPS + City/Field Tracks) ---');
  const jaipurBundle = getOwnVolunteerBundle('vol-jaipur-demo');
  assert(jaipurBundle.profile !== null, 'Jaipur city volunteer baseline present');

  const jaipurOpportunities = discoverVolunteerOpportunities(
    { city: 'Jaipur' },
    { profile: jaipurBundle.profile!, credentials: jaipurBundle.credentials }
  );
  assert(
    jaipurOpportunities.length === 1 &&
      jaipurOpportunities[0].city === 'Jaipur' &&
      jaipurOpportunities[0].preliminary_eligibility === 'LIKELY_ELIGIBLE',
    'City volunteer in Jaipur discovers Jaipur Family Help Desk cleanly without GPS'
  );

  // Field unverified volunteer (Vikash) checking Mandi medical shift
  const unverifiedBundle = getOwnVolunteerBundle('vol-unverified-demo');
  const mandiForVikash = discoverVolunteerOpportunities(
    { city: 'Mandi' },
    { profile: unverifiedBundle.profile!, credentials: unverifiedBundle.credentials }
  );
  assert(
    mandiForVikash.length === 1 &&
      mandiForVikash[0].preliminary_eligibility === 'UNSAFE_RESTRICTED',
    'Pending self-declared first aid helper gets UNSAFE_RESTRICTED on qualified medical triage shift'
  );

  // Newly verified paramedic Karthik checking Mandi medical shift
  const karthikBundle = getOwnVolunteerBundle(newVolUser.id);
  const mandiForKarthik = discoverVolunteerOpportunities(
    { city: 'Mandi' },
    { profile: karthikBundle.profile!, credentials: karthikBundle.credentials }
  );
  assert(
    mandiForKarthik.length === 1 &&
      mandiForKarthik[0].preliminary_eligibility === 'LIKELY_ELIGIBLE',
    'Verified paramedic volunteer passes medical shift preliminary eligibility'
  );

  if (failures > 0) {
    console.error(`\n❌ PHASE 3 VOLUNTEER TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 3 VOLUNTEER ECOSYSTEM TESTS PASSED! (0 Errors)');
}

runPhase3Tests();
