import express from 'express';
import { requireApprovedAccount, requireAuth } from '../middleware/auth.js';
import { AttendanceEvent, ServiceLedger, SiteChallenge } from '../models/Attendance.js';
import { Shift, VolunteerAssignment } from '../models/Mission.js';
import { VolunteerProfile } from '../models/Volunteer.js';
import { recordAudit } from '../utils/audit.js';
import { evaluateGeofence } from '../utils/geo.js';
import { makeId } from '../utils/id.js';
import { assertOrgMember, assertOrgVerified } from '../utils/orgAccess.js';

const router = express.Router();

async function recordSingleAttendance(user, input) {
  const {
    assignment_id,
    event_type,
    client_event_id,
    site_challenge_code = null,
    latitude = null,
    longitude = null,
    accuracy_meters = null,
    location_note = null,
    device_recorded_at,
    is_offline_draft = false,
  } = input;

  if (!assignment_id || !['CHECK_IN', 'CHECK_OUT'].includes(event_type) || !client_event_id) {
    const err = new Error(
      'assignment_id, event_type (CHECK_IN | CHECK_OUT), and client_event_id are required.'
    );
    err.status = 400;
    throw err;
  }

  const assignment = await VolunteerAssignment.findOne({ id: assignment_id }).lean();
  if (!assignment) {
    const err = new Error('Assignment not found.');
    err.status = 404;
    throw err;
  }

  const vp = await VolunteerProfile.findOne({ id: assignment.volunteer_profile_id }).lean();
  if (!vp || vp.profile_id !== user.id) {
    const err = new Error('Unauthorized: only the assigned volunteer can check in or check out.');
    err.status = 403;
    throw err;
  }

  if (assignment.status !== 'ACCEPTED') {
    const err = new Error(
      `Attendance requires an ACCEPTED assignment (current status: ${assignment.status}).`
    );
    err.status = 400;
    throw err;
  }

  const dupClient = await AttendanceEvent.findOne({
    volunteer_profile_id: vp.id,
    client_event_id: String(client_event_id).trim(),
  }).lean();
  if (dupClient) {
    return { event: dupClient, deduplicated: true };
  }

  const dupType = await AttendanceEvent.findOne({
    assignment_id: assignment.id,
    event_type,
  }).lean();
  if (dupType) {
    const err = new Error(`Duplicate ${event_type} rejected for assignment ${assignment.id}.`);
    err.status = 409;
    throw err;
  }

  const recordedAt = device_recorded_at || new Date().toISOString();
  const recordedMs = new Date(recordedAt).getTime();
  if (Number.isNaN(recordedMs)) {
    const err = new Error('Invalid timestamp format on attendance event.');
    err.status = 400;
    throw err;
  }

  if (event_type === 'CHECK_OUT') {
    const checkIn = await AttendanceEvent.findOne({
      assignment_id: assignment.id,
      event_type: 'CHECK_IN',
    }).lean();
    if (!checkIn) {
      const err = new Error('Cannot record CHECK_OUT before CHECK_IN.');
      err.status = 400;
      throw err;
    }
    const mins = (recordedMs - new Date(checkIn.device_recorded_at).getTime()) / 60000;
    if (mins <= 0) {
      const err = new Error('Invalid duration: CHECK_OUT time must be after CHECK_IN time.');
      err.status = 400;
      throw err;
    }
    if (mins > 1440) {
      const err = new Error('Invalid duration: single shift duration cannot exceed 24 hours.');
      err.status = 400;
      throw err;
    }
  }

  if (!is_offline_draft && site_challenge_code) {
    const raw = String(site_challenge_code).trim();
    const extracted = raw.includes('code=') ? raw.split('code=').pop().split('&')[0] : raw;
    const activeChallenge = await SiteChallenge.findOne({
      shift_id: assignment.shift_id,
      code: extracted,
      is_active: true,
    }).lean();

    if (!activeChallenge || new Date(activeChallenge.expires_at).getTime() < Date.now()) {
      const err = new Error('Invalid, mismatched, or expired site verification code.');
      err.status = 400;
      throw err;
    }
  }

  const shift = await Shift.findOne({ id: assignment.shift_id }).lean();
  const fence = evaluateGeofence(
    latitude,
    longitude,
    accuracy_meters,
    shift?.site_lat ?? null,
    shift?.site_lng ?? null,
    shift?.service_radius_km ?? 50
  );

  const event = await AttendanceEvent.create({
    id: makeId('att'),
    assignment_id: assignment.id,
    shift_id: assignment.shift_id,
    volunteer_profile_id: vp.id,
    organization_id: assignment.organization_id,
    event_type,
    client_event_id: String(client_event_id).trim(),
    site_challenge_code: site_challenge_code ? String(site_challenge_code).trim() : null,
    latitude: latitude != null ? Number(latitude) : null,
    longitude: longitude != null ? Number(longitude) : null,
    accuracy_meters: accuracy_meters != null ? Number(accuracy_meters) : null,
    distance_from_site_km: fence.distanceKm,
    fence_status: fence.fenceStatus,
    location_note: location_note ? String(location_note).trim() : null,
    device_recorded_at: recordedAt,
    server_received_at: new Date().toISOString(),
    is_offline_draft: Boolean(is_offline_draft),
    verification_status: 'PENDING_REVIEW',
  });

  return { event, deduplicated: false };
}

