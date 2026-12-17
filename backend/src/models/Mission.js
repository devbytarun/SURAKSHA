import mongoose from 'mongoose';
import { SKILL_CATEGORIES } from '../config/constants.js';

const shiftSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    disaster_id: { type: String, required: true, index: true },
    disaster_name: { type: String, default: '' },
    organization_id: { type: String, required: true, index: true },
    organization_name: { type: String, default: '' },
    project_id: { type: String, default: null },
    requirement_id: { type: String, default: null },
    location_id: { type: String, default: null },
    site_name: { type: String, default: '' },
    site_city: { type: String, required: true, trim: true },
    site_state: { type: String, required: true, trim: true },
    site_lat: { type: Number, default: null },
    site_lng: { type: Number, default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    participation_mode: { type: String, enum: ['FIELD', 'CITY_REMOTE'], default: 'FIELD' },
    affiliation_policy: {
      type: String,
      enum: ['ANY_VERIFIED', 'NGO_ONLY', 'INDEPENDENT_ONLY'],
      default: 'ANY_VERIFIED',
    },
    required_skill_category: { type: String, enum: [...SKILL_CATEGORIES, null], default: null },
    required_credential_keyword: { type: String, default: null },
    safety_tier: { type: String, enum: ['STANDARD', 'QUALIFIED_ONLY'], default: 'STANDARD' },
    min_hours_required: { type: Number, default: 4, min: 1 },
    starts_at: { type: String, required: true },
    ends_at: { type: String, required: true },
    max_capacity: { type: Number, required: true, min: 1 },
    assigned_count: { type: Number, default: 0, min: 0 },
    service_radius_km: { type: Number, default: 50, min: 1 },
    stipend_inr: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['OPEN', 'FILLED', 'CLOSED'], default: 'OPEN' },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const volunteerApplicationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    shift_id: { type: String, required: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    application_note: { type: String, default: null },
    eligible_at_apply: { type: Boolean, default: false },
    eligibility_summary: { type: String, default: '' },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
      default: 'PENDING',
    },
    reviewed_by: { type: String, default: null },
    reviewed_at: { type: String, default: null },
    decision_reason: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const volunteerAssignmentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    shift_id: { type: String, required: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    organization_id: { type: String, required: true, index: true },
    application_id: { type: String, default: null },
    assigned_by: { type: String, required: true },
    status: {
      type: String,
      enum: ['OFFERED', 'ACCEPTED', 'DECLINED', 'COMPLETED'],
      default: 'OFFERED',
    },
    accepted_at: { type: String, default: null },
    declined_at: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const Shift = mongoose.model('Shift', shiftSchema);
export const VolunteerApplication = mongoose.model(
  'VolunteerApplication',
  volunteerApplicationSchema
);
export const VolunteerAssignment = mongoose.model(
  'VolunteerAssignment',
  volunteerAssignmentSchema
);
