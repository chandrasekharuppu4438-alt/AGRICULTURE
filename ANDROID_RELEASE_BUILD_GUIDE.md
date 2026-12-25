# ANDROID RELEASE BUILD & SIGNING GUIDE
## AgriMarket Intelligence AI 2.0

**Date:** 2026-12-25  
**Production Backend URL:** `https://agriculture-bh80.onrender.com/`  
**Repository Audited:** `https://github.com/chandrasekharuppu4438-alt/AGRICULTURE`

---

## 1. Current Repository & Environment Status (Honest Audit)

Before running Android build commands, note the verified state of this workspace:
- **Repository Codebase:** Currently contains the full-stack Web SPA + Node.js/TypeScript Express backend (`React 19`, `Vite 8`, `Express`, `Firebase Admin Cloud Firestore`). **No `android/` directory, Kotlin (`.kt`) sources, `AndroidManifest.xml`, or Gradle (`build.gradle` / `build.gradle.kts` / `gradlew.bat`) files exist in this repository yet.**
- **Container Toolchain:** JDK, `keytool`, Android SDK, `gradle`, `apksigner`, and `adb` are not installed in this Linux build container.
- **Action Required:** Open your local Android Studio / Kotlin Jetpack Compose project (or create `android/` in your local workstation checkout) and follow every step below on Windows PowerShell.

---

## 2. Prerequisites on Windows Workstation

1. **JDK 17** (Eclipse Temurin / Android Studio JBR) — verify `java -version` and `keytool -help`.
2. **Android Studio** (Ladybug / Meerkat or newer) with:
   - Android SDK Platform 35 (Android 15) & Platform 34 (Android 14)
   - Android SDK Build-Tools `35.0.0` (contains `apksigner.bat`)
   - Android SDK Platform-Tools (`adb.exe`)
3. **Production Backend Verified Online:**
   ```powershell
   Invoke-RestMethod "https://agriculture-bh80.onrender.com/api/health" | ConvertTo-Json -Depth 4
   ```
   Expected: `status: "ok"`, `persistence.driver: "firestore-admin"`, `persistence.healthy: true`.

---

## 3. Generate a Release Keystore (Windows PowerShell — Never Commit!)

Create a secure folder **outside** your Git repository (for example, `C:\Users\<YourUser>\agrimarket-keys\`):

```powershell
# 1. Create a private key directory OUTSIDE the Git repository
$KeyDir = "$env:USERPROFILE\agrimarket-keys"
New-Item -ItemType Directory -Force -Path $KeyDir | Out-Null

# 2. Generate a 4096-bit RSA PKCS12 upload/release keystore (valid 25 years)
keytool -genkeypair `
  -v `
  -storetype PKCS12 `
  -keystore "$KeyDir\agrimarket-release.keystore.jks" `
  -alias "agrimarket-release" `
  -keyalg RSA `
  -keysize 4096 `
  -validity 9125 `
  -dname "CN=AgriMarket Intelligence AI, OU=Mobile Engineering, O=AgriMarket AP, L=Guntur, ST=Andhra Pradesh, C=IN"
```

You will be prompted interactively for:
- **Keystore password** (use a 20+ character random passphrase; store it in a password manager).
- **Key password** (same as keystore password for PKCS12).

### Inspect Keystore Fingerprint (SHA-256 for Firebase App Check / Google Sign-In)
```powershell
keytool -list -v `
  -keystore "$env:USERPROFILE\agrimarket-keys\agrimarket-release.keystore.jks" `
  -alias "agrimarket-release"
```

---

## 4. Secure Gradle Signing Configuration (`app/build.gradle.kts`)

Never hardcode keystore paths, aliases, or passwords in `build.gradle.kts`. Read them strictly from **environment variables** (preferred) or ignored `keystore.properties` (never committed):

```kotlin
import java.util.Properties

val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) {
        keystorePropsFile.inputStream().use { load(it) }
    }
}

fun resolveSecret(envName: String, propName: String): String? =
    System.getenv(envName)?.takeIf { it.isNotBlank() }
        ?: keystoreProps.getProperty(propName)?.takeIf { it.isNotBlank() }

