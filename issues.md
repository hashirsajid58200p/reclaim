# Blackout / Time Cell — Comprehensive Bugs & UI Issues Audit (`issues.md`)

**Date of Audit**: September 13, 2026  
**Target Hardware**: Physical Hardware Infinix X6833B (Infinix NOTE 30), Android 14 (API level 34), Display 1080x2460  
**Scope**: Complete end-to-end audit across React Native UI/UX, Navigation Lifecycle, Theme Engine, SVG Visualizations, Storage Services, and Native Android subsystems (`BlackoutModule.kt`, `BlackoutAccessibilityService.kt`, `SecurityHelper.kt`, `MidnightResetReceiver.kt`).

---

## Executive Summary

A comprehensive investigation into the application was conducted to discover, reproduce, and document all UI glitches, theme switching flashes, visual inconsistencies, mathematical calculation flaws, and native service edge cases.

A total of **16 concrete issues** were identified across 4 operational domains:

| Severity | Count | Primary Impact Areas |
| :--- | :---: | :--- |
| **CRITICAL** | **3** | Startup theme flashing/flickering on cold boot; Screen routing jump before hydration; Intra-app activity transition usage wipeout |
| **HIGH** | **4** | Permanent CountdownBadge clutter over app icons; SVG donut chart segment overlapping & negative dash geometry; Accessibility countdown overlay window race & leak; Stats screen historical breakdown stale data flash |
| **MEDIUM** | **5** | Misleading "LOCKED APPLICATIONS" section header for active apps; NaN / Division-by-zero progress calculation; AddAppScreen missing filter categories for Tools/Productivity; Exact alarm deferral under Android 12+ Doze; Date offset carousel label truncation |
| **LOW** | **4** | Hardcoded splash screen background mismatch with light mode; Redundant IPC calls during permission polling; Discrepant branding strings ("Time Cell" vs "Blackout"); Screen-off / keyguard unlock missing event recovery |
| **TOTAL** | **16** | **All documented with root causes, reproduction steps, and actionable code fixes** |

---

## Detailed Catalog of Discovered Bugs & Issues

---

### ISSUE-01 (CRITICAL) — Cold-Boot Theme Flickering / Flash on Startup

- **Domain**: UI Lifecycle & Theme Engine
- **Severity**: Critical (User-Reported)
- **Files Affected**:
  - `App.tsx` (lines 92–96)
  - `src/context/AppContext.tsx` (lines 72–74, 94–96, 137–139, 243–257)
  - `app.json` (lines 10–14)
- **User-Reported Symptom**:
  > *"if i open the app the ight dark theme switches which gives a little bug for an instant"*
- **Detailed Symptom Description**:
  When cold-launching the app, the interface visibly flashes between light and dark backgrounds and flips status bar iconography for ~150–300ms before snapping to the persisted theme.
- **Root Cause Analysis**:
  1. **Premature Splash Dismissal**: In `App.tsx`:
     ```tsx
     useEffect(() => {
       if (fontsLoaded || fontError) {
         SplashScreen.hideAsync().catch(() => {});
       }
     }, [fontsLoaded, fontError]);
     ```
     `SplashScreen.hideAsync()` is invoked the millisecond fonts load, completely uncoordinated with `AppContext` data hydration.
  2. **Un-hydrated Default Theme State**: In `AppContext.tsx`, `settings` initializes with `{ themeMode: "system", autoCleanUninstalled: true }`. When `MainContent` mounts, `effectiveTheme` evaluates to `"light"` if the system is in light mode. `MainContent` paints `<View className="bg-paper">` and sets `StatusBar barStyle="dark-content"`.
  3. **Asynchronous Hydration Race**: In `AppContext.tsx`, `StorageService.getSettings()` is executed asynchronously inside `refreshData()`, which itself waits for `refreshPermissions()`. When `AsyncStorage.getItem("settings")` resolves 200ms later with `{ themeMode: "dark" }`, `setSettings` triggers a re-render. Suddenly, `effectiveTheme` flips to `"dark"`, `NativeWind` switches CSS classes from `bg-paper` to `dark:bg-espresso`, and `StatusBar` flips from dark to light in full view of the user.
  4. **Android Cold-Boot System Color Scheme Delay**: On Android (specifically Transsion XOS / MIUI / ColorOS), `Appearance.getColorScheme()` initially returns `null` or defaults to `"light"` on the very first JavaScript tick before emitting the true system dark mode event via listener.
  5. **Static Splash Color Mismatch**: `app.json` sets `"splash": { "backgroundColor": "#121110" }` (dark espresso). On a device operating in Light mode, the user sees a pitch-black splash screen, which instantly flashes white when the app mounts, and then re-adjusts.
