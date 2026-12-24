# AgriMarket Intelligence AI

**AI-Powered Crop Price Prediction, Direct Selling, Storage Guidance & Soil-Aware Crop Health Support for Smart Farming**

> **Academic Project**  
> **Student:** S. Pravallika (`23HP1A4432`) — Department of CSE (Data Science)  
> **Institution:** Andhra Loyola Institute of Engineering and Technology  
> **Project Guide:** Mrs. G. Durvasi, Associate Professor, Dept. of CSD  
> **Regional Focus:** Andhra Pradesh (12 Districts · 27 Yards) & Telangana (10 Districts · 22 Yards) — **49 Real Mandi Yards · 14 Commodities · Bilingual (English + తెలుగు)**

---

## 1. Abstract & Motivation

Farmers across Andhra Pradesh and Telangana often make harvesting, storage, and selling decisions with delayed price portals, no visibility into selling costs, heavy intermediary dependence, and fragmented crop-health guidance.

**AgriMarket Intelligence AI** unifies the entire post-cultivation and crop-care journey into a single responsive, bilingual (**English + Telugu**) web platform with voice support:

1. **Short-Term & 5-Year Price Forecasting with Uncertainty Bands** (`7 / 15 / 30-day` horizons, `Q10–Q90` uncertainty intervals, and strict time-ordered walk-forward validation against Naive and ARIMA baselines).
2. **Demand–Supply Signals & Early Price-Shock Detection** (4-quadrant supply–demand index, **Isolation Forest** anomaly/shock detector, and per-sample **SHAP** feature contribution explanations).
3. **Verified Farmer-to-Industry Direct Marketplace & Net-Profit Comparison** (Admin-verified buyers, weighted match scoring, offer-gated contact sharing, and transparent side-by-side profit calculation after commission, transport, loading, market fees, and storage).
4. **Harvesting, Preservation, Nearby Storage & Global Agri-Tech Guidance** (ICAR-aligned harvest signs, store-vs-sell break-even calculator, Haversine-ranked AP/TS cold storages & WDRA warehouses, and global smart-farming practices).
5. **Soil-Aware Leaf Health Screening & Optional ESP32 IoT Monitoring** (Leaf image screening with a **0.70 confidence safety gate** and non-leaf/PDF rejection, bilingual **Soil Health Card OCR** with farmer confirmation, 2-year soil re-test warning, and authenticated ESP32 field telemetry).
6. **PMFBY Crop Insurance Preparation** (Guided bilingual summary with official portal redirect—no scraping or unauthorized portal submission).
7. **Cybersecurity Defense, DPDP Act 2023 Compliance & Automated QA Suite** (Role-based access, Express WAF, background attack detection with auto-lock containment, cryptography lab, and live **T1–T10** test runner).

---

## 2. PPT & Project Report Requirement Coverage Matrix

### A. Functional Requirements (Report Chapter 5.2 — FR1 to FR12)

