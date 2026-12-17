import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makeReq(name, method, rawPath, { authVar = 'token', body = null, query = [], testScript = null, description = '' } = {}) {
  const cleanPath = rawPath.replace(/^\//, '');
  const pathParts = cleanPath.split('?')[0].split('/').filter(Boolean);

  const item = {
    name,
    request: {
      method,
      header: [
        ...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []),
        ...(authVar ? [{ key: 'Authorization', value: `Bearer {{${authVar}}}` }] : []),
      ],
      url: {
        raw: `{{baseUrl}}/${cleanPath}`,
        host: ['{{baseUrl}}'],
        path: pathParts,
        ...(query.length > 0 ? { query } : {}),
      },
      ...(body
        ? {
            body: {
              mode: 'raw',
              raw: JSON.stringify(body, null, 2),
              options: { raw: { language: 'json' } },
            },
          }
        : {}),
      ...(description ? { description } : {}),
    },
    ...(testScript
      ? {
          event: [
            {
              listen: 'test',
              script: {
                type: 'text/javascript',
                exec: testScript,
              },
            },
          ],
        }
      : {}),
  };

  return item;
}

const collection = {
  info: {
    name: 'Suraksha Complete API (Web + Volunteer Mobile)',
    _postman_id: 'f5b1a2d4-9e77-4c31-98a2-2026suraksha01',
    description:
      'Complete Postman collection for Suraksha Node.js + MongoDB backend covering Auth, Disasters, NGOs, Volunteer Onboarding, Shifts/Missions, GPS Check-In/Out, Payouts, Missing/Found Cases, Matching, CSR & Command Center.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:5000' },
    { key: 'token', value: '' },
    { key: 'volunteerToken', value: '' },
    { key: 'ngoToken', value: '' },
    { key: 'adminToken', value: '' },
    { key: 'reviewerToken', value: '' },
    { key: 'disasterId', value: 'dis-hp-floods-2026' },
    { key: 'orgId', value: 'org-himalayan-aid' },
    { key: 'requirementId', value: 'req-kullu-food' },
    { key: 'shiftId', value: 'shift-kullu-food' },
    { key: 'volunteerProfileId', value: 'vol-rohan-himachal' },
    { key: 'credentialId', value: 'cred-vikash-med' },
    { key: 'applicationId', value: '' },
    { key: 'assignmentId', value: '' },
    { key: 'siteChallengeCode', value: '' },
    { key: 'ledgerId', value: '' },
    { key: 'deliveryId', value: '' },
    { key: 'caseId', value: 'case-demo-1' },
    { key: 'matchCandidateId', value: '' },
    { key: 'userId', value: '' },
  ],
  item: [
    {
      name: '0. Health',
      item: [
        makeReq('Health Check', 'GET', '/health', { authVar: null }),
      ],
    },
    {
      name: '1. Auth & Users',
      item: [
        makeReq('Signup (Volunteer / Any Non-Privileged Role)', 'POST', '/api/auth/signup', {
          authVar: null,
          body: {
            email: 'new.volunteer@suraksha.demo',
            password: 'Password123!',
            full_name: 'Karan Negi',
            role: 'VOLUNTEER',
            organization_name: 'Community Volunteer Corps',
            phone: '+91 98160 77889',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) pm.collectionVariables.set("volunteerToken", d.token);',
            'if (d.profile?.id) pm.collectionVariables.set("userId", d.profile.id);',
          ],
        }),
        makeReq('Login (Email + Password)', 'POST', '/api/auth/login', {
          authVar: null,
          body: {
            email: 'volunteer@suraksha.demo',
            password: 'Suraksha2026!',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) {',
            '  pm.collectionVariables.set("token", d.token);',
            '  pm.collectionVariables.set("volunteerToken", d.token);',
            '}',
          ],
        }),
        makeReq('Demo Login - Volunteer (Rohan)', 'POST', '/api/auth/demo-login', {
          authVar: null,
          body: { email: 'volunteer@suraksha.demo' },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) pm.collectionVariables.set("volunteerToken", d.token);',
          ],
        }),
        makeReq('Demo Login - NGO Coordinator', 'POST', '/api/auth/demo-login', {
          authVar: null,
          body: { role: 'NGO' },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) pm.collectionVariables.set("ngoToken", d.token);',
          ],
        }),
        makeReq('Demo Login - ADMIN', 'POST', '/api/auth/demo-login', {
          authVar: null,
          body: { role: 'ADMIN' },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) pm.collectionVariables.set("adminToken", d.token);',
          ],
        }),
        makeReq('Demo Login - REVIEWER', 'POST', '/api/auth/demo-login', {
          authVar: null,
          body: { role: 'REVIEWER' },
          testScript: [
            'const d = pm.response.json();',
            'if (d.token) pm.collectionVariables.set("reviewerToken", d.token);',
          ],
        }),
        makeReq('Get Current User Profile', 'GET', '/api/auth/me', {
          authVar: 'volunteerToken',
        }),
        makeReq('List All Users (ADMIN)', 'GET', '/api/auth/users', {
          authVar: 'adminToken',
        }),
        makeReq('Verify / Approve User Account (ADMIN)', 'PATCH', '/api/auth/users/{{userId}}/verify', {
          authVar: 'adminToken',
          body: {
            verification_status: 'APPROVED',
            reason: 'Identity and role verified by Admin',
          },
        }),
      ],
    },
    {
      name: '2. Disasters & Locations',
      item: [
        makeReq('List Disasters', 'GET', '/api/disasters', { authVar: null }),
        makeReq('Create Disaster (ADMIN)', 'POST', '/api/disasters', {
          authVar: 'adminToken',
          body: {
            code: 'DIS-AS-2026',
            name: 'Assam Brahmaputra Floods',
            category: 'FLOOD_LANDSLIDE',
            state: 'Assam',
            districts: ['Jorhat', 'Dibrugarh', 'Majuli'],
            severity: 'HIGH',
            status: 'ACTIVE',
            summary: 'Monsoon surge across upper Assam river islands.',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.disaster?.id) pm.collectionVariables.set("disasterId", d.disaster.id);',
          ],
        }),
        makeReq('List Locations for Disaster', 'GET', '/api/disasters/{{disasterId}}/locations', {
          authVar: null,
        }),
        makeReq('Add Disaster Location Node', 'POST', '/api/disasters/{{disasterId}}/locations', {
          authVar: 'ngoToken',
          body: {
            name: 'Bhuntar Riverside Camp',
            location_type: 'RELIEF_CAMP',
            city: 'Bhuntar',
            district: 'Kullu',
            state: 'Himachal Pradesh',
            participation_mode: 'FIELD',
            lat: 31.8842,
            lng: 77.1511,
            address_notes: 'Near airport bridge relief staging area',
          },
        }),
      ],
    },
    {
      name: '3. Organizations, Projects, Requirements & Deliveries',
      item: [
        makeReq('List Visible Organizations', 'GET', '/api/organizations', {
          authVar: 'ngoToken',
        }),
        makeReq('Register New NGO (Starts PENDING_REVIEW)', 'POST', '/api/organizations', {
          authVar: 'ngoToken',
          body: {
            name: 'Kullu Mountain Relief Trust',
            registration_number: 'HP-SOC-2026-109',
            org_type: 'NGO',
            city: 'Kullu',
            state: 'Himachal Pradesh',
            contact_email: 'ops@kullurelief.org',
            contact_phone: '+91 98160 55443',
          },
        }),
        makeReq('Admin Verify Organization', 'PATCH', '/api/organizations/{{orgId}}/verify', {
          authVar: 'adminToken',
          body: {
            status: 'VERIFIED',
            notes: 'Registration docs verified.',
          },
        }),
        makeReq('List Scoped Projects for Org', 'GET', '/api/organizations/{{orgId}}/projects', {
          authVar: 'ngoToken',
        }),
        makeReq('Create Relief Project', 'POST', '/api/organizations/{{orgId}}/projects', {
          authVar: 'ngoToken',
          body: {
            disaster_id: '{{disasterId}}',
            location_id: 'site-kullu-camp',
            title: 'Beas Valley Shelter & Medical Kit Project',
            description: 'Refurbish and dispatch emergency flood kits.',
            status: 'ACTIVE',
          },
        }),
        makeReq('List Relief Requirements', 'GET', '/api/organizations/requirements/list?disasterId={{disasterId}}', {
          authVar: null,
          query: [{ key: 'disasterId', value: '{{disasterId}}' }],
        }),
        makeReq('Publish Relief Requirement (Verified NGO)', 'POST', '/api/organizations/{{orgId}}/requirements', {
          authVar: 'ngoToken',
          body: {
            disaster_id: '{{disasterId}}',
            project_id: 'proj-kullu-kitchen',
            location_id: 'site-kullu-camp',
            title: 'Solar Lanterns & Dry Ration Kits',
            category: 'LOGISTICS',
            target_quantity: 100,
            unit: 'kits',
            participation_mode: 'FIELD',
            safety_tier: 'STANDARD',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.requirement?.id) pm.collectionVariables.set("requirementId", d.requirement.id);',
          ],
        }),
        makeReq('Claim Relief Requirement', 'POST', '/api/organizations/{{orgId}}/requirements/{{requirementId}}/claim', {
          authVar: 'ngoToken',
          body: {},
        }),
        makeReq('Update Requirement Progress', 'POST', '/api/organizations/{{orgId}}/requirements/{{requirementId}}/progress', {
          authVar: 'ngoToken',
          body: {
            quantity_delta: 25,
            note: 'Logged batch delivery confirmation',
          },
        }),
        makeReq('Submit Physical Relief Delivery (Idempotent)', 'POST', '/api/organizations/{{orgId}}/deliveries', {
          authVar: 'ngoToken',
          body: {
            requirement_id: '{{requirementId}}',
            item_label: 'Cooked Food & Water Kits',
            quantity: 50,
            unit: 'food packets',
            evidence_reference: 'dispatch-receipt-01.pdf',
            client_event_id: 'deliv-evt-001',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.delivery?.id) pm.collectionVariables.set("deliveryId", d.delivery.id);',
          ],
        }),
        makeReq('List Org Deliveries', 'GET', '/api/organizations/{{orgId}}/deliveries', {
          authVar: 'ngoToken',
        }),
        makeReq('Confirm / Reject Delivery (Independent Supervisor)', 'POST', '/api/organizations/deliveries/{{deliveryId}}/confirm', {
          authVar: 'adminToken',
          body: {
            approved: true,
            notes: 'Physical handover verified',
          },
        }),
      ],
    },
    {
      name: '4. Volunteer Onboarding, Skills & Credentials',
      item: [
        makeReq('Get My Volunteer Profile, Skills & Credentials', 'GET', '/api/volunteers/me', {
          authVar: 'volunteerToken',
        }),
        makeReq('Save / Update Volunteer Onboarding Profile', 'PUT', '/api/volunteers/onboarding', {
          authVar: 'volunteerToken',
          body: {
            full_name: 'Rohan Mehra',
            contact_phone: '+91 98160 12345',
            contact_email: 'volunteer@suraksha.demo',
            city: 'Kullu',
            district: 'Kullu',
            state: 'Himachal Pradesh',
            emergency_contact_name: 'Meena Mehra',
            emergency_contact_phone: '+91 98160 99999',
            languages: ['Hindi', 'English', 'Pahari'],
            experience_summary: '2 years flood relief coordination and logistics.',
            availability_status: 'IMMEDIATE',
            availability_hours_per_week: 32,
            participation_mode: 'FIELD',
            affiliation_type: 'NGO_AFFILIATED',
            affiliated_org_id: '{{orgId}}',
            preferred_activities: ['Food & water distribution', 'Camp logistics'],
            consent_location_checkin: true,
            consent_personal_info_org: true,
            submitForReview: true,
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.profile?.id) pm.collectionVariables.set("volunteerProfileId", d.profile.id);',
          ],
        }),
        makeReq('Declare Volunteer Skill', 'POST', '/api/volunteers/skills', {
          authVar: 'volunteerToken',
          body: {
            skill_name: 'Emergency First Aid',
            category: 'MEDICAL',
            experience_years: 2,
          },
        }),
        makeReq('Submit Credential for Verification', 'POST', '/api/volunteers/credentials', {
          authVar: 'volunteerToken',
          body: {
            credential_title: 'Indian Red Cross First Aid Certificate',
            issuer_name: 'Indian Red Cross Society',
            certificate_number: 'IRC-HP-2025-991',
            evidence_reference: 'redcross-cert.pdf',
            issued_at: '2025-03-10',
            expires_at: '2028-03-10',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.credential?.id) pm.collectionVariables.set("credentialId", d.credential.id);',
          ],
        }),
        makeReq('Discover Volunteer Opportunities', 'GET', '/api/volunteers/opportunities?mode=FIELD&city=Kullu', {
          authVar: 'volunteerToken',
          query: [
            { key: 'mode', value: 'FIELD' },
            { key: 'city', value: 'Kullu' },
          ],
        }),
        makeReq('List Consented Volunteers (NGO / ADMIN)', 'GET', '/api/volunteers', {
          authVar: 'ngoToken',
        }),
        makeReq('Admin Verify Volunteer Profile', 'PATCH', '/api/volunteers/{{volunteerProfileId}}/verify', {
          authVar: 'adminToken',
          body: {
            status: 'VERIFIED',
            notes: 'Verified Aadhaar and local chapter reference.',
          },
        }),
        makeReq('Review Volunteer Credential (NGO / ADMIN)', 'PATCH', '/api/volunteers/credentials/{{credentialId}}/review', {
          authVar: 'ngoToken',
          body: {
            status: 'VERIFIED',
            notes: 'Certificate number matched issuer roster.',
          },
        }),
      ],
    },
    {
      name: '5. Missions (Shifts), Interest Applications & Assignments',
      item: [
        makeReq('List NGO Missions / Shifts (Volunteer Feed)', 'GET', '/api/shifts', {
          authVar: 'volunteerToken',
        }),
        makeReq('Create Mission / Shift (Verified NGO)', 'POST', '/api/shifts', {
          authVar: 'ngoToken',
          body: {
            disaster_id: '{{disasterId}}',
            organization_id: '{{orgId}}',
            project_id: 'proj-kullu-kitchen',
            location_id: 'site-kullu-camp',
            site_name: 'Kullu Valley Primary Relief Shelter',
            site_city: 'Kullu',
            site_state: 'Himachal Pradesh',
            site_lat: 31.9579,
            site_lng: 77.1095,
            title: 'Kullu Riverbank Kit Refurbishment Shift',
            description: 'Inspect, sanitize, and pack flood-relief kits for affected families.',
            participation_mode: 'FIELD',
            affiliation_policy: 'ANY_VERIFIED',
            required_skill_category: 'LOGISTICS',
            safety_tier: 'STANDARD',
            min_hours_required: 2,
            max_capacity: 5,
            service_radius_km: 50,
            stipend_inr: 800,
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.shift?.id) pm.collectionVariables.set("shiftId", d.shift.id);',
          ],
        }),
        makeReq('Get Ranked Volunteer Shortlist for Shift (NGO)', 'GET', '/api/shifts/{{shiftId}}/shortlist', {
          authVar: 'ngoToken',
        }),
        makeReq('Volunteer Expresses Interest / Apply to Mission', 'POST', '/api/shifts/{{shiftId}}/apply', {
          authVar: 'volunteerToken',
          body: {
            application_note: 'Available immediately in Kullu with logistics experience.',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.application?.id) pm.collectionVariables.set("applicationId", d.application.id);',
          ],
        }),
        makeReq('NGO Views Incoming Mission Applications', 'GET', '/api/shifts/applications/org/{{orgId}}', {
          authVar: 'ngoToken',
        }),
        makeReq('NGO Admin Accepts Application (Creates OFFERED Assignment)', 'POST', '/api/shifts/applications/{{applicationId}}/review', {
          authVar: 'ngoToken',
          body: {
            decision: 'APPROVED',
            reason: 'Verified skills and within site radius.',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.assignment?.id) pm.collectionVariables.set("assignmentId", d.assignment.id);',
          ],
        }),
        makeReq('NGO Directly Offers Assignment to Volunteer', 'POST', '/api/shifts/{{shiftId}}/offer', {
          authVar: 'ngoToken',
          body: {
            volunteer_profile_id: '{{volunteerProfileId}}',
          },
        }),
        makeReq('Volunteer Views My Applications & Assignments', 'GET', '/api/shifts/assignments/my', {
          authVar: 'volunteerToken',
        }),
        makeReq('Volunteer Accepts / Declines Mission Offer', 'POST', '/api/shifts/assignments/{{assignmentId}}/respond', {
          authVar: 'volunteerToken',
          body: {
            decision: 'ACCEPTED',
          },
        }),
      ],
    },
    {
      name: '6. GPS Check-In/Out, Offline Sync & Payouts',
      item: [
        makeReq('NGO Issues Site Verification Code (SRK-XXXX)', 'POST', '/api/attendance/challenges', {
          authVar: 'ngoToken',
          body: {
            shift_id: '{{shiftId}}',
            ttl_minutes: 180,
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.challenge?.code) pm.collectionVariables.set("siteChallengeCode", d.challenge.code);',
          ],
        }),
        makeReq('List Active Site Challenges for Org', 'GET', '/api/attendance/challenges/org/{{orgId}}', {
          authVar: 'ngoToken',
        }),
        makeReq('Volunteer Check-In with Latitude & Longitude', 'POST', '/api/attendance/events', {
          authVar: 'volunteerToken',
          body: {
            assignment_id: '{{assignmentId}}',
            event_type: 'CHECK_IN',
            client_event_id: 'chk-in-postman-001',
            site_challenge_code: '{{siteChallengeCode}}',
            latitude: 31.9581,
            longitude: 77.1098,
            accuracy_meters: 15,
            location_note: 'ANDROID_GPS',
            device_recorded_at: '2026-08-15T09:00:00.000Z',
          },
        }),
        makeReq('Volunteer Check-Out with Latitude & Longitude', 'POST', '/api/attendance/events', {
          authVar: 'volunteerToken',
          body: {
            assignment_id: '{{assignmentId}}',
            event_type: 'CHECK_OUT',
            client_event_id: 'chk-out-postman-001',
            site_challenge_code: '{{siteChallengeCode}}',
            latitude: 31.958,
            longitude: 77.1096,
            accuracy_meters: 14,
            location_note: 'ANDROID_GPS',
            device_recorded_at: '2026-08-15T11:30:00.000Z',
          },
        }),
        makeReq('Flush Offline Attendance Drafts (Batch)', 'POST', '/api/attendance/flush-offline', {
          authVar: 'volunteerToken',
          body: {
            drafts: [
              {
                assignment_id: '{{assignmentId}}',
                event_type: 'CHECK_IN',
                client_event_id: 'chk-in-postman-001',
                latitude: 31.9581,
                longitude: 77.1098,
                accuracy_meters: 18,
                device_recorded_at: '2026-08-15T09:00:00.000Z',
              },
            ],
          },
        }),
        makeReq('Get Volunteer Verified Hours & Payout Summary', 'GET', '/api/attendance/my-summary', {
          authVar: 'volunteerToken',
        }),
        makeReq('Get Attendance Events for Assignment', 'GET', '/api/attendance/assignment/{{assignmentId}}', {
          authVar: 'volunteerToken',
        }),
        makeReq('NGO Supervisor Attendance Review Queue', 'GET', '/api/attendance/org/{{orgId}}/queue', {
          authVar: 'ngoToken',
        }),
        makeReq('NGO Supervisor Approves Hours & Credits Payout', 'POST', '/api/attendance/assignment/{{assignmentId}}/review', {
          authVar: 'ngoToken',
          body: {
            approved: true,
            notes: 'On-site check-in/out verified within geofence.',
            payout_amount_inr: 750,
            mark_paid: false,
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.ledgerEntry?.id) pm.collectionVariables.set("ledgerId", d.ledgerEntry.id);',
          ],
        }),
        makeReq('NGO / Admin Releases Volunteer Payout (Mark PAID)', 'POST', '/api/attendance/payouts/{{ledgerId}}/pay', {
          authVar: 'ngoToken',
          body: {
            payout_reference: 'UPI-2026-998877',
          },
        }),
      ],
    },
    {
      name: '7. Missing / Found Cases, Matching & Verification',
      item: [
        makeReq('List Cases (RBAC Masked)', 'GET', '/api/cases', {
          authVar: 'volunteerToken',
        }),
        makeReq('Get Case Detail + Timeline', 'GET', '/api/cases/{{caseId}}', {
          authVar: 'reviewerToken',
        }),
        makeReq('Create Case with Report (Found / Missing)', 'POST', '/api/cases', {
          authVar: 'volunteerToken',
          body: {
            p_case_type: 'FOUND',
            p_source_type: 'VOLUNTEER',
            p_comm_status: 'CANNOT_COMMUNICATE',
            p_found_location: 'Kullu Valley Primary Relief Shelter',
            p_disaster_id: '{{disasterId}}',
            p_disaster_location_id: 'site-kullu-camp',
            p_photo_consent_granted: true,
            p_client_event_id: 'case-evt-001',
            p_full_name: 'Unidentified Child',
            p_approximate_age: 9,
            p_gender: 'Male',
            p_clothing: 'Red collared polo t-shirt, dark shorts',
            p_identifying_clue: 'Left forearm surgical scar',
            p_report_notes: 'Found safe near riverside camp.',
          },
          testScript: [
            'const d = pm.response.json();',
            'if (d.caseId) pm.collectionVariables.set("caseId", d.caseId);',
          ],
        }),
        makeReq('Compute Match Candidates for Case', 'POST', '/api/cases/{{caseId}}/matches', {
          authVar: 'reviewerToken',
          body: {},
          testScript: [
            'const d = pm.response.json();',
            'if (d.candidates?.length) pm.collectionVariables.set("matchCandidateId", d.candidates[0].id);',
          ],
        }),
        makeReq('Get Pending Reviews Queue (REVIEWER / ADMIN)', 'GET', '/api/cases/reviews/pending', {
          authVar: 'reviewerToken',
        }),
        makeReq('Verify Match Candidate (Minor Safeguard Check)', 'POST', '/api/cases/matches/verify', {
          authVar: 'reviewerToken',
          body: {
            match_candidate_id: '{{matchCandidateId}}',
            action: 'VERIFIED',
            reason: 'Forensic scars and guardian Aadhaar verified.',
            guardian_id_verified: true,
          },
        }),
      ],
    },
    {
      name: '8. CSR Impact, Command Center & Audit Logs',
      item: [
        makeReq('CSR Impact & Verified Evidence Receipts', 'GET', '/api/governance/csr/impact', {
          authVar: 'adminToken',
        }),
        makeReq('Command Center Rollup Summary', 'GET', '/api/governance/command/summary', {
          authVar: 'adminToken',
        }),
        makeReq('Admin Audit Logs', 'GET', '/api/governance/audit-logs', {
          authVar: 'adminToken',
        }),
        makeReq('Integration Provenance Events', 'GET', '/api/governance/integration-events', {
          authVar: 'adminToken',
        }),
      ],
    },
  ],
};

const outDir = path.resolve(__dirname, '../../postman');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Suraksha.postman_collection.json');
fs.writeFileSync(outFile, JSON.stringify(collection, null, 2));
console.log('Generated Postman collection:', outFile);