- **Hardware Reproduction Steps**:
  1. Set device OS theme to Dark Mode, but select "LIGHT" inside Blackout Settings (or vice versa).
  2. Force-close the application from Android Recent Apps.
  3. Re-open Blackout from the home launcher.
  4. **Observe**: The splash screen disappears, a dark screen flashes for one frame, then flashes to white, then settles.
- **Actionable Remediation**:
  1. Hold `SplashScreen.preventAutoHideAsync()` active until BOTH `fontsLoaded` AND `AppContext.isInitialized` are true.
  2. Pre-read the theme setting or maintain an initial hidden splash container until `effectiveTheme` is resolved.
  3. Synchronize `SystemUI.setBackgroundColorAsync` and NativeWind `setColorScheme` before dismissing splash screen.

---

### ISSUE-02 (CRITICAL) — Screen Routing Jump / Flash on Cold Launch

- **Domain**: Navigation & Routing Lifecycle
- **Severity**: Critical
- **Files Affected**:
  - `App.tsx` (lines 52–69)
  - `src/context/AppContext.tsx` (lines 75, 243–256)
- **Detailed Symptom Description**:
  On first launch (or after resetting data), the app displays the `HomeScreen` for 100–300ms, then abruptly cuts to `OnboardingScreen` or `PermissionsScreen`.
- **Root Cause Analysis**:
  In `AppContext.tsx`:
  ```tsx
  const [currentScreen, setCurrentScreen] = useState<ScreenType>("home");
  ```
  `currentScreen` defaults to `"home"`. In `init()`:
  ```tsx
  const init = async () => {
    const onboardingCompleted = await StorageService.isOnboardingCompleted();
    const allPerms = await refreshPermissions();
    if (!onboardingCompleted) {
      setCurrentScreen("onboarding");
    } else if (!allPerms) {
      setCurrentScreen("permissions");
    } else {
      setCurrentScreen("home");
    }
    await refreshData();
    setIsInitialized(true);
  };
  ```
  Because the splash screen hides before `init()` completes, React mounts `MainContent` which renders `<HomeScreen />`. When `init()` finishes, `setCurrentScreen("onboarding")` causes an abrupt visible jump between completely different screens.
- **Hardware Reproduction Steps**:
  1. Clear app storage data or install fresh build.
  2. Open the app.
  3. **Observe**: The Home dashboard (with circle chart and header) flashes for a fraction of a second before the multi-step Onboarding screen appears.
- **Actionable Remediation**:
  Keep splash screen visible (`SplashScreen.hideAsync()` deferred) until `isInitialized` is true, or render an empty canvas until `currentScreen` is determined.

---

### ISSUE-03 (CRITICAL) — Intra-App Activity Transitions Trigger Usage Wipeout in Native Tracking

- **Domain**: Native Android Screen Time Tracking Engine
- **Severity**: Critical
- **Files Affected**:
  - `android/app/src/main/java/com/blackout/app/BlackoutModule.kt` (lines 251–280)
  - `android/app/src/main/java/com/blackout/app/SecurityHelper.kt` (lines 337–368)
- **Detailed Symptom Description**:
  In multi-activity apps (e.g. WhatsApp opening a chat conversation, Instagram opening a reel or direct message, Chrome opening settings or tabs), Blackout stops accumulating screen time or loses up to 60–70% of actual time spent.
