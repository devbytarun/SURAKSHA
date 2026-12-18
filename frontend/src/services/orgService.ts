import type {
  OrganizationRecord,
  OrganizationMembershipRecord,
  OrgVerificationStatus,
  OrgMemberRole,
  ReliefProjectRecord,
  ReliefRequirementRecord,
  ReliefRequirementCategory,
  RequirementUpdateRecord,
  Phase2AuditLogRecord,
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

export interface RegisterOrganizationInput {
  name: string;
  registration_number: string;
  org_type?: string;
  state: string;
  city: string;
  contact_email?: string;
  contact_phone?: string;
}

export interface CreateReliefProjectInput {
  disaster_id: string | null;
  location_id?: string | null;
  title: string;
  description: string;
  is_general_humanitarian?: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';
}

export interface PublishRequirementInput {
  disaster_id: string;
  project_id?: string | null;
  location_id?: string | null;
  title: string;
  category: ReliefRequirementCategory;
  target_quantity: number;
  unit: string;
  required_verified_skill?: string | null;
  safety_tier?: 'STANDARD' | 'QUALIFIED_ONLY';
  participation_mode?: 'FIELD' | 'CITY_REMOTE';
}

function getActiveMembership(
  profileId: string,
  organizationId: string,
  allowedRoles?: OrgMemberRole[]
): OrganizationMembershipRecord | undefined {
  const store = getPhase2Store();
  return store.memberships.find(
    (m) =>
      m.organization_id === organizationId &&
      m.profile_id === profileId &&
      m.status === 'ACTIVE' &&
      (!allowedRoles || allowedRoles.includes(m.member_role))
  );
}

function requireOrgAuthority(
  actor: Profile,
  organizationId: string,
  allowedRoles?: OrgMemberRole[]
): OrganizationRecord {
  const store = getPhase2Store();
  const org = store.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new Phase2ValidationError('Organization not found.');
  }

  if (actor.role === 'ADMIN') {
    return org;
  }

  const membership = getActiveMembership(actor.id, organizationId, allowedRoles);
  if (!membership) {
    throw new Phase2AuthorizationError(
      `Cross-organization access denied: user does not hold active permission inside "${org.name}".`
    );
  }
  return org;
}

function requireVerifiedOrg(org: OrganizationRecord): void {
  if (org.verification_status !== 'VERIFIED') {
    throw new Phase2AuthorizationError(
      `Organization "${org.name}" is "${org.verification_status}". Only VERIFIED organizations can execute relief operations.`
    );
  }
}

export function registerOrganization(
  actor: Profile | null | undefined,
  input: RegisterOrganizationInput
): { organization: OrganizationRecord; membership: OrganizationMembershipRecord } {
  const verifiedActor = requireApprovedActor(actor);

  if (
    !input.name.trim() ||
    !input.registration_number.trim() ||
    !input.state.trim() ||
    !input.city.trim()
  ) {
    throw new Phase2ValidationError(
      'Organization name, registration number, city, and state are required.'
    );
  }

  const store = getPhase2Store();
  const now = new Date().toISOString();

  const org: OrganizationRecord = {
    id: newPhase2Id('org'),
    name: input.name.trim(),
    registration_number: input.registration_number.trim(),
    org_type: input.org_type || 'NGO',
    state: input.state.trim(),
    city: input.city.trim(),
    contact_email: input.contact_email?.trim() || null,
    contact_phone: input.contact_phone?.trim() || null,
    verification_status: 'PENDING_REVIEW',
    verified_by: null,
    verified_at: null,
    verification_notes: null,
    created_by: verifiedActor.id,
    created_at: now,
  };

  const membership: OrganizationMembershipRecord = {
    id: newPhase2Id('mem'),
    organization_id: org.id,
    profile_id: verifiedActor.id,
    member_role: 'ORG_ADMIN',
    status: 'ACTIVE',
    granted_by: verifiedActor.id,
    created_at: now,
  };

  store.organizations = [org, ...store.organizations];
  store.memberships = [...store.memberships, membership];
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'REGISTER_ORGANIZATION',
      entity_type: 'organizations',
      entity_id: org.id,
      notes: `Submitted organization "${org.name}" for verification review`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);

  return { organization: org, membership };
}

