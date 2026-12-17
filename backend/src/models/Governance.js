import mongoose from 'mongoose';

const csrAllocationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sponsor_name: { type: String, required: true, trim: true },
    sponsor_profile_id: { type: String, required: true, index: true },
    project_id: { type: String, required: true, index: true },
    organization_id: { type: String, required: true, index: true },
    disaster_id: { type: String, required: true, index: true },
    reporting_period: { type: String, required: true },
    committed_scope_note: { type: String, default: '' },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const auditLogSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    actor_profile_id: { type: String, required: true, index: true },
    action: { type: String, required: true },
    entity_type: { type: String, required: true },
    entity_id: { type: String, required: true },
    notes: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const integrationEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    event_type: { type: String, required: true },
    disaster_id: { type: String, default: null },
    location_id: { type: String, default: null },
    organization_id: { type: String, default: null },
    volunteer_profile_id: { type: String, default: null },
    case_id: { type: String, required: true },
    case_uid: { type: String, required: true },
    actor_profile_id: { type: String, required: true },
    review_status: { type: String, required: true },
    notes: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const CsrAllocation = mongoose.model('CsrAllocation', csrAllocationSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export const IntegrationEvent = mongoose.model('IntegrationEvent', integrationEventSchema);
