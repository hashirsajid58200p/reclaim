# Permissions, Privacy & Banking Compatibility

Reclaim is built around strict local-only privacy: **all screen-time data, app limits, focus sessions, and profile preferences stay on your device.**

## 1. Zero-`INTERNET` Release Guarantee

- [`android/app/src/main/AndroidManifest.xml`](../android/app/src/main/AndroidManifest.xml) does **not** declare `android.permission.INTERNET`.
- [`android/app/src/debug/AndroidManifest.xml`](../android/app/src/debug/AndroidManifest.xml) declares `INTERNET` exclusively for debug builds so Metro / React DevTools can connect during development.
- [`android/app/src/release/AndroidManifest.xml`](../android/app/src/release/AndroidManifest.xml) adds:
  ```xml
  <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />
  ```
  guaranteeing that even if a transitive dependency declares `INTERNET`, the merged release manifest strips it completely.

### Verifying Zero `INTERNET` on Any Release APK

```bash
$ANDROID_HOME/build-tools/35.0.0/aapt2 dump permissions \
  android/app/build/outputs/apk/release/app-release-unsigned.apk | grep -i INTERNET
# Expected: zero output (exit code 1)
```

## 2. Android Manifest Permissions Reference

| Permission | Required? | Why Reclaim Requests It |
| --- | --- | --- |
| `PACKAGE_USAGE_STATS` | Core | Queries `UsageStatsManager` for daily/weekly/monthly usage totals and incremental `UsageEvents` foreground detection. |
| `SYSTEM_ALERT_WINDOW` | Core (`banking_safe`) | Displays the 10-second countdown pill and block overlay from `AppMonitorService` without requiring Accessibility to stay active. |
| `BIND_ACCESSIBILITY_SERVICE` | Optional (`instant_accessibility`) | Allows `ReclaimAccessibilityService` to detect foreground window transitions immediately for tracked apps. |
| `QUERY_ALL_PACKAGES` | Core | Discovers installed launcher apps for limit selection and detects installed banking/2FA apps for automatic exclusion. |
| `FOREGROUND_SERVICE` & `FOREGROUND_SERVICE_SPECIAL_USE` | Core | Keeps `AppMonitorService` alive with a silent status notification (`reclaim_status_v3`) so limits hold across Recents swipes and OEM background pressure. |
| `SCHEDULE_EXACT_ALARM` | Recommended | Fires exact `12:00 AM` daily limit resets and focus session completion alarms even under Doze. |
| `RECEIVE_BOOT_COMPLETED` | Core | Restores monitoring and alarms after reboot or package update (`BOOT_COMPLETED`, `USER_UNLOCKED`, `MY_PACKAGE_REPLACED`). |
| `POST_NOTIFICATIONS` | Optional | Shows 5-minute warning alerts, lockout notices, midnight reset summaries, and foreground service status. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Recommended | Prevents OEM battery savers from killing `AppMonitorService` mid-day. |
| `VIBRATE` | Optional | Drives tactile mechanical haptic feedback on supported controls and lockout stamps. |
| `CAMERA` | Optional | Captures a local profile avatar photo when you choose to take a picture in Profile settings. |
| `READ_EXTERNAL_STORAGE` (`maxSdkVersion="32"`) / `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="28"`) | Legacy OS only | Scoped solely to older Android versions for local avatar import and report export. |

## 3. Banking, Wallet & 2FA App Compatibility

Many banking and financial applications implement Runtime Application Self-Protection (RASP) or fraud-detection heuristics that refuse to launch—or display security warnings—when third-party Accessibility services are active or inspecting windows.

Reclaim protects banking compatibility at three levels:

1. **Default `banking_safe` Enforcement Mode:**
   - Uses `AppMonitorService` (`UsageEvents` + `TYPE_APPLICATION_OVERLAY`) instead of an active Accessibility listener.
   - When `ReclaimAccessibilityService` is enabled in system settings while `banking_safe` is active, Reclaim clears `serviceInfo.packageNames = emptyArray()` so Accessibility window events are not dispatched.
2. **Non-Intrusive Accessibility Configuration:**
   - [`accessibility_service_config.xml`](../android/app/src/main/res/xml/accessibility_service_config.xml) explicitly sets:
     - `android:canRetrieveWindowContent="false"`
     - `android:accessibilityFlags="flagDefault"` (never `flagRetrieveInteractiveWindows`)
     - `android:accessibilityEventTypes="typeWindowStateChanged"`
   - Reclaim never reads `rootInActiveWindow`, never logs keystrokes, never captures screenshots, and never attempts to read or bypass `FLAG_SECURE` protected windows.
   - Overlays always use `WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE`.
3. **Automatic & User-Managed Banking Exclusions:**
   - `SecurityHelper.getDetectedBankingPackages()` scans installed launcher apps against known banking/fintech/wallet/2FA prefixes and keywords (e.g., Payoneer, PayPal, Binance, Google Wallet, Bitwarden, Authenticator, regional banks) and seeds `excluded_banking_packages`.
   - Excluded apps are omitted from `ReclaimAccessibilityService`'s monitored `packageNames` and skipped during Focus Session / Downtime overlay checks (unless you explicitly placed a daily/category allowance on that package and it was reached).
   - You can customize excluded apps anytime in **Settings -> Banking & Finance Exclusions**, or switch between `banking_safe` and `instant_accessibility` in **Settings / Permissions**.

> **Note:** Some strict RASP banking apps refuse to run if *any* Accessibility service (including unrelated third-party apps) is enabled in Android Accessibility settings, or if the app is running a `debuggable` build. Reclaim's Diagnostics panel surfaces `otherEnabledAccessibilityServices` to help you spot unrelated Accessibility services, and release APKs built with `assembleRelease` have `debuggable=false`.
