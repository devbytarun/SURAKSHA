import type {
  Profile,
  SponsorAllocationRecord,
  CsrProjectImpactSummary,
} from '../types/index.ts';
import { getLocalCases } from './caseService.ts';
import {
  getPhase2Store,
  savePhase2Store,
  requireApprovedActor,
  newPhase2Id,
  Phase2AuthorizationError,
  Phase2ValidationError,
} from './phase2Store.ts';
import { getPhase3Store } from './phase3VolunteerStore.ts';
import { getPhase4Store } from './phase4AssignmentStore.ts';
import { getPhase6Store } from './phase6AttendanceStore.ts';
import { getPhase7Store, savePhase7Store } from './phase7Store.ts';

export interface CreateSponsorAllocationInput {
  sponsor_name: string;
  sponsor_profile_id: string;
  project_id: string;
  reporting_period: string;
  committed_scope_note?: string;
}

export interface CommandCenterFilters {
  disasterId?: string;
  city?: string;
  organizationId?: string;
  status?: string;
}

export function createSponsorAllocation(
  actor: Profile | null | undefined,
  input: CreateSponsorAllocationInput
): SponsorAllocationRecord {
  const verifiedActor = requireApprovedActor(actor);
  if (verifiedActor.role !== 'ADMIN') {
    throw new Phase2AuthorizationError('Only ADMIN can bind CSR sponsor allocations to relief projects.');
  }

  const p2 = getPhase2Store();
  const project = p2.projects.find((p) => p.id === input.project_id);
  if (!project || !project.disaster_id) {
    throw new Phase2ValidationError('Referenced disaster-linked relief project not found.');
  }

  const p7 = getPhase7Store();
  const allocation: SponsorAllocationRecord = {
    id: newPhase2Id('alloc'),
    sponsor_name: input.sponsor_name.trim(),
    sponsor_profile_id: input.sponsor_profile_id,
    project_id: project.id,
    organization_id: project.organization_id,
    disaster_id: project.disaster_id,
    reporting_period: input.reporting_period.trim() || 'Q3 2026',
    committed_scope_note: input.committed_scope_note?.trim() || project.description,
    created_by: verifiedActor.id,
    created_at: new Date().toISOString(),
  };

  p7.allocations = [allocation, ...p7.allocations];
  savePhase7Store(p7);

  p2.auditLogs = [
    {
      id: newPhase2Id('aud'),
      actor_profile_id: verifiedActor.id,
      action: 'CREATE_SPONSOR_ALLOCATION',
      entity_type: 'sponsor_allocations',
      entity_id: allocation.id,
      notes: `Assigned ${allocation.sponsor_name} to project ${project.title}`,
      created_at: allocation.created_at,
    },
    ...p2.auditLogs,
  ];
  savePhase2Store(p2);

  return allocation;
}

/**
 * Returns redacted, audit-backed CSR project summaries.
 * Zero survivor identities, zero volunteer personal contacts, zero GPS trails, zero fabricated estimates.
 */