| ID | Requirement | Priority | Status | Implementation in App |
| :--- | :--- | :--- | :--- | :--- |
| **FR1** | Register & log in with role (`farmer`, `buyer`, `admin`) | Must | Implemented | Firebase Google Auth + Workspace Role Switcher (`src/App.tsx`, `src/components/BuyerMarketplacePanel.tsx`) |
| **FR2** | Show price history & 7-day forecast with uncertainty range | Must | Implemented | 5-Year Series + 7/15/30D Forecast + Q10–Q90 Bands (`src/components/MarketSection.tsx`, `src/components/MlDeepLabPanel.tsx`) |
| **FR3** | Alert on unusual price movement | Must | Implemented | Isolation Forest Price-Shock Detector + Z-Score/IQR Alerts + Custom Price Target Alerts (`src/lib/mlDeepEngine.ts`, `src/components/OverviewSection.tsx`) |
| **FR4** | List produce and receive buyer offers | Must | Implemented | Produce Listing + Weighted Buyer Matching + Offer Send/Accept Flow (`src/components/SellSection.tsx`, `src/components/BuyerMarketplacePanel.tsx`) |
| **FR5** | Verify buyers before showing them as trusted | Must | Implemented | Admin Verification Hub with dated verification stamp & audit log (`src/components/BuyerMarketplacePanel.tsx`) |
| **FR6** | Compare net profit across selling options | Must | Implemented | Direct-to-Industry vs Intermediary Net-Income & Profit Comparator (`src/components/SellSection.tsx`, `src/components/FarmFinancePanel.tsx`) |
| **FR7** | Show nearby storage facilities | Should | Implemented | AP & Telangana Cold Storage, WDRA Warehouse & Solar Cold Room Locator (`src/components/StorageAndTechPanel.tsx`) |
| **FR8** | Screen leaf image and report confidence | Must | Implemented | Structured Leaf Vision Screening with `>= 0.70` confidence gate, timestamp, and non-leaf/PDF rejection (`server.ts`, `src/components/HealthSection.tsx`) |
| **FR9** | Upload soil report, extract and confirm values | Should | Implemented | Gemini Vision Soil Health Card OCR (English/Telugu) + Editable Farmer Confirmation + 2-Year Re-Test Warning (`server.ts`, `src/components/HealthSection.tsx`) |
| **FR10** | Prepare insurance summary and redirect to PMFBY | Should | Implemented | Validated PMFBY Draft Summary + Bilingual Read-Aloud + Official `pmfby.gov.in` Redirect (`src/components/SellSection.tsx`) |
| **FR11** | Telugu and English with voice | Should | Implemented | Full `en`/`te` i18n, Web Speech API TTS (`te-IN` / `en-IN`), Voice Ask (STT), and Gemini Audio Briefs (`src/data/i18n.ts`, `src/lib/liveApi.ts`, `src/components/AiSuperSuitePanel.tsx`) |
| **FR12** | Accept IoT sensor readings | Could | Implemented | Authenticated ESP32 Device Registration, Physical-Limit Validation, Live Sensor Ingestion & Arduino Sketch (`server.ts`, `src/components/IotSensorPanel.tsx`) |

### B. Complete Report Feature Checklist (Report Chapter 29 & PPT Slides 3–14)

