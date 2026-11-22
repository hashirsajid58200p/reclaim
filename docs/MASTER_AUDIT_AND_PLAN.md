# BLACKOUT — MASTER DEEP AUDIT & 2x-VERIFIED IMPLEMENTATION PLAN

- **Project**: Blackout (`com.blackout.app`, React Native 0.81.5 / Expo SDK 54 / Kotlin Android Native Module & AccessibilityService)
- **Workspace**: `/home/hashirsajid58200p/Documents/Coding/Projects/apps/blackout`
- **Connected Physical Test Device**: Infinix X6833B (`10275333B5001336`), Android 14 (API 34, `targetSdk=35`), XOS `X6833B-H894DEFGHI-U-GL-250217V908`
- **Verification Status**: **Pass 1 (`verifier-1`) & Pass 2 (`verifier-2`) Complete — 100% Line-Verified Against Source, Tests, and Live Device Telemetry**

---

# Part 1: Executive Summary & Live Device Findings (Infinix X6833B `10275333B5001336`)

## 1.1 Executive Summary of the Core Failures Reported by User

1. **"Digital Wellbeing or is app ki timing match nhi kr rhi" (Screen-Time Mismatch vs Android Digital Wellbeing)**:
   - **Smoking-Gun Root Cause (`B-01`)**: `SecurityHelper.getUsageEventsMap()` (`SecurityHelper.kt:533-534, 574-637`) tracks only a single scalar `var currentPkg: String? = null` without tracking resumed activity class names (`event.className`). During standard intra-app activity transitions (`ActivityA` -> `ActivityB` in the same package, e.g., Instagram `ModalActivity` -> `InstagramMainActivity`), `ActivityB` emits `ACTIVITY_RESUMED` first and ~200–500ms later `ActivityA` emits `ACTIVITY_STOPPED`. Seeing `currentPkg == pkg`, lines `584-592` execute `currentPkg = null; currentStart = 0L`, **dropping the rest of the user's active session in `ActivityB`**!
   - **Live Device Proof (`DEV-04`)**: Across **5,098 raw usage events** dumped from `adb -s 10275333B5001336 shell dumpsys usagestats` today (`2026-11-22`), **82 intra-app activity transitions** wiped out **1h 18m (4,680 seconds)** of screen time:
     - **Instagram (`com.instagram.android`)**: Blackout reported **57m 01s** (`3,421s`) vs true component-aware foreground usage **2h 08m 42s** (`7,722s`) / Digital Wellbeing bucket **2h 15m 52s** — **−1h 11m 41s (−55.7%) lost**!
     - **Chrome (`com.android.chrome`)**: Blackout reported **51m 48s** vs true **56m 21s** (**−4m 33s lost**).
     - **YouTube (`com.google.android.youtube`)**: Blackout reported **1h 25m 58s** vs true **1h 27m 51s** (**−1m 53s lost**).
     - **WhatsApp (`com.whatsapp`)**: Blackout reported **4m 04s** vs true **5m 18s** (**−1m 14s / −23.3% lost**).
   - **Secondary Timing Leaks (`B-02`, `B-03`, `B-04`)**:
     - `ACTIVITY_RESUMED` for ignored system packages (`android` Share/Resolver, `permissioncontroller`, `systemui`) executes `continue` at `SecurityHelper.kt:595-597` *before* closing `currentPkg`, billing system dialog time to the previous app.
     - On the user's Infinix X6833B running dual launchers (`bitpit.launcher` Niagara Launcher as default home + `com.transsion.XOSLauncher` as stock Quickstep/Recents provider), `BlackoutModule.getDayUsageStats()` (`line 395`) queries `CATEGORY_HOME` with `MATCH_DEFAULT_ONLY` (finding only `bitpit.launcher`) and filters with case-sensitive `pkg.contains("launcher")` (`line 411`), which returns `false` for `"com.transsion.XOSLauncher"` (capital `L`)!

2. **"Jin app pr limit hai woh chalti rehti hain / Restart k baad session break ho jata hai" (Limited Apps Keep Running & Sessions Break on Restart/Midnight/Reboot)**:
   - **Root Cause 1 — Frozen Live Usage Timer Inside Open Apps (`B-01`)**: When an intra-app transition sets `currentPkg = null`, the trailing open-session closure at `SecurityHelper.kt:642` (`if (currentPkg != null && currentStart > 0L ...) addDuration(currentPkg!!, currentStart, endTime)`) is **skipped**. As a result, `SecurityHelper.getTodayPackageUsage()` returns a frozen value for the entire 10–60+ minutes the user stays in `ActivityB`, so `BlackoutAccessibilityService.isAppBlocked()` never triggers!
   - **Root Cause 2 — Fatal Day-2 Early `return false` in `isAppBlocked()` (`D-01`)**:
     - `StorageService.addTrackedApp()` (`src/services/storage.ts:313`) sets `lockExpirationTimestamp: nextMidnight` on newly added *unlocked* apps (`isLocked: false`).
     - Even when `SecurityHelper.resetMidnightLocks()` runs at midnight (`SecurityHelper.kt:331-340`), it resets `lockExpirationTimestamp = 0L` **but leaves `lockDate` set to yesterday's date string (`"YYYY-MM-DD"`)**.
     - On Day 2, `BlackoutAccessibilityService.isAppBlocked()` (`BlackoutAccessibilityService.kt:500-526`) either sees yesterday's `lockExpirationTimestamp` (if the midnight alarm was delayed/killed) OR re-computes `lockExpirationTimestamp = yesterday's lockDate + 1 day` (`lines 501-521`), evaluates `if (lockExpirationTimestamp > 0L && now >= lockExpirationTimestamp)` as `true` (`line 523`), and **executes `return false` at line 525 BEFORE reaching the `dailyLimitMs` check at lines 539-550**! Every limited app runs all day without ever locking!
   - **Root Cause 3 — Prior Today Usage Ignored When Setting a Limit (`E-02`, `DEV-05`)**:
     - `StorageService.addTrackedApp()` (`src/services/storage.ts:293-310`) sets `initialUsageMs: initialUsage` and `usedTodayMs: 0`. On the live device (`/tmp/blackout_audit_home_chrome.png`), adding a `30m` limit to Chrome (already used `52m` today) displayed `Chrome — 52m` under **App activity** and `Chrome — 0m of 30m • 30m left` under **App limits** right below it, allowing 30 *additional* minutes on top of 52m!
   - **Root Cause 4 — JS/Native Sync Races on App Restart (`E-01`, `E-03`, `E-04`)**:
     - `StorageService.getTrackedApps()` (`storage.ts:153-166`) calls `applyMidnightResetIfNeeded()` *before* `NativeBridge.getLockedApps()`, overwriting native `locked_apps_json` at line 238 before reading native locks, and requires `nativeApp.lockDate === getTodayDateString()` even though `SecurityHelper.lockPackage()` (`SecurityHelper.kt:674-680`) never updates `lockDate`!
     - `AppContext.refreshDataUnlocked()` (`AppContext.tsx:300-374`) pushes stale `loadedApps` from `AsyncStorage` to Native *before* `refreshUsageStats()` runs, never calls `refreshFocusSession()`, and never syncs `categoryLimits`.

3. **"Background ma chalta chalta band ho jati hai" (App & Accessibility Service Dying in Background)**:
   - **Live Device Proof (`DEV-01`, `DEV-06`, `A-01`, `D-02`)**:
     - On initial inspection of `10275333B5001336`, `com.blackout.app` was dead (`pidof` empty) and `dumpsys accessibility` showed `BlackoutAccessibilityService` in **`Crashed services:{{com.blackout.app/com.blackout.app.BlackoutAccessibilityService}}`** with a **`DEAD`** system binding (`ConnectionRecord{... CR FGSA CAPS DEAD}`).
     - **Why it crashed**: Navigating to the **Settings** tab immediately throws `ReferenceError: Property 'insets' doesn't exist` at `src/screens/SettingsScreen.tsx:236` (`FATAL EXCEPTION: mqt_native_modules`), crashing the shared `com.blackout.app` process. When an AccessibilityService's process crashes, Android's `AccessibilityManagerService` marks it in `Crashed services` and permanently unbinds it.
     - **Why the user is never warned after relaunch**: When `com.blackout.app` is relaunched while `BlackoutAccessibilityService` is in `Crashed services` (`BlackoutAccessibilityService.instance == null`), `BlackoutModule.hasAccessibilityPermission()` (`BlackoutModule.kt:155-163`) falls back to checking `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` (which still contains the component string!), falsely returning `true` and hiding the `Permissions required` banner on `HomeScreen`!
     - **Why Infinix XOS kills the background process (`DEV-02`, `D-02`)**: XOS `Hiber` (`I Hiber/config: pkgName: com.blackout.app uid: 10255 add to third app list`) kills background processes that do not run an active `startForeground()` service notification. `BlackoutAccessibilityService.onServiceConnected()` (`lines 226-234`) never calls `startForeground()` and does not override `onTaskRemoved()`.

4. **"Blocked overlay show hota hai kisi locked app pr or phir gayab ho jata hai" (Blocked Overlay Appears and Vanishes)**:
   - **Root Cause 1 — Soft Keyboard / System Window Event Immediately Hides Overlay (`C-01`)**:
     - When `enforceBlock(pkg)` displays the full-screen overlay over a locked app (e.g., Instagram, WhatsApp), the soft keyboard (`com.google.android.inputmethod.latin`) automatically closes and emits `TYPE_WINDOW_STATE_CHANGED`.
     - Because `isIgnoredPackage()` (`BlackoutAccessibilityService.kt:404-412`) does not ignore IME/keyboard packages, `android`, `permissioncontroller`, `packageinstaller`, or `resolver`, `onAccessibilityEvent` overwrites `currentForegroundPackage` at line 302, sees `isAppBlocked(imePkg) == false` at line 338, and **executes `hideOverlay()` at line 343** (`if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage != eventPkg && !isTransitioningToHome) hideOverlay()`) within **< 500ms** of the overlay appearing!
   - **Root Cause 2 — `isTransitioningToHome` Permanently Stuck `true` (`C-02`)**:
     - When `autoDismissRunnable` (at 6s) or the `"Go to Home screen"` button sets `isTransitioningToHome = true` and `safetyNetRunnable` (`lines 194-201`) calls `hideOverlay()`, `hideOverlay()` (`lines 1089-1112`) cancels `safetyTimeoutRunnable` **without resetting `isTransitioningToHome = false` or `lastBlockedPackage = null`**. When the user re-opens the locked app, `enforceBlock()` hits lines `351-352` (`if (lastBlockedPackage == packageName && lastBlockedMode == mode && (overlayView?.visibility == View.VISIBLE || isTransitioningToHome)) return`) and **returns early forever without showing the overlay**!
   - **Root Cause 3 — `safetyTimeoutRunnable` Unconditionally Hides Overlay at 12s (`C-03`)**:
     - At `t = 12s`, `safetyTimeoutRunnable` (`lines 126-132`) unconditionally calls `hideOverlay()` even if `sendToHome()` failed or the user re-entered/stayed inside the blocked app between 6s and 12s.

---

# Part 2: Complete 2x-Verified Bug & Imperfection Catalog

Every issue below has been independently verified in **Pass 1 (`verifier-1`)** and **Pass 2 (`verifier-2`)** against exact file paths, line numbers, compiler/test outputs, and live device state.

## Category A: Build, TypeScript, Jest Test & Config/Asset Failures

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **A-01** | **CRITICAL** | `src/screens/SettingsScreen.tsx:1-13, 112, 236, 1069, 1210`<br>`src/screens/StatsScreen.tsx:1-12, 611`<br>`src/screens/AddAppScreen.tsx:1-14, 44, 526` | `SettingsScreen.tsx:236` evaluates `paddingTop: insets.top + 12` without importing or calling `useSafeAreaInsets()`. Causes `tsc` error `TS2304: Cannot find name 'insets'` and 100% reproducible live device crash (`ReferenceError: Property 'insets' doesn't exist`) when tapping the Settings tab, which kills the process and puts `BlackoutAccessibilityService` into `Crashed services`. Additionally, `SettingsScreen.tsx:236` and `StatsScreen.tsx:611` lack the Android `StatusBar.currentHeight \|\| 0` fallback, and bottom sheets in `SettingsScreen.tsx:1069, 1210` and `AddAppScreen.tsx:526` use fixed `24px` bottom padding without `Math.max(insets.bottom, 24)`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **A-02** | **CRITICAL** | `src/services/storage.ts:81, 83`<br>`src/__tests__/auditRegression.test.ts:7-26, 168`<br>`src/__tests__/settingsRedesign.test.ts:8-16` | `StorageService.getSettings()` defines `enforcementPaused: false` twice in the same object literal (`line 81` before `...parsed` and `line 83` after `...parsed`), causing `TS1117` in `npx tsc --noEmit` and crashing 5 Jest test suites (`theme`, `streak`, `settingsRedesign`, `motivationEngine`, `auditRegression`). Furthermore, `auditRegression.test.ts:168` asserts `expect(loaded.enforcementPaused).toBe(true)` even though pause enforcement was retired and sanitized to `false`, and partial `NativeBridge` mocks in `auditRegression.test.ts:7-26` (missing `getLockedApps`) and `settingsRedesign.test.ts:8-16` (missing `resumeEnforcement`, `syncCategoryLimits`) throw `TypeError` once `TS1117` is fixed unless optional chaining `NativeBridge.method?.()` is used in `storage.ts`. | **Pass 1**: Verified<br>**Pass 2**: Verified + Enhanced (caught partial mock `TypeError` in `storage.ts`) |
| **A-03** | **HIGH** | `src/__tests__/branding.test.ts:85, 96`<br>`src/__tests__/theme.test.ts:47-48`<br>`app.json:14`<br>`android/app/src/main/res/values/colors.xml:2`<br>`src/theme/tokens.ts:184-185` | Dark mode background and surface tokens were updated to pure AMOLED black `#000000` in `app.json:14`, `colors.xml:2`, and `tokens.ts:184-185`, but `branding.test.ts:85, 96` still asserts `#151515` and `theme.test.ts:47-48` still asserts `#151515` and `#272727`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **A-04** | **HIGH** | `tailwind.config.js:96-110`<br>`src/screens/AddAppScreen.tsx:561, 644, 689`<br>`src/screens/HomeScreen.tsx:1076, 1125` | `tailwind.config.js` maps `display-bold` (`line 97`) and `body-bold` (`line 104`) to `["Inter-SemiBold"]` instead of `["Inter-Bold"]`, and maps `mono`, `mono-regular`, `mono-medium`, `mono-semibold`, and `mono-bold` (`lines 105-109`) all to `["Inter-Regular"]`. Numeric steppers/displays using `font-mono-bold` render in regular 400 weight and lack `fontVariant: ["tabular-nums"]`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **A-05** | **MEDIUM** | `src/context/AppContext.tsx:49-52, 183-195, 703-706`<br>`src/screens/HomeScreen.tsx:9, 30`<br>`src/screens/AddAppScreen.tsx:8`<br>`src/screens/StatsScreen.tsx:7`<br>`src/screens/SettingsScreen.tsx:10, 40` | `AppContext.tsx` eagerly `require()`s 6 unused legacy PNG files (`favico_logo_*.png`, `master_logo_*.png`, `adaptive_icon_*.png`); screens contain unused `Image`, `Lock`, and `ShieldAlert` imports. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

