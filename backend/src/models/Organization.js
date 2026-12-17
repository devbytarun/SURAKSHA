import mongoose from 'mongoose';

const organizationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    registration_number: { type: String, required: true, trim: true },
    org_type: { type: String, default: 'NGO' },
    state: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    contact_email: { type: String, default: null },
    contact_phone: { type: String, default: null },
    verification_status: {
      type: String,
      enum: ['PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED'],
      default: 'PENDING_REVIEW',
    },
    verified_by: { type: String, default: null },
    verified_at: { type: String, default: null },
    verification_notes: { type: String, default: null },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const organizationMembershipSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    organization_id: { type: String, required: true, index: true },
    profile_id: { type: String, required: true, index: true },
    member_role: {
      type: String,
      enum: ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'],
      default: 'COORDINATOR',
    },
    status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE' },
    granted_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const reliefProjectSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    disaster_id: { type: String, default: null, index: true },
    organization_id: { type: String, required: true, index: true },
    location_id: { type: String, default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    is_general_humanitarian: { type: Boolean, default: false },
    status: { type: String, enum: ['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'], default: 'ACTIVE' },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const reliefRequirementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    disaster_id: { type: String, default: null, index: true },
    project_id: { type: String, default: null },
    organization_id: { type: String, required: true, index: true },
    location_id: { type: String, default: null },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['FOOD_WATER', 'MEDICAL', 'SHELTER', 'LOGISTICS', 'RESCUE', 'MISSING_DESK', 'OTHER'],
      required: true,
    },
    target_quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true, trim: true },
    fulfilled_quantity: { type: Number, default: 0, min: 0 },
    required_verified_skill: { type: String, default: null },
    safety_tier: { type: String, enum: ['STANDARD', 'QUALIFIED_ONLY'], default: 'STANDARD' },
    participation_mode: { type: String, enum: ['FIELD', 'CITY_REMOTE'], default: 'FIELD' },
    status: {
      type: String,
      enum: ['OPEN', 'CLAIMED', 'PARTIAL', 'FULFILLED', 'CLOSED'],
      default: 'OPEN',
    },
    claimed_by_org_id: { type: String, default: null },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const reliefUpdateSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    requirement_id: { type: String, required: true, index: true },
    organization_id: { type: String, required: true },
    actor_profile_id: { type: String, required: true },
    update_type: {
      type: String,
      enum: ['CREATED', 'CLAIMED', 'PROGRESS', 'FULFILLED'],
      required: true,
    },
    quantity_delta: { type: Number, default: 0 },
    note: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const reliefDeliverySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    requirement_id: { type: String, required: true, index: true },
    disaster_id: { type: String, required: true },
    organization_id: { type: String, required: true, index: true },
    project_id: { type: String, default: null },
    location_id: { type: String, default: null },
    item_label: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true },
    evidence_reference: { type: String, default: null },
    client_event_id: { type: String, required: true },
    submitted_by: { type: String, required: true },
    confirmation_status: {
      type: String,
      enum: ['PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED'],
      default: 'PENDING_CONFIRMATION',
    },
    confirmed_by: { type: String, default: null },
    confirmed_at: { type: String, default: null },
    confirmation_notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

reliefDeliverySchema.index({ organization_id: 1, client_event_id: 1 }, { unique: true });

export const Organization = mongoose.model('Organization', organizationSchema);
export const OrganizationMembership = mongoose.model(
  'OrganizationMembership',
  organizationMembershipSchema
);
export const ReliefProject = mongoose.model('ReliefProject', reliefProjectSchema);
export const ReliefRequirement = mongoose.model('ReliefRequirement', reliefRequirementSchema);
export const ReliefUpdate = mongoose.model('ReliefUpdate', reliefUpdateSchema);
export const ReliefDelivery = mongoose.model('ReliefDelivery', reliefDeliverySchema);
