import { resetPhase2Store, Phase2AuthorizationError, Phase2ValidationError } from '../src/services/phase2Store.ts';
import {
  listDisasters,
  listDisasterLocations,
  createDisaster,
  updateDisasterStatus,
  addDisasterLocation,
} from '../src/services/disasterService.ts';
import {
  registerOrganization,
  verifyOrganization,
  assignOrgMembership,
  listOrganizationsForActor,
  listOrgMemberships,
  createReliefProject,
  listProjectsForActor,
  publishReliefRequirement,
  claimReliefRequirement,
  recordRequirementProgress,
  listRequirementUpdatesForOrg,
  listPhase2AuditLogs,
} from '../src/services/orgService.ts';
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

function runPhase2Tests() {
  console.log('🛡️ Running Suraksha Phase 2 Disaster, Organization & Cross-Org Isolation Tests...\n');
  resetPhase2Store();

  const admin = makeProfile({ id: 'demo-admin', role: 'ADMIN', full_name: 'System Admin' });
  const ngoAUser = makeProfile({ id: 'demo-ngo', role: 'NGO', full_name: 'Sunil Rawat' });
  const ngoBUser = makeProfile({ id: 'ngo-b-user', role: 'NGO', full_name: 'Meera Iyer' });
  const volunteer = makeProfile({ id: 'demo-volunteer', role: 'VOLUNTEER', full_name: 'Rohan Mehra' });
  const family = makeProfile({ id: 'demo-family', role: 'FAMILY', full_name: 'Priya Kumar' });
  const pendingNgo = makeProfile({
    id: 'pending-ngo',
    role: 'NGO',
    verification_status: 'PENDING',
    full_name: 'Pending User',
  });

  // 1. Disaster & Location Management
  console.log('--- 1. Disaster & Location Authorization ---');
  assert(listDisasters().length >= 2, 'Baseline disasters seeded cleanly');
  assert(listDisasterLocations('dis-hp-floods-2026').length === 4, 'Himachal scenario nodes seeded');

  assertThrows(
    () =>
      createDisaster(volunteer, {
        code: 'DIS-TEST-UNAUTH',
        name: 'Unauthorized Event',
        state: 'Kerala',
        districts: ['Wayanad'],
        summary: 'Should fail',
      }),
    Phase2AuthorizationError,
    'Non-ADMIN (VOLUNTEER) cannot create disaster event'
  );

  const createdDisaster = createDisaster(admin, {
    code: 'DIS-AS-2026',
    name: 'Assam Valley Floods',
    state: 'Assam',
    districts: ['Jorhat', 'Majuli'],
    summary: 'Monsoon inundation',
  });
  assert(createdDisaster.code === 'DIS-AS-2026', 'ADMIN can create disaster event');

  const addedSite = addDisasterLocation(ngoAUser, {
    disaster_id: createdDisaster.id,
    name: 'Jorhat River Relief Camp',
    location_type: 'RELIEF_CAMP',
    city: 'Jorhat',
    district: 'Jorhat',
    state: 'Assam',
    participation_mode: 'FIELD',
  });
  assert(addedSite.city === 'Jorhat', 'Approved NGO can register disaster camp location');

  assertThrows(
    () =>
      addDisasterLocation(family, {
        disaster_id: createdDisaster.id,
        name: 'Fake Camp',
        location_type: 'RELIEF_CAMP',
        city: 'Jorhat',
        district: 'Jorhat',
        state: 'Assam',
        participation_mode: 'FIELD',
      }),
    Phase2AuthorizationError,
    'FAMILY cannot add operational disaster locations'
  );

  const stabilized = updateDisasterStatus(admin, createdDisaster.id, 'STABILIZING');
  assert(stabilized.status === 'STABILIZING', 'ADMIN can update disaster status');

  // 2. NGO Onboarding & Verification + Self-Verification Guard
  console.log('\n--- 2. NGO Onboarding, Verification & Self-Approval Prevention ---');
  assertThrows(
    () =>
      registerOrganization(pendingNgo, {
        name: 'Unapproved Org',
        registration_number: 'REG-001',
        city: 'Shimla',
        state: 'Himachal Pradesh',
      }),
    Phase2AuthorizationError,
    'PENDING profile cannot register organization'
  );

  const { organization: orgB } = registerOrganization(ngoBUser, {
    name: 'Beas Valley Citizens Relief',
    registration_number: 'HP-NGO-2026-991',
    city: 'Mandi',
    state: 'Himachal Pradesh',
  });
  assert(orgB.verification_status === 'PENDING_REVIEW', 'Newly registered NGO starts PENDING_REVIEW');

  // Unverified org cannot publish requirements or create projects
  assertThrows(
    () =>
      publishReliefRequirement(ngoBUser, orgB.id, {
        disaster_id: createdDisaster.id,
        title: '500 Food Kits',
        category: 'FOOD_WATER',
        target_quantity: 500,
        unit: 'kits',
      }),
    Phase2AuthorizationError,
    'Unverified NGO cannot publish relief requirements'
  );

  assertThrows(
    () =>
      createReliefProject(ngoBUser, orgB.id, {
        disaster_id: createdDisaster.id,
        title: 'Should Fail Project',
        description: 'Blocked until verified',
      }),
    Phase2AuthorizationError,
    'Unverified NGO cannot create relief projects'
  );

  // Admin self-created org self-verification guard
  const { organization: adminCreatedOrg } = registerOrganization(admin, {
    name: 'Admin Created Org',
    registration_number: 'ADM-001',
    city: 'Shimla',
    state: 'Himachal Pradesh',
  });
  assertThrows(
    () => verifyOrganization(admin, adminCreatedOrg.id, 'VERIFIED', 'Trying self-approve'),
    Phase2AuthorizationError,
    'Self-verification blocked when ADMIN attempts to approve their own org'
  );

  // Non-admin cannot verify Org B
  assertThrows(
    () => verifyOrganization(ngoAUser, orgB.id, 'VERIFIED'),
    Phase2AuthorizationError,
    'Non-ADMIN NGO cannot verify another organization'
  );

  // Admin verifies Org B
  const verifiedOrgB = verifyOrganization(admin, orgB.id, 'VERIFIED', 'Docs checked');
  assert(verifiedOrgB.verification_status === 'VERIFIED', 'ADMIN verifies NGO B cleanly');

  // 3. Cross-Organization Isolation
  console.log('\n--- 3. Cross-Organization Data & Mutation Isolation ---');
  // Org B member cannot read Org A's private DRAFT project or Org A's membership list
  const projectsVisibleToB = listProjectsForActor(ngoBUser, 'org-himalayan-aid');
  assert(
    projectsVisibleToB.every((p) => p.id !== 'proj-himalayan-internal-draft'),
    'Org B cannot see Org A confidential DRAFT projects'
  );
  assert(
    listProjectsForActor(ngoAUser, 'org-himalayan-aid').some((p) => p.id === 'proj-himalayan-internal-draft'),
    'Org A active member CAN see Org A own DRAFT project'
  );

  assertThrows(
    () => listOrgMemberships(ngoBUser, 'org-himalayan-aid'),
    Phase2AuthorizationError,
    'Org B cannot read Org A member roster'
  );

  assertThrows(
    () => assignOrgMembership(ngoBUser, 'org-himalayan-aid', ngoBUser.id, 'ORG_ADMIN'),
    Phase2AuthorizationError,
    'Org B cannot escalate membership inside Org A'
  );

  assertThrows(
    () =>
      publishReliefRequirement(ngoBUser, 'org-himalayan-aid', {
        disaster_id: createdDisaster.id,
        title: 'Spoofed Requirement Under Org A',
        category: 'FOOD_WATER',
        target_quantity: 100,
        unit: 'kits',
      }),
    Phase2AuthorizationError,
    'Org B cannot publish requirements under Org A'
  );

  // Verified Org B visibility check: pending Jaipur org hidden from Org B, verified orgs visible
  const visibleToB = listOrganizationsForActor(ngoBUser);
  assert(
    !visibleToB.some((o) => o.id === 'org-seva-jaipur'),
    'Unrelated pending NGO (Seva Jaipur) hidden from Org B'
  );

  // 4. Relief Project & Requirement Lifecycle
  console.log('\n--- 4. Relief Project, Requirement Publishing & Cross-Org Progress Protection ---');
  assertThrows(
    () =>
      createReliefProject(ngoBUser, orgB.id, {
        disaster_id: null,
        title: 'Orphan Project',
        description: 'Missing disaster and flag',
        is_general_humanitarian: false,
      }),
    Phase2ValidationError,
    'Project must link to a disaster or be marked general humanitarian'
  );

  const projB = createReliefProject(ngoBUser, orgB.id, {
    disaster_id: createdDisaster.id,
    title: 'Jorhat Emergency Kitchen',
    description: 'Hot meal packs',
  });
  const reqB = publishReliefRequirement(ngoBUser, orgB.id, {
    disaster_id: createdDisaster.id,
    project_id: projB.id,
    location_id: addedSite.id,
    title: '500 Flood Food Packets',
    category: 'FOOD_WATER',
    target_quantity: 500,
    unit: 'packets',
  });
  assert(reqB.status === 'OPEN', 'Verified Org B publishes OPEN relief requirement');

  // Unrelated Org A cannot record progress on Org B's unclaimed requirement
  assertThrows(
    () => recordRequirementProgress(ngoAUser, 'org-himalayan-aid', reqB.id, 100),
    Phase2AuthorizationError,
    'Unrelated Org A cannot modify Org B unclaimed requirement'
  );

  // Org A claims OPEN requirement, then logs verified progress
  const claimed = claimReliefRequirement(ngoAUser, 'org-himalayan-aid', reqB.id, 'Convoy assigned');
  assert(claimed.status === 'CLAIMED' && claimed.claimed_by_org_id === 'org-himalayan-aid', 'Verified Org A claims requirement');

  const partial = recordRequirementProgress(ngoAUser, 'org-himalayan-aid', reqB.id, 200, 'Delivered 200');
  assert(partial.status === 'PARTIAL' && partial.fulfilled_quantity === 200, 'Progress moves requirement to PARTIAL');

  const fulfilled = recordRequirementProgress(ngoAUser, 'org-himalayan-aid', reqB.id, 300, 'Delivered remaining 300');
  assert(fulfilled.status === 'FULFILLED' && fulfilled.fulfilled_quantity === 500, 'Completing target marks FULFILLED');

  assertThrows(
    () => listRequirementUpdatesForOrg(ngoBUser, 'org-himalayan-aid', reqB.id),
    Phase2AuthorizationError,
    'Org B cannot query private updates logged under Org A'
  );

  // Suspended org loses ability to publish
  verifyOrganization(admin, orgB.id, 'SUSPENDED', 'Temporary suspension test');
  assertThrows(
    () =>
      publishReliefRequirement(ngoBUser, orgB.id, {
        disaster_id: createdDisaster.id,
        title: 'Blocked After Suspension',
        category: 'SHELTER',
        target_quantity: 50,
        unit: 'tents',
      }),
    Phase2AuthorizationError,
    'Suspended NGO immediately blocked from publishing new requirements'
  );

  // Audit logs restricted to ADMIN
  assertThrows(
    () => listPhase2AuditLogs(ngoAUser),
    Phase2AuthorizationError,
    'Non-ADMIN blocked from reading system audit logs'
  );
  assert(listPhase2AuditLogs(admin).length >= 5, 'ADMIN reads full audit trail cleanly');

  if (failures > 0) {
    console.error(`\n❌ PHASE 2 TESTS FAILED WITH ${failures} ERROR(S).`);
    process.exit(1);
  }
  console.log('\n🎉 ALL PHASE 2 DISASTER, ORG & CROSS-ORG ISOLATION TESTS PASSED! (0 Errors)');
}

runPhase2Tests();