| PPT / Report Feature | Chapter | Implemented Module |
| :--- | :---: | :--- |
| **Foreign / Global Agricultural Technologies** (Israel drip/fertigation, Netherlands greenhouse climate, USA precision inputs, Europe Sentinel-2 NDVI, China/Japan drones, Africa solar cold rooms, hermetic bags) | Ch. 13 | `src/components/StorageAndTechPanel.tsx` |
| **Harvesting, Preservation & Store-vs-Sell Gain Formula** | Ch. 14 | `src/data/masterData.ts`, `src/components/HealthSection.tsx`, `src/components/SellSection.tsx` |
| **Direct Farmer-to-Industry Marketplace & Match Score** (`0.4·price + 0.3·distance + 0.2·qty + 0.1·history`) | Ch. 15 | `src/components/BuyerMarketplacePanel.tsx` |
| **Verified Industry & Factory Contacts** (Offer-gated contact unlock, zero fabricated phone numbers) | Ch. 8, 15 | `src/components/BuyerMarketplacePanel.tsx` |
| **Market Price Prediction** (Naive, ARIMA, RF, XGBoost, LightGBM Quantile, LSTM/Bi-GRU/TCN) | Ch. 10, 11 | `src/lib/analyticsEngine.ts`, `src/lib/mlDeepEngine.ts`, `src/components/MlDeepLabPanel.tsx` |
| **Demand & Supply Analysis** (4-Quadrant Supply Index + Seasonal/Festival Proxy) | Ch. 9 | `src/lib/analyticsEngine.ts`, `src/components/MarketSection.tsx` |
| **Nearby Cold Storage & WDRA Warehouses** (Haversine distance, verified date, map link) | Ch. 14 | `src/components/StorageAndTechPanel.tsx` |
| **Net Income & Profit Formula** (`gross - commission - fees - transport - packing - storage - cultivation`) | Ch. 15 | `src/components/SellSection.tsx`, `src/components/FarmFinancePanel.tsx` |
| **PMFBY Crop Insurance Preparation & Official Redirect** (2% Kharif / 1.5% Rabi / 5% Commercial caps) | Ch. 16 | `src/components/SellSection.tsx` |
| **Telugu & English Voice Support** (`SpeechSynthesis` + `SpeechRecognition` + Gemini TTS/Voice) | Ch. 17 | `src/lib/liveApi.ts`, `src/components/AiSuperSuitePanel.tsx`, `src/components/HealthSection.tsx` |
| **Soil Data Collection & Changing Soil Context** (Test date, >730-day re-test warning, last fertilizer, irrigation frequency) | Ch. 12, 27 | `src/components/HealthSection.tsx` |
| **Soil Cause Analysis With & Without IoT** (Soil Health Card OCR + Crop-Range Rule Engine + Optional ESP32 Telemetry) | Ch. 12 | `src/components/HealthSection.tsx`, `src/components/IotSensorPanel.tsx`, `server.ts` |
| **Data Science & PowerBI Analytics** (Descriptive, Diagnostic, Predictive, Prescriptive, Pearson r, Scatter Regression, Cross-Mandi Arbitrage) | Ch. 8, 9 | `src/lib/biAnalytics.ts`, `src/components/BiStudioSection.tsx`, `src/components/ArbitrageMapPanel.tsx` |
| **Explainable AI (SHAP) & Isolation Forest Shock Detection** | Ch. 10.5 | `src/lib/mlDeepEngine.ts`, `src/components/MlDeepLabPanel.tsx` |
| **Full-Stack Web Application & Persistence** (React + TypeScript + Express + Firebase Auth/Firestore) | Ch. 18–20 | `server.ts`, `src/App.tsx`, `src/lib/firestoreRepo.ts`, `firestore.rules` |
| **Cybersecurity, Privacy (DPDP Act 2023) & Runtime Auto-Lock Shield** | Ch. 21 | `server.ts`, `src/lib/cyberDefense.ts`, `src/lib/cryptoLab.ts`, `src/components/SecurityLabSection.tsx`, `src/components/SecurityLockdownOverlay.tsx` |
| **Automated Functional & Security QA Testing (T1–T10 + OWASP PenTest)** | Ch. 22 | `src/components/CyberTestingPanel.tsx` |

---

## 3. Geographic & Commodity Scope

### States, Districts & Mandi Yards (49 Real Yards)
- **Andhra Pradesh (12 Districts · 27 Yards):** Guntur (Guntur Mirchi Yard, Tenali, Narasaraopet), Krishna (Vijayawada Gollapudi, Gudivada), Kurnool (Kurnool, Adoni Cotton, Nandyal), Anantapur (Anantapur, Hindupur, Tadipatri), Annamayya (Madanapalle Tomato, Rayachoti), East Godavari (Rajahmundry, Kakinada), West Godavari (Eluru, Bhimavaram), Nellore (Nellore Grain, Kavali), Visakhapatnam (Anakapalle, Vizag Rythu), Chittoor (Chittoor Mango & Veg, Tirupati), Prakasam (Ongole, Markapur), Srikakulam (Srikakulam, Amadalavalasa).
- **Telangana (10 Districts · 22 Yards):** Warangal (Enumamula, Narsampet), Rangareddy (Bowenpally, Gaddiannaram, Gudimalkapur), Nizamabad (Nizamabad Turmeric, Armoor), Khammam (Khammam Chilli, Madhira), Karimnagar (Karimnagar, Huzurabad), Nalgonda (Suryapet, Miryalaguda Grain, Nalgonda), Mahabubnagar (Mahabubnagar, Badepally), Adilabad (Adilabad Cotton, Boath), Siddipet (Siddipet, Gajwel), Sangareddy (Zaheerabad Pulse, Sangareddy).

