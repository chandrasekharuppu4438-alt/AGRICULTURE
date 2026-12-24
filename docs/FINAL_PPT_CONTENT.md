# AgriMarket Intelligence AI — Final Presentation (PPT) Slide Content

**Aligned 100% with Built Application, Verified Tests, and Master Project Report**  
**Student:** S. Pravallika (`23HP1A4432`) · **Branch:** B.Tech CSE (Data Science)  
**Institution:** Andhra Loyola Institute of Engineering and Technology  
**Guide:** Mrs. G. Durvasi, Associate Professor, Dept. of CSE-Data Science  

---

## Slide 1: Title Slide
- **Title:** AGRIMARKET INTELLIGENCE AI
- **Subtitle:** AI-Powered Crop Price Prediction, Direct Selling, and Crop Health Support for Smart Farming
- **Presenter:** S. Pravallika (`23HP1A4432`), Dept. of CSE (Data Science)
- **Guide:** Mrs. G. Durvasi, Associate Professor
- **College:** Andhra Loyola Institute of Engineering and Technology (December 2026)

---

## Slide 2: Agenda / Table of Contents
1. Problem Statement & Existing System Gaps
2. Literature Survey & Research Gap
3. Objectives & Proposed Unified System
4. Actual Production Architecture & Tech Stack
5. Data Sources, Leakage Prevention & ML/DL Pipeline
6. Real Measured Model Results (5 Primary Crops)
7. Direct Marketplace, Net Profit, Storage & PMFBY
8. Crop Health, Soil OCR, ESP32 IoT & Telugu Voice
9. Cybersecurity, RBAC & Live Verification Results (T1–T10)
10. Honest Limitations, Future Scope & Conclusion

---

## Slide 3: Abstract & Motivation
- Smallholder farmers in Andhra Pradesh & Telangana face volatile mandi prices, high intermediary costs, post-harvest losses, and delayed crop-health advice.
- **AgriMarket Intelligence AI** unifies **7-day price forecasting with uncertainty bands**, **demand–supply & price-shock alerts**, **Admin-verified farmer-to-industry selling**, **net-profit comparison**, **storage guidance**, **soil-aware leaf screening**, **PMFBY assistance**, and **Telugu/English voice support** in one secure web platform.
- Covers **22 districts** (12 AP + 10 TS), **49 mandis**, and **14 commodities** (deeply validated on Tomato, Onion, Dry Chilli, Paddy, and Maize).

---

## Slide 4: Problem Statement & Existing System Limitations
- **Reactive Quotes:** Portals display yesterday's modal price with no forward warning.
- **No Uncertainty Band:** Single numbers hide downside risk.
- **Gross-Price Focus:** Commission (4–8%), transport, loading, and storage costs are excluded.
- **Intermediary Dependence:** No verified direct bridge to agro-processing buyers.
- **Isolated Health Tools:** Leaf photos lack Soil Health Card NPK/pH/OC and moisture context.
- **Accessibility Barrier:** English-only interfaces limit rural adoption.

---

## Slide 5: Literature Survey & Research Gap
| Paper | Models & Dataset | Reported Metric | Gap We Solve |
| --- | --- | --- | --- |
| Manogna et al. (*Sci. Reports*, 2025) | ARIMA, XGBoost, LSTM, GRU (23 AGMARKNET crops) | Onion RMSE 369.54 vs. ARIMA 1564.62 | No selling, storage, or profit integration |
| Harish Nayak et al. (*Sci. Reports*, 2024) | NBEATSX, TransformerX + weather (TOP crops) | Avg RMSE 110.33 / 135.33 | 3 crops only; no direct buyer workflow |
| Paul et al. (*PLOS ONE*, 2022) | GRNN, SVR, RF, GBM (Brinjal, Odisha) | GRNN best across 17 markets | Single crop/state; no marketplace |
| Tran et al. (*Appl. Sci.*, 2019) | Deep CNN (571 tomato leaf images) | 87.27% single / 91% ensemble | Image-only; no soil or water correlation |
| Mohanty et al. (*Front. Plant Sci.*, 2016) | CNN on PlantVillage | High lab accuracy; drops on field photos | Motivates our `0.70` confidence safety gate |

---

## Slide 6: Objectives
1. Forecast 7-day crop prices with **Q10–Q90 & Conformal 90% uncertainty bands** and **4-quadrant demand–supply signals**.
2. Detect sudden price shocks via **Isolation Forest** and explain top drivers via **Local SHAP**.
3. Provide an **Admin-verified direct farmer-to-industry marketplace** with zero fake contacts.
4. Compare **Net Income & Profit** across intermediary mandi vs. direct selling and cross-mandi arbitrage.
5. Deliver crop-specific **preservation, honest cold-storage guidance**, and **store-vs-sell** math.
6. Screen leaf images (`0.70` safety gate) alongside **Soil Health Card OCR** and optional **ESP32 IoT**.
7. Prepare **PMFBY crop insurance** summaries and enforce end-to-end **cybersecurity + Telugu/English voice**.

