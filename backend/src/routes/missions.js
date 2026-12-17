import express from 'express';
import { optionalAuth, requireApprovedAccount, requireAuth } from '../middleware/auth.js';
import { Disaster } from '../models/Disaster.js';
import { Shift, VolunteerApplication, VolunteerAssignment } from '../models/Mission.js';
import {
  VolunteerCredential,
  VolunteerProfile,
  VolunteerSkill,
} from '../models/Volunteer.js';
import { recordAudit } from '../utils/audit.js';
import { evaluateVolunteerForShift } from '../utils/eligibility.js';
import { makeId } from '../utils/id.js';
import { assertOrgMember, assertOrgVerified } from '../utils/orgAccess.js';

const router = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

// GET /api/shifts (Public/Volunteer feed of NGO shifts/missions, optionally filtered)
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    if (!validateStringQueryParams(req, res, ['organizationId', 'disasterId', 'mode', 'city'])) {
      return;
    }
    const query = {};
    if (req.query.organizationId) query.organization_id = req.query.organizationId;
    if (req.query.disasterId && req.query.disasterId !== 'ALL') {
      query.disaster_id = req.query.disasterId;
    }
    if (req.query.mode && req.query.mode !== 'ALL') {
      query.participation_mode = req.query.mode;
    }
    if (req.query.city) {
      query.site_city = { $regex: escapeRegex(String(req.query.city).trim()), $options: 'i' };
    }

    const shifts = await Shift.find(query).sort({ created_at: -1 }).lean();
    return res.json({ shifts });
  } catch (err) {
    return next(err);
  }
});

// POST /api/shifts (Verified NGO ORG_ADMIN/COORDINATOR creates a shift/mission)
router.post('/', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const {
      disaster_id,
      organization_id,
      project_id = null,
      requirement_id = null,
      location_id = null,
      site_name = '',
      site_city,
      site_state,
      site_lat = null,
      site_lng = null,
      title,
      description = '',
      participation_mode = 'FIELD',
      affiliation_policy = 'ANY_VERIFIED',
      required_skill_category = null,
      required_credential_keyword = null,
      safety_tier = 'STANDARD',
      min_hours_required = 4,
      starts_at,
      ends_at,
      max_capacity = 5,
      service_radius_km = 50,
      stipend_inr = 500,
    } = req.body;

    if (!organization_id || !disaster_id || !title || !site_city || !site_state) {
      return res.status(400).json({
        error: 'organization_id, disaster_id, title, site_city, and site_state are required.',
      });
    }

    const cap = Number(max_capacity);
    const minHrs = Number(min_hours_required);
    const radiusKm = Number(service_radius_km);
    const stipend = Number(stipend_inr);
    if (!Number.isFinite(cap) || cap < 1) {
      return res.status(400).json({ error: 'max_capacity must be a finite number >= 1.' });
    }
    if (!Number.isFinite(minHrs) || minHrs < 1) {
      return res.status(400).json({ error: 'min_hours_required must be a finite number >= 1.' });
    }
    if (!Number.isFinite(radiusKm) || radiusKm < 1) {
      return res.status(400).json({ error: 'service_radius_km must be a finite number >= 1.' });
    }
    if (!Number.isFinite(stipend) || stipend < 0) {
      return res.status(400).json({ error: 'stipend_inr must be a finite non-negative number.' });
    }

    const startIso = starts_at || new Date().toISOString();
    const endIso = ends_at || new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return res.status(400).json({
        error: 'Valid starts_at and ends_at (with ends_at > starts_at) are required.',
      });
    }

    const org = await assertOrgMember(req.user, organization_id, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);

    const disaster = await Disaster.findOne({ id: disaster_id }).lean();
    if (!disaster) return res.status(404).json({ error: 'Disaster not found.' });

    const shift = await Shift.create({
      id: makeId('shift'),
      disaster_id,
      disaster_name: disaster.name,
      organization_id,
      organization_name: org.name,
      project_id,
      requirement_id,
      location_id,
      site_name: site_name || `${site_city} Relief Site`,
      site_city: String(site_city).trim(),
      site_state: String(site_state).trim(),
      site_lat: site_lat != null ? Number(site_lat) : null,
      site_lng: site_lng != null ? Number(site_lng) : null,
      title: String(title).trim(),
      description: String(description || '').trim(),
      participation_mode,
      affiliation_policy,
      required_skill_category,
      required_credential_keyword,
      safety_tier,
      min_hours_required: minHrs,
      starts_at: startIso,
      ends_at: endIso,
      max_capacity: cap,
      assigned_count: 0,
      service_radius_km: radiusKm,
      stipend_inr: stipend,
      status: 'OPEN',
      created_by: req.user.id,
    });

    await recordAudit(
      req.user.id,
      'CREATE_SHIFT',
      'shifts',
      shift.id,
      `Created shift "${shift.title}" (${shift.max_capacity} seats)`
    );

    return res.status(201).json({ shift });
  } catch (err) {
    return next(err);
  }
});

