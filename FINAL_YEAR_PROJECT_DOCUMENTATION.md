# AGRIMARKET INTELLIGENCE AI
## AI-Powered Crop Price Prediction, Direct Selling, Storage Guidance & Soil-Aware Crop Health Support for Smart Farming

### FINAL YEAR PROJECT DOCUMENTATION (CHAPTERS 1 TO 30)

---

**Submitted in partial fulfillment of the requirements for the award of the degree of**  
**BACHELOR OF TECHNOLOGY IN COMPUTER SCIENCE AND ENGINEERING (DATA SCIENCE)**

- **Student Name:** S. Pravallika  
- **Roll Number:** 23HP1A4432  
- **Branch:** Department of CSE – Data Science  
- **Institution:** Andhra Loyola Institute of Engineering and Technology, Vijayawada, Andhra Pradesh  
- **Under the Guidance of:** Mrs. G. Durvasi, Associate Professor, Department of CSD  
- **Academic Year:** 2026–2027  

---

## TABLE OF CONTENTS

- **Front Matter:** Certificate, Declaration, Acknowledgement
- **Chapter 1:** Abstract
- **Chapter 2:** Introduction
- **Chapter 3:** Literature Survey
- **Chapter 4:** Problem Statement & Objectives
- **Chapter 5:** Feasibility Study & System Requirements (FR1–FR12 & NFRs)
- **Chapter 6:** System Architecture, DFD & Sequence Design
- **Chapter 7:** Project Setup, Folder Structure & Development Workflow
- **Chapter 8:** Data Collection, Provenance & Preprocessing Pipeline
- **Chapter 9:** Exploratory Data Analytics & Demand–Supply Intelligence
- **Chapter 10:** Machine Learning Price Forecasting, Isolation Forest & SHAP
- **Chapter 11:** Deep Learning Models (LSTM, Bi-GRU, TCN & Leaf Screening Safety Gate)
- **Chapter 12:** Soil-Based Cause Analysis, Soil Health Card OCR & ESP32 IoT Integration
- **Chapter 13:** Global Smart-Farming Agricultural Technologies
- **Chapter 14:** Harvesting, Preservation, Store-vs-Sell Gain & Nearby Storage Locator
- **Chapter 15:** Direct Farmer-to-Industry Marketplace & Net-Profit Comparison
- **Chapter 16:** Crop Insurance Assistance (PMFBY)
- **Chapter 17:** Bilingual Interface (English & Telugu) with Voice Assistance
- **Chapter 18:** Database Design & Firestore Security Schema
- **Chapter 19:** Backend Engineering (Node.js & Express API Proxy)
- **Chapter 20:** Frontend Engineering (React 19, TypeScript & Recharts)
- **Chapter 21:** Cybersecurity Architecture, Cryptography & DPDP Act 2023 Privacy
- **Chapter 22:** Software Testing, OWASP PenTesting & T1–T10 Verification Suite
- **Chapter 23:** Deployment, Production Build & Runtime Monitoring
- **Chapter 24:** 16-Week Implementation Plan & Milestone Schedule
- **Chapter 25:** Experimental Evaluation & Results Reporting Framework
- **Chapter 26:** Limitations, Future Scope & Conclusion
- **Chapter 27:** Live Demo Script & Viva Voce Preparation
- **Chapter 28:** References
- **Chapter 29:** PPT & Report Feature Coverage Checklist
- **Chapter 30:** Executive PowerBI Analytics, Cross-Mandi Arbitrage, AI Super-Suite & Auto-Lock Cyber Shield

---

## FRONT MATTER (TEMPLATES FOR BINDING)

### BONAFIDE CERTIFICATE
This is to certify that the project report entitled **"AgriMarket Intelligence AI: AI-Powered Crop Price Prediction, Direct Selling and Crop Health Support for Smart Farming"** is a bonafide record of work carried out by **S. Pravallika (23HP1A4432)** in partial fulfillment of the requirements for the award of the degree of Bachelor of Technology in Computer Science and Engineering (Data Science) at **Andhra Loyola Institute of Engineering and Technology**, under the supervision and guidance of **Mrs. G. Durvasi**, Associate Professor, Department of CSD.

- **Project Guide:** Mrs. G. Durvasi (Associate Professor, Dept. of CSD)
- **Head of Department:** Head, Department of CSE – Data Science
- **External Examiner:** ___________________________

### DECLARATION
I hereby declare that the project work entitled **"AgriMarket Intelligence AI"** submitted to the Department of CSE (Data Science), Andhra Loyola Institute of Engineering and Technology, is an original work carried out by me under the guidance of **Mrs. G. Durvasi**. This work has not been submitted previously to any other university or institution for the award of any degree or diploma.

**Signature of Student:** S. Pravallika (`23HP1A4432`)

### ACKNOWLEDGEMENT
I express my sincere gratitude to my project guide **Mrs. G. Durvasi**, Associate Professor, Department of CSE (Data Science), for her continuous encouragement, technical reviews, and valuable mentorship throughout this project. I thank the Head of Department, faculty members, laboratory staff, and management of **Andhra Loyola Institute of Engineering and Technology** for providing the academic environment and computing facilities necessary to complete this work.

---

# CHAPTER 1: ABSTRACT

Farmers in Andhra Pradesh and Telangana frequently decide what to cultivate, when to harvest, whether to store, and where to sell using delayed and fragmented market information. Sudden price volatility, high post-harvest spoilage, intermediary commission deductions, unverified buyers, and delayed diagnosis of crop diseases directly reduce rural household income.

**AgriMarket Intelligence AI** is a responsive, bilingual (**English and Telugu**) full-stack smart-agriculture platform designed specifically for **22 districts and 49 real agricultural market yards** across **Andhra Pradesh and Telangana**, covering **14 major commodities**. The platform integrates:
- **Short-term (`7 / 15 / 30-day`) and 5-year mandi price forecasting** with calibrated `Q10–Q90` uncertainty bands, benchmarked chronologically against Naive and AR(4)/ARIMA baselines.
- **Demand–supply regime detection**, **Isolation Forest** price-shock early warnings, and per-sample **SHAP** feature attribution explanations.
- **Direct farmer-to-industry marketplace** with Admin buyer verification, weighted buyer match scoring (`0.4·price + 0.3·distance + 0.2·quantity + 0.1·history`), offer-gated contact sharing, and a transparent **net-profit comparator** accounting for commission, transport, loading, market fees, storage, and cultivation costs.
- **Harvesting, preservation, and nearby AP/TS cold-storage & WDRA warehouse discovery**, alongside globally proven small-farm technologies.
- **Soil-aware leaf health screening** incorporating a **0.70 confidence safety gate**, non-leaf/PDF upload rejection, bilingual **Soil Health Card OCR** with farmer verification, 2-year re-test alerts, and optional authenticated **ESP32 IoT** field sensor integration.
- **PMFBY crop insurance preparation** with Telugu/English voice read-aloud and safe redirection to the official `pmfby.gov.in` portal.
- **Enterprise cybersecurity and privacy safeguards**, including **DPDP Act 2023** bilingual consent, Express WAF, background runtime attack containment (auto-lock shield), and an interactive **T1–T10** functional and security test runner.

**Keywords:** Agricultural Price Forecasting, Quantile Regression, Isolation Forest, SHAP Explainability, Deep Learning (LSTM/Bi-GRU/TCN), Leaf Disease Screening, Soil Health Card OCR, ESP32 IoT, Direct Farmer-to-Industry Marketplace, PMFBY, Bilingual Telugu Voice UI, Cybersecurity, DPDP Act 2023.

---

# CHAPTER 2: INTRODUCTION

## 2.1 Background
Agriculture sustains a large percentage of rural livelihoods across Andhra Pradesh and Telangana—two states known nationally for Dry Chilli (Guntur, Khammam), Tomato (Madanapalle), Turmeric (Nizamabad), Cotton (Adoni, Adilabad), Paddy (Krishna, Godavari, Nalgonda), and pulses. Most farmers still market produce through local mandis, commission agents, and middlemen. Daily modal prices fluctuate sharply based on yard arrivals, monsoon rainfall, transport disruptions, and festival demand. Selling on the wrong day or transporting produce to an oversupplied mandi can erase an entire season's profit.

## 2.2 Motivation
Existing agricultural portals primarily report *past* prices in English-heavy tables. Separate websites or manual phone calls are required to estimate transport and commission charges, search for nearby cold storages, verify industry buyers, interpret soil health cards, diagnose leaf stress, or prepare crop insurance applications. Unifying these decisions in a single Telugu-and-English voice-assisted system dramatically lowers decision friction for farmers.

## 2.3 Project Scope

