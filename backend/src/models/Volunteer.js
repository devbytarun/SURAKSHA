import mongoose from 'mongoose';
import {
  AFFILIATION_TYPES,
  AVAILABILITY_STATUSES,
  CREDENTIAL_STATUSES,
  PARTICIPATION_MODES,
  SKILL_CATEGORIES,
  VOLUNTEER_VERIFICATION_STATUSES,
} from '../config/constants.js';

const volunteerProfileSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    profile_id: { type: String, required: true, unique: true, index: true },
    full_name: { type: String, required: true, trim: true },
    contact_phone: { type: String, default: null },
    contact_email: { type: String, default: null },
    city: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    emergency_contact_name: { type: String, default: null },
    emergency_contact_phone: { type: String, default: null },
    languages: [{ type: String }],
    experience_summary: { type: String, default: '' },
    availability_status: {
      type: String,
      enum: AVAILABILITY_STATUSES,
      default: 'IMMEDIATE',
    },
    availability_hours_per_week: { type: Number, default: 16, min: 0, max: 168 },
    participation_mode: {
      type: String,
      enum: PARTICIPATION_MODES,
      default: 'FIELD',
    },
    affiliation_type: {
      type: String,
      enum: AFFILIATION_TYPES,
      default: 'INDEPENDENT',
    },
    affiliated_org_id: { type: String, default: null },
    preferred_activities: [{ type: String }],
    verification_status: {
      type: String,
      enum: VOLUNTEER_VERIFICATION_STATUSES,
      default: 'PENDING_REVIEW',
    },
    verified_by: { type: String, default: null },
    verified_at: { type: String, default: null },
    verification_notes: { type: String, default: null },
    consent_location_checkin: { type: Boolean, default: false },
    consent_personal_info_org: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const volunteerSkillSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    skill_name: { type: String, required: true, trim: true },
    category: { type: String, enum: SKILL_CATEGORIES, required: true },
    experience_years: { type: Number, default: 0, min: 0 },
    is_hazardous_skill: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const volunteerCredentialSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    skill_id: { type: String, default: null },
    credential_title: { type: String, required: true, trim: true },
    issuer_name: { type: String, required: true, trim: true },
    certificate_number: { type: String, default: null },
    evidence_reference: { type: String, default: null },
    issued_at: { type: String, default: null },
    expires_at: { type: String, default: null },
    status: {
      type: String,
      enum: CREDENTIAL_STATUSES,
      default: 'SELF_DECLARED',
    },
    verified_by: { type: String, default: null },
    verified_at: { type: String, default: null },
    review_notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const VolunteerProfile = mongoose.model('VolunteerProfile', volunteerProfileSchema);
export const VolunteerSkill = mongoose.model('VolunteerSkill', volunteerSkillSchema);
export const VolunteerCredential = mongoose.model(
  'VolunteerCredential',
  volunteerCredentialSchema
);