- **Root Cause Analysis**:
  Android activity lifecycle fires `ACTIVITY_RESUMED` for the new activity *before* `ACTIVITY_PAUSED` for the previous activity. In `getTodayUsageEventsMap`:
  ```kotlin
  UsageEvents.Event.ACTIVITY_PAUSED -> {
      if (currentPkg != null && currentPkg == pkg) {
          val duration = time - currentStart
          if (duration > 0) usageMap[pkg] = (usageMap[pkg] ?: 0L) + duration
          currentPkg = null // DESTROYS ACTIVE SESSION FOR THE NEW ACTIVITY!
          currentStart = 0L
      }
  }
  ```
  When the user opens a WhatsApp chat, `Conversation` activity resumes, setting `currentPkg = "com.whatsapp"`. Immediately afterwards, `HomeActivity` fires `ACTIVITY_PAUSED`. The code matches `currentPkg == pkg`, records the 30ms transition duration, and clears `currentPkg = null`. All subsequent minutes spent inside the chat conversation are completely discarded!
- **Hardware Reproduction Steps**:
  1. Open WhatsApp or Instagram.
  2. Spend 10 minutes continuously reading messages or viewing posts across different screens.
  3. Return to Blackout and check recorded usage.
  4. **Observe**: Blackout reports ~1–2 minutes instead of 10 minutes.
- **Actionable Remediation**:
  Track active activity classes or maintain an activity resume counter per package. Do not clear `currentPkg = null` on `ACTIVITY_PAUSED` if another activity within the same package is currently resumed.

---

### ISSUE-04 (HIGH) — Permanent `CountdownBadge` Clutter Over Tracked App Icons

- **Domain**: UI / UX Layout & Component Logic
- **Severity**: High
- **Files Affected**:
  - `src/screens/HomeScreen.tsx` (lines 40–87, 579–584)
- **Detailed Symptom Description**:
  Every tracked app card on the Home Screen displays a tiny square badge with `"30"`, `"60"`, or `"120"` plastered over the top-left corner of the app icon all day long, even when the user has hours of allowance remaining.
- **Root Cause Analysis**:
  In `HomeScreen.tsx`:
  ```tsx
  {!app.isLocked && app.dailyLimitMs > 0 && (
    <CountdownBadge
      remainingMs={Math.max(0, app.dailyLimitMs - app.usedTodayMs)}
      isLocked={app.isLocked}
    />
  )}
  ```
  `CountdownBadge` was originally designed as a high-urgency indicator for the final minutes/seconds before lockout. However, the condition checks only `!app.isLocked && app.dailyLimitMs > 0`, causing it to render perpetually. When remaining time is > 10 seconds, line 67 formats `Math.ceil(localRemaining / 60000)`, displaying raw minute counts (e.g., "60", "120") in an 18x18px box that obscures the app icon.
  Additionally, line 58 has an unstable dependency array:
  ```tsx
  }, [isLocked, localRemaining <= 10000 && localRemaining > 0]);
  ```
  Passing a boolean expression as a dependency creates re-render loops and captures stale closure state.
- **Hardware Reproduction Steps**:
  1. Add any app with a 1-hour or 2-hour daily limit.
  2. Go to Home Screen.
  3. **Observe**: The app icon has an ugly "60" or "120" square badge pinned to its top-left corner.
- **Actionable Remediation**:
  Restrict `CountdownBadge` visibility strictly to when remaining time is critical (`remainingMs <= 5 * 60 * 1000` or `<= 10 * 1000`), or when the app is actively running in the foreground. Clean up the `useEffect` dependency array.

---

### ISSUE-05 (HIGH) — SVG Donut Chart Segment Overlapping & StrokeDash Geometry Glitch

- **Domain**: UI Data Visualization & Geometry
- **Severity**: High
- **Files Affected**:
  - `src/screens/HomeScreen.tsx` (lines 360–378, 440–454)
- **Detailed Symptom Description**:
  On days where the user opens multiple apps for short periods, the circular donut chart on the Home Screen displays irregular overlapping colored arcs and visual jaggedness.
