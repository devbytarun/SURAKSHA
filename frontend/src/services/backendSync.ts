import type {
  AttendanceEventRecord,
  Case,
  CaseStatus,
  CredentialVerificationStatus,
  CsrProjectImpactSummary,
  DisasterLocationRecord,
  DisasterRecord,
  IntegrationEventRecord,
  OrganizationMembershipRecord,
  OrganizationRecord,
  OrgVerificationStatus,
  PersonAttributes,
  Phase2AuditLogRecord,
  Profile,
  ReliefDeliveryRecord,
  ReliefProjectRecord,
  ReliefRequirementRecord,
  Report,
  ServiceLedgerEntry,
  ShiftMatchEvaluation,
  SiteChallengeRecord,
  SponsorAllocationRecord,
  UserRole,
  VerificationStatus,
  VolunteerApplicationRecord,
  VolunteerAssignmentRecord,
  VolunteerCredentialRecord,
  VolunteerProfileRecord,
  VolunteerShiftRecord,
  VolunteerSkillRecord,
  VolunteerVerificationStatus,
} from '../types/index.ts';
import { apiRequest, canUseBackendApi, getAuthToken } from '../lib/apiClient.ts';
import { notifyStoreUpdated } from '../lib/storeEvents.ts';
import { getLocalCases, replaceLocalCases, type FullCaseData } from './caseService.ts';
import {
  getPhase2Store,
  savePhase2Store,
  type Phase2StoreState,
} from './phase2Store.ts';
import { getPhase3Store, savePhase3Store } from './phase3VolunteerStore.ts';
import { getPhase4Store, savePhase4Store } from './phase4AssignmentStore.ts';
import {
  getOfflineAttendanceDraftsStore,
  resetPhase6AttendanceStore,
  saveOfflineAttendanceDraftsStore,
  savePhase6Store,
} from './phase6AttendanceStore.ts';
import { getPhase7Store, savePhase7Store } from './phase7Store.ts';
import {
  addDisasterLocation,
  createDisaster,
  type AddDisasterLocationInput,
  type CreateDisasterInput,
} from './disasterService.ts';
import {
  claimReliefRequirement,
  createReliefProject,
  publishReliefRequirement,
  recordRequirementProgress,
  registerOrganization,
  verifyOrganization,
  type CreateReliefProjectInput,
  type PublishRequirementInput,
  type RegisterOrganizationInput,
} from './orgService.ts';
import {
  addVolunteerSkill,
  listVolunteersForReview,
  registerOrUpdateVolunteerProfile,
  reviewVolunteerCredential,
  submitVolunteerCredential,
  verifyVolunteerProfile,
  type AddVolunteerSkillInput,
  type RegisterVolunteerInput,
  type SubmitCredentialInput,
} from './volunteerService.ts';
import {
  applyToShift,
  createDirectAssignment,
  createVolunteerShift,
  listApplicationsForOrg,
  matchVolunteersForShift,
  respondToAssignment,
  reviewApplicationAndAssign,
  type CreateShiftInput,
} from './assignmentService.ts';
import {
  flushOfflineAttendanceDrafts,
  issueSiteChallenge,
  listOrgPendingAttendanceAssignments,
  recordAttendanceEvent,
  reviewAndApproveAttendance,
  type RecordAttendanceInput,
} from './attendanceService.ts';
import {
  confirmReliefDelivery,
  submitReliefDelivery,
  type SubmitReliefDeliveryInput,
} from './reliefDeliveryService.ts';
import {
  getIntegrationEventsStore,
  recordVerificationIntegrationDecision,
  replaceIntegrationEvents,
  resetCoordinationStore,
  submitCityMissingAssistance,
  submitVolunteerFoundReport,
  type CityMissingAssistanceInput,
  type VolunteerFoundReportInput,
} from './coordinationService.ts';
import {
  getCommandCenterSummary,
  getCsrImpactSummaries,
  type CommandCenterFilters,
} from './csrService.ts';

export type CommandCenterSummary = ReturnType<typeof getCommandCenterSummary>;

export interface BackendAttendanceEvent extends AttendanceEventRecord {
  fence_status?: 'INSIDE_FENCE' | 'BORDERLINE_REVIEW' | 'OUTSIDE_FENCE' | 'UNVERIFIED_GPS' | string;
  distance_from_site_km?: number | null;
}

export interface BackendAttendanceQueueRow {
  assignment_id: string;
  shift_title: string;
  stipend_inr?: number;
  volunteer_name: string;
  volunteer_profile_id: string;
  check_in: BackendAttendanceEvent | null;
  check_out: BackendAttendanceEvent | null;
  ledger: ServiceLedgerEntry | null;
}

export interface BackendVolunteerBundle {
  profile: VolunteerProfileRecord;
  skills: VolunteerSkillRecord[];
  credentials: VolunteerCredentialRecord[];
}

interface RawCaseBundle {
  case: Case;
  report: Report | null;
  attributes: PersonAttributes | null;
  media?: FullCaseData['media'];
}

let cachedCommandSummary: CommandCenterSummary | null = null;
let cachedCsrImpact: CsrProjectImpactSummary[] | null = null;
let cachedAttendanceQueueByOrg = new Map<string, BackendAttendanceQueueRow[]>();
let cachedMyAttendanceSummary: {
  verifiedMinutes: number;
  verifiedHours: number;
  pendingAssignmentsCount: number;
  entries: ServiceLedgerEntry[];
} | null = null;
let hydrationSeq = 0;

function isBackendAuthenticated(): boolean {
  return canUseBackendApi() && Boolean(getAuthToken());
}

