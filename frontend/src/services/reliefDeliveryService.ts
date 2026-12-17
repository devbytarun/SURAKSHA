import type { Profile, ReliefDeliveryRecord } from '../types/index.ts';
import {
  getPhase2Store,
  savePhase2Store,
  requireApprovedActor,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';
import { getPhase7Store, savePhase7Store } from './phase7Store.ts';

export interface SubmitReliefDeliveryInput {
  requirement_id: string;
  item_label: string;
  quantity: number;
  unit: string;
  evidence_reference?: string;
  client_event_id: string;
}

function appendAudit(actorId: string, action: string, entityType: string, entityId: string, notes: string) {
  const p2 = getPhase2Store();
  p2.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      notes,
      created_at: new Date().toISOString(),
    },
    ...p2.auditLogs,
  ];
  savePhase2Store(p2);
}

function requireVerifiedOrgOperator(actor: Profile, organizationId: string) {
  const p2 = getPhase2Store();
  const org = p2.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new Phase2ValidationError('Organization not found.');
  }
  if (org.verification_status !== 'VERIFIED') {
    throw new Phase2AuthorizationError(`Organization "${org.name}" must be VERIFIED to manage relief deliveries.`);
  }
  if (actor.role === 'ADMIN') return org;

  const isMember = p2.memberships.some(
    (m) =>
      m.organization_id === organizationId &&
      m.profile_id === actor.id &&
      m.status === 'ACTIVE' &&
      ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'].includes(m.member_role)
  );
  if (!isMember) {
    throw new Phase2AuthorizationError(
      `Cross-organization access denied for "${org.name}" delivery ledger.`
    );
  }
  return org;
}

export function submitReliefDelivery(
  actor: Profile | null | undefined,
  organizationId: string,
  input: SubmitReliefDeliveryInput
): { delivery: ReliefDeliveryRecord; deduplicated: boolean } {
  const verifiedActor = requireApprovedActor(actor);
  requireVerifiedOrgOperator(verifiedActor, organizationId);

  if (input.quantity <= 0 || !input.item_label.trim() || !input.client_event_id.trim()) {
    throw new Phase2ValidationError('Item label, positive quantity, and client_event_id are required.');
  }

  const p2 = getPhase2Store();
  const req = p2.requirements.find((r) => r.id === input.requirement_id);
  if (!req) {
    throw new Phase2ValidationError('Referenced relief requirement not found.');
  }

  if (req.organization_id !== organizationId && req.claimed_by_org_id !== organizationId && verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError(
      'Cross-organization isolation: organization cannot submit deliveries for an unclaimed foreign requirement.'
    );
  }

  const p7 = getPhase7Store();
  const existingReplay = p7.deliveries.find(
    (d) =>
      d.organization_id === organizationId &&
      d.client_event_id === input.client_event_id.trim()
  );
  if (existingReplay) {
    return { delivery: existingReplay, deduplicated: true };
  }

  const delivery: ReliefDeliveryRecord = {
    id: newPhase2Id('deliv'),
    requirement_id: req.id,
    disaster_id: req.disaster_id,
    organization_id: organizationId,
    project_id: req.project_id,
    location_id: req.location_id,
    item_label: input.item_label.trim(),
    quantity: input.quantity,
    unit: input.unit.trim() || req.unit,
    evidence_reference: input.evidence_reference?.trim() || null,
    client_event_id: input.client_event_id.trim(),
    submitted_by: verifiedActor.id,
    confirmation_status: 'PENDING_CONFIRMATION',
    confirmed_by: null,
    confirmed_at: null,
    confirmation_notes: null,
    created_at: new Date().toISOString(),
  };

  p7.deliveries = [delivery, ...p7.deliveries];
  savePhase7Store(p7);
  appendAudit(
    verifiedActor.id,
    'SUBMIT_RELIEF_DELIVERY',
    'relief_deliveries',
    delivery.id,
    `Pending confirmation: ${delivery.quantity} ${delivery.unit} (${delivery.item_label})`
  );

  return { delivery, deduplicated: false };
}