### 14 Supported Commodities (with Telugu Labels, Seasons, Soil Ranges & Preservation Rules)
Tomato (టమాటా), Onion (ఉల్లిపాయ), Dry Chilli (ఎండుమిర్చి), Paddy (వరి), Maize (మొక్కజొన్న), Cotton (పత్తి), Turmeric (పసుపు), Red Gram / Tur (కందిపప్పు), Bengal Gram (శనగలు), Groundnut (వేరుశనగ), Black Gram (మినుములు), Green Gram (పెసలు), Jaggery (బెల్లం), Mango (మామిడి).

---

## 4. System Architecture & Live Data Pipeline

```text
Farmer / Industry Buyer / Admin (React 19 + TypeScript + Tailwind + Recharts)
        │
        ├── Firebase Auth & Firestore (Per-User Scoped Subcollections + Security Rules)
        │
        └── Node.js / Express API Proxy (server.ts — Port 3000)
                ├── Open-Meteo Archive & Forecast APIs (Real 5Y Historical & Live 7D Weather)
                ├── data.gov.in AGMARKNET & KCC APIs (Server-side DATA_GOV_API_KEY)
                ├── Gemini AI Proxy (Leaf Safety Gate, Soil Card OCR, Trade Plan, TTS, Voice, SOC)
                ├── ESP32 IoT Ingestion (/api/iot/devices, /api/iot/readings — scrypt + timingSafeEqual)
                └── Security WAF, Sliding-Window Rate Limiter & Boot Integrity Audit
```

### Strict Data Provenance Badges
Every price and weather point carries an explicit provenance tag:
- `MANUAL_USER` — User-logged mandi observations stored in Firestore (highest priority).
- `DATA_GOV_AGMARKNET` — Official live mandi records fetched via server-side `data.gov.in` proxy.
- `OPEN_METEO_LIVE` / `OPEN_METEO_ARCHIVE` — Real district-coordinate rainfall and temperature.
- `REFERENCE_5Y_SERIES` — Deterministic 5-year baseline clearly labeled as reference data (never misrepresented as official AGMARKNET records).

---

## 5. AI, Machine Learning & Deep Learning Models

All forecasting models enforce **strict chronological train/validation splits** using only past lags and rolling statistics to prevent data leakage:

| Model / Engine | Purpose | Evaluation Metrics |
| :--- | :--- | :--- |
| **Naive (Last Price)** | Mandatory honesty baseline every model must beat | MAE, RMSE, sMAPE |
| **AR(4) / ARIMA Baseline** | Classical statistical autoregressive baseline | MAE, RMSE, sMAPE, R² |
| **Random Forest (Bagged Trees)** | Non-linear tabular baseline robust to noisy arrivals | MAE, RMSE, sMAPE, R² |
| **Gradient Boosted Trees (XGBoost-style)** | Primary tabular point forecaster | MAE, RMSE, sMAPE, R² |
| **Quantile / Conformal Forecaster (`Q10 / Q50 / Q90`)** | Uncertainty interval estimation | Empirical **80% (`Q10–Q90`)** & **90% Conformal Coverage %** |
| **Deep Sequence Models (LSTM, Bi-GRU, Dilated TCN, Ridge Meta-Stack)** | Sequence comparison & ensemble stacking | Walk-forward MAE, RMSE, Directional Accuracy |
| **Isolation Forest (`contamination=3%`)** | Unsupervised price-shock anomaly detection & 7D early warning | Anomaly score, shock flags |
| **Local SHAP Attribution** | Per-sample feature contributions (`±₹/quintal`) on latest prediction | Top-3 market drivers |
| **Leaf Vision Screening** | Disease & nutrient-deficiency screening combined with soil + IoT context | Confidence %, **0.70 safety threshold**, non-leaf/PDF rejection |
| **Soil Health Card OCR** | Extracts N, P, K, pH, EC, moisture & test date from English/Telugu cards | Confidence %, farmer confirmation step, `>730d` re-test alert |

---

## 6. Cybersecurity, Privacy & QA Testing (Chapters 21 & 22)

