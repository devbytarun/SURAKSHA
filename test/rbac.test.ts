import {
  ROLE_PERMISSIONS,
  hasPermission,
  canAccessRoute,
  canViewField,
  sanitizeCaseForUser,
  Permission,
} from '../src/lib/permissions.ts';
import type { UserRole, Profile } from '../src/types/index.ts';
import type { FullCaseData } from '../src/services/caseService.ts';

function runRBACTests() {
  console.log('🔒 Running Suraksha Role-Based Access Control (RBAC) Verification Tests...\n');

  let totalErrors = 0;

  function assert(condition: boolean, testName: string, errorDetail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
    } else {
      console.error(`  ❌ FAIL: ${testName}${errorDetail ? ` - ${errorDetail}` : ''}`);
      totalErrors++;
    }
  }

  // =========================================================================
  // 1. Role Registry & Permissions Verification
  // =========================================================================
  console.log('--- 1. Testing Role Definitions & Critical Permission Boundaries ---');

  const allRoles: UserRole[] = [
    'NGO',
    'HOSPITAL',
    'VOLUNTEER',
    'REVIEWER',
    'ADMIN',
    'CSR',
  ];

  for (const role of allRoles) {
    assert(
      !!ROLE_PERMISSIONS[role] && ROLE_PERMISSIONS[role].size > 0,
      `Role "${role}" is registered with active permissions (${ROLE_PERMISSIONS[role]?.size} perms)`
    );
  }

  // =========================================================================
  // 2. Volunteer & CSR Role Quarantine (Zero Forensic or Operational Leaks)
  // =========================================================================
  console.log('\n--- 2. Testing Strict Quarantine for VOLUNTEER and CSR Roles ---');

  const forbiddenForVolunteerAndCsr: Permission[] = [
    'VIEW_FORENSIC_DOSSIER',
    'VIEW_MATCH_SCORE',
    'VIEW_EVIDENCE_MATRIX',
    'VIEW_CONFLICTS',
    'VIEW_INTERNAL_ALERTS',
    'REVIEW_MATCH',
    'APPROVE_MATCH',
    'REJECT_MATCH',
    'OVERRIDE_MATCH',
    'CREATE_FOUND_REPORT',
    'CREATE_HOSPITAL_REPORT',
    'USE_VOICE_AI',
    'MANAGE_USERS',
    'MANAGE_CASES',
    'VIEW_AUDIT_LOGS',
  ];

  for (const perm of forbiddenForVolunteerAndCsr) {
    assert(
      !hasPermission('VOLUNTEER', perm),
      `VOLUNTEER does NOT possess permission: ${perm}`
    );
    assert(
      !hasPermission('CSR', perm),
      `CSR does NOT possess permission: ${perm}`
    );
  }

  assert(hasPermission('VOLUNTEER', 'CREATE_MISSING_REPORT'), 'VOLUNTEER can CREATE_MISSING_REPORT');
  assert(hasPermission('VOLUNTEER', 'VIEW_PUBLIC_CASE'), 'VOLUNTEER can VIEW_PUBLIC_CASE');
  assert(hasPermission('VOLUNTEER', 'VIEW_VOLUNTEER_DASHBOARD'), 'VOLUNTEER can VIEW_VOLUNTEER_DASHBOARD');
  assert(!hasPermission('CSR', 'CREATE_MISSING_REPORT'), 'CSR cannot CREATE_MISSING_REPORT');
  assert(hasPermission('CSR', 'VIEW_CSR_PORTAL'), 'CSR can VIEW_CSR_PORTAL');

  // =========================================================================
  // 3. Reviewer & Admin Authority Verification
  // =========================================================================
  console.log('\n--- 3. Testing REVIEWER and ADMIN Elevated Permissions ---');

  const reviewerRequired: Permission[] = [
    'VIEW_FORENSIC_DOSSIER',
    'VIEW_MATCH_SCORE',
    'VIEW_EVIDENCE_MATRIX',
    'VIEW_CONFLICTS',
    'VIEW_INTERNAL_ALERTS',
    'REVIEW_MATCH',
    'APPROVE_MATCH',
    'REJECT_MATCH',
  ];

  for (const perm of reviewerRequired) {
    assert(
      hasPermission('REVIEWER', perm),
      `REVIEWER possesses permission: ${perm}`
    );
    assert(
      hasPermission('ADMIN', perm),
      `ADMIN possesses permission: ${perm}`
    );
  }

  // =========================================================================
  // 4. Route Access Control (canAccessRoute)
  // =========================================================================
  console.log('\n--- 4. Testing Route Access Gate (canAccessRoute) ---');

  // CSR route tests
  assert(!canAccessRoute('CSR', '/dossier'), 'CSR route blocked: /dossier');
  assert(!canAccessRoute('CSR', '/dossier/case-demo-1/case-demo-2'), 'CSR route blocked: /dossier/:sourceId/:candidateId');
  assert(!canAccessRoute('CSR', '/review'), 'CSR route blocked: /review');
  assert(!canAccessRoute('CSR', '/report/found'), 'CSR route blocked: /report/found');
  assert(!canAccessRoute('CSR', '/report/missing'), 'CSR route blocked: /report/missing');
  assert(!canAccessRoute('CSR', '/report/hospital'), 'CSR route blocked: /report/hospital');
  assert(!canAccessRoute('CSR', '/report/voice'), 'CSR route blocked: /report/voice');

  // REVIEWER route tests
  assert(canAccessRoute('REVIEWER', '/dossier'), 'REVIEWER route allowed: /dossier');
  assert(canAccessRoute('REVIEWER', '/review'), 'REVIEWER route allowed: /review');
  assert(!canAccessRoute('REVIEWER', '/report/found'), 'REVIEWER route blocked: /report/found');
  assert(!canAccessRoute('REVIEWER', '/report/hospital'), 'REVIEWER route blocked: /report/hospital');

  // HOSPITAL route tests
  assert(canAccessRoute('HOSPITAL', '/report/hospital'), 'HOSPITAL route allowed: /report/hospital');
  assert(!canAccessRoute('HOSPITAL', '/dossier'), 'HOSPITAL route blocked: /dossier');
  assert(!canAccessRoute('HOSPITAL', '/review'), 'HOSPITAL route blocked: /review');

  // NGO route tests
  assert(canAccessRoute('NGO', '/report/found'), 'NGO route allowed: /report/found');
  assert(canAccessRoute('NGO', '/report/missing'), 'NGO route allowed: /report/missing');
  assert(canAccessRoute('NGO', '/report/voice'), 'NGO route allowed: /report/voice');
  assert(!canAccessRoute('NGO', '/dossier'), 'NGO route blocked: /dossier');

  // VOLUNTEER route tests
  assert(!canAccessRoute('VOLUNTEER', '/dossier'), 'VOLUNTEER route blocked: /dossier');
  assert(!canAccessRoute('VOLUNTEER', '/review'), 'VOLUNTEER route blocked: /review');
  assert(!canAccessRoute('VOLUNTEER', '/report/found'), 'VOLUNTEER route blocked: /report/found');
  assert(canAccessRoute('VOLUNTEER', '/report/missing'), 'VOLUNTEER route allowed: /report/missing');
  assert(!canAccessRoute('VOLUNTEER', '/report/hospital'), 'VOLUNTEER route blocked: /report/hospital');
  assert(!canAccessRoute('VOLUNTEER', '/report/voice'), 'VOLUNTEER route blocked: /report/voice');
  assert(canAccessRoute('VOLUNTEER', '/cases'), 'VOLUNTEER route allowed: /cases');
  assert(canAccessRoute('VOLUNTEER', '/dashboard'), 'VOLUNTEER route allowed: /dashboard');

  // ADMIN route tests
  assert(canAccessRoute('ADMIN', '/dossier'), 'ADMIN route allowed: /dossier');
  assert(canAccessRoute('ADMIN', '/review'), 'ADMIN route allowed: /review');
  assert(canAccessRoute('ADMIN', '/report/missing'), 'ADMIN route allowed: /report/missing');
  assert(canAccessRoute('ADMIN', '/report/found'), 'ADMIN route allowed: /report/found');
  assert(canAccessRoute('ADMIN', '/report/hospital'), 'ADMIN route allowed: /report/hospital');

  // =========================================================================
  // 5. Field-Level Permission Testing (canViewField)
  // =========================================================================
  console.log('\n--- 5. Testing Field-Level Visibility Controls ---');

  assert(!canViewField('CSR', 'score'), 'CSR cannot view match score');
  assert(canViewField('REVIEWER', 'score'), 'REVIEWER can view match score');
  assert(canViewField('ADMIN', 'score'), 'ADMIN can view match score');

  assert(!canViewField('VOLUNTEER', 'medical', false), 'VOLUNTEER cannot view medical details of unowned case');
  assert(!canViewField('CSR', 'medical', false), 'CSR cannot view medical details of unowned case');
  assert(canViewField('HOSPITAL', 'medical'), 'HOSPITAL can view medical details');

  assert(!canViewField('CSR', 'internal_notes'), 'CSR cannot view internal dispatcher notes');
  assert(!canViewField('VOLUNTEER', 'internal_notes'), 'VOLUNTEER cannot view internal dispatcher notes');
  assert(!canViewField('VOLUNTEER', 'score'), 'VOLUNTEER cannot view match score');
  assert(canViewField('NGO', 'internal_notes'), 'NGO can view internal notes');

  // =========================================================================
  // 6. Case Sanitization & Protection (sanitizeCaseForUser)
  // =========================================================================
  console.log('\n--- 6. Testing Case Data Sanitization (Data Leak Prevention) ---');

  const mockCaseWithSensitiveData: FullCaseData = {
    case: {
      id: 'case-test-1',
      case_uid: 'SURAKSHA-TEST-001',
      case_type: 'FOUND',
      status: 'SEARCHING',
      created_by: 'ngo-demo',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    report: {
      id: 'rep-test-1',
      case_id: 'case-test-1',
      reporter_id: 'ngo-demo',
      source_type: 'NGO',
      comm_status: 'CANNOT_COMMUNICATE',
      report_notes: 'CONFIDENTIAL: Tactical field dispatch notes for Himalayan Relief Alliance team 4.',
      found_location: 'Sector 4',
      found_at: new Date().toISOString(),
      referral_info: 'NGO Ambulance Dispatch #4',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    attributes: {
      id: 'attr-test-1',
      report_id: 'rep-test-1',
      full_name: 'Unidentified Patient',
      alternative_names: null,
      age: null,
      approximate_age: 30,
      gender: 'Male',
      date_of_birth: null,
      blood_group: 'O+',
      height_cm: 175,
      weight_kg: 70,
      build: 'Athletic',
      hair_description: 'Black hair',
      hair_colour: 'Black',
      eye_colour: 'Brown',
      skin_description: 'Wheatish',
      birthmarks: null,
      scars: 'Surgical mark',
      tattoos: null,
      anatomical_features: null,
      clothing: 'Blue shirt',
      footwear: null,
      accessories: null,
      belongings: null,
      identifying_clue: 'Surgical mark',
      condition_status: 'CONFIDENTIAL MEDICAL: Severe intracranial hemorrhage and fracture',
    },
  };

  const csrProfile: Profile = {
    id: 'user-csr-123',
    auth_user_id: 'auth-csr-123',
    full_name: 'CSR Partner',
    role: 'CSR',
    organization_name: 'CSR Trust',
    organization_type: null,
    verification_status: 'APPROVED',
    phone: null,
    created_at: new Date().toISOString(),
  };

  const sanitizedForCsr = sanitizeCaseForUser(mockCaseWithSensitiveData, csrProfile);

  assert(
    sanitizedForCsr.report.report_notes !== mockCaseWithSensitiveData.report.report_notes,
    'Confidential report_notes is masked for unowned CSR view'
  );
  assert(
    sanitizedForCsr.attributes.condition_status !== mockCaseWithSensitiveData.attributes.condition_status,
    'Clinical trauma notes condition_status is protected for CSR view'
  );

  const volunteerProfile: Profile = {
    id: 'user-volunteer-123',
    auth_user_id: 'auth-volunteer-123',
    full_name: 'Rahul Verma',
    role: 'VOLUNTEER',
    organization_name: 'Civil Defense Volunteers',
    organization_type: null,
    verification_status: 'APPROVED',
    phone: null,
    created_at: new Date().toISOString(),
  };

  const sanitizedForVolunteer = sanitizeCaseForUser(mockCaseWithSensitiveData, volunteerProfile);
  assert(
    sanitizedForVolunteer.report.report_notes !== mockCaseWithSensitiveData.report.report_notes,
    'Confidential report_notes is masked for VOLUNTEER view'
  );

  const reviewerProfile: Profile = {
    id: 'user-reviewer-123',
    auth_user_id: 'auth-reviewer-123',
    full_name: 'Kavita Nair',
    role: 'REVIEWER',
    organization_name: 'Disaster Cell',
    organization_type: null,
    verification_status: 'APPROVED',
    phone: null,
    created_at: new Date().toISOString(),
  };

  const unsanitizedForReviewer = sanitizeCaseForUser(mockCaseWithSensitiveData, reviewerProfile);
  assert(
    unsanitizedForReviewer.report.report_notes === mockCaseWithSensitiveData.report.report_notes,
    'Reviewer retains access to operational report_notes'
  );
  assert(
    unsanitizedForReviewer.attributes.condition_status === mockCaseWithSensitiveData.attributes.condition_status,
    'Reviewer retains access to full physical condition notes'
  );

  // =========================================================================
  // Final Result
  // =========================================================================
  console.log('\n=============================================================');
  if (totalErrors === 0) {
    console.log('🎉 ALL RBAC VERIFICATION TESTS PASSED SUCCESSFULLY! (0 Errors)');
    console.log('=============================================================\n');
    process.exit(0);
  } else {
    console.error(`💥 RBAC TESTS FAILED WITH ${totalErrors} ERROR(S)`);
    console.log('=============================================================\n');
    process.exit(1);
  }
}

runRBACTests();