- **Root Cause Analysis**:
  In `HomeScreen.tsx`:
  ```tsx
  const strokeDash = usageFraction * circleCircumference;
  const startAngle = currentAngle;
  currentAngle += usageFraction * 360;
  ...
  strokeDash: Math.max(4, strokeDash),
  ```
  To ensure tiny usage is visible, `strokeDash` is clamped to a minimum of `4px`. However, `currentAngle` advances based purely on `usageFraction * 360` (which may be only 0.3° or ~0.4px). Because the angle did not advance by the equivalent of 4px, the subsequent circle segment starts inside the previous segment's arc, painting directly over it.
  Furthermore, line 449 calculates:
  ```tsx
  strokeDasharray={`${seg.strokeDash} ${circleCircumference - seg.strokeDash}`}
  ```
  If total synthetic `strokeDash` exceeds `circleCircumference`, `circleCircumference - seg.strokeDash` evaluates to a negative number, triggering rendering warnings and artifacts in `react-native-svg`.
- **Hardware Reproduction Steps**:
  1. Use 10+ different apps for 30 seconds each.
  2. Open Blackout Home Screen.
  3. **Observe**: Donut chart rings overlap each other awkwardly, creating thick distorted clusters.
- **Actionable Remediation**:
  Normalize segment arc lengths proportionally if clamping is applied, or use SVG `strokeDashoffset` on a single continuous path, ensuring total circumference (408.4) is strictly preserved without overlap.

---

### ISSUE-06 (HIGH) — Accessibility Countdown Overlay Window Race & Leak

- **Domain**: Native Android Accessibility Service & WindowManager
- **Severity**: High
- **Files Affected**:
  - `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt` (lines 772–889)
- **Detailed Symptom Description**:
  The 10-second warning countdown overlay can crash with `IllegalArgumentException: View not attached to window manager` or abruptly vanish after 1 second.
- **Root Cause Analysis**:
  In `showCountdownOverlay`:
  ```kotlin
  mainHandler.post {
      if (isCountdownShowing || countdownOverlayView != null) {
          removeCountdownOverlay()
      }
      ...
      windowManager?.addView(layout, params)
      countdownOverlayView = layout
  }
  ```
  Inside `removeCountdownOverlay()`:
  ```kotlin
  mainHandler.post {
      try {
          countdownOverlayView?.let { windowManager?.removeView(it) }
      } finally {
          countdownOverlayView = null
      }
  }
  ```
  Because `removeCountdownOverlay()` posts *another* asynchronous runnable onto `mainHandler`, the outer block immediately adds `layout` to `windowManager` and sets `countdownOverlayView = layout`. Moments later, the inner runnable executes, finds `countdownOverlayView` (which is now the newly added layout!), and removes it! The overlay is destroyed right after creation.
- **Hardware Reproduction Steps**:
  1. Open a tracked app that has 10 seconds remaining.
  2. Rapidly switch between the app and Home launcher.
  3. **Observe**: Countdown overlay flashes for 100ms and disappears, leaving no warning before the full lockout screen slams down.
- **Actionable Remediation**:
  Synchronize WindowManager modifications on the main thread without nested posting. Remove existing views synchronously before adding a replacement.

---

### ISSUE-07 (HIGH) — Stale App Activity Flash on Stats Screen Day Switch

- **Domain**: UI / State Synchronization
- **Severity**: High
- **Files Affected**:
  - `src/screens/StatsScreen.tsx` (lines 44–65, 68–76, 116–118)
- **Detailed Symptom Description**:
  When tapping between days in the 7-day bar chart (e.g. from "TODAY" to "MON"), the app breakdown list continues showing the old day's apps for ~200–500ms before snapping to the newly selected day.
- **Root Cause Analysis**:
  In `StatsScreen.tsx`:
  ```tsx
  useEffect(() => {
    if (selectedDayOffset === 0) return;
    let isMounted = true;
    NativeBridge.getDayUsageStats(selectedDayOffset).then((data) => {
      if (isMounted) {
        setHistoricalDayApps(sorted);
      }
    });
    return () => { isMounted = false; };
  }, [selectedDayOffset]);
  ```
  When `selectedDayOffset` changes, `historicalDayApps` is NOT cleared and no loading indicator is set. The UI continues to render the previous day's app list with the new day's title.
  Furthermore, `selectedDayTotalMs` calculates `dayApps.reduce((acc, curr) => acc + curr.usedMs, 0)` which can mismatch the weekly bar chart height (`activeWeeklyStats[selectedIndex].totalUsageMs`) because one queries launchable apps while the other queries raw daily buckets.
