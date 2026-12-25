# MODULE 1 — LIVE MANDI PRICES & MARKET ARRIVAL DATA IMPLEMENTATION REPORT
## AgriMarket Intelligence AI 2.0

**Date:** 2026-12-25  
**Status:** `PASS` (Backend, Firestore Ingestion Pipeline, Arrival Analytics, Dashboard UI & Live Render AGMARKNET Verified)  
**Production Health Verified:** `https://agriculture-bh80.onrender.com/api/health` (`HTTP 200`, `hasDataGovKey: true`, `driver: "firestore-admin"`)

---

## 1. Official Data Source & Security Architecture

- **Primary Official API:** `data.gov.in` AGMARKNET Daily Commodity Prices  
  - **Resource ID:** `9ef84268-d588-465a-a308-a864a43d0070`  
  - **Base URL:** `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070`
  - **Attribution:** `data.gov.in AGMARKNET (Ministry of Agriculture & Farmers Welfare, Resource 9ef84268-d588-465a-a308-a864a43d0070)`
- **Credential Protection:** `DATA_GOV_API_KEY` is read strictly server-side from `process.env.DATA_GOV_API_KEY` inside `/server.ts`. Never hardcoded, never bundled in `dist/`, and never exposed to browser clients.
- **Query Fallback Order:** `filters[state.keyword]` → fallback to `filters[state]` (skipped on `401`/`403`/`429` so bad keys or rate limits fail fast without extra requests).

---

## 2. Implemented Files & Verified Capabilities

| File | Key Module 1 Capabilities Implemented |
| --- | --- |
| `/server/mandiIngestionService.ts` | Official AGMARKNET normalization, strict 5-crop canonicalizer, district alias resolution, deterministic SHA-256 `sourceRecordId`, HTTP error classification (`400`/`401`/`403`/`404`/`429`/`500`/timeout/malformed JSON), honest `computeArrivalAnalytics`, `computeVerifiedComparisons`, and Cloud Firestore `MandiIngestionService` (immutable raw batches + deduplicated normalized records + audit logs). |
| `/server.ts` | Upgraded `GET /api/agmarknet` with ingestion pipeline, extended filter params (`state`, `district`, `market`/`mandi`, `commodity`, `fromDate`, `toDate`), arrival analytics, IST+UTC timestamps; added `GET /api/mandi/verified` and admin-only `GET /api/mandi/ingestion-logs`. |
| `/src/data/masterData.ts` | Added `'Tirupathi'` spelling alias to Chittoor district based on live `data.gov.in` output. |
| `/src/lib/liveApi.ts` | Extended `AgmarknetSyncResponse`, `VerifiedAgmarknetRow`, and `ArrivalAnalyticsSummary` client types. |
| `/src/components/MarketSection.tsx` | Added verified official crop filter (`All`, `Tomato`, `Onion`, `Dry Chilli`, `Paddy`, `Maize`), district/mandi/variety search, `grade`/`variety`/`minPrice–maxPrice`/`modalPrice` display, IST timestamp, official source attribution, and the explicit arrival status card. |

---

## 3. Verified Record Schema & Normalization Rules

Every valid official record normalized by `normalizeRawAgmarknetRecord()` conforms to:
- `sourceRecordId` (deterministic SHA-256 `agm_<20-hex>` of source + state + district + market + commodity + variety + grade + arrivalDate)
- `state`, `district`, `canonicalDistrict`, `market`
- `commodity`, `canonicalCommodity` (`Tomato`, `Onion`, `Dry Chilli`, `Paddy`, `Maize`, or original trimmed name)
- `variety`, `grade` (`Not Specified` when absent)
- `arrivalDate` (strict calendar-validated ISO `YYYY-MM-DD`, rejects impossible dates like `31/02/2026`), `date` (backward-compatible alias)
- `minPrice`, `maxPrice`, `modalPrice` (strictly numeric ₹/quintal; **zero fabricated ±6% spread** — if min/max is omitted by upstream, equals reported `modalPrice`)
- `arrivalQty` (`number | null`), `arrivalUnit` (`'Tonnes' | 'Quintals' | null`), `arrivalsTonnes` (included ONLY when official source supplies verified arrivals)
- `unit`: `'Rs/Quintal'`
- `source`: `'DATA_GOV_AGMARKNET'`, `lastUpdatedUtc` (ISO UTC), `lastUpdatedIst` (`Asia/Kolkata`)

