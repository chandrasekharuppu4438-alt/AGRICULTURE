# RENDER DEPLOYMENT REPORT — AgriMarket Intelligence AI 2.0

**Audit Date:** 2026-12-25  
**Production URL:** `https://agriculture-bh80.onrender.com/`  
**Hosting Plan:** Render Hobby / Free (no paid plan required)  
**Start Command:** `bun run start` → `"start": "node server.ts"` (Node.js 22 native TypeScript stripping)  
**Build Command:** `bun install && bun run build` (or `npm ci && npm run build`)

---

## 1. Current Live Render Status (Direct HTTP Probe Evidence)

Probed `https://agriculture-bh80.onrender.com/` directly on 2026-12-25:

| Endpoint Probed on Live Render | Observed HTTP Status / Body | Expected After Deploy | Verdict |
|---|---|---|---|
| `GET /api/health` | `200 OK` → `{"status":"ok","hasGeminiKey":true,"hasDataGovKey":true}` (no `persistence`, no `procurement`, no `X-Request-Id`, no `CSP`, no `HSTS`) | `200 OK` with `persistence.driver: "firestore-admin"`, `persistence.databaseId: "(default)"`, `procurement.driver: "firestore-admin"`, CSP, HSTS, `X-Request-Id` | **`FAIL` (Outdated commit live)** |
| `GET /api/security/events` (unauth) | `200 OK` | `401 Unauthorized` | **`FAIL` (Outdated commit live)** |
| `GET /api/iot/readings` (unauth) | `200 OK` | `401 Unauthorized` | **`FAIL` (Outdated commit live)** |

**Conclusion:** Render has **NOT** yet been deployed with the Phase 1/2/3/Final-Production codebase. All fixes are verified locally (`33/33` tests passing, `0` TS/ESLint/audit errors), awaiting your approval to push to GitHub and deploy.

---

## 2. Required Render Environment Variables Checklist

Verify these exact variable names in **Render Dashboard → Service → Environment**:

| Variable Name | Required in Prod? | Notes |
|---|---|---|
| `NODE_ENV` | **YES** | Must be set to `production`. Enables fail-fast Firestore enforcement, hardened CSP, HSTS, and error sanitization. |
| `APP_URL` | **YES** | Set to `https://agriculture-bh80.onrender.com` (used by strict CORS allowlist). |
| `AUTH_TOKEN_SECRET` | **YES** | Minimum 32-character cryptographically random secret (server fails fast if missing or weak). |
| `ADMIN_PASSCODE` | **YES** | Strong admin passcode (overrides any first-run claimed fallback hash). |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | **YES** | Full JSON key contents (or base64-encoded JSON) for `agrimarket-backend@agrimarket-intelligence-ai.iam.gserviceaccount.com` (must have `Cloud Datastore User` IAM role in GCP). |
| `FIREBASE_DATABASE_ID` | Optional | Leave **unset** or set to `(default)` to target the `(default)` Cloud Firestore database. |
| `GEMINI_API_KEY` | **YES** | Server-side Gemini API key (already confirmed present on Render). |
| `DATA_GOV_API_KEY` | **YES** | Official `data.gov.in` API key (already confirmed present on Render). |

*Security Note: You may optionally migrate from long-lived `FIREBASE_SERVICE_ACCOUNT_JSON` keys to Render-managed OIDC + GCP Workload Identity Federation later; `server/firestoreAdmin.ts` already supports `GOOGLE_APPLICATION_CREDENTIALS` / `FIREBASE_USE_ADC=true` with zero code changes.*

---

## 3. Safe Git Branch & Deployment Commands (User Approval Required)

Do **not** push directly to `main`. Export/sync the verified workspace files into your local clone of `https://github.com/chandrasekharuppu4438-alt/AGRICULTURE` and run:

```bash
# 1. Create and switch to the production readiness branch
git checkout -b feature/final-production-readiness

# 2. Verify no secret files or local data/ files are staged
git status

# 3. Stage and commit all verified changes
git add .
git commit -m "feat(prod): Cloud Firestore persistence, WAF/CORS/RBAC hardening, AGMARKNET caching & ML walk-forward CV"

# 4. Push branch to GitHub (triggers GitHub Actions CI automatically)
git push -u origin feature/final-production-readiness
```

### 4. Post-Deploy Live Verification Commands (Run After Merging to `main` & Render Redeploy)

```bash
# 1. Verify Cloud Firestore driver, healthy status, and security headers (no X-Powered-By)
curl -i https://agriculture-bh80.onrender.com/api/health

# 2. Verify all 4 protected endpoints reject anonymous access with HTTP 401
curl -s -o /dev/null -w "security/events: %{http_code}\n" https://agriculture-bh80.onrender.com/api/security/events
curl -s -o /dev/null -w "iot/readings: %{http_code}\n" https://agriculture-bh80.onrender.com/api/iot/readings
curl -s -X POST -H "Content-Type: application/json" -d '{"resetWindow":true}' -o /dev/null -w "waf-test: %{http_code}\n" https://agriculture-bh80.onrender.com/api/security/waf-test
curl -s -X POST -H "Content-Type: application/json" -d '{"incidentId":"INC-1"}' -o /dev/null -w "resolve: %{http_code}\n" https://agriculture-bh80.onrender.com/api/security/resolve
```

Expected results after deploy:
- `/api/health`: `HTTP 200` with `"driver": "firestore-admin"`, `"healthy": true`, `"databaseId": "(default)"`, `"authMode": "service-account-json"`, `"seasonalRecords": 97`, `"rbkRecords": 2170`, `Strict-Transport-Security`, hardened `Content-Security-Policy`, and no `X-Powered-By`.
- All 4 protected endpoints: **`HTTP 401`**.
- Cold-start resilience: Restart the Render service manually after registering a test account and confirm login still succeeds and records persist in Firebase Console → Cloud Firestore `(default)`.