android {
    namespace = "in.agrimarket.intelligence"
    compileSdk = 35

    defaultConfig {
        applicationId = "in.agrimarket.intelligence"
        minSdk = 29          // Android 10 (API 29)
        targetSdk = 35       // Android 15 (API 35)
        versionCode = 20001
        versionName = "2.0.1"

        buildConfigField(
            "String",
            "API_BASE_URL",
            "\"https://agriculture-bh80.onrender.com/\""
        )
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            val storeFilePath = resolveSecret("AGRIMARKET_KEYSTORE_PATH", "storeFile")
            if (storeFilePath != null) {
                storeFile = file(storeFilePath)
                storePassword = resolveSecret("AGRIMARKET_KEYSTORE_PASSWORD", "storePassword")
                keyAlias = resolveSecret("AGRIMARKET_KEY_ALIAS", "keyAlias")
                keyPassword = resolveSecret("AGRIMARKET_KEY_PASSWORD", "keyPassword")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = true
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isMinifyEnabled = false
            isDebuggable = true
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}
```

### Mandatory `.gitignore` Rules (Verify Before Every Commit!)
```gitignore
*.jks
*.keystore
*.p12
*.pk8
*.pem
keystore.properties
local.properties
google-services.json
**/build/
```

---

## 5. Production HTTPS Network Security (`res/xml/network_security_config.xml`)

Enforce TLS-only communication with `https://agriculture-bh80.onrender.com/` in release builds (`cleartextTrafficPermitted="false"`):

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    <domain-config cleartextTrafficPermitted="false">
        <domain includeSubdomains="true">agriculture-bh80.onrender.com</domain>
    </domain-config>
</network-security-config>
```

Reference it in `AndroidManifest.xml`:
```xml
<application
    android:usesCleartextTraffic="false"
    android:networkSecurityConfig="@xml/network_security_config"
    ... >
```

---

## 6. Set Environment Variables & Build Commands (Windows PowerShell)

Set session-only environment variables (never echo secrets to logs or commit them):

```powershell
$env:AGRIMARKET_KEYSTORE_PATH     = "$env:USERPROFILE\agrimarket-keys\agrimarket-release.keystore.jks"
$env:AGRIMARKET_KEY_ALIAS         = "agrimarket-release"
$env:AGRIMARKET_KEYSTORE_PASSWORD = Read-Host -Prompt "Enter Keystore Password" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
$env:AGRIMARKET_KEY_PASSWORD      = $env:AGRIMARKET_KEYSTORE_PASSWORD
```

### Run Tests, Debug APK, Signed Release APK, and Signed Release AAB
```powershell
# 1. Clean build & unit tests
.\gradlew.bat clean testDebugUnitTest

# 2. Build Debug APK (for quick local debugging)
.\gradlew.bat assembleDebug

# 3. Build Signed Release APK (for direct physical device testing / sideload)
.\gradlew.bat assembleRelease

# 4. Build Signed Release AAB (required for Google Play Store)
.\gradlew.bat bundleRelease
```

### Exact Output Artifact Paths
| Artifact | Expected Path |
| --- | --- |
| Debug APK | `app\build\outputs\apk\debug\app-debug.apk` |
| Signed Release APK | `app\build\outputs\apk\release\app-release.apk` |
| Signed Release AAB | `app\build\outputs\bundle\release\app-release.aab` |
| R8 Mapping File | `app\build\outputs\mapping\release\mapping.txt` |

---

## 7. Verify Signatures (Mandatory Before Distribution)

```powershell
# Locate Android SDK apksigner
$BuildTools = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools" | Sort-Object Name -Descending | Select-Object -First 1
$ApkSigner  = Join-Path $BuildTools.FullName "apksigner.bat"

# 1. Verify Release APK signature (v2/v3 scheme)
& $ApkSigner verify --verbose --print-certs "app\build\outputs\apk\release\app-release.apk"

# 2. Verify Release AAB signature
jarsigner -verify -verbose -certs "app\build\outputs\bundle\release\app-release.aab"

# 3. Record SHA-256 checksums for audit evidence
Get-FileHash "app\build\outputs\apk\release\app-release.apk" -Algorithm SHA256
Get-FileHash "app\build\outputs\bundle\release\app-release.aab" -Algorithm SHA256
```

Expected output: `Verifies` / `jar verified.` with `Verified using v2 scheme (APK Signature Scheme v2): true` and `Verified using v3 scheme (APK Signature Scheme v3): true`.

---

## 8. Install & Test on a Physical Android Device via ADB

```powershell
# 1. Confirm USB debugging authorization
adb devices -l

# 2. Clean install signed release APK
adb install -r "app\build\outputs\apk\release\app-release.apk"

# 3. Capture runtime crash / ANR logs during manual testing
adb logcat -c
adb logcat *:E AndroidRuntime:E | Tee-Object -FilePath "android-device-errors.log"
```

---

## 9. Keystore Backup & Google Play App Signing Rules

1. **Never lose the upload keystore:** Losing it blocks Play Store updates unless Play App Signing reset is requested.
2. **Encrypted Offline Backup:** Store an encrypted copy of `agrimarket-release.keystore.jks` in two separate offline locations (e.g., encrypted USB drive + company vault / Bitwarden / 1Password).
3. **Enable Play App Signing:** When uploading `app-release.aab` to Google Play Console for the first time, opt in to **Play App Signing** so Google manages the final distribution key while your local `.jks` serves as the revocable upload key.
4. **Clear Shell Variables After Build:**
   ```powershell
   Remove-Item Env:\AGRIMARKET_KEYSTORE_PASSWORD, Env:\AGRIMARKET_KEY_PASSWORD -ErrorAction SilentlyContinue
   ```
