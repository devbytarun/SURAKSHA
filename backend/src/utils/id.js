import crypto from 'crypto';

export function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

export function makeSafeguardToken() {
  const hash = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SURAKSHA-SAFE-${hash}`;
}
