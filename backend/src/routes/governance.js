import express from 'express';
import {
  optionalAuth,
  requireApprovedAccount,
  requireAuth,
  requireRoles,
} from '../middleware/auth.js';
import { AttendanceEvent, ServiceLedger } from '../models/Attendance.js';
import { Case, Report } from '../models/Case.js';
import { Disaster, DisasterLocation } from '../models/Disaster.js';
import { AuditLog, CsrAllocation, IntegrationEvent } from '../models/Governance.js';
import { Shift, VolunteerAssignment } from '../models/Mission.js';
import {
  Organization,
  OrganizationMembership,
  ReliefDelivery,
  ReliefProject,
  ReliefRequirement,
} from '../models/Organization.js';
import { VolunteerProfile } from '../models/Volunteer.js';

const router = express.Router();

function validateStringQueryParams(req, res, paramNames) {
  for (const name of paramNames) {
    const val = req.query[name];
    if (val !== undefined && typeof val !== 'string') {
      res.status(400).json({ error: `Invalid query parameter: ${name} must be a string.` });
      return false;
    }
  }
  return true;
}

// GET /api/governance/csr/impact
router.get('/csr/impact', optionalAuth, async (req, res, next) => {
  try {
    if (!validateStringQueryParams(req, res, ['disasterId', 'reportingPeriod'])) {
      return;
    }
    const { disasterId, reportingPeriod } = req.query;
    const [allocations, projects, disasters, orgs, memberships, shifts, ledgers, events, deliveries, reqs] =
      await Promise.all([
        CsrAllocation.find({}).lean(),
        ReliefProject.find({}).lean(),
        Disaster.find({}).lean(),
        Organization.find({}).lean(),
        OrganizationMembership.find({ status: 'ACTIVE' }).lean(),
        Shift.find({}).lean(),
        ServiceLedger.find({ is_reversed: false }).lean(),
        AttendanceEvent.find({ verification_status: 'PENDING_REVIEW' }).lean(),
        ReliefDelivery.find({}).lean(),
        ReliefRequirement.find({}).lean(),
      ]);

    const visibleAllocations = allocations.filter((a) => {
      if (disasterId && disasterId !== 'ALL' && a.disaster_id !== disasterId) return false;
      if (reportingPeriod && reportingPeriod !== 'ALL' && a.reporting_period !== reportingPeriod) {
        return false;
      }
      if (!req.user) return a.id === 'alloc-hp-kullu-csr';
      if (req.user.role === 'ADMIN' || a.sponsor_profile_id === req.user.id) return true;
      return memberships.some(
        (m) => m.organization_id === a.organization_id && m.profile_id === req.user.id
      );
    });

    const impact = visibleAllocations.map((a) => {
      const proj = projects.find((p) => p.id === a.project_id);
      const dis = disasters.find((d) => d.id === a.disaster_id);
      const org = orgs.find((o) => o.id === a.organization_id);

      const shiftIds = new Set(shifts.filter((s) => s.project_id === a.project_id).map((s) => s.id));
      const projLedgers = ledgers.filter((l) => shiftIds.has(l.shift_id));
      const approvedMinutes = projLedgers.reduce((sum, l) => sum + l.approved_minutes, 0);
      const pendingAttendance = events.filter((e) => shiftIds.has(e.shift_id)).length;

      const projDeliveries = deliveries.filter(
        (d) =>
          d.project_id === a.project_id ||
          reqs.some((r) => r.id === d.requirement_id && r.project_id === a.project_id)
      );
      const confirmed = projDeliveries.filter((d) => d.confirmation_status === 'CONFIRMED');
      const pending = projDeliveries.filter((d) => d.confirmation_status === 'PENDING_CONFIRMATION');
      const confirmedUnits = confirmed.reduce((sum, d) => sum + d.quantity, 0);

      const evidence_receipts = [
        ...projLedgers.map((l) => ({
          receipt_id: l.id,
          receipt_type: 'SERVICE_LEDGER',
          summary: `${Math.round((l.approved_minutes / 60) * 10) / 10} verified volunteer hrs`,
          verified_at: l.approved_at,
        })),
        ...confirmed.map((d) => ({
          receipt_id: d.id,
          receipt_type: 'RELIEF_DELIVERY',
          summary: `${d.quantity} ${d.unit} (${d.item_label})`,
          verified_at: d.confirmed_at || d.created_at,
        })),
      ].sort((x, y) => String(y.verified_at).localeCompare(String(x.verified_at)));

      return {
        allocation_id: a.id,
        sponsor_name: a.sponsor_name,
        project_id: a.project_id,
        project_title: proj?.title || 'Funded Relief Project',
        disaster_id: a.disaster_id,
        disaster_name: dis?.name || a.disaster_id,
        organization_id: a.organization_id,
        organization_name: org?.name || 'Verified Relief Partner',
        ngo_verification_status: org?.verification_status || 'PENDING_REVIEW',
        reporting_period: a.reporting_period,
        committed_scope_note: a.committed_scope_note,
        approved_service_hours: Math.round((approvedMinutes / 60) * 10) / 10,
        approved_service_minutes: approvedMinutes,
        pending_attendance_events: pendingAttendance,
        confirmed_deliveries_count: confirmed.length,
        confirmed_units_delivered: confirmedUnits,
        pending_deliveries_count: pending.length,
        evidence_receipts,
      };
    });

    return res.json({ impact });
  } catch (err) {
    return next(err);
  }
});