export function verifyOrganization(
  actor: Profile | null | undefined,
  organizationId: string,
  nextStatus: OrgVerificationStatus,
  notes?: string
): OrganizationRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only ADMIN can verify, suspend, or reject organizations.');
  }

  const store = getPhase2Store();
  const idx = store.organizations.findIndex((o) => o.id === organizationId);
  if (idx === -1) {
    throw new Phase2ValidationError('Organization not found.');
  }

  const target = store.organizations[idx];
  if (target.created_by === verifiedActor.id && nextStatus === 'VERIFIED') {
    throw new Phase2AuthorizationError(
      'Self-verification prohibited: an administrator cannot approve an organization they created.'
    );
  }

  const now = new Date().toISOString();
  const updated: OrganizationRecord = {
    ...target,
    verification_status: nextStatus,
    verified_by: verifiedActor.id,
    verified_at: now,
    verification_notes: notes?.trim() || null,
  };

  store.organizations[idx] = updated;
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'VERIFY_ORGANIZATION',
      entity_type: 'organizations',
      entity_id: organizationId,
      notes: `Set "${updated.name}" status to ${nextStatus}${notes ? ` (${notes.trim()})` : ''}`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return updated;
}

export function assignOrgMembership(
  actor: Profile | null | undefined,
  organizationId: string,
  targetProfileId: string,
  memberRole: OrgMemberRole
): OrganizationMembershipRecord {
  const verifiedActor = requireApprovedActor(actor);
  requireOrgAuthority(verifiedActor, organizationId, ['ORG_ADMIN']);

  const store = getPhase2Store();
  const now = new Date().toISOString();
  const existingIdx = store.memberships.findIndex(
    (m) => m.organization_id === organizationId && m.profile_id === targetProfileId
  );

  const nextRecord: OrganizationMembershipRecord = {
    id: existingIdx >= 0 ? store.memberships[existingIdx].id : newPhase2Id('mem'),
    organization_id: organizationId,
    profile_id: targetProfileId,
    member_role: memberRole,
    status: 'ACTIVE',
    granted_by: verifiedActor.id,
    created_at: existingIdx >= 0 ? store.memberships[existingIdx].created_at : now,
  };

  if (existingIdx >= 0) {
    store.memberships[existingIdx] = nextRecord;
  } else {
    store.memberships = [...store.memberships, nextRecord];
  }

  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'ASSIGN_ORG_MEMBERSHIP',
      entity_type: 'organization_memberships',
      entity_id: nextRecord.id,
      notes: `Assigned profile ${targetProfileId} as ${memberRole} in org ${organizationId}`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return nextRecord;
}

export function listOrganizationsForActor(actor?: Profile | null): OrganizationRecord[] {
  const store = getPhase2Store();
  if (actor?.role === 'ADMIN') {
    return store.organizations;
  }

  return store.organizations.filter((org) => {
    if (org.verification_status === 'VERIFIED') return true;
    if (!actor) return false;
    if (org.created_by === actor.id) return true;
    return Boolean(getActiveMembership(actor.id, org.id));
  });
}

export function listManagedOrganizationsForActor(actor?: Profile | null): OrganizationRecord[] {
  const store = getPhase2Store();
  if (!actor) return [];
  if (actor.role === 'ADMIN') {
    return store.organizations;
  }

  const ownedOrMember = store.organizations.filter(
    (org) => org.created_by === actor.id || Boolean(getActiveMembership(actor.id, org.id))
  );
  if (ownedOrMember.length > 0) {
    return ownedOrMember;
  }
  if (actor.id === 'demo-ngo-id') {
    return store.organizations.filter(
      (org) => org.id === 'org-himalayan-aid' || org.created_by === 'demo-ngo'
    );
  }
  return [];
}

export function listOrgMemberships(
  actor: Profile | null | undefined,
  organizationId: string
): OrganizationMembershipRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  requireOrgAuthority(verifiedActor, organizationId, ['ORG_ADMIN', 'COORDINATOR']);
  const store = getPhase2Store();
  return store.memberships.filter((m) => m.organization_id === organizationId && m.status === 'ACTIVE');
}