## Category B: Digital Wellbeing Usage Timing Parity

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **B-01** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/SecurityHelper.kt:533-534, 574-637` | `getUsageEventsMap()` tracks only `var currentPkg: String? = null` without tracking resumed activity class names (`activeClasses`). When `ActivityB` in `pkg` emits `ACTIVITY_RESUMED` and `ActivityA` in `pkg` emits `ACTIVITY_STOPPED` (or `ACTIVITY_PAUSED`) ~200–500ms later, lines `574-592` set `currentPkg = null; currentStart = 0L`, dropping the rest of `ActivityB`'s foreground session AND skipping the trailing open-session addition at line `642` (freezing live usage so limited apps never lock while open). Proven on `10275333B5001336` across 82 intra-app transitions today (**1h 18m lost**). | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **B-02** | **HIGH** | `android/app/src/main/java/com/blackout/app/SecurityHelper.kt:594-597` | In `UsageEvents.Event.ACTIVITY_RESUMED`, `if (pkg == null \|\| isIgnoredSystemPackage(pkg)) continue` executes `continue` before closing `currentPkg`, billing time spent in `android` (Share/Resolver sheet), `permissioncontroller`, or `systemui` activities to the previously active app. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **B-03** | **HIGH** | `android/app/src/main/java/com/blackout/app/SecurityHelper.kt:535-536, 547-572, 641-644` | `getUsageEventsMap()` does not reset state on event `27 /* DEVICE_STARTUP */` and at line `642` extends trailing open sessions to `endTime` without checking live `PowerManager.isInteractive` and `!KeyguardManager.isKeyguardLocked` when `endTime` is current time. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **B-04** | **HIGH** | `android/app/src/main/java/com/blackout/app/SecurityHelper.kt:496-518`<br>`android/app/src/main/java/com/blackout/app/BlackoutModule.kt:276-290, 326-354, 394-417, 856-884`<br>`android/app/src/main/java/com/blackout/app/WeeklySummaryReceiver.kt:31-43` | `getDayUsageStats` (`line 395`) and `getInstalledApps` (`line 277`) query `CATEGORY_HOME` with `MATCH_DEFAULT_ONLY` (missing secondary/stock launchers like `com.transsion.XOSLauncher` when `bitpit.launcher` is default) and filter with case-sensitive `pkg.contains("launcher")`, which fails on `"com.transsion.XOSLauncher"`. InputMethod (IME/keyboard) packages are not excluded, and `WeeklySummaryReceiver` sums raw `queryUsageStats` across all packages including launchers and system UI. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

## Category C: Locking/Unlocking & Overlay Session Glitches

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **C-01** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:265-348, 404-412` | `isIgnoredPackage()` (`lines 404-412`) only checks `com.blackout*`, `com.timecell*`, `systemui`, `navigationbar`. When the block overlay appears and the soft keyboard (IME) or system dialog closes, the IME emits `TYPE_WINDOW_STATE_CHANGED`, overwriting `currentForegroundPackage` (`line 302`) and triggering `line 343` (`if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage != eventPkg && !isTransitioningToHome) hideOverlay()`), which **immediately hides the block overlay in <500ms** while the locked app stays open! Also prematurely cancels 10s countdowns (`line 298`) and blocks keyboards during Focus Sessions (`line 321`). | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **C-02** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:194-202, 306-318, 350-353, 938-943, 1089-1112` | When `autoDismissRunnable` (at 6s) or `"Go to Home screen"` sets `isTransitioningToHome = true` and `safetyNetRunnable` (`lines 194-201`) calls `hideOverlay()`, `hideOverlay()` cancels `safetyTimeoutRunnable` (`line 1091`) **without resetting `isTransitioningToHome = false`, `lastBlockedPackage = null`, `lastBlockedMode = null`**. When the user re-opens the same blocked app, `enforceBlock()` hits lines `351-352` (`if (lastBlockedPackage == packageName && lastBlockedMode == mode && (overlayView?.visibility == View.VISIBLE \|\| isTransitioningToHome)) return`) and returns early forever without blocking! | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **C-03** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:120-132, 371-376` | At 12s, `safetyTimeoutRunnable` (`lines 126-132`) unconditionally calls `hideOverlay()` even if `sendToHome()` failed or the user re-entered/remained inside the blocked app between 6s and 12s. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **C-04** | **HIGH** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:134-152, 174-179, 194-202, 280-292` | Switching to `com.blackout.app` returns at line `291` before `removeCountdownOverlay()` (`line 298`); `safetyNetRunnable` does not remove the countdown when `!isInteractive` (`line 176`) or on launcher (`line 195` when `overlayView` is `GONE`); and `countdownRunnable` at `0s` (`line 145`) calls `enforceBlock(targetPkg)` even if the user already left `targetPkg`. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

## Category D: Background Persistence, Midnight Reset & Reboot/Restart Survival

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **D-01** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:500-526`<br>`android/app/src/main/java/com/blackout/app/SecurityHelper.kt:171-175, 220-238, 323-377, 399-423, 661-702`<br>`src/services/storage.ts:153-166, 184-244, 313` | (1) `storage.ts:313` sets `lockExpirationTimestamp: nextMidnight` on unlocked apps. (2) `SecurityHelper.resetMidnightLocks()` (`lines 331-340`) resets `lockExpirationTimestamp = 0L` but never updates `lockDate` to `todayStr` and never removes `category_locked_until_*`. (3) On Day 2, `isAppBlocked()` (`BlackoutAccessibilityService.kt:500-526`) either sees yesterday's `lockExpirationTimestamp` (if midnight alarm was killed) OR computes `lockExpirationTimestamp = yesterday's lockDate + 1 day` (`lines 501-521`), sees `now >= lockExpirationTimestamp` (`line 523`), and **returns `false` at line 525 before checking `dailyLimitMs` (`lines 539-550`)**, completely disabling limits! (4) `SecurityHelper.lockPackage()` (`lines 674-680`) never updates `lockDate = todayStr` or `usedTodayMs`, causing `storage.ts:157` to drop native locks. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **D-02** | **CRITICAL** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:226-235`<br>`android/app/src/main/java/com/blackout/app/BlackoutModule.kt:138-168`<br>`android/app/src/main/java/com/blackout/app/AccessibilityWatchdogWorker.kt:29-43`<br>`android/app/src/main/AndroidManifest.xml:2-13, 29-34`<br>`plugins/withBlackoutNativeModule.js:13-23, 59-87`<br>`android/app/src/main/res/xml/accessibility_service_config.xml:1-8` | (1) `BlackoutAccessibilityService` never calls `startForeground()` and lacks `onTaskRemoved()`, allowing Infinix XOS `Hiber` to kill the process. (2) When the service is in `Crashed services` (`instance == null`, unbound), `BlackoutModule.hasAccessibilityPermission()` (`lines 145-163`) and `AccessibilityWatchdogWorker.doWork()` (`lines 30-43`) check `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` / `getEnabledAccessibilityServiceList` and falsely return `true`! (3) `accessibility_service_config.xml` has `canRetrieveWindowContent="false"` and omits `flagRetrieveInteractiveWindows` (mismatching `withBlackoutNativeModule.js:183-184`). | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **D-03** | **HIGH** | `android/app/src/main/java/com/blackout/app/MidnightResetReceiver.kt:18-53`<br>`android/app/src/main/java/com/blackout/app/WeeklySummaryReceiver.kt:15-55`<br>`android/app/src/main/java/com/blackout/app/MainApplication.kt:42-53`<br>`android/app/src/main/AndroidManifest.xml:41-50`<br>`plugins/withBlackoutNativeModule.js:93-122` | (1) `MidnightResetReceiver` on boot fails to call `SecurityHelper.ensureDailyResetIfNeeded()`, `SecurityHelper.restoreLockedApps()`, `AccessibilityWatchdogWorker.schedule()`, `BlackoutNotificationManager.updateStatusBarNotification()`, or `BlackoutWidgetProvider.updateAllWidgets()`. (2) `WeeklySummaryReceiver` does not check `intent?.action` and sends a Weekly Summary notification on every phone boot. (3) `AndroidManifest.xml:41-50` and `withBlackoutNativeModule.js` omit `QUICKBOOT_POWERON` and `MY_PACKAGE_REPLACED`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **D-04** | **MEDIUM** | `android/app/src/main/java/com/blackout/app/MidnightResetReceiver.kt:35-37, 45-47`<br>`android/app/src/main/java/com/blackout/app/BlackoutNotificationManager.kt:200-214`<br>`android/app/src/main/java/com/blackout/app/SecurityHelper.kt:323-377` | `MidnightResetReceiver` passes hardcoded `unlockedCount = 0` to `sendMidnightResetNotification(context, 0)`, which always returns early at `BlackoutNotificationManager.kt:212` (`unlockedCount <= 0`). | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **D-05** | **MEDIUM** | `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:544-550, 1136-1139, 1358-1384` | `notifyLockedAppIfApplicable()` reads stale `usedTodayMs` (`0% used`) and raw `dailyLimitMs` (ignoring `weekendLimitMs`); `isAppBlocked()` (`line 546`) and `checkCountdownIfAboutToBlock()` (`line 1138`) ignore persisted `usedTodayMs`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **D-06** | **MEDIUM** | `android/app/src/main/java/com/blackout/app/SecurityHelper.kt:50-115`<br>`android/app/src/main/java/com/blackout/app/BlackoutWidgetProvider.kt:79-103`<br>`android/app/src/main/java/com/blackout/app/BlackoutTileService.kt:25-28`<br>`android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:867`<br>`android/app/src/main/java/com/blackout/app/BlackoutNotificationManager.kt:37, 46` | `SecurityHelper.getPreferences()` recreates `MasterKey` and `EncryptedSharedPreferences` on every call without caching; `BlackoutWidgetProvider` ignores `weekendLimitMs` and `scheduleType`; `BlackoutTileService` doesn't update widgets on click; overlay divider at `BlackoutAccessibilityService.kt:867` hardcodes `#2A2A2A` in light mode; date keys mix `Locale.getDefault()` and `Locale.US`. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

## Category E: JS-Native State & Sync Races

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **E-01** | **CRITICAL** | `src/context/AppContext.tsx:300-374`<br>`src/services/storage.ts:148-173` | (1) `StorageService.getTrackedApps()` runs `applyMidnightResetIfNeeded(apps)` *before* `NativeBridge.getLockedApps()`, overwriting native `locked_apps_json` at line `238` before reading native locks, and does not persist merged native locks/usage back to `AsyncStorage`. (2) `AppContext.refreshDataUnlocked()` pushes stale `loadedApps` to Native *before* `refreshUsageStats()` runs, calls `syncLockedPackages` before `syncLockedAppsToNative`, and does not reconcile `trackedApps` with `dayStats` until the 3-second polling interval fires. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-02** | **CRITICAL** | `src/services/storage.ts:293-325, 328-350, 410-425, 444-455`<br>`src/context/AppContext.tsx:457-468`<br>`android/app/src/main/java/com/blackout/app/SecurityHelper.kt:248, 438, 866`<br>`android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:546, 1138`<br>`android/app/src/main/java/com/blackout/app/BlackoutWidgetProvider.kt:92` | `StorageService.addTrackedApp()` snapshots `initialUsageMs: initialUsage` and `usedTodayMs: 0`, ignoring all usage from earlier today (proven on live device `/tmp/blackout_audit_home_chrome.png`: Chrome showed `52m` in **App activity** and `0m of 30m (30m left)` in **App limits**). Furthermore, if `liveUsage` ever drops below `initialUsageMs`, `liveUsage - initialUsageMs` is negative and swallows subsequent usage. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-03** | **HIGH** | `src/context/AppContext.tsx:300-374, 574-577` | `refreshDataUnlocked()` never calls `refreshFocusSession()`, leaving `focusSession` out of sync on app startup or foreground resume after toggling the Quick Settings Tile (`BlackoutTileService`) or session expiration. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-04** | **HIGH** | `src/services/storage.ts:103-125, 271-326`<br>`src/context/AppContext.tsx:301-306`<br>`src/screens/AddAppScreen.tsx:142-151, 178-225`<br>`android/app/src/main/java/com/blackout/app/BlackoutModule.kt:266-311` | Category Bundle Limits (`SOCIAL`, `GAMES`, `MEDIA`, `BROWSERS`) never enforce because `BlackoutModule.getInstalledApps()` never populates `category` (so `selectedApp.category` is `undefined` in `locked_apps_json`), and neither `StorageService.saveSettings()` nor `AppContext.refreshDataUnlocked()` calls `NativeBridge.syncCategoryLimits()`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-05** | **HIGH** | `src/screens/AddAppScreen.tsx:96-122, 227-229, 245-254`<br>`android/app/src/main/java/com/blackout/app/BlackoutModule.kt:266-311` | `BlackoutModule.getInstalledApps()` does not include `usedTodayMs` and `AddAppScreen.tsx` does not merge `todayDeviceUsage`, causing every installed app to display `"0m today"`, breaking `"Most used"` sort, and causing `suggestDailyLimit()` to always return the 30m fallback. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-06** | **HIGH** | `src/context/AppContext.tsx:350-362`<br>`src/utils/streak.ts:53-106` | `refreshDataUnlocked()` calls `updateDurableStreakRecord()` before `refreshUsageStats()` loads `weeklyUsageStats` (when `weeklyUsageStatsRef.current` is `[]`), and `streak.ts:87` checks `yesterdayUsage <= thresholdMs \|\| trackedApps.length > 0`, which unconditionally increments the streak whenever at least 1 app is tracked. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-07** | **MEDIUM** | `src/context/AppContext.tsx:655-688`<br>`src/services/motivationEngine.ts:64-66, 138-140, 154-156` | `AppContext.tsx:655-666` immediately mutates `lastCelebratedMilestone`, causing the second `useEffect` (`lines 668-688`) to re-run and overwrite `"STREAK_MILESTONE"`. `motivationEngine.ts:65` uses `Math.random()` (reshuffling quotes every 3s) and lines `139, 155` pick the smaller delta when both `diffYesterday` and `diffAvg` are negative. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **E-08** | **MEDIUM** | `src/services/backupService.ts:145-183`<br>`src/services/nativeBridge.ts:121-128`<br>`src/services/storage.ts:412-425, 446-448`<br>`src/screens/HomeScreen.tsx:885-887`<br>`src/services/exportService.ts:118` | `BackupService.restoreBackup()` restores old-day locks without running `applyMidnightResetIfNeeded()`; `NativeBridge.getLockedApps()` lacks `try/catch`; `storage.ts:412-425, 446-448`, `HomeScreen.tsx:885-887`, and `exportService.ts:118` use raw `dailyLimitMs` without `getEffectiveDailyLimitMs` / `isScheduleActiveToday`. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

## Category F: UI/UX Inconsistencies & Screen Bugs

