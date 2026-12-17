import type {
  DisasterRecord,
  DisasterLocationRecord,
  DisasterSeverity,
  DisasterStatus,
  DisasterLocationType,
  ParticipationMode,
  Profile,
} from '../types/index.ts';
import {
  getPhase2Store,
  savePhase2Store,
  requireApprovedActor,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';

export interface CreateDisasterInput {
  code: string;
  name: string;
  category?: string;
  state: string;
  districts: string[];
  severity?: DisasterSeverity;
  status?: DisasterStatus;
  summary: string;
  started_at?: string;
}

export interface AddDisasterLocationInput {
  disaster_id: string;
  name: string;
  location_type: DisasterLocationType;
  city: string;
  district: string;
  state: string;
  participation_mode: ParticipationMode;
  address_notes?: string;
}

export function listDisasters(statusFilter?: DisasterStatus): DisasterRecord[] {
  const store = getPhase2Store();
  if (!statusFilter) return store.disasters;
  return store.disasters.filter((d) => d.status === statusFilter);
}

export function listDisasterLocations(
  disasterId?: string,
  mode?: ParticipationMode
): DisasterLocationRecord[] {
  const store = getPhase2Store();
  return store.locations.filter((loc) => {
    if (disasterId && loc.disaster_id !== disasterId) return false;
    if (mode && loc.participation_mode !== mode) return false;
    return loc.is_active;
  });
}

export function createDisaster(
  actor: Profile | null | undefined,
  input: CreateDisasterInput
): DisasterRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only ADMIN coordinators can create disaster events.');
  }

  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  const state = input.state.trim();
  const districts = input.districts.map((d) => d.trim()).filter(Boolean);

  if (!code || !name || !state || districts.length === 0) {
    throw new Phase2ValidationError(
      'Disaster code, name, state, and at least one affected district are required.'
    );
  }

  const store = getPhase2Store();
  if (store.disasters.some((d) => d.code.toUpperCase() === code)) {
    throw new Phase2ValidationError(`Disaster code "${code}" already exists.`);
  }

  const now = new Date().toISOString();
  const record: DisasterRecord = {
    id: newPhase2Id('dis'),
    code,
    name,
    category: input.category || 'FLOOD_LANDSLIDE',
    state,
    districts,
    severity: input.severity || 'HIGH',
    status: input.status || 'ACTIVE',
    summary: input.summary.trim() || `${name} active coordination record.`,
    started_at: input.started_at || now.slice(0, 10),
    created_by: verifiedActor.id,
    created_at: now,
  };

  store.disasters = [record, ...store.disasters];
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'CREATE_DISASTER',
      entity_type: 'disasters',
      entity_id: record.id,
      notes: `Created disaster ${record.code}: ${record.name}`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);

  return record;
}

export function updateDisasterStatus(
  actor: Profile | null | undefined,
  disasterId: string,
  nextStatus: DisasterStatus
): DisasterRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only ADMIN coordinators can update disaster status.');
  }

  const store = getPhase2Store();
  const idx = store.disasters.findIndex((d) => d.id === disasterId);
  if (idx === -1) {
    throw new Phase2ValidationError('Disaster record not found.');
  }

  const updated: DisasterRecord = {
    ...store.disasters[idx],
    status: nextStatus,
  };
  store.disasters[idx] = updated;
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'UPDATE_DISASTER_STATUS',
      entity_type: 'disasters',
      entity_id: disasterId,
      notes: `Changed disaster status to ${nextStatus}`,
      created_at: new Date().toISOString(),
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return updated;
}

export function addDisasterLocation(
  actor: Profile | null | undefined,
  input: AddDisasterLocationInput
): DisasterLocationRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (!['ADMIN', 'NGO', 'ARMY_RESCUE', 'HOSPITAL'].includes(verifiedActor.role)) {
    throw new Phase2AuthorizationError(
      'Only ADMIN or authorized rescue/medical/NGO coordinators can add disaster locations.'
    );
  }

  const store = getPhase2Store();
  if (!store.disasters.some((d) => d.id === input.disaster_id)) {
    throw new Phase2ValidationError('Referenced disaster_id does not exist.');
  }

  if (!input.name.trim() || !input.city.trim() || !input.district.trim() || !input.state.trim()) {
    throw new Phase2ValidationError('Location name, city, district, and state are required.');
  }

  const record: DisasterLocationRecord = {
    id: newPhase2Id('site'),
    disaster_id: input.disaster_id,
    name: input.name.trim(),
    location_type: input.location_type,
    city: input.city.trim(),
    district: input.district.trim(),
    state: input.state.trim(),
    participation_mode: input.participation_mode,
    address_notes: input.address_notes?.trim() || null,
    is_active: true,
    created_by: verifiedActor.id,
    created_at: new Date().toISOString(),
  };

  store.locations = [...store.locations, record];
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'ADD_DISASTER_LOCATION',
      entity_type: 'disaster_locations',
      entity_id: record.id,
      notes: `Added ${record.location_type} node "${record.name}" in ${record.city}`,
      created_at: record.created_at,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return record;
}