| In Scope (Implemented in AgriMarket AI) | Explicitly Out of Scope (Safety & Regulatory Boundaries) |
| :--- | :--- |
| 49 AP & Telangana mandi yards across 22 districts and 14 crops | Guaranteed future market price or income promises |
| 5-year historical analytics + 7 / 15 / 30-day forecasts with uncertainty ranges | Online payment gateway settlement or truck fleet dispatch |
| Verified buyer directory, match ranking, offer acceptance & contact unlock | Unverified or fabricated buyer phone numbers |
| Leaf screening with `>= 0.70` confidence gate + Soil OCR + optional ESP32 IoT | Certified laboratory pathology diagnosis |
| PMFBY form validation, summary generation & official portal redirect | Scraping, auto-filling, or submitting inside `pmfby.gov.in` |
| Bilingual English + Telugu UI with Web Speech voice support | Large-scale commercial telemetry hardware deployment |

## 2.4 System Users & Roles

| Role | Primary Responsibilities in the Platform |
| :--- | :--- |
| **Farmer** | Inspect price forecasts & shock alerts, compare net profits, list produce, accept verified offers, scan leaf & soil health cards, locate cold storage, prepare PMFBY summary. |
| **Industry Buyer** | Register company details & GST/licence reference, await Admin verification, post crop procurement requirements, send direct offers to farmer listings. |
| **Administrator** | Verify/revoke industry buyers with dated audit stamps, monitor model performance & data provenance, run OWASP & T1–T10 cybersecurity audits. |

---

# CHAPTER 3: LITERATURE SURVEY

| Study & Publication | Methodology & Dataset | Key Reported Findings | Research Gap Addressed by This Project |
| :--- | :--- | :--- | :--- |
| **Manogna, Dharmaji & Sarang** (*Scientific Reports*, 15:20903, 2025) | ARIMA, SVR, XGBoost, MLP, RNN, LSTM, GRU, ESN on AGMARKNET daily prices across 23 commodities | Deep learning outperformed classical ARIMA (Onion RMSE `369.54` vs `1564.62` for ARIMA) | Forecasting only; no direct selling, storage economics, or net-profit comparison. |
| **Harish Nayak et al.** (*Scientific Reports*, 14:17203, 2024) | NBEATSX & TransformerX with exogenous rainfall and temperature for TOP crops | Average RMSE `110.33` (NBEATSX) and `135.33` (TransformerX) | Limited to 3 crops; lacks buyer marketplace and farmer net-income calculator. |
| **Paul et al.** (*PLOS ONE*, 17(7):e0270553, 2022) | GRNN, SVR, Random Forest, GBM vs ARIMA across 17 Odisha brinjal markets | GRNN performed best across markets; RF was competitive in several yards | Single crop and single state; no storage guidance or industry linkage. |
| **Tran et al.** (*Applied Sciences*, 9(8):1601, 2019) | Deep CNNs (Inception-ResNet v2 + ensemble) on 571 tomato leaf images for N, K, Ca deficiency | `87.27%` accuracy (single CNN) and `91%` accuracy (ensemble) | Vision-only; ignores soil pH, NPK lab values, irrigation, and moisture data. |
| **Mohanty, Hughes & Salathé** (*Frontiers in Plant Science*, 7:1419, 2016) | Deep CNN classification on controlled PlantVillage leaf images | Very high lab accuracy, significant drop on unconstrained field photos | Requires confidence gating (`< 0.70` uncertain) and non-leaf rejection for field safety. |
| **Jain et al.** (*Int. J. Env. & Climate Change*, 13(11), 2023) | Post-harvest handling, curing, grading, and cold-chain loss assessment | Proper harvest maturity & cold storage sharply reduce perishable spoilage | Needs integration with short-term price forecasts (`store-vs-sell` gain calculator). |

**Consolidated Research Gap:** Prior academic systems solve price prediction, leaf vision, or post-harvest preservation in isolation. **AgriMarket Intelligence AI** closes this gap by combining multi-model forecasting, explainable shock alerts, net-profit comparison, verified direct selling, storage discovery, and soil-plus-IoT-aware crop health guidance in one Telugu/English platform.

---

# CHAPTER 4: PROBLEM STATEMENT & OBJECTIVES

## 4.1 Disadvantages of Existing Systems

| Limitation in Existing Portals | Direct Negative Impact on the Farmer |
| :--- | :--- |
| **Reactive Price Reporting** | Farmers see mandi prices only after the market has already fallen. |
| **Single Point Price Without Risk Band** | No uncertainty range (`Q10–Q90`) to judge downside price risk. |
| **Gross-Price Focus** | Ignores commission (6–10%), transport, hamali/loading, market fees, and storage loss. |
| **No Early Shock Alerts** | Sudden supply gluts or price crashes catch farmers unprepared. |
| **Intermediary Dependence** | Farmers lack verified direct access to processing mills and industrial buyers. |
| **No Integrated Storage or Crop Care** | Higher post-harvest spoilage and delayed disease/nutrient treatment. |
| **English-Only Complex UI** | Low adoption among regional Telugu-speaking farmers. |

## 4.2 Problem Statement
To design and develop a secure, bilingual (**English and Telugu**) full-stack AI web platform for Andhra Pradesh and Telangana that forecasts short-term and seasonal crop prices with uncertainty bands, detects price shocks with SHAP explanations, compares net profit across direct and intermediary channels, connects farmers with Admin-verified industry buyers, locates nearby storage facilities, screens leaf health combined with soil and optional IoT sensor readings, and assists with PMFBY crop insurance preparation.

## 4.3 Core Objectives
1. Forecast mandi prices for `7 / 15 / 30` days with uncertainty bands and analyze supply–demand regimes.
2. Detect abnormal price shocks early using Isolation Forest and explain key model drivers via SHAP.
3. Provide a verified direct farmer-to-industry marketplace with weighted matching and offer-gated contact sharing.
4. Compute exact net income and profit comparing direct industry sales against traditional mandi intermediaries.
5. Recommend crop-specific harvest signs, preservation methods, store-vs-sell economics, and nearby AP/TS storage facilities.
6. Screen leaf images with a `0.70` safety threshold and correlate findings with Soil Health Card OCR values and optional ESP32 IoT readings.
7. Assist with PMFBY insurance preparation, protect user privacy under DPDP Act 2023, and deliver English + Telugu voice accessibility.

---

# CHAPTER 5: FEASIBILITY STUDY & SYSTEM REQUIREMENTS

## 5.1 Feasibility Analysis
- **Technical Feasibility:** Built entirely on modern open-source web and cloud technologies (React 19, TypeScript, Vite, Node.js, Express, Tailwind CSS, Recharts, Firebase Auth/Firestore, Open-Meteo API, data.gov.in API, Gemini API, and standard ESP32/DHT11 hardware).
- **Economic Feasibility:** Uses free-tier weather/open-government APIs and lightweight browser/server computation; optional field IoT kit (ESP32 + DHT11 + capacitive moisture probe) costs under ₹1,500 per prototype node.
- **Operational Feasibility:** Clean mobile-first layout, Telugu + English UI, voice read-aloud (`te-IN`), and role-based workflows suit farmers, buyers, and administrators alike.
- **Schedule Feasibility:** Structured across a 16-week engineering schedule (Chapter 24).
- **Legal & Ethical Feasibility:** Displays a bilingual DPDP Act 2023 consent notice, collects zero Aadhaar/bank numbers, tags all data provenance honestly, and never automates or scrapes government portals (PMFBY).

## 5.2 Functional Requirements (FR1–FR12)

| ID | Functional Requirement | Priority |
| :--- | :--- | :--- |
| **FR1** | Role-based access and authentication (`farmer`, `buyer`, `admin`) | Must |
| **FR2** | 5-year historical price view and 7/15/30-day forecast with uncertainty band | Must |
| **FR3** | Early warning alerts on unusual price movements and shocks | Must |
| **FR4** | Produce listing creation and industry buyer offer workflow | Must |
| **FR5** | Admin verification of industry buyers with dated audit stamp | Must |
| **FR6** | Side-by-side net income and profit comparison across selling options | Must |
| **FR7** | Nearby cold storage, warehouse, and solar cold room discovery | Should |
| **FR8** | Leaf image screening reporting label, confidence, date, and `0.70` safety gate | Must |
| **FR9** | Soil Health Card photo upload, OCR extraction, and farmer confirmation | Should |
| **FR10** | PMFBY insurance form validation, summary, and official portal redirect | Should |
| **FR11** | Telugu and English bilingual UI with voice read-aloud and speech input | Should |
| **FR12** | Authenticated ESP32 IoT field sensor reading ingestion and advisory | Could |

## 5.3 Non-Functional Requirements (NFRs)
- **Performance:** Responsive SPA navigation (`< 3s` initial render on 4G); leaf screening completes within `10s`.
- **Transparency & Honesty:** Every AI output displays its date/timestamp, confidence score, and explicit data provenance badge.
- **Security:** API keys remain strictly server-side; device keys are hashed with `scrypt` and compared in constant time; strict per-user Firestore ownership rules.
- **Accessibility & Responsiveness:** Full mobile bottom-bar and desktop sidebar layout supporting English and Telugu fonts cleanly.

---

# CHAPTER 6: SYSTEM ARCHITECTURE, DFD & SEQUENCE DESIGN

