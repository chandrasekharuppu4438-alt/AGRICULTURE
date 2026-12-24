# AgriMarket Intelligence AI — Final Project Audit Report

**Project Title:** AgriMarket Intelligence AI — AI-Powered Crop Price Prediction, Direct Selling, and Crop Health Support for Smart Farming  
**Student:** S. Pravallika (`23HP1A4432`), B.Tech CSE (Data Science)  
**Institution:** Andhra Loyola Institute of Engineering and Technology (ALIET), Vijayawada  
**Guide:** Mrs. G. Durvasi, Associate Professor, Dept. of CSE (Data Science)  
**Audit Basis:** Full repository inspection against:
1. `bhavya_agriamrket_bd20e6a2.pdf` (16-slide academic presentation)
2. `AgriMarket_Intelligence_AI_Complete_Project_Report_f0451031.pdf` (38-page implementation report)
3. `FINAL_YEAR_PROJECT_DOCUMENTATION.md` (30-chapter master draft)

---

## 1. Repository & Architecture Inventory

### Actual Deployed Technology Stack (Unified Single Stack)
Rather than maintaining conflicting or unimplemented microservices, the repository runs as a unified full-stack TypeScript application:

| Layer | Actual Implementation in Repository | Files |
|---|---|---|
| **Frontend SPA** | React 19, TypeScript, Vite 7, Tailwind CSS v4, Recharts, Lucide Icons, bilingual English + Telugu (`te-IN`) | `src/App.tsx`, `src/components/*.tsx`, `src/lib/i18n.ts` |
| **Backend Server** | Node.js + Express (`server.ts`, Port 3000) serving Vite middleware in dev and `dist/` in prod, with WAF/Rate-Limiting, Security Headers, AI Proxy, Live Weather, AGMARKNET/KCC Proxy, IoT Ingestion, Auth/RBAC, Marketplace | `server.ts` |
| **Cloud Database & Auth** | Firebase Authentication (Google + Email/Password with verified-email guard) + Cloud Firestore (`firestore.rules` enforcing `ownerId == request.auth.uid`) | `src/lib/firebase.ts`, `src/lib/firestoreRepo.ts`, `firestore.rules` |
| **ML / Deep Learning Engine** | In-process TypeScript chronological walk-forward engine (`Naive`, `AR(4)/ARIMA`, `Random Forest`, `GBDT`, `Quantile/Conformal Q10–Q90`, `Res-MLP`, `GRU`, `Dilated TCN`, `Ridge Stacked Ensemble`, `Isolation Forest`, `Local SHAP`) | `src/lib/mlDeepEngine.ts`, `src/lib/analyticsEngine.ts`, `src/data/agriData.ts` |
| **Multimodal AI & OCR** | Server-side Gemini API proxy (`@google/genai`) for Leaf Disease Screening (with `>= 0.70` confidence gate & MIME/size guard), Soil Health Card OCR, Grounded Web Intelligence, Trade Planning, Telugu/English TTS & Voice Ask | `server.ts` (`/api/gemini/*`), `src/lib/liveApi.ts` |
| **Cybersecurity & QA** | Helmet-grade headers, request sanitization, rate limiting, WAF probe detection, real-time Background Cyber Defense Shield & Auto-Lock, Crypto Lab, QA Test Suite (`T1–T10`) | `server.ts`, `src/components/SecurityShieldSection.tsx`, `src/components/CyberTestingPanel.tsx` |

### Architecture Reconciliation Note (Draft Docs vs. Deployed Code)
- The 16-slide PPT and 38-page report originally described **MongoDB Atlas + Mongoose** and a separate **Python FastAPI (`scikit-learn` / `TensorFlow` / `XGBoost`)** microservice as a planned reference architecture.
- The actual working repository implements **Firebase Auth + Cloud Firestore** for user-owned persistent records (`listings`, `soilReports`, `leafDiagnoses`, `alerts`, `insuranceDrafts`), **Express REST APIs** (`server.ts`) for role-based marketplace, IoT ingestion, live data feeds, security auditing, and AI proxying, and a **chronological TypeScript ML/DL walk-forward suite** (`src/lib/mlDeepEngine.ts`) executing directly with zero external Python server dependency.
- **Decision:** Keep the proven, working unified stack intact (do NOT introduce a redundant second primary database or break working Firebase persistence), and align all final documentation (`FINAL_MASTER_PROJECT_REPORT.md`, `FINAL_PPT_CONTENT.md`, `DATASET_AND_MODEL_REPORT.md`) to describe this exact architecture honestly.

---

## 2. Existing Implementation Status by Module

