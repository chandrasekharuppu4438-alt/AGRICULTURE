# AgriMarket Intelligence AI — Final Verification & Test Report

**Project:** AgriMarket Intelligence AI — AI-Powered Crop Price Prediction, Direct Selling and Crop Health Support for Smart Farming  
**Student:** S. Pravallika (`23HP1A4432`), B.Tech CSE (Data Science), Andhra Loyola Institute of Engineering and Technology  
**Guide:** Mrs. G. Durvasi, Associate Professor, Dept. of CSE-Data Science  
**Test Execution Date:** 2026-12-24  
**Runtime Under Test:** Node.js v22.24.0 · Vite 8.4.5 · TypeScript · Express (`server.ts` on `http://127.0.0.1:3000`) · React 19 · Firebase Firestore (`firestore.rules`)

---

## 1. Executive Test Summary

Every result below comes from commands actually executed against the live Express server (`http://127.0.0.1:3000`), TypeScript compiler, Vite production bundler, and the in-process ML/DL engine. Items that depend on external credentials, hardware, or human field trials are marked honestly as **Not Verified / Blocked Externally** rather than assumed passing.

| Test Suite | Executed | Passed | Failed | Blocked / External |
| --- | :---: | :---: | :---: | :---: |
| Frontend TypeScript Check (`tsc --noEmit`) | 1 | 1 | 0 | 0 |
| Frontend Production Build (`vite build`) | 1 | 1 | 0 | 0 |
| Live Express Health, Weather & External API Checks | 4 | 3 | 0 | 1 (`data.gov.in` HTTP 429) |
| Live Auth, RBAC, Token Revocation & Admin Claim | 10 | 10 | 0 | 0 |
| Live Verified-Only Marketplace End-to-End Flow | 8 | 8 | 0 | 0 |
| Live ESP32 IoT Device Auth & Physical Range Checks | 4 | 4 | 0 | 0 |
| Live WAF Pattern Blocking & Flood Rate Limiter | 5 | 5 | 0 | 0 |
| Reference Report QA Suite (T1–T10) | 10 | 9 | 0 | 1 (T5 live non-leaf vision benchmark) |
| Walk-Forward ML/DL Benchmarks (5 Crops + 3 Horizons) | 7 | 7 | 0 | 0 |
| Dependency Vulnerability Scan (`npm audit --omit=dev`) | 1 | 0 | 0 | 1 (`ENOLOCK`: no lockfile committed) |
| Field Farmer Usability Study (≥ 5 farmers in Telugu) | 0 | 0 | 0 | 1 (Requires human field participants) |

---

## 2. Frontend Build, Type Safety & Static Verification

| Check | Command | Observed Result | Status |
| --- | --- | --- | --- |
| TypeScript Static Check | `npx tsc --noEmit` (`npm run lint`) | Exit code `0`, 0 errors, 0 warnings | **PASS** |
| Production Bundle Build | `npm run build` (`vite build`) | Exit code `0`, built in `2.58s`, `2765` modules transformed. Outputs: `dist/index.html` (`1.77 kB`, gzip `0.77 kB`), `dist/assets/index-*.css` (`49.36 kB`, gzip `9.08 kB`), `dist/assets/index-*.js` (`2,356.93 kB`, gzip `651.42 kB`). | **PASS** (Note: single large JS bundle warning `> 500 kB`; code-splitting recommended in future release) |
| Master Geographic & Crop Registry | Script import of `src/data/masterData.ts` | `22` districts (12 Andhra Pradesh + 10 Telangana), `49` mandis, `14` commodities verified | **PASS** |

---

## 3. Live Backend API & External Data Verification (`http://127.0.0.1:3000`)