| Issue ID | Severity | Exact File & Line Numbers | Root Cause Proof | Pass 1 & Pass 2 Status |
| :--- | :--- | :--- | :--- | :--- |
| **F-01** | **HIGH** | `src/theme/tokens.ts:183-192, 208`<br>`tailwind.config.js:37-40, 44, 91`<br>`src/screens/StatsScreen.tsx:751, 783, 1107, 1237, 1548, 1716`<br>`src/screens/HomeScreen.tsx:542, 571`<br>`src/screens/PermissionsScreen.tsx:193, 286`<br>`src/screens/AddAppScreen.tsx:423, 442, 550`<br>`src/screens/SettingsScreen.tsx:1237`<br>`src/components/ui/Modal.tsx:110` | In `tokens.ts:184-187`, `background`, `surface`, `surfaceRaised`, and `surfaceMuted` are all `#000000` in Dark Mode, making progress bar tracks (`StatsScreen.tsx:1107, 1548`), date stepper buttons (`StatsScreen.tsx:751, 783, 1237`), icon badges, close (`X`) circles, selected Top-3 row (`HomeScreen.tsx:542`), and sort dropdown highlight (`AddAppScreen.tsx:423, 442`) completely invisible against `#000000`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-02** | **HIGH** | `src/screens/StatsScreen.tsx:1836-1848` | Export preset chips (`"Today"`, `"Last 7 days"`, `"Last 30 days"`) set `color: tokens.onAccent` (dark ink) unconditionally on line `1845` even when `isSelected` is `false` (`backgroundColor: tokens.surfaceMuted`), rendering dark text on `#000000`/`#1A1A1A` in Dark Mode across all 5 palettes. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-03** | **MEDIUM** | `src/screens/HomeScreen.tsx:298-305, 533` | `donutSlices` (`line 298`) uses `getDonutSegmentColors(colorTheme, ...)` (`THEME_DONUT_SHADES_*`) while the Top-3 `"App activity"` progress bars right below (`line 533`) use `tokens.shades[idx]` (`THEME_SHADES_*`), causing the #1/#2/#3 bar colors to mismatch the #1/#2/#3 donut slices. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-04** | **MEDIUM** | `src/components/ui/Modal.tsx:134-152` | `Modal.tsx` accepts `calloutVariant?: "danger" \| "warning" \| "info"` (and `HomeScreen.tsx:199` passes `"warning"`), but lines `134-152` only check `calloutVariant === "info"` and fall back to red `dangerContainer`/`danger`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-05** | **HIGH** | `src/screens/HomeScreen.tsx:263-317`<br>`src/screens/StatsScreen.tsx:322-325, 445-448`<br>`src/components/DonutChart.tsx:53-71` | `StatsScreen.tsx:324, 447` filters `a.usedMs > 0` (contradicting its own line `322/445` comment `> 60,000 ms`, `HomeScreen.tsx:271` `u.usedMs > 60000`, and `statsRedesign.test.ts:10-12`) and does not exclude `com.blackout.app`. Meanwhile, `HomeScreen.tsx:288` leaves the DonutChart empty when `30,000 <= totalUsedTodayMs <= 60,000` (even though `formatHeroUsage` displays `"1m"`), and lines `297, 307` drop sub-minute remainders (`0 < remainder <= 60000`) from `donutSlices`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-06** | **HIGH** | `src/components/DonutChart.tsx:140-161, 267-348` | `DonutChart.tsx:160` clamps `tooltipLeft` to `size - 68` (`68px` on the 136px Home donut), causing tooltips (`~110–130px` wide) for right-side slices to overflow ~34px past the right edge of the phone screen. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-07** | **HIGH** | `src/screens/HomeScreen.tsx:102, 164-209, 720-768, 860-870, 883-949, 969-1169` | (1) `HomeScreen` Edit Allowance modal tracks `editScheduleType` (`line 102`) but renders no schedule selector UI (`lines 1147-1148`) and uses different presets/steppers than `AddAppScreen`. (2) `handleSaveAllowance` (`lines 176-205`) opens `<Modal>` without closing `editingApp` `<RNModal>`, stacking two native Android dialogs. (3) `HomeScreen.tsx:885-887` ignores `getEffectiveDailyLimitMs` and `isScheduleActiveToday`, showing false red `"Locked"` status on inactive schedule days. (4) Focus Start button (`38dp`), duration chips (`32dp`), `+` button (`38dp`), and `Trash2` button (`24dp`) are below the 48×48dp touch target minimum. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-08** | **MEDIUM** | `src/screens/AddAppScreen.tsx:96-112, 257-304, 405-454` | `AddAppScreen.tsx` ignores `res.status !== "success"` when loading installed apps; `showSortDropdown` (`lines 405-454`) renders in normal flex flow, shifting the `FlatList` down by ~80px; untracked rows nest a redundant inner `TouchableOpacity` (`line 291`); tracked rows don't show their configured allowance alongside `StatusPill`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-09** | **HIGH** | `src/screens/StatsScreen.tsx:261-276, 336-341, 575-600, 738-742, 930-995, 1224-1269, 1346-1350, 1423-1424, 1655, 1994`<br>`src/services/exportService.ts:645-663` | (1) Overview date stepper (`lines 738-742`) allows `-29..0` while `activeWeeklyStats` only has 7 days (`-6..0`, `selectedIndex = 6 + selectedDayOffset`), breaking chart highlight and daily average for offsets `< -6`. (2) 30-day range header (`lines 1224-1241`) has a dead enabled left chevron button. (3) 7-day bar chart (`line 963`) uses `tokens.accent` for all bars instead of `isSelected ? tokens.accent : tokens.chartSecondary` (`DESIGN.md:221`). (4) Heatmap legend (`lines 1423-1424`) hardcodes dark-mode alphas `"66"`/`"B3"` in light mode. (5) `handleGeneratePdf` (`lines 598-600`) and `exportService.ts:659-662` swallow specific error messages, and `StatsScreen.tsx:1994` nests a second `<RNModal>` inside the Export Sheet `<RNModal>`. | **Pass 1**: Verified<br>**Pass 2**: Verified |
| **F-10** | **MEDIUM** | `src/screens/SettingsScreen.tsx:153-159, 528-684, 852-930, 1202-1327`<br>`src/screens/PermissionsScreen.tsx:78-94, 153-166, 368`<br>`src/screens/OnboardingScreen.tsx:114-133, 215`<br>`src/components/ui/ProgressBar.tsx:14, 24-31`<br>`src/components/AnimatedScreen.tsx:10-42` | (1) `SettingsScreen.tsx`: Battery row lacks status text (`"Unrestricted"` / `"Optimize"`); notification toggles don't request system permission when `permissions.notifications === false`; Banking modal subtitle (`line 1230`) contradicts row subtitle (`line 913`); Banking Switch fires double haptics (`line 1310`) and lacks search clear/empty state. (2) `PermissionsScreen.tsx`: lacks Back button when opened after onboarding and line `368` omits battery exemption from optional note. (3) `OnboardingScreen.tsx:215`: double border on appearance control and tight vertical spacing on compact screens. (4) `ProgressBar.tsx:24-31`: flashes centered fill when `trackWidth === 0`. (5) `AnimatedScreen.tsx`: duplicates reduced-motion check instead of `useReducedMotion()`. | **Pass 1**: Verified<br>**Pass 2**: Verified |

---

# Part 3: File-by-File, Function-by-Function Implementation Blueprint

Follow these exact code modifications file by file. Do not skip any guard condition.

---

## 3.1 `android/app/src/main/java/com/blackout/app/SecurityHelper.kt`
**Fixes**: `B-01`, `B-02`, `B-03`, `B-04`, `D-01`, `D-04`, `D-06`, `E-02`, `E-04`

### A. Cache `EncryptedSharedPreferences` (`lines 20-115`)
Add a cached `@Volatile private var cachedSecurePrefs: SharedPreferences? = null` and helper constants/methods at the top of `SecurityHelper`:
```kotlin
    private const val KEY_LAST_RESET_DATE = "last_reset_date"
    @Volatile private var cachedSecurePrefs: SharedPreferences? = null

    fun getTodayDateString(): String {
        return java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    }
```
In `getPreferences(context: Context): SharedPreferences` (`lines 50-115`), return `cachedSecurePrefs` if non-null, and synchronize initialization using `context.applicationContext` so `MasterKey` and `EncryptedSharedPreferences` are created only once per process lifetime:
```kotlin
    private fun getPreferences(context: Context): SharedPreferences {
        cachedSecurePrefs?.let { return it }
        synchronized(this) {
            cachedSecurePrefs?.let { return it }
            val appCtx = context.applicationContext ?: context
            val initialized = try {
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()

                val prefs = EncryptedSharedPreferences.create(
                    appCtx,
                    PREFS_FILE,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                )

                if (prefs.all.isEmpty()) {
                    try {
                        val legacyPrefs = EncryptedSharedPreferences.create(
                            appCtx,
                            LEGACY_PREFS_FILE,
                            masterKey,
                            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                        )
                        if (legacyPrefs.all.isNotEmpty()) {
                            val editor = prefs.edit()
                            for ((key, value) in legacyPrefs.all) {
                                when (value) {
                                    is Boolean -> editor.putBoolean(key, value)
                                    is Int -> editor.putInt(key, value)
                                    is Long -> editor.putLong(key, value)
                                    is Float -> editor.putFloat(key, value)
                                    is String -> editor.putString(key, value)
                                    is Set<*> -> @Suppress("UNCHECKED_CAST") editor.putStringSet(key, value as Set<String>)
                                }
                            }
                            editor.apply()
                        }
                    } catch (_: Exception) {}
                }
                prefs
            } catch (e: Exception) {
                Log.w(TAG, "EncryptedSharedPreferences init failed, falling back to private prefs", e)
                val prefs = appCtx.getSharedPreferences("BlackoutPrivatePrefs", Context.MODE_PRIVATE)
                if (prefs.all.isEmpty()) {
                    val legacyPrivate = appCtx.getSharedPreferences("TimeCellPrivatePrefs", Context.MODE_PRIVATE)
                    if (legacyPrivate.all.isNotEmpty()) {
                        val editor = prefs.edit()
                        for ((key, value) in legacyPrivate.all) {
                            when (value) {
                                is Boolean -> editor.putBoolean(key, value)
                                is Int -> editor.putInt(key, value)
                                is Long -> editor.putLong(key, value)
                                is Float -> editor.putFloat(key, value)
                                is String -> editor.putString(key, value)
                                is Set<*> -> @Suppress("UNCHECKED_CAST") editor.putStringSet(key, value as Set<String>)
                            }
                        }
                        editor.apply()
                    }
                }
                prefs
            }
            cachedSecurePrefs = initialized
            return initialized
        }
    }
```

### B. Add Centralized Package Exclusion & Category Inference Helpers (`SecurityHelper.kt`)
Add these methods to `SecurityHelper`:
```kotlin
    private val KNOWN_LAUNCHER_PACKAGES = setOf(
        "com.transsion.XOSLauncher",
        "com.transsion.hilauncher",
        "com.android.launcher",
        "com.android.launcher3",
        "com.google.android.apps.nexuslauncher",
        "com.sec.android.app.launcher",
        "com.miui.home",
        "com.oppo.launcher",
        "com.huawei.android.launcher",
        "org.lineageos.trebuchet",
        "com.android.quickstep",
        "bitpit.launcher"
    )

    fun getHomePackages(context: Context): Set<String> {
        val result = KNOWN_LAUNCHER_PACKAGES.toMutableSet()
        try {
            val pm = context.packageManager
            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val allHome = pm.queryIntentActivities(homeIntent, 0)
            allHome.mapNotNullTo(result) { it.activityInfo?.packageName }
            val defaultHome = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            defaultHome.mapNotNullTo(result) { it.activityInfo?.packageName }
        } catch (_: Exception) {}
        return result
    }

    fun getImePackages(context: Context): Set<String> {
        return try {
            val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? android.view.inputmethod.InputMethodManager
            imm?.inputMethodList?.mapNotNull { it.packageName }?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun isIgnoredSystemPackage(pkg: String, imePackages: Set<String> = emptySet()): Boolean {
        if (imePackages.contains(pkg)) return true
        val lower = pkg.lowercase(java.util.Locale.US)
        return lower == "android" ||
                lower.contains("systemui") ||
                lower.contains("navigationbar") ||
                lower.contains("resolver") ||
                lower.contains("permissioncontroller") ||
                lower.contains("packageinstaller") ||
                lower.contains("inputmethod") ||
                lower.contains("keyboard")
    }

    fun isExcludedFromUsageTotal(
        context: Context,
        pkg: String,
        homePackages: Set<String> = getHomePackages(context),
        imePackages: Set<String> = getImePackages(context)
    ): Boolean {
        val selfPkg = context.packageName
        if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
            pkg == "com.timecell.app" || pkg.startsWith("com.timecell")) {
            return true
        }
        if (homePackages.contains(pkg) || imePackages.contains(pkg)) return true
        val lower = pkg.lowercase(java.util.Locale.US)
        if (lower.contains("launcher") || lower.contains("trebuchet") || lower.contains("quickstep")) {
            return true
        }
        return isIgnoredSystemPackage(pkg, imePackages)
    }

    fun inferAppCategory(context: Context, packageName: String, existingCategory: String? = null): String {
        val upper = existingCategory?.trim()?.uppercase(java.util.Locale.US) ?: ""
        if (upper in setOf("SOCIAL", "GAMES", "MEDIA", "BROWSERS", "TOOLS")) {
            return upper
        }
        val lower = packageName.lowercase(java.util.Locale.US)
        if (lower.contains("whatsapp") || lower.contains("instagram") || lower.contains("twitter") ||
            lower.contains("facebook") || lower.contains("snapchat") || lower.contains("tiktok") ||
            lower.contains("telegram") || lower.contains("reddit") || lower.contains("discord") ||
            lower.contains("threads") || lower.contains("linkedin") || lower.contains("pinterest") ||
            lower.contains("messenger")) {
            return "SOCIAL"
        }
        if (lower.contains("youtube") || lower.contains("netflix") || lower.contains("spotify") ||
            lower.contains("primevideo") || lower.contains("hotstar") || lower.contains("twitch") ||
            lower.contains("vlc") || lower.contains("music") || lower.contains("video") ||
            lower.contains("player")) {
            return "MEDIA"
        }
        if (lower.contains("chrome") || lower.contains("firefox") || lower.contains("browser") ||
            lower.contains("opera") || lower.contains("brave") || lower.contains("duckduckgo") ||
            lower.contains("edge")) {
            return "BROWSERS"
        }
        if (lower.contains("game")) {
            return "GAMES"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val appInfo = context.packageManager.getApplicationInfo(packageName, 0)
                when (appInfo.category) {
                    android.content.pm.ApplicationInfo.CATEGORY_GAME -> return "GAMES"
                    android.content.pm.ApplicationInfo.CATEGORY_SOCIAL -> return "SOCIAL"
                    android.content.pm.ApplicationInfo.CATEGORY_VIDEO,
                    android.content.pm.ApplicationInfo.CATEGORY_AUDIO -> return "MEDIA"
                }
            } catch (_: Exception) {}
        }
        return "TOOLS"
    }
```

### C. Add `ensureDailyResetIfNeeded(context: Context)` & Update `resetMidnightLocks`, `saveLockedApps`, `lockPackage`, `hasActiveLocks`, `hasDailyLockForPackage`, `getCategoryTotalUsage` (`SecurityHelper.kt:134-457, 661-702, 839-878`)
1. **`ensureDailyResetIfNeeded(context: Context)`**:
   ```kotlin
   @Synchronized
   fun ensureDailyResetIfNeeded(context: Context): Boolean {
       try {
           val todayStr = getTodayDateString()
           val now = System.currentTimeMillis()
           val appPrefs = getAppPrefs(context)
           val lastResetDate = appPrefs.getString(KEY_LAST_RESET_DATE, null)

           var needsReset = lastResetDate != null && lastResetDate != todayStr
           if (!needsReset) {
               val jsonStr = appPrefs.getString("locked_apps_json", null)
                   ?: getPreferences(context).getString(KEY_LOCKED_APPS_JSON, null)
               if (jsonStr != null) {
                   val arr = JSONArray(jsonStr)
                   for (i in 0 until arr.length()) {
                       val item = arr.optJSONObject(i) ?: continue
                       val itemDate = item.optString("lockDate", "")
                       val itemExp = item.optLong("lockExpirationTimestamp", 0L)
                       if ((itemDate.isNotEmpty() && itemDate != todayStr) || (itemExp in 1..now)) {
                           needsReset = true
                           break
                       }
                   }
               }
           }

           if (needsReset) {
               Log.i(TAG, "Daily boundary crossed (lastResetDate=$lastResetDate, today=$todayStr). Executing resetMidnightLocks.")
               resetMidnightLocks(context)
               return true
           } else if (lastResetDate == null) {
               appPrefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
           }
       } catch (e: Exception) {
           Log.e(TAG, "Error in ensureDailyResetIfNeeded", e)
       }
       return false
   }
   ```