function normalizeCaseBundle(raw: RawCaseBundle): FullCaseData {
  const c = raw.case;
  const fallbackRepId = `rep-masked-${c.id}`;
  const report: Report = raw.report
    ? {
        ...raw.report,
        case_id: raw.report.case_id ?? c.id,
      }
    : {
        id: fallbackRepId,
        case_id: c.id,
        reporter_id: null,
        source_type: null,
        comm_status: 'UNKNOWN',
        report_notes: null,
        found_location: null,
        found_at: c.created_at,
        referral_info: null,
        created_at: c.created_at,
        updated_at: c.updated_at,
      };

  const attributes: PersonAttributes = raw.attributes
    ? { ...raw.attributes }
    : {
        id: `attr-masked-${c.id}`,
        report_id: report.id,
        full_name: null,
        alternative_names: null,
        age: null,
        approximate_age: null,
        gender: null,
        date_of_birth: null,
        blood_group: null,
        height_cm: null,
        weight_kg: null,
        build: null,
        hair_description: null,
        hair_colour: null,
        eye_colour: null,
        skin_description: null,
        birthmarks: null,
        scars: null,
        tattoos: null,
        anatomical_features: null,
        clothing: null,
        footwear: null,
        accessories: null,
        belongings: null,
        identifying_clue: null,
        condition_status: null,
      };

  return { case: c, report, attributes, media: raw.media ?? null };
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

function syncAllocationsFromImpact(impact: CsrProjectImpactSummary[], profile?: Profile | null) {
  const p7 = getPhase7Store();
  const allocations: SponsorAllocationRecord[] = impact.map((item) => ({
    id: item.allocation_id,
    sponsor_name: item.sponsor_name,
    sponsor_profile_id: profile?.role === 'CSR' ? profile.id : 'demo-csr-id',
    project_id: item.project_id,
    organization_id: item.organization_id,
    disaster_id: item.disaster_id,
    reporting_period: item.reporting_period,
    committed_scope_note: item.committed_scope_note,
    created_by: 'demo-admin-id',
    created_at: new Date().toISOString(),
  }));
  savePhase7Store({ ...p7, allocations });
}

export function clearBackendSyncCaches(): void {
  cachedCommandSummary = null;
  cachedCsrImpact = null;
  cachedAttendanceQueueByOrg = new Map();
  cachedMyAttendanceSummary = null;
}

export function resetUserScopedStores(): void {
  clearBackendSyncCaches();

  const p2 = getPhase2Store();
  savePhase2Store({
    ...p2,
    memberships: [],
    auditLogs: [],
  });

  savePhase3Store({
    profiles: [],
    skills: [],
    credentials: [],
  });

  const p4 = getPhase4Store();
  savePhase4Store({
    ...p4,
    applications: [],
    assignments: [],
  });

  resetPhase6AttendanceStore();
  resetCoordinationStore();

  const p7 = getPhase7Store();
  savePhase7Store({
    ...p7,
    deliveries: [],
  });
}

export async function hydratePublicFromBackend(
  activeProfile?: Profile | null,
  expectedSeq?: number
): Promise<void> {
  if (!canUseBackendApi()) return;

  const seq = expectedSeq ?? ++hydrationSeq;
  const isCsr = activeProfile?.role === 'CSR';

  if (!activeProfile) {
    resetUserScopedStores();
  }

  const [
    disastersRes,
    locationsRes,
    orgsRes,
    reqsRes,
    shiftsRes,
    casesRes,
    csrRes,
    cmdRes,
  ] = await Promise.allSettled([
    apiRequest<{ disasters: DisasterRecord[] }>('/api/disasters'),
    apiRequest<{ locations: DisasterLocationRecord[] }>('/api/disasters/all/locations'),
    apiRequest<{ organizations: OrganizationRecord[] }>('/api/organizations'),
    apiRequest<{ requirements: ReliefRequirementRecord[] }>('/api/organizations/requirements/list'),
    apiRequest<{ shifts: VolunteerShiftRecord[] }>('/api/shifts'),
    isCsr
      ? Promise.resolve({ cases: [] as RawCaseBundle[] })
      : apiRequest<{ cases: RawCaseBundle[] }>('/api/cases'),
    apiRequest<{ impact: CsrProjectImpactSummary[] }>('/api/governance/csr/impact'),
    apiRequest<{ summary: CommandCenterSummary }>('/api/governance/command/summary'),
  ]);

  if (seq !== hydrationSeq) return;

  const p2: Phase2StoreState = { ...getPhase2Store() };
  if (disastersRes.status === 'fulfilled' && Array.isArray(disastersRes.value.disasters)) {
    p2.disasters = disastersRes.value.disasters;
  }
  if (locationsRes.status === 'fulfilled' && Array.isArray(locationsRes.value.locations)) {
    p2.locations = locationsRes.value.locations;
  }
  if (orgsRes.status === 'fulfilled' && Array.isArray(orgsRes.value.organizations)) {
    p2.organizations = orgsRes.value.organizations;
  }
  if (reqsRes.status === 'fulfilled' && Array.isArray(reqsRes.value.requirements)) {
    p2.requirements = reqsRes.value.requirements;
  }

  // Hydrate projects for visible organizations
  if (p2.organizations.length > 0) {
    const projectResponses = await Promise.allSettled(
      p2.organizations.map((org) =>
        apiRequest<{ projects: ReliefProjectRecord[] }>(`/api/organizations/${org.id}/projects`)
      )
    );
    if (seq !== hydrationSeq) return;
    const allProjects: ReliefProjectRecord[] = [];
    let anySucceeded = false;
    for (const r of projectResponses) {
      if (r.status === 'fulfilled' && Array.isArray(r.value.projects)) {
        anySucceeded = true;
        allProjects.push(...r.value.projects);
      }
    }
    if (anySucceeded) {
      p2.projects = dedupeById(allProjects);
    }
  }

  savePhase2Store(p2);

  if (shiftsRes.status === 'fulfilled' && Array.isArray(shiftsRes.value.shifts)) {
    const p4 = getPhase4Store();
    savePhase4Store({ ...p4, shifts: shiftsRes.value.shifts });
  }

  if (isCsr) {
    replaceLocalCases([]);
  } else if (casesRes.status === 'fulfilled' && Array.isArray(casesRes.value.cases)) {
    replaceLocalCases(casesRes.value.cases.map(normalizeCaseBundle));
  }

  if (csrRes.status === 'fulfilled' && Array.isArray(csrRes.value.impact)) {
    cachedCsrImpact = csrRes.value.impact;
    syncAllocationsFromImpact(csrRes.value.impact, activeProfile);
  }

  if (cmdRes.status === 'fulfilled' && cmdRes.value.summary) {
    cachedCommandSummary = cmdRes.value.summary;
  }

  notifyStoreUpdated();
}

export async function hydrateAllFromBackend(profile: Profile | null): Promise<void> {
  if (!canUseBackendApi()) return;

  const seq = ++hydrationSeq;

  await hydratePublicFromBackend(profile, seq);
  if (seq !== hydrationSeq) return;

  if (!profile || !getAuthToken()) {
    resetUserScopedStores();
    notifyStoreUpdated();
    return;
  }

  // Always start clean on user-scoped caches when switching accounts
  cachedAttendanceQueueByOrg = new Map();
  cachedMyAttendanceSummary = null;

  const isApproved = profile.verification_status === 'APPROVED';
  const isAdmin = isApproved && profile.role === 'ADMIN';
  const canReadIntegrationEvents =
    isApproved && ['REVIEWER', 'ADMIN', 'NGO', 'HOSPITAL'].includes(profile.role);

  const [membershipsRes, volMeRes, myAssignRes, mySummaryRes, auditRes, intEventsRes] =
    await Promise.allSettled([
      apiRequest<{ memberships: OrganizationMembershipRecord[] }>('/api/organizations/memberships/my'),
      apiRequest<{
        profile: VolunteerProfileRecord | null;
        skills: VolunteerSkillRecord[];
        credentials: VolunteerCredentialRecord[];
      }>('/api/volunteers/me'),
      apiRequest<{
        applications: VolunteerApplicationRecord[];
        assignments: VolunteerAssignmentRecord[];
      }>('/api/shifts/assignments/my'),
      apiRequest<{
        verifiedMinutes: number;
        verifiedHours: number;
        pendingAssignmentsCount: number;
        entries: ServiceLedgerEntry[];
      }>('/api/attendance/my-summary'),
      isAdmin
        ? apiRequest<{ auditLogs: Phase2AuditLogRecord[] }>('/api/governance/audit-logs')
        : Promise.resolve(null),
      canReadIntegrationEvents
        ? apiRequest<{ events: IntegrationEventRecord[] }>('/api/governance/integration-events')
        : Promise.resolve(null),
    ]);

  if (seq !== hydrationSeq) return;

  // 1. Memberships + Audit Logs -> Phase2Store
  const p2 = getPhase2Store();
  let hydratedMemberships: OrganizationMembershipRecord[] = [];
  if (membershipsRes.status === 'fulfilled' && Array.isArray(membershipsRes.value.memberships)) {
    hydratedMemberships = membershipsRes.value.memberships;
    p2.memberships = hydratedMemberships;
  } else {
    p2.memberships = [];
  }
  if (auditRes.status === 'fulfilled' && auditRes.value && Array.isArray(auditRes.value.auditLogs)) {
    p2.auditLogs = auditRes.value.auditLogs;
  } else if (!isAdmin) {
    p2.auditLogs = [];
  }
  savePhase2Store(p2);

  // 2. Volunteer profile / skills / credentials -> Phase3Store
  const nextP3 = {
    profiles: [] as VolunteerProfileRecord[],
    skills: [] as VolunteerSkillRecord[],
    credentials: [] as VolunteerCredentialRecord[],
  };

  if (volMeRes.status === 'fulfilled' && volMeRes.value.profile) {
    nextP3.profiles.push(volMeRes.value.profile);
    nextP3.skills.push(...(volMeRes.value.skills || []));
    nextP3.credentials.push(...(volMeRes.value.credentials || []));
  }

  // 3. My applications & assignments -> Phase4Store
  const p4 = getPhase4Store();
  let myAssignments: VolunteerAssignmentRecord[] = [];
  let myApplications: VolunteerApplicationRecord[] = [];
  if (myAssignRes.status === 'fulfilled') {
    myApplications = myAssignRes.value.applications || [];
    myAssignments = myAssignRes.value.assignments || [];
  }

  // 4. Attendance events & ledger -> Phase6Store
  const p6Events: AttendanceEventRecord[] = [];
  const p6Challenges: SiteChallengeRecord[] = [];
  let p6Ledger: ServiceLedgerEntry[] = [];

  if (mySummaryRes.status === 'fulfilled') {
    cachedMyAttendanceSummary = {
      verifiedMinutes: mySummaryRes.value.verifiedMinutes || 0,
      verifiedHours: mySummaryRes.value.verifiedHours || 0,
      pendingAssignmentsCount: mySummaryRes.value.pendingAssignmentsCount || 0,
      entries: mySummaryRes.value.entries || [],
    };
    p6Ledger = [...(mySummaryRes.value.entries || [])];
  }

  if (profile.role !== 'CSR' && myAssignments.length > 0) {
    const attResults = await Promise.allSettled(
      myAssignments.map((a) =>
        apiRequest<{ events: BackendAttendanceEvent[] }>(`/api/attendance/assignment/${a.id}`)
      )
    );
    if (seq !== hydrationSeq) return;
    for (const r of attResults) {
      if (r.status === 'fulfilled' && Array.isArray(r.value.events)) {
        p6Events.push(...r.value.events);
      }
    }
  }

  // 5. Org-scoped private fetches (strictly scoped to active memberships or all verified orgs for ADMIN)
  const activeMemberOrgIds = new Set(
    hydratedMemberships
      .filter((m) => m.profile_id === profile.id && m.status === 'ACTIVE')
      .map((m) => m.organization_id)
  );
  const coordinatorOrgIds = new Set(
    hydratedMemberships
      .filter(
        (m) =>
          m.profile_id === profile.id &&
          m.status === 'ACTIVE' &&
          ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'].includes(m.member_role)
      )
      .map((m) => m.organization_id)
  );

  const memberOrgs = isApproved
    ? p2.organizations.filter((o) => isAdmin || activeMemberOrgIds.has(o.id))
    : [];
  const verifiedCoordinatorOrgs = isApproved
    ? p2.organizations.filter(
        (o) => o.verification_status === 'VERIFIED' && (isAdmin || coordinatorOrgIds.has(o.id))
      )
    : [];

  // Volunteers list for ADMIN or approved org coordinators
  if (isAdmin || (isApproved && verifiedCoordinatorOrgs.length > 0 && ['NGO', 'HOSPITAL'].includes(profile.role))) {
    try {
      const volsRes = await apiRequest<{ volunteers: BackendVolunteerBundle[] }>('/api/volunteers');
      if (seq !== hydrationSeq) return;
      for (const b of volsRes.volunteers || []) {
        nextP3.profiles.push(b.profile);
        nextP3.skills.push(...(b.skills || []));
        nextP3.credentials.push(...(b.credentials || []));
      }
    } catch {
      // Non-fatal
    }
  }

  if (seq !== hydrationSeq) return;

  nextP3.profiles = dedupeById(nextP3.profiles);
  nextP3.skills = dedupeById(nextP3.skills);
  nextP3.credentials = dedupeById(nextP3.credentials);
  savePhase3Store(nextP3);

  // Deliveries for member orgs
  const p7 = getPhase7Store();
  let hydratedDeliveries: ReliefDeliveryRecord[] = [];
  if (memberOrgs.length > 0) {
    const delivResults = await Promise.allSettled(
      memberOrgs.map((org) =>
        apiRequest<{ deliveries: ReliefDeliveryRecord[] }>(`/api/organizations/${org.id}/deliveries`)
      )
    );
    if (seq !== hydrationSeq) return;
    for (const r of delivResults) {
      if (r.status === 'fulfilled' && Array.isArray(r.value.deliveries)) {
        hydratedDeliveries.push(...r.value.deliveries);
      }
    }
  }
  savePhase7Store({ ...p7, deliveries: dedupeById(hydratedDeliveries) });

  // Org applications, challenges, and attendance queue for verified coordinator orgs
  const orgApplications: VolunteerApplicationRecord[] = [];
  if (verifiedCoordinatorOrgs.length > 0) {
    await Promise.allSettled(
      verifiedCoordinatorOrgs.map(async (org) => {
        const hasAdminOrCoord =
          isAdmin ||
          hydratedMemberships.some(
            (m) =>
              m.organization_id === org.id &&
              m.profile_id === profile.id &&
              m.status === 'ACTIVE' &&
              ['ORG_ADMIN', 'COORDINATOR'].includes(m.member_role)
          );

        const [appsR, chalR, queueR] = await Promise.allSettled([
          hasAdminOrCoord
            ? apiRequest<{ applications: VolunteerApplicationRecord[] }>(
                `/api/shifts/applications/org/${org.id}`
              )
            : Promise.resolve({ applications: [] as VolunteerApplicationRecord[] }),
          apiRequest<{ challenges: SiteChallengeRecord[] }>(
            `/api/attendance/challenges/org/${org.id}`
          ),
          apiRequest<{ queue: BackendAttendanceQueueRow[] }>(`/api/attendance/org/${org.id}/queue`),
        ]);

        if (seq !== hydrationSeq) return;

        if (appsR.status === 'fulfilled' && Array.isArray(appsR.value.applications)) {
          orgApplications.push(...appsR.value.applications);
        }
        if (chalR.status === 'fulfilled' && Array.isArray(chalR.value.challenges)) {
          p6Challenges.push(...chalR.value.challenges);
        }
        if (queueR.status === 'fulfilled' && Array.isArray(queueR.value.queue)) {
          cachedAttendanceQueueByOrg.set(org.id, queueR.value.queue);
          for (const row of queueR.value.queue) {
            if (row.check_in) p6Events.push(row.check_in);
            if (row.check_out) p6Events.push(row.check_out);
            if (row.ledger) p6Ledger.push(row.ledger);
          }
        }
      })
    );
  }

  if (seq !== hydrationSeq) return;

  savePhase4Store({
    ...p4,
    applications: dedupeById([...myApplications, ...orgApplications]),
    assignments: dedupeById(myAssignments),
  });

  savePhase6Store({
    challenges: dedupeById(p6Challenges),
    events: dedupeById(p6Events),
    ledger: dedupeById(p6Ledger),
  });

  if (canReadIntegrationEvents) {
    if (intEventsRes.status === 'fulfilled' && intEventsRes.value && Array.isArray(intEventsRes.value.events)) {
      replaceIntegrationEvents(intEventsRes.value.events);
    }
  } else {
    replaceIntegrationEvents([]);
  }

  notifyStoreUpdated();
}

// ======================== READ / SUMMARY HELPERS ========================

export function getHydratedCommandSummary(filters?: CommandCenterFilters): CommandCenterSummary {
  const hasFilter = Boolean(
    (filters?.disasterId && filters.disasterId !== 'ALL') ||
      (filters?.organizationId && filters.organizationId !== 'ALL') ||
      (filters?.city && filters.city.trim()) ||
      (filters?.status && filters.status !== 'ALL')
  );
  if (!hasFilter && canUseBackendApi() && cachedCommandSummary) {
    return cachedCommandSummary;
  }
  return getCommandCenterSummary(filters);
}

export async function fetchCommandCenterSummary(
  filters?: CommandCenterFilters
): Promise<CommandCenterSummary> {
  if (!canUseBackendApi()) {
    return getCommandCenterSummary(filters);
  }
  const params = new URLSearchParams();
  if (filters?.disasterId && filters.disasterId !== 'ALL') params.set('disasterId', filters.disasterId);
  if (filters?.organizationId && filters.organizationId !== 'ALL') {
    params.set('organizationId', filters.organizationId);
  }
  if (filters?.city?.trim()) params.set('city', filters.city.trim());
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  const qs = params.toString();
  const res = await apiRequest<{ summary: CommandCenterSummary }>(
    `/api/governance/command/summary${qs ? `?${qs}` : ''}`
  );
  if (!qs) {
    cachedCommandSummary = res.summary;
  }
  return res.summary;
}

export function getHydratedCsrImpact(
  actor?: Profile | null,
  filters?: { disasterId?: string; reportingPeriod?: string }
): CsrProjectImpactSummary[] {
  if (canUseBackendApi() && cachedCsrImpact) {
    return cachedCsrImpact.filter((item) => {
      if (filters?.disasterId && filters.disasterId !== 'ALL' && item.disaster_id !== filters.disasterId) {
        return false;
      }
      if (
        filters?.reportingPeriod &&
        filters.reportingPeriod !== 'ALL' &&
        item.reporting_period !== filters.reportingPeriod
      ) {
        return false;
      }
      return true;
    });
  }
  return getCsrImpactSummaries(actor, filters);
}

export function getHydratedMyAttendanceSummary(): {
  verifiedMinutes: number;
  verifiedHours: number;
  pendingAssignmentsCount: number;
  entries: ServiceLedgerEntry[];
} | null {
  return canUseBackendApi() ? cachedMyAttendanceSummary : null;
}

export function getHydratedAttendanceQueue(
  actor: Profile | null | undefined,
  organizationId: string
): BackendAttendanceQueueRow[] {
  if (canUseBackendApi() && cachedAttendanceQueueByOrg.has(organizationId)) {
    return cachedAttendanceQueueByOrg.get(organizationId) || [];
  }
  return listOrgPendingAttendanceAssignments(actor, organizationId);
}

// ======================== WRITE-THROUGH MUTATIONS ========================

export async function apiCreateDisaster(
  actor: Profile | null | undefined,
  input: CreateDisasterInput
): Promise<DisasterRecord> {
  if (!isBackendAuthenticated()) {
    const created = createDisaster(actor, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ disaster: DisasterRecord }>('/api/disasters', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const p2 = getPhase2Store();
  p2.disasters = dedupeById([res.disaster, ...p2.disasters]);
  savePhase2Store(p2);
  await hydratePublicFromBackend(actor);
  return res.disaster;
}

export async function apiAddDisasterLocation(
  actor: Profile | null | undefined,
  input: AddDisasterLocationInput
): Promise<DisasterLocationRecord> {
  if (!isBackendAuthenticated()) {
    const created = addDisasterLocation(actor, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ location: DisasterLocationRecord }>(
    `/api/disasters/${input.disaster_id}/locations`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  const p2 = getPhase2Store();
  p2.locations = dedupeById([res.location, ...p2.locations]);
  savePhase2Store(p2);
  await hydratePublicFromBackend(actor);
  return res.location;
}

export async function apiRegisterOrganization(
  actor: Profile | null | undefined,
  input: RegisterOrganizationInput
): Promise<{ organization: OrganizationRecord; membership: OrganizationMembershipRecord }> {
  if (!isBackendAuthenticated()) {
    const res = registerOrganization(actor, input);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{
    organization: OrganizationRecord;
    membership: OrganizationMembershipRecord;
  }>('/api/organizations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const p2 = getPhase2Store();
  p2.organizations = dedupeById([res.organization, ...p2.organizations]);
  p2.memberships = dedupeById([...p2.memberships, res.membership]);
  savePhase2Store(p2);
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiVerifyOrganization(
  actor: Profile | null | undefined,
  organizationId: string,
  status: OrgVerificationStatus,
  notes?: string
): Promise<OrganizationRecord> {
  if (!isBackendAuthenticated()) {
    const updated = verifyOrganization(actor, organizationId, status, notes);
    notifyStoreUpdated();
    return updated;
  }
  const res = await apiRequest<{ organization: OrganizationRecord }>(
    `/api/organizations/${organizationId}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    }
  );
  const p2 = getPhase2Store();
  p2.organizations = dedupeById(
    p2.organizations.map((o) => (o.id === organizationId ? res.organization : o))
  );
  savePhase2Store(p2);
  await hydrateAllFromBackend(actor || null);
  return res.organization;
}

export interface AuthUserSummary {
  id: string;
  email?: string | null;
  full_name: string;
  role: UserRole;
  organization_name: string | null;
  verification_status: VerificationStatus;
  phone?: string | null;
  created_at: string;
}

export interface OrgRequestsPayload {
  organization: OrganizationRecord;
  signupAccounts: AuthUserSummary[];
  affiliatedVolunteers: {
    profile: VolunteerProfileRecord;
    skills: VolunteerSkillRecord[];
    credentials: VolunteerCredentialRecord[];
  }[];
  unconsentedAffiliatedCount: number;
  shiftApplications: (VolunteerApplicationRecord & {
    volunteer?: VolunteerProfileRecord | null;
    shift?: VolunteerShiftRecord | null;
  })[];
}

export async function apiUpdateReliefProject(
  _actor: Profile | null | undefined,
  organizationId: string,
  projectId: string,
  input: Pick<ReliefProjectRecord, 'title' | 'description' | 'status'>
): Promise<ReliefProjectRecord> {
  if (!isBackendAuthenticated()) throw new Error('Sign in to the server to edit projects.');
  const res = await apiRequest<{ project: ReliefProjectRecord }>(
    `/api/organizations/${organizationId}/projects/${projectId}`,
    { method: 'PATCH', body: JSON.stringify(input) }
  );
  const store = getPhase2Store();
  store.projects = dedupeById([res.project, ...store.projects]);
  savePhase2Store(store);
  notifyStoreUpdated();
  return res.project;
}

export async function apiCreateReliefProject(
  actor: Profile | null | undefined,
  organizationId: string,
  input: CreateReliefProjectInput
): Promise<ReliefProjectRecord> {
  if (!isBackendAuthenticated()) {
    const created = createReliefProject(actor, organizationId, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ project: ReliefProjectRecord }>(
    `/api/organizations/${organizationId}/projects`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  const p2 = getPhase2Store();
  p2.projects = dedupeById([res.project, ...p2.projects]);
  savePhase2Store(p2);
  await hydrateAllFromBackend(actor || null);
  return res.project;
}

export async function apiFetchAuthUsers(
  actor: Profile | null | undefined
): Promise<AuthUserSummary[]> {
  if (!isBackendAuthenticated() || !actor || actor.role !== 'ADMIN' || actor.verification_status !== 'APPROVED') {
    return [];
  }
  try {
    const res = await apiRequest<{ users: AuthUserSummary[] }>('/api/auth/users');
    return res.users || [];
  } catch {
    return [];
  }
}

export async function apiVerifyAuthUser(
  actor: Profile | null | undefined,
  userId: string,
  verification_status: VerificationStatus,
  reason?: string
): Promise<AuthUserSummary> {
  if (!actor || actor.role !== 'ADMIN' || actor.verification_status !== 'APPROVED') {
    throw new Error('Only an approved ADMIN can approve or reject registered user accounts.');
  }
  const res = await apiRequest<{ profile: AuthUserSummary }>(`/api/auth/users/${userId}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ verification_status, reason }),
  });
  await hydrateAllFromBackend(actor);
  return res.profile;
}

export async function apiFetchOrgRequests(
  actor: Profile | null | undefined,
  organizationId: string
): Promise<OrgRequestsPayload | null> {
  if (!actor || !organizationId) return null;
  if (!isBackendAuthenticated()) {
    const p2 = getPhase2Store();
    const org = p2.organizations.find((o) => o.id === organizationId);
    if (!org) return null;
    let vols: OrgRequestsPayload['affiliatedVolunteers'] = [];
    let apps: OrgRequestsPayload['shiftApplications'] = [];
    try {
      vols = listVolunteersForReview(actor).filter(
        (v) => v.profile.affiliated_org_id === organizationId
      );
      apps = listApplicationsForOrg(actor, organizationId);
    } catch {
      vols = [];
      apps = [];
    }
    return {
      organization: org,
      signupAccounts: [],
      affiliatedVolunteers: vols,
      unconsentedAffiliatedCount: 0,
      shiftApplications: apps,
    };
  }
  try {
    return await apiRequest<OrgRequestsPayload>(`/api/organizations/${organizationId}/requests`);
  } catch {
    return null;
  }
}

export async function apiPublishRequirement(
  actor: Profile | null | undefined,
  organizationId: string,
  input: PublishRequirementInput
): Promise<ReliefRequirementRecord> {
  if (!isBackendAuthenticated()) {
    const created = publishReliefRequirement(actor, organizationId, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ requirement: ReliefRequirementRecord }>(
    `/api/organizations/${organizationId}/requirements`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  const p2 = getPhase2Store();
  p2.requirements = dedupeById([res.requirement, ...p2.requirements]);
  savePhase2Store(p2);
  await hydratePublicFromBackend(actor);
  return res.requirement;
}

export async function apiClaimRequirement(
  actor: Profile | null | undefined,
  organizationId: string,
  requirementId: string,
  note?: string
): Promise<ReliefRequirementRecord> {
  if (!isBackendAuthenticated()) {
    const updated = claimReliefRequirement(actor, organizationId, requirementId, note);
    notifyStoreUpdated();
    return updated;
  }
  const res = await apiRequest<{ requirement: ReliefRequirementRecord }>(
    `/api/organizations/${organizationId}/requirements/${requirementId}/claim`,
    {
      method: 'POST',
      body: JSON.stringify({ note }),
    }
  );
  const p2 = getPhase2Store();
  p2.requirements = p2.requirements.map((r) => (r.id === requirementId ? res.requirement : r));
  savePhase2Store(p2);
  await hydratePublicFromBackend(actor);
  return res.requirement;
}

export async function apiRecordRequirementProgress(
  actor: Profile | null | undefined,
  organizationId: string,
  requirementId: string,
  quantityDelta: number,
  note?: string
): Promise<ReliefRequirementRecord> {
  if (!isBackendAuthenticated()) {
    const updated = recordRequirementProgress(actor, organizationId, requirementId, quantityDelta, note);
    notifyStoreUpdated();
    return updated;
  }
  const res = await apiRequest<{ requirement: ReliefRequirementRecord }>(
    `/api/organizations/${organizationId}/requirements/${requirementId}/progress`,
    {
      method: 'POST',
      body: JSON.stringify({ quantity_delta: quantityDelta, note }),
    }
  );
  const p2 = getPhase2Store();
  p2.requirements = p2.requirements.map((r) => (r.id === requirementId ? res.requirement : r));
  savePhase2Store(p2);
  await hydratePublicFromBackend(actor);
  return res.requirement;
}

export async function apiSubmitDelivery(
  actor: Profile | null | undefined,
  organizationId: string,
  input: SubmitReliefDeliveryInput
): Promise<{ delivery: ReliefDeliveryRecord; deduplicated: boolean }> {
  if (!isBackendAuthenticated()) {
    const res = submitReliefDelivery(actor, organizationId, input);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{ delivery: ReliefDeliveryRecord; deduplicated: boolean }>(
    `/api/organizations/${organizationId}/deliveries`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  const p7 = getPhase7Store();
  p7.deliveries = dedupeById([res.delivery, ...p7.deliveries]);
  savePhase7Store(p7);
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiConfirmDelivery(
  actor: Profile | null | undefined,
  deliveryId: string,
  approved: boolean,
  notes?: string
): Promise<{ delivery: ReliefDeliveryRecord; updatedFulfilledQuantity: number; requirementStatus: string }> {
  if (!isBackendAuthenticated()) {
    const res = confirmReliefDelivery(actor, deliveryId, approved, notes);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{
    delivery: ReliefDeliveryRecord;
    updatedFulfilledQuantity: number;
    requirementStatus: string;
  }>(`/api/organizations/deliveries/${deliveryId}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ approved, notes }),
  });
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiSaveVolunteerOnboarding(
  actor: Profile | null | undefined,
  input: RegisterVolunteerInput
): Promise<VolunteerProfileRecord> {
  if (!isBackendAuthenticated()) {
    const saved = registerOrUpdateVolunteerProfile(actor, input);
    notifyStoreUpdated();
    return saved;
  }
  const res = await apiRequest<{ profile: VolunteerProfileRecord }>('/api/volunteers/onboarding', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  const p3 = getPhase3Store();
  const others = p3.profiles.filter((vp) => vp.id !== res.profile.id && vp.profile_id !== res.profile.profile_id);
  savePhase3Store({ ...p3, profiles: [res.profile, ...others] });
  await hydrateAllFromBackend(actor || null);
  return res.profile;
}

export async function apiAddVolunteerSkill(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  input: AddVolunteerSkillInput
): Promise<VolunteerSkillRecord> {
  if (!isBackendAuthenticated()) {
    const created = addVolunteerSkill(actor, volunteerProfileId, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ skill: VolunteerSkillRecord }>('/api/volunteers/skills', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const p3 = getPhase3Store();
  savePhase3Store({ ...p3, skills: dedupeById([...p3.skills, res.skill]) });
  notifyStoreUpdated();
  return res.skill;
}

export async function apiSubmitVolunteerCredential(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  input: SubmitCredentialInput
): Promise<VolunteerCredentialRecord> {
  if (!isBackendAuthenticated()) {
    const created = submitVolunteerCredential(actor, volunteerProfileId, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ credential: VolunteerCredentialRecord }>('/api/volunteers/credentials', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const p3 = getPhase3Store();
  savePhase3Store({ ...p3, credentials: dedupeById([res.credential, ...p3.credentials]) });
  notifyStoreUpdated();
  return res.credential;
}

export async function apiVerifyVolunteerProfile(
  actor: Profile | null | undefined,
  volunteerProfileId: string,
  status: VolunteerVerificationStatus,
  notes?: string
): Promise<VolunteerProfileRecord> {
  if (!isBackendAuthenticated()) {
    const updated = verifyVolunteerProfile(actor, volunteerProfileId, status, notes);
    notifyStoreUpdated();
    return updated;
  }
  const res = await apiRequest<{ profile: VolunteerProfileRecord }>(
    `/api/volunteers/${volunteerProfileId}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    }
  );
  await hydrateAllFromBackend(actor || null);
  return res.profile;
}

export async function apiReviewVolunteerCredential(
  actor: Profile | null | undefined,
  credentialId: string,
  status: CredentialVerificationStatus,
  notes?: string
): Promise<VolunteerCredentialRecord> {
  if (!isBackendAuthenticated()) {
    const updated = reviewVolunteerCredential(actor, credentialId, status, notes);
    notifyStoreUpdated();
    return updated;
  }
  const res = await apiRequest<{ credential: VolunteerCredentialRecord }>(
    `/api/volunteers/credentials/${credentialId}/review`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    }
  );
  await hydrateAllFromBackend(actor || null);
  return res.credential;
}

export async function apiCreateShift(
  actor: Profile | null | undefined,
  organizationId: string,
  input: CreateShiftInput
): Promise<VolunteerShiftRecord> {
  if (!isBackendAuthenticated()) {
    const created = createVolunteerShift(actor, organizationId, input);
    notifyStoreUpdated();
    return created;
  }
  const res = await apiRequest<{ shift: VolunteerShiftRecord }>('/api/shifts', {
    method: 'POST',
    body: JSON.stringify({ ...input, organization_id: organizationId }),
  });
  const p4 = getPhase4Store();
  savePhase4Store({ ...p4, shifts: dedupeById([res.shift, ...p4.shifts]) });
  await hydrateAllFromBackend(actor || null);
  return res.shift;
}

export async function apiFetchShiftShortlist(
  actor: Profile | null | undefined,
  shiftId: string
): Promise<ShiftMatchEvaluation[]> {
  if (!isBackendAuthenticated()) {
    return matchVolunteersForShift(actor, shiftId);
  }
  const res = await apiRequest<{ shortlist: ShiftMatchEvaluation[] }>(`/api/shifts/${shiftId}/shortlist`);
  return res.shortlist || [];
}

export async function apiApplyToShift(
  actor: Profile | null | undefined,
  shiftId: string,
  note?: string
): Promise<VolunteerApplicationRecord> {
  if (!isBackendAuthenticated()) {
    const app = applyToShift(actor, shiftId, note);
    notifyStoreUpdated();
    return app;
  }
  const res = await apiRequest<{ application: VolunteerApplicationRecord }>(`/api/shifts/${shiftId}/apply`, {
    method: 'POST',
    body: JSON.stringify({ application_note: note }),
  });
  const p4 = getPhase4Store();
  savePhase4Store({ ...p4, applications: dedupeById([res.application, ...p4.applications]) });
  await hydrateAllFromBackend(actor || null);
  return res.application;
}

export async function apiOfferAssignment(
  actor: Profile | null | undefined,
  shiftId: string,
  volunteerProfileId: string
): Promise<VolunteerAssignmentRecord> {
  if (!isBackendAuthenticated()) {
    const assign = createDirectAssignment(actor, shiftId, volunteerProfileId);
    notifyStoreUpdated();
    return assign;
  }
  const res = await apiRequest<{ assignment: VolunteerAssignmentRecord }>(`/api/shifts/${shiftId}/offer`, {
    method: 'POST',
    body: JSON.stringify({ volunteer_profile_id: volunteerProfileId }),
  });
  const p4 = getPhase4Store();
  savePhase4Store({ ...p4, assignments: dedupeById([res.assignment, ...p4.assignments]) });
  await hydrateAllFromBackend(actor || null);
  return res.assignment;
}

export async function apiReviewApplication(
  actor: Profile | null | undefined,
  applicationId: string,
  decision: 'APPROVED' | 'REJECTED',
  reason?: string
): Promise<{ application: VolunteerApplicationRecord; assignment: VolunteerAssignmentRecord | null }> {
  if (!isBackendAuthenticated()) {
    const res = reviewApplicationAndAssign(actor, applicationId, decision, reason);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{
    application: VolunteerApplicationRecord;
    assignment: VolunteerAssignmentRecord | null;
  }>(`/api/shifts/applications/${applicationId}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  });
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiRespondToAssignment(
  actor: Profile | null | undefined,
  assignmentId: string,
  decision: 'ACCEPTED' | 'DECLINED'
): Promise<{ assignment: VolunteerAssignmentRecord; shift: VolunteerShiftRecord }> {
  if (!isBackendAuthenticated()) {
    const res = respondToAssignment(actor, assignmentId, decision);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{
    assignment: VolunteerAssignmentRecord;
    shift: VolunteerShiftRecord;
  }>(`/api/shifts/assignments/${assignmentId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiIssueSiteChallenge(
  actor: Profile | null | undefined,
  shiftId: string,
  ttlMinutes = 180
): Promise<SiteChallengeRecord> {
  if (!isBackendAuthenticated()) {
    const challenge = issueSiteChallenge(actor, shiftId, ttlMinutes);
    notifyStoreUpdated();
    return challenge;
  }
  const res = await apiRequest<{ challenge: SiteChallengeRecord }>('/api/attendance/challenges', {
    method: 'POST',
    body: JSON.stringify({ shift_id: shiftId, ttl_minutes: ttlMinutes }),
  });
  await hydrateAllFromBackend(actor || null);
  return res.challenge;
}

export async function apiRecordAttendanceEvent(
  actor: Profile | null | undefined,
  input: RecordAttendanceInput
): Promise<{ event: AttendanceEventRecord; deduplicated: boolean }> {
  if (!isBackendAuthenticated()) {
    const res = recordAttendanceEvent(actor, input);
    notifyStoreUpdated();
    return res;
  }
  const res = await apiRequest<{ event: BackendAttendanceEvent; deduplicated: boolean }>(
    '/api/attendance/events',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiFlushOfflineAttendance(
  actor: Profile | null | undefined
): Promise<{ processed: number; syncedCount: number; failedCount: number }> {
  if (!isBackendAuthenticated()) {
    const res = flushOfflineAttendanceDrafts(actor);
    notifyStoreUpdated();
    return res;
  }
  if (!actor) {
    throw new Error('Authentication required to flush offline attendance drafts.');
  }
  const drafts = getOfflineAttendanceDraftsStore(actor.id);
  const pending = drafts.filter((d) => d.sync_state !== 'SYNCED_PENDING_REVIEW');
  if (pending.length === 0) {
    return { processed: 0, syncedCount: 0, failedCount: 0 };
  }

  const res = await apiRequest<{
    processed: number;
    syncedCount: number;
    failedCount: number;
    results: { client_event_id: string; status: string; error?: string; event?: BackendAttendanceEvent }[];
  }>('/api/attendance/flush-offline', {
    method: 'POST',
    body: JSON.stringify({ drafts: pending }),
  });

  const resultMap = new Map(res.results.map((r) => [r.client_event_id, r]));
  const updatedDrafts = drafts.map((d) => {
    const r = resultMap.get(d.client_event_id);
    if (!r) return d;
    if (r.status === 'SYNCED_PENDING_REVIEW') {
      return { ...d, sync_state: 'SYNCED_PENDING_REVIEW' as const, failure_reason: undefined };
    }
    return { ...d, sync_state: 'FAILED' as const, failure_reason: r.error || 'Sync failed' };
  });
  saveOfflineAttendanceDraftsStore(actor.id, updatedDrafts);
  await hydrateAllFromBackend(actor);
  return {
    processed: res.processed,
    syncedCount: res.syncedCount,
    failedCount: res.failedCount,
  };
}

export async function apiReviewAttendance(
  actor: Profile | null | undefined,
  assignmentId: string,
  approved: boolean,
  options?: string | { notes?: string; override_geofence?: boolean }
): Promise<{ ledgerEntry: ServiceLedgerEntry | null; approvedMinutes: number; status: 'APPROVED' | 'REJECTED' }> {
  const notes = typeof options === 'string' ? options : options?.notes;
  const overrideGeofence = typeof options === 'object' && options ? Boolean(options.override_geofence) : false;

  if (!isBackendAuthenticated()) {
    const res = reviewAndApproveAttendance(actor, assignmentId, approved, notes);
    notifyStoreUpdated();
    return res;
  }

  const res = await apiRequest<{
    ledgerEntry: ServiceLedgerEntry | null;
    approvedMinutes: number;
    status: 'APPROVED' | 'REJECTED';
  }>(`/api/attendance/assignment/${assignmentId}/review`, {
    method: 'POST',
    body: JSON.stringify({
      approved,
      notes,
      override_geofence: overrideGeofence,
    }),
  });
  await hydrateAllFromBackend(actor || null);
  return res;
}

export async function apiSubmitVolunteerFoundReport(
  actor: Profile | null | undefined,
  input: VolunteerFoundReportInput
): Promise<{ caseId: string; caseUid: string; event: IntegrationEventRecord; deduplicated: boolean }> {
  const res = await submitVolunteerFoundReport(actor, input);
  if (isBackendAuthenticated()) {
    await hydrateAllFromBackend(actor || null);
  } else {
    notifyStoreUpdated();
  }
  return res;
}

export async function apiSubmitCityMissingAssistance(
  actor: Profile | null | undefined,
  input: CityMissingAssistanceInput
): Promise<{ caseId: string; caseUid: string; event: IntegrationEventRecord }> {
  const res = await submitCityMissingAssistance(actor, input);
  if (isBackendAuthenticated()) {
    await hydrateAllFromBackend(actor || null);
  } else {
    notifyStoreUpdated();
  }
  return res;
}

export async function apiVerifyCaseMatchDecision(
  actor: Profile | null | undefined,
  sourceCaseId: string,
  candidateCaseId: string,
  action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED',
  reason: string,
  guardianIdVerified = false
): Promise<{ caseStatus: CaseStatus | string; integrationEvent?: IntegrationEventRecord }> {
  if (!isBackendAuthenticated()) {
    const ev = recordVerificationIntegrationDecision(
      actor,
      sourceCaseId,
      candidateCaseId,
      action,
      reason
    );
    notifyStoreUpdated();
    return { caseStatus: ev.review_status, integrationEvent: ev };
  }

  const matchRes = await apiRequest<{
    candidates: { id: string; source_case_id: string; candidate_case_id: string }[];
  }>(`/api/cases/${sourceCaseId}/matches`, {
    method: 'POST',
  });

  const targetCandidate = (matchRes.candidates || []).find(
    (c) => c.candidate_case_id === candidateCaseId || c.source_case_id === candidateCaseId
  );

  if (!targetCandidate) {
    throw new Error('Could not resolve backend match candidate record for verification.');
  }

  const verifyRes = await apiRequest<{
    case_status: CaseStatus;
  }>('/api/cases/matches/verify', {
    method: 'POST',
    body: JSON.stringify({
      match_candidate_id: targetCandidate.id,
      action,
      reason,
      guardian_id_verified: Boolean(guardianIdVerified),
    }),
  });

  // Update local case statuses immediately while refreshing full store
  const updatedCases = getLocalCases().map((item) => {
    if (
      item.case.id === sourceCaseId ||
      (action === 'VERIFIED' && item.case.id === candidateCaseId)
    ) {
      return {
        ...item,
        case: { ...item.case, status: verifyRes.case_status },
      };
    }
    return item;
  });
  replaceLocalCases(updatedCases);

  // Also ensure integration events reflect any latest backend events
  await hydrateAllFromBackend(actor || null);
  const events = getIntegrationEventsStore();
  return {
    caseStatus: verifyRes.case_status,
    integrationEvent: events[0],
  };
}