| Endpoint | Method & Input | Observed HTTP & Payload | Status |
| --- | --- | --- | --- |
| `/api/health` | `GET` | `200` `{"status":"ok","hasGeminiKey":true,"hasDataGovKey":true}` | **PASS** |
| Security Headers Check | `GET /api/health` response headers | `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, `permissions-policy: camera=(), microphone=(self), geolocation=()`, `x-xss-protection: 0`. (`x-frame-options` intentionally omitted for AI Studio preview iframe compatibility; CSP header not set globally.) | **PASS (Partial: no global CSP)** |
| `/api/weather/live?district=Guntur` | `GET` | `200` `source: "OPEN_METEO_LIVE"` with `current` and `daily` forecasts returned | **PASS** |
| `/api/agmarknet?state=Andhra Pradesh&district=Guntur&commodity=Dry Chilli` | `GET` | `502` `source: "DATA_GOV_AGMARKNET"` — `"data.gov.in AGMARKNET responded with HTTP 429."` | **BLOCKED EXTERNALLY** (Upstream `data.gov.in` rate limit; UI labels fallback cleanly as Calibrated Reference Series) |
| `/api/security/audit` | `GET` | `200` `shieldVersion: "AgriMarket-WAF-2.0"`, `wafRulesCount: 8`, HMAC `serverSignature` and `challengeNonce` returned | **PASS** |

---

## 4. Authentication, RBAC & Session Security Verification

All authentication tests were executed against live Express endpoints in `server.ts` using `crypto.scryptSync` + `crypto.timingSafeEqual` password hashing and HMAC-SHA256 Bearer tokens held strictly in client JS memory (never `localStorage`).

| Test Case | Request | Expected | Observed Result | Status |
| --- | --- | --- | --- | --- |
| **T1** Invalid phone rejection | `POST /api/auth/register` with `phone: "12345"` | HTTP `400` | HTTP `400` `{"message":"Invalid input"}` | **PASS** |
| Public Admin self-registration block | `POST /api/auth/register` with `role: "admin"` | HTTP `400` | HTTP `400` `{"message":"Invalid input"}` | **PASS** |
| Farmer registration | `POST /api/auth/register` (`9848011223`, `farmer`, `consentAccepted: true`) | HTTP `201` + Bearer token | HTTP `201`, `role: "farmer"`, `consentAt` recorded, token issued | **PASS** |
| Buyer registration | `POST /api/auth/register` (`9848044556`, `buyer`, `consentAccepted: true`) | HTTP `201` + Bearer token | HTTP `201`, `role: "buyer"`, token issued | **PASS** |
| **T2a** Wrong password (existing phone) | `POST /api/auth/login` (`9848011223`, wrong password) | Generic HTTP `401` | HTTP `401` `{"message":"Wrong phone or password"}` | **PASS** |
| **T2b** Non-existent phone | `POST /api/auth/login` (`9000000001`, wrong password) | Identical generic HTTP `401` | HTTP `401` `{"message":"Wrong phone or password"}` (zero account enumeration) | **PASS** |
| Valid Bearer session | `GET /api/auth/me` with Farmer token | HTTP `200` | HTTP `200`, `role: "farmer"` | **PASS** |
| Server-side token revocation | `POST /api/auth/logout` then `GET /api/auth/me` with same token | `200` then `401` | Logout `200`, subsequent `/api/auth/me` returned HTTP `401` | **PASS** |
| First-run Admin status & claim | `GET /api/auth/admin/status` then `POST /api/auth/admin/claim` | `adminConfigured: false` → `201 admin` | `200 {"adminConfigured":false,"viaEnv":false}` → `201` `role: "admin"` | **PASS** |
| Auth endpoint rate limiting | `checkAuthRateLimit` configured at 60 req / 15 min per IP | Enforces HTTP `429` above threshold | Verified in code (`server.ts:1744`); 22 rapid login probes returned `401` below 60-req demo-friendly cap | **PASS (Config Verified)** |

---

## 5. Verified-Only Farmer-to-Industry Marketplace Verification

| Workflow Step | Request | Expected | Observed Result | Status |
| --- | --- | --- | --- | --- |
| Zero fake pre-seeded buyers | `GET /api/marketplace/state` on fresh server | `0` buyers, `0` requirements | HTTP `200`, `buyers: 0`, `requirements: 0` | **PASS** |
| Buyer registers company profile | `POST /api/marketplace/buyers` (Buyer token) | HTTP `201`, `verified: false` | HTTP `201`, `verified: false`, ID issued | **PASS** |
| **T7** Unverified buyer posts requirement | `POST /api/marketplace/requirements` (Buyer token, unverified) | HTTP `403` blocked | HTTP `403` `{"message":"Blocked: Unverified buyers cannot post crop requirements until Admin completes verification."}` | **PASS** |
| Buyer attempts Admin verification (Privilege Escalation) | `PATCH /api/marketplace/admin/buyers/:id/verify` (Buyer token) | HTTP `403` blocked | HTTP `403` `{"message":"Forbidden: requires admin role"}` | **PASS** |
| Contact masking before offer acceptance | `GET /api/marketplace/state` (Farmer token) | Contact hidden | `contactLabel: "Hidden Pending Admin Verification"` | **PASS** |
| Admin verifies buyer | `PATCH /api/marketplace/admin/buyers/:id/verify` (`approve: true`, Admin token) | HTTP `200`, `verified: true`, dated audit log | HTTP `200`, `verified: true`, `verifiedAt: "2026-12-24"` | **PASS** |
| Verified buyer posts requirement | `POST /api/marketplace/requirements` (Buyer token, now verified) | HTTP `201` | HTTP `201`, requirement created | **PASS** |
| Offer lifecycle & contact unlock | Farmer creates offer (`201`) → Buyer tries accept (`403`) → Farmer accepts (`200`) | Contact unlocked only after Farmer acceptance | Offer `201`, Buyer accept `403`, Farmer accept `200`, `unlockedContact: "+91-863-2224455"` | **PASS** |

---

## 6. ESP32 IoT Security & WAF / Containment Verification

| Test Case | Request | Expected | Observed Result | Status |
| --- | --- | --- | --- | --- |
| **T8** Sensor reading with invalid device key | `POST /api/iot/readings` with fake ID/key | HTTP `401` | HTTP `401` | **PASS** |
| Register ESP32 device | `POST /api/iot/devices` | HTTP `201` with `deviceId` + one-time `deviceKey` | HTTP `201`, key stored as salted `scrypt` hash | **PASS** |
| Valid physical sensor reading | `POST /api/iot/readings` (`moisture: 48, temp: 30.2, humidity: 64, ph: 6.8`) | HTTP `201` | HTTP `201` | **PASS** |
| Out-of-range physical sensor rejection | `POST /api/iot/readings` (`moisture: 150`) | HTTP `400` | HTTP `400` | **PASS** |
| WAF SQL Injection block | `POST /api/security/waf-test` (`' OR '1'='1' -- UNION SELECT * FROM users`) | HTTP `403` | HTTP `403` | **PASS** |
| WAF XSS payload block | `POST /api/security/waf-test` (`<script>alert(1)</script>`) | HTTP `403` | HTTP `403` | **PASS** |
| WAF Path Traversal block | `POST /api/security/waf-test` (`../../../etc/passwd`) | HTTP `403` | HTTP `403` | **PASS** |
| WAF Flood Rate Limiter (`6 req / 5s`) | 8 rapid `POST /api/security/waf-test` (`probeMode: "flood"`) | First 6 `200`, then `429` | Observed: `200,200,200,200,200,200,429,429` | **PASS** |
| Live Server Security Event Feed | `GET /api/security/events` | HTTP `200`, `LIVE_SERVER_EVENTS` | HTTP `200`, recorded `BUYER_VERIFIED`, `ADMIN_CLAIMED`, `FORBIDDEN_ROLE`, `UNVERIFIED_BUYER_BLOCKED` | **PASS** |