2. **`resetMidnightLocks(context: Context): Int` (`lines 323-377`)**:
   - Change return type to `Int` (returning the number of tracked apps reset).
   - Set `val todayStr = getTodayDateString()`.
   - Inside the loop over `jsonArray` (`lines 331-340`), in addition to resetting `isLocked = false`, `usedTodayMs = 0.0`, `initialUsageMs = 0.0`, `lockExpirationTimestamp = 0L`, `item.remove("lockedAtTimestamp")`, **also set `item.put("lockDate", todayStr)`**!
   - Also check `getAppPrefs(context).getString("locked_apps_json", null)` if `prefs.getString(KEY_LOCKED_APPS_JSON, null)` was null so both stores stay in sync.
   - In the `allEntries` cleanup loop (`lines 360-364`), remove both `key.startsWith("realtime_usage_")` **and `key.startsWith("category_locked_until_")`**.
   - Set `bEditor.putString(KEY_LAST_RESET_DATE, todayStr)`.
   - Return `resetCount`.
3. **`saveLockedApps(context: Context, jsonString: String)` (`lines 135-218`)**:
   - Call `ensureDailyResetIfNeeded(context)` at the very start of `saveLockedApps`.
   - Set `val todayStr = getTodayDateString()`.
   - When normalizing items (`lines 146-160`), ensure every item has `lockDate = todayStr` if its `lockDate` is empty or from a past day, and backfill `category` via `inferAppCategory(context, pkg, item.optString("category", ""))`.
   - If `item.optBoolean("isLocked", false)` is `false` and `(effectiveLimitMs <= 0 || currentElapsed < effectiveLimitMs)`, set `item.put("lockExpirationTimestamp", 0L)` so unlocked apps never carry a non-zero expiration timestamp that trips `isAppBlocked()`.
4. **`lockPackage(context: Context, packageName: String)` (`lines 661-702`)**:
   - Call `ensureDailyResetIfNeeded(context)` first.
   - Set `val todayStr = getTodayDateString()`.
   - When locking `packageName` (`lines 674-680`), set:
     ```kotlin
     item.put("isLocked", true)
     item.put("lockDate", todayStr)
     item.put("lockExpirationTimestamp", nextMidnight)
     val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
     val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
     val effectiveLimitMs = getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
     val liveUsage = getTodayPackageUsage(context, packageName).toDouble()
     val rawInitial = item.optDouble("initialUsageMs", 0.0)
     val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
     val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
     item.put("usedTodayMs", Math.max(item.optDouble("usedTodayMs", 0.0), Math.max(liveElapsed, effectiveLimitMs)))
     if (item.optLong("lockedAtTimestamp", 0L) <= 0L) item.put("lockedAtTimestamp", System.currentTimeMillis())
     ```
5. **`hasDailyLockForPackage`, `hasActiveLocks`, `isCategoryLimitExceeded`, `getCategoryTotalUsage`**:
   - Call `ensureDailyResetIfNeeded(context)` at the start of `hasDailyLockForPackage`, `hasActiveLocks`, and `isCategoryLimitExceeded`.
   - Wherever `liveUsage - initialUsageMs` is computed (`lines 248, 438, 866`), clamp `initialUsageMs` so if `liveUsage < initialUsageMs`, `effectiveInitial = 0`:
     ```kotlin
     val effectiveInitial = if (liveUsage >= initialUsageMs) initialUsageMs else 0.0
     val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
     ```
   - In `getCategoryTotalUsage` (`line 859`), resolve `val itemCategory = inferAppCategory(context, item.optString("packageName"), item.optString("category", ""))` so apps tracked before `category` was persisted are still counted toward their category bundle limit.

### D. Fix Component-Aware Session Tracking in `getUsageEventsMap()` (`SecurityHelper.kt:486-651`)
Replace `getUsageEventsMap(context: Context, rangeStart: Long, rangeEnd: Long)` with the component-aware state machine:
```kotlin
    fun getUsageEventsMap(context: Context, rangeStart: Long, rangeEnd: Long): Pair<Map<String, Long>, Map<String, Int>> {
        val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: throw IllegalStateException("Usage tracking is unavailable")
        val usageMap = mutableMapOf<String, Long>()
        val openCountMap = mutableMapOf<String, Int>()

        val todayMidnight = rangeStart
        val queryStart = rangeStart - (4 * 3600 * 1000L)
        val endTime = rangeEnd

        val homePackages = getHomePackages(context)
        val imePackages = getImePackages(context)

        fun addDuration(pkg: String, start: Long, end: Long) {
            val effectiveStart = Math.max(start, todayMidnight)
            val effectiveEnd = Math.min(Math.max(end, todayMidnight), endTime)
            val duration = effectiveEnd - effectiveStart
            if (duration > 0) {
                usageMap[pkg] = (usageMap[pkg] ?: 0L) + duration
            }
        }

        try {
            val events = usageStatsManager.queryEvents(queryStart, endTime)
                ?: throw IllegalStateException("Usage tracking is unavailable")
            val event = UsageEvents.Event()

            var currentPkg: String? = null
            var currentStart = 0L
            val activeClasses = mutableSetOf<String>()
            var isScreenInteractive = true
            var isKeyguardActive = false
            var lastClosedPkg: String? = null
            var lastClosedTime = 0L
            val lastOpenTimeMap = mutableMapOf<String, Long>()

            fun closeCurrentSession(time: Long) {
                if (currentPkg != null && currentStart > 0L) {
                    addDuration(currentPkg!!, currentStart, time)
                    lastClosedPkg = currentPkg
                    lastClosedTime = time
                }
                currentPkg = null
                currentStart = 0L
                activeClasses.clear()
            }

            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val type = event.eventType
                val time = event.timeStamp
                val pkg = event.packageName
                val cls = event.className ?: ""

                when (type) {
                    16 /* SCREEN_NON_INTERACTIVE */,
                    17 /* KEYGUARD_SHOWN */,
                    26 /* DEVICE_SHUTDOWN */ -> {
                        closeCurrentSession(time)
                        if (type == 16) isScreenInteractive = false
                        if (type == 17) isKeyguardActive = true
                        if (type == 26) {
                            isScreenInteractive = false
                            isKeyguardActive = true
                        }
                    }

                    27 /* DEVICE_STARTUP */ -> {
                        currentPkg = null
                        currentStart = 0L
                        activeClasses.clear()
                        isScreenInteractive = true
                        isKeyguardActive = false
                    }

                    15 /* SCREEN_INTERACTIVE */ -> {
                        isScreenInteractive = true
                    }

                    18 /* KEYGUARD_HIDDEN */ -> {
                        isKeyguardActive = false
                    }

                    UsageEvents.Event.ACTIVITY_PAUSED,
                    UsageEvents.Event.ACTIVITY_STOPPED,
                    24 /* ACTIVITY_DESTROYED */ -> {
                        if (pkg != null && currentPkg == pkg && currentStart > 0L) {
                            if (cls.isNotEmpty() && activeClasses.isNotEmpty()) {
                                // Only close the package session if the stopping/pausing activity
                                // is in activeClasses and no other resumed activity remains in this package.
                                if (activeClasses.remove(cls) && activeClasses.isEmpty()) {
                                    closeCurrentSession(time)
                                }
                            } else {
                                closeCurrentSession(time)
                            }
                        }
                    }

                    UsageEvents.Event.ACTIVITY_RESUMED -> {
                        if (pkg == null) continue
                        if (isIgnoredSystemPackage(pkg, imePackages)) {
                            // If a system resolver/permission dialog took foreground, close prior app session
                            // unless it is a non-activity IME package.
                            if (!imePackages.contains(pkg)) {
                                closeCurrentSession(time)
                            }
                            continue
                        }

                        if (currentPkg != null) {
                            if (currentPkg == pkg) {
                                // Intra-app activity transition: flush elapsed duration and register new activity class
                                addDuration(currentPkg!!, currentStart, time)
                                currentStart = time
                                if (cls.isNotEmpty()) {
                                    activeClasses.add(cls)
                                }
                            } else {
                                closeCurrentSession(time)
                                if (isScreenInteractive && !isKeyguardActive) {
                                    currentPkg = pkg
                                    currentStart = time
                                    if (cls.isNotEmpty()) activeClasses.add(cls)

                                    val isSamePkgReopen = (lastClosedPkg == pkg && (time - lastClosedTime) < 2000L)
                                    val isRapidDuplicate = (time - (lastOpenTimeMap[pkg] ?: 0L)) < 2000L
                                    if (!isSamePkgReopen && !isRapidDuplicate && time >= todayMidnight && !homePackages.contains(pkg)) {
                                        openCountMap[pkg] = (openCountMap[pkg] ?: 0) + 1
                                        lastOpenTimeMap[pkg] = time
                                    }
                                }
                            }
                        } else {
                            if (isScreenInteractive && !isKeyguardActive) {
                                currentPkg = pkg
                                currentStart = time
                                activeClasses.clear()
                                if (cls.isNotEmpty()) activeClasses.add(cls)

                                val isSamePkgReopen = (lastClosedPkg == pkg && (time - lastClosedTime) < 2000L)
                                val isRapidDuplicate = (time - (lastOpenTimeMap[pkg] ?: 0L)) < 2000L
                                if (!isSamePkgReopen && !isRapidDuplicate && time >= todayMidnight && !homePackages.contains(pkg)) {
                                    openCountMap[pkg] = (openCountMap[pkg] ?: 0) + 1
                                    lastOpenTimeMap[pkg] = time
                                }
                            }
                        }
                    }
                }
            }

            // Close trailing session up to endTime ONLY if interactive and unlocked
            if (currentPkg != null && currentStart > 0L && isScreenInteractive && !isKeyguardActive) {
                val isLiveQuery = endTime >= System.currentTimeMillis() - 5000L
                val liveInteractive = if (isLiveQuery) {
                    val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
                    val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
                    (pm?.isInteractive ?: true) && !(km?.isKeyguardLocked ?: false)
                } else {
                    true
                }
                if (liveInteractive) {
                    addDuration(currentPkg!!, currentStart, endTime)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error reading foreground usage events", e)
            throw e
        }

        return Pair(usageMap, openCountMap)
    }
```

---

## 3.2 `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt`
**Fixes**: `C-01`, `C-02`, `C-03`, `C-04`, `D-01`, `D-02`, `D-05`, `D-06`, `E-02`, `E-04`

### A. `safetyTimeoutRunnable` & `countdownRunnable` (`lines 126-152`)
1. Replace `safetyTimeoutRunnable` (`lines 126-132`) so it never hides the overlay while the user is still inside a blocked app:
   ```kotlin
   private val safetyTimeoutRunnable = Runnable {
       isTransitioningToHome = false
       val rootPkg = try {
           rootInActiveWindow?.packageName?.toString()?.takeIf { !isIgnoredPackage(it) }
       } catch (_: Exception) { null }
       val activePkg = rootPkg ?: currentForegroundPackage
       val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager
       val isInteractive = powerManager?.isInteractive ?: true

       val stillBlocked = isInteractive && activePkg != null && !isLauncherOrHome(activePkg) && !isIgnoredPackage(activePkg) &&
           !SecurityHelper.isPackageExcludedFromEnforcement(this, activePkg) &&
           (
               (SecurityHelper.isFocusSessionActive(this) && !isDialerOrEmergency(activePkg)) ||
               (getPackageCategory(activePkg).let { it.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this, it) }) ||
               isAppBlocked(activePkg)
           )

       if (stillBlocked) {
           Log.w(TAG, "safetyTimeoutRunnable: user still in blocked package $activePkg, keeping overlay and retrying sendToHome()")
           isTransitioningToHome = true
           sendToHome()
           mainHandler.postDelayed(safetyTimeoutRunnable, 6000L)
       } else {
           Log.w(TAG, "safetyTimeoutRunnable: dismissing overlay")
           hideOverlay()
           cancelLockedAppNotification()
       }
   }
   ```
2. Replace `countdownRunnable` (`lines 134-152`) so at `0s` it always locks the package natively, and only shows the full-screen overlay / navigates home if the user is still in `targetPkg` with the screen interactive:
   ```kotlin
   private val countdownRunnable = object : Runnable {
       override fun run() {
           if (!isCountdownShowing || countdownPackage == null) return

           val now = SystemClock.elapsedRealtime()
           val remaining = Math.max(0, ((countdownDeadlineMs - now + 999) / 1000).toInt())
           countdownSeconds = remaining

           if (countdownSeconds <= 0) {
               val targetPkg = countdownPackage ?: ""
               removeCountdownOverlay()
               if (targetPkg.isNotEmpty()) {
                   lockedPackages.add(targetPkg)
                   SecurityHelper.lockPackage(applicationContext, targetPkg)
                   val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                   val isInteractive = pm?.isInteractive ?: true
                   if (isInteractive && currentForegroundPackage == targetPkg) {
                       enforceBlock(targetPkg, BlockMode.DAILY_LIMIT)
                   }
               }
           } else {
               playCountdownTickFeedback()
               countdownTv?.text = countdownSeconds.toString()
               mainHandler.postDelayed(this, 1000L)
           }
       }
   }
   ```

### B. `safetyNetRunnable` (`lines 171-224`)
1. When `!isInteractive` (`lines 176-179`):
   ```kotlin
   if (!isInteractive) {
       if (isCountdownShowing) removeCountdownOverlay()
       return
   }
   ```
2. Before checking `activePkg`, also poll `rootInActiveWindow?.packageName?.toString()` if `currentForegroundPackage` is null or to heal stale state:
   ```kotlin
   val rootPkg = try {
       rootInActiveWindow?.packageName?.toString()?.takeIf { !isIgnoredPackage(it) }
   } catch (_: Exception) { null }
   val activePkg = rootPkg ?: currentForegroundPackage
   if (rootPkg != null) currentForegroundPackage = rootPkg
   ```
3. When `isLauncherOrHome(activePkg)` (`lines 194-202`):
   ```kotlin
   if (isLauncherOrHome(activePkg)) {
       if (isCountdownShowing) removeCountdownOverlay()
       if (overlayView?.visibility == View.VISIBLE) {
           val elapsed = System.currentTimeMillis() - overlayShownTime
           if (isTransitioningToHome || elapsed >= 5000L) {
               hideOverlay()
               cancelLockedAppNotification()
           }
       } else if (isTransitioningToHome) {
           isTransitioningToHome = false
           lastBlockedPackage = null
           lastBlockedMode = null
       }
   }
   ```

### C. `onServiceConnected()` & `onTaskRemoved()` (`lines 226-235`)
Promote the accessibility service to foreground using the low-importance ongoing status notification (ID `9005`) when enabled, and handle `onTaskRemoved`:
```kotlin
    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        windowManager = getSystemService(WINDOW_SERVICE) as? WindowManager
        createNotificationChannel()
        SecurityHelper.ensureDailyResetIfNeeded(this)
        SecurityHelper.restoreLockedApps(this)
        SecurityHelper.scheduleMidnightReset(this)
        AccessibilityWatchdogWorker.schedule(this)
        promoteToForegroundIfAllowed()
        mainHandler.removeCallbacks(safetyNetRunnable)
        mainHandler.post(safetyNetRunnable)
        Log.i(TAG, "BlackoutAccessibilityService connected successfully")
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        SecurityHelper.ensureDailyResetIfNeeded(this)
        SecurityHelper.restoreLockedApps(this)
        SecurityHelper.scheduleMidnightReset(this)
        promoteToForegroundIfAllowed()
    }

    private fun promoteToForegroundIfAllowed() {
        try {
            val statusEnabled = SecurityHelper.getAppPrefs(this).getBoolean("notif_status_enabled", true)
            if (!statusEnabled) return
            val notification = BlackoutNotificationManager.buildStatusBarNotification(this, null) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    BlackoutNotificationManager.STATUS_BAR_NOTIFICATION_ID,
                    notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else {
                startForeground(BlackoutNotificationManager.STATUS_BAR_NOTIFICATION_ID, notification)
            }
        } catch (e: Exception) {
            Log.w(TAG, "startForeground fallback to standard ongoing notification", e)
            BlackoutNotificationManager.updateStatusBarNotification(this, true)
        }
    }
```