export function getCsrImpactSummaries(
  actor?: Profile | null,
  filters?: { disasterId?: string; reportingPeriod?: string }
): CsrProjectImpactSummary[] {
  const p2 = getPhase2Store();
  const p4 = getPhase4Store();
  const p6 = getPhase6Store();
  const p7 = getPhase7Store();

  const visibleAllocations = p7.allocations.filter((alloc) => {
    if (filters?.disasterId && filters.disasterId !== 'ALL' && alloc.disaster_id !== filters.disasterId) {
      return false;
    }
    if (filters?.reportingPeriod && filters.reportingPeriod !== 'ALL' && alloc.reporting_period !== filters.reportingPeriod) {
      return false;
    }
    if (!actor) {
      // Guest preview only sees explicitly public baseline allocation structure with redacted real IDs
      return alloc.id === 'alloc-hp-kullu-csr';
    }
    if (actor.role === 'ADMIN') return true;
    if (alloc.sponsor_profile_id === actor.id) return true;
    return p2.memberships.some(
      (m) =>
        m.organization_id === alloc.organization_id &&
        m.profile_id === actor.id &&
        m.status === 'ACTIVE'
    );
  });

  return visibleAllocations.map((alloc) => {
    const project = p2.projects.find((p) => p.id === alloc.project_id);
    const disaster = p2.disasters.find((d) => d.id === alloc.disaster_id);
    const org = p2.organizations.find((o) => o.id === alloc.organization_id);

    const projectShiftIds = new Set(
      p4.shifts.filter((s) => s.project_id === alloc.project_id).map((s) => s.id)
    );

    const approvedLedger = p6.ledger.filter(
      (l) => !l.is_reversed && projectShiftIds.has(l.shift_id)
    );
    const approvedMinutes = approvedLedger.reduce((sum, l) => sum + l.approved_minutes, 0);
    const pendingEventsCount = p6.events.filter(
      (e) => projectShiftIds.has(e.shift_id) && e.verification_status === 'PENDING_REVIEW'
    ).length;

    const projectDeliveries = p7.deliveries.filter(
      (d) =>
        d.project_id === alloc.project_id ||
        p2.requirements.some((r) => r.id === d.requirement_id && r.project_id === alloc.project_id)
    );
    const confirmedDeliveries = projectDeliveries.filter(
      (d) => d.confirmation_status === 'CONFIRMED'
    );
    const pendingDeliveries = projectDeliveries.filter(
      (d) => d.confirmation_status === 'PENDING_CONFIRMATION'
    );
    const confirmedUnits = confirmedDeliveries.reduce((sum, d) => sum + d.quantity, 0);

    // Build redacted receipts (ID + unit metrics + timestamp only)
    const receipts: CsrProjectImpactSummary['evidence_receipts'] = [
      ...approvedLedger.map((l) => ({
        receipt_id: l.id,
        receipt_type: 'SERVICE_LEDGER' as const,
        summary: `${Math.round((l.approved_minutes / 60) * 10) / 10} verified volunteer hrs`,
        verified_at: l.approved_at,
      })),
      ...confirmedDeliveries.map((d) => ({
        receipt_id: d.id,
        receipt_type: 'RELIEF_DELIVERY' as const,
        summary: `${d.quantity} ${d.unit} (${d.item_label})`,
        verified_at: d.confirmed_at || d.created_at,
      })),
    ].sort((a, b) => b.verified_at.localeCompare(a.verified_at));

    return {
      allocation_id: alloc.id,
      sponsor_name: alloc.sponsor_name,
      project_id: alloc.project_id,
      project_title: project?.title || 'Funded Relief Project',
      disaster_id: alloc.disaster_id,
      disaster_name: disaster?.name || alloc.disaster_id,
      organization_id: alloc.organization_id,
      organization_name: org?.name || 'Verified Relief Partner',
      ngo_verification_status: org?.verification_status || 'PENDING_REVIEW',
      reporting_period: alloc.reporting_period,
      committed_scope_note: alloc.committed_scope_note,
      approved_service_hours: Math.round((approvedMinutes / 60) * 10) / 10,
      approved_service_minutes: approvedMinutes,
      pending_attendance_events: pendingEventsCount,
      confirmed_deliveries_count: confirmedDeliveries.length,
      confirmed_units_delivered: confirmedUnits,
      pending_deliveries_count: pendingDeliveries.length,
      evidence_receipts: receipts,
    };
  });
}

/**
 * Live aggregated Command Center snapshot filtered by disaster, city, organization, and status.
 */