// GET /api/governance/command/summary
router.get('/command/summary', optionalAuth, async (req, res, next) => {
  try {
    if (
      !validateStringQueryParams(req, res, ['disasterId', 'organizationId', 'city', 'status'])
    ) {
      return;
    }
    const disasterId = req.query.disasterId && req.query.disasterId !== 'ALL' ? req.query.disasterId : null;
    const orgId = req.query.organizationId && req.query.organizationId !== 'ALL' ? req.query.organizationId : null;
    const city = req.query.city ? String(req.query.city).trim().toLowerCase() : null;
    const status = req.query.status && req.query.status !== 'ALL' ? req.query.status : null;

    const [disasters, locations, cases, reports, reqs, volunteers, orgs, assignments, shifts, ledgers, deliveries] =
      await Promise.all([
        Disaster.find({}).lean(),
        DisasterLocation.find({ is_active: true }).lean(),
        Case.find({}).lean(),
        Report.find({}).lean(),
        ReliefRequirement.find({}).lean(),
        VolunteerProfile.find({}).lean(),
        Organization.find({}).lean(),
        VolunteerAssignment.find({ status: { $in: ['ACCEPTED', 'COMPLETED'] } }).lean(),
        Shift.find({}).lean(),
        ServiceLedger.find({ is_reversed: false }).lean(),
        ReliefDelivery.find({ confirmation_status: 'CONFIRMED' }).lean(),
      ]);

    const filteredDisasters = disasters.filter(
      (d) => !(disasterId && d.id !== disasterId) && !(status && d.status !== status)
    );
    const filteredLocations = locations.filter(
      (l) =>
        !(disasterId && l.disaster_id !== disasterId) &&
        !(city && !l.city.toLowerCase().includes(city))
    );
    const filteredCases = cases.filter((c) => {
      const rep = reports.find((r) => r.case_id === c.id);
      if (disasterId && rep?.disaster_id !== disasterId) return false;
      if (city && !(rep?.found_location || '').toLowerCase().includes(city)) return false;
      return true;
    });
    const filteredReqs = reqs.filter(
      (r) =>
        !(disasterId && r.disaster_id !== disasterId) &&
        !(orgId && r.organization_id !== orgId && r.claimed_by_org_id !== orgId) &&
        !(status && r.status !== status)
    );
    const filteredVols = volunteers.filter(
      (v) =>
        !(city && !v.city.toLowerCase().includes(city)) &&
        !(orgId && v.affiliated_org_id !== orgId)
    );
    const filteredAssignments = assignments.filter((a) => {
      if (orgId && a.organization_id !== orgId) return false;
      if (disasterId) {
        const s = shifts.find((x) => x.id === a.shift_id);
        if (s && s.disaster_id !== disasterId) return false;
      }
      return true;
    });
    const approvedMinutes = ledgers
      .filter((l) => !(disasterId && l.disaster_id !== disasterId) && !(orgId && l.organization_id !== orgId))
      .reduce((sum, l) => sum + l.approved_minutes, 0);
    const filteredDeliveries = deliveries.filter(
      (d) => !(disasterId && d.disaster_id !== disasterId) && !(orgId && d.organization_id !== orgId)
    );

    return res.json({
      summary: {
        activeDisastersCount: filteredDisasters.filter((d) => d.status === 'ACTIVE').length,
        totalDisastersCount: filteredDisasters.length,
        affectedLocationsCount: filteredLocations.length,
        missingCasesCount: filteredCases.filter((c) => c.case_type === 'MISSING').length,
        foundCasesCount: filteredCases.filter((c) => c.case_type === 'FOUND').length,
        pendingCaseReviewsCount: filteredCases.filter((c) =>
          ['POSSIBLE_MATCH', 'UNDER_REVIEW', 'SUBMITTED'].includes(c.status)
        ).length,
        verifiedReunionsCount: filteredCases.filter((c) => c.status === 'VERIFIED_MATCH').length,
        registeredVolunteersCount: filteredVols.length,
        verifiedVolunteersCount: filteredVols.filter((v) => v.verification_status === 'VERIFIED')
          .length,
        activeOrganizationsCount: orgs.length,
        verifiedOrganizationsCount: orgs.filter((o) => o.verification_status === 'VERIFIED').length,
        openRequirementsCount: filteredReqs.filter(
          (r) => !['FULFILLED', 'CLOSED'].includes(r.status)
        ).length,
        fulfilledRequirementsCount: filteredReqs.filter((r) => r.status === 'FULFILLED').length,
        volunteerAssignmentsCount: filteredAssignments.length,
        verifiedServiceHours: Math.round((approvedMinutes / 60) * 10) / 10,
        confirmedDeliveriesCount: filteredDeliveries.length,
        confirmedDeliveredUnits: filteredDeliveries.reduce((sum, d) => sum + d.quantity, 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/governance/audit-logs (ADMIN only)
router.get(
  '/audit-logs',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN'),
  async (_req, res, next) => {
    try {
      const logs = await AuditLog.find({}).sort({ created_at: -1 }).limit(100).lean();
      res.json({ auditLogs: logs });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/governance/integration-events
router.get('/integration-events', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    if (req.user.role === 'CSR') {
      return res.status(403).json({
        error: 'Forbidden: CSR role cannot access personal case integration events.',
      });
    }

    const events = await IntegrationEvent.find({}).sort({ created_at: -1 }).lean();
    if (['ADMIN', 'REVIEWER'].includes(req.user.role)) {
      return res.json({ events });
    }
    if (req.user.role === 'VOLUNTEER') {
      const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
      return res.json({
        events: events.filter(
          (e) => e.actor_profile_id === req.user.id || (vp && e.volunteer_profile_id === vp.id)
        ),
      });
    }
    const memberships = await OrganizationMembership.find({
      profile_id: req.user.id,
      status: 'ACTIVE',
    }).lean();
    const orgIds = new Set(memberships.map((m) => m.organization_id));
    return res.json({
      events: events.filter(
        (e) => e.actor_profile_id === req.user.id || (e.organization_id && orgIds.has(e.organization_id))
      ),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
