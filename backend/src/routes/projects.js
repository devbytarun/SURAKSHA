import { Router } from 'express';
import { Organization, ReliefProject } from '../models/Organization.js';

const router = Router();
const publicFields = 'id title description organization_id disaster_id location_id is_general_humanitarian status created_at updated_at -_id';

// Public discovery deliberately excludes drafts and unverified organizations.
router.get('/', async (req, res, next) => {
  try {
    if (Object.keys(req.query).some(key => !['page', 'limit', 'organization_id', 'disaster_id'].includes(key))) {
      return res.status(400).json({ error: 'Unknown project filter. Use organization_id or disaster_id.' });
    }
    const { page = '1', limit = '20', organization_id, disaster_id } = req.query;
    if (![page, limit].every(v => typeof v === 'string' && /^[1-9]\d*$/.test(v)) ||
        !Number.isSafeInteger(Number(page)) || Number(page) > 100000 || Number(limit) > 100 ||
        [organization_id, disaster_id].some(v => v !== undefined && (typeof v !== 'string' || !v.trim() || v.length > 200))) {
      return res.status(400).json({ error: 'Use page 1-100000, limit 1-100, and string ID filters.' });
    }
    const organizations = await Organization.find({ verification_status: 'VERIFIED',
      ...(organization_id ? { id: organization_id } : {}) }).distinct('id');
    const filter = { status: 'ACTIVE', organization_id: { $in: organizations },
      ...(disaster_id ? { disaster_id } : {}) };
    const [projects, total] = await Promise.all([
      ReliefProject.find(filter).select(publicFields).sort({ created_at: -1, id: 1 })
        .skip((Number(page) - 1) * Number(limit)).limit(Number(limit)).lean(),
      ReliefProject.countDocuments(filter),
    ]);
    return res.json({ projects, pagination: { page: Number(page), limit: Number(limit), total,
      has_more: Number(page) * Number(limit) < total } });
  } catch (error) { return next(error); }
});

export default router;