export function getCommandCenterSummary(filters?: CommandCenterFilters) {
  const p2 = getPhase2Store();
  const p3 = getPhase3Store();
  const p4 = getPhase4Store();
  const p6 = getPhase6Store();
  const p7 = getPhase7Store();
  const allCases = getLocalCases();

  const disasterId = filters?.disasterId && filters.disasterId !== 'ALL' ? filters.disasterId : null;
  const city = filters?.city?.trim().toLowerCase() || null;
  const orgId = filters?.organizationId && filters.organizationId !== 'ALL' ? filters.organizationId : null;
  const status = filters?.status && filters.status !== 'ALL' ? filters.status : null;

  const disasters = p2.disasters.filter((d) => {
    if (disasterId && d.id !== disasterId) return false;
    if (status && d.status !== status) return false;
    return true;
  });

  const locations = p2.locations.filter((l) => {
    if (disasterId && l.disaster_id !== disasterId) return false;
    if (city && !l.city.toLowerCase().includes(city)) return false;
    return l.is_active;
  });

  const filteredCases = allCases.filter((c) => {
    if (disasterId && c.report.disaster_id && c.report.disaster_id !== disasterId) return false;
    if (disasterId && !c.report.disaster_id) return false;
    if (city && !(c.report.found_location || '').toLowerCase().includes(city)) return false;
    return true;
  });

  const requirements = p2.requirements.filter((r) => {
    if (disasterId && r.disaster_id !== disasterId) return false;
    if (orgId && r.organization_id !== orgId && r.claimed_by_org_id !== orgId) return false;
    if (status && r.status !== status) return false;
    return true;
  });

  const volunteers = p3.profiles.filter((v) => {
    if (city && !v.city.toLowerCase().includes(city)) return false;
    if (orgId && v.affiliated_org_id !== orgId) return false;
    return true;
  });

  const assignments = p4.assignments.filter((a) => {
    if (orgId && a.organization_id !== orgId) return false;
    if (disasterId) {
      const sh = p4.shifts.find((s) => s.id === a.shift_id);
      if (sh && sh.disaster_id !== disasterId) return false;
    }
    return a.status === 'ACCEPTED' || a.status === 'COMPLETED';
  });

  const verifiedMinutes = p6.ledger
    .filter((l) => {
      if (l.is_reversed) return false;
      if (disasterId && l.disaster_id !== disasterId) return false;
      if (orgId && l.organization_id !== orgId) return false;
      return true;
    })
    .reduce((sum, l) => sum + l.approved_minutes, 0);

  const confirmedDeliveries = p7.deliveries.filter((d) => {
    if (d.confirmation_status !== 'CONFIRMED') return false;
    if (disasterId && d.disaster_id !== disasterId) return false;
    if (orgId && d.organization_id !== orgId) return false;
    return true;
  });

  return {
    activeDisastersCount: disasters.filter((d) => d.status === 'ACTIVE').length,
    totalDisastersCount: disasters.length,
    affectedLocationsCount: locations.length,
    missingCasesCount: filteredCases.filter((c) => c.case.case_type === 'MISSING').length,
    foundCasesCount: filteredCases.filter((c) => c.case.case_type === 'FOUND').length,
    pendingCaseReviewsCount: filteredCases.filter(
      (c) => c.case.status === 'POSSIBLE_MATCH' || c.case.status === 'UNDER_REVIEW' || c.case.status === 'SUBMITTED'
    ).length,
    verifiedReunionsCount: filteredCases.filter((c) => c.case.status === 'VERIFIED_MATCH').length,
    registeredVolunteersCount: volunteers.length,
    verifiedVolunteersCount: volunteers.filter((v) => v.verification_status === 'VERIFIED').length,
    activeOrganizationsCount: p2.organizations.length,
    verifiedOrganizationsCount: p2.organizations.filter((o) => o.verification_status === 'VERIFIED').length,
    openRequirementsCount: requirements.filter((r) => r.status !== 'FULFILLED' && r.status !== 'CLOSED').length,
    fulfilledRequirementsCount: requirements.filter((r) => r.status === 'FULFILLED').length,
    volunteerAssignmentsCount: assignments.length,
    verifiedServiceHours: Math.round((verifiedMinutes / 60) * 10) / 10,
    confirmedDeliveriesCount: confirmedDeliveries.length,
    confirmedDeliveredUnits: confirmedDeliveries.reduce((sum, d) => sum + d.quantity, 0),
  };
}
