import bcrypt from 'bcryptjs';
import express from 'express';
import { ACCOUNT_VERIFICATION_STATUSES, USER_ROLES } from '../config/constants.js';
import { requireApprovedAccount, requireAuth, requireRoles, signToken } from '../middleware/auth.js';
import { Organization, OrganizationMembership } from '../models/Organization.js';
import { User } from '../models/User.js';
import { recordAudit } from '../utils/audit.js';
import { makeId } from '../utils/id.js';

const router = express.Router();

function sanitizeUser(user) {
  if (!user) return null;
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.password_hash;
  delete obj.__v;
  delete obj._id;
  return obj;
}

// POST /api/auth/signup
router.post('/signup', async (req, res, next) => {
  try {
    const { email, password, full_name, role = 'VOLUNTEER', organization_name, phone } = req.body;

    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password || !full_name) {
      return res.status(400).json({ error: 'email, password, and full_name are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Allowed: ${USER_ROLES.join(', ')}` });
    }
    if (['ADMIN', 'REVIEWER'].includes(role)) {
      return res.status(403).json({
        error: 'Privileged roles (ADMIN, REVIEWER) cannot be self-assigned during public signup.',
      });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const password_hash = await bcrypt.hash(String(password), 10);
    // All public signups start PENDING until verified by an ADMIN
    const verification_status = 'PENDING';

    const user = await User.create({
      id: makeId('usr'),
      email: normalizedEmail,
      password_hash,
      full_name: String(full_name).trim(),
      role,
      organization_name: organization_name ? String(organization_name).trim() : null,
      organization_type: null,
      verification_status,
      phone: phone ? String(phone).trim() : null,
      is_demo: false,
    });

    // When an NGO signs up with an organization name, register a linked PENDING_REVIEW organization
    // so both the applicant and NGO/Command reviewers see the request immediately.
    if (role === 'NGO' && user.organization_name) {
      const org = await Organization.create({
        id: makeId('org'),
        name: user.organization_name,
        registration_number: `PENDING-${user.id.slice(-6).toUpperCase()}`,
        org_type: 'NGO',
        state: 'India',
        city: 'Pending City',
        contact_email: normalizedEmail,
        contact_phone: user.phone,
        verification_status: 'PENDING_REVIEW',
        created_by: user.id,
      });

      await OrganizationMembership.create({
        id: makeId('mem'),
        organization_id: org.id,
        profile_id: user.id,
        member_role: 'ORG_ADMIN',
        status: 'ACTIVE',
        granted_by: user.id,
      });

      await recordAudit(
        user.id,
        'SIGNUP_NGO_ORGANIZATION',
        'organizations',
        org.id,
        `Created pending organization "${org.name}" from NGO signup`
      );
    }

    const token = signToken(user);
    return res.status(201).json({
      token,
      profile: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select(
      '+password_hash'
    );
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      profile: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
});

const PRIMARY_DEMO_EMAIL_BY_ROLE = {
  NGO: 'ngo@suraksha.demo',
  HOSPITAL: 'hospital@suraksha.demo',
  REVIEWER: 'reviewer@suraksha.demo',
  ADMIN: 'admin@suraksha.demo',
  VOLUNTEER: 'volunteer@suraksha.demo',
  CSR: 'csr@suraksha.demo',
};

// POST /api/auth/demo-login
router.post('/demo-login', async (req, res, next) => {
  try {
    const demoEnabled =
      process.env.ALLOW_DEMO_LOGIN === 'false'
        ? false
        : process.env.NODE_ENV === 'production'
        ? process.env.ALLOW_DEMO_LOGIN === 'true'
        : true;
    if (!demoEnabled) {
      return res.status(403).json({ error: 'Demo login is disabled in this environment.' });
    }
    const { role, email } = req.body || {};
    const cleanEmail = email ? String(email).trim().toLowerCase() : '';
    if (!cleanEmail && (!role || !USER_ROLES.includes(role))) {
      return res.status(400).json({
        error: `A valid email or role (${USER_ROLES.join(', ')}) is required for demo login.`,
      });
    }

    const targetEmail = cleanEmail || PRIMARY_DEMO_EMAIL_BY_ROLE[role];
    const query = targetEmail ? { email: targetEmail, is_demo: true } : { role, is_demo: true };
    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ error: 'Demo account not found. Run npm run seed first.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      profile: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ profile: sanitizeUser(req.user) });
});

// GET /api/auth/users (ADMIN only)
router.get('/users', requireAuth, requireApprovedAccount, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const users = await User.find({}).sort({ created_at: -1 }).lean();
    res.json({ users: users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/auth/users/:id/verify (ADMIN only)
router.patch(
  '/users/:id/verify',
  requireAuth,
  requireApprovedAccount,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const { verification_status, reason } = req.body;
      if (!ACCOUNT_VERIFICATION_STATUSES.includes(verification_status)) {
        return res.status(400).json({
          error: `Invalid status. Allowed: ${ACCOUNT_VERIFICATION_STATUSES.join(', ')}`,
        });
      }
      if (req.params.id === req.user.id && verification_status === 'APPROVED') {
        return res.status(403).json({ error: 'Self-approval is prohibited.' });
      }
      const updated = await User.findOneAndUpdate(
        { id: req.params.id },
        { verification_status },
        { new: true }
      );
      if (!updated) {
        return res.status(404).json({ error: 'User profile not found.' });
      }
      await recordAudit(
        req.user.id,
        'VERIFY_ACCOUNT',
        'profiles',
        updated.id,
        `${updated.email} -> ${verification_status}${reason ? ` (${reason})` : ''}`
      );
      return res.json({ profile: sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
