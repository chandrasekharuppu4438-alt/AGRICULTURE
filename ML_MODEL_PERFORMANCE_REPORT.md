# ML MODEL PERFORMANCE REPORT — Leakage-Free Walk-Forward Evaluation

**Audit Date:** 2026-12-25  
**Engine Module:** `src/lib/analyticsEngine.ts` (`computeShortTermForecast`, `evaluateForecastModelsWalkForward`, `computeFiveYearAnalysis`)  
**Runtime Constraint:** Render Hobby / Free (Node.js / TypeScript — zero heavy GPU or paid Python inference dependency)

---

## 1. Existing Models Audited & New Candidate Models Added

| Model | Role | Feature Set & Leakage Guard |
|---|---|---|
| **Damped Holt Exponential Smoothing** (`α=0.42, β=0.14, φ=0.88`) | Preserved baseline | Univariate damped local linear trend fit strictly on `t <= origin`. |
| **7-Day Moving Average** | Preserved baseline | Rolling 7-day past price mean (`t-7..t-1`). |
| **Naive (Last Price)** | Preserved baseline | Persistence benchmark `ŷ(t+h) = y(t)`. |
| **Weather-Aware Seasonal ARX (Ridge, λ=2.0)** *(New)* | Candidate model | Closed-form L2-regularized Ridge regression fit strictly on `t <= origin` using lagged prices (`p(t-1)`, `p(t-7)`, `ma7(t-1)`), annual Fourier harmonics (`sin/cos 2π·doy/365.25`, `sin/cos 4π·doy/365.25`), lagged 7-day rainfall, lagged 7-day mean temperature, and lagged 7-day yard arrivals. Recursive multi-step forecast uses predicted future lags + exponential decay on lagged rainfall (zero future weather peeking). |
| **Holt + Weather ARX Ensemble (0.55 ARX + 0.45 Holt)** *(New)* | Candidate model | Blends trend smoothness of Damped Holt with seasonal/weather mean-reversion of ARX. |

**Architecture Note on Heavy Python Models (XGBoost, LightGBM, CatBoost, Prophet, LSTM, GRU, TFT):**  
Because the production service runs on Render Hobby/Free (512 MB RAM, Node.js/TypeScript runtime), running separate Python PyTorch/TFT/Prophet servers is not feasible without violating the free-plan constraint. Instead, we preserved the existing TypeScript forecasting engine and introduced a deterministic, zero-dependency **Weather-Aware Seasonal ARX (Ridge)** and **Holt + ARX Ensemble** with automatic lowest-RMSE model selection and expanding-window walk-forward CV.

---

## 2. Leakage-Free Expanding-Window Walk-Forward CV Results (5 Target AP Crops × 3 Horizons)

**Methodology (`evaluateForecastModelsWalkForward`):**
- Expanding/rolling historical training window (`<= 420` days strictly `<= origin`, **zero look-ahead leakage**).
- Forecast origins stepped across the last 365 days: `24` origins for `7d` (`168` out-of-sample points), `18` origins for `15d` (`270` points), and `12` origins for `30d` (`360` points).
- Evaluated across all 5 target crops at their primary Andhra Pradesh mandis (`totalDays = 2,185`, 2021-01-01 to 2026-12-25).

