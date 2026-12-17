import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set to a secret of at least 32 characters.');
  }
  return secret;
}

export function signToken(user) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export async function optionalAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }
    const token = header.slice(7).trim();
    const secret = getJwtSecret();
    const payload = jwt.verify(token, secret);
    const user = await User.findOne({ id: payload.sub }).lean();
    req.user = user || null;
  } catch {
    req.user = null;
  }
  return next();
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required (Bearer token missing).' });
    }
    const token = header.slice(7).trim();
    const secret = getJwtSecret();
    const payload = jwt.verify(token, secret);
    const user = await User.findOne({ id: payload.sub }).lean();
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session user.' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireApprovedAccount(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.verification_status !== 'APPROVED') {
    return res.status(403).json({
      error: `Account verification status "${req.user.verification_status}" cannot perform operational actions.`,
    });
  }
  return next();
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: requires one of [${roles.join(', ')}], current role is ${req.user.role}.`,
      });
    }
    return next();
  };
}