---

## Slide 7: Unified Production System Architecture
- **Frontend SPA:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts (Bilingual Telugu + English).
- **Backend API & Security (`server.ts`):** Node.js + Express handling WAF rules, security headers, `scrypt` + HMAC-SHA256 RBAC auth, verified marketplace, ESP32 IoT ingestion, live Open-Meteo/AGMARKNET proxies, and server-side Gemini multimodal proxy.
- **Persistent Cloud Database:** Firebase Authentication & Cloud Firestore (`firestore.rules` with owner-scoped schema validation).
- **Real-Time ML/DL Engine (`src/lib/mlDeepEngine.ts`):** Chronological walk-forward training of **9 models** + Isolation Forest + Local SHAP + Conformal intervals in ~1.2–1.7 seconds.
- *Architecture Note:* Unified earlier draft MERN/FastAPI plans into one consistent stack with zero duplicate databases.

---

## Slide 8: Data Sources & Zero-Leakage Protocol
- **Live Open-Meteo Weather:** Verified `HTTP 200` (`OPEN_METEO_LIVE`) across 22 AP & Telangana districts.
- **Official `data.gov.in` AGMARKNET Proxy:** Integrated via `/api/agmarknet` (transparently falls back and labels **Calibrated Historical Reference Series** when upstream rate-limits with `HTTP 429`).
- **5-Year Calibrated Historical Dataset:** `2,184` daily rows (`2021-01-01` → `2026-12-24`) per crop-mandi pair.
- **Leakage Prevention:**
  - Strict chronological **80/20 split** (`1,723` train / `431` chronological test days; never shuffled).
  - Scalers fit **only on training data**.
  - 12 leak-free features (`Lag-1/3/7/14`, `7D/30D mean`, `7D momentum & volatility`, arrivals, rainfall, temperature, seasonality) + 14-day return sequence.

---

## Slide 9: Executed ML & Deep Learning Results (5 Core Crops)
*Actual walk-forward holdout results (`431` chronological test days, 7-day horizon, run 2026-12-24):*

| Crop (Mandi) | Champion Model | Champion RMSE | Ensemble RMSE / sMAPE | Naive RMSE | RMSE Gain vs. Naive | Q10–Q90 / Conf. 90% Cov. |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| **Tomato** (Madanapalle) | XGBoost-Style GBDT | **₹91.2** | ₹93.1 / 2.01% | ₹102.6 | **-11.1%** | 80% / 90% |
| **Onion** (Kurnool) | L2 Ridge | **₹89.1** | ₹91.4 / 1.62% | ₹100.0 | **-10.9%** | 80% / 90% |
| **Dry Chilli** (Guntur) | Deep Residual MLP | **₹518.5** | ₹551.3 / 1.01% | ₹656.9 | **-21.1%** | 80% / 90% |
| **Paddy** (Vijayawada) | Deep Residual MLP | **₹69.5** | ₹73.6 / 0.83% | ₹95.3 | **-27.1%** | 80% / 90% |
| **Maize** (Warangal) | Deep Residual MLP | **₹53.2** | ₹58.2 / 0.92% | ₹73.5 | **-27.6%** | 80% / 90% |

- **Takeaway:** Every Champion and Stacked Ensemble beat Naive RMSE by **9.3%–27.6%**, with calibrated **80% Q10–Q90** and **90% Conformal** coverage.

---

## Slide 10: Demand–Supply, Anomaly Detection & Explainability
- **Four-Quadrant Demand–Supply Signal:** Combines `Supply Index` (`7D avg arrivals / seasonal norm`) with price slope → Oversupply, Tight Supply, Strong Demand, Weak Demand.
- **Isolation Forest (3% Contamination):** Detected `7–8` historical shock events per crop across prices, returns, arrivals, and rainfall.
- **Local SHAP Attribution:** Explains top-3 signed ₹/q drivers on today's forecast (e.g., Dry Chilli: `Lag-1 Price +₹3,981/q`, `7D Mean +₹1,152/q`, `30D Mean +₹211/q`).
- **Multi-Horizon Honesty (Tomato):** Conformal 90% band widens realistically from `±₹208/q` (7D) to `±₹304/q` (15D) and `±₹431/q` (30D).

---

## Slide 11: Verified Farmer-to-Industry Marketplace
- **Zero Fake Buyers:** Marketplace starts empty (`0` pre-seeded companies).
- **Strict RBAC Enforcement (Verified Live):**
  1. Buyer registers GST/APMC company profile (`verified: false`).
  2. Unverified buyer posting requirements → **Blocked (`HTTP 403`)**.
  3. Buyer attempting Admin verification → **Blocked (`HTTP 403`)**.
  4. Contact masked (`Hidden Pending Admin Verification`) until Farmer accepts an offer.
  5. Admin approves with dated audit log → Verified requirement (`201`) → Farmer accepts offer (`200`) → Contact unlocked + delivery/payment tracking.

