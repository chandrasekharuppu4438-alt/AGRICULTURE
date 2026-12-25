# AgriMarket Intelligence AI 2.0 — Phase 6 Client Handover Package

**Project:** AgriMarket Intelligence AI 2.0 (Web Platform Only)  
**Repository:** `https://github.com/chandrasekharuppu4438-alt/AGRICULTURE` (`main` @ `39e9aab`)  
**Production URL:** `https://agriculture-bh80.onrender.com/`  
**Handover Date:** 2026-12-25  

---

## 1. Final Project Report & Executive Status

AgriMarket Intelligence AI 2.0 is a full-stack agricultural market intelligence, forecasting, weather risk, and APMARKFED procurement decision-support web platform focused on Andhra Pradesh (with Telangana reference support).

| Area | Status | Evidence Summary |
|---|---|---|
| **Local TypeScript (`npm run lint`)** | **PASS** | `0` errors (`tsc --noEmit`) |
| **Firestore Rules (`npx eslint firestore.rules`)** | **PASS** | `0` errors |
| **Production Frontend Build (`npm run build`)** | **PASS** | `vite build` succeeded (`2.64s`, 2,767 modules, `react-is@19.3.1` resolved) |
| **Automated Test Suites (`npm test`)** | **PASS (46 / 46)** | `46 pass, 0 fail, 0 skipped` across 5 test suites |
| **Live Production Health & APIs (Render)** | **PASS** | `/api/health`, `/api/procurement/overview`, `/api/agmarknet`, `/api/weather/intelligence` all returned `HTTP 200` |
| **Live Browser QA (Edge CDP `http://127.0.0.1:9222`)** | **PASS (All 8 Workspaces / Responsive / DEF-03)** | `0` console errors, `0` page exceptions, `0` network errors; all 8 workspaces verified (including BI Studio: `9` charts, `2` tables, `78` controls, 686-row drill-down matrix); desktop (`1280×800`) & mobile (`375×812`) zero horizontal overflow; `REF 5Y` badge verified |
| **DEF-01 (Firebase Alignment & Auth Persistence)** | **PARTIAL** | `src/lib/firebase.ts` supports `VITE_FIREBASE_*`, but live Render bundle (`index-Bmer3gZB.js`) still embeds sandbox `protean-cairn-24flp`; live Google Sign-In, Price Alert refresh persistence, and production `firestore.rules` publish **NOT VERIFIED** |

---

## 2. Technical Architecture

- **Frontend:** React 19.0.1, TypeScript, Vite 8.4.6, Tailwind CSS v4, Recharts 3.11.3, Lucide React, Motion (`src/App.tsx` + 21 components across 8 lazy-loaded workspaces).
- **Backend:** Node.js 22 (native TypeScript), Express 4.21.2 (`server.ts`), modular services in `server/` (`procurementService.ts`, `mandiIngestionService.ts`, `weatherService.ts`, `firestoreRepository.ts`, `firestoreAdmin.ts`, `phase1Repository.ts`, `rateLimiter.ts`, `securityConfig.ts`).
- **Database & Auth:**
  - Server-side: Firebase Admin SDK (`agrimarket-backend@agrimarket-intelligence-ai.iam.gserviceaccount.com`) targeting Cloud Firestore `(default)`.
  - Client-side: Firebase Web SDK (`firebase/auth` Google Sign-In + `firebase/firestore`), configurable via `VITE_FIREBASE_*`.
- **AI/ML:** TypeScript walk-forward forecasting & anomaly detection (`src/lib/mlDeepEngine.ts`, `src/lib/analyticsEngine.ts`) + server-proxied `@google/genai` routes (`/api/gemini/*`).

---

## 3. Installation & Local Setup Guide

1. **Prerequisites:** Node.js `>=22.0.0` (or Bun `1.x`).
2. **Clone & Install:**
   ```bash
   git clone https://github.com/chandrasekharuppu4438-alt/AGRICULTURE.git
   cd AGRICULTURE
   bun install --frozen-lockfile
   # Or with npm: npm install --legacy-peer-deps && npm install react-is@19.3.1 --no-save --legacy-peer-deps
   ```
