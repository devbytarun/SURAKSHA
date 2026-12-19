// ============================================================
// Suraksha — TypeScript Type Definitions
// Auto-generated equivalent for Supabase schema
// B10: Database types for frontend/backend TypeScript code
// ============================================================

export * from './database.types';

// ======================== ENUMS ========================

export type UserRole = 'NGO' | 'HOSPITAL' | 'VOLUNTEER' | 'REVIEWER' | 'ADMIN' | 'CSR';

export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type CaseType = 'MISSING' | 'FOUND';

export type CaseStatus =
  | 'SUBMITTED'
  | 'SEARCHING'
  | 'NO_CANDIDATE'
  | 'POSSIBLE_MATCH'
  | 'UNDER_REVIEW'
  | 'VERIFIED_MATCH'
  | 'MATCH_REJECTED'
  | 'MORE_INFO_NEEDED'
  | 'CLOSED'
  | 'ARCHIVED';

export type SourceType = 'NGO' | 'HOSPITAL' | 'VOLUNTEER' | 'ADMIN';

export type CommunicationStatus = 'CAN_COMMUNICATE' | 'CANNOT_COMMUNICATE' | 'UNKNOWN';

export type MatchStatus = 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED';

// ======================== TABLE ROW TYPES ========================

export interface Profile {
  id: string;
  auth_user_id: string;
  full_name: string | null;
  role: UserRole;
  organization_name: string | null;
  organization_type: string | null;
  verification_status: VerificationStatus;
  phone: string | null;
  created_at: string;
}

