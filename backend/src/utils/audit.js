import { AuditLog } from '../models/Governance.js';
import { makeId } from './id.js';

export async function recordAudit(actorProfileId, action, entityType, entityId, notes = '') {
  await AuditLog.create({
    id: makeId('aud'),
    actor_profile_id: actorProfileId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    notes,
  });
}