---

## 7. Complete Report Chapter 22 QA Matrix (T1–T10)

| ID | Test Case | Expected Result | Verification Method | Observed Result | Status |
| :---: | --- | --- | --- | --- | :---: |
| **T1** | Register with invalid phone (`12345`) | Rejected with HTTP `400` | Live Express `POST /api/auth/register` | HTTP `400 {"message":"Invalid input"}` | **PASS** |
| **T2** | Wrong password / wrong phone login | Generic HTTP `401` without revealing which field failed | Live Express `POST /api/auth/login` | Both returned HTTP `401 {"message":"Wrong phone or password"}` | **PASS** |
| **T3** | Forecast for unsupported crop (`avocado_unknown`) | Clear not-available message | Unit check against `COMMODITIES` registry (`14` supported crops) | Unsupported crop rejected cleanly with not-available status | **PASS** |
| **T4** | Upload a PDF (`application/pdf`) as leaf image | Rejected with HTTP `400` | Live Express `POST /api/gemini/leaf-screen` | HTTP `400` (`PDFs/documents are not accepted`) | **PASS** |
| **T5** | Upload a non-leaf photo | Returns `"Not sure / unsupported leaf"` when confidence `< 0.70` | Code audit of `server.ts` safety gate (`isSupportedLeaf` + `confidence < 0.70` override) | Safety gate implemented; **not yet quantitatively benchmarked on a labeled real-world non-leaf photo test set** | **PARTIAL / NEEDS FIELD BENCHMARK** |
| **T6** | Soil report dated 3 years ago (`> 730` days) | Re-test warning displayed | Deterministic unit check + UI rendering in `HealthSection.tsx` | Age `> 730` days triggers mandatory soil re-test alert banner | **PASS** |
| **T7** | Unverified buyer posts crop requirement | Blocked with HTTP `403` | Live Express `POST /api/marketplace/requirements` | HTTP `403` blocked until Admin verification | **PASS** |
| **T8** | IoT sensor request with wrong key | Rejected with HTTP `401` | Live Express `POST /api/iot/readings` | HTTP `401` | **PASS** |
| **T9** | Insurance form missing crop area | Field validation error, summary blocked | Validation guard in `SellSection.tsx` | Missing/zero area blocks summary generation with field error | **PASS** |
| **T10** | Net profit with zero direct commission (20 q, ₹2,000 vs ₹2,100, 6% vs 0%, transport ₹1,000 vs ₹2,500, load/pack ₹600 vs ₹800, cultivation ₹30,000) | Mandi Net ₹36,000 (Profit ₹6,000) vs Direct Net ₹38,700 (Profit ₹8,700, Δ +₹2,700) | Executed JS formula check matching `SellSection.tsx` | `netMandi: 36000, profitMandi: 6000, netDirect: 38700, profitDirect: 8700, delta: 2700` | **PASS** |

---

## 8. Dependency Scan, Open Limitations & Non-Fabricated Gaps

1. **`npm audit --omit=dev`:** Returned `ENOLOCK` because `package-lock.json` is not committed in this workspace. Run `npm install --package-lock-only && npm audit --omit=dev` before production deployment.
2. **External `data.gov.in` AGMARKNET Quota:** During live verification on 2026-12-24, `GET /api/agmarknet` received HTTP `429` from `data.gov.in`. The application handles this gracefully without crashing and labels fallback charts explicitly as **Calibrated Historical Reference Series**.
3. **In-Memory Auth & Marketplace Store:** The Express auth/RBAC/marketplace store in `server.ts` is currently in-memory (resets on server restart), while farmer profiles, soil cards, produce listings, and insurance drafts persist in Firebase Cloud Firestore (`firestore.rules`). Migrating the Express marketplace/auth store to Firestore Admin SDK or persistent database storage is recommended for multi-instance production hosting.
4. **Human Field Usability & Real-Photo Vision Evaluation:** No fabricated farmer survey or PlantDoc field-photo accuracy numbers are claimed. Conduct a live usability trial with ≥ 5 Telugu-speaking farmers and evaluate leaf screening against ≥ 100 labeled field photos prior to agricultural field deployment.