### Strict Anti-Merge Crop Rules
- `Dry Chillies`, `Red Chillies`, `Chillies(Red)`, `Mirchi` → `Dry Chilli`; **`Green Chilli` and `Capsicum` are explicitly excluded** and never merged into `Dry Chilli`.
- `Onion`, `Onions` → `Onion`; **`Onion Green` / `Spring Onion` are explicitly excluded**.
- `Paddy(Dhan)(Common)`, `Paddy(Common)`, `Dhan` → `Paddy`; **`Bengal Gram`, `Gur(Jaggery)` remain untouched**.

---

## 4. Market Arrival Data Verification (Zero Fabrication)

- Live inspection of official `data.gov.in` resource `9ef84268-d588-465a-a308-a864a43d0070` on `2026-12-25` confirmed that records contain `state`, `district`, `market`, `commodity`, `variety`, `grade`, `arrival_date`, `min_price`, `max_price`, and `modal_price`, and **do not include an arrival quantity column**.
- Accordingly:
  - `arrivalQty` is stored as `null` (never estimated or derived from price).
  - `computeArrivalAnalytics()` returns `arrivalsAvailable: false` with the exact required message:  
    **"Arrival data currently unavailable from the verified source."**
  - When a record source supplies verified `arrivals_in_qtl` or `arrivals_in_tonnes`, `computeArrivalAnalytics()` automatically computes daily, crop-wise, district-wise, and market-wise arrivals plus Pearson correlation (explicitly noting correlation ≠ causation). Verified by unit test `Module 1.3`.

---

## 5. Firestore Ingestion Pipeline Collections

| Firestore Collection | Purpose | Deduplication / Immutability |
| --- | --- | --- |
| `server_mandi_raw_batches` | Stores immutable raw batch checksum (`payloadSha256`), HTTP status, record count, and raw sample payload | `createDocIfAbsent(batchId)` prevents mutation |
| `server_mandi_records` | Normalized `VerifiedMandiRecord` documents queryable via `GET /api/mandi/verified` | `createDocIfAbsent(sourceRecordId)` prevents duplicates |
| `server_mandi_ingestion_logs` | Timestamped audit log (`SUCCESS` / `EMPTY` / `RATE_LIMITED` / `ERROR`, inserted vs duplicate counts) | Admin-only read via `GET /api/mandi/ingestion-logs` (`401` anonymously) |

---

## 6. Real Live API Evidence (`2026-12-25` on Production Render)

Verified directly against `https://agriculture-bh80.onrender.com/api/agmarknet`:
- **Total Andhra Pradesh Live Records (`2026-12-25`):** `91` (`HTTP 200`, `filterUsed: "filters[state.keyword]"`)
- **Priority Crop Counts Observed Live:**
  - `Tomato`: **4 records** — e.g. `Annamayya / Madanapalli APMC / Local / ₹1,200–₹1,400 / Modal ₹1,300`
  - `Paddy`: **34 records** — e.g. `Nandyal / Atmakur (Nandyal District) APMC / Paddy(Common) / Sona Masuri (OLD) / ₹2,380–₹2,440 / Modal ₹2,410`
  - `Maize`: **10 records** — e.g. `Srikakulam / Hiramandalam APMC / Maize / Medium / ₹2,460 / Modal ₹2,460`
  - `Onion`: **0 records** reported by AP APMCs on `2026-12-25` (honestly shown as `0`)
  - `Dry Chilli`: **0 records** reported by AP APMCs on `2026-12-25` (honestly shown as `0`)

---

## 7. Automated Test Results

All 5 Module 1 automated tests in `/tests/four-module-sprint.test.ts` plus existing AGMARKNET safety test in `/tests/final-production.test.ts` passed (`6/6 PASS`, `0` failures).