### Built-In Security & Privacy Controls
- **DPDP Act 2023 Bilingual Consent Notice**: Explains minimal data collection in English and Telugu; **zero Aadhaar or bank account details** are collected; users can delete saved records at any time.
- **Per-User Data Isolation**: Firestore security rules enforce strict ownership checks (`request.auth.uid == userId`) across all user subcollections.
- **Server-Side Secret Hygiene**: `GEMINI_API_KEY` and `DATA_GOV_API_KEY` remain strictly on the Express backend.
- **IoT Device Authentication**: Per-device API keys are salted and hashed with Node `crypto.scryptSync` and verified via `crypto.timingSafeEqual`; sensor packets outside physical limits (`moisture 0–100`, `temp -10..70`, `humidity 0–100`, `pH 0–14`) return HTTP `400`.
- **Upload Safety**: `/api/gemini/leaf-screen` strictly rejects non-image MIME types (e.g., `application/pdf` → HTTP `400`).
- **Background Runtime Cyber Shield & Auto-Lock**: Runs a boot audit on app open, monitors inputs/URLs/ledger Merkle integrity, locks the app on detected attacks, and unlocks only after cryptographic resolution.

### Chapter 22 Functional & Security QA Test Matrix (Executable in Security Lab → Testing)

| Test ID | Scenario | Expected & Verified Result |
| :---: | :--- | :--- |
| **T1** | Register with invalid mobile number (`12345`) | Rejected (`400`, `/^[6-9]\d{9}$/` guard) |
| **T2** | Login with wrong password | Generic `401` (`"Wrong phone or password"`, no user enumeration) |
| **T3** | Forecast lookup for unsupported crop (`Saffron`) | Clean unavailable message |
| **T4** | Upload PDF as leaf image (**Live Express API**) | Rejected with HTTP `400` |
| **T5** | Non-leaf photo or confidence `< 0.70` | Triggers `UNCERTAIN` / `NOT_A_SUPPORTED_LEAF` caution |
| **T6** | Soil Health Card dated 3 years ago (`> 730` days) | Re-test overdue warning displayed |
| **T7** | Unverified buyer tries to post crop requirement | Blocked until Admin verification |
| **T8** | ESP32 IoT sensor request with wrong key (**Live Express API**) | Rejected with HTTP `401` |
| **T9** | PMFBY insurance form missing crop area (`0` acres) | Field validation error |
| **T10** | Direct-to-industry profit with `0%` commission (`20 q @ ₹2,100`) | Matches manual table exactly (`Net ₹38,700`, `Profit ₹8,700`) |

---

## 7. Backend REST API Reference (`server.ts`)

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | Server health & API key configuration status |
| `GET /api/weather/archive` | Real 5-year daily temperature & rainfall (Open-Meteo Archive, cached per district) |
| `GET /api/weather/live` | Real-time weather & 7-day forecast (Open-Meteo Forecast) |
| `GET /api/agmarknet` | Server-side proxy for `data.gov.in` AGMARKNET daily mandi prices |
| `GET /api/kcc` | Server-side proxy for `data.gov.in` Kisan Call Centre (KCC) farmer Q&A logs |
| `POST /api/gemini/brief` | Bilingual executive market brief |
| `POST /api/gemini/chat` & `/stream` | Bilingual grounded market chatbot (standard & SSE streaming) |
| `POST /api/gemini/leaf-screen` | Structured leaf screening with `0.70` safety gate & MIME enforcement |
| `POST /api/gemini/soil-ocr` | Bilingual Soil Health Card OCR extraction (JSON) |
| `POST /api/gemini/web-intel` | Live AP/TS agri-market news & policy intelligence |
| `POST /api/gemini/trade-plan` | Structured sell/store/arbitrage trade plan |
| `POST /api/gemini/tts` & `/voice-ask` | Bilingual audio read-aloud & voice Q&A |
| `POST /api/iot/devices` | Provision ESP32 field device credentials (returns key once, stores `scrypt` hash) |
| `POST /api/iot/readings` & `GET /api/iot/readings` | Authenticated ESP32 telemetry ingestion (range-validated) & retrieval |
| `GET /api/security/audit`, `POST /api/security/waf-test`, `/resolve`, `/api/gemini/security-analyze` | Boot audit, live OWASP WAF tester, containment clearance & AI SOC triage |