export interface Case {
  id: string;
  case_uid: string | null;
  case_type: CaseType;
  status: CaseStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Report {
  id: string;
  case_id: string | null;
  reporter_id: string | null;
  source_type: SourceType | null;
  comm_status: CommunicationStatus | null;
  report_notes: string | null;
  found_location: string | null;
  found_at: string | null;
  referral_info: string | null;
  created_at: string;
  updated_at: string;
  disaster_id?: string | null;
  disaster_location_id?: string | null;
  reporting_organization_id?: string | null;
  volunteer_profile_id?: string | null;
  photo_consent_granted?: boolean;
  family_consent_recorded?: boolean;
  client_event_id?: string | null;
}

export interface PersonAttributes {
  id: string;
  report_id: string | null;
  full_name: string | null;
  alternative_names: string | null;
  age: number | null;
  approximate_age: number | null;
  gender: string | null;
  date_of_birth: string | null;
  blood_group: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  build: string | null;
  hair_description: string | null;
  hair_colour: string | null;
  eye_colour: string | null;
  skin_description: string | null;
  birthmarks: string | null;
  scars: string | null;
  tattoos: string | null;
  anatomical_features: string | null;
  clothing: string | null;
  footwear: string | null;
  accessories: string | null;
  belongings: string | null;
  identifying_clue: string | null;
  condition_status: string | null;
}

export interface Media {
  id: string;
  report_id: string | null;
  case_id?: string | null;
  storage_path: string | null;
  media_type: string;
  visibility: string;
  face_descriptor?: number[] | null;
  face_quality?: number | null;
  consent_granted?: boolean;
  created_at: string;
}

export interface MatchCandidate {
  id: string;
  source_case_id: string | null;
  candidate_case_id: string | null;
  score: number | null;
  confidence_tier: string | null;
  matched_fields: Record<string, unknown> | null;
  missing_fields: Record<string, unknown> | null;
  conflicting_fields: Record<string, unknown> | null;
  explanation: string | null;
  status: MatchStatus;
  created_at: string;
}

export interface VerificationAction {
  id: string;
  match_candidate_id: string | null;
  reviewer_id: string | null;
  action: string;
  reason: string | null;
  created_at: string;
}

export interface StatusHistory {
  id: string;
  case_id: string | null;
  old_status: string | null;
  new_status: string | null;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
}

// ======================== MATCHING TYPES ========================
// Used by the TypeScript matching engine (B14-B15)

export interface FieldComparison {
  field: string;
  sourceValue: string | null;
  candidateValue: string | null;
  score: number;       // 0.0 - 1.0
  weight: number;      // Original weight for this field
  status: 'match' | 'partial' | 'mismatch' | 'unknown';
}

export interface MatchResult {
  candidateCaseId: string;
  candidateReportId: string;
  score: number;                    // 0-100
  confidenceTier: 'HIGH' | 'MEDIUM' | 'LOW';
  dataCompleteness: number;         // 0-100
  matchedFields: FieldComparison[];
  missingFields: string[];
  conflictingFields: FieldComparison[];
  explanation: string;
}

// ======================== RPC INPUT/OUTPUT TYPES ========================

export interface CreateCaseWithReportInput {
  p_case_type: CaseType;
  p_source_type: SourceType;
  p_comm_status?: CommunicationStatus;
  p_report_notes?: string;
  p_found_location?: string;
  p_found_at?: string;
  p_referral_info?: string;
  // person_attributes as JSON
  p_full_name?: string;
  p_alternative_names?: string;
  p_age?: number;
  p_approximate_age?: number;
  p_gender?: string;
  p_date_of_birth?: string;
  p_blood_group?: string;
  p_height_cm?: number;
  p_weight_kg?: number;
  p_build?: string;
  p_hair_description?: string;
  p_hair_colour?: string;
  p_eye_colour?: string;
  p_skin_description?: string;
  p_birthmarks?: string;
  p_scars?: string;
  p_tattoos?: string;
  p_anatomical_features?: string;
  p_clothing?: string;
  p_footwear?: string;
  p_accessories?: string;
  p_belongings?: string;
  p_identifying_clue?: string;
  p_condition_status?: string;
  p_disaster_id?: string | null;
  p_disaster_location_id?: string | null;
  p_reporting_organization_id?: string | null;
  p_volunteer_profile_id?: string | null;
  p_created_by_profile_id?: string | null;
  p_photo_consent_granted?: boolean;
  p_family_consent_recorded?: boolean;
  p_client_event_id?: string | null;
  p_face_photo_data_url?: string | null;
  p_face_descriptor?: number[] | null;
  p_face_quality?: number | null;
  p_media_type?: string | null;
}

export interface LinkReportToCaseInput {
  p_case_uid: string;
  p_source_type: SourceType;
  p_comm_status?: CommunicationStatus;
  p_report_notes?: string;
  p_found_location?: string;
  p_found_at?: string;
  p_referral_info?: string;
  // person attributes
  p_full_name?: string;
  p_alternative_names?: string;
  p_age?: number;
  p_approximate_age?: number;
  p_gender?: string;
  p_blood_group?: string;
  p_height_cm?: number;
  p_weight_kg?: number;
  p_build?: string;
  p_hair_description?: string;
  p_hair_colour?: string;
  p_eye_colour?: string;
  p_skin_description?: string;
  p_birthmarks?: string;
  p_scars?: string;
  p_tattoos?: string;
  p_anatomical_features?: string;
  p_clothing?: string;
  p_footwear?: string;
  p_accessories?: string;
  p_belongings?: string;
  p_identifying_clue?: string;
  p_condition_status?: string;
  p_disaster_id?: string | null;
  p_disaster_location_id?: string | null;
  p_reporting_organization_id?: string | null;
  p_volunteer_profile_id?: string | null;
  p_created_by_profile_id?: string | null;
  p_photo_consent_granted?: boolean;
  p_family_consent_recorded?: boolean;
  p_client_event_id?: string | null;
  p_face_photo_data_url?: string | null;
  p_face_descriptor?: number[] | null;
  p_face_quality?: number | null;
  p_media_type?: string | null;
}

export interface VerifyMatchInput {
  p_match_id: string;
  p_action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED';
  p_reason?: string;
}

// ======================== PHASE 2 FOUNDATION TYPES ========================

export type DisasterSeverity = 'HIGH' | 'MODERATE' | 'MONITORING';
export type DisasterStatus = 'ACTIVE' | 'STABILIZING' | 'MONITORING' | 'CLOSED';
export type DisasterLocationType = 'RELIEF_CAMP' | 'HOSPITAL' | 'CITY_DESK' | 'SUPPLY_HUB' | 'NGO_SITE';
export type ParticipationMode = 'FIELD' | 'REMOTE_CITY';

export type OrgVerificationStatus = 'UNVERIFIED' | 'PENDING_REVIEW' | 'VERIFIED' | 'SUSPENDED' | 'REJECTED';
export type OrgMemberRole = 'ORG_ADMIN' | 'COORDINATOR' | 'SUPERVISOR' | 'VIEWER';
export type OrgMemberStatus = 'ACTIVE' | 'INVITED' | 'REVOKED';

export type ReliefRequirementCategory =
  | 'FOOD_WATER'
  | 'MEDICAL'
  | 'SHELTER'
  | 'LOGISTICS'
  | 'RESCUE'
  | 'MISSING_DESK'
  | 'OTHER';

export type ReliefRequirementStatus = 'OPEN' | 'CLAIMED' | 'PARTIAL' | 'FULFILLED' | 'CLOSED';

export interface DisasterRecord {
  id: string;
  code: string;
  name: string;
  category: string;
  state: string;
  districts: string[];
  severity: DisasterSeverity;
  status: DisasterStatus;
  summary: string;
  started_at: string;
  created_by: string | null;
  created_at: string;
  isSimulationBaseline?: boolean;
}

export interface DisasterLocationRecord {
  id: string;
  disaster_id: string;
  name: string;
  location_type: DisasterLocationType;
  city: string;
  district: string;
  state: string;
  participation_mode: ParticipationMode;
  address_notes: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  registration_number: string;
  org_type: string;
  state: string;
  city: string;
  contact_email: string | null;
  contact_phone: string | null;
  verification_status: OrgVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  verification_notes: string | null;
  created_by: string;
  created_at: string;
}

export interface OrganizationMembershipRecord {
  id: string;
  organization_id: string;
  profile_id: string;
  member_role: OrgMemberRole;
  status: OrgMemberStatus;
  granted_by: string | null;
  created_at: string;
}

export interface ReliefProjectRecord {
  id: string;
  disaster_id: string | null;
  organization_id: string;
  location_id: string | null;
  title: string;
  description: string;
  is_general_humanitarian: boolean;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  created_by: string;
  created_at: string;
}

export interface ReliefRequirementRecord {
  id: string;
  disaster_id: string;
  project_id: string | null;
  organization_id: string;
  location_id: string | null;
  title: string;
  category: ReliefRequirementCategory;
  target_quantity: number;
  unit: string;
  fulfilled_quantity: number;
  required_verified_skill: string | null;
  safety_tier: 'STANDARD' | 'QUALIFIED_ONLY';
  participation_mode: 'FIELD' | 'CITY_REMOTE';
  status: ReliefRequirementStatus;
  claimed_by_org_id: string | null;
  created_by: string;
  created_at: string;
}

export interface RequirementUpdateRecord {
  id: string;
  requirement_id: string;
  organization_id: string;
  actor_profile_id: string;
  update_type: 'CREATED' | 'CLAIMED' | 'PROGRESS' | 'FULFILLED' | 'CLOSED';
  quantity_delta: number;
  note: string | null;
  created_at: string;
}

export interface Phase2AuditLogRecord {
  id: string;
  actor_profile_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  notes: string;
  created_at: string;
}

// ======================== PHASE 3 VOLUNTEER TYPES ========================

export type VolunteerVerificationStatus =
  | 'UNVERIFIED'
  | 'PENDING_REVIEW'
  | 'VERIFIED'
  | 'SUSPENDED'
  | 'REJECTED';

export type CredentialVerificationStatus =
  | 'SELF_DECLARED'
  | 'PENDING_REVIEW'
  | 'VERIFIED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'REVOKED';

export type VolunteerParticipationMode = 'FIELD' | 'CITY_REMOTE' | 'BOTH';
export type VolunteerAffiliationType = 'INDEPENDENT' | 'NGO_AFFILIATED';
export type VolunteerAvailabilityStatus = 'IMMEDIATE' | 'WEEKDAYS' | 'WEEKENDS' | 'ON_CALL' | 'UNAVAILABLE';
export type VolunteerSkillCategory =
  | 'MEDICAL'
  | 'RESCUE'
  | 'LOGISTICS'
  | 'SHELTER'
  | 'COMMUNICATION'
  | 'FAMILY_DESK'
  | 'GENERAL';

export interface VolunteerProfileRecord {
  id: string;
  profile_id: string;
  full_name: string;
  contact_phone: string | null;
  contact_email: string | null;
  city: string;
  district: string;
  state: string;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  languages: string[];
  experience_summary: string;
  availability_status: VolunteerAvailabilityStatus;
  availability_hours_per_week: number;
  participation_mode: VolunteerParticipationMode;
  affiliation_type: VolunteerAffiliationType;
  affiliated_org_id: string | null;
  preferred_activities: string[];
  verification_status: VolunteerVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  verification_notes: string | null;
  consent_location_checkin: boolean;
  consent_personal_info_org: boolean;
  created_at: string;
  updated_at: string;
}

export interface VolunteerSkillRecord {
  id: string;
  volunteer_profile_id: string;
  skill_name: string;
  category: VolunteerSkillCategory;
  experience_years: number;
  is_hazardous_skill: boolean;
  created_at: string;
}

export interface VolunteerCredentialRecord {
  id: string;
  volunteer_profile_id: string;
  skill_id: string | null;
  credential_title: string;
  issuer_name: string;
  certificate_number: string | null;
  evidence_reference: string | null;
  issued_at: string | null;
  expires_at: string | null;
  status: CredentialVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface DiscoveredOpportunity {
  requirement_id: string;
  disaster_id: string;
  disaster_name: string;
  site_name: string;
  city: string;
  state: string;
  title: string;
  category: ReliefRequirementCategory;
  participation_mode: 'FIELD' | 'CITY_REMOTE';
  safety_tier: 'STANDARD' | 'QUALIFIED_ONLY';
  required_verified_skill: string | null;
  target_quantity: number;
  fulfilled_quantity: number;
  unit: string;
  status: ReliefRequirementStatus;
  preliminary_eligibility: 'LIKELY_ELIGIBLE' | 'NEEDS_VERIFICATION' | 'MODE_MISMATCH' | 'UNSAFE_RESTRICTED';
  eligibility_reasons: string[];
}

// ======================== PHASE 4 MATCHING & ASSIGNMENT TYPES ========================

export type ShiftStatus = 'OPEN' | 'FILLED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type ApplicationStatus = 'PENDING' | 'SHORTLISTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
export type AssignmentStatus = 'OFFERED' | 'ACCEPTED' | 'DECLINED' | 'COMPLETED' | 'CANCELLED';
export type AffiliationPolicy = 'ANY_VERIFIED' | 'NGO_ONLY' | 'INDEPENDENT_ONLY';

export interface VolunteerShiftRecord {
  id: string;
  disaster_id: string;
  organization_id: string;
  project_id: string | null;
  requirement_id: string | null;
  location_id: string | null;
  site_city: string;
  site_state: string;
  site_lat: number | null;
  site_lng: number | null;
  title: string;
  description: string;
  participation_mode: 'FIELD' | 'CITY_REMOTE';
  affiliation_policy: AffiliationPolicy;
  required_skill_category: VolunteerSkillCategory | null;
  required_credential_keyword: string | null;
  safety_tier: 'STANDARD' | 'QUALIFIED_ONLY';
  min_hours_required: number;
  starts_at: string;
  ends_at: string;
  max_capacity: number;
  assigned_count: number;
  service_radius_km: number;
  status: ShiftStatus;
  created_by: string;
  created_at: string;
}

export interface ShiftMatchEvaluation {
  volunteer_profile_id: string;
  volunteer_name: string;
  city: string;
  state: string;
  eligible: boolean;
  distance_km: number | null;
  suitability_rank_score: number;
  inclusion_reasons: string[];
  exclusion_reasons: string[];
  verified_credentials_matched: string[];
}

export interface VolunteerApplicationRecord {
  id: string;
  shift_id: string;
  volunteer_profile_id: string;
  application_note: string | null;
  eligible_at_apply: boolean;
  eligibility_summary: string;
  status: ApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  decision_reason: string | null;
  created_at: string;
}

export interface VolunteerAssignmentRecord {
  id: string;
  shift_id: string;
  volunteer_profile_id: string;
  organization_id: string;
  application_id: string | null;
  assigned_by: string;
  status: AssignmentStatus;
  accepted_at: string | null;
  declined_at: string | null;
  created_at: string;
}

// ======================== PHASE 5 SURAKSHA INTEGRATION TYPES ========================

export type IntegrationEventType =
  | 'VOLUNTEER_FOUND_REPORT'
  | 'CITY_VOLUNTEER_MISSING_ASSIST'
  | 'DIRECT_DISASTER_CASE_REPORT'
  | 'MATCH_VERIFICATION_DECISION';

export interface IntegrationEventRecord {
  id: string;
  event_type: IntegrationEventType;
  disaster_id: string | null;
  location_id: string | null;
  organization_id: string | null;
  volunteer_profile_id: string | null;
  case_id: string;
  case_uid: string | null;
  actor_profile_id: string;
  review_status: CaseStatus | string;
  notes: string;
  created_at: string;
}

// ======================== PHASE 6 ATTENDANCE & SERVICE LEDGER TYPES ========================

export type AttendanceEventType = 'CHECK_IN' | 'CHECK_OUT';
export type AttendanceVerificationStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'EXCEPTION';

export interface SiteChallengeRecord {
  id: string;
  shift_id: string;
  organization_id: string;
  code: string;
  qr_payload: string;
  issued_by: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
}

export interface AttendanceEventRecord {
  id: string;
  assignment_id: string;
  shift_id: string;
  volunteer_profile_id: string;
  organization_id: string;
  event_type: AttendanceEventType;
  client_event_id: string;
  site_challenge_code: string | null;
  device_recorded_at: string;
  server_received_at: string;
  is_offline_draft: boolean;
  accuracy_meters: number | null;
  location_note: string | null;
  verification_status: AttendanceVerificationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
}

export interface ServiceLedgerEntry {
  id: string;
  assignment_id: string;
  shift_id: string;
  organization_id: string;
  disaster_id: string;
  volunteer_profile_id: string;
  check_in_event_id: string;
  check_out_event_id: string;
  approved_minutes: number;
  approved_by: string;
  approval_notes: string | null;
  approved_at: string;
  is_reversed: boolean;
  reversed_reason: string | null;
}

export interface OfflineAttendanceDraft {
  id: string;
  account_profile_id: string;
  assignment_id: string;
  event_type: AttendanceEventType;
  client_event_id: string;
  site_challenge_code: string | null;
  device_recorded_at: string;
  accuracy_meters: number | null;
  location_note: string | null;
  sync_state: 'LOCAL_DRAFT' | 'SYNCED_PENDING_REVIEW' | 'FAILED';
  failure_reason?: string;
  created_at: string;
}

// ======================== PHASE 7 RELIEF DELIVERIES & CSR TYPES ========================

export type DeliveryConfirmationStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';

export interface ReliefDeliveryRecord {
  id: string;
  requirement_id: string;
  disaster_id: string;
  organization_id: string;
  project_id: string | null;
  location_id: string | null;
  item_label: string;
  quantity: number;
  unit: string;
  evidence_reference: string | null;
  client_event_id: string;
  submitted_by: string;
  confirmation_status: DeliveryConfirmationStatus;
  confirmed_by: string | null;
  confirmed_at: string | null;
  confirmation_notes: string | null;
  created_at: string;
}

export interface SponsorAllocationRecord {
  id: string;
  sponsor_name: string;
  sponsor_profile_id: string;
  project_id: string;
  organization_id: string;
  disaster_id: string;
  reporting_period: string;
  committed_scope_note: string;
  created_by: string;
  created_at: string;
}

export interface CsrProjectImpactSummary {
  allocation_id: string;
  sponsor_name: string;
  project_id: string;
  project_title: string;
  disaster_id: string;
  disaster_name: string;
  organization_id: string;
  organization_name: string;
  ngo_verification_status: OrgVerificationStatus;
  reporting_period: string;
  committed_scope_note: string;
  // Strictly separated buckets (never inflated by unapproved drafts!)
  approved_service_hours: number;
  approved_service_minutes: number;
  pending_attendance_events: number;
  confirmed_deliveries_count: number;
  confirmed_units_delivered: number;
  pending_deliveries_count: number;
  evidence_receipts: {
    receipt_id: string;
    receipt_type: 'SERVICE_LEDGER' | 'RELIEF_DELIVERY';
    summary: string;
    verified_at: string;
  }[];
}

// Candidate returned by get_match_candidates RPC (coarse filter)
export interface CandidateRow {
  report_id: string;
  case_id: string;
  case_uid: string | null;
  case_type: CaseType;
  found_location: string | null;
  full_name: string | null;
  alternative_names: string | null;
  age: number | null;
  approximate_age: number | null;
  gender: string | null;
  blood_group: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  build: string | null;
  hair_description: string | null;
  hair_colour: string | null;
  eye_colour: string | null;
  skin_description: string | null;
  birthmarks: string | null;
  scars: string | null;
  tattoos: string | null;
  anatomical_features: string | null;
  clothing: string | null;
  footwear: string | null;
  accessories: string | null;
  belongings: string | null;
  identifying_clue: string | null;
  condition_status: string | null;
}