3. **Configure Environment:** Copy `.env.example` to `.env` and populate `GEMINI_API_KEY`, `DATA_GOV_API_KEY`, `AUTH_TOKEN_SECRET`, Firebase Admin credentials, and `VITE_FIREBASE_*` public Web App config.
4. **Run Locally:**
   - Development: `npm run dev`
   - Type check: `npm run lint`
   - Rules lint: `npx eslint firestore.rules`
   - Tests: `npm test`
   - Production build: `npm run build`

---

## 4. Render Deployment Guide

- **Root Directory:** `.`
- **Build Command:** `bun install --frozen-lockfile && bun run build`
- **Start Command:** `bun run start` (`node server.ts`)
- **Health Check Path:** `/api/health`
- **Required Render Environment Variables:**
  - Backend: `NODE_ENV=production`, `APP_URL=https://agriculture-bh80.onrender.com`, `AUTH_TOKEN_SECRET`, `ADMIN_PASSCODE`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_DATABASE_ID=(default)`, `GEMINI_API_KEY`, `DATA_GOV_API_KEY`
  - Frontend (build-time `VITE_*`): `VITE_FIREBASE_PROJECT_ID=agrimarket-intelligence-ai`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_DATABASE_ID=(default)`

---

## 5. API Documentation (Summary)

| Endpoint | Method | Auth | Purpose |
|---|---|---|---|
| `/api/health` | `GET` | Public | Server, Firestore Admin, key presence, and procurement count probe |
| `/api/agmarknet` | `GET` | Public | Live `data.gov.in` AGMARKNET sync with Firestore verified snapshot fallback (`DEF-02`) |
| `/api/kcc` | `GET` | Public | Live `data.gov.in` Kisan Call Centre logs |
| `/api/weather/live`, `/api/weather/archive`, `/api/weather/intelligence` | `GET` | Public | Open-Meteo current, 2021–2026 archive, and 8-district AP agri-risk advisory |
| `/api/procurement/overview`, `/seasonal`, `/districts`, `/rbks`, `/mandals`, `/commodities`, `/reports` | `GET` | Public | APMARKFED Season-wise (`97`) and RBK-wise (`2,170`) analytics |
| `/api/procurement/import` | `POST` | Admin | Admin-gated CSV import with deduplication & Firestore persistence |
| `/api/gemini/*` | `POST` | Rate-limited | Server-proxied brief, chat, stream, leaf vision, soil OCR, trade plan, TTS |
| `/api/marketplace/*`, `/api/listings`, `/api/soil-reports`, `/api/leaf-diagnoses`, `/api/insurance-drafts` | `GET/POST/PATCH` | Bearer | Farmer & buyer workflows with owner-only isolation |
| `/api/security/audit`, `/api/security/events`, `/api/iot/*` | `GET/POST` | Auth/Admin | Boot audit, admin-only security event stream, IoT device telemetry |

---

## 6. Database Documentation

- **Backend Admin Collections (18):** `users`, `sessions`, `revoked_tokens`, `system_meta`, `produce_listings`, `buyer_profiles`, `marketplace_offers`, `soil_health_reports`, `leaf_diagnoses`, `pmfby_drafts`, `iot_devices`, `iot_readings`, `security_events`, `procurement_seasonal`, `procurement_rbk`, `procurement_batches`, `mandi_prices_verified`, `mandi_ingestion_logs`.
- **Client Firestore Rules (`firestore.rules`):** Zero-trust owner-scoped rules for `/users/{userId}` and subcollections `alerts`, `marketObservations`, `listings`, `soilReports`, `insuranceDrafts`, with global default-deny.

---

## 7. AI/ML Documentation

- **Implemented Engine:** `src/lib/mlDeepEngine.ts` & `src/lib/analyticsEngine.ts` (TypeScript; **no Python `.py` files** in repository).
- **Models Evaluated:** `ensemble`, `gbdt`, `rf`, `res_mlp`, `gru`, `tcn`, `ridge`, `arima`, `naive`, plus Isolation Forest shock detection and signed SHAP-style feature attributions.
- **Validation:** Walk-forward chronological cross-validation across 5 AP crops (Tomato, Onion, Dry Chilli, Paddy, Maize) × 3 horizons (7d, 15d, 30d), verified in `tests/final-production.test.ts` (MAPE `0.78%–5.79%`, R² `0.8493–0.9937`).

---

## 8. Dataset Documentation