// POST /api/attendance/challenges (NGO supervisor issues short-lived SRK-XXXX code / QR)
router.post('/challenges', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const { shift_id, ttl_minutes = 180 } = req.body;
    if (!shift_id) return res.status(400).json({ error: 'shift_id is required.' });

    const shift = await Shift.findOne({ id: shift_id }).lean();
    if (!shift) return res.status(404).json({ error: 'Shift not found.' });

    const org = await assertOrgMember(req.user, shift.organization_id, [
      'ORG_ADMIN',
      'COORDINATOR',
      'SUPERVISOR',
    ]);
    assertOrgVerified(org);

    const ttl = Number(ttl_minutes);
    if (ttl <= 0 || ttl > 1440) {
      return res.status(400).json({ error: 'ttl_minutes must be between 1 and 1440.' });
    }

    await SiteChallenge.updateMany({ shift_id }, { is_active: false });
    const code = `SRK-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttl * 60000).toISOString();

    const challenge = await SiteChallenge.create({
      id: makeId('chal'),
      shift_id,
      organization_id: shift.organization_id,
      code,
      qr_payload: `suraksha://site-checkin?shift=${shift_id}&code=${code}`,
      issued_by: req.user.id,
      expires_at: expiresAt,
      is_active: true,
    });

    await recordAudit(
      req.user.id,
      'ISSUE_SITE_CHALLENGE',
      'site_challenges',
      challenge.id,
      `Code ${challenge.code} for shift ${shift_id}`
    );

    return res.status(201).json({ challenge });
  } catch (err) {
    return next(err);
  }
});