## 6.1 High-Level System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                Farmer / Industry Buyer / Admin (Browser)                │
│         React 19 + TypeScript + Tailwind CSS + Recharts + Voice         │
└──────────────────────────┬─────────────────────────┬────────────────────┘
                           │ HTTPS (Firebase SDK)    │ HTTPS (/api/* JSON)
                           ▼                         ▼
             ┌──────────────────────────┐  ┌──────────────────────────────┐
             │ Firebase Auth & Firestore│  │   Node.js / Express Server   │
             │  (Per-User Scoped Docs   │  │     (server.ts · Port 3000)  │
             │   & Security Rules)      │  │  • WAF & Rate Limiter        │
             └──────────────────────────┘  │  • Security Headers          │
                                           └──────┬──────────┬────────────┘
                     ┌────────────────────────────┘          │
                     ▼                                       ▼
     ┌───────────────────────────────┐      ┌──────────────────────────────┐
     │   External & AI Data Proxies  │      │     ESP32 IoT Field Node     │
     │ • Open-Meteo Archive & Live   │      │  POST /api/iot/readings      │
     │ • data.gov.in AGMARKNET & KCC │      │  Headers: x-device-id,       │
     │ • Gemini Vision/OCR/TTS/Chat  │      │           x-device-key       │
     └───────────────────────────────┘      └──────────────────────────────┘
```

**Core Architectural Principle:** The browser never holds `GEMINI_API_KEY` or `DATA_GOV_API_KEY`. All AI inference, OCR, live open-government data fetches, and IoT authentications flow through the Express backend.

## 6.2 Level-1 Data Flow Diagram (DFD)
1. **Market Forecasting Flow:** `[Open-Meteo + AGMARKNET + Manual Logs] → (1. Ingest & Provenance Merge) → [Daily Time Series] → (2. ML/DL + Isolation Forest + SHAP) → [Farmer Dashboard]`
2. **Marketplace Flow:** `[Farmer Produce Listing] → (3. Weighted Match Engine) ← [Admin-Verified Buyer Requirement] → (4. Offer Send & Accept) → [Contact Details Unlocked]`
3. **Crop Health Flow:** `[Leaf Photo] → (5. MIME Check & Vision Screening >= 0.70 Gate) → (6. Combine with Soil Card OCR + ESP32 IoT) → [Probable Causes & IPM Advice]`
4. **Insurance Assist Flow:** `[Farmer & Crop Details] → (7. Validation & Premium Cap Calculation) → [Prepared Bilingual Summary] → [Official pmfby.gov.in Redirect]`

## 6.3 Sequence Flow: Price Forecast Request
1. Farmer selects **State** (`Andhra Pradesh` / `Telangana`), **District**, **Mandi Yard**, and **Commodity**.
2. React requests cached 5-year historical weather (`GET /api/weather/archive`) and live 7-day forecast (`GET /api/weather/live`) from Express, and optionally syncs live AGMARKNET quotes (`GET /api/agmarknet`).
3. Client merges provenance layers (`MANUAL_USER > DATA_GOV_AGMARKNET > REFERENCE_5Y_SERIES`) and runs chronological walk-forward ML/DL models (`Naive`, `ARIMA`, `Random Forest`, `GBDT`, `Quantile Q10–Q90`, `LSTM/Bi-GRU/TCN`, `Isolation Forest`, and `Local SHAP`).
4. Recharts renders historical prices, forecast trajectories, uncertainty bands, supply–demand signals, and shock warnings.

---

# CHAPTER 7: PROJECT SETUP, FOLDER STRUCTURE & DEVELOPMENT WORKFLOW

## 7.1 Workspace Folder Structure

```text
agrimarket-ai/
├── server.ts                      # Express server, API routes, WAF, IoT & Gemini proxies
├── index.html                     # HTML entry with synced title/meta
├── package.json                   # Dependencies and npm scripts
├── vite.config.ts                 # Vite + React + Tailwind v4 configuration
├── firestore.rules                # Per-user Firestore access control rules
├── firebase-blueprint.json        # Document schema blueprint
├── .env.example                   # Environment variable template
├── README.md                      # Comprehensive project guide
└── src/
    ├── App.tsx                    # App shell, AP/TS selector, role switcher, DPDP notice
    ├── data/
    │   ├── masterData.ts          # 2 States, 22 Districts, 49 Yards, 14 Crops (EN + TE)
    │   └── i18n.ts                # Bilingual English & Telugu strings
    ├── lib/
    │   ├── analyticsEngine.ts     # 5Y analysis, CAGR, Holt forecast, Data Science Lab
    │   ├── mlDeepEngine.ts        # 8-model ML/DL engine, Isolation Forest & SHAP
    │   ├── biAnalytics.ts         # Cross-mandi BI aggregations & arbitrage calculations
    │   ├── liveApi.ts             # Typed API clients & bilingual SpeechSynthesis helper
    │   ├── firestoreRepo.ts       # Firestore CRUD & realtime subscriptions
    │   ├── cyberDefense.ts        # Boot audit, OWASP PenTest & IDS engine
    │   └── cryptoLab.ts           # AES-GCM, RSA-OAEP, HMAC-SHA256 & Merkle tools
    └── components/                # 19 modular React components (Market, BI, AI Lab, Health, Sell, Security)
```

## 7.2 Environment Configuration (`.env.example`)
- `GEMINI_API_KEY`: Server-side key for Gemini Vision, Soil OCR, Chat, Trade Plan, TTS, and AI SOC.
- `DATA_GOV_API_KEY`: Optional server-side key for `data.gov.in` AGMARKNET & Kisan Call Centre APIs.
- `APP_URL`: Deployment base URL.

## 7.3 Build & Verification Commands
- `npm install` — Install project dependencies.
- `npm run dev` — Run full-stack Express + Vite dev server on port `3000`.
- `npm run lint` — Run TypeScript type check (`tsc --noEmit`).
- `npm run build` — Compile optimized production bundle (`dist/`).
- `npm start` — Start production Express server.

---

# CHAPTER 8: DATA COLLECTION, PROVENANCE & PREPROCESSING PIPELINE

## 8.1 Multi-Source Data Inventory

| Data Domain | Source | Key Fields | Provenance Tag |
| :--- | :--- | :--- | :--- |
| **Mandi Prices** | `data.gov.in` AGMARKNET (`9ef84268-d588-465a-a308-a864a43d0070`) | Date, state, district, market, commodity, min/max/modal price | `DATA_GOV_AGMARKNET` |
| **Kisan Q&A** | `data.gov.in` Kisan Call Centre (`cef25fe2-9231-4128-8aec-2c948fedd43f`) | State, district, crop, query text, KCC officer answer | `DATA_GOV_KCC` |
| **5Y Historical Weather** | Open-Meteo Archive API (`archive-api.open-meteo.com`) | Daily mean temp (`°C`), daily precipitation (`mm`) by district lat/lng | `OPEN_METEO_ARCHIVE` |
| **Live 7D Weather** | Open-Meteo Forecast API (`api.open-meteo.com`) | Current temp, humidity, wind, rain, 7-day forecast | `OPEN_METEO_LIVE` |
| **Farmer Price Logs** | Authenticated user Firestore observations | Custom observed yard modal price & arrival tonnes | `MANUAL_USER` |
| **5Y Reference Baseline** | Deterministic regional seasonal series (`2021-01-01` to today) | Daily modal price & arrivals when live AGMARKNET history is sparse | `REFERENCE_5Y_SERIES` |
| **Soil Data** | Farmer Soil Health Card photo (OCR) or manual lab values | N, P, K (`kg/ha`), pH, EC, moisture (`%`), test date | `FARMER_CONFIRMED` |
| **Storage Facilities** | Curated AP & Telangana cold storage, APMC & WDRA directory | Name, type, district, coordinates, capacity, verified date | `DIRECTORY_VERIFIED` |

## 8.2 Data Cleaning & Integrity Rules
1. **Standardized Units:** All commodity prices are normalized to **Rupees per Quintal (`₹/q`)** and arrivals to **Metric Tonnes (`MT`)**.
2. **State/Casing Normalization:** AGMARKNET queries try `filters[state.keyword]` with fallback to `filters[state]`; KCC queries fall back cleanly across `UPPERCASE`, `Title Case`, and `lowercase` without invalid date-range strings.
3. **Zero/Invalid Price Rejection:** Non-positive or malformed price values are discarded before overlay merge.
4. **Priority Overlay Hierarchy:** `MANUAL_USER` overrides `DATA_GOV_AGMARKNET`, which overrides `REFERENCE_5Y_SERIES`, ensuring full auditability.
5. **No Fake Shock Deletion:** Real seasonal spikes and market crashes are preserved so Isolation Forest and holdout evaluations reflect realistic AP/TS price volatility.

---

# CHAPTER 9: EXPLORATORY DATA ANALYTICS & DEMAND–SUPPLY INTELLIGENCE

## 9.1 Four Levels of Analytics Implemented

| Analytics Level | Core Farmer Question | Implementation in AgriMarket AI |
| :--- | :--- | :--- |
| **Descriptive** | *What happened?* | 5-year yearly average/min/max prices, 5Y CAGR, best/lowest selling months, descriptive stats (mean, median, std dev, CV%, IQR, skewness). |
| **Diagnostic** | *Why did it happen?* | Pearson `r` correlations and scatter regressions (Price vs Arrivals, Rainfall, Temperature), plus local SHAP drivers. |
| **Predictive** | *What may happen next?* | 7/15/30-day forecasts with `Q10–Q90` bands, Year-5 holdout validation, and 12-month seasonal outlook. |
| **Prescriptive** | *What should I do?* | Next-Year Crop Predictor (ranking all 14 crops by CAGR, upside, stability & predictability), Direct vs Intermediary profit comparator, and Store-vs-Sell advisor. |

## 9.2 Demand–Supply Four-Quadrant Signal Engine
Because true retail demand is rarely recorded at mandis, market arrivals serve as a direct supply indicator while price momentum acts as an estimated demand proxy:

$$\text{Supply Index} = \frac{\text{Last 7-Day Average Arrivals}}{\text{Historical Same-Period Average Arrivals}}$$

| Arrivals vs Normal | Price Trend | Farmer Action Signal |
| :--- | :--- | :--- |
| **High** (`> 1.15–1.20`) | **Falling** | **Oversupply:** Consider short-term storage, grading, or direct industry buyer. |
| **Low** (`< 0.80–0.85`) | **Rising** | **Tight Supply:** Favorable window to compare immediate selling across yards. |
| **High** | **Rising** | **Strong Demand:** Healthy absorption despite high arrivals. |
| **Low** | **Falling** | **Weak Demand:** Check neighboring districts via Cross-Mandi Arbitrage Map. |

---

# CHAPTER 10: MACHINE LEARNING PRICE FORECASTING, ISOLATION FOREST & SHAP

## 10.1 Leakage-Free Feature Engineering
All tabular features are computed strictly from values known on or before forecast day `t`:
- **Price Lags:** `lag_0`, `lag_1`, `lag_3`, `lag_7`, `lag_14`, `lag_28`
- **Rolling Means & Volatility:** `mean_7`, `mean_14`, `mean_30`, `std_7`, `std_14`, `std_30`
- **Exogenous Supply & Weather Drivers:** `arrivals_7` (7-day mean arrivals), `rain_7` (7-day cumulative rainfall), temperature trend
- **Calendar & Cyclical Features:** `month` (`sin/cos` encoding), day-of-week (`dow`)

## 10.2 Multi-Model Forecasting Leaderboard & Chronological Validation
Time series are **never randomly shuffled**. Models train on historical chronological windows and are evaluated out-of-sample on the holdout test window using **MAE (`₹/q`)**, **RMSE (`₹/q`)**, **sMAPE (`%`)**, **R²**, **Directional Accuracy (`%`)**, and **Interval Coverage (`%`)**:
1. **Naive Baseline (Last Traded Price):** Mandatory benchmark every model must beat.
2. **AR(4) / ARIMA Statistical Baseline:** Captures autoregressive linear persistence.
3. **Random Forest (Bagged Decision Trees):** Non-linear tabular ensemble robust to arrival noise.
4. **Gradient Boosted Decision Trees (XGBoost-style):** High-accuracy residual-boosted tabular predictor.
5. **Quantile / Conformal Forecaster (`Q10 / Q50 / Q90`):** Produces lower, median, and upper price bounds with measured empirical **80% (`Q10–Q90`)** and **90% Conformal Coverage**.

## 10.3 Isolation Forest Price-Shock Detection & Early Warning
A 48-tree unsupervised **Isolation Forest** (`contamination = 3%`) operates over `[price, arrivals_7, rain_7, 1-day return, 7-day return]`. Samples with shorter average isolation path lengths receive higher anomaly scores (`0.0–1.0`). To provide actionable **early warning**, the system also raises a forward shock alert whenever the 7-day ensemble forecast diverges sharply from today's price.

## 10.4 Explainable AI — Local SHAP Feature Attribution
For the latest forecast, **per-sample SHAP occlusion attribution** measures how each feature (`Price Lag-1`, `7D Rolling Mean`, `7D Arrivals`, `7D Rainfall`, `Seasonality`, `Volatility`) shifts the predicted price in `±₹/quintal` relative to baseline. The UI renders a waterfall bar chart and highlights the **Top 3 market drivers**, clearly noting that SHAP explains model influence rather than proving market causation.

---

# CHAPTER 11: DEEP LEARNING MODELS & LEAF SCREENING SAFETY GATE

## 11.1 Sequence Deep Learning Models for Price Forecasting
Alongside tabular ML models, the ML & Deep Learning Lab evaluates sequence architectures trained on rolling 30-day temporal windows with training-only feature scaling:
- **Stacked LSTM Sequence Forecaster** (captures long-range harvest-to-market price momentum)
- **Bidirectional GRU (Bi-GRU) Network** (learns multi-scale return dynamics)
- **Dilated Temporal Convolutional Network (TCN)** (captures seasonal lag patterns efficiently)
- **Ridge Meta-Learner Stacked Ensemble** (combines top ML + DL models via cross-validated weights)

Deep learning models are compared head-to-head against GBDT/XGBoost, Random Forest, ARIMA, and Naive baselines on the same walk-forward test window so farmers always see measured performance rather than unverified claims.

## 11.2 Leaf Disease & Nutrient Deficiency Screening with Safety Gate
To address field-photo domain shift identified in Mohanty et al. (2016) and safety requirements in Report Chapter 11.3:
1. **Strict File Type Filtering:** `/api/gemini/leaf-screen` rejects non-image uploads (such as `.pdf` files) with **HTTP 400** (`JPG/PNG/WebP only`).
2. **Structured JSON Vision Output:** Returns `isSupportedLeaf`, `category` (`DISEASE`, `NUTRIENT_DEFICIENCY`, `HEALTHY`, `UNCERTAIN`, `NOT_A_SUPPORTED_LEAF`), `primaryLabel`, `confidencePct`, `visualObservations`, `soilLinkageCauses[]`, `ipmSteps[]`, `officerAdvice`, and `screenedAt` timestamp.
3. **0.70 Confidence Safety Gate:** Whenever `confidencePct < 70` OR `isSupportedLeaf === false`, the server automatically flags `uncertainGateTriggered = true` and displays an amber safety warning: *"Not sure: retake a clearer close-up photo of a single leaf in daylight, or consult your Mandal Agriculture Officer / KVK."*
4. **Non-Leaf Rejection:** Prevents softmax-style false disease labels on non-leaf photos (e.g., soil, tractors, documents).

---

# CHAPTER 12: SOIL-BASED CAUSE ANALYSIS, SOIL HEALTH CARD OCR & ESP32 IOT INTEGRATION

## 12.1 Combining Leaf Vision with Changing Soil Context
Yellowing or spotting on a leaf rarely has a single cause. For example, yellow tomato leaves could stem from low soil nitrogen, extreme moisture stress, or unsuitable pH blocking nutrient uptake. Soil changes after fertilizer application, heavy rainfall leaching, and crop uptake. Therefore:
- Lab reports are explicitly treated as **reference snapshots**, never permanent truths.
- The system captures the **Soil Test Date** and triggers an automatic **Re-Test Overdue Warning** whenever the report is older than **2 years (`> 730 days`)**.
- Farmers also record **Last Fertilizer Application Date** and **Irrigation Frequency** so combined leaf + soil guidance reflects current field conditions.

## 12.2 Bilingual Soil Health Card OCR Workflow (Without IoT)
1. Farmer uploads a photo of their English or Telugu **Soil Health Card** or lab report.
2. `POST /api/gemini/soil-ocr` extracts `Nitrogen (N)`, `Phosphorus (P)`, `Potassium (K)`, `pH`, `EC (dS/m)`, `Moisture (%)`, and `Test Date` with an OCR confidence score.
3. All extracted values populate editable form inputs with a mandatory **Farmer Confirmation Banner** so the farmer verifies or corrects numbers before saving to Firestore.
4. The rule engine compares confirmed values against ICAR-aligned crop-specific target ranges for all 14 crops and flags out-of-range deficiencies/excesses.

## 12.3 Optional ESP32 Field IoT Integration (With IoT)

| Hardware Component | Function | Field Calibration Note |
| :--- | :--- | :--- |
| **ESP32 DevKit** | Microcontroller with built-in Wi-Fi | Sends HTTPS JSON packets every 15 minutes |
| **DHT11 Sensor** | Air temperature (`°C`) & relative humidity (`%`) | Measures ambient canopy air, not soil temp |
| **Capacitive Soil Moisture Sensor** | Soil water status (`0–100%`) | Calibrate dry (`~3000`) & wet (`~1300`) ADC limits |
| **Analog pH Probe + Board (Optional)** | Soil-water pH (`0–14`) | Calibrate with pH 7 & pH 4 buffers; not for permanent burial |

**Authenticated Ingestion Pipeline (`server.ts` & `IotSensorPanel.tsx`):**
- `POST /api/iot/devices` generates a 24-hex `deviceId` and secret `deviceKey`, returning the raw key once while storing only its salted `crypto.scryptSync` hash.
- `POST /api/iot/readings` validates `x-device-id` and `x-device-key` using `crypto.timingSafeEqual` (returning **HTTP 401** on invalid keys) and enforces physical bounds (`moisture 0–100`, `temp -10..70`, `humidity 0–100`, `pH 0–14` → **HTTP 400** on impossible values).
- The UI provides a copyable Arduino ESP32 sketch, live reading push test, and a one-click **Test Wrong Key (401)** security check.

---

# CHAPTER 13: GLOBAL SMART-FARMING AGRICULTURAL TECHNOLOGIES

To connect local AP/Telangana smallholders with proven international innovations (Report Chapter 13), `StorageAndTechPanel.tsx` maps 7 global agricultural practices directly to the farmer's selected commodity:

| Technology | Widely Associated With | Practical Application in AgriMarket AI |
| :--- | :--- | :--- |
| **Drip Irrigation & Fertigation** | Israel | Moisture-threshold irrigation & fertigation guidance (especially Chilli, Tomato, Mango, Cotton) |
| **Greenhouse / Polyhouse Climate Control** | Netherlands | Demonstrated via optional ESP32 air temp/humidity/moisture monitoring node |
| **Precision Farming & Variable-Rate Inputs** | USA | Field-wise Soil Health Card records & crop-specific NPK/pH target matching |
| **Solar-Powered Cold Rooms** | Nigeria & Sub-Saharan Africa | Featured as off-grid rural cooling option for perishables (Tomato, Mango) |
| **Hermetic Storage Bags (PICS/SuperGrain)** | Africa & Asia | Recommended chemical-free weevil control for Paddy, Maize, Red/Bengal/Black/Green Gram |
| **Satellite Crop Monitoring (NDVI)** | Europe (Sentinel-2) | Documented as future precision remote-sensing module |
| **Agricultural Spraying & Mapping Drones** | China, Japan | Documented as future scope with DGCA-licensed operators |

---

# CHAPTER 14: HARVESTING, PRESERVATION, STORE-VS-SELL GAIN & NEARBY STORAGE LOCATOR

## 14.1 Crop-Specific Harvesting & Preservation Guidance
Every one of the 14 commodities in `src/data/masterData.ts` includes bilingual harvest maturity indicators and preservation practices (e.g., *Paddy*: harvest when most grains are straw-colored, dry to 12–14% moisture; *Maize*: dry husk & hard grain, store at ~12% in hermetic bags; *Onion*: neck fall, cure in shade with ventilation; *Tomato*: mature-green to breaker stage for transport, crates at 12–15°C; *Dry Chilli*: fully red pods dried to ~10% moisture, cold storage for long holding).

## 14.2 Store-vs-Sell Break-Even Formula

$$\text{Gain from Storing} = (\text{Expected Later Price} \times \text{Remaining Quantity}) - (\text{Today's Price} \times \text{Today's Quantity}) - \text{Storage Cost} - \text{Extra Transport}$$

Remaining quantity accounts for expected moisture shrinkage and spoilage. Because short-term price models target 7–15 days, the system cautions farmers against using short-horizon forecasts for multi-month speculative storage.

## 14.3 Nearby AP & Telangana Storage Facility Locator
`StorageAndTechPanel.tsx` maintains a curated directory of 12 real regional cold storages, WDRA-registered warehouses, APMC godowns, and solar cold-room hubs across AP and Telangana (Guntur, Vijayawada, Madanapalle, Kurnool, Rajahmundry, Anakapalle, Warangal, Hyderabad/Bowenpally, Nizamabad, Khammam, Suryapet, Adilabad). Facilities are dynamically ranked by **Haversine road distance (km)** from the active district, filtered by facility type, tagged with last-verified dates, and linked directly to OpenStreetMap for directions.

---

# CHAPTER 15: DIRECT FARMER-TO-INDUSTRY MARKETPLACE & NET-PROFIT COMPARISON

## 15.1 End-to-End Direct Selling Workflow (`BuyerMarketplacePanel.tsx`)
1. **Industry Buyer Registration:** Companies register with organization name, GST/APMC licence reference, district, and contact person.
2. **Admin Verification Gate:** Only Administrators can mark a buyer `VERIFIED` (recording verification date and writing an audit entry). **Unverified buyers are blocked from posting requirements** (Test Case T7).
3. **Requirement Posting & Farmer Listing:** Verified buyers post crop, target quantity, quality grade, and offered price (`₹/q`). Farmers list available harvest lots.
4. **Weighted Buyer Match Scoring:** Verified buyers are ranked for the active crop and district using the exact report formula:

$$\text{Match Score} = 0.4 \times S_{\text{price}} + 0.3 \times S_{\text{distance}} + 0.2 \times S_{\text{quantity}} + 0.1 \times S_{\text{history}}$$

   where each sub-score is scaled to `[0, 1]`.
5. **Offer-Gated Contact Unlock:** Buyer phone/email contacts remain masked until the farmer explicitly accepts an offer; delivery and payment milestones can then be tracked.

## 15.2 Side-by-Side Net Income & Profit Comparison Formula

$$\text{Net Income} = (\text{Price/Quintal} \times \text{Accepted Qty}) - \text{Commission} - \text{Market Fees} - \text{Transport} - \text{Packing \& Loading} - \text{Storage}$$

$$\text{Net Profit} = \text{Net Income} - \text{Cultivation Cost}$$

**Verification Benchmark (20 Quintals · Cultivation Cost ₹30,000):**

| Cost / Revenue Line Item | Through Intermediary (`₹`) | Direct to Industry (`₹`) |
| :--- | :---: | :---: |
| Price per Quintal | `₹2,000` | `₹2,100` |
| Gross Revenue | `₹40,000` | `₹42,000` |
| Commission (`6%` vs `0%`) | `₹2,400` | `₹0` |
| Transport | `₹1,000` | `₹2,500` |
| Loading & Packing | `₹600` | `₹800` |
| **Net Income** | **`₹36,000`** | **`₹38,700`** |
| **Final Profit** | **`₹6,000`** | **`₹8,700`** (`+₹2,700` gain) |

Because distant factory transport or quality rejection can sometimes flip the advantage, the calculator displays both channels transparently side-by-side.

---

# CHAPTER 16: CROP INSURANCE ASSISTANCE (PMFBY)

## 16.1 Method 1: Ethical Preparation & Official Portal Redirect (Implemented)
1. Farmer selects crop, season (`Kharif` / `Rabi` / `Commercial-Horticultural`), district, and cultivated area (`acres`, strictly validated `> 0` — Test Case T9).
2. The system calculates indicative farmer premium share using official **PMFBY caps**:
   - **Kharif food & oilseed crops:** capped at **2.0%** of sum insured
   - **Rabi food & oilseed crops:** capped at **1.5%** of sum insured
   - **Annual commercial & horticultural crops:** capped at **5.0%** of sum insured
3. A bilingual summary is generated (with a one-click **Telugu / English Voice Read-Aloud** button) and saved to Firestore as a draft.
4. The UI explicitly states: **"Your details are prepared. The application is not yet submitted. Proceed to the Official PMFBY Portal."**
5. Clicking **Proceed to Official PMFBY Portal** opens `https://pmfby.gov.in/`.

## 16.2 Method 2: Official API Integration (Future Scope)
Direct backend claim/application submission requires formal government authorization under PMFBY guidelines. This project strictly refuses unofficial web scraping or automated form injection.

---

# CHAPTER 17: BILINGUAL INTERFACE (ENGLISH & TELUGU) WITH VOICE ASSISTANCE

1. **Complete Translation Dictionary (`src/data/i18n.ts` & `src/data/masterData.ts`):** All navigation labels, 22 district names, 14 commodity names, analytics headings, advisories, consent notices, and alerts switch instantaneously between **English (`en`)** and **తెలుగు (`te`)**.
2. **Client-Side Bilingual Voice Read-Aloud (`speakBilingual` in `src/lib/liveApi.ts`):** Uses the browser `SpeechSynthesis` API (`te-IN` for Telugu, `en-IN` for English) across Leaf Screening results, PMFBY Insurance Summaries, and Market Briefs.
3. **Speech Recognition & Gemini Audio Briefs (`AiSuperSuitePanel.tsx`):** Supports hands-free Telugu/English voice queries (`SpeechRecognition` / `/api/gemini/voice-ask`) and Gemini-generated audio market briefings (`/api/gemini/tts`), with graceful keyboard fallback when a browser lacks Telugu speech engines.

---

# CHAPTER 18: DATABASE DESIGN & FIRESTORE SECURITY SCHEMA

While the academic reference design outlines a document store (MongoDB collections), this production deployment implements the same document-oriented data model on **Firebase Cloud Firestore** with real-time listeners and zero-trust security rules (`firestore.rules` & `firebase-blueprint.json`):

| Collection Path | Key Document Fields | Access Rule |
| :--- | :--- | :--- |
| `users/{uid}` | `displayName`, `email`, `lang` (`en`/`te`), `updatedAt` | `request.auth.uid == uid` |
| `users/{uid}/marketObservations/{id}` | `state`, `district`, `mandi`, `commodityId`, `modalPrice`, `arrivalsTonnes`, `date` | Owner read/write/delete |
| `users/{uid}/listings/{id}` | `crop`, `mandi`, `quantityQuintals`, `expectedPriceRsQ`, `status` (`open`/`sold`/`closed`) | Owner read/write/delete |
| `users/{uid}/soilReports/{id}` | `nitrogen`, `phosphorus`, `potassium`, `ph`, `ec`, `moisture`, `testDate`, `lastFertilizer`, `irrigationFreq` | Owner read/write/delete |
| `users/{uid}/insuranceDrafts/{id}` | `crop`, `season`, `district`, `areaAcres`, `sumInsured`, `estimatedPremium`, `status` | Owner read/write/delete |
| `users/{uid}/alerts/{id}` | `mandi`, `commodityId`, `direction` (`above`/`below`), `targetPriceRsQ`, `dismissed` | Owner read/write/delete |

**Security Enforcement:** Every read, create, update, and delete validates `request.auth != null && request.auth.uid == uid`, preventing cross-user IDOR access.

---

# CHAPTER 19: BACKEND ENGINEERING (NODE.JS & EXPRESS API PROXY)

The backend (`server.ts`) runs Express 4 on port `3000`, mounting Vite middleware in development and serving static `dist/` assets in production.

| Endpoint Group | Routes | Security & Validation Controls |
| :--- | :--- | :--- |
| **Health & Weather** | `GET /api/health`, `/api/weather/archive`, `/api/weather/live` | District coordinate allow-list, in-memory archive caching |
| **Open Gov Data** | `GET /api/agmarknet`, `/api/kcc` | Server-side `DATA_GOV_API_KEY`, casing/filter fallbacks |
| **Gemini AI Suite** | `POST /api/gemini/brief`, `/chat`, `/chat/stream`, `/web-intel`, `/trade-plan`, `/tts`, `/voice-ask` | Server-side `GEMINI_API_KEY`, payload size bounds, structured JSON schemas |
| **Crop Health AI** | `POST /api/gemini/leaf-screen`, `/api/gemini/soil-ocr` | Strict image MIME whitelist (PDF → HTTP `400`), `0.70` confidence gate |
| **ESP32 IoT** | `POST /api/iot/devices`, `POST /api/iot/readings`, `GET /api/iot/readings` | Salted `scrypt` key hashes, `timingSafeEqual` (`401`), physical range checks (`400`) |
| **Cyber Defense** | `GET /api/security/audit`, `POST /api/security/waf-test`, `/resolve`, `/api/gemini/security-analyze` | 8 OWASP WAF rules, sliding-window HTTP `429` rate limiter, security headers |

---

# CHAPTER 20: FRONTEND ENGINEERING (REACT 19, TYPESCRIPT & RECHARTS)

- **Framework & Styling:** React 19, TypeScript, Tailwind CSS v4, Lucide icons, Motion animations, and Recharts (`ComposedChart`, `AreaChart`, `BarChart`, `ScatterChart`, `LineChart`).
- **Seven Focused Workspace Modules:**
  1. **Overview:** Live price KPIs, Open-Meteo weather, supply–demand quadrant, and Firestore price alerts.
  2. **Market Intelligence:** 5-Year Analysis, Short-Term Forecast (`7/15/30D`), Next-Year Crop Predictor, Data Science Lab, and live AGMARKNET sync.
  3. **BI Studio:** Executive PowerBI analytics and Cross-Mandi Arbitrage Map.
  4. **AI Lab:** 8-Model ML & Deep Learning Lab (with Isolation Forest + SHAP), Gemini AI Super-Suite (Voice, TTS, Trade Plan, Web Intel), Bilingual Chatbot, and KCC Logs.
  5. **Crop Health:** Leaf Screening (`0.70` gate), Soil Health Card OCR, ESP32 IoT Sensor Node, Nearby Storage Locator, and Global Smart-Farming Tech.
  6. **Sell & Insurance:** Profit Comparator, Farm Finance, Verified Buyer Marketplace (Farmer/Buyer/Admin), Produce Listings, and PMFBY Insurance Assist.
  7. **Security Lab:** Web Crypto Workbench, Live OWASP PenTest Battery, Attack Simulator (Auto-Lock), and **T1–T10** QA Runner.
- **Productivity Features:** Global `Ctrl+K` Quick Command Palette (`QuickCommandModal.tsx`), Print/PDF Report Export, and Always-On Streaming AI Chatbot Drawer (`GlobalAiChatbot.tsx`).

---

# CHAPTER 21: CYBERSECURITY ARCHITECTURE, CRYPTOGRAPHY & DPDP ACT 2023 PRIVACY

## 21.1 Asset–Threat–Control Matrix

| Protected Asset | Primary Threat | Implemented Control |
| :--- | :--- | :--- |
| **User Accounts & Records** | Unauthorized access / IDOR | Firebase Auth + strict per-user Firestore ownership rules |
| **API Keys (`GEMINI`, `DATA_GOV`)** | Client-side secret leakage | Server-side Express proxy (`process.env`), excluded from client bundle |
| **Leaf & Soil Uploads** | Malicious scripts or PDF disguise | MIME whitelist (`image/jpeg`, `image/png`, `image/webp`) + size caps |
| **Marketplace Integrity** | Fake industrial buyers | Admin verification workflow with dated audit stamp + offer-gated contact reveal |
| **IoT Telemetry** | Spoofed or corrupted sensor packets | Per-device `scrypt` hashed keys (`timingSafeEqual`) + physical range validation |
| **Web Inputs & URLs** | XSS, SQLi, Path Traversal, Command Injection | React automatic escaping + Express WAF + Background IDS Auto-Lock Shield |
| **Price Ledger** | Silent data tampering | SHA-256 Merkle Root integrity seal computed on app boot & periodically verified |

## 21.2 Privacy & Digital Personal Data Protection (DPDP) Act 2023
- Displays a prominent bilingual (**English + Telugu**) **DPDP Act 2023 Data Privacy Consent Banner** on first launch and records acceptance timestamp.
- Adheres to **data minimization**: explicitly collects **zero Aadhaar numbers and zero bank account details**.
- Supports right to erasure: farmers can delete saved market observations, produce listings, soil reports, alerts, and insurance drafts directly from the UI.

## 21.3 Applied Cryptography Workbench (`cryptoLab.ts`)
Demonstrates live Web Crypto API algorithms inside the Security Lab: **AES-256-GCM** authenticated encryption, **RSA-OAEP (2048-bit)** asymmetric encryption, **HMAC-SHA256** signing & JWT inspection, **PBKDF2** key derivation, and **SHA-256 Merkle Tree** verification of mandi price ledgers.

---

# CHAPTER 22: SOFTWARE TESTING, OWASP PENTESTING & T1–T10 VERIFICATION SUITE

Testing spans four layers: static TypeScript checking (`tsc --noEmit`), production bundle compilation (`vite build`), automated 8-vector OWASP penetration tests (`SQLi`, `XSS`, `Path Traversal`, `Command Injection`, `Prototype Pollution`, `Forged JWT`, `HTTP 429 Flood`, `Merkle Tamper`), and the interactive **Chapter 22 Functional & Security QA Test Runner (T1–T10)** in `CyberTestingPanel.tsx`:

| ID | Test Case | Expected Behavior | Verification Method | Result |
| :---: | :--- | :--- | :--- | :---: |
| **T1** | Register with invalid Indian phone (`12345`) | Rejected (`400`) | Regex `/^[6-9]\d{9}$/` guard assertion | **PASS** |
| **T2** | Login with wrong password | Generic `401` (no field leak) | Generic message contract check | **PASS** |
| **T3** | Forecast for unsupported crop (`Saffron`) | Clear not-available state | AP/TS 14-crop master lookup check | **PASS** |
| **T4** | Upload a PDF as leaf image | Rejected (`HTTP 400`) | **Live Express API call** to `/api/gemini/leaf-screen` | **PASS** |
| **T5** | Non-leaf photo or confidence `< 0.70` | `UNCERTAIN` / `NOT_A_SUPPORTED_LEAF` | `0.70` confidence safety-gate check | **PASS** |
| **T6** | Soil Health Card dated 3 years ago | Re-test overdue warning (`>730d`) | Soil age threshold calculation | **PASS** |
| **T7** | Unverified buyer posts crop requirement | Blocked until Admin approval | Role & verification state guard | **PASS** |
| **T8** | ESP32 sensor request with wrong key | Rejected (`HTTP 401`) | **Live Express API call** to `/api/iot/readings` | **PASS** |
| **T9** | PMFBY insurance form missing area (`0`) | Field validation error | Positive finite area guard | **PASS** |
| **T10** | Direct profit with `0%` commission (`20 q`) | Net `₹38,700` · Profit `₹8,700` | Exact match vs Chapter 15.2 table | **PASS** |

---

# CHAPTER 23: DEPLOYMENT, PRODUCTION BUILD & RUNTIME MONITORING

1. **Single-Container Full-Stack Deployment:** Express serves both `/api/*` endpoints and the compiled Vite React bundle (`dist/`) on port `3000` (compatible with Cloud Run, Render, or Railway).
2. **Build Pipeline:** `npm run lint` (`tsc --noEmit`) → `npm run build` (`vite build`) → `npm start` (`node server.ts`).
3. **Database & Rules Deployment:** Firebase Firestore rules (`firestore.rules`) are deployed alongside the project configuration (`firebase-applet-config.json`).
4. **Runtime Health & Boot Audit:** On every app launch, the frontend runs `runBootSecurityAudit()` against `GET /api/security/audit`, checking WAF readiness, security headers, Web Crypto availability, and the mandi ledger Merkle root.

---

# CHAPTER 24: 16-WEEK IMPLEMENTATION PLAN & MILESTONE SCHEDULE

| Weeks | Engineering Phase | Key Deliverables |
| :---: | :--- | :--- |
| **1–2** | Requirements, AP/TS Mandi Survey & UI Wireframes | Scope specification, FR1–FR12 matrix, bilingual layout |
| **3–4** | Data Pipeline, Open-Meteo & AGMARKNET Integration | 49-yard master data, provenance merger, EDA charts |
| **5–6** | ML Price Forecasting, Isolation Forest & SHAP | Walk-forward leaderboard, `Q10–Q90` bands, shock alerts |
| **7–8** | Deep Learning, Leaf Safety Gate & Soil Health Card OCR | LSTM/Bi-GRU/TCN models, `0.70` leaf gate, bilingual OCR |
| **9–10** | Backend Express APIs, Firebase Auth & Firestore Rules | Secure proxy endpoints, per-user database rules |
| **11–12** | Marketplace, Profit Calculator, BI Studio & Storage Locator | Verified buyer flow, weighted matching, Haversine storage list |
| **13** | Telugu/English Voice, PMFBY Assist & ESP32 IoT Node | Web Speech TTS/STT, PMFBY summary, authenticated IoT API |
| **14** | Cybersecurity Hardening, Auto-Lock Shield & T1–T10 Testing | OWASP 8-vector suite, DPDP 2023 consent, T1–T10 runner |
| **15** | Cloud Deployment, End-to-End Verification & Farmer Usability | Live URL, mobile responsiveness check, latency tuning |
| **16** | Final Documentation, PPT Slides & Viva Rehearsal | 30-chapter report, README, live demo walkthrough |

---

# CHAPTER 25: EXPERIMENTAL EVALUATION & RESULTS REPORTING FRAMEWORK

All accuracy numbers shown in the application are computed dynamically on the selected AP/TS mandi and commodity holdout window (never hardcoded fabrications). For your printed college report, record the exact live metrics displayed in **AI Lab → ML & Deep Learning** for your chosen test crops (e.g., *Guntur Dry Chilli*, *Madanapalle Tomato*, *Kurnool Onion*, *Vijayawada Paddy*, *Warangal Maize*) along with the evaluation date range:

| Model (Walk-Forward Chronological Holdout) | MAE (`₹/q`) | RMSE (`₹/q`) | sMAPE (`%`) | 80% (`Q10–Q90`) Coverage |
| :--- | :---: | :---: | :---: | :---: |
| Naive Baseline (Last Traded Price) | *Record live* | *Record live* | *Record live* | N/A |
| AR(4) / ARIMA Statistical Baseline | *Record live* | *Record live* | *Record live* | *Record live* |
| Random Forest Regressor | *Record live* | *Record live* | *Record live* | *Record live* |
| Gradient Boosted Trees (XGBoost-style) | *Record live* | *Record live* | *Record live* | *Record live* |
| Quantile / Conformal Forecaster (`Q10–Q90`) | *Record live* | *Record live* | *Record live* | *Target ~80%* |
| Deep Sequence Models (LSTM / Bi-GRU / TCN) | *Record live* | *Record live* | *Record live* | *Record live* |
| Ridge Meta-Learner Stacked Ensemble | *Record live* | *Record live* | *Record live* | *Record live* |

**Recommended Screenshots to Attach in Bound Report:**
1. Overview Dashboard (Telugu mode + DPDP Consent Notice)
2. Market Intelligence 5-Year Chart & 15-Day Forecast Band
3. ML & Deep Learning Leaderboard + Isolation Forest & SHAP Waterfall
4. PowerBI Studio & AP/TS Cross-Mandi Arbitrage Map
5. Verified Buyer Marketplace (Farmer/Buyer/Admin roles) & Net-Profit Comparator
6. Crop Health Leaf Screening (`0.70` Safety Gate), Soil Health Card OCR & ESP32 IoT Panel
7. Nearby AP/TS Cold Storage Locator & PMFBY Summary
8. Security Lab T1–T10 `10/10 PASS` Table & Auto-Lock Containment Screen

---

# CHAPTER 26: LIMITATIONS, FUTURE SCOPE & CONCLUSION

## 26.1 Honest System Limitations
- **External Policy & Weather Shocks:** Sudden export bans, MSP revisions, or cyclonic floods can rapidly invalidate purely historical price projections.
- **AGMARKNET Arrival Completeness:** Daily government feeds may occasionally lag or omit smaller yards; provenance tags make fallback reference series transparent.
- **Field Photo Variability:** Leaf screening accuracy depends on lighting and focus; hence the mandatory `0.70` confidence safety gate and officer escalation notice.
- **Sensor Drift & Soil Dynamics:** Low-cost capacitive and pH probes require periodic recalibration, and lab soil reports age after fertilization and rainfall.
- **Marketplace Network Density:** Direct-selling liquidity depends on real regional mills and buyers registering and completing Admin verification.

## 26.2 Future Scope
- Integration of **Sentinel-2 NDVI** satellite vegetation indices for mandal-level yield and stress alerts.
- Offline-first **Progressive Web App (PWA)** / native Android build for low-connectivity rural areas.
- Authorized **official PMFBY API** and **e-NAM** integration once government API credentials are granted.
- Multi-state expansion across South India with Tamil, Kannada, and Hindi voice support, plus verified logistics booking.

## 26.3 Conclusion
**AgriMarket Intelligence AI** demonstrates how data analytics, multi-model machine learning, deep learning, explainable AI (SHAP), soil-aware computer vision, optional IoT telemetry, bilingual voice accessibility, and proactive cybersecurity can converge into one practical, farmer-first decision platform for Andhra Pradesh and Telangana.

---

# CHAPTER 27: LIVE DEMO SCRIPT & VIVA VOCE PREPARATION

## 27.1 Recommended 7-Minute Live Demo Order
1. **Privacy & Bilingual UX:** Point out the **DPDP Act 2023** consent banner and toggle **English ↔ తెలుగు**.
2. **Forecast & Supply–Demand:** Select *Guntur Mirchi Yard · Dry Chilli* (or *Madanapalle · Tomato*); show 5-year history, forecast band, and supply–demand quadrant.
3. **ML/DL, Isolation Forest & SHAP:** Open **AI Lab → ML & Deep Learning**; highlight Naive/ARIMA vs GBDT/LSTM metrics, `Q10–Q90` coverage, shock score, and SHAP top-3 drivers.
4. **Net Profit & Verified Marketplace:** Open **Sell & Insurance**; verify the Direct (`0%` commission) vs Intermediary profit table; switch role to **Buyer** (blocked while unverified) → **Admin** (verify with dated stamp) → **Buyer** (send offer) → **Farmer** (accept & unlock contact).
5. **Crop Health, Soil OCR & ESP32 IoT:** Open **Crop Health**; show leaf screening safety gate, Soil Health Card OCR confirmation, and ESP32 sensor push (`+` Test Wrong Key `401`).
6. **Storage, Global Tech & PMFBY:** Show Haversine-ranked nearby AP/TS cold storages, Ch. 13 global smart-farming tips, and the PMFBY prepared summary with Telugu voice read-aloud.
7. **Security & QA Proof:** Open **Security Lab → Cyber Testing**; run the **T1–T10 QA Suite (`10/10 PASS`)** and trigger one live attack simulation to demonstrate automatic app lockdown and 3-step cryptographic unlock.

## 27.2 Frequently Asked Viva Questions & Crisp Answers

| Examiner Question | Clear Technical Answer |
| :--- | :--- |
| **How do you handle changing soil conditions?** | Soil Health Card values are timestamped reference snapshots; reports older than 2 years trigger a re-test alert, fertilizer/irrigation context is captured, and optional ESP32 IoT adds live moisture/temp/pH readings. |
| **Why not use only LSTM for price forecasting?** | Tabular models like GBDT/XGBoost often beat deep learning on short daily mandi series. We benchmark Naive, ARIMA, RF, GBDT, Quantile, and LSTM/Bi-GRU/TCN chronologically and report measured errors honestly. |
| **How do you prevent data leakage in time-series ML?** | Strict chronological train/test splits (never shuffled), scaler fit on training windows only, and features derived exclusively from past lags and rolling statistics. |
| **Is your leaf diagnosis 100% certain?** | No. It is a decision-support screening tool that displays confidence and timestamp, blocks non-image uploads, and enforces a `< 0.70` uncertain/non-leaf safety gate recommending an Agriculture Officer. |
| **Do you submit PMFBY insurance directly?** | No. Unofficial automation of government portals is avoided; we validate inputs, generate a bilingual summary with premium caps, and redirect the farmer to `pmfby.gov.in`. |
| **How are industry buyers trusted?** | Every buyer requires Admin verification with a dated audit record before posting requirements, and contact details are revealed only after the farmer accepts an offer. |
| **What makes this project unique?** | Instead of a standalone price chart or leaf classifier, it integrates forecasting, SHAP shock alerts, net-profit comparison, verified direct selling, storage discovery, soil+IoT health, Telugu voice, and active cyber defense in one platform. |

---

# CHAPTER 28: REFERENCES

1. Manogna, R. L., Dharmaji, V., & Sarang, S. (2025). *Enhancing Agricultural Commodity Price Forecasting with Deep Learning*. Scientific Reports, 15:20903.
2. Harish Nayak, G. H., et al. (2024). *Exogenous Variable-Driven Deep Learning Models for Improved Price Forecasting of TOP Crops in India*. Scientific Reports, 14:17203.
3. Paul, R. K., et al. (2022). *Machine Learning Techniques for Forecasting Agricultural Prices: A Case of Brinjal in Odisha, India*. PLOS ONE, 17(7):e0270553.
4. Mohanty, S. P., Hughes, D. P., & Salathé, M. (2016). *Using Deep Learning for Image-Based Plant Disease Detection*. Frontiers in Plant Science, 7:1419.
5. Tran, T.-T., Choi, J.-W., Le, T.-T. H., & Kim, J.-W. (2019). *Deep CNN for Macronutrient Deficiencies in Tomato*. Applied Sciences, 9(8):1601.
6. Jain, S., et al. (2023). *Post-Harvest Handling of Fruit Crops*. International Journal of Environment and Climate Change, 13(11):1990–1999.
7. Government & Open Data Standards: AGMARKNET (`https://agmarknet.gov.in`), Open Government Data Platform India (`https://data.gov.in`), Pradhan Mantri Fasal Bima Yojana (`https://pmfby.gov.in`), Soil Health Card Scheme (`https://soilhealth.dac.gov.in`), Open-Meteo Weather API (`https://open-meteo.com`), Digital Personal Data Protection Act, 2023 (India).

---

# CHAPTER 29: PPT & REPORT FEATURE COVERAGE CHECKLIST

| # | Requested Feature (PPT & Report) | Chapter(s) | Status in Live Application |
| :---: | :--- | :---: | :--- |
| 1 | Foreign / Global Agricultural Technologies | Ch. 13 | Implemented (`StorageAndTechPanel.tsx`) |
| 2 | Harvesting, Preservation & Store-vs-Sell Economics | Ch. 14 | Implemented (`HealthSection.tsx`, `FarmFinancePanel.tsx`) |
| 3 | Direct Farmer-to-Industry Marketplace & Match Score | Ch. 15 | Implemented (`BuyerMarketplacePanel.tsx`) |
| 4 | Verified Industry & Factory Contacts (Offer-Gated) | Ch. 8, 15 | Implemented (`BuyerMarketplacePanel.tsx`) |
| 5 | Market Price Prediction (7/15/30D + 5Y + Bands) | Ch. 10, 11 | Implemented (`MarketSection.tsx`, `MlDeepLabPanel.tsx`) |
| 6 | Demand & Supply Four-Quadrant Analysis | Ch. 9 | Implemented (`analyticsEngine.ts`, `OverviewSection.tsx`) |
| 7 | Nearby Cold Storage & WDRA Warehouse Locator | Ch. 14 | Implemented (`StorageAndTechPanel.tsx`) |
| 8 | Net Income & Profit Formula Comparator | Ch. 15 | Implemented (`SellSection.tsx`, `FarmFinancePanel.tsx`) |
| 9 | PMFBY Crop Insurance Assist (Method 1 + Method 2 Roadmap) | Ch. 16 | Implemented (`SellSection.tsx`) |
| 10 | Telugu & English Voice Support (TTS + STT) | Ch. 17 | Implemented (`liveApi.ts`, `AiSuperSuitePanel.tsx`) |
| 11 | Soil Data Collection, Test Age Warning & Field Context | Ch. 12, 27 | Implemented (`HealthSection.tsx`) |
| 12 | Soil Cause Analysis With & Without ESP32 IoT + OCR | Ch. 12 | Implemented (`HealthSection.tsx`, `IotSensorPanel.tsx`, `server.ts`) |
| 13 | Data Science, Correlations & PowerBI Analytics | Ch. 8, 9, 30 | Implemented (`MarketSection.tsx`, `BiStudioSection.tsx`) |
| 14 | Machine Learning, Deep Learning, Isolation Forest & SHAP | Ch. 10, 11 | Implemented (`mlDeepEngine.ts`, `MlDeepLabPanel.tsx`) |
| 15 | Full-Stack Web App with Role-Based Workflows | Ch. 18–20 | Implemented (`App.tsx`, `server.ts`, `firestoreRepo.ts`) |
| 16 | Cybersecurity, Cryptography, DPDP 2023 & Auto-Lock Shield | Ch. 21, 30 | Implemented (`SecurityLabSection.tsx`, `SecurityLockdownOverlay.tsx`) |
| 17 | Automated Testing (OWASP 8-Vector + T1–T10 QA Suite) | Ch. 22 | Implemented (`CyberTestingPanel.tsx`) |

---

# CHAPTER 30: EXECUTIVE POWERBI ANALYTICS, CROSS-MANDI ARBITRAGE, AI SUPER-SUITE & AUTO-LOCK CYBER SHIELD

To elevate **AgriMarket Intelligence AI** beyond a basic academic prototype into a production-grade decision intelligence suite, four high-impact modules were engineered on top of the core specification:

## 30.1 Ultra PowerBI Executive Analytics Studio (`BiStudioSection.tsx` & `biAnalytics.ts`)
- Aggregates live metrics across all **49 AP & Telangana mandi yards and 14 crops**, calculating Daily Market Turnover (`₹ Crores`), Arrival-Weighted Price Index, Average 5Y CAGR, Volatility (`CV%`), and Top Arbitrage Spreads.
- Supports interactive cross-filtering by State (`AP / TS / Both`), Season (`Kharif / Rabi / Horticultural`), and Category, with direct drill-down into any specific mandi yard and one-click handoff to the AI Copilot.

## 30.2 Interactive Cross-Mandi Arbitrage Map (`ArbitrageMapPanel.tsx`)
- Computes net price spreads between the farmer's active mandi and neighboring AP/Telangana yards after estimating diesel/truck transport costs by road distance (`km`).
- Clearly highlights profitable inter-mandi arbitrage corridors so farmers can evaluate whether transporting produce to a higher-paying district yard increases net profit.

## 30.3 Gemini Bilingual AI Super-Suite & Always-On Streaming Copilot (`AiSuperSuitePanel.tsx` & `GlobalAiChatbot.tsx`)
- **Voice Ask & Audio Briefs:** Farmers ask questions aloud in Telugu or English and receive spoken market briefings grounded in live mandi metrics.
- **Structured Trade Planner:** Generates actionable sell/hold/arbitrage execution plans with target exit prices and risk contingencies.
- **Live Agri-Web Intelligence:** Summarizes real-time AP/TS weather advisories, export news, and policy updates.
- **Global Streaming Chatbot Drawer:** Always accessible from every tab with live context of the active yard, commodity, forecast, and BI summary.

## 30.4 Background Runtime Auto-Lock Cyber Defense Shield (`SecurityLockdownOverlay.tsx` & `cyberDefense.ts`)
- Automatically runs a **Boot Security Audit** when the application opens and continuously monitors URL parameters, live inputs, clipboard pastes, and mandi ledger Merkle roots in the background.
- When a live cyber attack (SQLi, XSS, Command Injection, Path Traversal, DDoS Flood, or Ledger Tampering) is intercepted, the shield **immediately locks the entire application** behind a full-screen cryptographic containment gate.
- The user/administrator resolves the incident through a guided **3-step remediation workflow** (Quarantine & SHA-256 Forensics → Server Clearance Verification → Ledger Integrity Re-Seal), logging every resolved event in the session Forensics Log before safely reopening the application.

---
*End of Final Year Project Documentation — AgriMarket Intelligence AI (Chapters 1 to 30)*
