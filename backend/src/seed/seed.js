import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { AttendanceEvent, ServiceLedger, SiteChallenge } from '../models/Attendance.js';
import {
  Case,
  MatchCandidate,
  Media,
  PersonAttributes,
  Report,
  StatusHistory,
  VerificationAction,
} from '../models/Case.js';
import { Disaster, DisasterLocation } from '../models/Disaster.js';
import { AuditLog, CsrAllocation, IntegrationEvent } from '../models/Governance.js';
import { Shift, VolunteerApplication, VolunteerAssignment } from '../models/Mission.js';
import {
  Organization,
  OrganizationMembership,
  ReliefDelivery,
  ReliefProject,
  ReliefRequirement,
  ReliefUpdate,
} from '../models/Organization.js';
import { User } from '../models/User.js';
import {
  VolunteerCredential,
  VolunteerProfile,
  VolunteerSkill,
} from '../models/Volunteer.js';

dotenv.config();

const BASE_TIME = '2026-08-14T09:00:00.000Z';

export async function seedDatabase({ reset = true } = {}) {
  if (!reset) {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      return { seeded: false };
    }
  } else {
    await Promise.all([
      User.deleteMany({}),
      Disaster.deleteMany({}),
      DisasterLocation.deleteMany({}),
      Organization.deleteMany({}),
      OrganizationMembership.deleteMany({}),
      ReliefProject.deleteMany({}),
      ReliefRequirement.deleteMany({}),
      ReliefUpdate.deleteMany({}),
      ReliefDelivery.deleteMany({}),
      VolunteerProfile.deleteMany({}),
      VolunteerSkill.deleteMany({}),
      VolunteerCredential.deleteMany({}),
      Shift.deleteMany({}),
      VolunteerApplication.deleteMany({}),
      VolunteerAssignment.deleteMany({}),
      SiteChallenge.deleteMany({}),
      AttendanceEvent.deleteMany({}),
      ServiceLedger.deleteMany({}),
      Case.deleteMany({}),
      Report.deleteMany({}),
      PersonAttributes.deleteMany({}),
      Media.deleteMany({}),
      MatchCandidate.deleteMany({}),
      VerificationAction.deleteMany({}),
      StatusHistory.deleteMany({}),
      CsrAllocation.deleteMany({}),
      AuditLog.deleteMany({}),
      IntegrationEvent.deleteMany({}),
    ]);
  }

  const demoPassHash = await bcrypt.hash('Suraksha2026!', 10);

  await User.insertMany([
    {
      id: 'demo-ngo-id',
      email: 'ngo@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Rajesh Verma',
      role: 'NGO',
      organization_name: 'Red Cross Society / Himalayan Relief Alliance',
      verification_status: 'APPROVED',
      phone: '+91 98100 00002',
      is_demo: true,
    },
    {
      id: 'demo-hospital-id',
      email: 'hospital@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Dr. Sunita Patel',
      role: 'HOSPITAL',
      organization_name: 'Central Trauma Hospital',
      verification_status: 'APPROVED',
      phone: '+91 98122 33445',
      is_demo: true,
    },
    {
      id: 'demo-reviewer-id',
      email: 'reviewer@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Kavita Nair',
      role: 'REVIEWER',
      organization_name: 'Disaster Coordination Cell',
      verification_status: 'APPROVED',
      phone: '+91 98133 44556',
      is_demo: true,
    },
    {
      id: 'demo-admin-id',
      email: 'admin@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'System Administrator',
      role: 'ADMIN',
      organization_name: 'Suraksha HQ Command',
      verification_status: 'APPROVED',
      phone: '+91 98144 55667',
      is_demo: true,
    },
    {
      id: 'demo-volunteer-id',
      email: 'volunteer@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Rohan Mehra',
      role: 'VOLUNTEER',
      organization_name: 'Community Volunteer Corps',
      verification_status: 'APPROVED',
      phone: '+91 98160 12345',
      is_demo: true,
    },
    {
      id: 'demo-ananya-id',
      email: 'ananya.jaipur@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Ananya Rathore',
      role: 'VOLUNTEER',
      organization_name: 'Independent Volunteer',
      verification_status: 'APPROVED',
      phone: '+91 98290 54321',
      is_demo: true,
    },
    {
      id: 'demo-vikash-id',
      email: 'vikash.mandi@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Vikash Verma',
      role: 'VOLUNTEER',
      organization_name: 'Independent Volunteer',
      verification_status: 'APPROVED',
      phone: '+91 98050 22334',
      is_demo: true,
    },
    {
      id: 'demo-csr-id',
      email: 'csr@suraksha.demo',
      password_hash: demoPassHash,
      full_name: 'Himalayan Stewardship CSR Trust',
      role: 'CSR',
      organization_name: 'Himalayan Stewardship CSR Trust',
      verification_status: 'APPROVED',
      phone: '+91 98155 66778',
      is_demo: true,
    },
  ]);

  await Disaster.insertMany([
    {
      id: 'dis-hp-floods-2026',
      code: 'DIS-HP-2026',
      name: 'Himachal Pradesh Monsoon Floods',
      category: 'FLOOD_LANDSLIDE',
      state: 'Himachal Pradesh',
      districts: ['Kullu', 'Mandi', 'Shimla', 'Kinnaur'],
      severity: 'HIGH',
      status: 'ACTIVE',
      summary:
        'Severe flash floods and road washouts across Beas and Sutlej valleys displacing families across highland and riverside settlements.',
      started_at: '2026-08-14',
      created_by: 'demo-admin-id',
      isSimulationBaseline: true,
    },
    {
      id: 'dis-uk-watershed-2026',
      code: 'DIS-UK-2026',
      name: 'Uttarakhand Valley Landslide Watch',
      category: 'FLOOD_LANDSLIDE',
      state: 'Uttarakhand',
      districts: ['Nainital', 'Chamoli', 'Rudraprayag'],
      severity: 'MODERATE',
      status: 'STABILIZING',
      summary:
        'Localized slope instability and highway blockages requiring shelter monitoring, hospital transfers, and family helpline desk coverage.',
      started_at: '2026-08-10',
      created_by: 'demo-admin-id',
      isSimulationBaseline: true,
    },
  ]);

  await DisasterLocation.insertMany([
    {
      id: 'site-kullu-camp',
      disaster_id: 'dis-hp-floods-2026',
      name: 'Kullu Valley Primary Relief Shelter',
      location_type: 'RELIEF_CAMP',
      city: 'Kullu',
      district: 'Kullu',
      state: 'Himachal Pradesh',
      participation_mode: 'FIELD',
      lat: 31.9579,
      lng: 77.1095,
      address_notes:
        'Primary arrival camp for displaced riverside families and unaccompanied survivor registration.',
      is_active: true,
      created_by: 'demo-admin-id',
    },
    {
      id: 'site-mandi-hospital',
      disaster_id: 'dis-hp-floods-2026',
      name: 'Mandi Zonal Trauma & Triage Center',
      location_type: 'HOSPITAL',
      city: 'Mandi',
      district: 'Mandi',
      state: 'Himachal Pradesh',
      participation_mode: 'FIELD',
      lat: 31.7087,
      lng: 76.9318,
      address_notes: 'Handles critical trauma transfers and non-verbal patient identification logging.',
      is_active: true,
      created_by: 'demo-admin-id',
    },
    {
      id: 'site-shimla-hub',
      disaster_id: 'dis-hp-floods-2026',
      name: 'Shimla State Supply & Logistics Node',
      location_type: 'SUPPLY_HUB',
      city: 'Shimla',
      district: 'Shimla',
      state: 'Himachal Pradesh',
      participation_mode: 'FIELD',
      lat: 31.1048,
      lng: 77.1734,
      address_notes:
        'Staging point for blankets, drinking water cartons, and district transport convoys.',
      is_active: true,
      created_by: 'demo-admin-id',
    },
    {
      id: 'site-jaipur-desk',
      disaster_id: 'dis-hp-floods-2026',
      name: 'Jaipur City Family Assistance & Dispatch Desk',
      location_type: 'CITY_DESK',
      city: 'Jaipur',
      district: 'Jaipur',
      state: 'Rajasthan',
      participation_mode: 'REMOTE_CITY',
      lat: 26.9124,
      lng: 75.7873,
      address_notes:
        'City-based volunteers help out-of-state relatives file missing-person reports and supply leads.',
      is_active: true,
      created_by: 'demo-admin-id',
    },
  ]);

  await Organization.insertMany([
    {
      id: 'org-himalayan-aid',
      name: 'Red Cross Society / Himalayan Relief Alliance',
      registration_number: 'NGO-HP-2019-4412',
      org_type: 'NGO',
      state: 'Himachal Pradesh',
      city: 'Kullu',
      contact_email: 'ops@himalayan-relief.demo',
      contact_phone: '+91 98100 00002',
      verification_status: 'VERIFIED',
      verified_by: 'demo-admin-id',
      verified_at: BASE_TIME,
      verification_notes: 'Baseline verified humanitarian partner for scenario operations.',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'org-seva-jaipur',
      name: 'Jaipur Citizen Relief Foundation',
      registration_number: 'NGO-RJ-2023-8820',
      org_type: 'NGO',
      state: 'Rajasthan',
      city: 'Jaipur',
      contact_email: 'desk@jaipur-seva.demo',
      contact_phone: '+91 98290 11223',
      verification_status: 'PENDING_REVIEW',
      created_by: 'demo-volunteer-id',
    },
  ]);

  await OrganizationMembership.insertMany([
    {
      id: 'mem-1',
      organization_id: 'org-himalayan-aid',
      profile_id: 'demo-ngo-id',
      member_role: 'ORG_ADMIN',
      status: 'ACTIVE',
      granted_by: 'demo-admin-id',
    },
    {
      id: 'mem-3',
      organization_id: 'org-seva-jaipur',
      profile_id: 'demo-volunteer-id',
      member_role: 'ORG_ADMIN',
      status: 'ACTIVE',
      granted_by: 'demo-volunteer-id',
    },
  ]);

  await ReliefProject.insertMany([
    {
      id: 'proj-kullu-kitchen',
      disaster_id: 'dis-hp-floods-2026',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-kullu-camp',
      title: 'Kullu Valley Food & Shelter Operations',
      description: 'Daily cooked meals, bottled drinking water, and shelter registration desk.',
      is_general_humanitarian: false,
      status: 'ACTIVE',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'proj-himalayan-internal-draft',
      disaster_id: 'dis-hp-floods-2026',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-shimla-hub',
      title: 'Confidential Cold-Weather Medical Cache Allocation',
      description:
        'Internal pre-positioning plan visible strictly to Himalayan Relief Alliance members and ADMIN.',
      is_general_humanitarian: false,
      status: 'DRAFT',
      created_by: 'demo-ngo-id',
    },
  ]);

  await ReliefRequirement.insertMany([
    {
      id: 'req-mandi-medical',
      disaster_id: 'dis-hp-floods-2026',
      project_id: 'proj-kullu-kitchen',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-mandi-hospital',
      title: 'Certified Emergency First-Aid & Triage Support',
      category: 'MEDICAL',
      target_quantity: 6,
      unit: 'verified medical volunteers',
      fulfilled_quantity: 1,
      required_verified_skill: 'Verified Medical / First-Aid Credential',
      safety_tier: 'QUALIFIED_ONLY',
      participation_mode: 'FIELD',
      status: 'OPEN',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'req-kullu-food',
      disaster_id: 'dis-hp-floods-2026',
      project_id: 'proj-kullu-kitchen',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-kullu-camp',
      title: 'Food Packet & Clean Water Distribution Shift',
      category: 'FOOD_WATER',
      target_quantity: 500,
      unit: 'food packets',
      fulfilled_quantity: 120,
      safety_tier: 'STANDARD',
      participation_mode: 'FIELD',
      status: 'PARTIAL',
      claimed_by_org_id: 'org-himalayan-aid',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'req-jaipur-family-desk',
      disaster_id: 'dis-hp-floods-2026',
      project_id: 'proj-kullu-kitchen',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-jaipur-desk',
      title: 'Bilingual Missing-Person Intake & Family Help Desk',
      category: 'MISSING_DESK',
      target_quantity: 8,
      unit: 'city desk volunteers',
      fulfilled_quantity: 0,
      safety_tier: 'STANDARD',
      participation_mode: 'CITY_REMOTE',
      status: 'OPEN',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'req-shimla-kits',
      disaster_id: 'dis-hp-floods-2026',
      project_id: 'proj-kullu-kitchen',
      organization_id: 'org-himalayan-aid',
      location_id: 'site-shimla-hub',
      title: 'Blanket & Dry Ration Shelter Kits',
      category: 'LOGISTICS',
      target_quantity: 200,
      unit: 'shelter kits',
      fulfilled_quantity: 75,
      safety_tier: 'STANDARD',
      participation_mode: 'FIELD',
      status: 'PARTIAL',
      claimed_by_org_id: 'org-himalayan-aid',
      created_by: 'demo-ngo-id',
    },
  ]);

  await VolunteerProfile.insertMany([
    {
      id: 'vol-rohan-himachal',
      profile_id: 'demo-volunteer-id',
      full_name: 'Rohan Mehra',
      contact_phone: '+91 98160 12345',
      contact_email: 'volunteer@suraksha.demo',
      city: 'Kullu',
      district: 'Kullu',
      state: 'Himachal Pradesh',
      emergency_contact_name: 'Meena Mehra',
      emergency_contact_phone: '+91 98160 99999',
      languages: ['Hindi', 'English', 'Pahari'],
      experience_summary: '2 years community flood relief coordination and shelter kit distribution.',
      availability_status: 'IMMEDIATE',
      availability_hours_per_week: 32,
      participation_mode: 'FIELD',
      affiliation_type: 'NGO_AFFILIATED',
      affiliated_org_id: 'org-himalayan-aid',
      preferred_activities: [
        'Food & water distribution',
        'Relief camp management',
        'Survivor documentation',
      ],
      verification_status: 'VERIFIED',
      verified_by: 'demo-admin-id',
      verified_at: BASE_TIME,
      verification_notes: 'Identity & NGO endorsement verified for field support.',
      consent_location_checkin: true,
      consent_personal_info_org: true,
    },
    {
      id: 'vol-ananya-jaipur',
      profile_id: 'demo-ananya-id',
      full_name: 'Ananya Rathore',
      contact_phone: '+91 98290 54321',
      contact_email: 'ananya.jaipur@suraksha.demo',
      city: 'Jaipur',
      district: 'Jaipur',
      state: 'Rajasthan',
      emergency_contact_name: 'Devendra Rathore',
      emergency_contact_phone: '+91 98290 11111',
      languages: ['Hindi', 'English'],
      experience_summary:
        'Bilingual family helpline volunteer supporting disaster intake remotely from Jaipur.',
      availability_status: 'WEEKDAYS',
      availability_hours_per_week: 16,
      participation_mode: 'CITY_REMOTE',
      affiliation_type: 'INDEPENDENT',
      affiliated_org_id: null,
      preferred_activities: ['Missing-person assistance', 'Family communication'],
      verification_status: 'VERIFIED',
      verified_by: 'demo-admin-id',
      verified_at: BASE_TIME,
      verification_notes: 'Independent city-desk volunteer identity checked.',
      consent_location_checkin: false,
      consent_personal_info_org: false,
    },
    {
      id: 'vol-vikash-mandi',
      profile_id: 'demo-vikash-id',
      full_name: 'Vikash Verma',
      contact_phone: '+91 98050 22334',
      contact_email: 'vikash.mandi@suraksha.demo',
      city: 'Mandi',
      district: 'Mandi',
      state: 'Himachal Pradesh',
      emergency_contact_name: 'Harish Verma',
      emergency_contact_phone: '+91 98050 88990',
      languages: ['Hindi'],
      experience_summary: 'Self-declared neighborhood first-aid helper awaiting credential inspection.',
      availability_status: 'IMMEDIATE',
      availability_hours_per_week: 24,
      participation_mode: 'FIELD',
      affiliation_type: 'INDEPENDENT',
      affiliated_org_id: null,
      preferred_activities: ['Medical assistance', 'Supply transport'],
      verification_status: 'PENDING_REVIEW',
      consent_location_checkin: true,
      consent_personal_info_org: false,
    },
  ]);

  await VolunteerSkill.insertMany([
    {
      id: 'sk-rohan-logistics',
      volunteer_profile_id: 'vol-rohan-himachal',
      skill_name: 'Relief Camp Logistics & Inventory',
      category: 'LOGISTICS',
      experience_years: 2,
      is_hazardous_skill: false,
    },
    {
      id: 'sk-ananya-intake',
      volunteer_profile_id: 'vol-ananya-jaipur',
      skill_name: 'Bilingual Family Intake & Communication',
      category: 'FAMILY_DESK',
      experience_years: 1,
      is_hazardous_skill: false,
    },
    {
      id: 'sk-vikash-firstaid',
      volunteer_profile_id: 'vol-vikash-mandi',
      skill_name: 'Trauma First Aid (Self-Declared)',
      category: 'MEDICAL',
      experience_years: 1,
      is_hazardous_skill: true,
    },
  ]);

  await VolunteerCredential.insertMany([
    {
      id: 'cred-rohan-camp',
      volunteer_profile_id: 'vol-rohan-himachal',
      skill_id: 'sk-rohan-logistics',
      credential_title: 'NDMA Community Relief Camp Volunteer Certificate',
      issuer_name: 'Himachal SDMA',
      certificate_number: 'HP-SDMA-2025-118',
      evidence_reference: 'sdma-cert-rohan.pdf',
      issued_at: '2025-05-10',
      expires_at: '2027-05-10',
      status: 'VERIFIED',
      verified_by: 'demo-admin-id',
      verified_at: BASE_TIME,
      review_notes: 'Verified with SDMA registry roster.',
    },
    {
      id: 'cred-vikash-med',
      volunteer_profile_id: 'vol-vikash-mandi',
      skill_id: 'sk-vikash-firstaid',
      credential_title: 'Basic First-Aid Workshop Card',
      issuer_name: 'Local Club Mandi',
      evidence_reference: 'uploaded-card-scan.jpg',
      issued_at: '2024-02-01',
      expires_at: '2027-02-01',
      status: 'PENDING_REVIEW',
      review_notes: 'Awaiting medical coordinator review; not cleared for medical triage.',
    },
  ]);

  await Shift.insertMany([
    {
      id: 'shift-mandi-medical',
      disaster_id: 'dis-hp-floods-2026',
      disaster_name: 'Himachal Pradesh Monsoon Floods',
      organization_id: 'org-himalayan-aid',
      organization_name: 'Red Cross Society / Himalayan Relief Alliance',
      project_id: 'proj-kullu-kitchen',
      requirement_id: 'req-mandi-medical',
      location_id: 'site-mandi-hospital',
      site_name: 'Mandi Zonal Trauma & Triage Center',
      site_city: 'Mandi',
      site_state: 'Himachal Pradesh',
      site_lat: 31.7087,
      site_lng: 76.9318,
      title: 'Mandi Hospital Emergency Triage Shift',
      description: 'Support clinical triage desk and wound care beside Mandi Trauma doctors.',
      participation_mode: 'FIELD',
      affiliation_policy: 'ANY_VERIFIED',
      required_skill_category: 'MEDICAL',
      required_credential_keyword: 'first|aid|medical|trauma|nurse|doctor|paramedic',
      safety_tier: 'QUALIFIED_ONLY',
      min_hours_required: 4,
      starts_at: '2026-08-15T09:00:00.000Z',
      ends_at: '2026-08-15T15:00:00.000Z',
      max_capacity: 2,
      assigned_count: 0,
      service_radius_km: 50,
      stipend_inr: 1200,
      status: 'OPEN',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'shift-kullu-food',
      disaster_id: 'dis-hp-floods-2026',
      disaster_name: 'Himachal Pradesh Monsoon Floods',
      organization_id: 'org-himalayan-aid',
      organization_name: 'Red Cross Society / Himalayan Relief Alliance',
      project_id: 'proj-kullu-kitchen',
      requirement_id: 'req-kullu-food',
      location_id: 'site-kullu-camp',
      site_name: 'Kullu Valley Primary Relief Shelter',
      site_city: 'Kullu',
      site_state: 'Himachal Pradesh',
      site_lat: 31.9579,
      site_lng: 77.1095,
      title: 'Kullu Camp Food & Drinking Water Dispatch',
      description: 'Distribute 500 clean meal and drinking water kits to evacuated families.',
      participation_mode: 'FIELD',
      affiliation_policy: 'ANY_VERIFIED',
      required_skill_category: 'LOGISTICS',
      safety_tier: 'STANDARD',
      min_hours_required: 4,
      starts_at: '2026-08-15T08:00:00.000Z',
      ends_at: '2026-08-15T14:00:00.000Z',
      max_capacity: 5,
      assigned_count: 0,
      service_radius_km: 60,
      stipend_inr: 750,
      status: 'OPEN',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'shift-jaipur-desk',
      disaster_id: 'dis-hp-floods-2026',
      disaster_name: 'Himachal Pradesh Monsoon Floods',
      organization_id: 'org-himalayan-aid',
      organization_name: 'Red Cross Society / Himalayan Relief Alliance',
      project_id: 'proj-kullu-kitchen',
      requirement_id: 'req-jaipur-family-desk',
      location_id: 'site-jaipur-desk',
      site_name: 'Jaipur City Family Assistance & Dispatch Desk',
      site_city: 'Jaipur',
      site_state: 'Rajasthan',
      site_lat: 26.9124,
      site_lng: 75.7873,
      title: 'Jaipur Remote Missing-Person Intake Desk',
      description:
        'Assist families in Jaipur filing Hindi/English missing reports for relatives in Himachal.',
      participation_mode: 'CITY_REMOTE',
      affiliation_policy: 'ANY_VERIFIED',
      required_skill_category: 'FAMILY_DESK',
      safety_tier: 'STANDARD',
      min_hours_required: 4,
      starts_at: '2026-08-15T10:00:00.000Z',
      ends_at: '2026-08-15T16:00:00.000Z',
      max_capacity: 4,
      assigned_count: 0,
      service_radius_km: 100,
      stipend_inr: 600,
      status: 'OPEN',
      created_by: 'demo-ngo-id',
    },
  ]);

  await CsrAllocation.insertMany([
    {
      id: 'alloc-hp-kullu-csr',
      sponsor_name: 'Himalayan Stewardship CSR Trust (Baseline)',
      sponsor_profile_id: 'demo-csr-id',
      project_id: 'proj-kullu-kitchen',
      organization_id: 'org-himalayan-aid',
      disaster_id: 'dis-hp-floods-2026',
      reporting_period: 'Q3 2026',
      committed_scope_note: 'Kullu Valley emergency food kitchen & hydration support.',
      created_by: 'demo-admin-id',
    },
  ]);

  await Case.insertMany([
    {
      id: 'case-demo-1',
      case_uid: 'SURAKSHA-2026-081',
      case_type: 'MISSING',
      status: 'POSSIBLE_MATCH',
      created_by: 'demo-ananya-id',
    },
    {
      id: 'case-demo-2',
      case_uid: 'SURAKSHA-2026-094',
      case_type: 'FOUND',
      status: 'POSSIBLE_MATCH',
      created_by: 'demo-ngo-id',
    },
    {
      id: 'case-demo-4',
      case_uid: 'SURAKSHA-2026-102',
      case_type: 'FOUND',
      status: 'SEARCHING',
      created_by: 'demo-hospital-id',
    },
  ]);

  await Report.insertMany([
    {
      id: 'rep-demo-1',
      case_id: 'case-demo-1',
      reporter_id: 'demo-ananya-id',
      source_type: 'VOLUNTEER',
      volunteer_profile_id: 'vol-ananya-jaipur',
      comm_status: 'CAN_COMMUNICATE',
      report_notes: 'Separated during sudden flash flood near riverside market.',
      found_location: 'Alaknanda Riverside Market, Sector 4',
      disaster_id: 'dis-hp-floods-2026',
      photo_consent_granted: true,
      family_consent_recorded: true,
    },
    {
      id: 'rep-demo-2',
      case_id: 'case-demo-2',
      reporter_id: 'demo-ngo-id',
      source_type: 'NGO',
      comm_status: 'CANNOT_COMMUNICATE',
      report_notes: 'Child in acute psychological shock, rescued from rooftop near market perimeter.',
      found_location: 'Camp Relief Zone 2 (NDRF Intake)',
      referral_info: 'Evacuated by Himalayan Relief Alliance field team',
      disaster_id: 'dis-hp-floods-2026',
      photo_consent_granted: true,
    },
    {
      id: 'rep-demo-4',
      case_id: 'case-demo-4',
      reporter_id: 'demo-hospital-id',
      source_type: 'HOSPITAL',
      comm_status: 'CANNOT_COMMUNICATE',
      report_notes: 'Admitted via NDRF ambulance from Sector 9 bridge collapse. Unconscious on arrival.',
      found_location: 'Central Trauma Hospital (Emergency Ward, Bed 14)',
      referral_info: 'Ambulance #NDRF-07',
      disaster_id: 'dis-hp-floods-2026',
      photo_consent_granted: true,
    },
  ]);

  await PersonAttributes.insertMany([
    {
      id: 'attr-demo-1',
      report_id: 'rep-demo-1',
      full_name: 'Aarav Sharma',
      alternative_names: 'Guddu',
      age: 9,
      approximate_age: 9,
      gender: 'Male',
      blood_group: 'B+',
      height_cm: 128,
      weight_kg: 27,
      scars: 'Prominent 2-inch surgical scar on left forearm from childhood fracture',
      clothing: 'Bright red collared polo t-shirt with navy stripes, blue denim shorts',
      accessories: 'Black sacred thread (dhaga) on right wrist with silver charm',
      identifying_clue: 'Surgical scar on left forearm and black thread with silver charm on right wrist',
    },
    {
      id: 'attr-demo-2',
      report_id: 'rep-demo-2',
      full_name: 'Unidentified Minor',
      approximate_age: 9,
      gender: 'Male',
      blood_group: 'B+',
      height_cm: 130,
      weight_kg: 26,
      scars: 'Noticeable surgical scar across left forearm',
      clothing: 'Red collared polo shirt (soiled), dark shorts',
      accessories: 'Black thread on right wrist with metallic charm',
      identifying_clue: 'Left forearm surgical scar; black wrist thread with charm',
      condition_status: 'Stable, minor abrasions, non-verbal due to trauma shock',
    },
    {
      id: 'attr-demo-4',
      report_id: 'rep-demo-4',
      full_name: 'Unknown Adult Male',
      approximate_age: 40,
      gender: 'Male',
      blood_group: 'A+',
      height_cm: 172,
      weight_kg: 70,
      scars: 'Old appendectomy scar',
      tattoos: 'Om tattoo on inner right wrist',
      clothing: 'Torn grey athletic hoodie, black track pants',
      accessories: 'Silver ring on left ring finger',
      identifying_clue: 'Om tattoo on inner right wrist, Casio watch',
      condition_status: 'Moderate head concussion, receiving IV fluids, responsive to tactile stimuli',
    },
  ]);

  const makePortraitSvg = (initials, bgHex, shirtHex, hairHex) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="18" fill="${bgHex}"/><path d="M28 160c8-34 32-46 52-46s44 12 52 46z" fill="${shirtHex}"/><circle cx="80" cy="68" r="32" fill="#e5b899"/><path d="M48 64c2-24 18-36 32-36s30 12 32 36c-8-10-20-14-32-14s-24 4-32 14z" fill="${hairHex}"/><circle cx="68" cy="68" r="3.5" fill="#1e1b18"/><circle cx="92" cy="68" r="3.5" fill="#1e1b18"/><path d="M71 84c5 4 13 4 18 0" stroke="#7c4a35" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="80" y="148" text-anchor="middle" font-family="monospace" font-size="11" fill="#ffffff" opacity="0.85">${initials}</text></svg>`
    )}`;

  const aaravBase = Array.from({ length: 64 }, (_, i) => Number((Math.sin(i * 0.45 + 1.1) * 0.45 + 0.55).toFixed(4)));
  const aaravNgo = aaravBase.map((v, i) => Number((v + (i % 3 === 0 ? 0.04 : -0.03)).toFixed(4)));
  const adultHospital = Array.from({ length: 64 }, (_, i) => Number((Math.cos(i * 0.72 + 2.4) * 0.4 + 0.5).toFixed(4)));

  await Media.insertMany([
    {
      id: 'media-demo-1',
      report_id: 'rep-demo-1',
      case_id: 'case-demo-1',
      storage_path: makePortraitSvg('AARAV-081', '#1d3310', '#b91c1c', '#1c1917'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: aaravBase,
      face_quality: 94,
      consent_granted: true,
    },
    {
      id: 'media-demo-2',
      report_id: 'rep-demo-2',
      case_id: 'case-demo-2',
      storage_path: makePortraitSvg('NGO-094', '#263829', '#991b1b', '#292524'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: aaravNgo,
      face_quality: 89,
      consent_granted: true,
    },
    {
      id: 'media-demo-4',
      report_id: 'rep-demo-4',
      case_id: 'case-demo-4',
      storage_path: makePortraitSvg('HOSP-102', '#1a4b7c', '#475569', '#111827'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: adultHospital,
      face_quality: 86,
      consent_granted: true,
    },
  ]);

  return { seeded: true };
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  connectDatabase(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/suraksha')
    .then(async () => {
      await seedDatabase({ reset: true });
      console.log('Seeded Suraksha MongoDB database successfully.');
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await disconnectDatabase().catch(() => {});
      process.exit(1);
    });
}
