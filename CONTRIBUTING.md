# Contributing to Reclaim

Thank you for helping improve Reclaim. Because Reclaim enforces Android app limits and runs background system services, please follow these setup and compatibility guidelines before opening a pull request.

## Prerequisites

- **Node.js** `>= 20.0.0` (with npm)
- **JDK 17** (`JAVA_HOME` configured; do **not** hardcode `org.gradle.java.home` in `android/gradle.properties`)
- **Android SDK** Platform 35 and Build Tools `35.0.0` (`ANDROID_HOME` configured)
- **Python 3** with `Pillow` (`pip install pillow`) when running or verifying brand asset sync

## Local Setup

1. Clone the repository and install JavaScript dependencies:
   ```bash
   npm ci
   ```
   > **Note:** The repository includes `.npmrc` with `legacy-peer-deps=true` for React 19 + NativeWind v4 compatibility. Keep this setting intact.
2. Configure your local Android SDK path in an untracked `android/local.properties` file:
   ```properties
   sdk.dir=/path/to/Android/Sdk
   ```
3. Build and run on a connected Android device or emulator:
   ```bash
   npm run android
   ```

## Required Verification Checks

Run all checks below before submitting a pull request:

```bash
# 1. TypeScript check (no JS emitted)
npm run tsc

# 2. Full Jest test suite
npm test -- --watchAll=false --ci

# 3. Brand asset verification
python3 scripts/sync_logos.py --check

# 4. Android JUnit tests & debug build
cd android && ./gradlew testDebugUnitTest assembleDebug --no-daemon
```

## Coding & Architecture Conventions

- **Conventional Commits:** Prefix commit messages with `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, or `chore:`.
- **Zero Secrets or Machine Paths:** Never commit `.env` files, release keystores (`*.jks`, `*.keystore`, `*.p12`, `*.pem`), `android/local.properties`, compiled `index.android.bundle` files, or local machine paths.
- **Android `ComponentName` Stability:** Never change `applicationId` / `namespace` (`com.reclaim.app`) or move manifest-declared Kotlin classes (`MainActivity`, `MainApplication`, `AppMonitorService`, `ReclaimAccessibilityService`, `ReclaimDeviceAdminReceiver`, `MidnightResetReceiver`, `WeeklySummaryReceiver`, `ReclaimWidgetProvider`, `ReclaimTileService`, `AccessibilityWatchdogWorker`, `ReclaimPackage`, `ReclaimModule`) out of package `com.reclaim.app`. Moving them breaks existing Accessibility grants, Device Admin grants, widgets, and Quick Settings tiles on upgrade.
- **Offline Privacy:** Never introduce `INTERNET` permission to `main` or `release` manifests, analytics SDKs, or remote network calls.
- **Brand Assets:** Edit vector/master assets under `brand/` and run `python3 scripts/sync_logos.py` rather than hand-editing generated PNGs under `assets/brand/` or launcher XMLs.

## Pull Request Process

1. Keep changes focused and scoped to a single concern.
2. Update relevant documentation under `docs/` and tests under `src/__tests__/` or `android/app/src/test/` when changing behavior.
3. Complete the checklist in [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).