### D. `onAccessibilityEvent`, `getPackageCategory`, `isIgnoredPackage`, `hideOverlay`, `isAppBlocked`, `checkCountdownIfAboutToBlock`, `notifyLockedAppIfApplicable` (`lines 265-558, 867, 1089-1165, 1358-1388`)
1. In `onAccessibilityEvent` (`lines 280-296`):
   - In the self-package block (`lines 281-292`), always call `removeCountdownOverlay()` and set `currentForegroundPackage = eventPkg`:
     ```kotlin
     if (eventPkg == packageName || eventPkg == "com.blackout.app" || eventPkg.startsWith("com.blackout")) {
         removeCountdownOverlay()
         currentForegroundPackage = eventPkg
         if (overlayView?.visibility == View.VISIBLE && !isTransitioningToHome) {
             val elapsed = System.currentTimeMillis() - overlayShownTime
             if (elapsed >= 5000L) {
                 hideOverlay()
                 cancelLockedAppNotification()
             }
         }
         return
     }

     // 3. Ignore IME (keyboards) and non-app system packages before mutating foreground state
     if (isIgnoredPackage(eventPkg)) return
     ```
   - At lines `341-345` (when `!isAppBlocked(eventPkg)`):
     ```kotlin
     if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage != eventPkg && !isTransitioningToHome) {
         val elapsed = System.currentTimeMillis() - overlayShownTime
         if (elapsed >= 5000L) {
             hideOverlay()
             cancelLockedAppNotification()
         }
     }
     ```
2. In `getPackageCategory(packageName: String)` (`lines 389-402`):
   - If the stored `item.optString("category", "")` is empty, return `SecurityHelper.inferAppCategory(this, packageName, null)`:
     ```kotlin
     private fun getPackageCategory(packageName: String): String {
         try {
             val prefs = SecurityHelper.getAppPrefs(this)
             val jsonString = prefs.getString("locked_apps_json", null)
             if (jsonString != null) {
                 val jsonArray = JSONArray(jsonString)
                 for (i in 0 until jsonArray.length()) {
                     val item = jsonArray.optJSONObject(i) ?: continue
                     if (item.optString("packageName") == packageName) {
                         return SecurityHelper.inferAppCategory(this, packageName, item.optString("category", ""))
                     }
                 }
             }
         } catch (_: Exception) {}
         return SecurityHelper.inferAppCategory(this, packageName, null)
     }
     ```
3. In `isIgnoredPackage(packageName: String)` (`lines 404-412`):
   ```kotlin
   private fun isIgnoredPackage(packageName: String): Boolean {
       val lower = packageName.lowercase(java.util.Locale.US)
       if (lower == "com.blackout.app" ||
           lower.startsWith("com.blackout") ||
           lower == "com.timecell.app" ||
           lower.startsWith("com.timecell")) {
           return true
       }
       return SecurityHelper.isIgnoredSystemPackage(packageName, SecurityHelper.getImePackages(this))
   }
   ```
4. In `isAppBlocked(packageName: String)` (`lines 490-558`):
   - Call `SecurityHelper.ensureDailyResetIfNeeded(this)` at the very start of `isAppBlocked()`.
   - When `lockExpirationTimestamp > 0L && now >= lockExpirationTimestamp` (`lines 523-526`), instead of returning `false`, clear the stale lock state via `SecurityHelper.ensureDailyResetIfNeeded(this)` and continue to evaluate today's `dailyLimitMs`!
   - At lines `544-550`, compute `elapsedUsage` taking `storedUsedMs` and clamped `initialUsageMs` into account:
     ```kotlin
     val storedUsedMs = itemObj.optDouble("usedTodayMs", 0.0)
     val rawInitial = itemObj.optDouble("initialUsageMs", 0.0)
     if (effectiveLimitMs > 0) {
         val liveUsage = SecurityHelper.getTodayPackageUsage(this, packageName).toDouble()
         val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
         val elapsedUsage = Math.max(storedUsedMs, Math.max(0.0, liveUsage - effectiveInitial))
         if (elapsedUsage >= effectiveLimitMs) {
             return true
         }
     }
     ```
5. In `initOverlayView()` (`line 867`):
   - Change `setBackgroundColor(Color.parseColor("#2A2A2A"))` on `divider` to `setBackgroundColor(muted)`.
6. In `hideOverlay()` (`lines 1089-1112`):
   - At the top of `hideOverlay()`, unconditionally reset:
     ```kotlin
     mainHandler.removeCallbacks(autoDismissRunnable)
     mainHandler.removeCallbacks(safetyTimeoutRunnable)
     isTransitioningToHome = false
     lastBlockedPackage = null
     lastBlockedMode = null
     ```
7. In `checkCountdownIfAboutToBlock(packageName: String)` (`lines 1114-1165`):
   - Call `SecurityHelper.ensureDailyResetIfNeeded(this)` first.
   - At lines `1136-1139`, compute:
     ```kotlin
     val liveUsageMs = SecurityHelper.getTodayPackageUsage(this, packageName).toDouble()
     val rawInitial = itemObj.optDouble("initialUsageMs", 0.0)
     val effectiveInitial = if (liveUsageMs >= rawInitial) rawInitial else 0.0
     val storedUsedMs = itemObj.optDouble("usedTodayMs", 0.0)
     val totalUsage = Math.max(storedUsedMs, Math.max(0.0, liveUsageMs - effectiveInitial))
     ```
8. In `notifyLockedAppIfApplicable(packageName: String)` (`lines 1358-1384`):
   - Use `SecurityHelper.getEffectiveDailyLimitMs` and `Math.max(storedUsedMs, limitMs)`:
     ```kotlin
     val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
     val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
     val limitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs).toLong()
     val usedMs = Math.max(itemObj.optDouble("usedTodayMs", 0.0).toLong(), limitMs)
     updateLockedAppNotification(appName, usedMs, limitMs)
     ```
9. In `refreshNotificationPreferences()` (`lines 1386-1388`):
   - When `notif_status_enabled` is disabled, also call `try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}`; when enabled, call `promoteToForegroundIfAllowed()`.

---

## 3.3 `android/app/src/main/java/com/blackout/app/BlackoutModule.kt`
**Fixes**: `B-04`, `D-02`, `E-04`, `E-05`

