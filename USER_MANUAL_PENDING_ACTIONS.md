# USER MANUAL PENDING ACTIONS
## AgriMarket Intelligence AI 2.0

**Date:** 2026-12-25  
All automated Web, Backend, Cloud Firestore, Module 1 (Live Mandi), and Module 4 (Weather) changes are complete and verified locally (`43/43` tests passing, `0` TypeScript errors, clean `vite build`). The items below require your manual execution because auto-push/deploy is disabled and Android/physical device tooling exists only on your local workstation.

---

## Action 1 — Review, Commit, Push & Deploy Updated Modules 1 & 4 to Render (5 min)

Because automatic push/deploy is intentionally disabled:
1. Review changes locally:
   ```powershell
   git status
   git diff --stat
   ```
2. Commit and push to GitHub (`main` branch):
   ```powershell
   git add -A
   git commit -m "Complete Module 1 live mandi ingestion/arrivals and Module 4 weather intelligence"
   git push origin main
   ```
3. Wait for Render auto-deploy on `https://agriculture-bh80.onrender.com/`, then verify live:
   ```powershell
   Invoke-RestMethod "https://agriculture-bh80.onrender.com/api/health" | ConvertTo-Json -Depth 4
   Invoke-RestMethod "https://agriculture-bh80.onrender.com/api/weather/live?district=Guntur" | ConvertTo-Json -Depth 4
   Invoke-RestMethod "https://agriculture-bh80.onrender.com/api/agmarknet?state=Andhra%20Pradesh&commodity=Tomato" | ConvertTo-Json -Depth 4
   Invoke-RestMethod "https://agriculture-bh80.onrender.com/api/mandi/verified?state=Andhra%20Pradesh" | ConvertTo-Json -Depth 4
   ```

---

## Action 2 — Generate Private Android Release Keystore & Build Signed APK/AAB (Module 3)

*(Required on your Windows workstation where your Kotlin/Jetpack Compose Android project and Android Studio are located — see `/ANDROID_RELEASE_BUILD_GUIDE.md` for full copy-paste commands.)*

1. Create keystore **outside** the Git repository (`$env:USERPROFILE\agrimarket-keys\agrimarket-release.keystore.jks`) using `keytool`.
2. Add the environment-variable-driven `signingConfigs.create("release")` block from `/ANDROID_RELEASE_BUILD_GUIDE.md` to `app/build.gradle.kts` (zero hardcoded passwords).
3. Ensure `*.jks`, `*.keystore`, `keystore.properties`, and `local.properties` are in `.gitignore`.
4. Set `AGRIMARKET_KEYSTORE_PATH`, `AGRIMARKET_KEY_ALIAS`, `AGRIMARKET_KEYSTORE_PASSWORD`, and `AGRIMARKET_KEY_PASSWORD` in your PowerShell session.
5. Run:
   ```powershell
   .\gradlew.bat clean testDebugUnitTest assembleDebug assembleRelease bundleRelease
   ```
6. Verify signatures using `apksigner.bat verify --verbose --print-certs` and `jarsigner -verify -verbose -certs`.
7. Back up the keystore in two separate encrypted offline locations and opt in to **Google Play App Signing** before Play Console upload.

---

## Action 3 — Install & Execute Physical Android Device Testing (Module 2)

1. Connect a physical Android phone (Android 10–15) with USB Debugging enabled (`adb devices -l`).
2. Install the signed Release APK:
   ```powershell
   adb install -r "app\build\outputs\apk\release\app-release.apk"
   ```
3. Capture errors during testing:
   ```powershell
   adb logcat -c
   adb logcat *:E AndroidRuntime:E | Tee-Object -FilePath "android-device-errors.log"
   ```
4. Execute all **24 workflows** listed in `/MODULE_2_ANDROID_DEVICE_TEST_REPORT.md` (including cold launch, Telugu/English toggle, all 8 AP districts, all 5 target crops, live AGMARKNET + arrival unavailable notice, live Open-Meteo weather + harvest outlook, APMARKFED analytics, auth, offline airplane mode recovery, and CSV/XLSX/PDF export).
5. Update `/MODULE_2_ANDROID_DEVICE_TEST_REPORT.md` and `/UPDATED_REQUIREMENTS_TRACEABILITY_MATRIX.md` with your real device model, Android version, and `PASS` evidence to bring overall multi-platform verified completion from **85.7% → 100%**.

---

## Optional Security Hygiene (Recommended)
- If you have not yet completed migrating Render from static `FIREBASE_SERVICE_ACCOUNT_JSON` to Render-managed Google Cloud OIDC Workload Identity Federation, keep `FIREBASE_SERVICE_ACCOUNT_JSON` restricted strictly to Render Environment Secrets and rotate the key periodically until OIDC is enabled.