| # | Module | Pre-Remediation Status | Key Findings |
|---|---|---|---|
| 1 | **Farmer Dashboard** (`OverviewSection.tsx`) | Working | Live KPIs, mandi modal price, 7-day forecast band, weather cards (Open-Meteo), bilingual Telugu/English summary, voice briefing, price alerts. |
| 2 | **Market Intelligence** (`MarketSection.tsx`, `agriData.ts`) | Working | 22 districts, 49 yards across Andhra Pradesh (12 districts, 27 yards) and Telangana (10 districts, 22 yards), 14 commodities (including Tomato, Onion, Dry Chilli, Paddy, Maize), 5-year daily series, live `data.gov.in` AGMARKNET connector with strict provenance badges. |
| 3 | **AI Price Prediction** (`ForecastSection.tsx`, `mlDeepEngine.ts`) | Working | Chronological train/test split (`no shuffling`), 7-day / 15-day / 30-day horizons, `Q10–Q90` + Conformal 90% intervals, Naive, AR(4)/ARIMA, RF, GBDT, Res-MLP, GRU, Dilated TCN, Ridge Stacked Ensemble, Buy/Sell/Hold signal. Needs exact executed benchmark capture across all 5 primary crops. |
| 4 | **Demand & Supply Intelligence** (`AnalyticsSection.tsx`, `BiStudioSection.tsx`) | Working | 4-quadrant supply/demand matrix (Oversupply, Tight Supply, Strong Demand, Weak Demand), Supply Index (7-day vs seasonal baseline), arrival trends, executive BI charts. |
| 5 | **Anomaly Detection & Explainability** (`mlDeepEngine.ts`, `ForecastSection.tsx`) | Working | Isolation Forest (48 trees, 3% contamination) for price spikes/drops/arrival anomalies + Local SHAP feature attribution. |
| 6 | **Farmer-to-Industry Marketplace** (`BuyerMarketplacePanel.tsx`) | **Partially Implemented (Gap Found)** | Used client-side `useState` only and pre-seeded 3 `[Demo]` verified buyer profiles. Lacked real server-side Auth/RBAC (`POST /api/auth/register`, `POST /api/auth/login`, Admin-only `PATCH /api/marketplace/admin/buyers/:id/verify`, Verified-buyer-only `POST /api/marketplace/requirements`), contact masking until offer acceptance, and persistent audit logs. |
| 7 | **Net Profit Calculator** (`SellSection.tsx`) | **Partially Implemented (Gap Found)** | Compared Mandi vs Direct selling, but lacked explicit separate inputs for Direct Buyer Price (`₹/q`), Packaging, Storage, Other Expenses, and Cultivation Cost to report Gross Revenue, Total Expenses, Net Income, Final Profit, and Recommended Channel. |
| 8 | **Cross-Mandi Arbitrage** (`SellSection.tsx`, `MandiMap.tsx`) | Working | Compares nearby AP/TS yards with distance-based transport cost deduction, net margin ranking (never gross-only), and interactive Leaflet map. |
| 9 | **Storage & Preservation** (`StorageAndTechPanel.tsx`) | **Partially Implemented (Honesty Gap)** | Displayed static `capacityMt` numbers (e.g., `18500 MT`) on cold-storage entries. Must remove unverified static capacity numbers and instruct farmers to confirm live space and tariffs directly with the facility / RBK. |
| 10 | **Crop Disease Detection** (`HealthSection.tsx`, `server.ts`) | Working | Upload JPG/PNG leaf image (strictly rejects PDFs with HTTP `400`), Gemini multimodal vision screening, enforced `>= 0.70` confidence gate returning `"Uncertain / Retake or Consult Agriculture Officer"` below threshold. |
| 11 | **Soil Health Analysis** (`HealthSection.tsx`, `server.ts`) | **Partially Implemented (Gap Found)** | Extracted/stored N, P, K, pH, EC, Moisture, Test Date (>2-year re-test warning), Last Fertilizer, Irrigation. Missing **Organic Carbon (`%`)**, **Micronutrients (`Zn`, `Fe`, `S` ppm)**, **Soil Condition Classification**, and clear visual separation between **Measured Lab Values** and **Inferred Recommendations**. |
| 12 | **ESP32 IoT Integration** (`IotSensorPanel.tsx`, `server.ts`) | Working | Real `/api/iot/register`, `/api/iot/readings`, `/api/iot/devices/:id/revoke` using `scrypt` hashed device keys + `timingSafeEqual`, physical range validation (`moisture 0–100`, `temp -10–70`, `humidity 0–100`, `pH 0–14`), downloadable calibrated ESP32 Arduino sketch. |
| 13 | **Crop Insurance Assistance (PMFBY)** (`SellSection.tsx`) | **Partially Implemented (Gap Found)** | Validated form, saved Firestore draft, displayed clear `"Prepared — NOT submitted"` warning and official `pmfby.gov.in` link, but needed concise Eligibility Criteria, Document Checklist, and 4-Step Claim Procedure (including 72-hr intimation via `14447`). |
| 14 | **Bilingual & Voice Support** (`App.tsx`, `AiCopilotSection.tsx`, `i18n.ts`) | Working | Full English + Telugu (`te-IN`) UI switcher, browser Web Speech API fallback + Gemini TTS/Voice Ask proxy. |
| 15 | **Global Agri-Tech & Preservation** (`StorageAndTechPanel.tsx`) | Working | Covers drip fertigation, greenhouse climate control, precision inputs, solar cold rooms, hermetic bags, and ICAR-referenced harvest/preservation guidelines. |
| 16 | **Ultra Power BI Analytics Studio** (`BiStudioSection.tsx`) | Working | Interactive executive filters, multi-crop KPI comparison, seasonal box/spread charts, arrival-price scatter, market comparison matrix. |
| 17 | **AI Chatbot / Farmer Assistant** (`AiCopilotSection.tsx`) | Working | Context-aware bilingual chat with streaming responses, grounded web search, trade plan generation, and voice Q&A via server-side Gemini proxy. |
| 18 | **Cybersecurity & Background Attack Shield** (`SecurityShieldSection.tsx`, `CyberTestingPanel.tsx`, `server.ts`) | **Partially Implemented (Gap Found)** | WAF, headers, rate limits, Auto-Lock shield, and Crypto Lab work; however, QA tests `T1`, `T2`, `T7` were client-side rule checks instead of live HTTP tests against Express endpoints, and simulated attack probes needed clearer visual separation from live server security events. |

