import express from 'express';
import {
  optionalAuth,
  requireApprovedAccount,
  requireAuth,
  requireRoles,
} from '../middleware/auth.js';
import { Disaster } from '../models/Disaster.js';
import { Shift, VolunteerApplication } from '../models/Mission.js';
import {
  Organization,
  OrganizationMembership,
  ReliefDelivery,
  ReliefProject,
  ReliefRequirement,
  ReliefUpdate,
} from '../models/Organization.js';
import { User } from '../models/User.js';
import {
  VolunteerCredential,
  VolunteerProfile,
  VolunteerSkill,
} from '../models/Volunteer.js';
import { recordAudit } from '../utils/audit.js';
import { makeId } from '../utils/id.js';
import { assertOrgMember, assertOrgVerified } from '../utils/orgAccess.js';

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

// GET /api/organizations
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const allOrgs = await Organization.find({}).sort({ created_at: -1 }).lean();
    if (req.user?.role === 'ADMIN') {
      return res.json({ organizations: allOrgs });
    }

    const memberships = req.user
      ? await OrganizationMembership.find({ profile_id: req.user.id, status: 'ACTIVE' }).lean()
      : [];
    const memberOrgIds = new Set(memberships.map((m) => m.organization_id));

    const visible = allOrgs.filter(
      (org) =>
        org.verification_status === 'VERIFIED' ||
        (req.user && (org.created_by === req.user.id || memberOrgIds.has(org.id)))
    );
    return res.json({ organizations: visible });
  } catch (err) {
    return next(err);
  }
});

// GET /api/organizations/memberships/my (Caller's active org memberships, or all active for ADMIN)
router.get('/memberships/my', requireAuth, async (req, res, next) => {
  try {
    const query =
      req.user.role === 'ADMIN'
        ? { status: 'ACTIVE' }
        : { profile_id: req.user.id, status: 'ACTIVE' };
    const memberships = await OrganizationMembership.find(query).lean();
    return res.json({ memberships });
  } catch (err) {
    return next(err);
  }
});

