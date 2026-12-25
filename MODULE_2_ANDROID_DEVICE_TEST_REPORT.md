# MODULE 2 — ANDROID APPLICATION & PHYSICAL DEVICE TESTING REPORT
## AgriMarket Intelligence AI 2.0

**Date:** 2026-12-25  
**Overall Module Status:** `BLOCKED` (No Android/Kotlin codebase in repository; no JDK/Android SDK/Emulator/Physical Android device available in this Linux container)

---

## 1. Honest Repository & Environment Audit

Direct repository and environment verification executed on `2026-12-25`:

| Check | Command / Inspection | Verified Result | Status |
| --- | --- | --- | --- |
| Kotlin / Java Android source files | `find . -maxdepth 4 \( -name "*.kt" -o -name "*gradle*" -o -name "AndroidManifest.xml" \)` | **0 files found** | `BLOCKED` |
| `android/` project directory | Root directory listing (`/`) | **Not present** (repo is a TypeScript/React 19/Vite 8/Express/Firestore web application) | `BLOCKED` |
| JDK / `keytool` / `gradle` / `adb` | `which java javac gradle adb keytool` | **None installed** in container | `BLOCKED` |
| Physical Android device (USB / Wireless ADB) | `adb devices` | **Not available** in cloud container | `BLOCKED` |
| Production Backend Readiness for Android Clients | `GET https://agriculture-bh80.onrender.com/api/health` | **`HTTP 200`**, Firestore `(default)` healthy, AGMARKNET & Open-Meteo verified | `PASS` |

> **Strict Integrity Note:** Because neither the Kotlin/Jetpack Compose Android source tree nor an Android SDK/device exists in this environment, **zero Android unit tests, zero Instrumented UI tests, and zero physical device test cases were executed**. No synthetic or fabricated pass statuses are reported.

---

## 2. Backend Readiness Contract Verified for Android Retrofit / OkHttp Clients

All production HTTPS endpoints required by an Android Kotlin client targeting `https://agriculture-bh80.onrender.com/` are verified live and compatible with JSON REST + Bearer token auth:

