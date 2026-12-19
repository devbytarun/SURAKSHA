import express from 'express';
import {
  optionalAuth,
  requireApprovedAccount,
  requireAuth,
  requireRoles,
} from '../middleware/auth.js';
import {
  Case,
  MatchCandidate,
  Media,
  PersonAttributes,
  Report,
  StatusHistory,
  VerificationAction,
} from '../models/Case.js';
import { Disaster } from '../models/Disaster.js';
import { IntegrationEvent } from '../models/Governance.js';
import { VolunteerProfile } from '../models/Volunteer.js';
import { recordAudit } from '../utils/audit.js';
import { compareFaceDescriptors } from '../utils/faceMatching.js';
import { makeId, makeSafeguardToken } from '../utils/id.js';
import { maskCaseBundleForRole, scoreCasePair } from '../utils/matching.js';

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

async function assembleCaseBundles(filter = {}) {
  const cases = await Case.find(filter).sort({ created_at: -1 }).lean();
  const caseIds = cases.map((c) => c.id);
  const reports = await Report.find({ case_id: { $in: caseIds } }).lean();
  const reportIds = reports.map((r) => r.id);
  const [attrs, mediaDocs] = await Promise.all([
    PersonAttributes.find({ report_id: { $in: reportIds } }).lean(),
    Media.find({ report_id: { $in: reportIds } }).lean(),
  ]);

  return cases.map((c) => {
    const rep = reports.find((r) => r.case_id === c.id) || null;
    const attr = rep ? attrs.find((a) => a.report_id === rep.id) || null : null;
    const media = rep ? mediaDocs.find((m) => m.report_id === rep.id) || null : null;
    return { case: c, report: rep, attributes: attr, media };
  });
}

// GET /api/cases
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    if (req.user?.role === 'CSR') {
      return res.status(403).json({ error: 'Forbidden: CSR role cannot access personal case records.' });
    }
    if (!validateStringQueryParams(req, res, ['case_type', 'status'])) {
      return;
    }

    const filter = {};
    if (req.query.case_type) filter.case_type = req.query.case_type;
    if (req.query.status) filter.status = req.query.status;

    const bundles = await assembleCaseBundles(filter);
    const viewerRole = req.user?.role || 'PUBLIC';
    const viewerId = req.user?.id || null;

    const masked = bundles.map((b) => maskCaseBundleForRole(b, viewerRole, viewerId));
    return res.json({ cases: masked });
  } catch (err) {
    return next(err);
  }
});

