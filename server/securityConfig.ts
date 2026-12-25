import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const WEAK_SECRET_PATTERNS = [
  /replace[_-]?with/i,
  /your[_-]?.*secret/i,
  /^changeme/i,
  /^secret/i,
  /^password/i,
  /^default/i,
  /^test/i,
  /^example/i,
  /^123456/,
];

export interface TokenSecretResolution {
  secret: string;
  source: 'env' | 'ephemeral-dev';
}

/**
 * Validates and resolves AUTH_TOKEN_SECRET.
 * - Production (`isProd === true`): FAILS FAST if missing, < 32 chars, placeholder, or low-entropy.
 *   Never generates a random signing secret on boot in production.
 * - Development (`isProd === false`): Uses `AUTH_TOKEN_SECRET` if configured, else an in-memory random secret.
 * Never logs or includes the raw secret in error messages.
 */
export function resolveAuthTokenSecret(options: {
  envSecret?: string;
  isProd: boolean;
}): TokenSecretResolution {
  const raw = (options.envSecret || '').trim();

  if (options.isProd) {
    if (!raw) {
      throw new Error(
        '[FATAL SECURITY CONFIG] AUTH_TOKEN_SECRET is required in production (NODE_ENV=production). ' +
          'Configure a strong random secret (>= 32 characters) in your Render environment variables.'
      );
    }
    if (raw.length < 32) {
      throw new Error(
        '[FATAL SECURITY CONFIG] AUTH_TOKEN_SECRET is too short for production. ' +
          'It must be at least 32 characters long.'
      );
    }
    if (WEAK_SECRET_PATTERNS.some((re) => re.test(raw))) {
      throw new Error(
        '[FATAL SECURITY CONFIG] AUTH_TOKEN_SECRET appears to be a weak or placeholder value. ' +
          'Generate a high-entropy random secret (e.g. `openssl rand -hex 32`).'
      );
    }
    const uniqueChars = new Set(raw).size;
    if (uniqueChars < 10) {
      throw new Error(
        '[FATAL SECURITY CONFIG] AUTH_TOKEN_SECRET has insufficient character entropy for production.'
      );
    }
    return { secret: raw, source: 'env' };
  }

  if (raw.length >= 16) {
    return { secret: raw, source: 'env' };
  }

  return {
    secret: crypto.randomBytes(32).toString('hex'),
    source: 'ephemeral-dev',
  };
}

/**
 * Builds an iframe-compatible Content-Security-Policy header tailored to
 * AgriMarket Intelligence AI 2.0 integrations (Vite bundle, Google Fonts,
 * Firebase Auth/Firestore client SDK, Open-Meteo, Recharts, Leaf/Soil image preview,
 * and Voice/TTS media).
 */
export function buildContentSecurityPolicy(isProd: boolean): string {
  const scriptSrc = isProd
    ? ["'self'", 'https://apis.google.com']
    : ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://apis.google.com'];

  const connectSrc = [
    "'self'",
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://api.open-meteo.com',
    'https://archive-api.open-meteo.com',
    ...(isProd ? [] : ['ws:', 'wss:']),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com",
    "media-src 'self' blob: data:",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return directives.join('; ');
}

export function createSecurityHeadersMiddleware(isProd: boolean) {
  const cspHeader = buildContentSecurityPolicy(isProd);

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', cspHeader);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('X-AgriMarket-Shield', 'Active-WAF-v2');

    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    if (isProd || req.secure || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
  };
}
