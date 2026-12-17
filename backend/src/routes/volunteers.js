import express from 'express';
import {
  optionalAuth,
  requireApprovedAccount,
  requireAuth,
  requireRoles,
} from '../middleware/auth.js';
import { Disaster, DisasterLocation } from '../models/Disaster.js';
import {
  Organization,
  OrganizationMembership,
  ReliefRequirement,
} from '../models/Organization.js';
import {
  VolunteerCredential,
  VolunteerProfile,
  VolunteerSkill,
} from '../models/Volunteer.js';
import { recordAudit } from '../utils/audit.js';
import { isCredentialVerifiedActive } from '../utils/eligibility.js';
import { makeId } from '../utils/id.js';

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

// GET /api/volunteers/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const profile = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!profile) {
      return res.json({ profile: null, skills: [], credentials: [] });
    }
    const [skills, credentials] = await Promise.all([
      VolunteerSkill.find({ volunteer_profile_id: profile.id }).lean(),
      VolunteerCredential.find({ volunteer_profile_id: profile.id })
        .sort({ created_at: -1 })
        .lean(),
    ]);
    return res.json({ profile, skills, credentials });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/volunteers/onboarding (Register or update volunteer onboarding profile)
router.put('/onboarding', requireAuth, async (req, res, next) => {
  try {
    const {
      full_name,
      contact_phone,
      contact_email,
      city,
      district,
      state,
      emergency_contact_name,
      emergency_contact_phone,
      languages = [],
      experience_summary = '',
      availability_status = 'IMMEDIATE',
      availability_hours_per_week = 16,
      participation_mode = 'FIELD',
      affiliation_type = 'INDEPENDENT',
      affiliated_org_id = null,
      preferred_activities = [],
      consent_location_checkin = false,
      consent_personal_info_org = false,
      submitForReview = true,
    } = req.body;

    if (!full_name || !city || !state) {
      return res.status(400).json({ error: 'full_name, city, and state are required.' });
    }
    const hours = Number(availability_hours_per_week);
    if (!Number.isFinite(hours) || hours < 0 || hours > 168) {
      return res.status(400).json({ error: 'availability_hours_per_week must be 0..168.' });
    }

    if (affiliation_type === 'NGO_AFFILIATED') {
      if (!affiliated_org_id) {
        return res
          .status(400)
          .json({ error: 'affiliated_org_id is required for NGO_AFFILIATED volunteers.' });
      }
      const org = await Organization.findOne({ id: affiliated_org_id }).lean();
      if (!org) {
        return res.status(404).json({ error: 'Selected NGO organization does not exist.' });
      }
    }

    const existing = await VolunteerProfile.findOne({ profile_id: req.user.id });
    const keepVerified =
      existing &&
      existing.verification_status === 'VERIFIED' &&
      existing.affiliation_type === affiliation_type &&
      existing.affiliated_org_id ===
        (affiliation_type === 'NGO_AFFILIATED' ? affiliated_org_id : null);

    let verification_status = submitForReview ? 'PENDING_REVIEW' : 'UNVERIFIED';
    if (keepVerified) {
      verification_status = 'VERIFIED';
    } else if (
      existing &&
      ['SUSPENDED', 'REJECTED'].includes(existing.verification_status)
    ) {
      verification_status = existing.verification_status;
    }

    const payload = {
      profile_id: req.user.id,
      full_name: String(full_name).trim(),
      contact_phone: contact_phone ? String(contact_phone).trim() : null,
      contact_email: contact_email ? String(contact_email).trim() : req.user.email,
      city: String(city).trim(),
      district: String(district || city).trim(),
      state: String(state).trim(),
      emergency_contact_name: emergency_contact_name ? String(emergency_contact_name).trim() : null,
      emergency_contact_phone: emergency_contact_phone
        ? String(emergency_contact_phone).trim()
        : null,
      languages: Array.isArray(languages)
        ? languages.map((l) => String(l).trim()).filter(Boolean)
        : typeof languages === 'string'
        ? languages
            .split(',')
            .map((l) => l.trim())
            .filter(Boolean)
        : [],
      experience_summary: String(experience_summary || '').trim(),
      availability_status,
      availability_hours_per_week: hours,
      participation_mode,
      affiliation_type,
      affiliated_org_id: affiliation_type === 'NGO_AFFILIATED' ? affiliated_org_id : null,
      preferred_activities: Array.isArray(preferred_activities)
        ? preferred_activities.map((a) => String(a).trim()).filter(Boolean)
        : [],
      verification_status,
      verified_by: keepVerified && existing ? existing.verified_by : null,
      verified_at: keepVerified && existing ? existing.verified_at : null,
      verification_notes: keepVerified && existing ? existing.verification_notes : null,
      consent_location_checkin: Boolean(consent_location_checkin),
      consent_personal_info_org: Boolean(consent_personal_info_org),
    };

    let saved;
    if (existing) {
      Object.assign(existing, payload);
      saved = await existing.save();
    } else {
      saved = await VolunteerProfile.create({
        id: makeId('vol'),
        ...payload,
      });
    }

    return res.json({ profile: saved });
  } catch (err) {
    return next(err);
  }
});

