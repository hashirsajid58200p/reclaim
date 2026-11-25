# Reclaim Architecture

Reclaim is a local-first Android digital wellbeing application built with React Native / Expo on the UI layer and native Kotlin services for usage tracking, background persistence, and limit enforcement.

## 1. High-Level Layers

```text
React Native UI (App.tsx, src/screens/*, src/components/*)
        │
        ▼
State & Services (src/context/AppContext.tsx, src/services/*)
        │  AsyncStorage (JS UI state, history, theme, profile)
        │  NativeBridge (src/services/nativeBridge.ts)
        ▼
Native Bridge (ReclaimPackage.kt, ReclaimModule.kt)
        │
        ▼
Kotlin Core & Enforcement (android/app/src/main/java/com/reclaim/app/)
  ├── SecurityHelper.kt             # EncryptedSharedPreferences + usage cursor + banking exclusions
  ├── AppMonitorService.kt          # specialUse Foreground Service + UsageEvents polling engine
  ├── ReclaimAccessibilityService.kt# Optional instant_accessibility engine (scoped packageNames)
  ├── ReclaimOverlayController.kt   # Shared countdown & block overlay controller
  ├── AccessibilityWatchdogWorker.kt# Periodic WorkManager health check & service recovery
  ├── MidnightResetReceiver.kt      # Exact midnight reset, focus end, boot & package-replace recovery
  ├── WeeklySummaryReceiver.kt      # Weekly usage summary notifications
  ├── ReclaimNotificationManager.kt # Status, warning (5m), lockout, and reset notifications
  ├── ReclaimWidgetProvider.kt      # Home screen widget
  ├── ReclaimTileService.kt         # Quick Settings Focus Mode tile
  └── ReclaimDeviceAdminReceiver.kt # Optional uninstall protection
```

## 2. Dual-Engine Android Enforcement

Android OEMs aggressively kill idle background services and revoke or unbind Accessibility services on app updates or Recents swipes. Reclaim uses a dual-engine architecture controlled by `EnforcementMode`:

1. **`banking_safe` (Default):**
   - `AppMonitorService` runs as a `FOREGROUND_SERVICE_TYPE_SPECIAL_USE` (`START_STICKY`, `stopWithTask="false"`) service using a low-priority status channel (`reclaim_status_v3`).
   - A dedicated `HandlerThread` polls `SecurityHelper.getLatestActiveForegroundPackageIncremental` every 500 ms **only while the screen is interactive and unlocked**.
   - A dynamic `BroadcastReceiver` stops the polling loop immediately on `Intent.ACTION_SCREEN_OFF` (0 wakeups while screen is off) and resets/resumes on `ACTION_SCREEN_ON` / `ACTION_USER_PRESENT`.
   - Overlays use `WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY` via `ReclaimOverlayController` and detach via `removeViewImmediate()` when dismissed.
   - `ReclaimAccessibilityService` (if bound) scopes `serviceInfo.packageNames = emptyArray()` so it never receives events for banking or unrelated apps.

2. **`instant_accessibility` (Optional Enhanced Mode):**
   - `ReclaimAccessibilityService` (`notificationTimeout="100"`, `canRetrieveWindowContent="false"`, `accessibilityFlags="flagDefault"`) dynamically populates `serviceInfo.packageNames` with tracked apps and home launchers—explicitly subtracting any `bankingExclusions` packages (unless a Focus Session is active, in which case banking exclusions are still respected at enforcement check time).
   - Overlays use `TYPE_ACCESSIBILITY_OVERLAY` (`FLAG_NOT_FOCUSABLE`).
   - `AppMonitorService` stays alive as a minimal foreground survival anchor, and `ReclaimAccessibilityService.onUnbind()` / `onDestroy()` immediately triggers `AppMonitorService.onAccessibilityUnboundFallback()` for zero-gap fallback to `UsageEvents` polling.

## 3. Persistence & Lifecycle Recovery

- **Storage Split:**
  - `AsyncStorage` (JS): App metadata, user preferences, streaks, and UI settings (`src/services/storage.ts`).
  - `EncryptedSharedPreferences` + private fallback (`SecurityHelper.kt`): Authoritative native lock states (`locked_apps_json`, daily lock flags, category limit caps/locks, downtime config, focus session timestamps, banking exclusions, and theme tokens). Backed by Android Keystore (`AES256_GCM` master key, `AES256_SIV` keys, `AES256_GCM` values).
- **Direct-Boot Safety:** Native receivers avoid `directBootAware` so `EncryptedSharedPreferences` is never accessed before first unlock; recovery triggers on `BOOT_COMPLETED`, `QUICKBOOT_POWERON`, `USER_UNLOCKED`, `MY_PACKAGE_REPLACED`, `TIME_SET`, and `TIMEZONE_CHANGED`.
- **Midnight & Focus Alarms:** `MidnightResetReceiver` schedules exact `RTC_WAKEUP` alarms (when `SCHEDULE_EXACT_ALARM` is granted, with safe inexact fallback otherwise) for `12:00 AM` local resets and focus session expiration.
- **Launcher Icon Stability:** Dynamic themed launcher icons use `<activity-alias>` entries (`MainActivityLight`, `MainActivityDark`, and per-theme light/dark aliases) disabled by default (`dynamicIconEnabled: false`) and only toggled on explicit user opt-in with an `alreadyExact` short-circuit in `MainActivity.kt` so OS dark-mode changes do not terminate the process.

## 4. JS/TS Source Organization (`src/`)

- `src/context/AppContext.tsx`: Coordinates permissions, installed/tracked apps, live usage polling, midnight rollover, focus sessions, and native bridge synchronization.
- `src/services/`:
  - `nativeBridge.ts`: Typed wrapper over `NativeModules.ReclaimModule` with Android-safe error handling.
  - `storage.ts`: `AsyncStorage` persistence, daily/weekend limit math, midnight reset, and native sync.
  - `exportService.ts`: Offline HTML-to-PDF (`expo-print`) and plain-text usage report generation/sharing.
  - `motivationEngine.ts`: Offline deterministic daily copy selection from `src/data/motivationMessages.json`.
  - `profileAvatar.ts`: Local avatar crop/dimension resolution and temp-file cleanup.
  - `haptics.ts`: Unified haptic cue dispatcher.
- `src/components/`: Grouped into `charts/`, `modals/`, `navigation/`, and atomic `ui/` primitives.
- `src/theme/tokens.ts`: Five-theme palette definitions (`glacier` default, `coral`, `ocean`, `mint`, `apricot`), light/dark surfaces, semantic tokens, radii, spacing, and typography scale.