// POST /api/organizations (Register NGO -> starts PENDING_REVIEW)
router.post('/', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const { name, registration_number, org_type, state, city, contact_email, contact_phone } =
      req.body;
    if (!name || !registration_number || !state || !city) {
      return res.status(400).json({
        error: 'name, registration_number, city, and state are required.',
      });
    }

    const org = await Organization.create({
      id: makeId('org'),
      name: String(name).trim(),
      registration_number: String(registration_number).trim(),
      org_type: org_type || 'NGO',
      state: String(state).trim(),
      city: String(city).trim(),
      contact_email: contact_email ? String(contact_email).trim() : null,
      contact_phone: contact_phone ? String(contact_phone).trim() : null,
      verification_status: 'PENDING_REVIEW',
      created_by: req.user.id,
    });

    const membership = await OrganizationMembership.create({
      id: makeId('mem'),
      organization_id: org.id,
      profile_id: req.user.id,
      member_role: 'ORG_ADMIN',
      status: 'ACTIVE',
      granted_by: req.user.id,
    });

    await recordAudit(
      req.user.id,
      'REGISTER_ORGANIZATION',
      'organizations',
      org.id,
      `Submitted organization "${org.name}" for verification review`
    );

    return res.status(201).json({ organization: org, membership });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/organizations/:id/verify (ADMIN only, blocks self-verification)
router.patch(
  '/:id/verify',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const { status, notes } = req.body;
      if (!['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING_REVIEW'].includes(status)) {
        return res.status(400).json({ error: 'Invalid verification status.' });
      }

      const existing = await Organization.findOne({ id: req.params.id });
      if (!existing) {
        return res.status(404).json({ error: 'Organization not found.' });
      }
      if (existing.created_by === req.user.id && status === 'VERIFIED') {
        return res.status(403).json({
          error: 'Self-verification prohibited: administrator cannot approve an organization they created.',
        });
      }

      existing.verification_status = status;
      existing.verified_by = req.user.id;
      existing.verified_at = new Date().toISOString();
      existing.verification_notes = notes ? String(notes).trim() : null;
      await existing.save();

      await recordAudit(
        req.user.id,
        'VERIFY_ORGANIZATION',
        'organizations',
        existing.id,
        `Set "${existing.name}" status to ${status}`
      );

      return res.json({ organization: existing });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/organizations/:id/requests (Org members & ADMIN inspect pending/approved registrations and requests)
router.get('/:id/requests', requireAuth, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.id, [
      'ORG_ADMIN',
      'COORDINATOR',
      'SUPERVISOR',
    ]);
    const isAdmin = req.user.role === 'ADMIN';

    if (req.user.verification_status !== 'APPROVED') {
      return res.json({
        organization: org,
        signupAccounts: [],
        affiliatedVolunteers: [],
        unconsentedAffiliatedCount: 0,
        shiftApplications: [],
      });
    }

    const orgTokens = org.name
      .toLowerCase()
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);

    const [users, orgVolProfiles, orgSkills, orgCreds, orgShifts] = await Promise.all([
      User.find({ is_demo: false }).sort({ created_at: -1 }).lean(),
      VolunteerProfile.find({
        affiliation_type: 'NGO_AFFILIATED',
        affiliated_org_id: org.id,
      })
        .sort({ created_at: -1 })
        .lean(),
      VolunteerSkill.find({}).lean(),
      VolunteerCredential.find({}).sort({ created_at: -1 }).lean(),
      Shift.find({ organization_id: org.id }).lean(),
    ]);

    const signupAccounts = users
      .filter((u) => {
        if (isAdmin) return true;
        if (org.created_by === u.id) return true;
        const uOrg = String(u.organization_name || '').toLowerCase().trim();
        if (!uOrg || uOrg.length < 3) return false;
        return orgTokens.some((tok) => tok.includes(uOrg) || uOrg.includes(tok));
      })
      .map((u) => ({
        id: u.id,
        full_name: u.full_name,
        role: u.role,
        organization_name: u.organization_name || null,
        verification_status: u.verification_status,
        email: isAdmin ? u.email : null,
        phone: isAdmin ? u.phone : null,
        created_at: u.created_at,
      }));

    const consentedVols = orgVolProfiles.filter((vp) => Boolean(vp.consent_personal_info_org));
    const unconsentedAffiliatedCount = orgVolProfiles.length - consentedVols.length;

    const affiliatedVolunteers = consentedVols.map((vp) => ({
      profile: vp,
      skills: orgSkills.filter((s) => s.volunteer_profile_id === vp.id),
      credentials: orgCreds.filter((c) => c.volunteer_profile_id === vp.id),
    }));

    const shiftIds = orgShifts.map((s) => s.id);
    const applications =
      shiftIds.length > 0
        ? await VolunteerApplication.find({ shift_id: { $in: shiftIds } })
            .sort({ created_at: -1 })
            .lean()
        : [];
    const applicantVols =
      applications.length > 0
        ? await VolunteerProfile.find({
            id: { $in: applications.map((a) => a.volunteer_profile_id) },
          }).lean()
        : [];

    const shiftApplications = applications.map((app) => ({
      ...app,
      volunteer: applicantVols.find((v) => v.id === app.volunteer_profile_id) || null,
      shift: orgShifts.find((s) => s.id === app.shift_id) || null,
    }));

    return res.json({
      organization: org,
      signupAccounts,
      affiliatedVolunteers,
      unconsentedAffiliatedCount,
      shiftApplications,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/organizations/:id/projects (Isolated drafts vs public active)
router.get('/:id/projects', optionalAuth, async (req, res, next) => {
  try {
    const org = await Organization.findOne({ id: req.params.id }).lean();
    if (!org) return res.status(404).json({ error: 'Organization not found.' });

    const projects = await ReliefProject.find({ organization_id: req.params.id }).lean();
    const isAdmin = req.user?.role === 'ADMIN';
    const membership = req.user
      ? await OrganizationMembership.findOne({
          organization_id: req.params.id,
          profile_id: req.user.id,
          status: 'ACTIVE',
        }).lean()
      : null;

    const visible = projects.filter((p) => {
      if (isAdmin || membership) return true;
      return p.status === 'ACTIVE' && org.verification_status === 'VERIFIED';
    });

    return res.json({ projects: visible });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/projects/:projectId', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.id, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);
    const { title, description, status } = req.body;
    if (typeof title !== 'string' || !title.trim() || title.length > 200 ||
        typeof description !== 'string' || description.length > 5000 ||
        !['ACTIVE', 'DRAFT', 'PAUSED', 'COMPLETED', 'ARCHIVED'].includes(status)) {
      return res.status(400).json({ error: 'Provide a title (1-200 characters), description (up to 5000 characters), and valid status.' });
    }
    const project = await ReliefProject.findOneAndUpdate(
      { id: req.params.projectId, organization_id: req.params.id },
      { $set: { title: title.trim(), description: description.trim(), status } },
      { new: true, runValidators: true }
    );
    if (!project) return res.status(404).json({ error: 'Project not found in this organization.' });
    return res.json({ project });
  } catch (error) { return next(error); }
});

// POST /api/organizations/:id/projects
router.post('/:id/projects', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.id, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);

    const { disaster_id, location_id, title, description, is_general_humanitarian, status } =
      req.body;
    const isGeneral = Boolean(is_general_humanitarian);
    if (!title || (!disaster_id && !isGeneral)) {
      return res.status(400).json({
        error: 'title and either disaster_id or is_general_humanitarian=true are required.',
      });
    }

    if (disaster_id) {
      const dis = await Disaster.findOne({ id: disaster_id }).lean();
      if (!dis) {
        return res.status(404).json({ error: 'Referenced disaster_id not found.' });
      }
    }

    const project = await ReliefProject.create({
      id: makeId('proj'),
      disaster_id: disaster_id || null,
      organization_id: req.params.id,
      location_id: location_id || null,
      title: String(title).trim(),
      description: String(description || '').trim(),
      is_general_humanitarian: isGeneral,
      status: status || 'ACTIVE',
      created_by: req.user.id,
    });

    return res.status(201).json({ project });
  } catch (err) {
    return next(err);
  }
});

