# UPDATED REQUIREMENTS TRACEABILITY MATRIX
## AgriMarket Intelligence AI 2.0

**Date:** 2026-12-25  
**Scoring Policy:** Strictly evidence-based. `BLOCKED` and `NOT RUN` items are NEVER counted as `PASS`.

| Req ID | Module / Domain | Requirement | Implementation / Verification Evidence | Status |
| --- | --- | --- | --- | --- |
| **REQ-01** | Core Platform | Existing React/Vite/Tailwind UI, bilingual EN/TE, navigation & exports preserved | `src/App.tsx`, `src/data/i18n.ts`, `vite build` PASS, `tsc --noEmit` PASS | `PASS` |
| **REQ-02** | Cloud Persistence | Production Cloud Firestore `(default)` via Firebase Admin SDK (`FIREBASE_SERVICE_ACCOUNT_JSON`) | Live `https://agriculture-bh80.onrender.com/api/health` → `200`, `driver: "firestore-admin"`, `healthy: true` | `PASS` |
| **REQ-03** | Cloud Persistence | Production fail-fast forbidding silent local-file / memory fallback | `server.ts`, `tests/phase3.test.ts` Test 1 PASS | `PASS` |
| **REQ-04** | Security & Auth | Salted password hashing, signed Bearer tokens, rotation & revocation | `server.ts`, `tests/phase1.test.ts`, `tests/phase2.test.ts` PASS | `PASS` |
| **REQ-05** | Security & RBAC | Admin-only protection on `/api/security/events`, `/api/security/waf-test`, `/api/security/resolve`, `/api/mandi/ingestion-logs`, and owner-only `/api/iot/readings` | Live Render verified `HTTP 401` anonymously; `tests/phase3.test.ts`, `tests/final-production.test.ts`, `tests/four-module-sprint.test.ts` PASS | `PASS` |
| **REQ-06** | Security & Rules | Strict CORS, CSP hardening, rate limiting (`429`), zero secrets in repo, Firestore rules validated | `server/securityConfig.ts`, `npx eslint firestore.rules` (`0` errors) | `PASS` |
| **REQ-07** | APMARKFED Data | Original 3 APMARKFED CSVs preserved bit-for-bit (`97` seasonal, `2,170` RBK rows, `3` null mandals) | `sha256sum` exact match; live Render health confirms `97` + `2,170` rows | `PASS` |
| **REQ-08** | APMARKFED Data | Procurement analytics, CSV/XLS/JSON export, atomic import rollback on Firestore failure | `server/procurementService.ts`, `tests/phase3.test.ts` Test 6 PASS | `PASS` |
| **REQ-09** | Marketplace & Farmer | Direct buyer verification, contact masking, produce listings, soil reports, leaf diagnoses, PMFBY drafts | `server/firestoreRepository.ts`, `tests/phase1.test.ts`, `tests/phase2.test.ts` PASS | `PASS` |
| **REQ-10** | AI / ML Forecasting | Leakage-free 7d/15d/30d walk-forward benchmark across all 5 AP priority crops (no fabricated accuracy) | `src/lib/analyticsEngine.ts`, `tests/final-production.test.ts` Test 6 PASS | `PASS` |
| **REQ-11** | **Module 1 (Live Mandi)** | Official `data.gov.in` AGMARKNET server proxy (`9ef84268`) with server-side `DATA_GOV_API_KEY` | `server.ts`, live Render `/api/agmarknet` `HTTP 200` (`91` AP records on `2026-12-25`) | `PASS` |
| **REQ-12** | **Module 1 (Live Mandi)** | Strict 5-crop normalization (`Tomato`, `Onion`, `Dry Chilli`, `Paddy`, `Maize`) without merging unrelated crops | `server/mandiIngestionService.ts`, `tests/four-module-sprint.test.ts` Test 1.1 PASS | `PASS` |
| **REQ-13** | **Module 1 (Live Mandi)** | Verified record schema (`grade`, `variety`, `unit`, `sourceRecordId`, `arrivalDate`, UTC+IST) & zero fabricated min/max spread | `server/mandiIngestionService.ts`, `tests/four-module-sprint.test.ts` Test 1.2 PASS | `PASS` |
| **REQ-14** | **Module 1 (Live Mandi)** | Complete HTTP error classification (`400`/`401`/`403`/`404`/`429`/`500`/timeout/malformed JSON) & cached stale fallback banner | `server/mandiIngestionService.ts`, `server.ts`, Test 1.4 PASS | `PASS` |
| **REQ-15** | **Module 1 (Live Mandi)** | Honest arrival analytics: explicit `"Arrival data currently unavailable from the verified source."` when omitted; real aggregation when present | `computeArrivalAnalytics`, `MarketSection.tsx`, Test 1.3 PASS | `PASS` |
| **REQ-16** | **Module 1 (Live Mandi)** | Immutable raw batch + deduplicated normalized Firestore ingestion (`server_mandi_*`) + `/api/mandi/verified` query endpoint | `MandiIngestionService`, `server.ts`, Test 1.5 PASS | `PASS` |
| **REQ-17** | **Module 1 (Live Mandi)** | Dashboard UI filters (crop/district/mandi/variety), official table columns, IST timestamp & attribution | `src/components/MarketSection.tsx`, `vite build` PASS | `PASS` |
| **REQ-18** | **Module 4 (Weather)** | Separate Open-Meteo Live/Forecast (`api.open-meteo.com`) & 5Y Archive (`archive-api.open-meteo.com`) integrations | `server/weatherService.ts`, `server.ts`, live `HTTP 200` on both endpoints | `PASS` |
| **REQ-19** | **Module 4 (Weather)** | Extended verified Open-Meteo parameters (`temperature_2m`, `humidity`, `precipitation`, `wind_speed`, `wind_direction`, `cloud_cover`, `weather_code`, `soil_moisture_0_to_1cm/1_to_3cm`) | Live verified across all 8 AP districts (`2026-12-25`) | `PASS` |
| **REQ-20** | **Module 4 (Weather)** | All 8 priority AP districts verified with accurate coordinates & invalid district/coord `400` rejection | `src/data/masterData.ts`, `server/weatherService.ts`, Test 4.1 & live 8-district probe PASS | `PASS` |
| **REQ-21** | **Module 4 (Weather)** | UTC storage + IST (`Asia/Kolkata`) display, missing-value & duplicate-date handling, retry/timeout, Firestore snapshot caching | `server/weatherService.ts`, Tests 4.2 & 4.3 PASS | `PASS` |
| **REQ-22** | **Module 4 (Weather)** | Agricultural crop weather intelligence (heat/cold stress, fungal humidity risk, harvest window, non-causality disclaimer) | `computeAgriWeatherAdvisory`, `/api/weather/intelligence`, `OverviewSection.tsx` PASS | `PASS` |
| **REQ-23** | **Module 4 (Weather)** | Weather & live mandi feature alignment into reproducible forecasting (`mergeOverlays` → `computeShortTermForecast`) | `tests/four-module-sprint.test.ts` Test 4.4 PASS | `PASS` |
| **REQ-24** | **Module 3 (Guide)** | Complete `ANDROID_RELEASE_BUILD_GUIDE.md` (zero-secret Gradle `signingConfigs`, Windows PowerShell `keytool`/`gradlew.bat`/`apksigner` commands, Play App Signing) | `/ANDROID_RELEASE_BUILD_GUIDE.md`, zero `.jks`/keystores in repo | `PASS` |
| **REQ-25** | **Module 2 (Android)** | Kotlin/Jetpack Compose Android Gradle build, unit tests & UI tests execution | No `android/` or `.kt` codebase in repository; no JDK/Android SDK in container | `BLOCKED` |
| **REQ-26** | **Module 2 (Android)** | Physical Android device (Android 10–15) end-to-end 24-workflow manual/ADB verification | No physical Android device or ADB available in container; 24-point checklist delivered | `BLOCKED` |
| **REQ-27** | **Module 3 (Android)** | Generate Debug APK (`app-debug.apk`), Signed Release APK (`app-release.apk`) & Release AAB (`app-release.aab`) | Blocked by absence of Android project source, private keystore & Android SDK | `BLOCKED` |
| **REQ-28** | **Module 3 (Android)** | Verify APK/AAB release signatures (`apksigner verify` / `jarsigner -verify`) & install on physical device | Blocked by REQ-27 and lack of local Windows/Android device environment | `BLOCKED` |

---

## Verified Completion Summary

| Scope | Passed | Blocked | Failed | Verified Completion % |
| --- | --- | --- | --- | --- |
| **Web + Backend + Cloud Firestore + AI/ML + Live Mandi (M1) + Weather (M4) + Signing Guide** | **24** | **0** | **0** | **100.0%** |
| **Android Native Execution & Physical Device / APK / AAB Artifacts (M2 + M3)** | **0** | **4** | **0** | **0.0% (Blocked externally)** |
| **Overall Multi-Platform Project Total** | **24** | **4** | **0** | **85.7%** |