// GET /api/shifts/:id/shortlist (NGO coordinator evaluates all volunteers for shift)
router.get('/:id/shortlist', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const shift = await Shift.findOne({ id: req.params.id }).lean();
    if (!shift) return res.status(404).json({ error: 'Shift not found.' });

    const org = await assertOrgMember(req.user, shift.organization_id, [
      'ORG_ADMIN',
      'COORDINATOR',
    ]);
    assertOrgVerified(org);

    const [profiles, skills, credentials, assignments] = await Promise.all([
      VolunteerProfile.find({}).lean(),
      VolunteerSkill.find({}).lean(),
      VolunteerCredential.find({}).lean(),
      VolunteerAssignment.find({}).lean(),
    ]);

    const evaluated = profiles
      .map((vp) =>
        evaluateVolunteerForShift(
          vp,
          skills.filter((s) => s.volunteer_profile_id === vp.id),
          credentials.filter((c) => c.volunteer_profile_id === vp.id),
          assignments,
          shift
        )
      )
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        if (a.eligible && b.eligible) {
          if (b.suitability_rank_score !== a.suitability_rank_score) {
            return b.suitability_rank_score - a.suitability_rank_score;
          }
          const da = a.distance_km ?? 9999;
          const db = b.distance_km ?? 9999;
          if (da !== db) return da - db;
        }
        return a.volunteer_profile_id.localeCompare(b.volunteer_profile_id);
      });

    return res.json({ shortlist: evaluated });
  } catch (err) {
    return next(err);
  }
});

// POST /api/shifts/:id/apply (Volunteer expresses interest in a mission)
router.post('/:id/apply', requireAuth, async (req, res, next) => {
  try {
    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp) {
      return res
        .status(400)
        .json({ error: 'Complete your volunteer onboarding profile before applying to shifts.' });
    }

    const shift = await Shift.findOne({ id: req.params.id }).lean();
    if (!shift) return res.status(404).json({ error: 'Shift not found.' });

    if (shift.status !== 'OPEN' || shift.assigned_count >= shift.max_capacity) {
      return res.status(400).json({
        error: `Shift "${shift.title}" has no remaining capacity (${shift.assigned_count}/${shift.max_capacity}).`,
      });
    }

    const dup = await VolunteerApplication.findOne({
      shift_id: shift.id,
      volunteer_profile_id: vp.id,
      status: { $ne: 'WITHDRAWN' },
    }).lean();
    if (dup) {
      return res.status(409).json({ error: 'You have already submitted an application for this shift.' });
    }

    const [skills, credentials, assignments] = await Promise.all([
      VolunteerSkill.find({ volunteer_profile_id: vp.id }).lean(),
      VolunteerCredential.find({ volunteer_profile_id: vp.id }).lean(),
      VolunteerAssignment.find({ volunteer_profile_id: vp.id }).lean(),
    ]);

    const evalRes = evaluateVolunteerForShift(vp, skills, credentials, assignments, shift);
    const note = req.body?.application_note ? String(req.body.application_note).trim() : null;

    const application = await VolunteerApplication.create({
      id: makeId('app'),
      shift_id: shift.id,
      volunteer_profile_id: vp.id,
      application_note: note,
      eligible_at_apply: evalRes.eligible,
      eligibility_summary: evalRes.eligible
        ? evalRes.inclusion_reasons.join('; ')
        : evalRes.exclusion_reasons.join('; '),
      status: 'PENDING',
    });

    return res.status(201).json({ application });
  } catch (err) {
    return next(err);
  }
});

