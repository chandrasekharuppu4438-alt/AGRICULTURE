# SECURITY AUDIT REPORT — AgriMarket Intelligence AI 2.0

**Audit Date:** 2026-12-25  
**Scope:** Full Express backend (`server.ts`, `server/*.ts`), Firestore rules (`firestore.rules`), client auth/WAF layer (`src/lib/liveApi.ts`, `src/lib/cyberDefense.ts`), HTTP headers, CORS, rate limiting, secret handling, and dependency supply chain.

---

## 1. Phase 3 Security Findings & Verified Remediations

| # | Requirement / Audit Finding | Status (Updated Code) | Verification Evidence |
|---|---|---|---|
| 1 | Protect `GET /api/iot/readings` | `PASS` | Enforces `requireRole('farmer', 'admin')` + device ownership check (`401` unauth, `403` on another farmer's `deviceId`). Verified in live local probe (`401`) and `tests/phase3.test.ts` #5. |
| 2 | Protect `GET /api/security/events` | `PASS` | Enforces `requireRole('admin')` (`401` unauth, `403` farmer/buyer, `200` admin). Verified in live local probe (`401`) and `tests/phase3.test.ts` #4. |
| 3 | Secure `POST /api/security/waf-test` & `POST /api/security/resolve` | `PASS` | Enforces `securityLabRateLimiter` + `requireRole('admin')`. Unauthenticated callers cannot reset `wafRateWindows` or mint server HMAC clearance tokens. Verified in live local probe (`401`) and `tests/final-production.test.ts` #2. |
| 4 | Authentication & Role-Based Authorization (RBAC) | `PASS` | HMAC-SHA256 Bearer tokens held strictly in JS/React memory (never `localStorage`), server-side token revocation (`server_revoked_tokens`), atomic rotation (`POST /api/auth/refresh`), and strict `farmer`/`buyer`/`admin` guards. Verified in `tests/phase1.test.ts` #1–#10 & `phase2.test.ts` #2–#5. |
| 5 | Gemini API Proxy Rate Limiting | `PASS` | `app.use('/api/gemini', aiRateLimiter)` protects all 10 `/api/gemini/*` endpoints uniformly (`30 req / 15 min` default). Verified `HTTP 429` across distinct Gemini routes in `tests/final-production.test.ts` #2. |
| 6 | Prevent Raw Upstream Error Leaks | `PASS` | All 13 upstream `502` handlers suppress `details` when `NODE_ENV=production` and attach `X-Request-Id`. |
| 7 | Production CSP Hardening | `PASS` | `server/securityConfig.ts` removes `'unsafe-inline'` and `'unsafe-eval'` from `script-src` in `NODE_ENV=production`. Verified in `tests/phase3.test.ts` #3 & `final-production.test.ts` #1. |
| 8 | Secure HTTP Headers & CORS | `PASS` | `app.disable('x-powered-by')`; emits `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-AgriMarket-Shield`, and `Strict-Transport-Security` (in prod). Strict CORS allows only same-origin / `APP_URL` (never `*`) and blocks untrusted cross-origin `OPTIONS`/mutations with `403`. Verified in `tests/final-production.test.ts` #1. |
| 9 | Protect Sensitive Farmer PII | `PASS` | Cross-farmer isolation enforced on soil reports, leaf diagnoses, PMFBY drafts, produce listings, and IoT readings; marketplace masks phone/contact details until offer acceptance. Verified in `tests/phase1.test.ts` #9–#10 & `phase2.test.ts` #3–#5. |
| 10 | Server-Side Input Validation | `PASS` | Validates Indian mobile numbers (`^[6-9]\d{9}$`), strict image/audio MIME allowlists (`application/pdf` rejected with `400`), numeric bounds on IoT telemetry/prices/area, and allowlisted AP/TS states/districts. |
| 11 | Multi-Endpoint Rate Limiting | `PASS` | Sliding-window rate limiters enforced on Auth (`60/15m`), Gemini AI (`30/15m`), IoT ingestion (`120/15m`), Procurement CSV import (`20/15m`), and Security Lab (`120/15m`), emitting `RateLimit-*` and `Retry-After` headers. |
| 12 | Mandatory Production Secrets | `PASS` | `resolveAuthTokenSecret()` fails fast on boot in `NODE_ENV=production` if `AUTH_TOKEN_SECRET` is missing, weak, or <32 chars. Firestore credentials fail fast in `NODE_ENV=production`. |
| 13 | Protect IoT Device Credentials | `PASS` | Device keys hashed with random per-device salt via `crypto.scryptSync` and verified via `crypto.timingSafeEqual`. Revoked devices immediately rejected (`401`) even after server restart (`tests/phase1.test.ts` #14). |
| 14 | Firestore Client Rules & Supply Chain Audit | `PASS` | `npx eslint firestore.rules` (`0` errors); `bun audit` (`0` vulnerabilities across 532 packages); `.gitignore` excludes `data/`, `*service-account*.json`, and `firebase-adminsdk-*.json`. |

---

## 2. Live Render Discrepancy Warning (`FAIL` Until Deployed)

Direct probing of `https://agriculture-bh80.onrender.com/` on 2026-12-25 confirmed:
- `GET https://agriculture-bh80.onrender.com/api/security/events` returned **`HTTP 200`** (unauthenticated).
- `GET https://agriculture-bh80.onrender.com/api/iot/readings` returned **`HTTP 200`** (unauthenticated).
- Response headers lacked `Content-Security-Policy`, `Strict-Transport-Security`, and `X-Request-Id`.

**Root Cause:** Render is still serving an older `main` branch commit prior to Phase 1/2/3 security fixes. Deploying the verified codebase will close all of these immediately.