// GET /api/cases/reviews/pending (REVIEWER or ADMIN)
router.get(
  '/reviews/pending',
  requireAuth,
  requireApprovedAccount,
  requireRoles('REVIEWER', 'ADMIN'),
  async (_req, res, next) => {
    try {
      const candidates = await MatchCandidate.find({
        status: { $in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_NEEDED'] },
      })
        .sort({ score: -1 })
        .lean();
      return res.json({ reviews: candidates });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/cases/:id
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    if (req.user?.role === 'CSR') {
      return res.status(403).json({ error: 'Forbidden: CSR role cannot access personal case records.' });
    }

    const c = await Case.findOne({
      $or: [{ id: req.params.id }, { case_uid: req.params.id }],
    }).lean();
    if (!c) return res.status(404).json({ error: 'Case not found.' });

    const [reports, history, matches] = await Promise.all([
      Report.find({ case_id: c.id }).lean(),
      StatusHistory.find({ case_id: c.id }).sort({ created_at: 1 }).lean(),
      MatchCandidate.find({
        $or: [{ source_case_id: c.id }, { candidate_case_id: c.id }],
      })
        .sort({ score: -1 })
        .lean(),
    ]);

    const [attrs, mediaDocs] = await Promise.all([
      PersonAttributes.find({
        report_id: { $in: reports.map((r) => r.id) },
      }).lean(),
      Media.find({
        report_id: { $in: reports.map((r) => r.id) },
      }).lean(),
    ]);

    const bundle = {
      case: c,
      report: reports[0] || null,
      attributes: reports[0] ? attrs.find((a) => a.report_id === reports[0].id) || null : null,
      media: reports[0] ? mediaDocs.find((m) => m.report_id === reports[0].id) || null : null,
    };

    const viewerRole = req.user?.role || 'PUBLIC';
    const viewerId = req.user?.id || null;
    const masked = maskCaseBundleForRole(bundle, viewerRole, viewerId);

    const canSeeMatches = ['REVIEWER', 'ADMIN'].includes(viewerRole);

    return res.json({
      ...masked,
      timeline: viewerRole === 'PUBLIC' ? [] : history,
      match_candidates: canSeeMatches ? matches : [],
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/cases (create_case_with_report equivalent, supports Volunteer bridge fields)
router.post('/', requireAuth, requireApprovedAccount, async (req, res, next) => {
  try {
    if (req.user.role === 'CSR') {
      return res.status(403).json({ error: 'Forbidden: CSR role cannot submit personal case reports.' });
    }

    const {
      p_case_type,
      p_source_type,
      p_comm_status = 'UNKNOWN',
      p_report_notes = null,
      p_found_location = null,
      p_found_at = null,
      p_referral_info = null,
      p_disaster_id = null,
      p_disaster_location_id = null,
      p_reporting_organization_id = null,
      p_photo_consent_granted = false,
      p_family_consent_recorded = false,
      p_client_event_id = null,
      p_face_photo_data_url = null,
      p_storage_path = null,
      p_face_descriptor = null,
      p_face_quality = null,
      p_media_type = 'face_portrait',
      ...attrs
    } = req.body;

    if (!['MISSING', 'FOUND'].includes(p_case_type)) {
      return res.status(400).json({ error: 'p_case_type must be MISSING or FOUND.' });
    }

    if (p_disaster_id) {
      const dis = await Disaster.findOne({ id: p_disaster_id }).lean();
      if (!dis) return res.status(404).json({ error: 'Referenced active disaster not found.' });
    }

    // Deduplicate by client_event_id if supplied
    if (p_client_event_id) {
      const existingReport = await Report.findOne({
        client_event_id: p_client_event_id,
        reporter_id: req.user.id,
      }).lean();
      if (existingReport) {
        const [existingCase, existingAttrs, existingMedia] = await Promise.all([
          Case.findOne({ id: existingReport.case_id }).lean(),
          PersonAttributes.findOne({ report_id: existingReport.id }).lean(),
          Media.findOne({ report_id: existingReport.id }).lean(),
        ]);
        return res.json({
          success: true,
          caseId: existingCase?.id || existingReport.case_id,
          caseUid: existingCase?.case_uid || null,
          case: existingCase || null,
          report: existingReport,
          attributes: existingAttrs || null,
          media: existingMedia || null,
          deduplicated: true,
        });
      }
    }

    let volunteerProfileId = null;
    if (req.user.role === 'VOLUNTEER') {
      const vp = await VolunteerProfile.findOne({ profile_id: req.user.id }).lean();
      if (!vp || vp.verification_status !== 'VERIFIED') {
        return res.status(403).json({
          error: 'Only VERIFIED volunteers can submit disaster-linked case reports.',
        });
      }
      if (p_case_type === 'FOUND' && !['FIELD', 'BOTH'].includes(vp.participation_mode)) {
        return res.status(403).json({
          error: `Participation mode "${vp.participation_mode}" cannot submit field found-person reports.`,
        });
      }
      if (p_case_type === 'MISSING' && !['CITY_REMOTE', 'BOTH'].includes(vp.participation_mode)) {
        return res.status(403).json({
          error: `Participation mode "${vp.participation_mode}" is not configured for remote family assistance.`,
        });
      }
      if (p_case_type === 'MISSING' && !p_family_consent_recorded) {
        return res.status(400).json({
          error: 'Family knowledge and explicit consent must be recorded.',
        });
      }
      volunteerProfileId = vp.id;
    }

    const caseId = makeId('case');
    const caseUid = `SURAKSHA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const reportId = makeId('rep');
    const attrId = makeId('attr');

    const createdCase = await Case.create({
      id: caseId,
      case_uid: caseUid,
      case_type: p_case_type,
      status: 'SUBMITTED',
      created_by: req.user.id,
    });

    const resolvedSourceType =
      req.user.role === 'ADMIN' ? p_source_type || 'ADMIN' : req.user.role;

    const createdReport = await Report.create({
      id: reportId,
      case_id: caseId,
      reporter_id: req.user.id,
      source_type: resolvedSourceType,
      comm_status: p_comm_status,
      report_notes: p_report_notes,
      found_location: p_found_location,
      found_at: p_found_at || new Date().toISOString(),
      referral_info: p_referral_info,
      disaster_id: p_disaster_id,
      disaster_location_id: p_disaster_location_id,
      reporting_organization_id: p_reporting_organization_id,
      volunteer_profile_id: volunteerProfileId,
      photo_consent_granted: Boolean(p_photo_consent_granted),
      family_consent_recorded: Boolean(p_family_consent_recorded),
      client_event_id: p_client_event_id,
    });

    const createdAttrs = await PersonAttributes.create({
      id: attrId,
      report_id: reportId,
      full_name: attrs.p_full_name ?? attrs.full_name ?? null,
      alternative_names: attrs.p_alternative_names ?? attrs.alternative_names ?? null,
      age: attrs.p_age ?? attrs.age ?? null,
      approximate_age: attrs.p_approximate_age ?? attrs.approximate_age ?? null,
      gender: attrs.p_gender ?? attrs.gender ?? null,
      date_of_birth: attrs.p_date_of_birth ?? attrs.date_of_birth ?? null,
      blood_group: attrs.p_blood_group ?? attrs.blood_group ?? null,
      height_cm: attrs.p_height_cm ?? attrs.height_cm ?? null,
      weight_kg: attrs.p_weight_kg ?? attrs.weight_kg ?? null,
      build: attrs.p_build ?? attrs.build ?? null,
      hair_description: attrs.p_hair_description ?? attrs.hair_description ?? null,
      hair_colour: attrs.p_hair_colour ?? attrs.hair_colour ?? null,
      eye_colour: attrs.p_eye_colour ?? attrs.eye_colour ?? null,
      skin_description: attrs.p_skin_description ?? attrs.skin_description ?? null,
      birthmarks: attrs.p_birthmarks ?? attrs.birthmarks ?? null,
      scars: attrs.p_scars ?? attrs.scars ?? null,
      tattoos: attrs.p_tattoos ?? attrs.tattoos ?? null,
      anatomical_features: attrs.p_anatomical_features ?? attrs.anatomical_features ?? null,
      clothing: attrs.p_clothing ?? attrs.clothing ?? null,
      footwear: attrs.p_footwear ?? attrs.footwear ?? null,
      accessories: attrs.p_accessories ?? attrs.accessories ?? null,
      belongings: attrs.p_belongings ?? attrs.belongings ?? null,
      identifying_clue: attrs.p_identifying_clue ?? attrs.identifying_clue ?? null,
      condition_status: attrs.p_condition_status ?? attrs.condition_status ?? null,
    });

    const photoPath = p_face_photo_data_url || p_storage_path || null;
    if (photoPath && !p_photo_consent_granted) {
      return res.status(400).json({
        error: 'Explicit photo consent (p_photo_consent_granted) is required when attaching facial media.',
      });
    }
    if (typeof photoPath === 'string' && photoPath.length > 2_500_000) {
      return res.status(400).json({ error: 'Attached photo payload exceeds maximum size.' });
    }

    const sanitizedDescriptor =
      Array.isArray(p_face_descriptor) &&
      p_face_descriptor.length <= 128 &&
      p_face_descriptor.every((n) => typeof n === 'number' && Number.isFinite(n))
        ? p_face_descriptor
        : [];

    let createdMedia = null;
    if (photoPath || sanitizedDescriptor.length > 0) {
      createdMedia = await Media.create({
        id: makeId('media'),
        report_id: reportId,
        case_id: caseId,
        storage_path: photoPath || `case-photos/${req.user.id}/${caseUid}.png`,
        media_type: String(p_media_type || 'face_portrait'),
        visibility: 'private',
        face_descriptor: sanitizedDescriptor,
        face_quality:
          typeof p_face_quality === 'number' && Number.isFinite(p_face_quality) ? p_face_quality : null,
        consent_granted: Boolean(p_photo_consent_granted),
      });
    }

    await StatusHistory.create({
      id: makeId('hist'),
      case_id: caseId,
      old_status: null,
      new_status: 'SUBMITTED',
      changed_by: req.user.id,
      reason: 'Initial report submitted',
    });

    if (p_disaster_id) {
      await IntegrationEvent.create({
        id: makeId('iev'),
        event_type: volunteerProfileId
          ? p_case_type === 'FOUND'
            ? 'VOLUNTEER_FOUND_REPORT'
            : 'CITY_VOLUNTEER_MISSING_ASSIST'
          : 'DIRECT_DISASTER_CASE_REPORT',
        disaster_id: p_disaster_id,
        location_id: p_disaster_location_id,
        organization_id: p_reporting_organization_id,
        volunteer_profile_id: volunteerProfileId,
        case_id: caseId,
        case_uid: caseUid,
        actor_profile_id: req.user.id,
        review_status: 'SUBMITTED',
        notes: 'Submitted to Suraksha case workflow.',
      });
    }

    return res.status(201).json({
      success: true,
      caseId,
      caseUid,
      case: createdCase,
      report: createdReport,
      attributes: createdAttrs,
      media: createdMedia,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/cases/face-search (Compare facial descriptor against consented MILAN media records)
router.post(
  '/face-search',
  requireAuth,
  requireApprovedAccount,
  requireRoles('REVIEWER', 'ADMIN', 'NGO', 'HOSPITAL'),
  async (req, res, next) => {
    try {
      const { face_descriptor, target_case_type } = req.body || {};
      if (
        !Array.isArray(face_descriptor) ||
        face_descriptor.length < 16 ||
        face_descriptor.length > 128 ||
        !face_descriptor.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return res.status(400).json({ error: 'Valid numeric face_descriptor vector is required.' });
      }
      const filter = {};
      if (target_case_type && ['MISSING', 'FOUND'].includes(target_case_type)) {
        filter.case_type = target_case_type;
      }

      const bundles = await assembleCaseBundles(filter);
      const viewerRole = req.user.role;
      const viewerId = req.user.id;

      const matches = [];
      for (const b of bundles) {
        if (!b.media?.face_descriptor?.length) continue;
        const cmp = compareFaceDescriptors(face_descriptor, b.media.face_descriptor);
        if (!cmp) continue;
        const masked = maskCaseBundleForRole(b, viewerRole, viewerId);
        matches.push({
          ...masked,
          face_score: cmp.face_score,
          regions: cmp.regions,
          confidence_tier: cmp.face_score >= 75 ? 'HIGH' : cmp.face_score >= 50 ? 'MEDIUM' : 'LOW',
        });
      }

      matches.sort((a, b) => b.face_score - a.face_score);
      return res.json({ matches });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/cases/:id/matches (Compute deterministic weighted matches against opposite case_type)
router.post(
  '/:id/matches',
  requireAuth,
  requireApprovedAccount,
  requireRoles('REVIEWER', 'ADMIN', 'NGO', 'HOSPITAL'),
  async (req, res, next) => {
    try {
      const target = await Case.findOne({ id: req.params.id });
      if (!target) return res.status(404).json({ error: 'Source case not found.' });

      const oppositeType = target.case_type === 'MISSING' ? 'FOUND' : 'MISSING';
      const allBundles = await assembleCaseBundles({});
      const sourceBundle = allBundles.find((b) => b.case.id === target.id);
      const oppositeBundles = allBundles.filter((b) => b.case.case_type === oppositeType);

      const candidates = [];
      for (const opp of oppositeBundles) {
        const scored = scoreCasePair(sourceBundle, opp);
        const saved = await MatchCandidate.findOneAndUpdate(
          { source_case_id: target.id, candidate_case_id: opp.case.id },
          {
            $setOnInsert: { id: makeId('mc'), status: 'PENDING' },
            $set: {
              score: scored.score,
              confidence_tier: scored.confidence_tier,
              matched_fields: scored.matched_fields,
              missing_fields: scored.missing_fields,
              conflicting_fields: scored.conflicting_fields,
              explanation: scored.explanation,
            },
          },
          { upsert: true, new: true }
        ).lean();
        candidates.push(saved);
      }

      candidates.sort((a, b) => b.score - a.score);
      if (candidates.some((c) => c.score >= 50) && target.status === 'SUBMITTED') {
        target.status = 'POSSIBLE_MATCH';
        await target.save();
      }

      return res.json({ candidates });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/cases/matches/verify (Human-in-the-loop match review + minor custody safeguard)
router.post(
  '/matches/verify',
  requireAuth,
  requireApprovedAccount,
  requireRoles('REVIEWER', 'ADMIN'),
  async (req, res, next) => {
    try {
      const { match_candidate_id, action, reason = '', guardian_id_verified = false } = req.body;
      if (!match_candidate_id || !['VERIFIED', 'REJECTED', 'MORE_INFO_NEEDED'].includes(action)) {
        return res.status(400).json({
          error: 'match_candidate_id and action (VERIFIED | REJECTED | MORE_INFO_NEEDED) required.',
        });
      }

      const mc = await MatchCandidate.findOne({ id: match_candidate_id });
      if (!mc) return res.status(404).json({ error: 'Match candidate not found.' });

      const bundles = await assembleCaseBundles({
        id: { $in: [mc.source_case_id, mc.candidate_case_id] },
      });
      const hasMinor = bundles.some((b) => {
        const age = b.attributes?.age ?? b.attributes?.approximate_age;
        return age !== null && age !== undefined && Number(age) < 18;
      });

      if (action === 'VERIFIED' && hasMinor && !guardian_id_verified) {
        return res.status(403).json({
          error:
            'Minor protection lock: guardian_id_verified=true is mandatory before verifying custody of a minor (<18 yrs).',
        });
      }

      mc.status = action;
      await mc.save();

      const nextCaseStatus =
        action === 'VERIFIED'
          ? 'VERIFIED_MATCH'
          : action === 'REJECTED'
          ? 'SEARCHING'
          : 'MORE_INFO_NEEDED';

      const priorStatusById = new Map(bundles.map((b) => [b.case.id, b.case.status]));

      await Case.updateMany(
        { id: { $in: [mc.source_case_id, mc.candidate_case_id] } },
        { status: nextCaseStatus }
      );

      const safeguardToken = action === 'VERIFIED' ? makeSafeguardToken() : null;
      const verificationAction = await VerificationAction.create({
        id: makeId('va'),
        match_candidate_id: mc.id,
        reviewer_id: req.user.id,
        action,
        reason: reason || null,
        guardian_id_verified: Boolean(guardian_id_verified),
        safeguard_token: safeguardToken,
      });

      const historyDocs = [mc.source_case_id, mc.candidate_case_id].map((cid) => ({
        id: makeId('hist'),
        case_id: cid,
        old_status: priorStatusById.get(cid) || null,
        new_status: nextCaseStatus,
        changed_by: req.user.id,
        reason: reason || `Match ${action}`,
      }));
      await StatusHistory.insertMany(historyDocs);

      const sourceBundle = bundles.find((b) => b.case.id === mc.source_case_id);
      await IntegrationEvent.create({
        id: makeId('iev'),
        event_type: 'MATCH_VERIFICATION_DECISION',
        disaster_id: sourceBundle?.report?.disaster_id || null,
        location_id: sourceBundle?.report?.disaster_location_id || null,
        organization_id: sourceBundle?.report?.reporting_organization_id || null,
        volunteer_profile_id: sourceBundle?.report?.volunteer_profile_id || null,
        case_id: mc.source_case_id,
        case_uid: sourceBundle?.case?.case_uid || mc.source_case_id,
        actor_profile_id: req.user.id,
        review_status: nextCaseStatus,
        notes: reason
          ? `${action}: ${reason}`
          : `Match verification ${action} (${mc.source_case_id} <-> ${mc.candidate_case_id})`,
      });

      await recordAudit(
        req.user.id,
        `MATCH_${action}`,
        'cases',
        mc.source_case_id,
        `${mc.source_case_id} <-> ${mc.candidate_case_id} -> ${nextCaseStatus}`
      );

      return res.json({
        match_candidate: mc,
        verification_action: verificationAction,
        case_status: nextCaseStatus,
        safeguard_token: safeguardToken,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