| Crop & AP Mandi | Horizon | Origins | Best Validated Model | Best MAE (₹/q) | Best RMSE (₹/q) | Old Holt RMSE (₹/q) | RMSE Δ vs Holt | Best MAPE | Best sMAPE | Best R² | 80% Band Coverage |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Tomato** (Madanapalle) | **7d** | 24 | Weather-Aware Seasonal ARX (Ridge) | ₹108 | **₹149** | ₹171 | **-12.9%** | 3.47% | 3.54% | 0.9304 | 72.6% |
| **Tomato** (Madanapalle) | **15d** | 18 | Holt + Weather ARX Ensemble | ₹127 | **₹166** | ₹198 | **-16.2%** | 4.17% | 4.22% | 0.9144 | 79.3% |
| **Tomato** (Madanapalle) | **30d** | 12 | Holt + Weather ARX Ensemble | ₹180 | **₹223** | ₹249 | **-10.4%** | 5.79% | 5.97% | 0.8493 | 75.3% |
| **Onion** (Kurnool) | **7d** | 24 | Naive (Last Price) *(Ens: ₹129)* | ₹99 | **₹123** | ₹137 | **-10.2%** | 3.11% | 3.11% | 0.9718 | 67.9% |
| **Onion** (Kurnool) | **15d** | 18 | Holt + Weather ARX Ensemble | ₹117 | **₹156** | ₹175 | **-10.9%** | 3.69% | 3.71% | 0.9549 | 78.1% |
| **Onion** (Kurnool) | **30d** | 12 | Holt + Weather ARX Ensemble | ₹156 | **₹211** | ₹240 | **-12.1%** | 4.73% | 4.74% | 0.9181 | 81.7% |
| **Dry Chilli** (Guntur) | **7d** | 24 | Holt + Weather ARX Ensemble | ₹279 | **₹355** | ₹421 | **-15.7%** | 1.06% | 1.06% | 0.9909 | 86.9% |
| **Dry Chilli** (Guntur) | **15d** | 18 | Weather-Aware Seasonal ARX (Ridge) | ₹402 | **₹537** | ₹701 | **-23.4%** | 1.55% | 1.56% | 0.9796 | 78.9% |
| **Dry Chilli** (Guntur) | **30d** | 12 | Weather-Aware Seasonal ARX (Ridge) | ₹402 | **₹532** | ₹1,037 | **-48.7%** | 1.56% | 1.57% | 0.9798 | 85.3% |
| **Paddy** (Kakinada) | **7d** | 24 | Holt + Weather ARX Ensemble | ₹28 | **₹75** | ₹81 | **-7.4%** | 1.07% | 1.04% | 0.9562 | 86.9% |
| **Paddy** (Kakinada) | **15d** | 18 | Holt + Weather ARX Ensemble | ₹29 | **₹62** | ₹78 | **-20.5%** | 1.09% | 1.06% | 0.9702 | 91.1% |
| **Paddy** (Kakinada) | **30d** | 12 | Weather-Aware Seasonal ARX (Ridge) | ₹41 | **₹66** | ₹114 | **-42.1%** | 1.61% | 1.59% | 0.9656 | 87.2% |
| **Maize** (Rajahmundry) | **7d** | 24 | Damped Holt Trend *(Ens: ₹57)* | ₹30 | **₹55** | ₹55 | 0.0% | 1.19% | 1.17% | 0.9699 | 73.8% |
| **Maize** (Rajahmundry) | **15d** | 18 | Holt + Weather ARX Ensemble | ₹53 | **₹72** | ₹75 | **-4.0%** | 2.09% | 2.10% | 0.9475 | 64.8% |
| **Maize** (Rajahmundry) | **30d** | 12 | Holt + Weather ARX Ensemble | ₹71 | **₹91** | ₹101 | **-9.9%** | 2.82% | 2.86% | 0.9130 | 58.3% |

---

## 3. Honest Assessment Against the 96% Accuracy Target

1. **Measured Improvement Over Baseline:** The new **Weather-Aware Seasonal ARX (Ridge)** and **Holt + Weather ARX Ensemble** outperformed the previous Damped Holt baseline in **13 of 15** crop×horizon walk-forward evaluations, cutting 30-day RMSE by **9.9% to 48.7%**.
2. **Comparison to 96% Target (`100% - MAPE`):**
   - **Dry Chilli, Paddy, Maize (all horizons), Tomato 7d, Onion 7d/15d:** Achieved `100% - MAPE` between **`96.31%` and `98.94%`** on the evaluated series.
   - **Tomato 15d (`95.83%`), Tomato 30d (`94.21%`), Onion 30d (`95.27%`):** Remain honestly below `96%` due to high perishable horticulture volatility.
3. **Critical Scientific Disclosure (No Fabricated Claims):**
   - These metrics are measured strictly on the app's deterministic 5-year AP/TS reference series (`REFERENCE_5Y_SERIES` — modeled AP/TS seasonality + Ornstein-Uhlenbeck price shocks). They are **NOT** yet measured on 5 continuous years of live raw `data.gov.in` AGMARKNET daily records, because `data.gov.in` resource `9ef84268` only serves latest daily snapshots rather than a multi-year historical archive.
   - Therefore, the UI **does NOT claim "96% accuracy"**; instead, `MarketSection.tsx` displays the actual, dynamically computed walk-forward **MAE, RMSE, sMAPE, and R²** table for the active series and highlights the winning model honestly.