---

## 8. Project Structure

```text
.
├── server.ts                          # Express API server, Vite middleware, WAF, IoT & Gemini proxies
├── firestore.rules                    # Per-user Firestore security rules
├── firebase-blueprint.json            # Firestore data schema blueprint
├── .env.example                       # Environment variable template (no secrets)
├── src/
│   ├── App.tsx                        # Main shell, AP/TS scope bar, role switcher & DPDP 2023 notice
│   ├── data/
│   │   ├── masterData.ts              # 2 States, 22 Districts, 49 Mandi Yards, 14 Crops (EN + TE)
│   │   └── i18n.ts                    # Complete English + Telugu translation dictionary
│   ├── lib/
│   │   ├── analyticsEngine.ts         # 5Y series, CAGR, holdout MAE/RMSE/sMAPE, 4-quadrant supply–demand
│   │   ├── mlDeepEngine.ts            # Naive, ARIMA, RF, GBDT, Quantile, LSTM/Bi-GRU/TCN, IsoForest, SHAP
│   │   ├── biAnalytics.ts             # Cross-mandi PowerBI KPIs & arbitrage spread calculations
│   │   ├── liveApi.ts                 # Typed client wrappers + bilingual Web Speech TTS helper
│   │   ├── firestoreRepo.ts           # User-scoped Firestore CRUD & real-time subscriptions
│   │   ├── cyberDefense.ts            # Boot audit, OWASP PenTest battery & runtime IDS engine
│   │   └── cryptoLab.ts               # Web Crypto AES-GCM, RSA-OAEP, HMAC-SHA256 & Merkle tools
│   └── components/
│       ├── OverviewSection.tsx        # Today's price, live weather, supply signal & price alerts
│       ├── MarketSection.tsx          # 5Y History, 7/15/30D Forecast, Next-Year Predictor & Data Lab
│       ├── BiStudioSection.tsx        # Executive PowerBI Analytics Studio & Cross-Mandi Arbitrage Map
│       ├── ArbitrageMapPanel.tsx      # Interactive AP/TS mandi price spread & transport map
│       ├── AiLabSection.tsx           # Unified AI Lab container (ML/DL, AI Super-Suite, Chat, KCC)
│       ├── MlDeepLabPanel.tsx         # Model leaderboard, Q10–Q90 chart, Isolation Forest & SHAP waterfall
│       ├── AiSuperSuitePanel.tsx      # Bilingual voice Q&A, audio brief, trade planner & web intel
│       ├── HealthSection.tsx          # Leaf screening (0.70 gate), Soil Card OCR, fertilizer/irrigation context
│       ├── IotSensorPanel.tsx         # ESP32 provisioning, live sensor push, 401 test & Arduino sketch
│       ├── StorageAndTechPanel.tsx    # Nearby AP/TS cold storages, WDRA warehouses & Ch. 13 global tech
│       ├── SellSection.tsx            # Profit comparator, produce listings & PMFBY insurance assist
│       ├── BuyerMarketplacePanel.tsx  # Farmer/Buyer/Admin verified marketplace & weighted match scoring
│       ├── FarmFinancePanel.tsx       # Break-even, store-vs-sell & cultivation cost planner
│       ├── SecurityLabSection.tsx     # Cryptography workbench & security center
│       ├── CyberTestingPanel.tsx      # OWASP 8-vector PenTest, attack simulator & T1–T10 QA runner
│       ├── SecurityLockdownOverlay.tsx# Full-app containment lockdown & 3-step cryptographic recovery
│       ├── GlobalAiChatbot.tsx        # Always-on streaming bilingual market assistant drawer
│       └── QuickCommandModal.tsx      # Ctrl+K quick jump across 49 yards, 14 crops & modules
```

