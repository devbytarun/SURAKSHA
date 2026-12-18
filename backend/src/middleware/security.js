const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

export function securityHeadersMiddleware(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self)');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return next();
}

export function createRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  max = 100,
  keyPrefix = 'api',
  message = 'Too many requests. Please wait before retrying.',
} = {}) {
  const hits = new Map();

  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) hits.delete(key);
      else hits.set(key, fresh);
    }
  }, Math.max(windowMs, 60_000));

  if (typeof cleanupInterval.unref === 'function') {
    cleanupInterval.unref();
  }

  const middleware = (req, res, next) => {
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = (hits.get(key) || []).filter((t) => t > cutoff);
    existing.push(now);
    hits.set(key, existing);

    const remaining = Math.max(0, max - existing.length);
    const resetSeconds = Math.ceil((existing[0] + windowMs - now) / 1000);

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.max(1, resetSeconds)));

    if (existing.length > max) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      return res.status(429).json({ error: message });
    }

    return next();
  };

  middleware.reset = () => hits.clear();
  return middleware;
}
