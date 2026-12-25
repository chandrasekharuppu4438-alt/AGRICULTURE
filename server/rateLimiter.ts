import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message: string;
  keyExtractor?: (req: Request) => string;
  onLimitExceeded?: (req: Request, key: string) => void;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Reusable fixed/sliding-window HTTP rate limiter emitting standard
 * RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, and Retry-After headers.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, RateBucket>();

  const pruneExpired = (now: number) => {
    if (buckets.size < 500) return;
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  };

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    pruneExpired(now);

    const rawIdentity = options.keyExtractor ? options.keyExtractor(req) : req.ip || 'local';
    const key = `${options.keyPrefix}:${rawIdentity}`;
    const existing = buckets.get(key);

    let bucket: RateBucket;
    if (!existing || existing.resetAt <= now) {
      bucket = { count: 1, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    } else {
      existing.count += 1;
      bucket = existing;
    }

    const remaining = Math.max(0, options.maxRequests - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(options.maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > options.maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      options.onLimitExceeded?.(req, rawIdentity);
      return res.status(429).json({
        code: 'RATE_LIMIT_EXCEEDED',
        message: options.message,
        retryAfterSeconds: resetSeconds,
      });
    }

    return next();
  };
}

/**
 * Attaches an RFC-safe X-Request-Id header on every HTTP response for
 * end-to-end tracing without ever logging credentials or PII.
 */
export function createRequestIdMiddleware() {
  const SAFE_ID_REGEX = /^[A-Za-z0-9._-]{8,64}$/;
  return (req: Request, res: Response, next: NextFunction) => {
    const incoming = req.header('x-request-id')?.trim();
    const requestId =
      incoming && SAFE_ID_REGEX.test(incoming)
        ? incoming
        : `req_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    (req as Request & { requestId?: string }).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  };
}