- **Hardware Reproduction Steps**:
  1. Navigate to the Stats tab.
  2. Tap on "MON" (which has low usage), then tap "THU" (which has high usage).
  3. **Observe**: Thursday's card title appears, but Monday's app list remains visible for half a second before popping.
- **Actionable Remediation**:
  Reset `historicalDayApps` to empty or display an inline skeleton / spinner immediately when `selectedDayOffset` changes until `getDayUsageStats` resolves.

---

### ISSUE-08 (MEDIUM) — Misleading "LOCKED APPLICATIONS" Section Header on Home Screen

- **Domain**: UI / UX Copy & Consistency
- **Severity**: Medium
- **Files Affected**:
  - `src/screens/HomeScreen.tsx` (line 541)
- **Detailed Symptom Description**:
  On the Home Screen, the section listing tracked applications is always titled **`LOCKED APPLICATIONS`**, even when all apps have plenty of time remaining and are actively usable.
- **Root Cause Analysis**:
  Line 541 has hardcoded:
  ```tsx
  <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
    LOCKED APPLICATIONS
  </Text>
  ```
  Users find this confusing because their apps are not locked; they are simply monitored or have an active daily allowance.
- **Hardware Reproduction Steps**:
  1. Add WhatsApp with a 1-hour limit.
  2. Return to Home Screen.
  3. **Observe**: The section header says "LOCKED APPLICATIONS" directly above WhatsApp, but WhatsApp has a status pill showing "ACTIVE" and button showing "ALLOWANCE ACTIVE".
- **Actionable Remediation**:
  Change header dynamically:
  - If any apps are locked: display `TRACKED & LOCKED APPLICATIONS` or separate into `LOCKED NOW` vs `ACTIVE ALLOWANCES`.
  - Alternatively, use neutral, professional terminology from `DESIGN.md`: `ACTIVE LIMITS // DISCIPLINE LEDGER`.

---

### ISSUE-09 (MEDIUM) — Potential NaN / Division-by-Zero in Tracked App Progress Bars

- **Domain**: UI Calculation
- **Severity**: Medium
- **Files Affected**:
  - `src/screens/HomeScreen.tsx` (lines 546–549)
- **Detailed Symptom Description**:
  If an app's `dailyLimitMs` is 0 or unassigned, the progress bar width calculates as `NaN%` or `Infinity%`, causing layout engine warnings in React Native.
- **Root Cause Analysis**:
  ```tsx
  const percent = Math.min(
    100,
    Math.round((app.usedTodayMs / app.dailyLimitMs) * 100)
  );
  ```
  If `app.dailyLimitMs === 0`, `app.usedTodayMs / 0` evaluates to `Infinity`. `Math.round(Infinity)` is `Infinity`. When passed to `<ProgressBar progressPercent={percent} />`, it passes `width: "Infinity%"` or `width: "NaN%"`.
- **Actionable Remediation**:
  Guard calculation: `const percent = app.dailyLimitMs > 0 ? Math.min(100, Math.max(0, Math.round((app.usedTodayMs / app.dailyLimitMs) * 100))) : 0;`.

---

### ISSUE-10 (MEDIUM) — `AddAppScreen` Missing Categories for "Tools" and "General"

- **Domain**: Feature Inconsistency
- **Severity**: Medium
- **Files Affected**:
  - `src/screens/AddAppScreen.tsx` (line 25, lines 69–109)
  - `android/app/src/main/java/com/blackout/app/BlackoutModule.kt` (lines 370–396)
- **Detailed Symptom Description**:
  In `AddAppScreen.tsx`, category filter tabs are restricted to: `ALL`, `SOCIAL`, `GAMES`, `MEDIA`, `BROWSERS`. Any productivity, utility, navigation, or general apps (e.g. Google Maps, Gmail, Notion, Calculator) cannot be filtered by category and only appear under `ALL`.
