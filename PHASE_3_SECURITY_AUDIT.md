# PHASE 3 SECURITY AUDIT — AGRIMARKET INTELLIGENCE AI 2.0

**Date:** 2026-12-25  
**Scope:** Backend Express API (`server.ts`, `server/*.ts`), Cloud Firestore Admin integration, CSP/HTTP headers, RBAC/ownership isolation, secret hygiene, and dependency audit.

---

## 1. Phase 2 Security Findings — Resolution Status

| Audit Finding | Severity | Phase 3 Fix | Verification |
|---|---|---|---|
| `GET /api/security/events` publicly exposed server audit logs without auth | **HIGH** | Protected with `requireRole('admin')`; frontend `CyberTestingPanel.tsx` sends Bearer token and shows clean Admin-required prompt for non-admins | `tests/phase3.test.ts` Test #4 (`401` unauth, `403` Farmer, `403` Buyer, `200` Admin) + live `curl` (`401`) |
| `GET /api/iot/readings` publicly exposed field telemetry without auth or ownership check | **HIGH** | Protected with `requireRole('farmer', 'admin')`; farmers only see readings for their own `ownerUserId` devices; querying another farmer's `?deviceId` returns `403 Forbidden`; admins have oversight access | `tests/phase3.test.ts` Test #5 (`401` unauth, `403` Buyer, `403` cross-farmer `?deviceId`, `200` own / Admin) + live `curl` (`401`) |
| `POST /api/procurement/import` (`mode: 'commit'`) swallowed persistence failures and returned `201` | **HIGH** | Converted `ingestCsv()` to `async`, routed via `asyncRoute`, implemented atomic in-memory rollback on write error, and returned explicit `HTTP 503` (`PERSISTENCE_UNAVAILABLE`) | `tests/phase3.test.ts` Test #6 (`503` + rollback confirmed) |
| Production CSP `script-src` still allowed `'unsafe-inline'` | **MEDIUM** | Verified `index.html` contains zero inline `<script>` blocks and removed `'unsafe-inline'` from production `script-src` (`script-src 'self' https://apis.google.com`) | `tests/phase3.test.ts` Test #3 + `tests/phase1.test.ts` Test #0 |
| Runtime `data/` JSON files and potential service account JSONs not ignored in `.gitignore` | **MEDIUM** | Added `data/`, `*service-account*.json`, and `firebase-adminsdk-*.json` to `.gitignore` | Inspected `.gitignore` |
| Upstream `502` handlers returned raw SDK `details: err.message` to clients | **LOW** | Suppressed `details` in production (`NODE_ENV=production`) and attached `requestId` for safe server-side correlation | Verified across all 13 upstream catch blocks in `server.ts` |

---

## 2. Authentication, RBAC & Data Privacy Matrix

| Endpoint Group | Auth Required | Allowed Roles | Ownership / Privacy Control |
|---|---|---|---|
| `POST /api/auth/register`, `/api/auth/login` | Public (Rate-limited) | `farmer`, `buyer` (`admin` blocked `403`) | Salted `scrypt` password hashes; generic `401` prevents phone enumeration |
| `POST /api/auth/admin/claim`, `/api/auth/admin/login` | Passcode-gated (Rate-limited) | Single admin claim | Atomic Firestore `createDocIfAbsent` prevents duplicate claim (`409`) |
| `POST /api/auth/refresh`, `/api/auth/logout` | Bearer Token | Any signed-in role | Revoked token `jti` persisted in Cloud Firestore (`server_revoked_tokens`) |
| `GET /api/marketplace/state` | Optional Bearer | Public / Any | Buyer `contactLabel` masked until that specific farmer accepts an offer (or caller is owner/admin) |
| `PATCH /api/marketplace/admin/buyers/:id/verify` | Bearer Token | `admin` | Admin-only verification with immutable audit trail |
| `POST /api/iot/devices`, `PATCH /api/iot/devices/:id/revoke` | Bearer Token | `farmer`, `admin` | Device keys hashed via salted `scrypt`; revoke restricted to device owner or admin |
| `POST /api/iot/readings` | `x-device-id` + `x-device-key` | Registered unrevoked device | Constant-time `scrypt` key verification + physical sensor bounds validation (`400`) |
| `GET /api/iot/readings` | Bearer Token | `farmer`, `admin` | Strict owner-device filtering; cross-farmer `?deviceId` returns `403` |
| `POST/PATCH /api/listings`, `GET/POST /api/health/soil`, `/api/health/diagnoses`, `/api/insurance/drafts` | Bearer Token | `farmer`, `admin` | Strict `ownerUserId` isolation across farmers |
| `POST /api/procurement/import` | Bearer Token | `admin` | Admin-only CSV ingestion + SHA-256 deduplication + `503` rollback on DB failure |
| `GET /api/security/events` | Bearer Token | `admin` | Admin-only audit feed (`401`/`403` for everyone else) |

---

## 3. Secrets & Static Analysis Verification

- **Hardcoded Secrets Check:** Zero API keys, service account private keys, or signing secrets exist in source code.
- **Error Message Hygiene:** `resolveFirebaseAdminConfig()` validates PEM private keys without echoing any part of the key in thrown error messages (`tests/phase3.test.ts` Test #2).
- **Production Startup Secret Enforcement:**
  - `AUTH_TOKEN_SECRET` missing, `< 32` chars, placeholder, or low-entropy -> **fails fast at boot**.
  - Cloud Firestore credentials missing in `NODE_ENV=production` -> **fails fast at boot**.
- **Firestore Security Rules (`firestore.rules`):** Passed `npx eslint firestore.rules` with **0 errors, 0 warnings**. Server collections (`server_*`) have zero public client access rules.
- **Dependency Audit (`bun audit`):** **0 vulnerabilities found** across 532 installed packages.

---

## 4. Residual Operational Notes for Production

1. **In-Memory Rate Limiter Window:** `server/rateLimiter.ts` uses an in-memory sliding window map, which is accurate for a single-instance Render Free web service. If scaled horizontally to multiple replicas in the future, move rate-limit counters to Redis or an edge WAF.
2. **Admin Passcode Rotation:** Always set a strong `ADMIN_PASSCODE` (>= 16 random characters) in Render environment variables before first boot, or claim the single admin account immediately after deployment.
3. **Production CSP Style Exception:** `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` remains intentionally permitted for Tailwind CSS / Recharts / Motion runtime styles; `script-src` is strictly locked down without `'unsafe-inline'` or `'unsafe-eval'`.