---

## Slide 12: Net Profit Calculator, Arbitrage & Storage
- **Direct vs. Intermediary Net Profit (`SellSection.tsx`):**
  - Captures Quantity, Mandi/Direct Price, Commission %, Loading/Unloading, Transport, Packaging/Storage, Other & Cultivation Costs.
  - Verified Benchmark (20 q, ₹30,000 cultivation): Mandi Net **₹36,000** (Profit **₹6,000**) vs. Direct Net **₹38,700** (Profit **₹8,700**, **+₹2,700** gain).
- **Cross-Mandi Arbitrage:** Ranks nearby mandis **net of transport cost** (never gross price alone).
- **Honest Storage Guidance:** Crop preservation tables + store-vs-sell calculator; zero invented live capacities (**"Confirm via facility / RBK"**).

---

## Slide 13: Crop Health, Soil Health Card OCR & ESP32 IoT
- **Leaf Screening (`/api/gemini/leaf-screen`):** Strict image MIME check (PDF rejected with `HTTP 400`), **`0.70` confidence safety gate**, and `"not a supported leaf"` fallback advising expert consultation.
- **Soil Health Card OCR (`/api/gemini/soil-ocr`):** Extracts NPK, pH, EC, Moisture, **Organic Carbon %**, **Zn/Fe/S micronutrients**, and test date with mandatory farmer confirmation.
  - Clearly separates **Measured Lab Values** vs. **Inferred Crop Recommendations** + triggers **`> 2`-year re-test alert**.
- **Optional ESP32 IoT (`/api/iot/*`):** Salted `scrypt` device keys (`HTTP 401` on bad key), physical range validation (`HTTP 400` on moisture `150%`), bundled Arduino TLS sketch.

---

## Slide 14: PMFBY Insurance & Bilingual Telugu Voice
- **PMFBY Method 1 (Compliant Preparation & Redirect):**
  - Displays 2% Kharif / 1.5% Rabi / 5% Horticultural premium caps, required documents checklist (**no Aadhaar or bank details stored**), and 4-step claim guide (`14447` 72-hr intimation).
  - Validates required crop area, displays **"Your details are prepared. The application is not yet submitted."**, and links to `pmfby.gov.in`.
- **Telugu & English Voice Support:** Full bilingual UI toggle, Web Speech STT/TTS, and server-side Gemini voice proxy.

---

## Slide 15: Cybersecurity & Live Verification Results (T1–T10)
- **Production Build & Types:** `tsc --noEmit` (`0` errors) · `vite build` (`2,765` modules, `2.58s`).
- **Live Express Security & QA Verification:**
  - **T1** Invalid phone → `HTTP 400` · **T2** Wrong login → generic `HTTP 401`
  - **T4** PDF leaf upload → `HTTP 400` · **T6** 3-yr soil card → Re-test warning
  - **T7** Unverified buyer requirement → `HTTP 403` · **T8** Wrong IoT key → `HTTP 401`
  - **T9** Missing insurance area → Field error · **T10** Net profit formula → Exact match (`+₹2,700`)
  - **WAF & Rate Limit:** SQLi / XSS / Path Traversal → `HTTP 403`; Burst flood → `HTTP 429`; real rejections logged in **Live Server Security Events** (clearly separated from Sandbox Simulator).

---

## Slide 16: Honest Limitations & Future Scope
- **Current Limitations (Reported Transparently):**
  - `data.gov.in` AGMARKNET returned upstream `HTTP 429` during live testing (calibrated reference fallback active).
  - Express auth/marketplace store is in-memory on restart (migrate to persistent DB for multi-node production).
  - Offline GPU EfficientNetB0 + Grad-CAM field-photo benchmark and ≥ 5-farmer Telugu field trial remain external post-build tasks.
- **Future Scope:** Scheduled multi-year AGMARKNET warehouse, AP field-photo CNN benchmark, Sentinel-2 NDVI overlays, offline-first PWA, and authorized PMFBY API integration.

---

## Slide 17: Conclusion
- **AgriMarket Intelligence AI** unifies chronological ML/DL price forecasting, uncertainty calibration, explainable shock alerts, Admin-verified direct selling, net-profit math, honest storage guidance, soil-aware crop health screening, PMFBY preparation, optional ESP32 IoT, and active cybersecurity in one Telugu/English platform.
- Every core software module has been built, compiled cleanly, and verified live with honest reporting of measured metrics and external dependencies.

---

## Slide 18: Thank You & Live Q&A
- **Thank You!**
- **Project:** AgriMarket Intelligence AI
- **Student:** S. Pravallika (`23HP1A4432`) · **Guide:** Mrs. G. Durvasi
- **Dept. of CSE (Data Science), Andhra Loyola Institute of Engineering and Technology**
- *Ready for Live Application Demonstration & Viva Questions.*
