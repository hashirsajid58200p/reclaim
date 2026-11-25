# Building & Signing Release APKs

This guide covers building, signing, and verifying production Android release builds of Reclaim.

## 1. Prerequisites

- **Node.js** `>= 20.0.0`
- **JDK 17** (`JAVA_HOME` pointing to JDK 17)
- **Android SDK** Platform 35, Build Tools `35.0.0`, NDK `26.1.10909125` (`ANDROID_HOME` configured)

Install JS dependencies first:

```bash
npm ci
```

## 2. Generating a Release Keystore

Never commit release keystores to the repository (`.gitignore` excludes `*.jks`, `*.keystore`, `*.p12`, and `*.pem` while keeping only the standard public `android/app/debug.keystore`).

Generate a dedicated 4096-bit RSA keystore outside the repository:

```bash
mkdir -p ~/.keystores
keytool -genkeypair -v -storetype PKCS12 \
  -keystore ~/.keystores/reclaim-release.jks \
  -alias reclaim-release \
  -keyalg RSA -keysize 4096 -validity 10000
```

## 3. Release Signing Configuration

`android/app/build.gradle` reads release signing credentials from environment variables (or untracked Gradle properties via `findProperty(...)`):

| Primary Variable | Fallback Alias | Description |
| --- | --- | --- |
| `RECLAIM_RELEASE_STORE_FILE` | `RECLAIM_UPLOAD_STORE_FILE` | Path to your `.jks` / `.keystore` file |
| `RECLAIM_RELEASE_STORE_PASSWORD` | `RECLAIM_UPLOAD_STORE_PASSWORD` | Keystore password |
| `RECLAIM_RELEASE_KEY_ALIAS` | `RECLAIM_UPLOAD_KEY_ALIAS` | Key alias inside the keystore |
| `RECLAIM_RELEASE_KEY_PASSWORD` | `RECLAIM_UPLOAD_KEY_PASSWORD` | Key password |

> See [`.env.example`](../.env.example) for a template. Never store real credentials in tracked files.

### Unsigned vs. Signed Release Behavior

`android/app/build.gradle` **never** silently falls back to `debug.keystore` for release builds:

- **With signing env vars set:** produces a signed `android/app/build/outputs/apk/release/app-release.apk`.
- **Without signing env vars:** produces `android/app/build/outputs/apk/release/app-release-unsigned.apk`.
- **Explicit local debug-sign override (testing only):** pass `-Preclaim.allowDebugSignRelease=true` to sign a local release build with `debug.keystore`.

## 4. Building the Release APK

```bash
export RECLAIM_RELEASE_STORE_FILE="$HOME/.keystores/reclaim-release.jks"
export RECLAIM_RELEASE_STORE_PASSWORD="..."
export RECLAIM_RELEASE_KEY_ALIAS="reclaim-release"
export RECLAIM_RELEASE_KEY_PASSWORD="..."

cd android && ./gradlew testDebugUnitTest assembleRelease --no-daemon
```

## 5. ProGuard / R8 Rules

[`android/app/proguard-rules.pro`](../android/app/proguard-rules.pro) preserves:

- `com.facebook.react.turbomodule.**`
- `com.reclaim.app.ReclaimModule`, `ReclaimPackage`, and `@ReactMethod` bridge methods
- All Android manifest entrypoints (`MainActivity*`, `MainApplication`, `AppMonitorService`, `ReclaimAccessibilityService`, `ReclaimDeviceAdminReceiver`, `MidnightResetReceiver`, `WeeklySummaryReceiver`, `ReclaimWidgetProvider`, `ReclaimTileService`, `AccessibilityWatchdogWorker`)

## 6. Post-Build Verification

Verify that the compiled release APK contains **zero** `android.permission.INTERNET` entries while debug retains `INTERNET`:

```bash
# Release APK must return NO matches (exit code 1):
$ANDROID_HOME/build-tools/35.0.0/aapt2 dump permissions \
  android/app/build/outputs/apk/release/app-release.apk | grep -i INTERNET

# Debug APK retains INTERNET for Metro dev server:
$ANDROID_HOME/build-tools/35.0.0/aapt2 dump permissions \
  android/app/build/outputs/apk/debug/app-debug.apk | grep -i INTERNET
```