- **APMARKFED Official CSVs (`public/assets/aistudio/` — untouched bit-for-bit):**
  - `Seasonwiseprocurementdetails2023_0_3db143d2.csv` (59 rows) + `Seasonwiseprocurementdetails2023_4e30798f.csv` (38/97 deduplicated → **97 unique seasonal records**, `7,427,084.90 MTs`, `179,862` participations, `₹16,665,811,336.75`).
  - `RBKWisefarmerdata_a9753fba.csv` (**2,170 unique RBK records**, `2,304,141.55 MTs`, `54,569` participations, `₹4,503,635,782.50`, `3` null mandals preserved).
- **External APIs:** `data.gov.in` AGMARKNET (`9ef84268-d588-465a-a308-a864a43d0070`), Open-Meteo Forecast & Archive (8 AP districts), and `REFERENCE_5Y_SERIES` (`REF 5Y` baseline).

---

## 9. User Manual (8 Workspaces)

1. **Overview / Dashboard:** Select State/District/Crop, view `REF 5Y` KPIs, 8-district weather risk, and mandi snapshot.
2. **Market Intelligence:** Sync live AGMARKNET quotes (or inspect amber `CACHED FIRESTORE FALLBACK` when upstream times out), view 7d/15d/30d forecasts, arbitrage calculator, and 5Y history.
3. **BI Studio:** Compare multi-crop volatility, regional dispersion, and export analytics.
4. **AI Lab:** Run walk-forward ML/DL model benchmarks and consult the Gemini advisory assistant.
5. **Crop & Soil Health:** Upload leaf photos for Gemini vision screening, OCR Soil Health Cards, and view IoT sensor readings.
6. **Sell & Marketplace:** Manage produce listings, review verified buyer offers, and estimate PMFBY insurance drafts.
7. **APMARKFED Procurement:** Explore Season-wise vs RBK-wise procurement, filter by district/mandal, search RBKs, and (as Admin) import CSVs.
8. **Security & Audit Lab:** Inspect boot security diagnostics, admin security event stream, and WAF simulations.

---

## 10. Final Testing Report

- `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)
- `npx eslint firestore.rules`: **PASS** (`0` errors)
- `npm run build` (`vite build`): **PASS** (`2.64s`, 2,767 modules)
- `npm test`: **PASS** (`46 / 46` tests, `0` failed, `0` skipped)
- Live Render HTTP probes: **PASS** (`/api/health`, `/api/procurement/overview`, `/api/agmarknet`, `/api/weather/intelligence` all `200 OK`)
- Live Edge CDP Browser QA (`https://agriculture-bh80.onrender.com/`): **PASS** on UI load, `0` console/network errors, `DEF-03` (`REF 5Y`), and desktop/mobile responsiveness.

---

## 11. Known Limitations

1. **DEF-01 Live Production Firebase Bundle:** `https://agriculture-bh80.onrender.com/` currently serves `protean-cairn-24flp` in its compiled JS bundle because `VITE_FIREBASE_*` build-time env vars for `agrimarket-intelligence-ai` are not yet set on Render; live Google Sign-In and Price Alert refresh persistence are **NOT VERIFIED**.
2. **No Python Runtime:** All ML/DL models run in TypeScript (`mlDeepEngine.ts`); no `.py` scripts exist.
3. **npm vs Bun Peer Resolution:** `bun install --frozen-lockfile` is the canonical installer (`bun.lock`); plain `npm install` hits an optional `esbuild` peer conflict unless `--legacy-peer-deps` + `react-is` are used.
4. **AGMARKNET Arrivals:** `data.gov.in` resource `9ef84268-...` omits arrival quantities (`arrivalQty: null`), which the UI discloses honestly without fabrication.

---

## 12. Client Demonstration Checklist

- [ ] Set `VITE_FIREBASE_*` env vars for `agrimarket-intelligence-ai` in Render and trigger a clean Render deploy.
- [ ] Add `agriculture-bh80.onrender.com` to Firebase Console → Authentication → Authorized domains and publish `firestore.rules`.
- [ ] Verify `/api/health` returns `200 OK` with `driver: "firestore-admin"`.
- [ ] Demonstrate Overview (`REF 5Y` badge & 8-district weather), Market Intelligence (AGMARKNET), APMARKFED Procurement (`97` / `2,170`), AI Lab, BI Studio, Crop & Soil Health, Sell & Marketplace, and Security Lab.
- [ ] Sign in with Google, create a Price Alert, refresh the page, and confirm persistence in `agrimarket-intelligence-ai`.
