import express from 'express';
import { requireApprovedAccount, requireAuth, requireRoles } from '../middleware/auth.js';
import { Disaster, DisasterLocation } from '../models/Disaster.js';
import { recordAudit } from '../utils/audit.js';
import { makeId } from '../utils/id.js';

const router = express.Router();

// GET /api/disasters
router.get('/', async (_req, res, next) => {
  try {
    const disasters = await Disaster.find({}).sort({ created_at: -1 }).lean();
    res.json({ disasters });
  } catch (err) {
    next(err);
  }
});

// POST /api/disasters (ADMIN only)
router.post(
  '/',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const { code, name, category, state, districts, severity, status, summary, started_at } =
        req.body;
      const cleanCode = String(code || '').trim().toUpperCase();
      const cleanName = String(name || '').trim();
      const cleanState = String(state || '').trim();
      const cleanDistricts = Array.isArray(districts)
        ? districts.map((d) => String(d).trim()).filter(Boolean)
        : String(districts || '')
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean);

      if (!cleanCode || !cleanName || !cleanState || cleanDistricts.length === 0) {
        return res.status(400).json({
          error: 'code, name, state, and at least one district are required.',
        });
      }

      const dup = await Disaster.findOne({ code: cleanCode });
      if (dup) {
        return res.status(409).json({ error: `Disaster code "${cleanCode}" already exists.` });
      }

      const disaster = await Disaster.create({
        id: makeId('dis'),
        code: cleanCode,
        name: cleanName,
        category: category || 'FLOOD_LANDSLIDE',
        state: cleanState,
        districts: cleanDistricts,
        severity: severity || 'HIGH',
        status: status || 'ACTIVE',
        summary: String(summary || '').trim() || `${cleanName} active coordination record.`,
        started_at: started_at || new Date().toISOString().slice(0, 10),
        created_by: req.user.id,
      });

      await recordAudit(
        req.user.id,
        'CREATE_DISASTER',
        'disasters',
        disaster.id,
        `Created disaster ${disaster.code}: ${disaster.name}`
      );

      return res.status(201).json({ disaster });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/disasters/:id/locations (or ?disasterId=...)
router.get('/:id/locations', async (req, res, next) => {
  try {
    const query = { is_active: true };
    if (req.params.id !== 'all') {
      query.disaster_id = req.params.id;
    }
    const locations = await DisasterLocation.find(query).lean();
    res.json({ locations });
  } catch (err) {
    next(err);
  }
});

// POST /api/disasters/:id/locations
router.post(
  '/:id/locations',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN', 'NGO', 'HOSPITAL'),
  async (req, res, next) => {
    try {
      const disaster = await Disaster.findOne({ id: req.params.id }).lean();
      if (!disaster) {
        return res.status(404).json({ error: 'Referenced disaster_id does not exist.' });
      }

      const { name, location_type, city, district, state, participation_mode, lat, lng, address_notes } =
        req.body;
      if (!name || !location_type || !city || !state) {
        return res.status(400).json({
          error: 'name, location_type, city, and state are required.',
        });
      }

      const location = await DisasterLocation.create({
        id: makeId('site'),
        disaster_id: req.params.id,
        name: String(name).trim(),
        location_type,
        city: String(city).trim(),
        district: String(district || city).trim(),
        state: String(state).trim(),
        participation_mode: participation_mode || 'FIELD',
        lat: lat ?? null,
        lng: lng ?? null,
        address_notes: address_notes ? String(address_notes).trim() : null,
        is_active: true,
        created_by: req.user.id,
      });

      await recordAudit(
        req.user.id,
        'ADD_DISASTER_LOCATION',
        'disaster_locations',
        location.id,
        `Added ${location.location_type} node "${location.name}" in ${location.city}`
      );

      return res.status(201).json({ location });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