// GET /api/attendance/challenges/org/:orgId
router.get('/challenges/org/:orgId', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.orgId, [
      'ORG_ADMIN',
      'COORDINATOR',
      'SUPERVISOR',
    ]);
    assertOrgVerified(org);
    const list = await SiteChallenge.find({
      organization_id: req.params.orgId,
      is_active: true,
    }).lean();
    const now = Date.now();
    const active = list.filter((c) => new Date(c.expires_at).getTime() >= now);
    return res.json({ challenges: active });
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance/events (Volunteer submits GPS Check-In or Check-Out)
router.post('/events', requireAuth, async (req, res, next) => {
  try {
    const result = await recordSingleAttendance(req.user, req.body);
    return res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance/flush-offline (Batch sync offline check-in/out drafts)
router.post('/flush-offline', requireAuth, async (req, res, next) => {
  try {
    const drafts = Array.isArray(req.body.drafts) ? req.body.drafts : [];
    const ordered = [...drafts].sort(
      (a, b) => new Date(a.device_recorded_at).getTime() - new Date(b.device_recorded_at).getTime()
    );

    let syncedCount = 0;
    let failedCount = 0;
    const results = [];

    for (const draft of ordered) {
      try {
        const resItem = await recordSingleAttendance(req.user, {
          ...draft,
          is_offline_draft: true,
        });
        syncedCount++;
        results.push({
          client_event_id: draft.client_event_id,
          status: 'SYNCED_PENDING_REVIEW',
          event: resItem.event,
        });
      } catch (err) {
        failedCount++;
        results.push({
          client_event_id: draft.client_event_id,
          status: 'FAILED',
          error: err.message,
        });
      }
    }

    return res.json({
      processed: ordered.length,
      syncedCount,
      failedCount,
      results,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/attendance/my-summary (Volunteer verified hours + payout ledger)
router.get('/my-summary', requireAuth, async (req, res, next) => {
  try {
    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp) {
      return res.json({
        verifiedMinutes: 0,
        verifiedHours: 0,
        pendingAssignmentsCount: 0,
        totalPaidInr: 0,
        pendingPayoutInr: 0,
        entries: [],
      });
    }

    const [entries, pendingEvents] = await Promise.all([
      ServiceLedger.find({ volunteer_profile_id: vp.id, is_reversed: false })
        .sort({ approved_at: -1 })
        .lean(),
      AttendanceEvent.find({
        volunteer_profile_id: vp.id,
        verification_status: 'PENDING_REVIEW',
      }).lean(),
    ]);

    const verifiedMinutes = entries.reduce((sum, e) => sum + e.approved_minutes, 0);
    const totalPaidInr = entries
      .filter((e) => e.payout_status === 'PAID')
      .reduce((sum, e) => sum + (e.payout_amount_inr || 0), 0);
    const pendingPayoutInr = entries
      .filter((e) => e.payout_status !== 'PAID')
      .reduce((sum, e) => sum + (e.payout_amount_inr || 0), 0);

    return res.json({
      verifiedMinutes,
      verifiedHours: Math.round((verifiedMinutes / 60) * 10) / 10,
      pendingAssignmentsCount: new Set(pendingEvents.map((e) => e.assignment_id)).size,
      totalPaidInr,
      pendingPayoutInr,
      entries,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/attendance/assignment/:assignmentId
router.get('/assignment/:assignmentId', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === 'CSR') {
      return res.status(403).json({ error: 'Forbidden: CSR role cannot view attendance records.' });
    }

    const assignment = await VolunteerAssignment.findOne({ id: req.params.assignmentId }).lean();
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }

    const vp = await VolunteerProfile.findOne({ id: assignment.volunteer_profile_id }).lean();
    const isAssignedVolunteer = Boolean(vp && vp.profile_id === req.user.id);

    if (req.user.role !== 'ADMIN' && !isAssignedVolunteer) {
      if (req.user.verification_status !== 'APPROVED') {
        return res.status(403).json({
          error: `Account verification status "${req.user.verification_status}" cannot access org attendance.`,
        });
      }
      await assertOrgMember(req.user, assignment.organization_id, [
        'ORG_ADMIN',
        'COORDINATOR',
        'SUPERVISOR',
      ]);
    }

    const events = await AttendanceEvent.find({ assignment_id: req.params.assignmentId })
      .sort({ device_recorded_at: 1 })
      .lean();
    return res.json({ events });
  } catch (err) {
    return next(err);
  }
});

// GET /api/attendance/org/:orgId/queue (NGO supervisor queue of volunteer check-ins/outs)
router.get('/org/:orgId/queue', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.orgId, [
      'ORG_ADMIN',
      'COORDINATOR',
      'SUPERVISOR',
    ]);
    assertOrgVerified(org);

    const [assignments, shifts, profiles, events, ledgers] = await Promise.all([
      VolunteerAssignment.find({
        organization_id: req.params.orgId,
        status: { $in: ['ACCEPTED', 'COMPLETED'] },
      }).lean(),
      Shift.find({ organization_id: req.params.orgId }).lean(),
      VolunteerProfile.find({}).lean(),
      AttendanceEvent.find({ organization_id: req.params.orgId }).lean(),
      ServiceLedger.find({ organization_id: req.params.orgId, is_reversed: false }).lean(),
    ]);

    const queue = assignments
      .map((a) => {
        const shift = shifts.find((s) => s.id === a.shift_id);
        const vp = profiles.find((p) => p.id === a.volunteer_profile_id);
        const aEvents = events.filter((e) => e.assignment_id === a.id);
        const checkIn = aEvents.find((e) => e.event_type === 'CHECK_IN') || null;
        const checkOut = aEvents.find((e) => e.event_type === 'CHECK_OUT') || null;
        const ledger = ledgers.find((l) => l.assignment_id === a.id) || null;
        return {
          assignment_id: a.id,
          shift_title: shift?.title || a.shift_id,
          stipend_inr: shift?.stipend_inr || 0,
          volunteer_name: vp?.full_name || a.volunteer_profile_id,
          volunteer_profile_id: a.volunteer_profile_id,
          check_in: checkIn,
          check_out: checkOut,
          ledger,
        };
      })
      .filter((row) => row.check_in !== null || row.check_out !== null);

    return res.json({ queue });
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance/assignment/:assignmentId/review (NGO supervisor approves/rejects hours & creates payout entry)
router.post(
  '/assignment/:assignmentId/review',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const {
        approved,
        notes,
        override_geofence = false,
        payout_amount_inr,
        mark_paid = false,
        payout_reference,
      } = req.body;
      if (typeof approved !== 'boolean') {
        return res.status(400).json({ error: 'approved (boolean) is required.' });
      }

      const assignment = await VolunteerAssignment.findOne({ id: req.params.assignmentId });
      if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });

      const vp = await VolunteerProfile.findOne({ id: assignment.volunteer_profile_id }).lean();
      if (!vp) return res.status(404).json({ error: 'Volunteer profile not found.' });

      if (vp.profile_id === req.user.id) {
        return res.status(403).json({
          error: 'Self-approval prohibited: volunteer cannot approve their own attendance.',
        });
      }

      const org = await assertOrgMember(req.user, assignment.organization_id, [
        'ORG_ADMIN',
        'COORDINATOR',
        'SUPERVISOR',
      ]);
      assertOrgVerified(org);

      const existingLedger = await ServiceLedger.findOne({
        assignment_id: assignment.id,
        is_reversed: false,
      }).lean();
      if (existingLedger) {
        return res.status(409).json({
          error: 'Duplicate approval blocked: verified service ledger entry already exists.',
        });
      }

      const [checkIn, checkOut] = await Promise.all([
        AttendanceEvent.findOne({ assignment_id: assignment.id, event_type: 'CHECK_IN' }),
        AttendanceEvent.findOne({ assignment_id: assignment.id, event_type: 'CHECK_OUT' }),
      ]);

      if (!checkIn || !checkOut) {
        return res.status(400).json({
          error: 'Both CHECK_IN and CHECK_OUT events must be synchronized before supervisor review.',
        });
      }

      const now = new Date().toISOString();
      if (!approved) {
        await AttendanceEvent.updateMany(
          { assignment_id: assignment.id },
          {
            verification_status: 'REJECTED',
            reviewed_by: req.user.id,
            reviewed_at: now,
            review_notes: notes ? String(notes).trim() : 'Rejected by supervisor',
          }
        );

        await recordAudit(
          req.user.id,
          'REJECT_ATTENDANCE',
          'volunteer_assignments',
          assignment.id,
          notes || 'Rejected'
        );

        return res.json({ ledgerEntry: null, approvedMinutes: 0, status: 'REJECTED' });
      }

      const hasOutsideFence =
        checkIn.fence_status === 'OUTSIDE_FENCE' || checkOut.fence_status === 'OUTSIDE_FENCE';
      const cleanNotes = notes ? String(notes).trim() : '';
      if (hasOutsideFence && (override_geofence !== true || cleanNotes.length === 0)) {
        return res.status(400).json({
          error:
            'Geofence policy block: OUTSIDE_FENCE attendance cannot be approved without override_geofence=true and documented supervisor notes.',
        });
      }

      const approvedMinutes = Math.floor(
        (new Date(checkOut.device_recorded_at).getTime() -
          new Date(checkIn.device_recorded_at).getTime()) /
          60000
      );
      if (approvedMinutes <= 0 || approvedMinutes > 1440) {
        return res.status(400).json({ error: `Invalid attendance duration (${approvedMinutes} min).` });
      }

      const shift = await Shift.findOne({ id: assignment.shift_id }).lean();
      if (!shift) return res.status(404).json({ error: 'Associated shift not found.' });

      const amount =
        payout_amount_inr != null ? Number(payout_amount_inr) : Number(shift.stipend_inr || 0);
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ error: 'payout_amount_inr must be a non-negative number.' });
      }

      const approvalNotes = hasOutsideFence
        ? `[GEOFENCE_OVERRIDE] ${cleanNotes}`
        : cleanNotes || null;

      await AttendanceEvent.updateMany(
        { assignment_id: assignment.id },
        {
          verification_status: 'APPROVED',
          reviewed_by: req.user.id,
          reviewed_at: now,
          review_notes: approvalNotes || 'Verified & approved',
        }
      );

      assignment.status = 'COMPLETED';
      await assignment.save();

      const ledgerEntry = await ServiceLedger.create({
        id: makeId('slg'),
        assignment_id: assignment.id,
        shift_id: shift.id,
        shift_title: shift.title,
        organization_id: assignment.organization_id,
        organization_name: org.name,
        disaster_id: shift.disaster_id,
        volunteer_profile_id: vp.id,
        check_in_event_id: checkIn.id,
        check_out_event_id: checkOut.id,
        approved_minutes: approvedMinutes,
        approved_by: req.user.id,
        approval_notes: approvalNotes,
        approved_at: now,
        is_reversed: false,
        payout_amount_inr: amount,
        payout_status: mark_paid ? 'PAID' : 'APPROVED',
        payout_reference: mark_paid
          ? payout_reference || `UPI-${Math.floor(100000 + Math.random() * 900000)}`
          : null,
        paid_at: mark_paid ? now : null,
      });

      await recordAudit(
        req.user.id,
        hasOutsideFence ? 'APPROVE_SERVICE_HOURS_GEOFENCE_OVERRIDE' : 'APPROVE_SERVICE_HOURS',
        'service_ledger',
        ledgerEntry.id,
        `Credited ${approvedMinutes} minutes & ₹${amount} for assignment ${assignment.id}`
      );

      return res.json({ ledgerEntry, approvedMinutes, status: 'APPROVED' });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/attendance/payouts/:ledgerId/pay (NGO/Admin marks approved mission payout as PAID)
router.post('/payouts/:ledgerId/pay', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const ledger = await ServiceLedger.findOne({ id: req.params.ledgerId, is_reversed: false });
    if (!ledger) return res.status(404).json({ error: 'Service ledger entry not found.' });

    const org = await assertOrgMember(req.user, ledger.organization_id, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);
    const vp = await VolunteerProfile.findOne({ id: ledger.volunteer_profile_id }).lean();
    if (vp && vp.profile_id === req.user.id) {
      return res.status(403).json({ error: 'Self-payout release is prohibited.' });
    }

    ledger.payout_status = 'PAID';
    ledger.payout_reference =
      req.body?.payout_reference || `UPI-${Math.floor(100000 + Math.random() * 900000)}`;
    ledger.paid_at = new Date().toISOString();
    await ledger.save();

    await recordAudit(
      req.user.id,
      'RELEASE_VOLUNTEER_PAYOUT',
      'service_ledger',
      ledger.id,
      `Paid ₹${ledger.payout_amount_inr} (${ledger.payout_reference})`
    );

    return res.json({ ledgerEntry: ledger });
  } catch (err) {
    return next(err);
  }
});

export default router;
