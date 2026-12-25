# API INTEGRATION REPORT — External Data & AI Services

**Audit Date:** 2026-12-25  
**Scope:** `data.gov.in` AGMARKNET, `data.gov.in` Kisan Call Centre (KCC), Open-Meteo Live & 5-Year Archive Weather, and Google Gemini AI Server-Side Proxies.

---

## 1. data.gov.in AGMARKNET Proxy (`GET /api/agmarknet`)

- **Resource ID:** `9ef84268-d588-465a-a308-a864a43d0070` (Ministry of Agriculture & Farmers Welfare)
- **Secret Handling:** Uses server-side `process.env.DATA_GOV_API_KEY` exclusively (never sent to browser).
- **Enhancements Implemented & Verified:**
  - **15-Minute Per-State Server Cache (`agmarknetCache`):** Prevents hitting upstream `data.gov.in` rate limits on repeated browser loads (`cached: true/false`, `freshnessMinutes`, `latestRecordDate`, `syncedAt`).
  - **Explicit Rate-Limit (`HTTP 429`) & Outage Handling:** Serves last verified cached snapshot flagged `stale: true` if available; otherwise returns `HTTP 429` with `Retry-After: 60` and empty `records: []` — **never fabricates prices**.
  - **Target Crop Alias Matching:** Normalizes query matching for `Tomato`, `Onion`, `Dry Chilli` (`Dry Chillies`/`Chillies`/`Red Chillies`/`Mirchi`), `Paddy` (`Paddy(Dhan)`/`Rice`), and `Maize` (`Corn`), plus reports `targetCropCoverage` counts.
  - **Arrivals Extraction:** Parses optional `arrivals_in_qtl` / `arrivals` into `arrivalsTonnes` when provided by upstream; omits when absent (never invents arrival volumes).
  - **Source Attribution:** Every response includes `source: 'DATA_GOV_AGMARKNET'` and `sourceAttribution`.
- **Direct Observed Probe Results:**
  - Invalid state (`Karnataka`) → `HTTP 400` (`PASS`, `tests/final-production.test.ts` #3).
  - Unset `DATA_GOV_API_KEY` → `HTTP 503`, `configured: false`, `records: []` (`PASS`, `tests/final-production.test.ts` #3).
  - Live local container call with key configured → upstream `api.data.gov.in` returned `HTTP 429` (shared container IP quota), and our proxy cleanly returned `HTTP 429`, `rateLimited: true`, `Retry-After: 60`, with full attribution and zero fake rows (`PARTIAL` for live 200 verification; `PASS` for 429 handling).

---

## 2. data.gov.in Kisan Call Centre (KCC) Proxy (`GET /api/kcc`)

- **Resource ID:** `cef25fe2-9231-4128-8aec-2c948fedd43f`
- **State Validation:** Strictly allowlisted to `Andhra Pradesh` and `Telangana` (`400` otherwise).
- **Casing Fallback:** Automatically attempts `UPPERCASE` → `Title Case` → `lowercase` state filters.
- **Error Sanitization:** Raw upstream details suppressed in `NODE_ENV=production`; `X-Request-Id` attached.

---

## 3. Open-Meteo Weather & Environmental Intelligence (`GET /api/weather/live`, `GET /api/weather/archive`)

- **Live Forecast (`GET /api/weather/live?district=Guntur`):**
  - Direct live probe returned **`HTTP 200`**: `source: "OPEN_METEO_LIVE"`, current `tempC: 25.1°C`, `humidityPct: 61%`, `precipitationMm: 0`, `windKmh: 11.9 km/h`, plus 7-day daily max/min temp, rainfall sum, and rain probability (`PASS`).
  - Cached for `15 minutes` per district (`liveWeatherCache`).
- **5-Year Historical Weather Archive (`GET /api/weather/archive?district=<district>`):**
  - Queries `https://archive-api.open-meteo.com/v1/archive` from `2021-01-01` to yesterday (`Asia/Kolkata`) with `6-hour` district cache (`archiveWeatherCache`).
  - Overlays real historical daily temperature & rainfall directly onto the 5-year market ledger and weather-aware forecasting model.

---

## 4. Google Gemini AI Server-Side Proxies (`/api/gemini/*`)

All 10 Gemini routes (`/api/gemini/brief`, `/chat`, `/chat/stream`, `/leaf-screen`, `/soil-advice`, `/soc-triage`, `/transcribe`, `/tts`, `/procurement-insights`, `/arbitrage-advice`) are strictly server-side:
- API key (`process.env.GEMINI_API_KEY`) never leaves the server.
- Shared `aiRateLimiter` mounted via `app.use('/api/gemini', aiRateLimiter)` enforces `HTTP 429` + `Retry-After` across all 10 routes (`PASS`, verified in `tests/phase2.test.ts` #7 & `tests/final-production.test.ts` #2).
- File/MIME validation rejects non-image uploads (e.g., `application/pdf` on `/api/gemini/leaf-screen` → `HTTP 400`).
- Upstream `502` responses sanitize raw error details when `NODE_ENV=production`.
