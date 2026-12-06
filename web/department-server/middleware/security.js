'use strict';

const crypto = require('crypto');
const path = require('path');

/**
 * Escape user input before building MongoDB $regex patterns to prevent ReDoS / regex injection.
 */
function escapeRegex(value) {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Standard OWASP HTTP security headers applied across all Express responses.
 */
function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/**
 * Lightweight in-memory fixed-window rate limiter with bounded cleanup.
 */
function createRateLimiter({ windowMs = 60_000, max = 120, keyPrefix = 'global', message = 'Too many requests. Please slow down.' } = {}) {
  const buckets = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(key);
      }
    }
  }, Math.max(windowMs, 30_000));
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return function rateLimiter(req, res, next) {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.ip || req.socket?.remoteAddress || 'unknown';
    const userPart = req.user?.sub ? `:u:${req.user.sub}` : '';
    const key = `${keyPrefix}:${ip}${userPart}`;
    const now = Date.now();

    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: message,
        code: 'RATE_LIMITED',
      });
    }

    return next();
  };
}

/**
 * Shared secret used strictly between the Next.js server-side proxy (/backend/*) and Express
 * so browser-initiated authenticated file tags (<img>, <audio>, <a>) can access protected uploads.
 */
function getInternalProxySecret() {
  return (
    process.env.INTERNAL_PROXY_SECRET ||
    process.env.FACE_SERVICE_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    ''
  );
}

function hasValidInternalProxySecret(req) {
  const expected = getInternalProxySecret();
  if (!expected) return false;
  const provided = String(req.headers['x-internal-proxy-secret'] || '');
  if (!provided || provided.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

/**
 * Reject active web/script/executable file types from uploads to prevent Stored XSS & malware hosting.
 */
const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.html', '.htm', '.xhtml', '.shtml', '.svg', '.svgz', '.xml',
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx',
  '.php', '.phtml', '.phar', '.asp', '.aspx', '.jsp', '.jspx', '.cgi',
  '.exe', '.dll', '.msi', '.bat', '.cmd', '.com', '.scr', '.ps1', '.vbs', '.vbe', '.wsf', '.sh',
]);

function createSafeFileFilter() {
  return function safeFileFilter(_req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    if (BLOCKED_UPLOAD_EXTENSIONS.has(ext) || mime.includes('html') || mime.includes('svg') || mime.includes('javascript')) {
      return cb(new Error(`File type "${ext || mime}" is blocked for security reasons.`));
    }
    return cb(null, true);
  };
}

const SAFE_INLINE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp',
  '.pdf',
  '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm',
  '.mp4', '.mov', '.m4v',
]);

/**
 * Harden static file responses under /uploads so uploaded files cannot execute scripts inline.
 */
function hardenUploadHeaders(req, res, next) {
  const ext = path.extname(req.path || '').toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  if (!SAFE_INLINE_EXTENSIONS.has(ext)) {
    res.setHeader('Content-Disposition', 'attachment');
  }
  next();
}

module.exports = {
  escapeRegex,
  securityHeaders,
  createRateLimiter,
  getInternalProxySecret,
  hasValidInternalProxySecret,
  createSafeFileFilter,
  hardenUploadHeaders,
};