---

## 3. Security, Data Quality & Integrity Audit Findings

1. **Missing Server-Side Role Auth & Marketplace Guards (Critical):**  
   Marketplace buyer verification and requirement posting were enforced only in frontend React state. Any unauthenticated client could bypass UI toggles.  
   *Remediation:* Implement real Express auth (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/admin/claim`, `/api/auth/admin/login`, `/api/auth/logout`) using `crypto.scryptSync` + `crypto.timingSafeEqual` and HMAC-SHA256 Bearer tokens held strictly in browser memory (never `localStorage`), plus server-side RBAC on `/api/marketplace/*` (`401` unauthenticated, `403` wrong role or unverified buyer) and zero hardcoded admin passcodes.
2. **Pre-Seeded Demo Buyers in Marketplace (Data Honesty Violation):**  
   `BuyerMarketplacePanel.tsx` initialized 3 fictional `[Demo]` verified companies.  
   *Remediation:* Start the buyer registry empty (`[]`); buyers must register through `POST /api/marketplace/buyers`, remain `verified: false` until an authenticated Admin approves them via `PATCH /api/marketplace/admin/buyers/:id/verify` (recording dated audit logs), and keep buyer contact details masked until the farmer accepts an offer.
3. **Unverified Cold-Storage Capacities (Data Honesty Violation):**  
   `StorageAndTechPanel.tsx` showed static `capacityMt` numbers.  
   *Remediation:* Remove static capacity figures and replace with explicit `"Confirm live availability directly with facility / RBK"` guidance and reference tariff disclaimers.
4. **AGMARKNET API Key Dependency (Data Quality Transparency):**  
   Live official mandi prices depend on `DATA_GOV_API_KEY` (`data.gov.in`). When absent or rate-limited, the app falls back to deterministic calibrated reference historical series (`src/data/agriData.ts`).  
   *Remediation:* Keep strict provenance badges (`Official AGMARKNET` vs. `Calibrated Historical Reference Series`) everywhere in UI and reports; never present synthetic/calibrated data as official government feeds.
5. **Soil Health Card Completeness & Firestore Schema Safety:**  
   `firestore.rules` strictly enforces an allowlist of keys on `soilReports`.  
   *Remediation:* Add Organic Carbon (`%`), Zinc/Iron/Sulphur (`ppm`), Soil Condition Classification, and Measured vs. Inferred sections in `HealthSection.tsx` and `/api/gemini/soil-ocr`, while encoding OC% & micronutrient readings inside the existing `summaryNote` string (`<= 500` chars) so Firestore security rules remain 100% intact.

---

## 4. Final Remediation & Verification Roadmap

1. **Backend Hardening (`server.ts`, `.env.example`):** Add Auth/RBAC endpoints, first-run Admin Claim (overridden by `process.env.ADMIN_PASSCODE`), role-protected Marketplace CRUD/Offer/Verification/Audit endpoints, extended Soil OCR schema (OC + Zn/Fe/S), and `/api/security/events` live server telemetry.
2. **Frontend Integration (`liveApi.ts`, `BuyerMarketplacePanel.tsx`, `HealthSection.tsx`, `StorageAndTechPanel.tsx`, `SellSection.tsx`, `CyberTestingPanel.tsx`):** Wire real API calls with in-memory Bearer token, remove all fake demo buyers and static storage capacities, complete Profit Calculator & PMFBY checklist, and execute live HTTP verification for `T1–T10`.
3. **Real Verification Execution:** Run TypeScript/Vite build (`compile_applet` + `lint_applet`), restart Express server, execute live HTTP/RBAC/IoT/WAF test suite against `http://127.0.0.1:3000`, and run the actual `mlDeepEngine.ts` walk-forward evaluation across Tomato, Onion, Dry Chilli, Paddy, and Maize.
4. **Unified Documentation Delivery:** Generate `docs/FINAL_TEST_REPORT.md`, `docs/DATASET_AND_MODEL_REPORT.md`, `docs/FINAL_FEATURE_TRACEABILITY_MATRIX.md`, `docs/FINAL_MASTER_PROJECT_REPORT.md`, and `docs/FINAL_PPT_CONTENT.md` grounded strictly in executed evidence.