export function createReliefProject(
  actor: Profile | null | undefined,
  organizationId: string,
  input: CreateReliefProjectInput
): ReliefProjectRecord {
  const verifiedActor = requireApprovedActor(actor);
  const org = requireOrgAuthority(verifiedActor, organizationId, ['ORG_ADMIN', 'COORDINATOR']);
  requireVerifiedOrg(org);

  if (!input.title.trim()) {
    throw new Phase2ValidationError('Project title is required.');
  }

  const isGeneral = Boolean(input.is_general_humanitarian);
  if (!input.disaster_id && !isGeneral) {
    throw new Phase2ValidationError(
      'Project must either belong to a disaster or be explicitly marked as general humanitarian.'
    );
  }

  const store = getPhase2Store();
  if (input.disaster_id && !store.disasters.some((d) => d.id === input.disaster_id)) {
    throw new Phase2ValidationError('Referenced disaster_id not found.');
  }

  const now = new Date().toISOString();
  const project: ReliefProjectRecord = {
    id: newPhase2Id('proj'),
    disaster_id: input.disaster_id,
    organization_id: organizationId,
    location_id: input.location_id || null,
    title: input.title.trim(),
    description: input.description.trim(),
    is_general_humanitarian: isGeneral,
    status: input.status || 'ACTIVE',
    created_by: verifiedActor.id,
    created_at: now,
  };

  store.projects = [project, ...store.projects];
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'CREATE_RELIEF_PROJECT',
      entity_type: 'relief_projects',
      entity_id: project.id,
      notes: `Created project "${project.title}" under ${org.name}`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return project;
}

export function listProjectsForActor(
  actor: Profile | null | undefined,
  organizationIdFilter?: string
): ReliefProjectRecord[] {
  const store = getPhase2Store();
  return store.projects.filter((proj) => {
    if (organizationIdFilter && proj.organization_id !== organizationIdFilter) {
      return false;
    }
    if (actor?.role === 'ADMIN') return true;
    if (actor && getActiveMembership(actor.id, proj.organization_id)) {
      return true;
    }
    const org = store.organizations.find((o) => o.id === proj.organization_id);
    return proj.status === 'ACTIVE' && org?.verification_status === 'VERIFIED';
  });
}

export function publishReliefRequirement(
  actor: Profile | null | undefined,
  organizationId: string,
  input: PublishRequirementInput
): ReliefRequirementRecord {
  const verifiedActor = requireApprovedActor(actor);
  const org = requireOrgAuthority(verifiedActor, organizationId, ['ORG_ADMIN', 'COORDINATOR']);
  requireVerifiedOrg(org);

  if (!input.title.trim() || input.target_quantity <= 0 || !input.unit.trim()) {
    throw new Phase2ValidationError('Requirement title, positive target quantity, and unit are required.');
  }

  const store = getPhase2Store();
  if (!store.disasters.some((d) => d.id === input.disaster_id)) {
    throw new Phase2ValidationError('Referenced disaster_id not found.');
  }

  const now = new Date().toISOString();
  const req: ReliefRequirementRecord = {
    id: newPhase2Id('req'),
    disaster_id: input.disaster_id,
    project_id: input.project_id || null,
    organization_id: organizationId,
    location_id: input.location_id || null,
    title: input.title.trim(),
    category: input.category,
    target_quantity: input.target_quantity,
    unit: input.unit.trim(),
    fulfilled_quantity: 0,
    required_verified_skill: input.required_verified_skill?.trim() || null,
    safety_tier: input.safety_tier || 'STANDARD',
    participation_mode: input.participation_mode || 'FIELD',
    status: 'OPEN',
    claimed_by_org_id: null,
    created_by: verifiedActor.id,
    created_at: now,
  };

  store.requirements = [req, ...store.requirements];
  store.updates = [
    {
      id: newPhase2Id('upd'),
      requirement_id: req.id,
      organization_id: organizationId,
      actor_profile_id: verifiedActor.id,
      update_type: 'CREATED',
      quantity_delta: 0,
      note: `Published requirement: ${req.target_quantity} ${req.unit}`,
      created_at: now,
    },
    ...store.updates,
  ];
  store.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'PUBLISH_RELIEF_REQUIREMENT',
      entity_type: 'relief_requirements',
      entity_id: req.id,
      notes: `Published ${req.title} (${req.target_quantity} ${req.unit})`,
      created_at: now,
    },
    ...store.auditLogs,
  ];
  savePhase2Store(store);
  return req;
}