1. **`hasAccessibilityPermission(promise: Promise)` (`lines 138-168`)**:
   - Do **not** blindly return `true` from `getEnabledAccessibilityServiceList` or `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` when `BlackoutAccessibilityService.instance == null` (which happens when the service is in Android's `Crashed services`!).
   - If `BlackoutAccessibilityService.instance != null`, resolve `true` immediately.
   - If `BlackoutAccessibilityService.instance == null`, check whether `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` or `AccessibilityManager.getEnabledAccessibilityServiceList` lists `BlackoutAccessibilityService`. If not listed, resolve `false` immediately. If listed, wait up to `600ms` (polling every `100ms` on a background handler/thread so cold startup binding has time to complete) for `BlackoutAccessibilityService.instance != null`, and resolve `BlackoutAccessibilityService.instance != null`:
     ```kotlin
     @ReactMethod
     fun hasAccessibilityPermission(promise: Promise) {
         try {
             if (BlackoutAccessibilityService.instance != null) {
                 promise.resolve(true)
                 return
             }

             val am = reactApplicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
             val enabledServices = am?.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
             val isEnabledInAm = enabledServices?.any {
                 it.resolveInfo?.serviceInfo?.packageName == reactApplicationContext.packageName
             } == true

             val contentResolver = reactApplicationContext.contentResolver
             val enabledSetting = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
             val isEnabledInSettings = enabledSetting != null && (
                 enabledSetting.contains("BlackoutAccessibilityService") ||
                 enabledSetting.contains("TimeCellAccessibilityService") ||
                 enabledSetting.contains(reactApplicationContext.packageName)
             )

             if (!isEnabledInAm && !isEnabledInSettings) {
                 promise.resolve(false)
                 return
             }

             // Service is enabled in Settings but instance is null (either cold-starting or in Crashed services).
             // Wait briefly off the main thread for onServiceConnected; if still null, service is crashed/unbound.
             Thread {
                 var attempts = 0
                 while (attempts < 6 && BlackoutAccessibilityService.instance == null) {
                     try { Thread.sleep(100) } catch (_: InterruptedException) { break }
                     attempts++
                 }
                 val isBound = BlackoutAccessibilityService.instance != null
                 Log.d(TAG, "hasAccessibilityPermission: settingEnabled=true, isBound=$isBound")
                 promise.resolve(isBound)
             }.start()
         } catch (e: Exception) {
             Log.e(TAG, "hasAccessibilityPermission error", e)
             promise.resolve(false)
         }
     }
     ```
2. **`getInstalledApps(promise: Promise)` (`lines 266-311`)**:
   - Use `val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)` and `val imePackages = SecurityHelper.getImePackages(reactApplicationContext)`.
   - Filter out packages where `SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)` is `true` (fixes `com.transsion.XOSLauncher` appearing in `AddAppScreen`!).
   - Query `val todayUsageMap = try { SecurityHelper.getTodayUsageEventsMap(reactApplicationContext).first } catch (_: Exception) { emptyMap() }`.
   - Populate `"category"` (`SecurityHelper.inferAppCategory(reactApplicationContext, pkg, null)`) and `"usedTodayMs"` (`(todayUsageMap[pkg] ?: 0L).toDouble()`) on every returned `WritableNativeMap`:
     ```kotlin
     val map = WritableNativeMap().apply {
         putString("packageName", pkg)
         putString("appName", appName)
         putString("category", SecurityHelper.inferAppCategory(reactApplicationContext, pkg, null))
         putDouble("usedTodayMs", (todayUsageMap[pkg] ?: 0L).toDouble())
         putString("iconUri", iconUri)
         putString("iconBase64", "")
     }
     ```
3. **`getWeeklyUsageStats` (`lines 326-354`), `getDayUsageStats` (`lines 394-417`), and `getMonthlyUsageStats` (`lines 856-884`)**:
   - Replace the duplicated/inconsistent `homePackages` and `pkg.contains("launcher")` checks with:
     ```kotlin
     val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)
     val imePackages = SecurityHelper.getImePackages(reactApplicationContext)
     ```
     and filter using `!SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)`.

---

## 3.4 `MidnightResetReceiver.kt`, `WeeklySummaryReceiver.kt`, `AccessibilityWatchdogWorker.kt`, `BlackoutNotificationManager.kt`, `BlackoutWidgetProvider.kt`, `BlackoutTileService.kt`, `MainApplication.kt`
**Fixes**: `B-04`, `D-02`, `D-03`, `D-04`, `D-06`

1. **`MidnightResetReceiver.kt` (`lines 18-53`)**:
   - Use `val todayStr = SecurityHelper.getTodayDateString()` (`Locale.US`).
   - Treat `ACTION_BOOT_COMPLETED`, `"android.intent.action.QUICKBOOT_POWERON"`, and `Intent.ACTION_MY_PACKAGE_REPLACED` as `isBoot`:
     ```kotlin
     val isBoot = action == Intent.ACTION_BOOT_COMPLETED ||
                  action == "android.intent.action.QUICKBOOT_POWERON" ||
                  action == Intent.ACTION_MY_PACKAGE_REPLACED

     if (isBoot) {
         Log.d(TAG, "Device booted or package replaced ($action). Restoring locks and scheduling alarms.")
         val didReset = SecurityHelper.ensureDailyResetIfNeeded(context)
         SecurityHelper.restoreLockedApps(context)
         SecurityHelper.scheduleMidnightReset(context)
         AccessibilityWatchdogWorker.schedule(context)
         WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
         BlackoutNotificationManager.updateStatusBarNotification(context, true)
         BlackoutWidgetProvider.updateAllWidgets(context)
         if (didReset) {
             val appsCount = try {
                 org.json.JSONArray(SecurityHelper.getAppPrefs(context).getString("locked_apps_json", "[]") ?: "[]").length()
             } catch (_: Exception) { 0 }
             BlackoutNotificationManager.sendMidnightResetNotification(context, appsCount)
         }
     } else {
         if (lastResetDate != todayStr) {
             Log.d(TAG, "Midnight reached for date: $todayStr. Performing daily reset.")
             val resetCount = SecurityHelper.resetMidnightLocks(context)
             prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
             BlackoutNotificationManager.sendMidnightResetNotification(context, resetCount)
         } else {
             Log.d(TAG, "Midnight reset already executed for date $todayStr. Skipping duplicate reset.")
         }
         SecurityHelper.scheduleMidnightReset(context)
         BlackoutWidgetProvider.updateAllWidgets(context)
     }
     ```
2. **`WeeklySummaryReceiver.kt` (`lines 15-55`)**:
   - At the top of `onReceive`:
     ```kotlin
     override fun onReceive(context: Context, intent: Intent?) {
         val action = intent?.action
         BlackoutLogger.i(context, TAG, "WeeklySummaryReceiver triggered (action=$action).")
         scheduleWeeklySummaryAlarm(context)
         if (action == Intent.ACTION_BOOT_COMPLETED ||
             action == "android.intent.action.QUICKBOOT_POWERON" ||
             action == Intent.ACTION_MY_PACKAGE_REPLACED) {
             return
         }
     ```
   - For the weekly usage calculation (`lines 31-43`), filter out excluded packages using `val homePackages = SecurityHelper.getHomePackages(context)` and `val imePackages = SecurityHelper.getImePackages(context)` and `if (SecurityHelper.isExcludedFromUsageTotal(context, stat.packageName, homePackages, imePackages)) continue`.
3. **`AccessibilityWatchdogWorker.kt` (`lines 14-52`)**:
   - Call `SecurityHelper.ensureDailyResetIfNeeded(applicationContext)` and `SecurityHelper.restoreLockedApps(applicationContext)`.
   - Check `val isBound = BlackoutAccessibilityService.instance != null`.
   - If `!isEnabled || !isBound`:
     ```kotlin
     BlackoutLogger.w(applicationContext, "Watchdog", "Accessibility service inactive (isEnabled=$isEnabled, isBound=$isBound) with active tracked apps. Sending alert.")
     BlackoutNotificationManager.sendWatchdogAlert(applicationContext)
     ```
   - Else ensure `BlackoutNotificationManager.updateStatusBarNotification(applicationContext, true)` and `SecurityHelper.scheduleMidnightReset(applicationContext)`.
4. **`BlackoutNotificationManager.kt` (`lines 30-49, 247-276`)**:
   - Make `const val STATUS_BAR_NOTIFICATION_ID = 9005` internal/public so `BlackoutAccessibilityService` can reference it.
   - Standardize `SimpleDateFormat("yyyy-MM-dd", Locale.US)` on lines `37` and `46`.
   - Extract `fun buildStatusBarNotification(context: Context, summaryText: String? = null): android.app.Notification?` from `updateStatusBarNotification` so both `updateStatusBarNotification` and `BlackoutAccessibilityService.promoteToForegroundIfAllowed()` use the exact same notification builder.
5. **`BlackoutWidgetProvider.kt` (`lines 65-105`)**:
   - Call `SecurityHelper.ensureDailyResetIfNeeded(context)` before reading `locked_apps_json`.
   - Inside the loop over `jsonArray` (`lines 75-104`):
     ```kotlin
     val scheduleType = item.optString("scheduleType", "everyday")
     if (!SecurityHelper.isScheduleActiveToday(scheduleType)) continue
     val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
     val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
     val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
     ```
     and use `effectiveLimitMs` instead of raw `dailyLimitMs`, plus clamp `initialUsageMs` (`val effectiveInitial = if (liveUsage >= initialUsageMs) initialUsageMs else 0.0`).
6. **`BlackoutTileService.kt` (`lines 25-28`)**:
   - Call `BlackoutWidgetProvider.updateAllWidgets(this)` right after `SecurityHelper.startFocusSession(this, 25)`.
7. **`MainApplication.kt` (`lines 42-53`)**:
   - In `onCreate()`, also call:
     ```kotlin
     SecurityHelper.ensureDailyResetIfNeeded(this)
     SecurityHelper.restoreLockedApps(this)
     SecurityHelper.scheduleMidnightReset(this)
     ```

---

## 3.5 `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/xml/accessibility_service_config.xml`, and `plugins/withBlackoutNativeModule.js`
**Fixes**: `D-02`, `D-03`

1. **`android/app/src/main/AndroidManifest.xml`**:
   - Add foreground service permissions at lines `13-15`:
     ```xml
     <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
     <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE"/>
     ```
   - Update `<service android:name=".BlackoutAccessibilityService" ...>` (`lines 29-34`):
     ```xml
     <service
         android:name=".BlackoutAccessibilityService"
         android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
         android:exported="true"
         android:stopWithTask="false"
         android:foregroundServiceType="specialUse"
         android:label="Blackout Accessibility Service">
       <property
           android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
           android:value="accessibility_app_limit_enforcement"/>
       <intent-filter>
         <action android:name="android.accessibilityservice.AccessibilityService"/>
       </intent-filter>
       <meta-data android:name="android.accessibilityservice" android:resource="@xml/accessibility_service_config"/>
     </service>
     ```
   - Update `MidnightResetReceiver` and `WeeklySummaryReceiver` (`lines 41-50`) to also receive `QUICKBOOT_POWERON` and `MY_PACKAGE_REPLACED`:
     ```xml
     <receiver android:name=".MidnightResetReceiver" android:exported="false">
       <intent-filter>
         <action android:name="android.intent.action.BOOT_COMPLETED"/>
         <action android:name="android.intent.action.QUICKBOOT_POWERON"/>
         <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
       </intent-filter>
     </receiver>
     <receiver android:name=".WeeklySummaryReceiver" android:exported="false">
       <intent-filter>
         <action android:name="android.intent.action.BOOT_COMPLETED"/>
         <action android:name="android.intent.action.QUICKBOOT_POWERON"/>
         <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
       </intent-filter>
     </receiver>
     ```
2. **`android/app/src/main/res/xml/accessibility_service_config.xml`**:
   - Match `plugins/withBlackoutNativeModule.js:180-186`:
     ```xml
     <?xml version="1.0" encoding="utf-8"?>
     <accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
         android:accessibilityEventTypes="typeWindowStateChanged"
         android:accessibilityFeedbackType="feedbackGeneric"
         android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows"
         android:canRetrieveWindowContent="true"
         android:description="@string/accessibility_service_description"
         android:notificationTimeout="0" />
     ```
3. **`plugins/withBlackoutNativeModule.js`**:
   - Add `"android.permission.FOREGROUND_SERVICE"` and `"android.permission.FOREGROUND_SERVICE_SPECIAL_USE"` to `permissionsToAdd` (`lines 13-23`).
   - Add `"android:stopWithTask": "false"` and `"android:foregroundServiceType": "specialUse"` on `BlackoutAccessibilityService` (`lines 60-66`).
   - Remove lines `93-96` (which deleted `BlackoutDeviceAdminReceiver`) and include `QUICKBOOT_POWERON` and `MY_PACKAGE_REPLACED` on `MidnightResetReceiver` and `WeeklySummaryReceiver`.

---

## 3.6 `src/services/storage.ts` & `src/services/nativeBridge.ts` & `src/services/backupService.ts`
**Fixes**: `A-02`, `D-01`, `E-01`, `E-02`, `E-04`, `E-08`

### A. `src/services/nativeBridge.ts` (`lines 121-128`)
Wrap `getLockedApps()` in a `try / catch` block so malformed JSON or native errors never crash `StorageService.getTrackedApps()`:
```ts
  async getLockedApps(): Promise<TrackedApp[]> {
    if (Platform.OS === "android" && NativeBlackout?.getLockedApps) {
      try {
        const value = await NativeBlackout.getLockedApps();
        const apps = JSON.parse(value);
        return Array.isArray(apps) ? apps : [];
      } catch (e) {
        console.warn("NativeBridge.getLockedApps failed", e);
        return [];
      }
    }
    return [];
  },
```

### B. `src/services/storage.ts`
1. **Add deterministic `inferAppCategory` helper (`top of src/services/storage.ts`)**:
   ```ts
   export const inferAppCategory = (
     packageName: string,
     existingCategory?: string
   ): "SOCIAL" | "GAMES" | "MEDIA" | "BROWSERS" | "TOOLS" => {
     const upper = (existingCategory || "").trim().toUpperCase();
     if (
       upper === "SOCIAL" ||
       upper === "GAMES" ||
       upper === "MEDIA" ||
       upper === "BROWSERS" ||
       upper === "TOOLS"
     ) {
       return upper;
     }
     const lower = packageName.toLowerCase();
     if (
       lower.includes("whatsapp") ||
       lower.includes("instagram") ||
       lower.includes("twitter") ||
       lower.includes("facebook") ||
       lower.includes("snapchat") ||
       lower.includes("tiktok") ||
       lower.includes("telegram") ||
       lower.includes("reddit") ||
       lower.includes("discord") ||
       lower.includes("threads") ||
       lower.includes("linkedin") ||
       lower.includes("pinterest") ||
       lower.includes("messenger")
     ) {
       return "SOCIAL";
     }
     if (
       lower.includes("youtube") ||
       lower.includes("netflix") ||
       lower.includes("spotify") ||
       lower.includes("primevideo") ||
       lower.includes("hotstar") ||
       lower.includes("twitch") ||
       lower.includes("vlc") ||
       lower.includes("music") ||
       lower.includes("video") ||
       lower.includes("player")
     ) {
       return "MEDIA";
     }
     if (
       lower.includes("chrome") ||
       lower.includes("firefox") ||
       lower.includes("browser") ||
       lower.includes("opera") ||
       lower.includes("brave") ||
       lower.includes("duckduckgo") ||
       lower.includes("edge")
     ) {
       return "BROWSERS";
     }
     if (lower.includes("game")) {
       return "GAMES";
     }
     return "TOOLS";
   };
   ```
2. **Fix duplicate `enforcementPaused` in `getSettings()` (`lines 75-86`)**:
   - Delete line `81` (`enforcementPaused: false,` before `...parsed`) and keep line `83` (`enforcementPaused: false,` after `...parsed`).
   - Use `NativeBridge.syncDowntimeSettings?.(...)` at line `69`.
3. **Sync `categoryLimits` in `saveSettings()` (`lines 103-125`) & guard `NativeBridge` calls with optional chaining**:
   ```ts
   await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizedSettings));
   await NativeBridge.resumeEnforcement?.();
   NativeBridge.syncNotificationSettings?.(
     settings.warningNotifications !== false,
     settings.lockoutNotifications !== false,
     settings.midnightResetNotifications !== false,
     settings.statusBarNotification !== false
   );
   NativeBridge.syncDowntimeSettings?.({ enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" });
   NativeBridge.syncHapticSetting?.(settings.hapticFeedback !== false);
   if (settings.bankingExclusions) {
     NativeBridge.syncBankingExclusions?.(settings.bankingExclusions);
   }
   if (settings.categoryLimits) {
     NativeBridge.syncCategoryLimits?.(settings.categoryLimits);
   }
   ```
4. **Fix `getTrackedApps()` merge order (`lines 148-173`)**:
   - Fetch `nativeApps = (await NativeBridge.getLockedApps?.()) || []` **before** calling `applyMidnightResetIfNeeded` so `applyMidnightResetIfNeeded` cannot overwrite native locks from today before they are merged!
   - When merging `nativeApps` into `apps`:
     - An entry in `nativeApps` is active today if `nativeApp.lockDate === today` OR `(nativeApp.lockExpirationTimestamp && nativeApp.lockExpirationTimestamp > now)`.
     - Merge `isLocked: Boolean(existing.isLocked || (nativeIsFromToday && nativeApp.isLocked))`, `usedTodayMs: nativeIsFromToday ? Math.max(existing.usedTodayMs || 0, nativeApp.usedTodayMs || 0) : existing.usedTodayMs`, `lockDate: nativeIsFromToday && nativeApp.isLocked ? today : existing.lockDate`, `lockExpirationTimestamp: nativeIsFromToday && nativeApp.isLocked ? (nativeApp.lockExpirationTimestamp || getNextMidnightTimestamp()) : existing.lockExpirationTimestamp`, and backfill `category: inferAppCategory(existing.packageName, existing.category || nativeApp.category)`.
     - Then pass the merged array through `applyMidnightResetIfNeeded(mergedApps)` and persist to `AsyncStorage` if any native state or category was merged.
5. **Fix `applyMidnightResetIfNeeded(apps)` (`lines 184-244`)**:
   - In addition to resetting expired/new-day items, if `!app.isLocked && app.lockExpirationTimestamp && app.lockExpirationTimestamp > 0`, clear `lockExpirationTimestamp: 0` (fixes legacy unlocked items that had `lockExpirationTimestamp: nextMidnight`).
   - Also backfill missing `category` via `inferAppCategory(app.packageName, app.category)`.
   - At lines `238-240`, call `NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updatedApps))` before `NativeBridge.syncLockedPackages?.(lockedPkgs)`.
6. **Fix `addTrackedApp()` (`lines 271-326`)**:
   - Align daily limit semantics with Digital Wellbeing and `HomeScreen` **App activity**:
     ```ts
     const resolvedCategory = inferAppCategory(packageName, category);
     const resolvedSchedule = scheduleType || "everyday";
     const resolvedWeekendLimit = weekendLimitMs || 0;
     const effectiveLimit = getEffectiveDailyLimitMs(dailyLimitMs, resolvedWeekendLimit);
     const shouldLockImmediately =
       isScheduleActiveToday(resolvedSchedule) &&
       effectiveLimit > 0 &&
       initialUsage >= effectiveLimit;
     const nextMidnight = getNextMidnightTimestamp();

     const newApp: TrackedApp = {
       packageName,
       appName,
       dailyLimitMs,
       usedTodayMs: initialUsage,
       initialUsageMs: 0,
       isLocked: shouldLockImmediately,
       lockDate: today,
       lockedAtTimestamp: shouldLockImmediately ? Date.now() : undefined,
       lockExpirationTimestamp: shouldLockImmediately ? nextMidnight : 0,
       category: resolvedCategory,
       iconName,
       iconBase64,
       iconUri,
       scheduleType: resolvedSchedule,
       weekendLimitMs: resolvedWeekendLimit,
     };

     const updated = [...apps, newApp];
     await StorageService.saveTrackedApps(updated);
     NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updated));
     if (shouldLockImmediately) {
       NativeBridge.syncLockedPackages?.(updated.filter((a) => a.isLocked).map((a) => a.packageName));
     }
     return { success: true };
     ```
7. **Fix `updateAppUsage`, `updateTrackedAppAllowance`, and `removeTrackedApp` (`lines 328-350, 397-464`)**:
   - In all three methods, clamp `initialUsageMs`:
     `const effectiveInitial = currentDeviceUsageMs >= (app.initialUsageMs || 0) ? (app.initialUsageMs || 0) : 0;`
     `const elapsed = Math.max(app.usedTodayMs || 0, Math.max(0, currentDeviceUsageMs - effectiveInitial));`
   - In `updateTrackedAppAllowance` (`lines 412-425`) and `removeTrackedApp` (`lines 446-448`), use `const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);` and check `effectiveLimit > 0` instead of `app.dailyLimitMs > 0`.
   - In `updateTrackedAppAllowance`, after updating `dailyLimitMs`, `scheduleType`, and `weekendLimitMs`, also re-evaluate whether the new effective limit is already reached today:
     ```ts
     const nextSchedule = scheduleType ?? app.scheduleType ?? "everyday";
     const nextWeekendLimit = weekendLimitMs !== undefined ? weekendLimitMs : (app.weekendLimitMs ?? 0);
     const nextEffectiveLimit = getEffectiveDailyLimitMs(newDailyLimitMs, nextWeekendLimit);
     const nowLocked = isScheduleActiveToday(nextSchedule) && nextEffectiveLimit > 0 && elapsed >= nextEffectiveLimit;
     apps[existingIndex] = {
       ...app,
       dailyLimitMs: newDailyLimitMs,
       usedTodayMs: elapsed,
       scheduleType: nextSchedule,
       weekendLimitMs: nextWeekendLimit,
       isLocked: nowLocked,
       lockedAtTimestamp: nowLocked ? (app.lockedAtTimestamp || Date.now()) : undefined,
       lockExpirationTimestamp: nowLocked ? getNextMidnightTimestamp() : 0,
     };
     ```

### C. `src/services/backupService.ts` (`lines 150-185`)
Normalize `validTrackedApps` through `applyMidnightResetIfNeeded` before saving and syncing so old-day backup locks are reset before reaching Native:
```ts
      const normalizedApps = await StorageService.applyMidnightResetIfNeeded(validTrackedApps);
      await StorageService.saveTrackedApps(normalizedApps);

      if (settings && typeof settings === "object") {
        await StorageService.saveSettings(settings);
      }

      if (onboarding_completed) {
        await AsyncStorage.setItem("onboarding_completed", String(onboarding_completed));
      }

      if (
        focus_streak &&
        typeof focus_streak === "object" &&
        typeof focus_streak.currentStreak === "number" &&
        typeof focus_streak.lastActiveDate === "string"
      ) {
        await StorageService.saveFocusStreakRecord(focus_streak);
      }

      if (native_prefs && typeof native_prefs === "string") {
        await NativeBridge.restoreNativePrefsSnapshot(native_prefs);
      }

      await NativeBridge.resumeEnforcement();

      // Re-sync normalized apps after restoreNativePrefsSnapshot so stale snapshot locks are overwritten
      NativeBridge.syncLockedAppsToNative(JSON.stringify(normalizedApps));
      NativeBridge.syncLockedPackages(normalizedApps.filter((a) => a.isLocked).map((a) => a.packageName));
      if (settings?.categoryLimits) {
        NativeBridge.syncCategoryLimits(settings.categoryLimits);
      }
```

---

## 3.7 `src/context/AppContext.tsx`, `src/utils/streak.ts`, `src/services/motivationEngine.ts`, `src/services/exportService.ts`
**Fixes**: `A-05`, `E-01`, `E-02`, `E-03`, `E-04`, `E-06`, `E-07`, `E-08`, `F-09`

### A. `src/context/AppContext.tsx`
1. **Remove unused legacy raster `require()`s (`lines 49-52, 183-195, 703-706`)**:
   - Remove `logoVersion`, `appLogo`, `masterLogo`, `foregroundLogo` from `AppContextType` and `AppProvider` value, or keep `logoVersion: "light" | "dark"` without requiring the 6 unused PNG files (`favico_logo_*.png`, `master_logo_*.png`, `adaptive_icon_*.png`).
2. **Fix `refreshDataUnlocked()` (`lines 300-374`)**:
   - Sync settings to Native on startup (`categoryLimits`, `bankingExclusions`, `hapticFeedback`, notification settings).
   - Call `await refreshPermissions()`, `await refreshFocusSession()`, and `const dayStats = await refreshUsageStats()` **before** reconciling `loadedApps` and syncing to Native!
   - Reconcile `loadedApps` against `dayStats` immediately (using clamped `initialUsageMs`), save to `StorageService.saveTrackedApps(loadedApps)` if changed, update `setTrackedApps(loadedApps)`, and call `NativeBridge.syncLockedAppsToNative(JSON.stringify(loadedApps))` **before** `NativeBridge.syncLockedPackages(lockedPkgs)`:
     ```ts
     const refreshDataUnlocked = useCallback(async () => {
       const loadedSettings = await StorageService.getSettings();
       await NativeBridge.resumeEnforcement();
       setSettings(loadedSettings);
       setBankingExclusionsState(loadedSettings.bankingExclusions || []);
       setIsEnforcementPaused(false);

       if (loadedSettings.categoryLimits) {
         NativeBridge.syncCategoryLimits(loadedSettings.categoryLimits);
       }
       if (loadedSettings.bankingExclusions) {
         NativeBridge.syncBankingExclusions(loadedSettings.bankingExclusions);
       }
       NativeBridge.syncHapticSetting(loadedSettings.hapticFeedback !== false);
       NativeBridge.syncNotificationSettings(
         loadedSettings.warningNotifications !== false,
         loadedSettings.lockoutNotifications !== false,
         loadedSettings.midnightResetNotifications !== false,
         loadedSettings.statusBarNotification !== false
       );

       const [, , dayStats, installedResult] = await Promise.all([
         refreshPermissions(),
         refreshFocusSession(),
         refreshUsageStats(),
         NativeBridge.getInstalledAppsResult(),
       ]);

       let loadedApps = await StorageService.getTrackedApps();
       const initialCount = loadedApps.length;
       const installedApps = installedResult.apps;
       const installedMap = new Map(installedApps.map((a) => [a.packageName, a]));

       if (loadedSettings.autoCleanUninstalled !== false && installedResult.status === "success" && installedApps.length > 0) {
         const validApps = loadedApps.filter(
           (app) => app.packageName.startsWith("custom.") || installedMap.has(app.packageName)
         );
         if (validApps.length !== loadedApps.length) {
           loadedApps = validApps;
         }
       }

       const usageMap = new Map((dayStats || []).map((a) => [a.packageName, a.usedMs]));
       const now = Date.now();
       let appsModified = loadedApps.length !== initialCount;

       loadedApps = loadedApps.map((app) => {
         const installed = installedMap.get(app.packageName);
         const nextIconUri = app.iconUri || installed?.iconUri;
         const nextIconBase64 = app.iconBase64 || installed?.iconBase64;
         const nextCategory = app.category || installed?.category;

         let nextUsed = app.usedTodayMs || 0;
         let nextLocked = app.isLocked;
         let nextLockedAt = app.lockedAtTimestamp;
         let nextExpiration = app.lockExpirationTimestamp;

         if (!app.packageName.startsWith("custom.") && dayStats) {
           const live = usageMap.get(app.packageName) || 0;
           const rawInitial = app.initialUsageMs || 0;
           const effectiveInitial = live >= rawInitial ? rawInitial : 0;
           nextUsed = Math.max(nextUsed, 0, live - effectiveInitial);
           const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
           nextLocked = app.isLocked || (isScheduleActiveToday(app.scheduleType) && limit > 0 && nextUsed >= limit);
           nextLockedAt = !app.isLocked && nextLocked ? now : app.lockedAtTimestamp;
           nextExpiration = nextLocked ? (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp()) : 0;
         }

         if (
           nextIconUri !== app.iconUri ||
           nextIconBase64 !== app.iconBase64 ||
           nextCategory !== app.category ||
           Math.abs(nextUsed - (app.usedTodayMs || 0)) >= 1000 ||
           nextLocked !== app.isLocked ||
           nextExpiration !== app.lockExpirationTimestamp
         ) {
           appsModified = true;
           return {
             ...app,
             iconUri: nextIconUri,
             iconBase64: nextIconBase64,
             category: nextCategory,
             usedTodayMs: nextUsed,
             isLocked: nextLocked,
             lockedAtTimestamp: nextLockedAt,
             lockExpirationTimestamp: nextExpiration,
           };
         }
         return app;
       });

       if (appsModified) {
         await StorageService.saveTrackedApps(loadedApps);
       }

       setTrackedApps(loadedApps);

       const lockedPkgs = loadedApps.filter((a) => a.isLocked).map((a) => a.packageName);
       NativeBridge.syncLockedAppsToNative(JSON.stringify(loadedApps));
       NativeBridge.syncLockedPackages(lockedPkgs);

       try {
         const currentStreakRecord = await StorageService.getFocusStreakRecord();
         const updatedStreak = updateDurableStreakRecord(currentStreakRecord, weeklyUsageStatsRef.current, loadedApps);
         if (
           updatedStreak.currentStreak !== currentStreakRecord.currentStreak ||
           updatedStreak.lastActiveDate !== currentStreakRecord.lastActiveDate
         ) {
           await StorageService.saveFocusStreakRecord(updatedStreak);
         }
         setStreakRecord(updatedStreak);
       } catch (e) {
         console.warn("Failed to sync durable streak record", e);
       }
     }, [refreshPermissions, refreshFocusSession, refreshUsageStats]);
     ```
3. **Fix `fetchUsage` 3-second loop (`lines 455-468`)**:
   - Clamp `initialUsageMs` so if `live < (app.initialUsageMs || 0)`, `effectiveInitial = 0`:
     ```ts
     const live = usage.get(app.packageName) || 0;
     const rawInitial = app.initialUsageMs || 0;
     const effectiveInitial = live >= rawInitial ? rawInitial : 0;
     const elapsed = Math.max(app.usedTodayMs, 0, live - effectiveInitial);
     ```
4. **Fix Streak Milestone Motivation Overwrite (`lines 655-688`)**:
   - In the `dailyMotivation` `useEffect` (`lines 668-688`), preserve an active `"STREAK_MILESTONE"` motivation for the current day (`todayStr`) so the asynchronous `lastCelebratedMilestone` settings update does not immediately overwrite it:
     ```ts
     setDailyMotivation((prev) => {
       const todayStr = getTodayDateString();
       if (prev?.category === "STREAK_MILESTONE" && prev.dateStr === todayStr && evalResult.category !== "STREAK_MILESTONE") {
         return prev;
       }
       return {
         dateStr: todayStr,
         headline: evalResult.headline,
         message: evalResult.message,
         category: evalResult.category,
         deltaText: evalResult.deltaText,
       };
     });
     ```

### B. `src/utils/streak.ts` (`lines 53-106`)
In `updateDurableStreakRecord`:
- If `weeklyStats.length < 2`, return `record` unchanged (do not advance `lastActiveDate` to `todayStr` before weekly usage history has loaded!).
- At line `87`, remove `|| trackedApps.length > 0` so `const compliant = yesterdayUsage <= thresholdMs;`.

### C. `src/services/motivationEngine.ts` (`lines 55-77, 138-167`)
- At line `65`, replace `Math.floor(Math.random() * matching.length)` with a deterministic daily seed:
  ```ts
  const daySeed = Math.floor(Date.now() / 86400000);
  const index = daySeed % matching.length;
  ```
- At lines `139` and `155`, replace `const deltaMs = Math.abs(diffYesterday < 0 ? diffYesterday : diffAvg);` with:
  ```ts
  const deltaMs = Math.abs(Math.min(diffYesterday, diffAvg));
  ```

### D. `src/services/exportService.ts` (`lines 116-122, 645-663`)
- Import `getEffectiveDailyLimitMs` from `./storage` and at line `118` format `getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs)` instead of `app.dailyLimitMs`.
- In `shareRangePdf` (`lines 645-663`), re-throw errors from `generateRangePdf` (or allow `StatsScreen.handleGeneratePdf` to catch and display `err instanceof Error ? err.message : ...`).

---

## 3.8 Theme Tokens, Tailwind Config & Shared UI Components
**Fixes**: `A-04`, `F-01`, `F-04`, `F-06`, `F-10`

### A. `src/theme/tokens.ts` (`lines 182-212`)
Keep `background: "#000000"` and `surface: "#000000"` (preserving pure AMOLED black and passing `theme.test.ts:47-48`), while restoring distinct dark elevation/track shades for `surfaceRaised`, `surfaceMuted`, and `chartTrack`:
```ts
  if (isDark) {
    return {
      background: "#000000",
      surface: "#000000",
      surfaceRaised: "#121212",
      surfaceMuted: "#1A1A1A",
      textPrimary: "#F5F5F2",
      textSecondary: "#B8B8B5",
      textTertiary: "#999995",
      borderSubtle: "#242424",
      borderControl: "#777773",
      accent: accentDef.accentFill,
      accentInk: accentDef.darkModeAccentInk,
      onAccent: accentDef.onAccentText,
      accentContainer: accentDef.containerDark,
      onAccentContainer: accentDef.onContainerDark,
      danger: "#F0A6AF",
      dangerContainer: "#3C252D",
      warning: "#DBC48E",
      warningContainer: "#3D321A",
      success: "#A2CFB3",
      successContainer: "#1E3827",
      chartNeutral: "#3B3B3B",
      chartActive: accentDef.accentFill,
      chartSecondary: "#9F9D98",
      chartTertiary: "#C8C7C3",
      chartTrack: "#2E2E2E",
      chartLocked: "#F0A6AF",
      shades: THEME_SHADES_DARK[resolved],
    };
  }
```

### B. `tailwind.config.js` (`lines 39-40, 91, 96-110`)
- Update `"surface-raised-dark": "#121212"`, `"surface-muted-dark": "#1A1A1A"`, `"chart-track-dark": "#2E2E2E"`.
- Update `fontFamily` (`lines 96-110`):
  ```js
      fontFamily: {
        display: ["Inter-SemiBold"],
        "display-bold": ["Inter-Bold"],
        "display-regular": ["Inter-Regular"],
        "display-medium": ["Inter-Medium"],
        body: ["Inter-Regular"],
        "body-regular": ["Inter-Regular"],
        "body-medium": ["Inter-Medium"],
        "body-semibold": ["Inter-SemiBold"],
        "body-bold": ["Inter-Bold"],
        mono: ["Inter-Regular"],
        "mono-regular": ["Inter-Regular"],
        "mono-medium": ["Inter-Medium"],
        "mono-semibold": ["Inter-SemiBold"],
        "mono-bold": ["Inter-Bold"],
      },
  ```

### C. `src/components/ui/Modal.tsx` (`lines 131-158`)
Support `calloutVariant === "warning"` explicitly:
```tsx
              {calloutText ? (
                <View
                  style={{
                    backgroundColor:
                      calloutVariant === "info"
                        ? tokens.accentContainer
                        : calloutVariant === "warning"
                        ? tokens.warningContainer
                        : tokens.dangerContainer,
                    borderColor:
                      calloutVariant === "info"
                        ? tokens.accent
                        : calloutVariant === "warning"
                        ? tokens.warning
                        : tokens.danger,
                    borderWidth: 1,
                  }}
                  className="p-3 rounded-[8px]"
                >
                  <Text
                    style={{
                      color:
                        calloutVariant === "info"
                          ? tokens.onAccentContainer
                          : calloutVariant === "warning"
                          ? tokens.warning
                          : tokens.danger,
                    }}
                    className="text-[13px] font-body-semibold text-center"
                  >
                    {calloutText}
                  </Text>
                </View>
              ) : null}
```

### D. `src/components/DonutChart.tsx` (`lines 140-161, 267-348`)
Measure the tooltip's rendered width via `const [tooltipWidth, setTooltipWidth] = React.useState(116);` (`onLayout={(e) => setTooltipWidth(e.nativeEvent.layout.width)}`) and clamp `tooltipLeft` so it never overflows the right screen margin:
```tsx
  let tooltipTop = -46;
  let tooltipLeft = center - tooltipWidth / 2;
  let caretOffset = 0;
  let caretAtBottom = true;

  if (selectedMidAngle !== null) {
    const xMid = center + radius * Math.sin(selectedMidAngle);
    const yMid = center - radius * Math.cos(selectedMidAngle);

    if (yMid <= center) {
      tooltipTop = Math.max(-46, yMid - strokeWidth / 2 - 44);
      caretAtBottom = true;
    } else {
      tooltipTop = Math.min(size - 2, yMid + strokeWidth / 2 + 4);
      caretAtBottom = false;
    }

    const minLeft = -24;
    const maxLeft = size - tooltipWidth + 4;
    tooltipLeft = Math.max(minLeft, Math.min(maxLeft, xMid - tooltipWidth / 2));
    caretOffset = Math.max(-tooltipWidth / 2 + 10, Math.min(tooltipWidth / 2 - 10, xMid - (tooltipLeft + tooltipWidth / 2)));
  }
```
And apply `transform: [{ translateX: caretOffset }]` to the top/bottom caret `<View>` and `onLayout={(e) => setTooltipWidth(e.nativeEvent.layout.width)}` to the tooltip container `<View>`.

### E. `src/components/ui/ProgressBar.tsx` (`lines 14-33`) & `src/components/AnimatedScreen.tsx` (`lines 1-56`)
1. In `ProgressBar.tsx:31`, hide the animated fill until `trackWidth > 0` (`opacity: trackWidth > 0 ? 1 : 0`) so it never flashes centered on initial mount.
2. In `AnimatedScreen.tsx`, use `const reduceMotion = useReducedMotion();` from `../utils/useReducedMotion` instead of raw `AccessibilityInfo.isReduceMotionEnabled()`.

---

## 3.9 Screens Blueprint (`SettingsScreen.tsx`, `HomeScreen.tsx`, `AddAppScreen.tsx`, `StatsScreen.tsx`, `PermissionsScreen.tsx`, `OnboardingScreen.tsx`)
**Fixes**: `A-01`, `A-04`, `A-05`, `E-04`, `E-05`, `E-08`, `F-01`, `F-02`, `F-03`, `F-05`, `F-07`, `F-08`, `F-09`, `F-10`

### A. `src/screens/SettingsScreen.tsx`
1. **Fix `insets` crash & safe-area padding (`lines 1-14, 112, 236, 1069, 1210`)**:
   - Import `Platform, StatusBar, ActivityIndicator` from `"react-native"` (remove unused `Image` at line `10` and `ShieldAlert` at line `40`).
   - Import `{ useSafeAreaInsets }` from `"react-native-safe-area-context"`.
   - Inside `SettingsScreen`, call `const insets = useSafeAreaInsets();`.
   - At line `236`, set:
     ```tsx
     paddingTop:
       Platform.OS === "android"
         ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
         : Math.max(insets.top, 16),
     ```
   - At lines `1069` and `1210` (Category Limit & Banking Exclusions bottom sheets), add `paddingBottom: Math.max(insets.bottom, 24)` to the sheet container style.
2. **Notification permission check when toggling notification switches (`lines 568-683`)**:
   - Add a helper `handleToggleNotification`:
     ```tsx
     const handleToggleNotification = async (
       key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications" | "statusBarNotification",
       enabled: boolean
     ) => {
       if (enabled && !permissions.notifications) {
         await NativeBridge.requestNotificationPermission();
         await refreshPermissions();
       }
       await updateNotificationSetting(key, enabled);
     };
     ```
     and bind all 4 notification `<Switch>` components to `handleToggleNotification`.
3. **Battery row status indicator (`lines 852-882`)**:
   - Display `permissions.batteryOptimization ? "Unrestricted" : "Optimize"` next to `<ChevronRight />`, matching the `"App permissions"` row.
4. **Banking Exclusions modal fixes (`lines 148-159, 1226-1318`)**:
   - Change modal subtitle (`line 1230`) to `"Excluded from Focus Sessions; daily limits still apply."` (matching row subtitle at line `913`).
   - Add `bankingLoading` state in `handleOpenBankingModal`, a clear (`X`) button when `bankingSearch.length > 0` (`line 1260`), `ListEmptyComponent` on the `FlatList`, and remove the duplicate `if (isHapticEnabled) HapticsService.tick();` inside `<Switch onValueChange>` at line `1310` (`MechanicalSwitch` already triggers `HapticsService.tick()`).

### B. `src/screens/HomeScreen.tsx`
1. **Remove unused `Image` (`line 9`) and `Lock` (`line 30`) imports**; import `{ getEffectiveDailyLimitMs, isScheduleActiveToday }` from `"../services/storage"`.
2. **Fix `donutSlices` sub-minute total & remainder handling (`lines 286-317`)**:
   ```tsx
   const donutSlices: DonutChartSlice[] = useMemo(() => {
     if (validDeviceApps.length === 0) {
       if (totalUsedTodayMs >= 30000) {
         return [{ key: "all", name: "Screen time", value: totalUsedTodayMs, color: tokens.shades[0] }];
       }
       return [];
     }

     const topApps = validDeviceApps.slice(0, 9);
     const topSum = topApps.reduce((acc, curr) => acc + curr.usedMs, 0);
     const remainder = Math.max(0, totalUsedTodayMs - topSum);
     const hasRemainder = remainder > 0;
     const totalSlicesCount = hasRemainder ? topApps.length + 1 : topApps.length;
     const palette = getDonutSegmentColors(colorTheme, totalSlicesCount, isDark);

     const result: DonutChartSlice[] = topApps.map((app, idx) => ({
       key: app.packageName,
       name: app.appName.length > 14 ? app.appName.substring(0, 13) + "…" : app.appName,
       value: app.usedMs,
       color: palette[idx] || tokens.shades[idx % tokens.shades.length],
     }));

     if (hasRemainder) {
       result.push({
         key: "remaining",
         name: "Remaining apps",
         value: remainder,
         color: palette[topApps.length] || tokens.chartTrack,
       });
     }

     return result;
   }, [validDeviceApps, totalUsedTodayMs, colorTheme, isDark, tokens.shades, tokens.chartTrack]);
   ```
3. **Match Top-3 App Activity bar color & track (`lines 531-585`)**:
   - Set `const shadeColor = donutSlices.find((s) => s.key === app.packageName)?.color || tokens.shades[idx];` (`line 533`).
   - Set `backgroundColor: isSelected ? tokens.surfaceMuted : "transparent"` (`line 542`).
   - Set `backgroundColor: tokens.chartTrack` (`line 571`).
4. **Fix App Limits row calculation (`lines 883-949`)**:
   ```tsx
   const used = app.usedTodayMs || 0;
   const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs) || 1;
   const scheduleActive = isScheduleActiveToday(app.scheduleType);
   const progressPct = Math.min(100, (used / limit) * 100);
   const isOver = app.isLocked || (scheduleActive && used >= limit);
   ```
5. **Fix Edit Allowance Modal (`lines 173-209, 969-1169`)**:
   - In `handleSaveAllowance` (`lines 173-205`), call `setEditingApp(null);` **before** `setDialogConfig({ visible: true, ... })` so two `<RNModal>` dialogs never stack simultaneously.
   - Add `"45m"` preset to the preset list (`15m, 30m, 45m, 1h, 2h`).
   - Add `fontVariant: ["tabular-nums"]` on the `editHours` and `editMinutes` `<Text>` nodes (`lines 1076, 1125`).
   - Render the **Active days** (`"everyday" | "weekdays" | "weekends"`) segmented selector right above the Cancel/Save buttons (`lines 1147-1148`), matching `AddAppScreen.tsx:709-754`.
6. **Ensure 48dp touch targets / `hitSlop`**:
   - On Focus duration chips (`line 722`) and Start button (`line 751`), set `minHeight: 44` + `hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}`; on the empty-state `+` button (`line 861`) and `Trash2` button (`line 935`), set `hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}`.

### C. `src/screens/AddAppScreen.tsx`
1. **Import `useSafeAreaInsets` from `"react-native-safe-area-context"` and `InlineNotice` from `"../components/ui/InlineNotice"`**; remove unused `Image` import (`line 8`); destructure `todayDeviceUsage` from `useApp()`.
2. **Handle load errors & merge live `todayDeviceUsage` (`lines 96-112`)**:
   - Add `const [loadError, setLoadError] = useState<string | null>(null);` and a `loadInstalledApps` callback:
     ```tsx
     const loadInstalledApps = useCallback(() => {
       setLoading(true);
       setLoadError(null);
       NativeBridge.getInstalledAppsResult()
         .then((res) => {
           if (res.status !== "success") {
             setLoadError(res.errorMessage || "Installed apps could not be loaded.");
           }
           setAppsList(res.apps);
           setLoading(false);
         })
         .catch(() => {
           setLoadError("Installed apps could not be loaded.");
           setLoading(false);
         });
     }, []);
     ```
   - Merge `todayDeviceUsage` and `inferAppCategory` into `appsList` via `useMemo`:
     ```tsx
     const enrichedApps = useMemo(() => {
       const usageMap = new Map(todayDeviceUsage.map((u) => [u.packageName, u.usedMs]));
       return appsList.map((app) => ({
         ...app,
         usedTodayMs: Math.max(app.usedTodayMs || 0, usageMap.get(app.packageName) || 0),
         category: inferAppCategory(app.packageName, app.category),
       }));
     }, [appsList, todayDeviceUsage]);
     ```
     and use `enrichedApps` in `filteredApps`!
3. **Remove nested `TouchableOpacity` on `+` icon (`lines 291-303`) & show configured allowance on tracked rows (`lines 288-290`)**:
   - Change the inner `<TouchableOpacity>` at line `291` to a `<View>` (since the entire row `<TouchableOpacity>` at line `257` already handles `onPress={() => openLimitModal(item)}`).
   - On already-tracked rows, display the configured daily limit (e.g. `30m / day`) alongside `<StatusPill isLocked={isLocked} />`.
4. **Apply `paddingBottom: Math.max(insets.bottom, 24)` to the Limit Configuration bottom sheet (`line 526`)** and add `fontVariant: ["tabular-nums"]` on lines `561, 644, 689`.

### D. `src/screens/StatsScreen.tsx`
1. **Remove unused `Image` import (`line 7`)**; import `Platform, StatusBar` from `"react-native"`, and at line `611` use:
   ```tsx
   paddingTop:
     Platform.OS === "android"
       ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
       : Math.max(insets.top, 16),
   ```
2. **Fix Requirement 9 `> 60,000 ms` filter (`lines 322-325, 445-448`)**:
   ```tsx
   const qualifyingOverviewApps = useMemo(() => {
     return currentOverviewApps.filter(
       (a) => a.usedMs > 60000 && !a.packageName.startsWith("com.blackout.app")
     );
   }, [currentOverviewApps]);
   ```
   and at lines `446-448`:
   ```tsx
   const qualifyingCalendarApps = useMemo(() => {
     return calendarDayApps.filter(
       (a) => a.usedMs > 60000 && !a.packageName.startsWith("com.blackout.app")
     );
   }, [calendarDayApps]);
   ```
3. **Clamp Overview Date Stepper to `-6..0` (`lines 738-742, 751-752`)**:
   - Change `selectedDayOffset <= -29` to `selectedDayOffset <= -6` and `Math.max(-29, prev - 1)` to `Math.max(-6, prev - 1)` so Overview navigation stays synchronized with the 7-day bar chart and 7-day daily average (while 30-day history is in the `"Last 30 days"` tab).
4. **Fix 7-Day Bar Chart non-selected bar color (`line 963`) & short bar label (`line 972`)**:
   - At line `963`, change `backgroundColor: tokens.accent` to `backgroundColor: isSelected ? tokens.accent : tokens.chartSecondary`.
   - At line `980`, change `color: tokens.onAccent` to `color: isSelected ? tokens.onAccent : (isDark ? "#121212" : "#FFFFFF")`.
   - Only render the in-bar `<Text>` when `barHeightPx >= 44` (`{item.totalUsageMs > 0 && barHeightPx >= 44 && (`) so short bars never clip horizontal text.
5. **Fix usage bar tracks (`lines 1107, 1548`)**:
   - Change `backgroundColor: tokens.surfaceMuted` to `backgroundColor: tokens.chartTrack`.
6. **Disable dead `"Previous range"` button in 30-Day range header (`lines 1224-1241`)**:
   - Set `disabled={true}` and `style={{ ..., backgroundColor: "transparent", opacity: 0.3 }}` on the left chevron button (matching the right chevron button at lines `1253-1269`).
7. **Fix Heatmap Legend light-mode swatch alphas (`lines 1423-1424`)**:
   - Change line `1423` to `backgroundColor: isDark ? tokens.accent + "66" : tokens.accent + "88"` and line `1424` to `backgroundColor: isDark ? tokens.accent + "B3" : tokens.accent + "CC"`, matching the calendar cells at lines `1346, 1349`.
8. **Fix Unselected Export Preset Chip text color (`line 1845`)**:
   - Change `color: tokens.onAccent` to `color: isSelected ? tokens.onAccent : tokens.textSecondary`.
9. **Preserve Specific PDF Export Error Messages & Avoid Nested `<RNModal>` (`lines 598-600, 1659, 1993-2077`)**:
   - At lines `598-600`, set:
     ```tsx
     setExportError(
       err instanceof Error && err.message
         ? err.message
         : "An unexpected error occurred while exporting PDF."
     );
     ```
   - At line `1659`, change `onRequestClose={() => setShowExportSheet(false)}` to:
     ```tsx
     onRequestClose={() => {
       if (datePickerTarget) setDatePickerTarget(null);
       else setShowExportSheet(false);
     }}
     ```
   - Replace the nested `<RNModal>` at lines `1994-2076` with an absolute-positioned overlay `<View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, ... }}>` inside the Export Sheet modal so two native Android `<RNModal>` instances are never nested.

### E. `src/screens/PermissionsScreen.tsx` & `src/screens/OnboardingScreen.tsx`
1. In `PermissionsScreen.tsx`:
   - Check `const [canGoBack, setCanGoBack] = useState(false);` via `StorageService.isOnboardingCompleted().then(setCanGoBack)` on mount. When `canGoBack` is `true`, render a Back button in the header (`lines 153-166`) that navigates back to `"settings"` (or `"home"`), and update line `368` to `"Notifications and battery exemption are optional."`
2. In `OnboardingScreen.tsx:215`:
   - Remove the double border on the appearance segmented control by keeping `borderWidth: 0` on the inner buttons, using `borderRightWidth: optionIndex < 2 ? 1 : 0`, `borderColor: tokens.borderControl`, and highlighting the active option with `backgroundColor: selected ? tokens.accentContainer : tokens.background`.

---

## 3.10 Jest & JUnit Test File Updates
**Fixes**: `A-02`, `A-03`, `B-01`, `D-01`

1. **`src/__tests__/auditRegression.test.ts`**:
   - Add `getLockedApps: jest.fn().mockResolvedValue([]), syncCategoryLimits: jest.fn()` to the `NativeBridge` mock (`lines 8-25`).
   - Update line `168` from `expect(loaded.enforcementPaused).toBe(true);` to `expect(loaded.enforcementPaused).toBe(false);`.
2. **`src/__tests__/settingsRedesign.test.ts`**:
   - Add `resumeEnforcement: jest.fn().mockResolvedValue(true), syncCategoryLimits: jest.fn(), syncBankingExclusions: jest.fn()` to the `NativeBridge` mock (`lines 8-16`).
3. **`src/__tests__/branding.test.ts`**:
   - Update line `85` to `expect(expo.splash.backgroundColor).toBe("#000000");`.
   - Update line `96` to `expect(colorsXml).toContain('<color name="splashscreen_background">#000000</color>');`.
4. **`src/__tests__/theme.test.ts`**:
   - Update lines `47-48` to:
     ```ts
     expect(darkTokens.background).toBe("#000000");
     expect(darkTokens.surface).toBe("#000000");
     ```

---

# Part 4: Verification & Test Plan

Every step below must be executed and verified after applying Part 3.

## 4.1 TypeScript Static Type Verification
```bash
npx tsc --noEmit
```
- **Acceptance Criterion**: Exit code `0` with `0` TypeScript errors (`TS2304` in `SettingsScreen.tsx:236` and `TS1117` in `storage.ts:83` resolved).

## 4.2 Jest Unit & Regression Test Suite
```bash
npm test -- --runInBand
```
- **Acceptance Criterion**: All 10 test suites (`auditRegression.test.ts`, `branding.test.ts`, `exportService.test.ts`, `homeRedesign.test.ts`, `limitSuggestion.test.ts`, `motivationEngine.test.ts`, `settingsRedesign.test.ts`, `statsRedesign.test.ts`, `streak.test.ts`, `theme.test.ts`) pass with `0` failures.

## 4.3 Android Gradle Unit Tests & APK Build
```bash
cd android && ./gradlew testDebugUnitTest assembleDebug
```
- **Acceptance Criterion**: `SecurityHelperTest` and `assembleDebug` succeed with exit code `0`.

## 4.4 Live Physical Device Verification (`Infinix X6833B` — `10275333B5001336`)
1. **Install Updated Build & Verify Process/Accessibility Binding**:
   ```bash
   adb -s 10275333B5001336 install -r android/app/build/outputs/apk/debug/app-debug.apk
   adb -s 10275333B5001336 shell monkey -p com.blackout.app -c android.intent.category.LAUNCHER 1
   adb -s 10275333B5001336 shell dumpsys accessibility | grep -A 6 -E "Bound services|Crashed services"
   ```
   - **Acceptance Criterion**: `BlackoutAccessibilityService` is listed in `Bound services`, `Crashed services` is `{}`, and ongoing foreground notification `9005` (`CHANNEL_STATUS`) is active.
2. **Verify Settings Screen Navigation (Crash Regression Test)**:
   - Tap the **Settings** tab on `10275333B5001336`.
   - **Acceptance Criterion**: Settings screen renders cleanly without crashing (`pidof com.blackout.app` remains unchanged, 0 exceptions in `adb -s 10275333B5001336 logcat -d | grep -iE "AndroidRuntime|ReactNativeJS"`).
3. **Verify Digital Wellbeing Timing Parity**:
   - Compare **Today** screen time and per-app durations (Instagram, YouTube, Chrome, WhatsApp) on `HomeScreen` and `StatsScreen` against `dumpsys usagestats` / Android Digital Wellbeing.
   - **Acceptance Criterion**: Intra-app activity transitions (`ModalActivity` -> `InstagramMainActivity`, etc.) no longer drop foreground sessions; `com.transsion.XOSLauncher` is excluded from screen time and `AddAppScreen`.
4. **Verify Daily Limit Enforcement, Overlay Persistence & Restart Survival**:
   - In `AddAppScreen`, verify apps display their real `"<N>m today"` usage and sort properly under `"Most used"`.
   - Add a limit to an app whose today usage already exceeds the limit (e.g., Chrome with `30m` limit when used `52m` today).
   - **Acceptance Criterion**:
     - `HomeScreen` **App limits** immediately displays `52m of 30m • Locked` (no `0m of 30m` contradiction).
     - Opening the locked app triggers the Blocked App Overlay even when the soft keyboard closes (`IME` event ignored).
     - After 6s `sendToHome()` (or if the user re-opens the locked app immediately), the overlay blocks the app every single time (`isTransitioningToHome` is never stuck `true`).
     - Force-restarting the UI or simulating a reboot broadcast (`adb -s 10275333B5001336 shell am broadcast -a android.intent.action.BOOT_COMPLETED -n com.blackout.app/.MidnightResetReceiver`) preserves all active same-day locks and does not fire a spurious Weekly Summary notification.