// POST /api/shifts/:id/offer (NGO coordinator directly offers assignment to eligible volunteer)
router.post('/:id/offer', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const { volunteer_profile_id } = req.body;
    if (!volunteer_profile_id) {
      return res.status(400).json({ error: 'volunteer_profile_id is required.' });
    }

    const shift = await Shift.findOne({ id: req.params.id }).lean();
    if (!shift) return res.status(404).json({ error: 'Shift not found.' });

    const org = await assertOrgMember(req.user, shift.organization_id, [
      'ORG_ADMIN',
      'COORDINATOR',
    ]);
    assertOrgVerified(org);

    const vp = await VolunteerProfile.findOne({ id: volunteer_profile_id }).lean();
    if (!vp) return res.status(404).json({ error: 'Volunteer profile not found.' });

    const [skills, credentials, assignments] = await Promise.all([
      VolunteerSkill.find({ volunteer_profile_id: vp.id }).lean(),
      VolunteerCredential.find({ volunteer_profile_id: vp.id }).lean(),
      VolunteerAssignment.find({ volunteer_profile_id: vp.id }).lean(),
    ]);

    const evalRes = evaluateVolunteerForShift(vp, skills, credentials, assignments, shift);
    if (!evalRes.eligible) {
      return res.status(403).json({
        error: `Cannot assign ineligible volunteer "${vp.full_name}": ${evalRes.exclusion_reasons.join(' ')}`,
      });
    }

    const assignment = await VolunteerAssignment.create({
      id: makeId('assign'),
      shift_id: shift.id,
      volunteer_profile_id: vp.id,
      organization_id: shift.organization_id,
      application_id: null,
      assigned_by: req.user.id,
      status: 'OFFERED',
    });

    await recordAudit(
      req.user.id,
      'OFFER_ASSIGNMENT',
      'volunteer_assignments',
      assignment.id,
      `Offered shift ${shift.id} to ${vp.full_name}`
    );

    return res.status(201).json({ assignment });
  } catch (err) {
    return next(err);
  }
});

// GET /api/shifts/applications/org/:orgId (NGO sees incoming volunteer interest requests)
router.get('/applications/org/:orgId', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.orgId, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);

    const shifts = await Shift.find({ organization_id: req.params.orgId }).lean();
    const shiftIds = shifts.map((s) => s.id);
    const applications = await VolunteerApplication.find({ shift_id: { $in: shiftIds } })
      .sort({ created_at: -1 })
      .lean();

    const profiles = await VolunteerProfile.find({
      id: { $in: applications.map((a) => a.volunteer_profile_id) },
    }).lean();

    const enriched = applications.map((app) => ({
      ...app,
      volunteer: profiles.find((p) => p.id === app.volunteer_profile_id) || null,
      shift: shifts.find((s) => s.id === app.shift_id) || null,
    }));

    return res.json({ applications: enriched });
  } catch (err) {
    return next(err);
  }
});

// POST /api/shifts/applications/:appId/review (NGO Admin approves or rejects volunteer interest)
router.post(
  '/applications/:appId/review',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const { decision, reason } = req.body;
      if (!['APPROVED', 'REJECTED'].includes(decision)) {
        return res.status(400).json({ error: 'decision must be APPROVED or REJECTED.' });
      }

      const app = await VolunteerApplication.findOne({ id: req.params.appId }).lean();
      if (!app) return res.status(404).json({ error: 'Application not found.' });

      const shift = await Shift.findOne({ id: app.shift_id }).lean();
      if (!shift) return res.status(404).json({ error: 'Associated shift not found.' });

      const org = await assertOrgMember(req.user, shift.organization_id, [
        'ORG_ADMIN',
        'COORDINATOR',
      ]);
      assertOrgVerified(org);

      const vp = await VolunteerProfile.findOne({ id: app.volunteer_profile_id }).lean();
      if (!vp) return res.status(404).json({ error: 'Volunteer profile not found.' });

      if (decision === 'APPROVED') {
        const [skills, credentials, assignments] = await Promise.all([
          VolunteerSkill.find({ volunteer_profile_id: vp.id }).lean(),
          VolunteerCredential.find({ volunteer_profile_id: vp.id }).lean(),
          VolunteerAssignment.find({ volunteer_profile_id: vp.id }).lean(),
        ]);
        const evalRes = evaluateVolunteerForShift(vp, skills, credentials, assignments, shift);
        if (!evalRes.eligible) {
          return res.status(403).json({
            error: `Eligibility check failed: ${evalRes.exclusion_reasons.join(' ')}`,
          });
        }
      }

      const now = new Date().toISOString();
      const updatedApp = await VolunteerApplication.findOneAndUpdate(
        { id: app.id, status: 'PENDING' },
        {
          $set: {
            status: decision,
            reviewed_by: req.user.id,
            reviewed_at: now,
            decision_reason: reason ? String(reason).trim() : null,
          },
        },
        { new: true }
      );
      if (!updatedApp) {
        return res.status(409).json({ error: 'Application has already been reviewed.' });
      }

      let assignment = null;
      if (decision === 'APPROVED') {
        assignment = await VolunteerAssignment.create({
          id: makeId('assign'),
          shift_id: shift.id,
          volunteer_profile_id: vp.id,
          organization_id: shift.organization_id,
          application_id: updatedApp.id,
          assigned_by: req.user.id,
          status: 'OFFERED',
        });
      }

      await recordAudit(
        req.user.id,
        `APPLICATION_${decision}`,
        'volunteer_applications',
        updatedApp.id,
        reason || decision
      );

      return res.json({ application: updatedApp, assignment });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/shifts/assignments/my (Volunteer views own applications & mission offers/assignments)
router.get('/assignments/my', requireAuth, async (req, res, next) => {
  try {
    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp) return res.json({ applications: [], assignments: [] });

    const [applications, assignments] = await Promise.all([
      VolunteerApplication.find({ volunteer_profile_id: vp.id }).sort({ created_at: -1 }).lean(),
      VolunteerAssignment.find({ volunteer_profile_id: vp.id }).sort({ created_at: -1 }).lean(),
    ]);
    return res.json({ applications, assignments });
  } catch (err) {
    return next(err);
  }
});

