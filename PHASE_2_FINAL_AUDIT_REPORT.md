# Phase 2 Final Independent Verification Audit Report — AgriMarket Intelligence AI 2.0

**Audit Date:** 2026-12-25  
**Audit Scope:** Read-only independent inspection of Phase 1 & Phase 2 backend/frontend files, storage adapters, APMARKFED datasets, authentication/RBAC, rate limiting, request tracing, graceful shutdown, CI workflow, automated tests, production build, and live runtime health checks.  
**Code Changes Made During Audit:** None (strictly read-only verification).  
**Overall Verdict:** **CONDITIONAL PASS (Backend & Tests Green; NOT Ready for Render Free Production Deployment)** — All 20 automated tests, TypeScript checks, production Vite build, Firestore rules lint, dependency audit, and live health checks pass, but **5 concrete blockers** remain (most critically: local-file persistence fails on Render Free's ephemeral filesystem, GitHub Actions CI `cache: 'npm'` lacks `package-lock.json`, `data/` is missing from `.gitignore`, Phase 2 farmer-domain APIs are not yet wired into the React UI, and two read endpoints lack authentication).

---

## 1. Executive Verification Checklist

| Audit Requirement | Status | Evidence Summary |
| --- | --- | --- |
| All Phase 1 & Phase 2 backend implementation files verified | **PASS** | Inspected `server.ts`, `server/phase1Repository.ts`, `server/procurementService.ts`, `server/rateLimiter.ts`, `server/securityConfig.ts`, `src/lib/liveApi.ts`, `firestore.rules`. |
| All 20 automated tests execute and pass | **PASS** | `npm test` executed cleanly: **20 / 20 passed, 0 failed** (`4058.52 ms`). |
| Production build & TypeScript check succeed | **PASS** | `tsc --noEmit`, `node --check` (all 5 server files), `npx eslint firestore.rules`, and `vite build` (`2.48 s`) all exited `0`. |
| APMARKFED official CSV hashes & anti-duplication intact | **PASS** | All 3 SHA-256 checksums verified; `97` seasonal rows (`97` duplicate rows prevented), `2,170` RBK rows (`3` blank mandals preserved, `56` multi-lot groups intact). |
| Existing UI, AI/ML models & original datasets unchanged | **PASS** | `src/lib/mlDeepEngine.ts`, `src/lib/analyticsEngine.ts`, `src/lib/biAnalytics.ts`, `src/data/masterData.ts`, `src/data/i18n.ts`, and all 21 UI components intact with original datasets unmodified. |
| No private secrets committed to repository | **PASS (with `.gitignore` caveat)** | Zero hardcoded private keys (`GEMINI_API_KEY`, `DATA_GOV_API_KEY`, `AUTH_TOKEN_SECRET`, `ADMIN_PASSCODE`, private keys) found; `.env` is absent and ignored. Public Firebase web config (`firebase-applet-config.json`) is intentionally client-scoped. **Caveat:** `data/` is NOT in `.gitignore`, risking accidental commit of local runtime JSON stores. |
| No critical production data depends on in-memory storage | **PARTIAL FAIL** | Core auth/marketplace/IoT/farmer/procurement records write to JSON files (not RAM-only), **however** rate-limit counters (`server/rateLimiter.ts`), WAF flood windows, security HMAC handshake key, and weather caches remain in-memory, and `logSecurityEvent()` persists asynchronously without awaiting completion. |
| Render Free deployment does not depend on local persistent files | **FAIL (BLOCKER)** | Both `PersistentFilePhase1Repository` (`data/phase1-store.json`) and `ProcurementService` (`data/procurement-store.json`) rely on local filesystem (`DATA_STORE_DIR`). Render Free has **ephemeral disk storage** (wiped on every deploy, restart, or idle spin-down) and does not support Persistent Disks. |
| GitHub Actions CI workflow ready to pass on push | **FAIL (BLOCKER)** | `.github/workflows/ci.yml` sets `cache: 'npm'` in `actions/setup-node@v4`, but the repository uses `bun.lock` and has **no `package-lock.json`**, which causes GitHub Actions `setup-node` to fail immediately. |
| Phase 2 Farmer APIs & session refresh wired end-to-end in UI | **INCOMPLETE** | Backend endpoints (`/api/listings`, `/api/health/soil`, `/api/health/diagnoses`, `/api/insurance/drafts`, `/api/auth/refresh`) work and pass API tests, but **no React UI component calls them**; the UI still uses client-side Firebase Firestore (`src/lib/firestoreRepo.ts`) with slightly different field schemas. |

---

## 2. Verified Features (With Concrete Evidence)

1. **Production Token Secret Enforcement & HTTP Security Headers (`server/securityConfig.ts`, `tests/phase1.test.ts` Test #0)**
   - `resolveAuthTokenSecret()` fails fast in production (`NODE_ENV=production`) if `AUTH_TOKEN_SECRET` is missing, `< 32` characters, matches placeholder/weak patterns, or has `< 10` unique characters.
   - Live `/api/health` confirmed headers: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`, `X-XSS-Protection: 0`, and `Strict-Transport-Security` in production/HTTPS.
2. **Authentication, Password Hashing, RBAC, Admin Claim Lock, Token Revocation & Rotation (`server.ts`, `tests/phase1.test.ts` #1–#6, `tests/phase2.test.ts` #2)**
   - User passwords and claimed admin passcodes use per-record 16-byte random salt + `crypto.scryptSync(..., 32)` with timing-safe comparison (`crypto.timingSafeEqual`). Plaintext passwords are verified absent from disk.
   - Public registration strictly blocks `role === 'admin'` (`HTTP 403`).
   - Invalid login returns generic `HTTP 401` (`Wrong phone or password`) without user enumeration.
   - First-run admin claim (`/api/auth/admin/claim`) locks permanently once claimed (`HTTP 409` on repeat attempts, persisted across restarts) and is overridden when `ADMIN_PASSCODE` env var is set.
   - `POST /api/auth/logout` persists token `jti` revocation; `POST /api/auth/refresh` atomically revokes the previous `jti` and issues a fresh 2-hour Bearer token (replaying the old token returns `HTTP 401`).
3. **Marketplace Verification, Contact Masking & Audit Trail (`server.ts`, `tests/phase1.test.ts` #7–#10)**
   - Unverified buyers are blocked (`HTTP 403`) from posting requirements or creating offers until Admin verification (`PATCH /api/marketplace/admin/buyers/:id/verify`).
   - Private buyer `contactLabel` stays masked for unauthenticated users, unrelated farmers, and unaccepted offers, unlocking only for Admin, the owning buyer, or the specific assigned farmer after accepting an offer.
   - Direct `DELETE` on buyers/requirements/offers is blocked (`HTTP 405` for Admin, `401`/`403` for others) to preserve audit integrity.
4. **IoT Provisioning, Key Hashing, Bounds Validation & Device Revocation (`server.ts`, `tests/phase1.test.ts` #11–#14)**
   - `POST /api/iot/devices` and `PATCH /api/iot/devices/:id/revoke` require `farmer` or `admin` Bearer authentication with strict owner checks.
   - Plaintext `deviceKey` is returned once on creation and never written to disk (only salted `scrypt` hash).
   - `POST /api/iot/readings` validates `x-device-id` + `x-device-key`, rejects revoked devices (`HTTP 401`), and enforces physical sensor limits (`moisture 0–100%`, `temp -10..70°C`, `humidity 0–100%`, `pH 0–14`, rejecting out-of-range packets with `HTTP 400`).
5. **APMARKFED Procurement Engine & Official CSV Integrity (`server/procurementService.ts`, live `/api/procurement/overview`)**
   - Verified SHA-256 checksums of all 3 bundled CSV files in `public/assets/aistudio/`:
     - `Seasonwiseprocurementdetails2023_0_3db143d2.csv` (`3db143d2...`, 98 lines / 97 records)
     - `Seasonwiseprocurementdetails2023_4e30798f.csv` (`4e30798f...`, 98 lines / 97 duplicate rows skipped)
     - `RBKWisefarmerdata_a9753fba.csv` (`a9753fba...`, 2,171 lines / 2,170 records)
   - Live `/api/procurement/overview` confirmed exact deduplicated totals:
     - State scope: `97` records, `17` districts, `13` commodities, `6` seasons, `7,427,084.9` qty (raw CSV header `MTs` preserved with explicit quintal-equivalent unit note), `179,862` farmer participations, `₹16,665,811,336.75`.
     - RBK scope (kept strictly separate — never summed with state scope): `2,170` records, `12` districts, `287` named mandals (`3` missing mandals preserved as null), `1,886` unique RBKs, `56` multi-lot groups, `2,304,141.55` qty, `54,569` farmer participations, `₹4,503,635,782.5`.
   - `ProcurementService` respects `DATA_STORE_DIR`, uses atomic temp-file + rename (`0o600`), and exposes `getStorageHealth()` in `/api/health`.
6. **Phase 2 Farmer Domain Backend APIs (`server.ts`, `tests/phase2.test.ts` #3–#6)**
   - `GET/POST/PATCH /api/listings`: enforces `farmer`/`admin` creation and strict owner-only updates (`HTTP 403` for other farmers).
   - `GET/POST /api/health/soil`: enforces input bounds, automatically flags `retestRecommended: true` for reports older than `730` days, and isolates reads strictly to the owning farmer (or admin).
   - `GET/POST /api/health/diagnoses`: enforces the `< 70%` confidence uncertainty gate (`uncertainGateTriggered: true`) and isolates reads strictly to the owning farmer (or admin).
   - `GET/POST /api/insurance/drafts`: validates positive `areaHectares` and allowed states (`Andhra Pradesh`/`Telangana`), computes statutory PMFBY farmer share caps (`2%` Kharif, `1.5%` Rabi, `5%` Commercial/Horticultural), sets `status: 'prepared_not_submitted'` with `https://pmfby.gov.in/`, and isolates reads strictly to the owning farmer (or admin).
   - Confirmed live unauthenticated probes return `HTTP 401` on all four routes (`/api/listings`, `/api/health/soil`, `/api/health/diagnoses`, `/api/insurance/drafts`).
7. **Request Tracing, Rate Limiting, Outage Handling & Graceful Shutdown (`server/rateLimiter.ts`, `server.ts`, `tests/phase1.test.ts` #15, `tests/phase2.test.ts` #1, #7)**
   - Every response emits a sanitized `X-Request-Id` header (confirmed live: `req_my2rit3w_90fc9983fffe`; echoes valid caller IDs).
   - Rate limiters emit `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, and `Retry-After` with `HTTP 429` (`code: 'RATE_LIMIT_EXCEEDED'`) across Auth (`60/15m`), Gemini AI (`30/15m`), IoT ingestion (`120/15m`), and Admin CSV imports (`20/15m`).
   - Primary repository outages explicitly return `HTTP 503` (`PERSISTENCE_UNAVAILABLE`) with `requestId` instead of silently succeeding.
   - `server.ts` registers `SIGTERM` and `SIGINT` handlers that drain active connections (`server.close`) with a `10s` unref'd safety timeout.
8. **Zero Dependency Vulnerabilities (`bun audit`)**
   - `bun audit` checked `479` packages and reported **0 vulnerabilities**.

---

## 3. Failed or Incomplete Features

| # | Area | Status | Evidence & Impact |
| --- | --- | --- | --- |
| 1 | **Render Free Persistence Independence** | **FAIL** | Both `PersistentFilePhase1Repository` (`data/phase1-store.json`) and `ProcurementService` (`data/procurement-store.json`) write to local disk (`DATA_STORE_DIR`). On **Render Free**, local disk is ephemeral and resets on every deploy, restart, or 15-minute idle spin-down. All users, revoked tokens, claimed admin credentials, marketplace records, IoT devices/readings, farmer listings/soil/diagnoses/PMFBY drafts, security logs, and admin-uploaded CSVs will be wiped on Render Free. |
| 2 | **GitHub Actions CI Workflow (`.github/workflows/ci.yml`)** | **FAIL** | Line 20 configures `cache: 'npm'` in `actions/setup-node@v4`, but the repo has `bun.lock` and **no `package-lock.json`**. GitHub Actions will abort at step 2 (`Error: Dependencies lock file is not found`). |
| 3 | **Git Ignore Protection for Runtime Data (`/.gitignore`)** | **FAIL** | `.gitignore` omits `data/`. Both `data/phase1-store.json` (`286 B`) and `data/procurement-store.json` (`968,869 B`) exist in the workspace and would be tracked/pushed to GitHub unless ignored, risking exposure of user phones, password hashes, and IoT key hashes. |
| 4 | **Frontend Integration of Phase 2 Farmer APIs & Token Refresh** | **INCOMPLETE** | Grep across `src/` confirms zero UI components call `/api/listings`, `/api/health/soil`, `/api/health/diagnoses`, `/api/insurance/drafts`, or `apiRefreshRoleSession()`. The React UI (`App.tsx`, `SellSection.tsx`, `HealthSection.tsx`) still persists listings, soil reports, and insurance drafts via client-side Firebase Firestore (`src/lib/firestoreRepo.ts`) using different field names (`areaAcres` vs `areaHectares`, `status: 'prepared'` vs `'prepared_not_submitted'`, `askingPriceRsQ` vs `expectedPriceRsQ`), and does not persist leaf diagnoses at all. |
| 5 | **Procurement Disk Write Failure Handling (`server/procurementService.ts`)** | **INCOMPLETE** | `persistStore()` (lines 475–501) catches filesystem errors and records `lastPersistError`, **but does not throw**. As a result, `POST /api/procurement/import` (`mode: 'commit'`) can still return `HTTP 201` (`committed: true`) even if disk persistence failed; failure only appears later in `/api/health`. |
| 6 | **Rate Limiter Architecture (`server/rateLimiter.ts`)** | **PARTIAL** | Uses an in-memory `Map` with a **fixed-window** reset (`resetAt`), not a true sliding window or shared store. Counters reset on server restart and are not shared across horizontal replicas. |
| 7 | **Minor Type & Migration Gaps** | **INCOMPLETE** | (a) `migrateLegacySnapshot()` in `server/phase1Repository.ts` only migrates Phase 1 arrays and skips Phase 2 arrays (`farmerListings`, `soilReports`, `leafDiagnoses`, `insuranceDrafts`, `securityEvents`). (b) `LiveServerSecurityEvent` in `src/lib/liveApi.ts` omits `'RATE_LIMIT'`. (c) `IotDeviceSummary` in `src/lib/liveApi.ts` declares `id: string`, whereas `server.ts` returns `deviceId: string`. |

---

## 4. Actual Test & Build Results (Executed During This Audit)

### 4.1 Command Verification Matrix

| Check | Exact Command Executed | Exit Code | Actual Output Summary |
| --- | --- | --- | --- |
| Node native TS syntax | `node --check server.ts server/phase1Repository.ts server/securityConfig.ts server/rateLimiter.ts server/procurementService.ts` | `0` | Passed (Node `v22.24.0`, 0 syntax errors) |
| TypeScript type check | `npm run lint` (`tsc --noEmit`) | `0` | Passed (0 errors) |
| Firestore rules lint | `npx eslint firestore.rules` | `0` | Passed (0 errors, 0 warnings) |
| Production build | `npm run build` (`vite build`) | `0` | Built in `2.48 s` (`2,767` modules; main JS chunk `2,487.51 kB` / `673.73 kB` gzip; Vite `__dirname` native-loader warning & >500 kB chunk warning noted) |
| Automated tests | `npm test` (`tsx --test tests/phase1.test.ts tests/phase2.test.ts`) | `0` | **2 suites, 20 tests, 20 pass, 0 fail** (`4058.52 ms`) |
| Dependency audit | `bun audit` | `0` | **0 vulnerabilities found** across `479` packages (`230 ms`) |

### 4.2 Automated Test Breakdown (`20 / 20` Passed)

**Suite 1 — Phase 1 (`tests/phase1.test.ts`, `13 / 13` passed, `1261.35 ms`):**
1. Token Secret & Production Security Headers Enforcement — **PASS** (`49.16 ms`)
2. User registration and login (salted hash persisted, never plaintext) — **PASS** (`343.94 ms`)
3. Invalid login rejection (generic 401 without enumeration) — **PASS** (`59.69 ms`)
4. Role authorization (farmer vs buyer vs admin) — **PASS** (`17.57 ms`)
5. Admin privilege escalation rejection & single persistent admin claim — **PASS** (`77.37 ms`)
6. Logout and token revocation — **PASS** (`107.09 ms`)
7. Unverified buyer restrictions followed by Admin buyer verification — **PASS** (`26.19 ms`)
8. Marketplace contact masking, offer acceptance ownership checks & deletion block — **PASS** (`50.70 ms`)
9. IoT RBAC registration, salted hash storage & invalid sensor reading rejection — **PASS** (`239.64 ms`)
10. Persistence after simulated server restart (auth, revoked tokens, admin claim, marketplace, IoT) — **PASS** (`175.83 ms`)
11. IoT device revocation blocks subsequent packets (including after restart) — **PASS** (`29.97 ms`)
12. Persistence failure handling returns explicit HTTP 503 — **PASS** (`32.39 ms`)
13. Safe idempotent legacy migration does not create duplicates — **PASS** (`8.81 ms`)

**Suite 2 — Phase 2 (`tests/phase2.test.ts`, `7 / 7` passed, `794.67 ms`):**
1. Request ID tracing & unified health probe (`phase1-store.json` + `procurement-store.json` in `DATA_STORE_DIR`) — **PASS** (`49.22 ms`)
2. Session token rotation (`POST /api/auth/refresh`) atomically revokes previous token — **PASS** (`320.60 ms`)
3. Persistent Farmer Produce Listings with strict owner-only modification — **PASS** (`29.96 ms`)
4. Soil Health Reports: `> 2-year` re-test warning & strict cross-farmer privacy isolation — **PASS** (`21.30 ms`)
5. Leaf Diagnosis History & PMFBY Insurance Drafts: validation, premium caps & privacy isolation — **PASS** (`19.90 ms`)
6. Procurement CSV import, Phase 2 records & security events survive simulated server restart — **PASS** (`135.86 ms`)
7. Rate limiting enforces HTTP `429` with `RateLimit-*` and `Retry-After` headers on AI & Auth bursts — **PASS** (`115.37 ms`)

### 4.3 Live Runtime Health & Endpoint Probes (`http://127.0.0.1:3000`)

- `GET /api/health` → **HTTP 200 OK**, `X-Request-Id: req_my2rit3w_90fc9983fffe`:
  ```json
  {
    "status": "ok",
    "hasGeminiKey": true,
    "hasDataGovKey": true,
    "persistence": { "driver": "persistent-file", "healthy": true },
    "procurement": { "healthy": true, "seasonalRecords": 97, "rbkRecords": 2170, "importBatches": 3 }
  }
  ```
- Unauthenticated access probe results:
  - `GET /api/listings` → **401** (protected)
  - `GET /api/health/soil` → **401** (protected)
  - `GET /api/health/diagnoses` → **401** (protected)
  - `GET /api/insurance/drafts` → **401** (protected)
  - `GET /api/iot/readings` → **200** (**unprotected — see Security Findings**)
  - `GET /api/security/events` → **200** (**unprotected — see Security Findings**)

---

## 5. Storage Architecture Audit

| Data Domain | Current Active Storage | Persists Across Local Restart? | Persists Across Render Paid Disk? | Persists Across Render Free Redeploy/Spin-Down? |
| --- | --- | --- | --- | --- |
| Auth users, revoked tokens, claimed admin | `PersistentFilePhase1Repository` (`DATA_STORE_DIR/phase1-store.json`) | Yes | Yes (if disk mounted) | **No (ephemeral disk)** |
| Marketplace buyers, requirements, offers, audit logs | `PersistentFilePhase1Repository` (`phase1-store.json`) | Yes | Yes (if disk mounted) | **No (ephemeral disk)** |
| IoT devices (salted hashes) & sensor readings | `PersistentFilePhase1Repository` (`phase1-store.json`) | Yes | Yes (if disk mounted) | **No (ephemeral disk)** |
| Phase 2 API: farmer listings, soil, diagnoses, PMFBY drafts | `PersistentFilePhase1Repository` (`phase1-store.json`) | Yes | Yes (if disk mounted) | **No (ephemeral disk)** |
| UI-created listings, soil reports, PMFBY drafts, alerts, observations | Client-side Firebase Firestore (`src/lib/firestoreRepo.ts`, Google Auth) | Yes (cloud) | Yes (cloud) | **Yes (cloud Firestore)** |
| APMARKFED Official 3 CSVs | Bundled under `public/assets/aistudio/*.csv` + cached in `procurement-store.json` | Yes | Yes | **Yes (auto-rebootstraps from repo CSVs)** |
| Admin-uploaded APMARKFED CSV batches & import history | `ProcurementService` (`DATA_STORE_DIR/procurement-store.json`) | Yes | Yes (if disk mounted) | **No (ephemeral disk)** |
| Security audit events | Async write to `phase1-store.json` + in-memory cache (`80` items) | Usually (async) | Usually (async) | **No (ephemeral disk)** |
| Rate-limit buckets, WAF flood windows, weather caches, WAF HMAC key | Process memory (`Map` / `crypto.randomBytes`) | No | No | **No** |
| DPDP consent timestamp | Browser `localStorage` (`agrimarket_dpdp_consent_v1`) | Browser-local | Browser-local | Browser-local |

**Architectural Split Warning:** The application currently operates **two disconnected persistence paths** for farmer records:
1. **Google Sign-in → Firebase Client SDK → Cloud Firestore** (`src/lib/firestoreRepo.ts` & `firestore.rules`) — actively used by the UI.
2. **Phone/Password Sign-in → Express Bearer API → Local JSON File** (`server/phase1Repository.ts`) — used by Marketplace, IoT, and APMARKFED Admin imports, plus newly added Phase 2 farmer endpoints that are not yet called by the UI.

---

## 6. Security Findings

### High Priority
1. **Unauthenticated Access to Live Security Audit Feed (`GET /api/security/events`)**
   - **Evidence:** `server.ts:1675–1690` has no `requireRole('admin')` middleware; live probe returned `HTTP 200` without credentials.
   - **Risk:** Exposes admin names, failed login activity, partial phone numbers, partial IoT device IDs, and CSV import history to any anonymous visitor.
   - **Recommended Fix:** Protect `GET /api/security/events` with `requireRole('admin')` (or restrict public Security Lab view to redacted/non-sensitive summaries).
2. **Unauthenticated Access to IoT Sensor Telemetry (`GET /api/iot/readings`)**
   - **Evidence:** `server.ts:2150–2157` has no authentication or ownership check; live probe returned `HTTP 200` without credentials.
   - **Risk:** Any anonymous caller can read farmer field moisture/temperature/pH readings across all registered devices.
   - **Recommended Fix:** Require `requireRole('farmer', 'admin')` and filter readings to devices owned by `req.authUser.sub` (unless `admin`).
3. **Runtime Store Directory (`data/`) Missing from `.gitignore`**
   - **Evidence:** `.gitignore` lists `node_modules/`, `build/`, `dist/`, `coverage/`, `.DS_Store`, `*.log`, `.env*`, `!.env.example` — `data/` is omitted while `data/phase1-store.json` and `data/procurement-store.json` sit in the workspace.
   - **Risk:** Accidental `git add .` / push could commit local user phone numbers, password hashes, and IoT key hashes to GitHub.
   - **Recommended Fix:** Add `data/` to `.gitignore` and confirm `data/` files are untracked in Git before pushing.

### Medium Priority
4. **Unauthenticated Gemini AI Proxy Routes (`/api/gemini/*`)**
   - **Evidence:** `server.ts:838–1662` applies IP-based rate limiting (`30 req / 15 min`), but does not require a signed-in user session.
   - **Risk:** Automated clients rotating IPs can consume the server's `GEMINI_API_KEY` quota.
   - **Recommended Fix:** Decide whether anonymous preview access is required; for production, consider requiring authentication or stricter per-route burst caps on expensive vision/audio routes (`/leaf-screen`, `/voice-ask`, `/tts`).
5. **Production CSP Allows `'unsafe-inline'` in `script-src`**
   - **Evidence:** `server/securityConfig.ts:80` sets `script-src 'self' 'unsafe-inline' https://apis.google.com` in production.
   - **Risk:** Weakens defense-in-depth against script injection (no `dangerouslySetInnerHTML` or `innerHTML` was found in `src/`, which lowers immediate exploitability).
   - **Recommended Fix:** Remove `'unsafe-inline'` from production `script-src` once verified that Vite's production `index.html` emits no inline scripts.
6. **Upstream Error Details Returned to Clients (`details: err.message`)**
   - **Evidence:** Multiple routes in `server.ts` (`/api/weather/*`, `/api/agmarknet`, `/api/kcc`, `/api/gemini/*`) return raw `err.message` in `502` responses.
   - **Risk:** May occasionally expose upstream SDK internals or endpoint details.
   - **Recommended Fix:** Log full details server-side with `requestId` and return a generic safe message to the client.
7. **Unauthenticated Security Lab Endpoints (`/api/security/waf-test`, `/api/security/resolve`)**
   - **Evidence:** `server.ts:397–497` allows any caller to invoke `/api/security/waf-test` (including `{ resetWindow: true }`) and `/api/security/resolve`.
   - **Risk:** Low direct data impact (isolated from real auth/AI rate limiters), but worth gating behind Admin/authenticated access or disabling in hardened production mode.

### Verified Security Safeguards
- Private keys (`GEMINI_API_KEY`, `DATA_GOV_API_KEY`, `AUTH_TOKEN_SECRET`, `ADMIN_PASSCODE`) stay strictly on the server via `process.env` and are never exposed to the browser or committed to the repo.
- No `dangerouslySetInnerHTML` or `innerHTML` sinks found in `src/`.
- Bearer session tokens are kept strictly in React/JS memory (`src/lib/liveApi.ts`), never in `localStorage` or `sessionStorage`.
- Salted `scrypt` hashing + `timingSafeEqual` protects all user passwords, claimed admin passcodes, and IoT device keys.
- Spreadsheet formula injection neutralization (`sanitizeSpreadsheetCell`) protects APMARKFED CSV/XLS exports.
- Firestore security rules (`firestore.rules`) pass `@firebase/eslint-plugin-security-rules` with 0 errors and enforce strict per-owner isolation and schema validation.

---

## 7. Deployment Readiness Assessment

| Target Environment | Ready? | Notes |
| --- | --- | --- |
| **Local Development (`npm run dev`)** | **READY** | All 20 tests pass, Vite dev middleware + Express API + local `data/` storage work smoothly. |
| **Render Free Web Service** | **NOT READY (BLOCKED)** | Ephemeral filesystem wipes `data/phase1-store.json` and `data/procurement-store.json` on every deploy, restart, or idle spin-down. Cannot meet persistence requirements without an external cloud database (Firestore Admin / PostgreSQL / Supabase / Neon). |
| **Render Paid Web Service (with Persistent Disk mounted at `/var/data`)** | **CONDITIONALLY READY** | Persistent disk solves restart durability for single-instance deployment, **after** fixing `.gitignore` (`data/`), `.github/workflows/ci.yml` (`cache: 'npm'`), and the two unauthenticated GET routes (`/api/iot/readings`, `/api/security/events`). |
| **GitHub Actions CI** | **NOT READY (BLOCKED)** | Will fail on `actions/setup-node@v4` due to `cache: 'npm'` without a `package-lock.json`. |

---

## 8. Remaining Blockers (Recommended Phase 3 Action List)

1. **Blocker 1 — True Cloud Persistence for Render Free (Highest Priority):** Replace `PersistentFilePhase1Repository` and `ProcurementService`'s local JSON persistence with a hosted cloud database adapter (either Cloud Firestore via upgraded GCP project + `firebase-admin`, or hosted PostgreSQL such as Cloud SQL / Neon / Supabase) so Render Free never depends on local disk files.
2. **Blocker 2 — Fix `.github/workflows/ci.yml` Lockfile & Runner Alignment:** Remove `cache: 'npm'` (or switch CI to Bun / commit `package-lock.json`) and test CI execution on push.
3. **Blocker 3 — Protect Runtime Data in `.gitignore`:** Add `data/` to `.gitignore` so local JSON stores are never committed to GitHub.
4. **Blocker 4 — Lock Down Unauthenticated Read Endpoints:** Add `requireRole('admin')` to `GET /api/security/events` and `requireRole('farmer', 'admin')` + owner filtering to `GET /api/iot/readings`; throw explicit `HTTP 503` if procurement store persistence fails on commit.
5. **Blocker 5 — Unify Frontend UI with Phase 2 Backend APIs & Schemas:** Connect `SellSection.tsx`, `HealthSection.tsx`, `IotSensorPanel.tsx`, and `BuyerMarketplacePanel.tsx` to a single unified persistence layer (aligning field schemas for listings, soil reports, leaf diagnoses, and PMFBY drafts, and wiring automatic session refresh via `apiRefreshRoleSession()`).
6. **Non-Blocking Polish:** Fix `vite.config.ts` `__dirname` → `import.meta.dirname` warning, code-split the `2.49 MB` frontend bundle, update `migrateLegacySnapshot()` for Phase 2 collections, sync `LiveServerSecurityEvent` / `IotDeviceSummary` types in `src/lib/liveApi.ts`, and remove `'unsafe-inline'` from production CSP `script-src` where feasible.