// POST /api/volunteers/skills
router.post('/skills', requireAuth, async (req, res, next) => {
  try {
    const { skill_name, category, experience_years = 0, is_hazardous_skill } = req.body;
    if (!skill_name || !category) {
      return res.status(400).json({ error: 'skill_name and category are required.' });
    }
    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp) {
      return res.status(404).json({ error: 'Save your volunteer onboarding profile first.' });
    }

    const skill = await VolunteerSkill.create({
      id: makeId('sk'),
      volunteer_profile_id: vp.id,
      skill_name: String(skill_name).trim(),
      category,
      experience_years: Math.max(0, Number(experience_years) || 0),
      is_hazardous_skill: Boolean(
        is_hazardous_skill || category === 'MEDICAL' || category === 'RESCUE'
      ),
    });

    return res.status(201).json({ skill });
  } catch (err) {
    return next(err);
  }
});

// POST /api/volunteers/credentials
router.post('/credentials', requireAuth, async (req, res, next) => {
  try {
    const {
      skill_id = null,
      credential_title,
      issuer_name,
      certificate_number,
      evidence_reference,
      issued_at,
      expires_at,
    } = req.body;

    if (!credential_title || !issuer_name) {
      return res.status(400).json({ error: 'credential_title and issuer_name are required.' });
    }

    const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
    if (!vp) {
      return res.status(404).json({ error: 'Save your volunteer onboarding profile first.' });
    }

    const hasEvidence = Boolean(
      String(evidence_reference || '').trim() || String(certificate_number || '').trim()
    );

    const credential = await VolunteerCredential.create({
      id: makeId('cred'),
      volunteer_profile_id: vp.id,
      skill_id,
      credential_title: String(credential_title).trim(),
      issuer_name: String(issuer_name).trim(),
      certificate_number: certificate_number ? String(certificate_number).trim() : null,
      evidence_reference: evidence_reference ? String(evidence_reference).trim() : null,
      issued_at: issued_at || null,
      expires_at: expires_at || null,
      status: hasEvidence ? 'PENDING_REVIEW' : 'SELF_DECLARED',
      review_notes: hasEvidence
        ? 'Submitted with evidence reference; awaiting independent verification.'
        : 'Self-declared entry only; supporting evidence needed before verification.',
    });

    return res.status(201).json({ credential });
  } catch (err) {
    return next(err);
  }
});