export function claimReliefRequirement(
  actor: Profile | null | undefined,
  claimingOrgId: string,
  requirementId: string,
  note?: string
): ReliefRequirementRecord {
  const verifiedActor = requireApprovedActor(actor);
  const org = requireOrgAuthority(verifiedActor, claimingOrgId, ['ORG_ADMIN', 'COORDINATOR']);
  requireVerifiedOrg(org);

  const store = getPhase2Store();
  const idx = store.requirements.findIndex((r) => r.id === requirementId);
  if (idx === -1) {
    throw new Phase2ValidationError('Relief requirement not found.');
  }

  const current = store.requirements[idx];
  if (current.status !== 'OPEN') {
    throw new Phase2ValidationError(`Requirement cannot be claimed from status "${current.status}".`);
  }

  const now = new Date().toISOString();
  const updated: ReliefRequirementRecord = {
    ...current,
    status: 'CLAIMED',
    claimed_by_org_id: claimingOrgId,
  };
  store.requirements[idx] = updated;
  store.updates = [
    {
      id: newPhase2Id('upd'),
      requirement_id: requirementId,
      organization_id: claimingOrgId,
      actor_profile_id: verifiedActor.id,
      update_type: 'CLAIMED',
      quantity_delta: 0,
      note: note?.trim() || `Claimed by ${org.name}`,
      created_at: now,
    },
    ...store.updates,
  ];
  savePhase2Store(store);
  return updated;
}

export function recordRequirementProgress(
  actor: Profile | null | undefined,
  actingOrgId: string,
  requirementId: string,
  quantityDelta: number,
  note?: string
): ReliefRequirementRecord {
  const verifiedActor = requireApprovedActor(actor);
  const org = requireOrgAuthority(verifiedActor, actingOrgId, ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']);
  requireVerifiedOrg(org);

  if (quantityDelta <= 0) {
    throw new Phase2ValidationError('Quantity progress increment must be positive.');
  }

  const store = getPhase2Store();
  const idx = store.requirements.findIndex((r) => r.id === requirementId);
  if (idx === -1) {
    throw new Phase2ValidationError('Relief requirement not found.');
  }

  const current = store.requirements[idx];
  const isAuthorizedParty =
    verifiedActor.role === 'ADMIN' ||
    current.organization_id === actingOrgId ||
    current.claimed_by_org_id === actingOrgId;

  if (!isAuthorizedParty) {
    throw new Phase2AuthorizationError(
      'Cross-organization isolation violation: unrelated organizations cannot update another NGO requirement.'
    );
  }

  const nextFulfilled = Math.min(current.target_quantity, current.fulfilled_quantity + quantityDelta);
  const nextStatus = nextFulfilled >= current.target_quantity ? 'FULFILLED' : 'PARTIAL';
  const now = new Date().toISOString();

  const updated: ReliefRequirementRecord = {
    ...current,
    fulfilled_quantity: nextFulfilled,
    status: nextStatus,
  };
  store.requirements[idx] = updated;
  store.updates = [
    {
      id: newPhase2Id('upd'),
      requirement_id: requirementId,
      organization_id: actingOrgId,
      actor_profile_id: verifiedActor.id,
      update_type: nextStatus === 'FULFILLED' ? 'FULFILLED' : 'PROGRESS',
      quantity_delta: quantityDelta,
      note: note?.trim() || `Logged +${quantityDelta} ${current.unit}`,
      created_at: now,
    },
    ...store.updates,
  ];
  savePhase2Store(store);
  return updated;
}

export function listReliefRequirements(disasterId?: string): ReliefRequirementRecord[] {
  const store = getPhase2Store();
  return store.requirements.filter((r) => (!disasterId || r.disaster_id === disasterId));
}

export function listRequirementUpdatesForOrg(
  actor: Profile | null | undefined,
  organizationId: string,
  requirementId?: string
): RequirementUpdateRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  requireOrgAuthority(verifiedActor, organizationId);

  const store = getPhase2Store();
  return store.updates.filter((u) => {
    if (u.organization_id !== organizationId) return false;
    if (requirementId && u.requirement_id !== requirementId) return false;
    return true;
  });
}

export function listPhase2AuditLogs(actor: Profile | null | undefined): Phase2AuditLogRecord[] {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only ADMIN can read system audit logs.');
  }
  return getPhase2Store().auditLogs;
}
