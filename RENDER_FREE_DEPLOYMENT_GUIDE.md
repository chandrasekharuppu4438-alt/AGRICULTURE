# RENDER FREE PRODUCTION DEPLOYMENT GUIDE — AGRIMARKET INTELLIGENCE AI 2.0

**Target Service:** Render FREE Web Service (`https://agriculture-bh80.onrender.com/`)  
**Runtime:** Node.js (`node server.ts` on Render's default Node 22+/26 native TypeScript runtime)  
**Persistent Database:** Cloud Firestore (Firebase Spark/Blaze free tier via `firebase-admin`)  
**Status:** Ready for deployment **after your review & approval** (nothing has been pushed, merged, or deployed automatically).

---

## 1. Prerequisites — Firebase Project Setup (5 Minutes)

Because Render FREE uses an **ephemeral filesystem** (local files are wiped on every redeploy and idle spin-down), production **strictly requires Cloud Firestore**.

1. Open [Firebase Console](https://console.firebase.google.com/) and select your Firebase project (or create a new one — note that AI Studio Starter Tier projects require upgrading before external service accounts can be created).
2. In **Build -> Firestore Database**, click **Create database** -> select **Native mode** -> choose region **`asia-south1` (Mumbai)** for lowest latency in Andhra Pradesh & Telangana.
3. In **Project Settings -> Service accounts**, click **Generate new private key** to download your service account JSON file.
   - **NEVER commit this file to GitHub** (`.gitignore` already ignores `*service-account*.json` and `firebase-adminsdk-*.json`).
   - Confirm the service account has **`Cloud Datastore User` (`roles/datastore.user`)** or Firebase Admin SDK default permissions.
4. *(Optional)* If you use a named Firestore database instead of `(default)`, note its exact database ID for `FIREBASE_DATABASE_ID`.

---

## 2. Render Web Service Configuration

In the Render Dashboard for your Web Service (`https://agriculture-bh80.onrender.com/`):

| Setting | Value |
|---|---|
| **Repository** | `https://github.com/chandrasekharuppu4438-alt/AGRICULTURE` |
| **Branch** | `main` *(after reviewing and merging `feature/phase-3-production-readiness`)* |
| **Runtime** | `Node` |
| **Build Command** | `bun install --frozen-lockfile && bun run build` |
| **Start Command** | `npm start` *(executes `node server.ts`)* |
| **Health Check Path** | `/api/health` |
| **Plan** | `Free` (zero persistent disk required!) |

---

## 3. Required Render Environment Variables

Add these under **Render -> Service -> Environment -> Environment Variables**:

### Mandatory for Production Boot (Server Will Fail Fast Without These)

| Variable | Example / Generation Method | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables strict Cloud Firestore persistence, HSTS, hardened CSP, and hides upstream error internals |
| `AUTH_TOKEN_SECRET` | Run `openssl rand -hex 32` (64 hex chars) | Required (`>= 32` high-entropy chars). Never reuse placeholders |
| **Cloud Firestore Credentials** *(Choose Method A OR Method B)* | | |
| **Method A (Recommended):** `FIREBASE_SERVICE_ACCOUNT_JSON` | Paste the full service account JSON (or its single-line `base64 -w0` output) | Single secret; avoids newline escaping mistakes |
| **Method B (Discrete):** `FIREBASE_PROJECT_ID` | `your-firebase-project-id` | Use all 3 discrete vars if not using Method A |
| `FIREBASE_CLIENT_EMAIL` | `firebase-adminsdk-xxx@your-project.iam.gserviceaccount.com` | From service account JSON |
| `FIREBASE_PRIVATE_KEY` | `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n` | Escaped `\n` is automatically normalized by `server/firestoreAdmin.ts` |

### Strongly Recommended & Optional Variables

| Variable | Required? | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Recommended | Powers Gemini Market Brief, Streaming Advisor, Leaf Photo Screening, Soil Card OCR, Trade Plan, Voice Ask, and TTS |
| `ADMIN_PASSCODE` | Recommended | Strong `>= 16` char passcode for `/api/auth/admin/login` (if omitted, first caller can claim admin once via `/api/auth/admin/claim`) |
| `DATA_GOV_API_KEY` | Optional | Enables live AGMARKNET mandi price sync & KCC advisory queries (`data.gov.in`) |
| `FIREBASE_DATABASE_ID` | Optional | Only set if your Cloud Firestore database ID is NOT `(default)` |
| `PORT` | Managed by Render | Automatically injected by Render (app falls back to `3000` locally) |

> **Do NOT set `DATA_STORE_DIR` on Render Free.** Production persistence uses Cloud Firestore exclusively.

---

## 4. Safe Git Workflow (When You Approve)

Run these commands locally after reviewing the Phase 3 reports:

```bash
# 1. Create and push the Phase 3 review branch (do not push directly to main)
git checkout -b feature/phase-3-production-readiness
git status
git add .
git commit -m "Phase 3: Cloud Firestore persistence, security hardening, CI fix & frontend integration"
git push -u origin feature/phase-3-production-readiness

# 2. Verify GitHub Actions CI passes on the Pull Request to main
# 3. After CI is green and you approve, merge PR into main to trigger Render deployment
```

---

## 5. Optional Legacy Data Migration (Before Cutover)

If you have existing records in local `data/phase1-store.json` or `data/procurement-store.json`:

```bash
# Export your production FIREBASE_* env vars locally, then run:
bun run migrate:firestore
```

You can safely run this command more than once; duplicate users, listings, reports, diagnoses, insurance drafts, security events, and procurement rows are automatically skipped.

---

## 6. Post-Deployment Smoke Verification Checklist

After Render finishes deploying `https://agriculture-bh80.onrender.com/`, run these exact checks:

1. **Unified Health Probe (Must show `firestore-admin` for BOTH persistence and procurement):**
   ```bash
   curl -sS https://agriculture-bh80.onrender.com/api/health
   ```
   Expected:
   - HTTP `200 OK`
   - `"status": "ok"`
   - `"persistence": { "driver": "firestore-admin", "healthy": true }`
   - `"procurement": { "driver": "firestore-admin", "healthy": true, "seasonalRecords": 97, "rbkRecords": 2170 }`
2. **RBAC Protection Checks (Must return `401` unauthenticated):**
   ```bash
   curl -sS -o /dev/null -w "%{http_code}\n" https://agriculture-bh80.onrender.com/api/security/events
   curl -sS -o /dev/null -w "%{http_code}\n" https://agriculture-bh80.onrender.com/api/iot/readings
   ```
   Expected: `401` and `401`.
3. **Production Security Headers Check:**
   ```bash
   curl -sSI https://agriculture-bh80.onrender.com/api/health | grep -iE "content-security-policy|strict-transport-security|x-request-id"
   ```
   Expected: `Strict-Transport-Security: max-age=31536000; includeSubDomains` and `script-src 'self' https://apis.google.com` (no `'unsafe-inline'`).
4. **Persistence Across Render Restart:**
   - Register a test farmer account + create a produce listing in the UI.
   - Trigger **Manual Deploy -> Clear build cache & deploy** (or wait for Render Free idle restart).
   - Log back in with the same farmer account and confirm the account and produce listing persist intact from Cloud Firestore.