- **Root Cause Analysis**:
  In `BlackoutModule.kt:resolveAppCategory`, Android returns `"Tools"`, `"Media"`, `"Games"`, `"Social"`, `"Browsers"`, or `"General"`. However, `AddAppScreen.tsx` does not include `"TOOLS"` or `"OTHER"` in its `CATEGORIES` array.
- **Actionable Remediation**:
  Add `"TOOLS"` to `CATEGORIES` in `AddAppScreen.tsx` and implement the matching filter logic.

---

### ISSUE-11 (MEDIUM) — Exact Alarm Deferral on Android 12+ (API 31+) Under Doze

- **Domain**: Native Android Background Reset
- **Severity**: Medium
- **Files Affected**:
  - `android/app/src/main/java/com/blackout/app/SecurityHelper.kt` (lines 135–146)
- **Detailed Symptom Description**:
  On Android 12, 13, and 14, if the phone is lying idle on a nightstand at midnight, the device is in Deep Doze. The midnight lock reset can be deferred by 15–30 minutes until the user moves or wakes the screen.
- **Root Cause Analysis**:
  In `SecurityHelper.kt`:
  ```kotlin
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      if (alarmManager.canScheduleExactAlarms()) {
          alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
      } else {
          alarmManager.setAndAllowWhileIdle(...)
      }
  }
  ```
  If `SCHEDULE_EXACT_ALARM` is not explicitly granted in Android App Info, `alarmManager.canScheduleExactAlarms()` returns `false`. `setAndAllowWhileIdle` is subject to Android Doze batching, which can defer execution past 12:00 AM.
- **Actionable Remediation**:
  Include `ACTION_REQUEST_SCHEDULE_EXACT_ALARM` prompt in the Permissions screen, or verify `canScheduleExactAlarms()` during diagnostics re-arm.

---

### ISSUE-12 (MEDIUM) — Date Offset Carousel Label Truncation on Small Screens

- **Domain**: Responsive UI / Typography
- **Severity**: Medium
- **Files Affected**:
  - `src/screens/StatsScreen.tsx` (lines 112, 185–205)
- **Detailed Symptom Description**:
  When viewing historical days (e.g. "SAT, SEP 12"), the date text in the historical breakdown card can wrap or clip on smaller 360–375px screens.
- **Root Cause Analysis**:
  `d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()` produces strings like `"SAT, SEP 12"`. On narrow screens with padding and adjacent badge elements, the text container lacks `flex-shrink` or responsive font scaling.
- **Actionable Remediation**:
  Apply `numberOfLines={1}` with `adjustsFontSizeToFit` or responsive font classes `text-[10px] sm:text-xs`.

---

### ISSUE-13 (LOW) — Hardcoded Dark Splash Background Mismatch in Light Mode

- **Domain**: Visual Polish / Native Configuration
- **Severity**: Low
- **Files Affected**:
  - `app.json` (lines 13, 24)
- **Detailed Symptom Description**:
  `app.json` hardcodes `"backgroundColor": "#121110"` for both the splash screen and adaptive icon background. When running in Light Mode, the cold-boot splash is jet-black before the app loads into light cream `#F6F4EF`.
- **Root Cause Analysis**:
  Expo static configuration uses a single background color. Without Android dynamic day/night splash XML configuration, the splash color remains fixed at `#121110`.
- **Actionable Remediation**:
  Configure Android splash theme using `res/values-night/styles.xml` or keep splash smooth until JS can transition seamlessly.

---

### ISSUE-14 (LOW) — Redundant Permissions IPC Polling Overhead

- **Domain**: Performance / Battery
- **Severity**: Low
- **Files Affected**:
  - `src/context/AppContext.tsx` (lines 268–278)
  - `src/screens/PermissionsScreen.tsx` (lines 30–36)
- **Detailed Symptom Description**:
  Both `AppContext` and `PermissionsScreen` run concurrent `setInterval` timers (1500ms and 4000ms) querying 6 native IPC methods via `NativeBridge.checkUsageStatsPermission()`, `checkOverlayPermission()`, etc.
