import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Disaster } from '../src/models/Disaster.js';
import { IntegrationEvent } from '../src/models/Governance.js';
import { Organization, ReliefProject } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seed/seed.js';
import { createApp } from '../src/server.js';
import { evaluateVolunteerForShift } from '../src/utils/eligibility.js';
import { maskCaseBundleForRole } from '../src/utils/matching.js';

// Local test signing key only; production startup requires JWT_SECRET from the environment.
process.env.JWT_SECRET ??= 'test-only-signing-key-do-not-use-outside-tests';

let server;
let baseUrl = '';

async function api(path, { method = 'GET', token = null, body = undefined, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, data: json };
}

async function demoLogin(role) {
  const res = await api('/api/auth/demo-login', {
    method: 'POST',
    body: { role },
  });
  assert.equal(res.status, 200, `demo-login failed for ${role}: ${JSON.stringify(res.data)}`);
  return res.data;
}

describe('Suraksha Backend API, Security, Eligibility & Concurrency Integration Suite', () => {
  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = '*';
    process.env.ALLOW_DEMO_LOGIN = 'true';

    // Point to a closed local port to exercise mongodb-memory-server fallback deterministically
    await connectDatabase('mongodb://127.0.0.1:59999/suraksha_test');
    const seeded = await seedDatabase({ reset: true });
    assert.equal(seeded.seeded, true);

    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  test('mobile projects list persists creation and hides drafts', async () => {
    const { token } = await demoLogin('ADMIN');
    const org = await Organization.findOne({ verification_status: 'VERIFIED' }).lean();
    const created = await api(`/api/organizations/${org.id}/projects`, {
      method: 'POST', token, body: { title: 'Mobile discovery test', is_general_humanitarian: true },
    });
    assert.equal(created.status, 201);
    try {
      const listed = await api(`/api/projects?organization_id=${org.id}&limit=100`);
      assert.equal(listed.status, 200);
      const item = listed.data.projects.find(p => p.id === created.data.project.id);
      assert.ok(item);
      assert.equal(item.created_by, undefined);
      const edited = await api(`/api/organizations/${org.id}/projects/${item.id}`, {
        method: 'PATCH', token, body: { title: 'Updated mobile project', description: 'Updated summary', status: 'ACTIVE' },
      });
      assert.equal(edited.status, 200);
      assert.equal(edited.data.project.title, 'Updated mobile project');
      assert.equal((await api(`/api/organizations/${org.id}/projects/${item.id}`, {
        method: 'PATCH', body: { title: 'Unauthorized', description: '', status: 'ACTIVE' },
      })).status, 401);
      await ReliefProject.updateOne({ id: item.id }, { status: 'DRAFT' });
      const hidden = await api(`/api/projects?organization_id=${org.id}&limit=100`);
      assert.ok(!hidden.data.projects.some(p => p.id === item.id));
      assert.equal((await api('/api/projects?limit=101')).status, 400);
      assert.equal((await api('/api/projects?organization_id[$ne]=x')).status, 400);
    } finally { await ReliefProject.deleteOne({ id: created.data.project.id }); }
  });

  test('1. mongodb-memory-server fallback & idempotent seedDatabase({ reset: false })', async () => {
    assert.equal(mongoose.connection.readyState, 1);

    const secondSeed = await seedDatabase({ reset: false });
    assert.equal(secondSeed.seeded, false);

    const thirdSeed = await seedDatabase({ reset: false });
    assert.equal(thirdSeed.seeded, false);

    const [userCount, disasterCount, orgCount] = await Promise.all([
      User.countDocuments(),
      Disaster.countDocuments(),
      Organization.countDocuments(),
    ]);
    assert.equal(userCount, 8);
    assert.equal(disasterCount, 2);
    assert.equal(orgCount, 2);
  });

  test('2. Auth contracts: 6 active demo-login roles, removed role rejections, VOLUNTEER signup -> ADMIN verify, login, /me', async () => {
    const expectedIds = {
      NGO: 'demo-ngo-id',
      HOSPITAL: 'demo-hospital-id',
      VOLUNTEER: 'demo-volunteer-id',
      REVIEWER: 'demo-reviewer-id',
      ADMIN: 'demo-admin-id',
      CSR: 'demo-csr-id',
    };

    for (const [role, expectedId] of Object.entries(expectedIds)) {
      const auth = await demoLogin(role);
      assert.equal(auth.profile.id, expectedId);
      assert.equal(auth.profile.role, role);
      assert.ok(auth.token);

      const meRes = await api('/api/auth/me', { token: auth.token });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.data.profile.id, expectedId);
    }

    const adminAuth = await demoLogin('ADMIN');

    // Removed roles (FAMILY, ARMY_RESCUE) & unknown roles must be rejected with 400
    for (const removedRole of ['FAMILY', 'ARMY_RESCUE', 'SUPERUSER']) {
      const badDemo = await api('/api/auth/demo-login', {
        method: 'POST',
        body: { role: removedRole },
      });
      assert.equal(badDemo.status, 400, `demo-login must reject ${removedRole} with 400`);
    }

    for (const removedRole of ['FAMILY', 'ARMY_RESCUE']) {
      const badSignup = await api('/api/auth/signup', {
        method: 'POST',
        body: {
          email: `blocked-${removedRole.toLowerCase()}@test.demo`,
          password: 'Password123!',
          full_name: 'Removed Role User',
          role: removedRole,
        },
      });
      assert.equal(badSignup.status, 400, `signup must reject ${removedRole} with 400`);
    }

    const unauthMe = await api('/api/auth/me');
    assert.equal(unauthMe.status, 401);

    const adminSignup = await api('/api/auth/signup', {
      method: 'POST',
      body: {
        email: 'blocked-admin@test.demo',
        password: 'Password123!',
        full_name: 'Blocked Admin',
        role: 'ADMIN',
      },
    });
    assert.equal(adminSignup.status, 403);

    // VOLUNTEER signup starts PENDING -> ADMIN verifies -> APPROVED
    const signupRes = await api('/api/auth/signup', {
      method: 'POST',
      body: {
        email: 'new-volunteer@test.demo',
        password: 'Password123!',
        full_name: 'Test Volunteer Member',
        role: 'VOLUNTEER',
      },
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.data.profile.role, 'VOLUNTEER');
    assert.equal(signupRes.data.profile.verification_status, 'PENDING');
    assert.ok(signupRes.data.token);

    const verifyRes = await api(`/api/auth/users/${signupRes.data.profile.id}/verify`, {
      method: 'PATCH',
      token: adminAuth.token,
      body: { verification_status: 'APPROVED', reason: 'Verified during integration check' },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.profile.verification_status, 'APPROVED');

    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'new-volunteer@test.demo',
        password: 'Password123!',
      },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.profile.email, 'new-volunteer@test.demo');
    assert.equal(loginRes.data.profile.verification_status, 'APPROVED');

    const approvedMe = await api('/api/auth/me', { token: loginRes.data.token });
    assert.equal(approvedMe.status, 200);
    assert.equal(approvedMe.data.profile.verification_status, 'APPROVED');

    const badLogin = await api('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'new-volunteer@test.demo',
        password: 'WrongPassword!',
      },
    });
    assert.equal(badLogin.status, 401);
  });

  test('3. cases.js & matching.js: CSR blocks, PUBLIC masking, null handling, match_candidates RBAC, verify IntegrationEvent, NGO/VOLUNTEER creation & dedup', async () => {
    const [csrAuth, ngoAuth, hospitalAuth, reviewerAuth, adminAuth, volAuth] = await Promise.all([
      demoLogin('CSR'),
      demoLogin('NGO'),
      demoLogin('HOSPITAL'),
      demoLogin('REVIEWER'),
      demoLogin('ADMIN'),
      demoLogin('VOLUNTEER'),
    ]);

    const ananyaLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'ananya.jaipur@suraksha.demo' },
    });
    assert.equal(ananyaLogin.status, 200);
    const ananyaAuth = ananyaLogin.data;

    // CSR blocked (403) on GET /api/cases, GET /api/cases/:id, POST /api/cases
    const csrList = await api('/api/cases', { token: csrAuth.token });
    assert.equal(csrList.status, 403);

    const csrDetail = await api('/api/cases/case-demo-1', { token: csrAuth.token });
    assert.equal(csrDetail.status, 403);

    const csrCreate = await api('/api/cases', {
      method: 'POST',
      token: csrAuth.token,
      body: { p_case_type: 'MISSING', p_full_name: 'Blocked CSR Case' },
    });
    assert.equal(csrCreate.status, 403);

    // Unauthenticated caller treated as PUBLIC (timeline omitted, reporter_id redacted, match_candidates empty)
    const publicList = await api('/api/cases');
    assert.equal(publicList.status, 200);
    const pubCase2 = publicList.data.cases.find((c) => c.case.id === 'case-demo-2');
    assert.ok(pubCase2);
    assert.equal(pubCase2.report.reporter_id, null);
    assert.equal(pubCase2.report.report_notes, null);
    assert.equal(pubCase2.attributes.condition_status, null);

    const publicDetail = await api('/api/cases/case-demo-2');
    assert.equal(publicDetail.status, 200);
    assert.deepEqual(publicDetail.data.timeline, []);
    assert.deepEqual(publicDetail.data.match_candidates, []);
    assert.equal(publicDetail.data.report.reporter_id, null);
    assert.equal(publicDetail.data.report.report_notes, null);
    assert.equal(publicDetail.data.attributes.condition_status, null);

    // maskCaseBundleForRole: null report/attributes stay null & null === null ownership is prevented
    const nullBundleMasked = maskCaseBundleForRole(
      { case: { id: 'c-null', created_by: null }, report: null, attributes: null },
      'PUBLIC',
      null
    );
    assert.equal(nullBundleMasked.report, null);
    assert.equal(nullBundleMasked.attributes, null);

    const nullOwnerPrevented = maskCaseBundleForRole(
      {
        case: { id: 'c-null-owner', created_by: null },
        report: { id: 'r1', reporter_id: 'demo-ngo-id', report_notes: 'secret', referral_info: 'ref' },
        attributes: { id: 'a1', condition_status: 'trauma' },
      },
      'PUBLIC',
      null
    );
    assert.equal(nullOwnerPrevented.report.reporter_id, null);
    assert.equal(nullOwnerPrevented.report.report_notes, null);
    assert.equal(nullOwnerPrevented.report.referral_info, null);
    assert.equal(nullOwnerPrevented.attributes.condition_status, null);

    // Compute match candidates as REVIEWER
    const computeRes = await api('/api/cases/case-demo-1/matches', {
      method: 'POST',
      token: reviewerAuth.token,
    });
    assert.equal(computeRes.status, 200);
    assert.ok(computeRes.data.candidates.length >= 1);
    const topMatch = computeRes.data.candidates[0];

    // GET /api/cases/:id restricts match_candidates to REVIEWER / ADMIN
    for (const nonReviewerToken of [null, volAuth.token, ngoAuth.token, hospitalAuth.token]) {
      const detail = await api('/api/cases/case-demo-1', { token: nonReviewerToken });
      assert.equal(detail.status, 200);
      assert.deepEqual(detail.data.match_candidates, []);
    }

    const reviewerDetail = await api('/api/cases/case-demo-1', { token: reviewerAuth.token });
    assert.equal(reviewerDetail.status, 200);
    assert.ok(reviewerDetail.data.match_candidates.length >= 1);

    const adminDetail = await api('/api/cases/case-demo-1', { token: adminAuth.token });
    assert.equal(adminDetail.status, 200);
    assert.ok(adminDetail.data.match_candidates.length >= 1);

    // Minor safeguard blocks verification without guardian_id_verified: true
    const blockedVerify = await api('/api/cases/matches/verify', {
      method: 'POST',
      token: reviewerAuth.token,
      body: {
        match_candidate_id: topMatch.id,
        action: 'VERIFIED',
        reason: 'Testing minor lock',
        guardian_id_verified: false,
      },
    });
    assert.equal(blockedVerify.status, 403);

    // Approved verification creates MATCH_VERIFICATION_DECISION IntegrationEvent
    const okVerify = await api('/api/cases/matches/verify', {
      method: 'POST',
      token: reviewerAuth.token,
      body: {
        match_candidate_id: topMatch.id,
        action: 'VERIFIED',
        reason: 'Guardian Aadhaar and forearm scar verified',
        guardian_id_verified: true,
      },
    });
    assert.equal(okVerify.status, 200);
    assert.equal(okVerify.data.case_status, 'VERIFIED_MATCH');
    assert.ok(okVerify.data.safeguard_token);

    const matchDecisionEvent = await IntegrationEvent.findOne({
      event_type: 'MATCH_VERIFICATION_DECISION',
      case_id: topMatch.source_case_id,
    }).lean();
    assert.ok(matchDecisionEvent);
    assert.equal(matchDecisionEvent.review_status, 'VERIFIED_MATCH');

    // POST /api/cases as NGO: deduplication via p_client_event_id returns full bundle & blocks source_type spoof
    const dedupEventId = 'evt-case-dedup-001';
    const firstCase = await api('/api/cases', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        p_case_type: 'MISSING',
        p_source_type: 'ADMIN',
        p_full_name: 'Meera Devi',
        p_gender: 'Female',
        p_age: 34,
        p_found_location: 'Bhuntar Bus Stand',
        p_disaster_id: 'dis-hp-floods-2026',
        p_client_event_id: dedupEventId,
      },
    });
    assert.equal(firstCase.status, 201);
    assert.equal(firstCase.data.report.source_type, 'NGO');

    const replayCase = await api('/api/cases', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        p_case_type: 'MISSING',
        p_full_name: 'Meera Devi',
        p_client_event_id: dedupEventId,
      },
    });
    assert.equal(replayCase.status, 200);
    assert.equal(replayCase.data.deduplicated, true);
    assert.equal(replayCase.data.caseId, firstCase.data.caseId);
    assert.equal(replayCase.data.case.id, firstCase.data.case.id);
    assert.equal(replayCase.data.report.id, firstCase.data.report.id);
    assert.equal(replayCase.data.attributes.id, firstCase.data.attributes.id);

    // Verified VOLUNTEER case creation (CITY_REMOTE MISSING with consent & FIELD FOUND)
    const volMissingCase = await api('/api/cases', {
      method: 'POST',
      token: ananyaAuth.token,
      body: {
        p_case_type: 'MISSING',
        p_full_name: 'Suresh Kumar',
        p_gender: 'Male',
        p_age: 42,
        p_found_location: 'Kullu Bus Stand',
        p_disaster_id: 'dis-hp-floods-2026',
        p_family_consent_recorded: true,
        p_client_event_id: 'evt-vol-missing-001',
      },
    });
    assert.equal(volMissingCase.status, 201);
    assert.equal(volMissingCase.data.report.source_type, 'VOLUNTEER');

    const volFoundCase = await api('/api/cases', {
      method: 'POST',
      token: volAuth.token,
      body: {
        p_case_type: 'FOUND',
        p_full_name: 'Unidentified Survivor',
        p_gender: 'Male',
        p_approximate_age: 42,
        p_found_location: 'Kullu Valley Primary Relief Shelter',
        p_disaster_id: 'dis-hp-floods-2026',
        p_client_event_id: 'evt-vol-found-001',
      },
    });
    assert.equal(volFoundCase.status, 201);
    assert.equal(volFoundCase.data.report.source_type, 'VOLUNTEER');
  });

  test('4. organizations.js, governance.js & models: memberships/my, general humanitarian project, NaN 400s, CSR blocked on integration-events', async () => {
    const [ngoAuth, adminAuth, csrAuth] = await Promise.all([
      demoLogin('NGO'),
      demoLogin('ADMIN'),
      demoLogin('CSR'),
    ]);

    const unauthMemberships = await api('/api/organizations/memberships/my');
    assert.equal(unauthMemberships.status, 401);

    const ngoMemberships = await api('/api/organizations/memberships/my', { token: ngoAuth.token });
    assert.equal(ngoMemberships.status, 200);
    assert.ok(ngoMemberships.data.memberships.some((m) => m.organization_id === 'org-himalayan-aid'));

    const adminMemberships = await api('/api/organizations/memberships/my', { token: adminAuth.token });
    assert.equal(adminMemberships.status, 200);
    assert.ok(adminMemberships.data.memberships.length >= 2);

    // is_general_humanitarian: true project without disaster_id
    const genProjRes = await api('/api/organizations/org-himalayan-aid/projects', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        title: 'Winter Preparedness Blanket Reserve',
        description: 'Cross-district humanitarian readiness reserve',
        is_general_humanitarian: true,
      },
    });
    assert.equal(genProjRes.status, 201);
    assert.equal(genProjRes.data.project.is_general_humanitarian, true);
    assert.equal(genProjRes.data.project.disaster_id, null);

    // NaN / non-numeric quantity rejections (400)
    const badReqQty = await api('/api/organizations/org-himalayan-aid/requirements', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        disaster_id: 'dis-hp-floods-2026',
        title: 'Invalid Qty Req',
        category: 'LOGISTICS',
        target_quantity: 'not-a-number',
        unit: 'kits',
      },
    });
    assert.equal(badReqQty.status, 400);

    const badProgressDelta = await api(
      '/api/organizations/org-himalayan-aid/requirements/req-kullu-food/progress',
      {
        method: 'POST',
        token: ngoAuth.token,
        body: { quantity_delta: 'NaN' },
      }
    );
    assert.equal(badProgressDelta.status, 400);

    const badDeliveryQty = await api('/api/organizations/org-himalayan-aid/deliveries', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        requirement_id: 'req-kullu-food',
        item_label: 'Food Packets',
        quantity: 'abc',
        client_event_id: 'deliv-bad-qty-1',
      },
    });
    assert.equal(badDeliveryQty.status, 400);

    // CSR blocked (403) on /api/governance/integration-events
    const csrEvents = await api('/api/governance/integration-events', { token: csrAuth.token });
    assert.equal(csrEvents.status, 403);
  });

  test('5. attendance.js: GET assignment authz & OUTSIDE_FENCE override_geofence + notes enforcement', async () => {
    const [ngoAuth, rohanAuth, adminAuth, csrAuth, hospitalAuth] = await Promise.all([
      demoLogin('NGO'),
      demoLogin('VOLUNTEER'),
      demoLogin('ADMIN'),
      demoLogin('CSR'),
      demoLogin('HOSPITAL'),
    ]);

    const ananyaLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'ananya.jaipur@suraksha.demo' },
    });
    assert.equal(ananyaLogin.status, 200);
    const ananyaAuth = ananyaLogin.data;

    // Offer shift-kullu-food to Rohan and accept
    const offerRes = await api('/api/shifts/shift-kullu-food/offer', {
      method: 'POST',
      token: ngoAuth.token,
      body: { volunteer_profile_id: 'vol-rohan-himachal' },
    });
    assert.equal(offerRes.status, 201);
    const assignmentId = offerRes.data.assignment.id;

    const acceptRes = await api(`/api/shifts/assignments/${assignmentId}/respond`, {
      method: 'POST',
      token: rohanAuth.token,
      body: { decision: 'ACCEPTED' },
    });
    assert.equal(acceptRes.status, 200);

    const chalRes = await api('/api/attendance/challenges', {
      method: 'POST',
      token: ngoAuth.token,
      body: { shift_id: 'shift-kullu-food', ttl_minutes: 120 },
    });
    assert.equal(chalRes.status, 201);
    const siteCode = chalRes.data.challenge.code;

    // Record CHECK_IN and CHECK_OUT far outside Kullu geofence (Delhi coords -> OUTSIDE_FENCE)
    const t0 = new Date('2026-08-15T08:00:00.000Z').toISOString();
    const t1 = new Date('2026-08-15T10:30:00.000Z').toISOString();

    const checkInRes = await api('/api/attendance/events', {
      method: 'POST',
      token: rohanAuth.token,
      body: {
        assignment_id: assignmentId,
        event_type: 'CHECK_IN',
        client_event_id: `att-in-${assignmentId}`,
        site_challenge_code: siteCode,
        latitude: 28.6139,
        longitude: 77.209,
        accuracy_meters: 25,
        device_recorded_at: t0,
      },
    });
    assert.equal(checkInRes.status, 201);
    assert.equal(checkInRes.data.event.fence_status, 'OUTSIDE_FENCE');

    const checkOutRes = await api('/api/attendance/events', {
      method: 'POST',
      token: rohanAuth.token,
      body: {
        assignment_id: assignmentId,
        event_type: 'CHECK_OUT',
        client_event_id: `att-out-${assignmentId}`,
        site_challenge_code: siteCode,
        latitude: 28.6139,
        longitude: 77.209,
        accuracy_meters: 25,
        device_recorded_at: t1,
      },
    });
    assert.equal(checkOutRes.status, 201);
    assert.equal(checkOutRes.data.event.fence_status, 'OUTSIDE_FENCE');

    // GET /api/attendance/assignment/:assignmentId access control
    assert.equal(
      (await api(`/api/attendance/assignment/${assignmentId}`, { token: csrAuth.token })).status,
      403
    );
    assert.equal(
      (await api(`/api/attendance/assignment/${assignmentId}`, { token: ananyaAuth.token })).status,
      403
    );
    assert.equal(
      (await api(`/api/attendance/assignment/${assignmentId}`, { token: hospitalAuth.token })).status,
      403
    );

    for (const allowedToken of [rohanAuth.token, ngoAuth.token, adminAuth.token]) {
      const okGet = await api(`/api/attendance/assignment/${assignmentId}`, { token: allowedToken });
      assert.equal(okGet.status, 200);
      assert.equal(okGet.data.events.length, 2);
    }

    // OUTSIDE_FENCE approval blocked unless override_geofence: true + non-empty notes
    const noOverrideRes = await api(`/api/attendance/assignment/${assignmentId}/review`, {
      method: 'POST',
      token: ngoAuth.token,
      body: { approved: true, notes: 'Looks fine' },
    });
    assert.equal(noOverrideRes.status, 400);

    const emptyNotesOverrideRes = await api(`/api/attendance/assignment/${assignmentId}/review`, {
      method: 'POST',
      token: ngoAuth.token,
      body: { approved: true, override_geofence: true, notes: '   ' },
    });
    assert.equal(emptyNotesOverrideRes.status, 400);

    const validOverrideRes = await api(`/api/attendance/assignment/${assignmentId}/review`, {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        approved: true,
        override_geofence: true,
        notes: 'Confirmed dispatch convoy detour with camp lead',
      },
    });
    assert.equal(validOverrideRes.status, 200);
    assert.equal(validOverrideRes.data.approvedMinutes, 150);
    assert.match(validOverrideRes.data.ledgerEntry.approval_notes, /^\[GEOFENCE_OVERRIDE\]/);
  });

  test('6. missions.js: cross-user respond blocked (403) & concurrent Promise.all capacity race protection', async () => {
    const [ngoAuth, adminAuth, rohanAuth] = await Promise.all([
      demoLogin('NGO'),
      demoLogin('ADMIN'),
      demoLogin('VOLUNTEER'),
    ]);

    const ananyaRes = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'ananya.jaipur@suraksha.demo' },
    });
    assert.equal(ananyaRes.status, 200);
    const ananyaAuth = ananyaRes.data;

    const vikashRes = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'vikash.mandi@suraksha.demo' },
    });
    assert.equal(vikashRes.status, 200);
    const vikashAuth = vikashRes.data;

    // Verify Vikash so both Rohan (Kullu) and Vikash (Mandi, ~32 km away) are eligible
    const verifyVikash = await api('/api/volunteers/vol-vikash-mandi/verify', {
      method: 'PATCH',
      token: adminAuth.token,
      body: { status: 'VERIFIED', notes: 'Verified for concurrency race test' },
    });
    assert.equal(verifyVikash.status, 200);

    // Create a max_capacity: 1 STANDARD FIELD shift in Kullu
    const shiftRes = await api('/api/shifts', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        disaster_id: 'dis-hp-floods-2026',
        organization_id: 'org-himalayan-aid',
        location_id: 'site-kullu-camp',
        site_name: 'Kullu Single-Seat Radio Relay',
        site_city: 'Kullu',
        site_state: 'Himachal Pradesh',
        site_lat: 31.9579,
        site_lng: 77.1095,
        title: 'Single-Seat Emergency Dispatch Relay',
        participation_mode: 'FIELD',
        affiliation_policy: 'ANY_VERIFIED',
        safety_tier: 'STANDARD',
        min_hours_required: 4,
        starts_at: '2026-08-16T08:00:00.000Z',
        ends_at: '2026-08-16T14:00:00.000Z',
        max_capacity: 1,
        service_radius_km: 60,
        stipend_inr: 900,
      },
    });
    assert.equal(shiftRes.status, 201);
    const singleSeatShiftId = shiftRes.data.shift.id;

    // Offer the single-seat shift to both Rohan and Vikash
    const [offerRohan, offerVikash] = await Promise.all([
      api(`/api/shifts/${singleSeatShiftId}/offer`, {
        method: 'POST',
        token: ngoAuth.token,
        body: { volunteer_profile_id: 'vol-rohan-himachal' },
      }),
      api(`/api/shifts/${singleSeatShiftId}/offer`, {
        method: 'POST',
        token: ngoAuth.token,
        body: { volunteer_profile_id: 'vol-vikash-mandi' },
      }),
    ]);
    assert.equal(offerRohan.status, 201);
    assert.equal(offerVikash.status, 201);
    const rohanAssignId = offerRohan.data.assignment.id;
    const vikashAssignId = offerVikash.data.assignment.id;

    // Cross-user respond blocked (403)
    const crossUserVol = await api(`/api/shifts/assignments/${rohanAssignId}/respond`, {
      method: 'POST',
      token: ananyaAuth.token,
      body: { decision: 'ACCEPTED' },
    });
    assert.equal(crossUserVol.status, 403);

    const crossUserNgo = await api(`/api/shifts/assignments/${rohanAssignId}/respond`, {
      method: 'POST',
      token: ngoAuth.token,
      body: { decision: 'ACCEPTED' },
    });
    assert.equal(crossUserNgo.status, 403);

    // Concurrent Promise.all acceptances on max_capacity: 1
    const [r1, r2] = await Promise.all([
      api(`/api/shifts/assignments/${rohanAssignId}/respond`, {
        method: 'POST',
        token: rohanAuth.token,
        body: { decision: 'ACCEPTED' },
      }),
      api(`/api/shifts/assignments/${vikashAssignId}/respond`, {
        method: 'POST',
        token: vikashAuth.token,
        body: { decision: 'ACCEPTED' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const winner = r1.status === 200 ? r1 : r2;
    assert.equal(winner.data.assignment.status, 'ACCEPTED');
    assert.equal(winner.data.shift.assigned_count, 1);
    assert.equal(winner.data.shift.status, 'FILLED');

    const shiftsList = await api('/api/shifts');
    const persistedShift = shiftsList.data.shifts.find((s) => s.id === singleSeatShiftId);
    assert.equal(persistedShift.assigned_count, 1);
    assert.equal(persistedShift.status, 'FILLED');
  });

  test('7. eligibility.js & volunteers.js: regex escaping + | alternation, expired VERIFIED cred, COMMUNICATION skill, QUALIFIED_ONLY non-medical, languages: null', async () => {
    const [ngoAuth, rohanAuth] = await Promise.all([demoLogin('NGO'), demoLogin('VOLUNTEER')]);

    // 7a. Regex metacharacters in required_credential_keyword do not throw & | alternation works
    const baseVolunteer = {
      id: 'vol-regex-test',
      city: 'Kullu',
      state: 'Himachal Pradesh',
      participation_mode: 'FIELD',
      affiliation_type: 'INDEPENDENT',
      affiliated_org_id: null,
      availability_status: 'IMMEDIATE',
      availability_hours_per_week: 20,
      verification_status: 'VERIFIED',
    };
    const baseShift = {
      id: 'shift-regex-test',
      organization_id: 'org-himalayan-aid',
      site_city: 'Kullu',
      site_state: 'Himachal Pradesh',
      site_lat: 31.9579,
      site_lng: 77.1095,
      participation_mode: 'FIELD',
      affiliation_policy: 'ANY_VERIFIED',
      required_skill_category: 'MEDICAL',
      required_credential_keyword: '[broken(regex+?*|first|aid',
      safety_tier: 'QUALIFIED_ONLY',
      min_hours_required: 4,
      max_capacity: 2,
      assigned_count: 0,
      service_radius_km: 50,
      status: 'OPEN',
    };

    const matchedRegexEval = evaluateVolunteerForShift(
      baseVolunteer,
      [],
      [
        {
          id: 'cred-ok',
          volunteer_profile_id: 'vol-regex-test',
          skill_id: null,
          credential_title: 'Certified First Aid Responder',
          issuer_name: 'Red Cross',
          status: 'VERIFIED',
          expires_at: '2029-01-01',
        },
      ],
      [],
      baseShift
    );
    assert.equal(matchedRegexEval.eligible, true);
    assert.equal(matchedRegexEval.verified_credentials_matched.length, 1);

    // 7b. Date-expired VERIFIED credential flagged EXPIRED in exclusion_reasons
    const expiredEval = evaluateVolunteerForShift(
      baseVolunteer,
      [],
      [
        {
          id: 'cred-exp',
          volunteer_profile_id: 'vol-regex-test',
          skill_id: null,
          credential_title: 'Certified First Aid Responder',
          issuer_name: 'Red Cross',
          status: 'VERIFIED',
          expires_at: '2020-01-01',
        },
      ],
      [],
      baseShift
    );
    assert.equal(expiredEval.eligible, false);
    assert.ok(expiredEval.exclusion_reasons.some((r) => r.includes('EXPIRED')));

    // 7c. COMMUNICATION skill accepted by POST /api/volunteers/skills
    const commSkillRes = await api('/api/volunteers/skills', {
      method: 'POST',
      token: rohanAuth.token,
      body: {
        skill_name: 'VHF Radio Relay & Emergency Dispatch',
        category: 'COMMUNICATION',
        experience_years: 3,
      },
    });
    assert.equal(commSkillRes.status, 201);
    assert.equal(commSkillRes.data.skill.category, 'COMMUNICATION');

    // 7d. QUALIFIED_ONLY non-medical opportunity rejects unrelated verified credentials
    const rescueReqRes = await api('/api/organizations/org-himalayan-aid/requirements', {
      method: 'POST',
      token: ngoAuth.token,
      body: {
        disaster_id: 'dis-hp-floods-2026',
        location_id: 'site-kullu-camp',
        title: 'Swift Water Boat Rescue Crew',
        category: 'RESCUE',
        target_quantity: 4,
        unit: 'rescue specialists',
        required_verified_skill: 'Swift Water Rescue Diver',
        safety_tier: 'QUALIFIED_ONLY',
        participation_mode: 'FIELD',
      },
    });
    assert.equal(rescueReqRes.status, 201);
    const rescueReqId = rescueReqRes.data.requirement.id;

    const oppsRes = await api('/api/volunteers/opportunities', { token: rohanAuth.token });
    assert.equal(oppsRes.status, 200);
    const rescueOpp = oppsRes.data.opportunities.find((o) => o.requirement_id === rescueReqId);
    assert.ok(rescueOpp);
    assert.equal(rescueOpp.preliminary_eligibility, 'UNSAFE_RESTRICTED');

    // 7e. PUT /api/volunteers/onboarding with languages: null saves [] (never ['null'])
    const newVolSignup = await api('/api/auth/signup', {
      method: 'POST',
      body: {
        email: 'null-lang-vol@test.demo',
        password: 'Password123!',
        full_name: 'Null Lang Volunteer',
        role: 'VOLUNTEER',
      },
    });
    assert.equal(newVolSignup.status, 201);

    const onboardRes = await api('/api/volunteers/onboarding', {
      method: 'PUT',
      token: newVolSignup.data.token,
      body: {
        full_name: 'Null Lang Volunteer',
        city: 'Kullu',
        state: 'Himachal Pradesh',
        languages: null,
      },
    });
    assert.equal(onboardRes.status, 200);
    assert.deepEqual(onboardRes.data.profile.languages, []);
  });

  test('8. CORS preflight & response header validity', async () => {
    const preflight = await api('/api/disasters', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://127.0.0.1:5173',
        'Access-Control-Request-Method': 'GET',
      },
    });
    assert.ok([200, 204].includes(preflight.status));
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
    assert.equal(preflight.headers.get('access-control-allow-credentials'), null);

    const health = await api('/health', {
      headers: { Origin: 'http://127.0.0.1:5173' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('access-control-allow-origin'), '*');
    assert.equal(health.headers.get('access-control-allow-credentials'), null);
  });

  test('9. Part B.1 NoSQL query-operator injection guards return 400 across filter endpoints', async () => {
    const injectionPaths = [
      '/api/cases?case_type[$ne]=MISSING',
      '/api/cases?status[$gt]=',
      '/api/shifts?mode[$ne]=ON_SITE',
      '/api/shifts?city[$regex]=.*',
      '/api/organizations/requirements/list?disasterId[$ne]=x',
      '/api/volunteers/opportunities?mode[$ne]=ON_SITE',
      '/api/governance/csr/impact?disasterId[$ne]=x',
      '/api/governance/command/summary?disasterId[$ne]=x',
    ];

    for (const path of injectionPaths) {
      const res = await api(path);
      assert.equal(res.status, 400, `Expected 400 for query injection path ${path}, got ${res.status}`);
    }
  });

  test('10. Production hardening: security headers, /api/health readiness, malformed JSON 400 & auth rate-limit 429', async () => {
    const healthRes = await api('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.ok, true);
    assert.equal(healthRes.data.status, 'ready');
    assert.equal(healthRes.data.dbState, 'connected');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(healthRes.headers.get('x-powered-by'), null);

    // Malformed JSON request body returns structured 400 instead of 500 stack leak
    const rawRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": "broken-json',
    });
    assert.equal(rawRes.status, 400);
    const rawJson = await rawRes.json();
    assert.ok(rawJson.error.includes('Invalid JSON'));

    // Dedicated strict rate-limited server instance verifies HTTP 429 + Retry-After
    const strictApp = createApp({ authRateLimitMax: 2, apiRateLimitMax: 20 });
    const strictServer = await new Promise((resolve) => {
      const s = strictApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const strictPort = strictServer.address().port;
      const hitLogin = () =>
        fetch(`http://127.0.0.1:${strictPort}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@suraksha.demo', password: 'wrongpassword' }),
        });

      const r1 = await hitLogin();
      const r2 = await hitLogin();
      const r3 = await hitLogin();
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get('retry-after'));
    } finally {
      await new Promise((resolve) => strictServer.close(resolve));
    }
  });

  test('11. NGO signup linked pending organization, /requests privacy & approval, and project creation', async () => {
    const adminAuth = await demoLogin('ADMIN');
    const ngoAuth = await demoLogin('NGO');

    // Public NGO signup creates a PENDING user + linked PENDING_REVIEW organization visible in portal
    const ngoSignupRes = await api('/api/auth/signup', {
      method: 'POST',
      body: {
        email: 'seva-coordinator@test.demo',
        password: 'Password123!',
        full_name: 'Seva Coordinator',
        role: 'NGO',
        organization_name: 'Seva Mountain Relief Trust',
        phone: '+91 98111 77889',
      },
    });
    assert.equal(ngoSignupRes.status, 201);
    assert.equal(ngoSignupRes.data.profile.verification_status, 'PENDING');

    // Unrelated verified NGO must be blocked (403) from reading Seva org requests
    const adminOrgs = await api('/api/organizations', { token: adminAuth.token });
    const sevaOrg = adminOrgs.data.organizations.find(
      (o) => o.name === 'Seva Mountain Relief Trust'
    );
    assert.ok(sevaOrg, 'Expected PENDING_REVIEW org auto-created on NGO signup');
    assert.equal(sevaOrg.verification_status, 'PENDING_REVIEW');

    const crossReqBlocked = await api(`/api/organizations/${sevaOrg.id}/requests`, {
      token: ngoAuth.token,
    });
    assert.equal(crossReqBlocked.status, 403);

    // ADMIN views Seva org requests -> approves user account & verifies NGO -> NGO creates relief project
    const reqsBefore = await api(`/api/organizations/${sevaOrg.id}/requests`, {
      token: adminAuth.token,
    });
    assert.equal(reqsBefore.status, 200);
    assert.ok(
      reqsBefore.data.signupAccounts.some(
        (u) => u.id === ngoSignupRes.data.profile.id && u.verification_status === 'PENDING'
      )
    );

    const approveUser = await api(`/api/auth/users/${ngoSignupRes.data.profile.id}/verify`, {
      method: 'PATCH',
      token: adminAuth.token,
      body: { verification_status: 'APPROVED', reason: 'Verified NGO coordinator' },
    });
    assert.equal(approveUser.status, 200);

    const verifyNgo = await api(`/api/organizations/${sevaOrg.id}/verify`, {
      method: 'PATCH',
      token: adminAuth.token,
      body: { status: 'VERIFIED', notes: 'Registration checked' },
    });
    assert.equal(verifyNgo.status, 200);
    assert.equal(verifyNgo.data.organization.verification_status, 'VERIFIED');

    // Verified Seva NGO coordinator creates a disaster-linked ACTIVE relief project
    const sevaProjRes = await api(`/api/organizations/${sevaOrg.id}/projects`, {
      method: 'POST',
      token: ngoSignupRes.data.token,
      body: {
        disaster_id: 'dis-hp-floods-2026',
        title: 'Seva Mandi Shelter & Kitchen',
        description: 'Mobile shelter kits and community kitchen.',
        status: 'ACTIVE',
      },
    });
    assert.equal(sevaProjRes.status, 201);
    assert.equal(sevaProjRes.data.project.title, 'Seva Mandi Shelter & Kitchen');
    assert.equal(sevaProjRes.data.project.organization_id, sevaOrg.id);
  });
});