---

## 9. Setup, Configuration & Running Locally

### Prerequisites
- **Node.js 20+** and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set your keys (never commit `.env`):
```env
GEMINI_API_KEY="your_gemini_api_key"
DATA_GOV_API_KEY="your_optional_data_gov_in_api_key"
APP_URL="http://localhost:3000"
```

### 3. Run in Development (Port 3000)
```bash
npm run dev
```

### 4. Type-Check & Production Build
```bash
npm run lint
npm run build
npm start
```

---

## 10. Viva & Demo Walkthrough Order (Report Chapter 27)

Follow this sequence during live demonstrations:
1. **Consent & Language**: Show the bilingual **DPDP Act 2023** consent banner and switch between **English** and **తెలుగు**.
2. **Farmer Overview & Forecast**: Select an AP/TS mandi (e.g., *Guntur Mirchi Yard · Dry Chilli* or *Madanapalle Tomato Yard · Tomato*), view the 5-year history, 7/15/30-day forecast band, and supply–demand signal.
3. **ML, Isolation Forest & SHAP**: Open **AI Lab → ML & Deep Learning** to show the walk-forward leaderboard (Naive, ARIMA, RF, GBDT, LSTM, Ensemble), `Q10–Q90` coverage %, Isolation Forest shock alerts, and local SHAP top-3 feature drivers.
4. **Profit Comparison & Produce Listing**: Open **Sell & Insurance**, compare Direct-to-Industry (`0%` commission) vs Intermediary net profit, and post a produce listing.
5. **Verified Buyer & Admin Flow**: Switch Workspace Role to **Buyer** (attempting to post while unverified is blocked), switch to **Admin** to verify the company with a dated audit stamp, return to **Buyer** to send an offer, and accept as **Farmer** to unlock contact details.
6. **Leaf Screening, Soil OCR & ESP32 IoT**: Open **Crop Health**, test leaf screening (including the `< 0.70` safety gate / PDF rejection), scan or confirm Soil Health Card values, and send a signed ESP32 sensor reading.
7. **Storage, Global Agri-Tech & PMFBY**: Show Haversine-ranked nearby AP/TS cold storages & global smart-farming practices, then validate a PMFBY draft summary with Telugu read-aloud and the official `pmfby.gov.in` redirect.
8. **Security & QA Verification**: Open **Security Lab → Cyber Testing** and run the **T1–T10 QA Suite** plus a live attack containment & recovery demo.

---

## 11. References (PPT Slide 15 & Report Chapter 28)

1. Manogna, R. L., Dharmaji, V., & Sarang, S. (2025). *Enhancing Agricultural Commodity Price Forecasting with Deep Learning*. Scientific Reports, 15:20903.
2. Harish Nayak, G. H., et al. (2024). *Exogenous Variable-Driven Deep Learning Models for Improved Price Forecasting of TOP Crops in India*. Scientific Reports, 14:17203.
3. Paul, R. K., et al. (2022). *Machine Learning Techniques for Forecasting Agricultural Prices: A Case of Brinjal in Odisha, India*. PLOS ONE, 17(7):e0270553.
4. Mohanty, S. P., Hughes, D. P., & Salathé, M. (2016). *Using Deep Learning for Image-Based Plant Disease Detection*. Frontiers in Plant Science, 7:1419.
5. Tran, T.-T., Choi, J.-W., Le, T.-T. H., & Kim, J.-W. (2019). *Deep CNN for Macronutrient Deficiencies in Tomato*. Applied Sciences, 9(8):1601.
6. Jain, S., et al. (2023). *Post-Harvest Handling of Fruit Crops*. International Journal of Environment and Climate Change, 13(11):1990–1999.
7. Public Portals & Standards: AGMARKNET (`agmarknet.gov.in`), Open Government Data Platform (`data.gov.in`), PMFBY (`pmfby.gov.in`), Soil Health Card (`soilhealth.dac.gov.in`), Open-Meteo (`open-meteo.com`).
