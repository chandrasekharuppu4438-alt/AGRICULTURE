# FIREBASE PRODUCTION VERIFICATION REPORT

**Project:** AgriMarket Intelligence AI 2.0  
**Target Firebase / GCP Project:** `agrimarket-intelligence-ai`  
**Service Account:** `agrimarket-backend@agrimarket-intelligence-ai.iam.gserviceaccount.com`  
**Firestore Database ID:** `(default)` (Standard Edition, Spark Free Tier)  
**Intended Render Credential Env Var:** `FIREBASE_SERVICE_ACCOUNT_JSON`

---

## 1. Firebase Admin SDK Initialization Audit (`server/firestoreAdmin.ts`)

| Check | Status | Verification Evidence |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` raw JSON support | `PASS` | `parseServiceAccountJson()` parses valid JSON, trims whitespace, normalizes `\\n` escapes in `private_key`, and validates `project_id`, `client_email`, and `private_key`. Tested in `tests/final-production.test.ts` #4. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` base64 support | `PASS` | Automatically decodes base64-encoded JSON if input does not begin with `{`. Tested in `tests/final-production.test.ts` #4. |
| Discrete env var support (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) | `PASS` | Supported as fallback mode (`service-account-env`) with PEM header validation. Tested in `tests/phase3.test.ts` #2. |
| ADC / OIDC Workload Identity support (`GOOGLE_APPLICATION_CREDENTIALS` / `FIREBASE_USE_ADC=true`) | `PASS` | Supported via `applicationDefault()` (`mode: 'adc'`), allowing seamless upgrade to Render-managed OIDC later without code changes. |
| Named vs `(default)` Firestore database handling | `PASS` | Empty `FIREBASE_DATABASE_ID` or literal `(default)` normalizes to `undefined` so `initializeFirestore(app, settings)` targets the `(default)` database cleanly; any custom database ID targets that named database. |
| HTTP/1.1 REST Transport (`preferRest: true`) | `PASS` | `initializeFirestore(app, { preferRest: true, ignoreUndefinedProperties: true })` avoids gRPC proxy incompatibilities on Render Free and containerized environments. |
| Strict Production Fail-Fast (No Silent Local/Memory Fallback) | `PASS` | When `NODE_ENV=production` and Firestore credentials are absent or unreachable, `server.ts` throws `[FATAL PERSISTENCE CONFIG]` and exits rather than silently falling back to JSON files or memory. Verified in `tests/phase3.test.ts` #1. |
| Secret Hygiene | `PASS` | Private keys, `client_email`, and raw JSON are never logged or returned in `/api/health` or error payloads. `/api/health` exposes only non-secret `driver`, `healthy`, `databaseId`, and `authMode`. |

---

## 2. Firestore Security Rules Verification (`firestore.rules`)

- Validated with `npx eslint firestore.rules` using `@firebase/eslint-plugin-security-rules`: **`0` errors, `0` warnings**.
- Backend Admin SDK (`server_*` collections) bypasses client rules safely using IAM credentials (`roles/datastore.user`), while browser client rules enforce authenticated ownership checks on user-scoped collections and deny unauthorized client access to server-managed collections (`server_*`).

---

## 3. Cloud Firestore Runtime & Live Render Status

- **Local Automated Suite (In-Memory Firestore Adapter Parity + Config Tests):** `PASS` (`tests/phase1.test.ts`, `phase2.test.ts`, `phase3.test.ts`, `final-production.test.ts`).
- **AI Studio Preview Dev Container:** Runs in non-production mode (`NODE_ENV` != `production`). Because the preview container does not hold your production `agrimarket-intelligence-ai` service account JSON, dev preview intentionally falls back to local file persistence (`driver: "persistent-file"`) while production (`NODE_ENV=production`) strictly enforces fail-fast Cloud Firestore.
- **Live Render Production Service (`https://agriculture-bh80.onrender.com/`):** `NOT VERIFIED` — Live Render is currently still running the pre-Phase-1/2/3 commit whose `/api/health` does not include `persistence` or `procurement` status.

### Post-Deployment Live Verification Checklist (Run Immediately After Deploying to Render)
1. Confirm `FIREBASE_SERVICE_ACCOUNT_JSON` is set in Render Environment (and `FIREBASE_DATABASE_ID` is unset or `(default)`).
2. Confirm `NODE_ENV=production` is set in Render Environment.
3. Request `GET https://agriculture-bh80.onrender.com/api/health` and verify:
   ```json
   {
     "status": "ok",
     "persistence": {
       "driver": "firestore-admin",
       "healthy": true,
       "databaseId": "(default)",
       "authMode": "service-account-json"
     },
     "procurement": {
       "healthy": true,
       "driver": "firestore-admin",
       "seasonalRecords": 97,
       "rbkRecords": 2170
     }
   }
   ```
4. Register a test user, trigger a Render manual restart, and verify the user can still log in after restart and records appear in Firebase Console → Cloud Firestore → `(default)` under `server_users`.
