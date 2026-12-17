import mongoose from 'mongoose';

const siteChallengeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    shift_id: { type: String, required: true, index: true },
    organization_id: { type: String, required: true, index: true },
    code: { type: String, required: true },
    qr_payload: { type: String, required: true },
    issued_by: { type: String, required: true },
    expires_at: { type: String, required: true },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const attendanceEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    assignment_id: { type: String, required: true, index: true },
    shift_id: { type: String, required: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    organization_id: { type: String, required: true, index: true },
    event_type: { type: String, enum: ['CHECK_IN', 'CHECK_OUT'], required: true },
    client_event_id: { type: String, required: true },
    site_challenge_code: { type: String, default: null },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    accuracy_meters: { type: Number, default: null },
    distance_from_site_km: { type: Number, default: null },
    fence_status: {
      type: String,
      enum: ['INSIDE_FENCE', 'BORDERLINE_REVIEW', 'OUTSIDE_FENCE', 'UNVERIFIED_GPS'],
      default: 'UNVERIFIED_GPS',
    },
    location_note: { type: String, default: null },
    device_recorded_at: { type: String, required: true },
    server_received_at: { type: String, required: true },
    is_offline_draft: { type: Boolean, default: false },
    verification_status: {
      type: String,
      enum: ['PENDING_REVIEW', 'APPROVED', 'REJECTED'],
      default: 'PENDING_REVIEW',
    },
    reviewed_by: { type: String, default: null },
    reviewed_at: { type: String, default: null },
    review_notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

attendanceEventSchema.index({ volunteer_profile_id: 1, client_event_id: 1 }, { unique: true });

const serviceLedgerSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    assignment_id: { type: String, required: true, index: true },
    shift_id: { type: String, required: true, index: true },
    shift_title: { type: String, default: '' },
    organization_id: { type: String, required: true, index: true },
    organization_name: { type: String, default: '' },
    disaster_id: { type: String, required: true, index: true },
    volunteer_profile_id: { type: String, required: true, index: true },
    check_in_event_id: { type: String, required: true },
    check_out_event_id: { type: String, required: true },
    approved_minutes: { type: Number, required: true, min: 1 },
    approved_by: { type: String, required: true },
    approval_notes: { type: String, default: null },
    approved_at: { type: String, required: true },
    is_reversed: { type: Boolean, default: false },
    reversed_reason: { type: String, default: null },
    payout_amount_inr: { type: Number, default: 0, min: 0 },
    payout_status: {
      type: String,
      enum: ['PENDING_ADMIN_PAYOUT', 'APPROVED', 'PAID'],
      default: 'PENDING_ADMIN_PAYOUT',
    },
    payout_reference: { type: String, default: null },
    paid_at: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SiteChallenge = mongoose.model('SiteChallenge', siteChallengeSchema);
export const AttendanceEvent = mongoose.model('AttendanceEvent', attendanceEventSchema);
export const ServiceLedger = mongoose.model('ServiceLedger', serviceLedgerSchema);