// GET /api/volunteers/opportunities
router.get('/opportunities', optionalAuth, async (req, res, next) => {
  try {
    if (!validateStringQueryParams(req, res, ['disasterId', 'mode', 'category', 'state', 'city'])) {
      return;
    }
    const { disasterId, mode, category, state, city } = req.query;
    const [requirements, disasters, locations] = await Promise.all([
      ReliefRequirement.find({ status: { $nin: ['FULFILLED', 'CLOSED'] } }).lean(),
      Disaster.find({}).lean(),
      DisasterLocation.find({}).lean(),
    ]);

    let vpBundle = null;
    if (req.user) {
      const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
      if (vp) {
        const [skills, credentials] = await Promise.all([
          VolunteerSkill.find({ volunteer_profile_id: vp.id }).lean(),
          VolunteerCredential.find({ volunteer_profile_id: vp.id }).lean(),
        ]);
        vpBundle = { profile: vp, skills, credentials };
      }
    }

    const results = [];
    for (const r of requirements) {
      if (disasterId && disasterId !== 'ALL' && r.disaster_id !== disasterId) continue;
      if (mode && mode !== 'ALL' && r.participation_mode !== mode) continue;
      if (category && category !== 'ALL' && r.category !== category) continue;

      const dis = disasters.find((d) => d.id === r.disaster_id);
      const loc = locations.find((l) => l.id === r.location_id);
      const locCity = loc?.city || dis?.districts?.[0] || 'Multiple';
      const locState = loc?.state || dis?.state || 'India';

      if (state && state !== 'ALL' && !locState.toLowerCase().includes(String(state).toLowerCase())) {
        continue;
      }
      if (city && String(city).trim() && !locCity.toLowerCase().includes(String(city).trim().toLowerCase())) {
        continue;
      }

      const reasons = [];
      let preliminary_eligibility = 'LIKELY_ELIGIBLE';

      if (vpBundle) {
        const { profile: vp, skills, credentials } = vpBundle;
        const activeCreds = credentials.filter((c) => isCredentialVerifiedActive(c));
        if (vp.verification_status !== 'VERIFIED') {
          preliminary_eligibility = 'NEEDS_VERIFICATION';
          reasons.push(
            `Volunteer profile is ${vp.verification_status}; identity verification required before assignment.`
          );
        }
        if (vp.participation_mode !== 'BOTH' && vp.participation_mode !== r.participation_mode) {
          preliminary_eligibility = 'MODE_MISMATCH';
          reasons.push(
            `Opportunity requires ${r.participation_mode} participation; profile is ${vp.participation_mode}.`
          );
        }
        if (r.safety_tier === 'QUALIFIED_ONLY') {
          const requiredTokens = String(r.required_verified_skill || r.title || '')
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter(
              (tok) =>
                tok.length >= 3 &&
                ![
                  'verified',
                  'skill',
                  'credential',
                  'credentials',
                  'qualified',
                  'required',
                  'support',
                  'only',
                  'certificate',
                  'certification',
                  'license',
                  'training',
                  'card',
                ].includes(tok)
            );
          const ok = activeCreds.some((c) => {
            const sk = skills.find((s) => s.id === c.skill_id);
            if (sk && sk.category === r.category) return true;
            if (r.category === 'MEDICAL') {
              return /first|aid|medical|trauma|nurse|doctor|paramedic|emt|clinical/i.test(
                c.credential_title
              );
            }
            const haystack = `${c.credential_title} ${sk?.skill_name || ''}`.toLowerCase();
            if (
              r.required_verified_skill &&
              haystack.includes(r.required_verified_skill.toLowerCase())
            ) {
              return true;
            }
            return requiredTokens.length > 0 && requiredTokens.some((tok) => haystack.includes(tok));
          });
          if (!ok) {
            preliminary_eligibility = 'UNSAFE_RESTRICTED';
            reasons.push(
              `Restricted: requires verified "${r.required_verified_skill || 'qualified credential'}".`
            );
          }
        }
        if (reasons.length === 0) {
          reasons.push(`Matches ${r.participation_mode} track and safety tier requirements.`);
        }
      } else {
        reasons.push(
          r.safety_tier === 'QUALIFIED_ONLY'
            ? `Restricted shift: requires ${r.required_verified_skill || 'verified qualification'}.`
            : 'Open for verified Field or Independent volunteers.'
        );
      }

      results.push({
        requirement_id: r.id,
        disaster_id: r.disaster_id,
        disaster_name: dis?.name || 'Active Disaster',
        site_name: loc?.name || dis?.name || 'Relief Sector',
        city: locCity,
        state: locState,
        title: r.title,
        category: r.category,
        participation_mode: r.participation_mode,
        safety_tier: r.safety_tier,
        required_verified_skill: r.required_verified_skill,
        target_quantity: r.target_quantity,
        fulfilled_quantity: r.fulfilled_quantity,
        unit: r.unit,
        status: r.status,
        preliminary_eligibility,
        eligibility_reasons: reasons,
      });
    }

    return res.json({ opportunities: results });
  } catch (err) {
    return next(err);
  }
});