// GET /api/organizations/requirements/list
router.get('/requirements/list', async (req, res, next) => {
  try {
    if (!validateStringQueryParams(req, res, ['disasterId', 'organizationId'])) {
      return;
    }
    const query = {};
    if (req.query.disasterId && req.query.disasterId !== 'ALL') {
      query.disaster_id = req.query.disasterId;
    }
    if (req.query.organizationId && req.query.organizationId !== 'ALL') {
      query.organization_id = req.query.organizationId;
    }
    const requirements = await ReliefRequirement.find(query).sort({ created_at: -1 }).lean();
    res.json({ requirements });
  } catch (err) {
    next(err);
  }
});

// POST /api/organizations/:id/requirements
router.post('/:id/requirements', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.id, ['ORG_ADMIN', 'COORDINATOR']);
    assertOrgVerified(org);

    const {
      disaster_id,
      project_id,
      location_id,
      title,
      category,
      target_quantity,
      unit,
      required_verified_skill,
      safety_tier,
      participation_mode,
    } = req.body;

    const targetQty = Number(target_quantity);
    if (!title || !Number.isFinite(targetQty) || targetQty <= 0 || !unit || !disaster_id || !category) {
      return res.status(400).json({
        error: 'disaster_id, title, category, positive numeric target_quantity, and unit are required.',
      });
    }

    const dis = await Disaster.findOne({ id: disaster_id }).lean();
    if (!dis) {
      return res.status(404).json({ error: 'Referenced disaster_id not found.' });
    }

    const requirement = await ReliefRequirement.create({
      id: makeId('req'),
      disaster_id,
      project_id: project_id || null,
      organization_id: req.params.id,
      location_id: location_id || null,
      title: String(title).trim(),
      category,
      target_quantity: targetQty,
      unit: String(unit).trim(),
      fulfilled_quantity: 0,
      required_verified_skill: required_verified_skill
        ? String(required_verified_skill).trim()
        : null,
      safety_tier: safety_tier || (required_verified_skill ? 'QUALIFIED_ONLY' : 'STANDARD'),
      participation_mode: participation_mode || 'FIELD',
      status: 'OPEN',
      created_by: req.user.id,
    });

    await ReliefUpdate.create({
      id: makeId('upd'),
      requirement_id: requirement.id,
      organization_id: req.params.id,
      actor_profile_id: req.user.id,
      update_type: 'CREATED',
      quantity_delta: 0,
      note: `Published requirement: ${requirement.target_quantity} ${requirement.unit}`,
    });

    await recordAudit(
      req.user.id,
      'PUBLISH_RELIEF_REQUIREMENT',
      'relief_requirements',
      requirement.id,
      `Published ${requirement.title} (${requirement.target_quantity} ${requirement.unit})`
    );

    return res.status(201).json({ requirement });
  } catch (err) {
    return next(err);
  }
});