// POST /api/shifts/assignments/:assignmentId/respond (Volunteer accepts or declines offer)
router.post('/assignments/:assignmentId/respond', requireAuth, async (req, res, next) => {
  try {
    const { decision } = req.body;
    if (!['ACCEPTED', 'DECLINED'].includes(decision)) {
      return res.status(400).json({ error: 'decision must be ACCEPTED or DECLINED.' });
    }

    const existingAssignment = await VolunteerAssignment.findOne({
      id: req.params.assignmentId,
    }).lean();
    if (!existingAssignment) return res.status(404).json({ error: 'Assignment not found.' });

    if (req.user.role !== 'VOLUNTEER') {
      return res.status(403).json({
        error: 'Only the assigned volunteer can accept or decline this assignment.',
      });
    }

    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp || existingAssignment.volunteer_profile_id !== vp.id) {
      return res.status(403).json({
        error: 'Only the assigned volunteer can accept or decline this assignment.',
      });
    }

    const now = new Date().toISOString();
    const updatedAssignment = await VolunteerAssignment.findOneAndUpdate(
      { id: req.params.assignmentId, volunteer_profile_id: vp.id, status: 'OFFERED' },
      {
        $set: {
          status: decision,
          ...(decision === 'ACCEPTED' ? { accepted_at: now } : { declined_at: now }),
        },
      },
      { new: true }
    );
    if (!updatedAssignment) {
      return res
        .status(400)
        .json({ error: `Assignment already resolved with status "${existingAssignment.status}".` });
    }

    let resultShift = null;
    if (decision === 'ACCEPTED') {
      const updatedShift = await Shift.findOneAndUpdate(
        {
          id: updatedAssignment.shift_id,
          status: 'OPEN',
          $expr: { $lt: ['$assigned_count', '$max_capacity'] },
        },
        [
          {
            $set: {
              assigned_count: { $add: ['$assigned_count', 1] },
              status: {
                $cond: [
                  { $gte: [{ $add: ['$assigned_count', 1] }, '$max_capacity'] },
                  'FILLED',
                  'OPEN',
                ],
              },
            },
          },
        ],
        { new: true }
      );

      if (!updatedShift) {
        await VolunteerAssignment.findOneAndUpdate(
          { id: updatedAssignment.id, volunteer_profile_id: vp.id, status: 'ACCEPTED' },
          { $set: { status: 'OFFERED', accepted_at: null } }
        );
        const currentShift = await Shift.findOne({ id: updatedAssignment.shift_id }).lean();
        if (!currentShift) {
          return res.status(404).json({ error: 'Shift not found.' });
        }
        return res.status(409).json({
          error: `Capacity protection triggered: shift "${currentShift.title}" is already full (${currentShift.assigned_count}/${currentShift.max_capacity}).`,
        });
      }
      resultShift = updatedShift;
    } else {
      resultShift = await Shift.findOne({ id: updatedAssignment.shift_id }).lean();
      if (!resultShift) {
        return res.status(404).json({ error: 'Shift not found.' });
      }
    }

    await recordAudit(
      req.user.id,
      `ASSIGNMENT_${decision}`,
      'volunteer_assignments',
      updatedAssignment.id,
      `Shift ${resultShift.id}`
    );

    return res.json({ assignment: updatedAssignment, shift: resultShift });
  } catch (err) {
    return next(err);
  }
});

export default router;