// GET /api/volunteers (ADMIN or consented NGO coordinators)
router.get('/', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    const [profiles, skills, credentials, memberships] = await Promise.all([
      VolunteerProfile.find({}).lean(),
      VolunteerSkill.find({}).lean(),
      VolunteerCredential.find({}).lean(),
      OrganizationMembership.find({ profile_id: req.user.id, status: 'ACTIVE' }).lean(),
    ]);

    const reviewerOrgIds = new Set(
      memberships
        .filter((m) => ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'].includes(m.member_role))
        .map((m) => m.organization_id)
    );

    const visible = profiles.filter((vp) => {
      if (req.user.role === 'ADMIN') return true;
      return Boolean(
        vp.consent_personal_info_org &&
          vp.affiliated_org_id &&
          reviewerOrgIds.has(vp.affiliated_org_id)
      );
    });

    const bundles = visible.map((vp) => ({
      profile: vp,
      skills: skills.filter((s) => s.volunteer_profile_id === vp.id),
      credentials: credentials.filter((c) => c.volunteer_profile_id === vp.id),
    }));

    return res.json({ volunteers: bundles });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/volunteers/:id/verify (ADMIN only, blocks self-verification)
router.patch(
  '/:id/verify',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const { status, notes } = req.body;
      if (!['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING_REVIEW'].includes(status)) {
        return res.status(400).json({ error: 'Invalid volunteer verification status.' });
      }
      const vp = await VolunteerProfile.findOne({ id: req.params.id });
      if (!vp) return res.status(404).json({ error: 'Volunteer profile not found.' });

      if (vp.profile_id === req.user.id && status === 'VERIFIED') {
        return res.status(403).json({
          error: 'Self-verification prohibited: user cannot verify their own volunteer profile.',
        });
      }

      vp.verification_status = status;
      vp.verified_by = req.user.id;
      vp.verified_at = new Date().toISOString();
      vp.verification_notes = notes ? String(notes).trim() : null;
      await vp.save();

      await recordAudit(
        req.user.id,
        'VERIFY_VOLUNTEER_PROFILE',
        'volunteer_profiles',
        vp.id,
        `${vp.full_name} -> ${status}`
      );

      return res.json({ profile: vp });
    } catch (err) {
      return next(err);
    }
  }
);

// PATCH /api/volunteers/credentials/:credId/review
router.patch(
  '/credentials/:credId/review',
  requireAuth,
  requireApprovedAccount,
  async (req, res, next) => {
    try {
      const { status, notes } = req.body;
      if (!['VERIFIED', 'REJECTED', 'REVOKED'].includes(status)) {
        return res.status(400).json({ error: 'status must be VERIFIED, REJECTED, or REVOKED.' });
      }

      const cred = await VolunteerCredential.findOne({ id: req.params.credId });
      if (!cred) return res.status(404).json({ error: 'Credential not found.' });

      const vp = await VolunteerProfile.findOne({ id: cred.volunteer_profile_id }).lean();
      if (!vp) return res.status(404).json({ error: 'Associated volunteer profile not found.' });

      if (vp.profile_id === req.user.id) {
        return res.status(403).json({
          error: 'Self-approval prohibited: volunteers cannot verify their own credentials.',
        });
      }

      const isAdmin = req.user.role === 'ADMIN';
      const membership =
        vp.affiliation_type === 'NGO_AFFILIATED' && vp.consent_personal_info_org && vp.affiliated_org_id
          ? await OrganizationMembership.findOne({
              organization_id: vp.affiliated_org_id,
              profile_id: req.user.id,
              status: 'ACTIVE',
              member_role: { $in: ['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR'] },
            }).lean()
          : null;

      if (!isAdmin && !membership) {
        return res.status(403).json({
          error:
            'Cross-organization isolation: only ADMIN or consented affiliated NGO coordinator can review this credential.',
        });
      }

      cred.status = status;
      cred.verified_by = req.user.id;
      cred.verified_at = new Date().toISOString();
      cred.review_notes = notes ? String(notes).trim() : null;
      await cred.save();

      await recordAudit(
        req.user.id,
        'REVIEW_VOLUNTEER_CREDENTIAL',
        'volunteer_credentials',
        cred.id,
        `${cred.credential_title} -> ${status}`
      );

      return res.json({ credential: cred });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
