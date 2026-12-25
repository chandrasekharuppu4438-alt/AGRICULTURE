# Render Environment & Deployment Setup — AgriMarket Intelligence AI 2.0

**Target Live Service:** `https://agriculture-bh80.onrender.com/`  
**Repository:** `https://github.com/chandrasekharuppu4438-alt/AGRICULTURE`  
**Branch:** `main`

---

## 1. Required Render Service Configuration

| Setting | Value |
|---|---|
| **Runtime** | Node |
| **Build Command** | `npm install && npm run build` (or `bun install --frozen-lockfile && bun run build`) |
| **Start Command** | `npm start` (`node server.ts`) |
| **Health Check Path** | `/api/health` |
| **Persistent Disk (Recommended)** | Mount Path: `/var/data` (1 GB minimum) |

---

## 2. Environment Variables Checklist

Configure these in **Render Dashboard → Service → Environment → Environment Variables** (never commit real values to Git):

| Variable | Required? | Purpose & Validation Rules |
|---|---|---|
| `NODE_ENV` | **Required** | Must be set to `production`. Enables production CSP, HSTS, static `dist/` serving, and strict `AUTH_TOKEN_SECRET` startup checks. |
| `AUTH_TOKEN_SECRET` | **Required in Prod** | Minimum 32 high-entropy characters. **Server intentionally fails fast at startup if missing, short, placeholder, or low-entropy.** Keep fixed across deploys so active sessions remain valid. Generate with:<br>`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DATA_STORE_DIR` | **Recommended** | Set to `/var/data` (matching your Render Persistent Disk mount path) so user accounts, revoked tokens, admin claim state, marketplace records, audit logs, and IoT devices persist across restarts and redeploys. Defaults to `./data` if omitted. |
| `GEMINI_API_KEY` | **Required for AI** | Server-side Google Gemini API key for AgriCopilot chat, voice Q&A, neural TTS, leaf screening, soil OCR, and executive market briefs. Never expose via `VITE_*`. |
| `ADMIN_PASSCODE` | **Optional** | 8–72 character admin passcode for buyer verification and APMARKFED CSV imports. If omitted, the first administrator claims a passcode once in the UI and it is persisted in `DATA_STORE_DIR`. |
| `DATA_GOV_API_KEY` | **Optional** | Server-side `data.gov.in` API key for live AGMARKNET mandi prices and Kisan Call Centre (KCC) records. |
| `APP_URL` | **Recommended** | `https://agriculture-bh80.onrender.com` |

---

## 3. Post-Deploy Verification Steps

1. **Check Health Endpoint:**
   ```bash
   curl -i https://agriculture-bh80.onrender.com/api/health
   ```
   Confirm:
   - HTTP `200 OK`
   - JSON contains `"persistence": { "driver": "persistent-file", "healthy": true }`
   - Security headers present: `content-security-policy`, `x-content-type-options: nosniff`, `referrer-policy`, `permissions-policy`, `strict-transport-security`.
2. **Verify Restart Persistence:**
   - Register a test farmer account or claim admin, trigger a manual Render restart, and confirm login and marketplace state remain intact.
3. **Verify Secret Hygiene:**
   - Confirm server logs never print `AUTH_TOKEN_SECRET`, `GEMINI_API_KEY`, `ADMIN_PASSCODE`, user passwords, or IoT device keys.

---

## 4. Safe Git Branching Workflow (Local Clone)

Before pushing Phase 1 changes from your local GitHub clone:

```bash
git checkout -b feature/phase-1-production-foundation
git status
# Confirm .env and data/ are NOT staged
git add .
git commit -m "Phase 1: persistent auth/marketplace/IoT storage, security headers, and automated tests"
git push -u origin feature/phase-1-production-foundation
```

Open a Pull Request into `main` and review before deploying to production.
