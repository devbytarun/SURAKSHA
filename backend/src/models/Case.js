import mongoose from 'mongoose';
import {
  CASE_STATUSES,
  CASE_TYPES,
  COMMUNICATION_STATUSES,
  MATCH_STATUSES,
  SOURCE_TYPES,
} from '../config/constants.js';

const caseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    case_uid: { type: String, required: true, unique: true, index: true },
    case_type: { type: String, enum: CASE_TYPES, required: true, index: true },
    status: { type: String, enum: CASE_STATUSES, default: 'SUBMITTED', index: true },
    created_by: { type: String, required: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const reportSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    case_id: { type: String, required: true, index: true },
    reporter_id: { type: String, required: true, index: true },
    source_type: { type: String, enum: SOURCE_TYPES, required: true },
    comm_status: { type: String, enum: COMMUNICATION_STATUSES, default: 'UNKNOWN' },
    report_notes: { type: String, default: null },
    found_location: { type: String, default: null },
    found_at: { type: String, default: () => new Date().toISOString() },
    referral_info: { type: String, default: null },
    disaster_id: { type: String, default: null },
    disaster_location_id: { type: String, default: null },
    reporting_organization_id: { type: String, default: null },
    volunteer_profile_id: { type: String, default: null },
    photo_consent_granted: { type: Boolean, default: false },
    family_consent_recorded: { type: Boolean, default: false },
    client_event_id: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const personAttributesSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    report_id: { type: String, required: true, index: true },
    full_name: { type: String, default: null },
    alternative_names: { type: String, default: null },
    age: { type: Number, default: null },
    approximate_age: { type: Number, default: null },
    gender: { type: String, default: null },
    date_of_birth: { type: String, default: null },
    blood_group: { type: String, default: null },
    height_cm: { type: Number, default: null },
    weight_kg: { type: Number, default: null },
    build: { type: String, default: null },
    hair_description: { type: String, default: null },
    hair_colour: { type: String, default: null },
    eye_colour: { type: String, default: null },
    skin_description: { type: String, default: null },
    birthmarks: { type: String, default: null },
    scars: { type: String, default: null },
    tattoos: { type: String, default: null },
    anatomical_features: { type: String, default: null },
    clothing: { type: String, default: null },
    footwear: { type: String, default: null },
    accessories: { type: String, default: null },
    belongings: { type: String, default: null },
    identifying_clue: { type: String, default: null },
    condition_status: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const matchCandidateSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    source_case_id: { type: String, required: true, index: true },
    candidate_case_id: { type: String, required: true, index: true },
    score: { type: Number, required: true },
    confidence_tier: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], required: true },
    matched_fields: { type: mongoose.Schema.Types.Mixed, default: [] },
    missing_fields: { type: mongoose.Schema.Types.Mixed, default: [] },
    conflicting_fields: { type: mongoose.Schema.Types.Mixed, default: [] },
    explanation: { type: String, default: '' },
    status: { type: String, enum: MATCH_STATUSES, default: 'PENDING', index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const verificationActionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    match_candidate_id: { type: String, required: true, index: true },
    reviewer_id: { type: String, required: true, index: true },
    action: { type: String, required: true },
    reason: { type: String, default: null },
    guardian_id_verified: { type: Boolean, default: false },
    safeguard_token: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const statusHistorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    case_id: { type: String, required: true, index: true },
    old_status: { type: String, default: null },
    new_status: { type: String, required: true },
    changed_by: { type: String, required: true },
    reason: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const mediaSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    report_id: { type: String, required: true, index: true },
    case_id: { type: String, default: null, index: true },
    storage_path: { type: String, required: true },
    media_type: { type: String, default: 'face_portrait' },
    visibility: { type: String, enum: ['private', 'restricted', 'public'], default: 'private' },
    face_descriptor: { type: [Number], default: [] },
    face_quality: { type: Number, default: null },
    consent_granted: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const Case = mongoose.model('Case', caseSchema);
export const Report = mongoose.model('Report', reportSchema);
export const PersonAttributes = mongoose.model('PersonAttributes', personAttributesSchema);
export const Media = mongoose.model('Media', mediaSchema);
export const MatchCandidate = mongoose.model('MatchCandidate', matchCandidateSchema);
export const VerificationAction = mongoose.model('VerificationAction', verificationActionSchema);
export const StatusHistory = mongoose.model('StatusHistory', statusHistorySchema);