export function confirmReliefDelivery(
  actor: Profile | null | undefined,
  deliveryId: string,
  confirm: boolean,
  notes?: string
): { delivery: ReliefDeliveryRecord; updatedFulfilledQuantity: number; requirementStatus: string } {
  const verifiedActor = requireApprovedActor(actor);
  const p7 = getPhase7Store();
  const dIdx = p7.deliveries.findIndex((d) => d.id === deliveryId);
  if (dIdx === -1) {
    throw new Phase2ValidationError('Delivery record not found.');
  }

  const deliv = p7.deliveries[dIdx];
  requireVerifiedOrgOperator(verifiedActor, deliv.organization_id);

  if (deliv.confirmation_status !== 'PENDING_CONFIRMATION') {
    throw new Phase2ValidationError(
      `Delivery record already finalized with status "${deliv.confirmation_status}".`
    );
  }

  // Independent confirmation guard: submitter cannot self-confirm receipt
  if (deliv.submitted_by === verifiedActor.id && confirm) {
    throw new Phase2AuthorizationError(
      'Self-confirmation prohibited: an independent supervisor or coordinator must confirm the physical delivery.'
    );
  }

  const now = new Date().toISOString();
  const p2 = getPhase2Store();
  const rIdx = p2.requirements.findIndex((r) => r.id === deliv.requirement_id);
  if (rIdx === -1) {
    throw new Phase2ValidationError('Associated relief requirement not found.');
  }
  const currentReq = p2.requirements[rIdx];

  if (!confirm) {
    const rejected: ReliefDeliveryRecord = {
      ...deliv,
      confirmation_status: 'REJECTED',
      confirmed_by: verifiedActor.id,
      confirmed_at: now,
      confirmation_notes: notes?.trim() || 'Rejected upon inspection',
    };
    p7.deliveries[dIdx] = rejected;
    savePhase7Store(p7);
    appendAudit(verifiedActor.id, 'REJECT_RELIEF_DELIVERY', 'relief_deliveries', deliveryId, rejected.confirmation_notes || 'Rejected');
    return {
      delivery: rejected,
      updatedFulfilledQuantity: currentReq.fulfilled_quantity,
      requirementStatus: currentReq.status,
    };
  }

  const confirmed: ReliefDeliveryRecord = {
    ...deliv,
    confirmation_status: 'CONFIRMED',
    confirmed_by: verifiedActor.id,
    confirmed_at: now,
    confirmation_notes: notes?.trim() || 'Physical delivery receipt confirmed',
  };
  p7.deliveries[dIdx] = confirmed;
  savePhase7Store(p7);

  const nextQty = Math.min(currentReq.target_quantity, currentReq.fulfilled_quantity + deliv.quantity);
  const nextStatus = nextQty >= currentReq.target_quantity ? 'FULFILLED' : 'PARTIAL';

  p2.requirements[rIdx] = {
    ...currentReq,
    fulfilled_quantity: nextQty,
    status: nextStatus,
  };
  p2.updates = [
    {
      id: newPhase2Id('upd'),
      requirement_id: currentReq.id,
      organization_id: deliv.organization_id,
      actor_profile_id: verifiedActor.id,
      update_type: nextStatus === 'FULFILLED' ? 'FULFILLED' : 'PROGRESS',
      quantity_delta: deliv.quantity,
      note: confirmed.confirmation_notes,
      created_at: now,
    },
    ...p2.updates,
  ];
  savePhase2Store(p2);

  appendAudit(
    verifiedActor.id,
    'CONFIRM_RELIEF_DELIVERY',
    'relief_deliveries',
    deliveryId,
    `Confirmed ${deliv.quantity} ${deliv.unit}; requirement now ${nextQty}/${currentReq.target_quantity} (${nextStatus})`
  );

  return {
    delivery: confirmed,
    updatedFulfilledQuantity: nextQty,
    requirementStatus: nextStatus,
  };
}

export function listDeliveriesForOrg(
  actor: Profile | null | undefined,
  organizationId: string
): ReliefDeliveryRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    const p2 = getPhase2Store();
    const isMember = p2.memberships.some(
      (m) =>
        m.organization_id === organizationId &&
        m.profile_id === verifiedActor.id &&
        m.status === 'ACTIVE'
    );
    if (!isMember) {
      throw new Phase2AuthorizationError('Cross-organization access denied for delivery logs.');
    }
  }
  return getPhase7Store().deliveries.filter((d) => d.organization_id === organizationId);
}