// POST /api/organizations/:id/requirements/:reqId/claim
router.post(
  '/:id/requirements/:reqId/claim',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const org = await assertOrgMember(req.user, req.params.id, ['ORG_ADMIN', 'COORDINATOR']);
      assertOrgVerified(org);

      const requirement = await ReliefRequirement.findOne({ id: req.params.reqId });
      if (!requirement) return res.status(404).json({ error: 'Relief requirement not found.' });
      if (requirement.status !== 'OPEN') {
        return res
          .status(400)
          .json({ error: `Requirement cannot be claimed from status "${requirement.status}".` });
      }

      requirement.status = 'CLAIMED';
      requirement.claimed_by_org_id = req.params.id;
      await requirement.save();

      await ReliefUpdate.create({
        id: makeId('upd'),
        requirement_id: requirement.id,
        organization_id: req.params.id,
        actor_profile_id: req.user.id,
        update_type: 'CLAIMED',
        quantity_delta: 0,
        note: `Claimed by ${org.name}`,
      });

      return res.json({ requirement });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/organizations/:id/requirements/:reqId/progress
router.post(
  '/:id/requirements/:reqId/progress',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const org = await assertOrgMember(req.user, req.params.id, [
        'ORG_ADMIN',
        'COORDINATOR',
        'SUPERVISOR',
      ]);
      assertOrgVerified(org);

      const requirement = await ReliefRequirement.findOne({ id: req.params.reqId });
      if (!requirement) return res.status(404).json({ error: 'Relief requirement not found.' });

      if (
        req.user.role !== 'ADMIN' &&
        requirement.organization_id !== req.params.id &&
        requirement.claimed_by_org_id !== req.params.id
      ) {
        return res.status(403).json({
          error: 'Cross-organization isolation: unrelated orgs cannot update this requirement.',
        });
      }

      const delta = Number(req.body.quantity_delta);
      if (!Number.isFinite(delta) || delta <= 0) {
        return res.status(400).json({ error: 'Positive numeric quantity_delta required.' });
      }

      const nextQty = Math.min(requirement.target_quantity, requirement.fulfilled_quantity + delta);
      const nextStatus = nextQty >= requirement.target_quantity ? 'FULFILLED' : 'PARTIAL';

      requirement.fulfilled_quantity = nextQty;
      requirement.status = nextStatus;
      await requirement.save();

      await ReliefUpdate.create({
        id: makeId('upd'),
        requirement_id: requirement.id,
        organization_id: req.params.id,
        actor_profile_id: req.user.id,
        update_type: nextStatus === 'FULFILLED' ? 'FULFILLED' : 'PROGRESS',
        quantity_delta: delta,
        note: String(req.body.note || `Logged +${delta} ${requirement.unit}`),
      });

      return res.json({ requirement });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/organizations/:id/deliveries
router.get('/:id/deliveries', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    await assertOrgMember(req.user, req.params.id);
    const deliveries = await ReliefDelivery.find({ organization_id: req.params.id })
      .sort({ created_at: -1 })
      .lean();
    res.json({ deliveries });
  } catch (err) {
    next(err);
  }
});

// POST /api/organizations/:id/deliveries (Idempotent by client_event_id)
router.post('/:id/deliveries', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const org = await assertOrgMember(req.user, req.params.id, [
      'ORG_ADMIN',
      'COORDINATOR',
      'SUPERVISOR',
    ]);
    assertOrgVerified(org);

    const { requirement_id, item_label, quantity, unit, evidence_reference, client_event_id } =
      req.body;
    const qty = Number(quantity);
    if (!requirement_id || !item_label || !Number.isFinite(qty) || qty <= 0 || !client_event_id) {
      return res.status(400).json({
        error: 'requirement_id, item_label, positive numeric quantity, and client_event_id are required.',
      });
    }

    const reqDoc = await ReliefRequirement.findOne({ id: requirement_id }).lean();
    if (!reqDoc) return res.status(404).json({ error: 'Referenced relief requirement not found.' });

    if (
      req.user.role !== 'ADMIN' &&
      reqDoc.organization_id !== req.params.id &&
      reqDoc.claimed_by_org_id !== req.params.id
    ) {
      return res.status(403).json({
        error: 'Cross-organization isolation: cannot log deliveries for an unclaimed foreign requirement.',
      });
    }

    const existing = await ReliefDelivery.findOne({
      organization_id: req.params.id,
      client_event_id: String(client_event_id).trim(),
    }).lean();
    if (existing) {
      return res.json({ delivery: existing, deduplicated: true });
    }

    const delivery = await ReliefDelivery.create({
      id: makeId('deliv'),
      requirement_id: reqDoc.id,
      disaster_id: reqDoc.disaster_id,
      organization_id: req.params.id,
      project_id: reqDoc.project_id,
      location_id: reqDoc.location_id,
      item_label: String(item_label).trim(),
      quantity: qty,
      unit: unit ? String(unit).trim() : reqDoc.unit,
      evidence_reference: evidence_reference ? String(evidence_reference).trim() : null,
      client_event_id: String(client_event_id).trim(),
      submitted_by: req.user.id,
      confirmation_status: 'PENDING_CONFIRMATION',
    });

    await recordAudit(
      req.user.id,
      'SUBMIT_RELIEF_DELIVERY',
      'relief_deliveries',
      delivery.id,
      `Pending confirmation: ${delivery.quantity} ${delivery.unit} (${delivery.item_label})`
    );

    return res.status(201).json({ delivery, deduplicated: false });
  } catch (err) {
    return next(err);
  }
});