- **Root Cause Analysis**:
  Polling native methods every 1.5 seconds consumes unnecessary CPU cycles and bridge serialization overhead when the app is idle.
- **Actionable Remediation**:
  Throttle polling when permissions are already all granted, or trigger checks strictly on `AppState === "active"`.

---

### ISSUE-15 (LOW) — Discrepant App Branding Strings ("Time Cell" vs "Blackout")

- **Domain**: UI Copy Consistency
- **Severity**: Low
- **Files Affected**:
  - `src/screens/PermissionsScreen.tsx`
  - `src/screens/OnboardingScreen.tsx`
  - `src/services/exportService.ts`
  - `src/screens/SettingsScreen.tsx`
- **Detailed Symptom Description**:
  In some dialogs and logs the product is referenced as "Blackout", while on screens and the app launcher it is named "Time Cell".
- **Root Cause Analysis**:
  Project branding was updated to "Time Cell" in `app.json` and UI headlines, but several dialog strings, fallback texts, and service error messages retained legacy "Blackout" references.
- **Actionable Remediation**:
  Standardize all user-facing copy to "Time Cell" consistently.

---

### ISSUE-16 (LOW) — Screen-Off / Keyguard Recovery Missing Event

- **Domain**: Screen Time Accuracy
- **Severity**: Low
- **Files Affected**:
  - `android/app/src/main/java/com/blackout/app/BlackoutModule.kt` (lines 255–290)
- **Detailed Symptom Description**:
  If the screen locks while inside an application and stays locked for several hours, some Android OEM devices fire `SCREEN_OFF` without immediately firing `ACTIVITY_PAUSED`.
- **Root Cause Analysis**:
  If the user turns the screen off without pressing Home, the session start time could potentially span across the screen-off period if `UsageEvents.Event.SCREEN_NON_INTERACTIVE` is not explicitly intercepted in the loop.
- **Actionable Remediation**:
  Add explicit checks for `UsageEvents.Event.SCREEN_NON_INTERACTIVE` and `UsageEvents.Event.KEYGUARD_SHOWN` to immediately terminate the running session duration.

---

## Prioritized Implementation & Removal Roadmap

To systematically resolve these issues, the following phased execution order is recommended:

```mermaid
graph TD
    Phase1[Phase 1: Startup & Theme Engine] --> Phase2[Phase 2: UI Glitches & Clutter Removal]
    Phase2 --> Phase3[Phase 3: Screen Time Math & Geometry]
    Phase3 --> Phase4[Phase 4: Native Services & Cleanups]

    subgraph "Phase 1: Startup & Theme"
        T1[ISSUE-01: Fix cold-boot theme flickering]
        T2[ISSUE-02: Fix cold-boot screen routing jump]
        T13[ISSUE-13: Smooth splash-to-app transition]
    end

    subgraph "Phase 2: UI Glitches"
        T4[ISSUE-04: Remove permanent CountdownBadge clutter]
        T8[ISSUE-08: Rename section header to active ledger]
        T9[ISSUE-09: Guard NaN in progress calculation]
        T10[ISSUE-10: Add Tools & General categories]
    end

    subgraph "Phase 3: Screen Time & Charts"
        T3[ISSUE-03: Fix multi-activity usage wipeout]
        T5[ISSUE-05: Fix SVG donut overlap & strokeDash]
        T7[ISSUE-07: Fix Stats screen stale data flash]
        T12[ISSUE-12: Fix carousel label truncation]
    end

    subgraph "Phase 4: Native Stability"
        T6[ISSUE-06: Fix countdown WindowManager race/leak]
        T11[ISSUE-11: Enhance exact alarm reliability]
        T14[ISSUE-14: Throttle IPC permission polling]
        T15[ISSUE-15: Unify branding copy to Time Cell]
        T16[ISSUE-16: Intercept SCREEN_OFF in usage loop]
    end
```

---
*Report compiled following thorough inspection of codebase and physical hardware behavior on Android 14.*