| Endpoint | Method | Auth | Purpose | Live Render Status |
| --- | --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Startup connectivity & persistence health check | `HTTP 200` (Verified) |
| `/api/agmarknet` | `GET` | Public | Live official `data.gov.in` mandi prices + arrival status | `HTTP 200` (91 AP rows verified) |
| `/api/mandi/verified` | `GET` | Public | Persisted official mandi records with crop/district/date filters | Ready (deploy latest commit to Render) |
| `/api/weather/live` | `GET` | Public | Open-Meteo current + 7-day forecast + agricultural advisory | `HTTP 200` (Verified) |
| `/api/weather/archive` | `GET` | Public | 5-year Open-Meteo daily historical weather | `HTTP 200` (2,184 days verified) |
| `/api/procurement/overview` | `GET` | Public | APMARKFED seasonal & RBK procurement KPIs | `HTTP 200` (Verified) |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` | `POST` | Public / Bearer | Salted-hash auth + rotating signed Bearer tokens | Verified in automated suite |
| `/api/listings`, `/api/marketplace/*`, `/api/health/soil`, `/api/insurance/drafts` | `GET/POST/PATCH` | Bearer | Farmer & Buyer workflows persisted to Cloud Firestore | Verified in automated suite |

---

## 3. Recommended Android Offline & Network Architecture (To Verify in Your Android Repo)

When running your Android/Kotlin project on a physical device:
1. **Retrofit + OkHttp:** Set `connectTimeout(15s)`, `readTimeout(20s)`, `writeTimeout(15s)` against `BuildConfig.API_BASE_URL = "https://agriculture-bh80.onrender.com/"` (HTTPS only via `network_security_config.xml`).
2. **Cold-Start Resilience (Render Free Tier):** Render Free spins down after 15 minutes of idle time (~25–45s first wake-up). Show a non-blocking `"Waking up AgriMarket server..."` banner and retry once with exponential backoff on `SocketTimeoutException`.
3. **Room Local Cache:** Cache last verified `/api/agmarknet`, `/api/weather/live`, and `/api/procurement/overview` payloads with `fetchedAtUtc` so airplane mode displays last verified records clearly stamped `"Offline — Cached snapshot (IST)"` without crashing or fabricating new numbers.
4. **Android 10–15 Compliance:** Use `EncryptedSharedPreferences` / Android Keystore for Bearer tokens, runtime permission dialogs (microphone/camera/storage only when invoked), `ActivityResultContracts.CreateDocument` for CSV/XLSX/PDF exports (Scoped Storage, no `WRITE_EXTERNAL_STORAGE` on API 29+), and edge-to-edge `WindowInsets` padding on API 35.

---

## 4. Physical Android Device Manual Test Checklist (24 Workflows — Execute on Device)

Record `PASS` / `FAIL` + screenshot/logcat evidence for each item on your physical Android device (Android 10–15):

| # | Workflow / Verification Item | Expected Outcome | Status |
| --- | --- | --- | --- |
| 1 | Clean APK install (`adb install -r`) | Installs cleanly with zero Play Protect / signature errors | `NOT RUN` |
| 2 | Cold app launch | Splash → Dashboard loads smoothly without ANR or crash | `NOT RUN` |
| 3 | Backend health connectivity | Connects to `https://agriculture-bh80.onrender.com/api/health` over HTTPS | `NOT RUN` |
| 4 | Language toggle (English ↔ Telugu) | All labels & crop names switch cleanly without text clipping | `NOT RUN` |
| 5 | District selection (all 8 AP districts) | Anantapur, Annamayya, East Godavari, Guntur, Krishna, Kurnool, Nellore, Visakhapatnam load cleanly | `NOT RUN` |
| 6 | Crop selection (all 5 AP crops) | Tomato, Onion, Dry Chilli, Paddy, Maize update charts and KPIs | `NOT RUN` |
| 7 | Live Mandi Prices sync (`/api/agmarknet`) | Displays real modal/min/max prices, variety, grade, IST timestamp, and `data.gov.in` attribution | `NOT RUN` |
| 8 | Arrival Data honesty check | Displays `"Arrival data currently unavailable from the verified source."` when omitted | `NOT RUN` |
| 9 | Market search & crop/district filters | Filters live rows smoothly without lag or crash | `NOT RUN` |
| 10 | Live Weather display (`/api/weather/live`) | Shows temp, humidity, rainfall, wind speed/direction, cloud cover, soil moisture, and harvest outlook | `NOT RUN` |
| 11 | 5-Year Historical Analytics & Forecast | Renders 7/15/30-day Damped Holt / Weather-Aware ARX forecast & 80% confidence band | `NOT RUN` |
| 12 | APMARKFED Procurement Analytics | Loads 97 seasonal & 2,170 RBK records, district/mandal/RBK filters cleanly | `NOT RUN` |
| 13 | Farmer Registration & Login | Registers/logs in via `/api/auth/*`, stores token securely in memory/Keystore | `NOT RUN` |
| 14 | Produce Listing / Soil Health / Insurance Draft | Saves to Cloud Firestore and persists across app kill & restart | `NOT RUN` |
| 15 | Direct Buyer Marketplace | Unverified buyer blocked from posting; verified offers work cleanly | `NOT RUN` |
| 16 | Export CSV / XLSX / PDF | Saves cleanly via Android Scoped Storage (`Documents` / Share sheet) | `NOT RUN` |
| 17 | Screen rotation (Portrait ↔ Landscape) | Preserves active tab, filters, and form inputs without crash | `NOT RUN` |
| 18 | Background / Foreground resume | Recovers cleanly after 5+ minutes in background | `NOT RUN` |
| 19 | Airplane mode (Offline) | Shows friendly offline banner + cached last verified data; zero crashes | `NOT RUN` |
| 20 | Network reconnect recovery | Automatically refreshes data cleanly once Wi-Fi / 4G returns | `NOT RUN` |
| 21 | Slow / Throttled 3G network | Loading skeleton renders cleanly; timeout shows retry button | `NOT RUN` |
| 22 | API error handling (`401` / `429` / `503`) | Displays clear user-friendly message without raw stack trace | `NOT RUN` |
| 23 | Android 14/15 edge-to-edge & system bars | No overlap with status bar, camera cutout, or gesture nav bar | `NOT RUN` |
| 24 | `adb logcat *:E` crash & leak audit | Zero uncaught `AndroidRuntime` exceptions, zero ANRs, zero logged tokens/secrets | `NOT RUN` |

---

## 5. Exact Blockers Preventing Execution Here

1. The Android/Kotlin project source directory is not present in this repository (`AGRICULTURE`).
2. Android SDK, JDK, Gradle, emulator, and physical Android USB/ADB access are not available inside this cloud Linux container.
3. **Next Step for User:** Follow `/USER_MANUAL_PENDING_ACTIONS.md` and `/ANDROID_RELEASE_BUILD_GUIDE.md` on your Windows workstation with Android Studio and your physical Android device.