// POST /api/organizations/deliveries/:deliveryId/confirm
router.post(
  '/deliveries/:deliveryId/confirm',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const { approved, notes } = req.body;
      if (typeof approved !== 'boolean') {
        return res.status(400).json({ error: 'approved (boolean) is required.' });
      }
      const delivery = await ReliefDelivery.findOne({ id: req.params.deliveryId });
      if (!delivery) return res.status(404).json({ error: 'Delivery record not found.' });

      const org = await assertOrgMember(req.user, delivery.organization_id, [
        'ORG_ADMIN',
        'COORDINATOR',
        'SUPERVISOR',
      ]);
      assertOrgVerified(org);

      if (delivery.confirmation_status !== 'PENDING_CONFIRMATION') {
        return res
          .status(400)
          .json({ error: `Delivery already finalized as ${delivery.confirmation_status}.` });
      }
      if (delivery.submitted_by === req.user.id && approved) {
        return res.status(403).json({
          error: 'Self-confirmation prohibited: independent coordinator must confirm delivery.',
        });
      }

      const reqDoc = await ReliefRequirement.findOne({ id: delivery.requirement_id });
      if (!reqDoc) return res.status(404).json({ error: 'Associated requirement not found.' });

      const now = new Date().toISOString();
      if (!approved) {
        delivery.confirmation_status = 'REJECTED';
        delivery.confirmed_by = req.user.id;
        delivery.confirmed_at = now;
        delivery.confirmation_notes = notes ? String(notes).trim() : 'Rejected upon inspection';
        await delivery.save();

        await recordAudit(
          req.user.id,
          'REJECT_RELIEF_DELIVERY',
          'relief_deliveries',
          delivery.id,
          delivery.confirmation_notes
        );

        return res.json({
          delivery,
          updatedFulfilledQuantity: reqDoc.fulfilled_quantity,
          requirementStatus: reqDoc.status,
        });
      }

      delivery.confirmation_status = 'CONFIRMED';
      delivery.confirmed_by = req.user.id;
      delivery.confirmed_at = now;
      delivery.confirmation_notes = notes
        ? String(notes).trim()
        : 'Physical delivery receipt confirmed';
      await delivery.save();

      const nextQty = Math.min(reqDoc.target_quantity, reqDoc.fulfilled_quantity + delivery.quantity);
      const nextStatus = nextQty >= reqDoc.target_quantity ? 'FULFILLED' : 'PARTIAL';
      reqDoc.fulfilled_quantity = nextQty;
      reqDoc.status = nextStatus;
      await reqDoc.save();

      await ReliefUpdate.create({
        id: makeId('upd'),
        requirement_id: reqDoc.id,
        organization_id: delivery.organization_id,
        actor_profile_id: req.user.id,
        update_type: nextStatus === 'FULFILLED' ? 'FULFILLED' : 'PROGRESS',
        quantity_delta: delivery.quantity,
        note: delivery.confirmation_notes,
      });

      await recordAudit(
        req.user.id,
        'CONFIRM_RELIEF_DELIVERY',
        'relief_deliveries',
        delivery.id,
        `Confirmed ${delivery.quantity} ${delivery.unit}; requirement now ${nextQty}/${reqDoc.target_quantity}`
      );

      return res.json({
        delivery,
        updatedFulfilledQuantity: nextQty,
        requirementStatus: nextStatus,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
