# Active Context

## Current Status: Time Cell Full Implementation & Cleanup Directive — In Progress

### Phase 0: Repo-Wide Audit (Complete)
- **Occurrences cataloged**: All package IDs, Kotlin source directories, classes, preferences keys, bridge fallbacks, and iOS references identified.
- **Label audit**: Identified `FRAME [EXPORT] // LEDGER` in `StatsScreen.tsx` and guidelines in `DESIGN.md`.
- **SoundService audit**: Identified 39 call sites to be removed in Phase 2.

### Phase 1: Complete Rebrand & Native Architecture (100% Hardware-Verified)
- **Package ID Updated**: `com.blackout.app` → `com.timecell.app` in `app.json`, `android/app/build.gradle` (`namespace` & `applicationId`), `AndroidManifest.xml`, and `plugins/withTimeCellNativeModule.js`.
- **Native Directory Moved**: `android/app/src/main/java/com/blackout/app/` → `android/app/src/main/java/com/timecell/app/`.
- **Kotlin Classes & Files**: Renamed and refactored `TimeCellModule.kt`, `TimeCellAccessibilityService.kt`, `TimeCellDeviceAdminReceiver.kt`, `TimeCellNotificationManager.kt`, `TimeCellPackage.kt`, `MainActivity.kt`, `MainApplication.kt`, `MidnightResetReceiver.kt`.
- **SharedPreferences & Security**: Updated `SecurityHelper.kt` to `TimeCellPrefs`, `TimeCellSecurePrefs`, and `TimeCellPrivatePrefs`.
- **TypeScript Bridge**: Direct binding to `TimeCellModule` in `src/services/nativeBridge.ts`.
- **iOS Scaffolding**: Renamed `ios/Blackout` → `ios/TimeCell`, `ios/Blackout.xcodeproj` → `ios/TimeCell.xcodeproj`, updated `Podfile` target to `TimeCell`.
- **Hardware & Build Verification**: Passed TypeScript (`npx tsc --noEmit`), clean Gradle build (`assembleDebug` in 1m 41s), installed via ADB, and verified live on Infinix X6833B (Android 14) running `com.timecell.app`.

### Phase 2: Remove UI Tap Sound & Calibrate Distinct Haptics (Complete)
- **Eliminated Audio Engine**: Removed all 39 `SoundService` call sites across UI components (`BottomNavBar`, `Button`, `MechanicalSwitch`, `AddAppScreen`, `HomeScreen`, `SettingsScreen`, `StatsScreen`). Deleted `src/services/audio.ts` and raw WAV audio assets (`sound_click.wav`, `sound_stamp.wav`, `sound_toggle.wav`).
- **Native & State Cleanup**: Stripped SoundPool initialization and playback from `TimeCellModule.kt`. Removed `updateSoundSetting` from `AppContext.tsx` and simplified Settings to a single "TACTILE HAPTIC FEEDBACK" toggle under the "HAPTICS" group.
- **Calibrated Multi-Tier Haptics**: Implemented distinct tactile profiles (`tick` 12ms/140 amp, `pulse` 24ms/200 amp, `stamp` 45ms/255 amp, `success` dual-pulse waveform, and `strike` warning burst) in `TimeCellModule.kt` and `HapticsService`.

### Phase 3: Imperfections & Design Spec Cleanup (Complete)
- **Retired Contact Frame Index**: Replaced `FRAME [EXPORT] // LEDGER` in `StatsScreen.tsx` with clean `EXPORT LEDGER`.
- **Monospace Ledger Formatter**: Overhauled `generateTextReport` in `src/services/exportService.ts` to output a clean, tabular, column-aligned discipline ledger with clean section dividers, structured headers, and aligned stats.
- **Design Spec Update**: Updated `DESIGN.md` to retire `FRAME [NN] // LABEL` contact frame rules in favor of human-readable Instrument Panels with uppercase `label-caps` / `mono-caption` headers.

### Phase 4: Locked Feature Backlog (100% Hardware-Verified)

All 14 locked backlog features implemented, TypeScript-clean, Gradle-built, and verified live on Infinix X6833B (Android 14).

#### Features Implemented:
- **4.1 Backup & Restore**: `src/services/backupService.ts` — JSON export via expo-file-system + expo-sharing; import via expo-document-picker; wired to Settings Maintenance section.
- **4.2 Category Bundle Limits**: `SecurityHelper.kt` checkCategoryLimit() + getCategoryUsage(); Settings UI with 4 category toggles + per-category steppers.
- **4.3 Android App Widget**: `TimeCellWidgetProvider.kt` + `timecell_widget_info.xml` — homescreen widget showing streak + today total via RemoteViews.
- **4.4 Quick Settings Tile**: `TimeCellTileService.kt` — TileService toggling Focus Session.
- **4.5 Manual Focus Session**: `HomeScreen.tsx` Focus Session card — ACTIVATE / DEACTIVATE toggle + countdown timer.
- **4.6 Per-App Weekday/Weekend Schedules**: `TrackedApp.schedule` field + `SecurityHelper.kt` isAppScheduleActive() enforced in accessibility service.
- **4.7 Local Log Export**: `src/services/logger.ts` + `TimeCellLogger.kt` — structured event log; Settings EXPORT LOGS button.
- **4.8 Monthly Heatmap**: `StatsScreen.tsx` — 28-day heatmap calendar, tappable day cells with per-day totals.
- **4.9 Accessibility Watchdog**: `AccessibilityWatchdogWorker.kt` — WorkManager 15-min periodic task detects service death and posts re-enable notification.
- **4.10 Smart Limit Suggestions**: `src/utils/limitSuggestion.ts` suggestDailyLimit() — 25%-reduced suggestion rounded to 15-min step.
- **4.11 Frequently Used Suggestions**: getFrequentlyUsedUntrackedApps() — top 3 untracked high-usage apps as recommendation cards in AddAppScreen.
- **4.12 Streak Milestones**: `src/utils/streak.ts` calculateFocusStreak() + checkNewStreakMilestone() — milestone badges at 7/30/100 days.
- **4.13 Weekly Summary Notification**: `WeeklySummaryReceiver.kt` — Sunday midnight AlarmManager notification with 7-day average + streak.
- **4.14 Motivation & Behavior Delta Engine**: `src/services/motivationEngine.ts` evaluateDailyBehavior() — 6 behavioral tiers, 150+ messages. Displayed as DISCIPLINE INSIGHT card on HomeScreen.

#### Unit Test Suite (26/26 passing):
- `src/__tests__/streak.test.ts`, `limitSuggestion.test.ts`, `motivationEngine.test.ts`, `exportService.test.ts`.
- TypeScript: 0 errors. Jest: 26/26 pass. Gradle: BUILD SUCCESSFUL in 1m 6s.
- Hardware: All screens verified live on Infinix X6833B (Android 14).

## Previous Milestone: Tactile & Mechanical Animations Pass (100% Complete & Hardware-Verified)
- **Mechanical Physics & Haptic Integration**:
  - Implemented tactile depression animations (`scale: 0.96 -> 1.0` on buttons, `0.92 -> 1.0` on FAB) paired with native audio clicks and haptic ticks.
  - Built precision dial scale bump (`scale: 1.0 -> 1.08 -> 1.0`) on hour/minute steppers in `AddAppScreen` and `HomeScreen` edit modal.
  - Developed custom `<MechanicalSwitch />` component featuring sliding pill thumb (`translateX: 0 -> 36`), brass track illumination, native audio click, and tactile haptic stamp/tick. Replaced all 8 static toggle blocks in `SettingsScreen`.
- **Visual Data & Gauges**:
  - Animated `ProgressBar.tsx` with smooth width interpolation over 300ms.
  - Added circular usage ring entrance animation on `HomeScreen.tsx`.
  - Built `ActivityBar` subcomponent in `StatsScreen.tsx` with staggered rising animation using explicit pixel heights (`targetHeightPx`) to prevent Hermes flex calculation collapses, along with selected bar scale pulse.
- **Screen & Dialog Transitions**:
  - Built `<AnimatedScreen />` entrance wrapper (`opacity: 0 -> 1`, `translateY: 6 -> 0` in 150ms) and applied to all primary routes in `App.tsx`.
  - Added dialog card spring scale and opacity entrance in `Modal.tsx`.
  - Added tab icon spring pulse and active hairline accent bar in `BottomNavBar.tsx`.
- **Verification on Physical Hardware**:
  - Clean TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Clean Gradle build (`./gradlew assembleDebug`) in 56s.
  - Installed and verified live on Infinix X6833B (Android 14) with smooth 60fps performance and zero Hermes driver warnings.

## Previous Milestone: Full App Naming Unification to TimeCell / Time Cell (100% Complete & Hardware-Verified)
- **App Metadata & Package Configuration**:
  - `README.md`: Updated title to `# Time Cell` with concise description.
  - `package.json` & `package-lock.json`: Renamed root package name from `blackout` to `timecell`.
  - `app.json`: Updated `slug` to `timecell`, added `scheme: "timecell"`, and switched plugin path to `./plugins/withTimeCellNativeModule.js`.
  - `plugins/withTimeCellNativeModule.js`: Created standalone plugin replacing legacy `withBlackoutNativeModule.js`.
- **iOS Configuration**:
  - `ios/Blackout/Info.plist`: Updated `CFBundleDisplayName` and `CFBundleName` to `Time Cell`, registered `timecell` URL scheme.
- **Android Manifest & Deep Links**:
  - Added `<data android:scheme="timecell"/>` and `<data android:scheme="exp+timecell"/>` to deep linking intent filters.
- **Native Android Kotlin Architecture**:
  - `TimeCellModule.kt`: Registered primary native module `TimeCellModule` with `getName(): String = "TimeCellModule"`, plus `BlackoutModule` alias for backward compatibility.
  - `TimeCellPackage.kt` & `BlackoutPackage.kt`: Dual-registered to provide `TimeCellModule`.
  - `MainApplication.kt`: Updated to register `TimeCellPackage()`.
  - `TimeCellNotificationManager.kt`: Re-branded notification channel IDs to `timecell_alerts`, `timecell_daily`, `timecell_status`, and TAG `TimeCellNotification`.
  - `SecurityHelper.kt`: Updated TAG to `TimeCellSecurity` and added `getAppPrefs` with automated two-way synchronization between `TimeCellPrefs` and legacy `BlackoutPrefs`.
- **TypeScript Native Bridge**:
  - `src/services/nativeBridge.ts`: Updated to bind `TimeCellModule` with fallback `BlackoutModule`, replaced all 62 module invocations with `NativeTimeCell`.
- **Physical Device & Build Verification**:
  - TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Gradle debug build (`./gradlew assembleDebug`): clean build (`BUILD SUCCESSFUL in 1m 28s`).
  - Streamed install via ADB onto Infinix X6833B (Android 14).
  - Verified live UI, settings, permissions, and active locks on physical hardware.

## Previous Milestone: Round 6 Audit & Fix Pass — Copy, Haptics, Audio, Enforcement Speed, and Screen Time Accuracy (100% Complete & Hardware-Verified)
- **Lock Overlay Speed & Anti-Flash**:
  - Eliminated 100ms kernel event delivery delay with `android:notificationTimeout="0"` in XML and `serviceInfo.notificationTimeout = 0L`.
  - Added in-memory `appNameCache: ConcurrentHashMap<String, String>` and O(1) fast-path checking.
  - Added `FLAG_LAYOUT_NO_LIMITS` and `FLAG_LAYOUT_IN_SCREEN` to barrier window parameters.
  - Real-device ADB logcat verified enforcement execution in **7ms** upon launch of locked package, completely eliminating app flash.
- **Microcopy & Micro-Interactions**:
  - Replaced all robot-like, terminal-style `//` separators and pseudo-technical jargon across notifications, settings, and dialogs with natural, clear human copy.
  - Replaced nonsensical lock overlay placard strings with clean context-aware messaging: `"$targetAppName is locked"`, `"DAILY LIMIT REACHED"`, `"GO TO HOME SCREEN"`.
- **Screen Time Accuracy & Truncation**:
  - Rewrote `getTodayUsageEventsMap()` in `SecurityHelper.kt` with a session state machine tracking foreground packages across intra-app child activity transitions and recovering sessions on `SCREEN_INTERACTIVE` / `KEYGUARD_HIDDEN`.
  - Replaced `Math.floor(ms / 60000)` with `Math.round(ms / 60000)` across `HomeScreen`, `StatsScreen`, `AddAppScreen`, and `exportService.ts`. Verified 0-minute discrepancy against Android 14 `dumpsys usagestats` (Chrome 3h 10m, WhatsApp 2h 11m, Instagram 1h 33m).
- **PDF Export Polish**:
  - Replaced toner-heavy dark canvas styling with clean single-page light paper document (`#FFFFFF` canvas, `#1A1A1A` text, 1px hairlines, proportional progress bars, zero dark blocks).
- **Settings Screen Information Architecture**:
  - Reorganized into 8 distinct sections (Appearance, Sound & Haptics, Notifications, Night Watch, Protection & Security, Maintenance, System Status, About). Removed redundant active locks list.
- **Native Haptics & Mechanical Sound Effects**:
  - Migrated haptics to `VibratorManager` (API 31+) and `VibrationAttributes.USAGE_HARDWARE_FEEDBACK` (API 33+) with calibrated one-shot and waveform timings (`tick`, `stamp`, `strike`), fully functional on MediaTek HAL.
  - Built zero-latency native `SoundPool` audio engine loading synthesized 16-bit 44.1kHz mono PCM clicks, toggles, and stamps from `res/raw/`. Mutes in silent/vibrate mode. Added toggle in Settings and wired to all UI controls.
- **Hardware Verification**:
  - Verified on physical Infinix X6833B device (`10275333B5001336`, Android 14). Screen captures confirm clean, balanced UI in both Light and Dark themes.
  - TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Gradle debug build (`assembleDebug`): clean build.

## Previous Milestone: Export & Share Options, Bar Chart Polish, and UI Refinements (100% Complete & Hardware-Verified)
- **Export & Share**:
  - Installed and integrated `expo-print`, `expo-sharing`, and `expo-clipboard`.
  - Renamed Export button to `EXPORT & SHARE` in `StatsScreen.tsx`.
  - Clicking `EXPORT & SHARE` presents a themed modal with two dedicated options:
    1. `COPY TO CLIPBOARD (TEXT)`: Copies clean monospace physical-ledger text report via `expo-clipboard` with visual feedback banner.
    2. `SHARE AS PDF (DOCUMENT)`: Generates high-resolution themed PDF report (Darkroom or Light Table styling with metrics cards, 7-day activity table with progress bars, and monitored app limits) via `expo-print` and shares using native Android share sheet via `expo-sharing`.
- **HomeScreen App Icon Badge Cleanup**:
  - Removed top-left corner minute countdown badge from app icons on HomeScreen (`CountdownBadge` removed completely).
- **Stats Bar Chart Polish**:
  - Dynamically positioned hours text directly on top of each bar according to its individual height, instead of a static horizontal line across the top.
  - Aligned `BarChart2` icon with `7-Day Activity` text optically and increased left spacing (`px-2.5`) and right spacing (`TOTAL` hours).
  - Fixed bar tap selection color: ONLY the selected bar turns amber (`isSelected`). Today no longer stays amber when another bar is selected.
- **Settings Screen About Icon**:
  - Replaced solid background app logo with transparent foreground mark (`foregroundLogo` using `adaptive_icon_dark.png` / `adaptive_icon_light.png`).
- **Hardware Verification**:
  - Clean TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Clean Gradle build (`assembleDebug`) in 1m 20s.
  - Installed and verified on physical Infinix X6833B device (`10275333B5001336`).

## Previous Milestone: Splash Screen App Open Logo Reverted (100% Complete & Hardware-Verified)
- **Problem**: When the app launched, the splash screen uses a dark espresso canvas (`#121110`). Previously, `sync_logos.py` had generated `splashscreen_logo.png` and `splash-icon.png` using the dark mark variant (`img_fg_light` with RGB ~24), causing the icon mark to blend invisibly into the dark background.
- **Resolution**:
  - Replaced the splash icon source in `scripts/sync_logos.py` with `img_fg_dark` (bone/light mark `#EDEAE2` with RGB ~237).
  - Regenerated `assets/splash-icon.png` and density-specific `splashscreen_logo.png` across `mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, and `xxxhdpi` drawables.
  - Verified with Python Pillow analysis: opaque pixel average RGB transitioned from ~25 (dark) to ~229 (bright bone), achieving sharp, crisp contrast against the `#121110` canvas.
  - Clean TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Clean Gradle build (`assembleDebug`) and installed to physical Infinix X6833B device (`10275333B5001336`).
  - Confirmed launch and active execution on device.

## Previous Milestone: Project Cleanup & Optimization (100% Complete & Verified)
- **Unused Code & Imports Cleaned**:
  - `src/components/NavigationHeader.tsx`: Removed unused `currentScreen` from `useApp()`.
  - `src/screens/HomeScreen.tsx`: Removed unused `weeklyUsageStats` from `useApp()`.
  - `src/screens/SettingsScreen.tsx`: Removed unused Lucide icons (`Info`, `Lock`, `Battery`, `Activity`).
  - `src/services/exportService.ts`: Removed unused `Platform` import from `react-native`.
  - Verified with `npx tsc --noUnusedLocals --noUnusedParameters --noEmit`: **0 errors**.
- **Unused Dependencies Removed**:
  - Uninstalled obsolete font packages `@expo-google-fonts/fraunces` and `@expo-google-fonts/inter` from `package.json` and `package-lock.json`.
- **Dead / Orphaned Folders & Assets Removed**:
  - `android/app/src/main/res/raw/`: Removed 50 obsolete `.ttf` files (Fraunces, IBMPlexMono, Inter) and `keep.xml` eliminating ~10MB of bloated raw assets and AAPT2 warnings.
  - `design_reference/`: Removed directory containing redundant duplicate of `DESIGN.md`.
  - `dist/`: Removed empty untracked directory.
  - `design/`: Removed obsolete folder containing legacy HTML mockups and PNG preview screens.
- **Master Files & Architecture Preserved**:
  - Preserved `Logos/` master brand assets directory.
  - Preserved `scripts/sync_logos.py` asset generator script.
  - Preserved `src/services/reanimated-mock.js` Metro config shim.
  - Preserved `plugins/withBlackoutNativeModule.js` Expo config plugin.

## Previous Milestone: Automatic Theme-Contrast Logo System & Settings Simplification (100% Complete & Hardware-Verified)
- **Source Migration**: Sourced from `Logos/` folder. Replaced and deleted deprecated `new_logos/` directory.
- **Dynamic Contrast Rule**:
  - When theme is **Dark** (`#121110` canvas), the **Light** logo mark (`favico_logo_light.png` / `master_logo_light.png`) is automatically displayed in-app, and `MainActivityLight` launcher alias is active for maximum contrast.
  - When theme is **Light** (`#F6F4EF` canvas), the **Dark** logo mark (`favico_logo_dark.png` / `master_logo_dark.png`) is automatically displayed in-app, and `MainActivityDark` launcher alias is active for maximum contrast.
- **Settings Screen Cleanup**: Completely removed manual `APP LOGO` picker from `SettingsScreen.tsx`. Logo selection is 100% automated based on the effective theme without user intervention.
- **Android Launcher Dynamic Switching (`activity-alias`)**: Configured `MainActivityLight` and `MainActivityDark` in `AndroidManifest.xml` targeting `.MainActivity`. Added `@ReactMethod fun setAppIcon(iconVersion: String, promise: Promise)` in `BlackoutModule.kt` utilizing `PackageManager.setComponentEnabledSetting(..., DONT_KILL_APP)`.
- **Density Variants**: Generated adaptive WebP and composite legacy icons for both Light and Dark across all 5 Android density buckets (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`), along with XML adaptive icon descriptors in `mipmap-anydpi-v26/`.
- **Hardware Verification**: Clean TypeScript check (`npx tsc --noEmit`), clean Gradle build (`assembleDebug`), deployed to physical Infinix X6833B device (`10275333B5001336`), and verified live via screenshots across both theme modes and launcher icon states.

## Previous Milestone: Comprehensive Resolution & Verification of All 16 Issues (`issues.md`) (100% Complete)
- Analyzed and resolved all 16 issues documented in `issues.md` across React Native UI/UX, Navigation Lifecycle, Theme Engine, SVG Visualizations, and Native Android subsystems (`BlackoutModule.kt`, `BlackoutAccessibilityService.kt`).
- **ISSUE-01 & ISSUE-02 (Cold-Boot Theme Flicker & Route Jump)**: Deferred `SplashScreen.hideAsync()` in `App.tsx` until `isInitialized` is true. In `AppContext.tsx`, prioritized loading persisted settings first via `StorageService.getSettings()`, setting target scheme directly into NativeWind `setColorScheme()` prior to route checking. Added an un-hydrated background canvas view to prevent any white/dark screen flip or premature HomeScreen paint.
- **ISSUE-03 & ISSUE-16 (Intra-App Transitions & Screen-Off Recovery)**: Verified native `activeActivities` tracking in `BlackoutModule.kt` preserving session continuity during multi-activity transitions; verified `UsageEvents.Event.SCREEN_NON_INTERACTIVE` and `KEYGUARD_SHOWN` interception.
- **ISSUE-04 (CountdownBadge Clutter)**: Restricted `CountdownBadge` in `HomeScreen.tsx` to render strictly during critical allowance windows (`<= 5 * 60 * 1000`), removing constant minute badges from app icons and stabilizing the `useEffect` dependency array.
- **ISSUE-05 (SVG Donut Segment Overlapping)**: Replaced unconstrained synthetic dash clamping with normalized scaling ratio based on `circleCircumference`, advanced `currentAngle` by actual segment arc lengths, and guarded `Math.max(0, circleCircumference - seg.strokeDash)` to eliminate negative dash array warnings and segment overlaps.
- **ISSUE-06 (Accessibility Countdown Overlay Window Race & Leak)**: Synchronously tore down lingering `countdownOverlayView` on the main Looper before attaching replacement views in `BlackoutAccessibilityService.kt`, removing nested asynchronous posts that caused premature overlay destruction.
- **ISSUE-07 (Stats Screen Historical Stale Data Flash)**: Added `isLoadingHistorical` state with immediate `setHistoricalDayApps([])` and `<ActivityIndicator>` upon `selectedDayOffset` changes in `StatsScreen.tsx`.
- **ISSUE-08 (Misleading Locked Applications Header)**: Replaced hardcoded header on `HomeScreen.tsx` with dynamic title (`ACTIVE & LOCKED LIMITS` vs `ACTIVE LIMITS // DISCIPLINE LEDGER`).
- **ISSUE-09 (NaN / Division-by-Zero Progress Calculation)**: Guarded progress bar percentage with `app.dailyLimitMs > 0` check.
- **ISSUE-10 (AddAppScreen Missing Categories)**: Added `"TOOLS"` to `CATEGORIES` and expanded category filtering logic for productivity/utility packages.
- **ISSUE-11 (Exact Alarm Deferral Under Doze)**: Confirmed `canScheduleExactAlarms()` handling and inexact fallback in `SecurityHelper.kt`.
- **ISSUE-12 (Date Offset Carousel Label Truncation)**: Enhanced label container padding (`px-1`), `numberOfLines={1}`, and responsive typography classes `text-[11px] sm:text-xs`.
- **ISSUE-14 (Redundant IPC Permissions Polling Overhead)**: Throttled background polling in `AppContext.tsx` (10s) and `PermissionsScreen.tsx` (3s), gated strictly to `AppState.currentState === "active"`.
- **Native Accessibility Service Verification on Android 14**: Enhanced `hasAccessibilityPermission` in `BlackoutModule.kt` to query `AccessibilityManager.getEnabledAccessibilityServiceList` for 100% reliable detection on Android 14.
- **UI Responsiveness & Infinite Re-render Loop Fix**: Resolved an issue where NativeWind's non-memoized `setColorScheme` function in the `init` dependency array caused an infinite re-render loop (20-30 renders/sec), freezing the JavaScript thread and touch dispatch. Stored `setColorScheme` in `useRef`, isolated `init()` to run strictly once on mount (`[]`) with `try ... finally { setIsInitialized(true); }`, and added a fallback splash dismissal timer. Verified live on physical Infinix NOTE 30: HOME, STATS, SETTINGS, and ADD APP are completely responsive to touch and fast.
- **Hardware Verification**: Clean TypeScript check (0 errors), clean Gradle build (`assembleDebug`), APK installed and verified via live screen capture on physical `Infinix X6833B` (Android 14). All 4 tabs, FAB, and permission flows tested and interactive.

## Previous Milestone: UI Polish & Layout Refinements (100% Complete & Hardware-Verified)
- **HomeScreen**:
  - Removed "Days Unbroken // Discipline Ledger" card.
  - Usage Card: removed redundant `FRAME [01] // TODAY_USAGE` header badge and divider line; kept `TODAY'S USAGE OVERVIEW` without duplicate daily screen time label.
  - Allowance Adjustment: Centered modal via `<RNModal transparent>` with translucent dark backdrop; streamlined to 4 presets (`15M`, `30M`, `1H`, `2H`); matched equalized `w-10 h-10` square steppers.
- **AddAppScreen**:
  - Default daily allowance set to 30 minutes (`0h 30m`).
  - Selecting an app resets picker state to `0h 30m`.
  - Streamlined presets to 4 (`15M`, `30M`, `1H`, `2H`).
  - Stepper boxes for hours/minutes numerals equalized to `w-10 h-10` matching `-` and `+` action buttons.
- **StatsScreen**:
  - Removed bottom "EXPORT 7-DAY DISCIPLINE LEDGER" button.
  - Top `EXPORT` button restyled to solid inverted button (`bg-ink dark:bg-bone text-paper dark:text-espresso`).
  - Removed `FRAME [01] // 7_DAY_ACTIVITY` badge.
  - Vertically centered `7-Day Activity` header row and increased bar hour font size to `text-[11px] sm:text-xs font-mono-bold` (removed `adjustsFontSizeToFit` for clear readability).
- **SettingsScreen**:
  - Removed `FRAME [XX] //` prefix across all 11 section headers.
  - Equalized visual area of all 7 `OFF` / `ON` toggle buttons using identical fixed-width containers (`w-9 py-1 items-center justify-center`).
- **Hardware Verification**:
  - Built via Gradle (`assembleDebug`), deployed to physical `Infinix X6833B` (Android 14).
  - Verified visual perfection via screenshots across all screens.
- **Core Architecture & Identity Preservation**:
  - Application ID / package name (`com.blackout.app`) intentionally preserved to retain Android OS identity, permissions, and app update continuity without wiping user data or streaks.
  - Native SharedPreferences databases (`BlackoutPrefs`, `BlackoutSecurePrefs`, `BlackoutPrivatePrefs`) intentionally preserved to prevent data loss.
  - Official product name strictly standardized to **`Time Cell`** (exact capitalization).
  - Clean TypeScript (`npx tsc --noEmit`) with 0 errors.
  - Clean Gradle build (`./gradlew assembleDebug --no-daemon`) with 0 errors.
  - Deployed and tested on physical Android phone (`Infinix X6833B`, Android 14, serial: `10275333B5001336`).
  - Verified across Launcher, Recent Apps / Task Switcher, In-App UI (Home, Settings, Permissions, Onboarding), Android System Settings (App Info), and Notifications.
- **Design Tokens & Palette (`tailwind.config.js`)**:
  - Replaced entire colors block with `DESIGN.md` Darkroom Instrument palette:
    - Darkroom (dark): `espresso` / canvas (`#121110`), `espresso-surface` / surface (`#1E1B18`), `bone` / ink (`#EDEAE2`), `bone-muted` / ink-muted (`#948D80`), `hairline-dark` / hairline (`#332E27`), `brass-dark` / amber (`#E0973F`), `stamp-red-dark` / locked-red (`#B5453A`).
    - Light Table (light): `paper` / canvas (`#F6F4EF`), `paper-surface` / surface (`#FFFFFF`), `ink` (`#1B1A17`), `ink-muted` (`#726C60`), `hairline` (`#DAD6CC`), `brass` / amber (`#C1752F`), `stamp-red` / locked-red (`#93332B`).
    - 7-Step Exposure Ramp Tokens: `chart-ink-1` through `chart-ink-7` (both light and dark modes).
  - Typography: Newsreader (400, 500), Work Sans (400, 600), Space Mono (400).
- **HomeScreen (`src/screens/HomeScreen.tsx`)**:
  - Updated `getDynamicVintageShade` to return active theme's 7-step exposure ramp with Locked Red override for locked apps.
  - Updated all inline hexes (`iconColor`, `fabIconColor`, SVG strokes, `ShieldAlert`, `Lock`).
  - Added `FRAME [01] // TODAY_USAGE` Contact Frame header.
- **StatsScreen (`src/screens/StatsScreen.tsx`)**:
  - 7-day bar chart updated to exposure ramp spec: ordinary days use `chart-ink-4`, today/selected day uses `amber`, hard-locked day uses `locked-red`.
  - Updated inline hexes (`iconColor`, `Share2`).
  - Added `FRAME [01] // 7_DAY_ACTIVITY` Contact Frame header.
- **SettingsScreen (`src/screens/SettingsScreen.tsx`)**:
  - Restyled Theme Mode and Night Watch schedule pickers into Multi-Position Dial Selectors (single hairline frame with internal dividers, no icons).
  - Added indexed Contact Frame headers (`FRAME [01] // THEME_MODE`, `FRAME [02] // NOTIFICATIONS`, etc.).
  - Updated inline hexes (`iconColor`, `ActivityIndicator`, `RefreshCw`).
- **AddAppScreen (`src/screens/AddAppScreen.tsx`)**:
  - Updated inline hexes (`iconColor`, `placeholderTextColor`, `ActivityIndicator`, checkmark icon).
  - Restyled Step 2 allowance input into 40x40px stepper controls with Space Mono 28px numerals.
- **PermissionsScreen & OnboardingScreen**:
  - Updated inline hexes (`iconColor`, `amberColor`).
- **Shared Components (`BottomNavBar.tsx`, `NavigationHeader.tsx`, `StatusPill.tsx`, `Modal.tsx`, `Card.tsx`)**:
  - `Card.tsx`: Added `frameHeader` support for Contact Frame headers.
  - `StatusPill.tsx`: Rebuilt to 3-state Status Chips spec (`locked`, `active`, `idle`/`permitted`) with 10% fill, uppercase `label-caps`, zero inner icons.
  - `Modal.tsx`: Updated `iconColor`, `AlertTriangle` (`locked-red`), `CheckCircle2` (`amber`).
  - `BottomNavBar.tsx`: Updated active/inactive icon colors and `label-caps` typography.
- **Native Accessibility Overlay (`BlackoutAccessibilityService.kt`)**:
  - Replaced all 20 legacy obsidian/navy hexes with Darkroom Instrument dark tokens (`#121110`, `#1E1B18`, `#B5453A`, `#EDEAE2`, `#948D80`, `#E0973F`, `#332E27`, `#EE121110`).
- **App Configuration (`app.json`) & System Chrome (`App.tsx`)**:
  - Set `splash.backgroundColor` and `android.adaptiveIcon.backgroundColor` to `#121110`.
  - Wired `SystemUI.setBackgroundColorAsync(isDark ? "#121110" : "#F6F4EF")` and dynamic status bar icon styles.

## Visual Verification Summary on Physical Device (`10275333B5001336`):
1. **Typography**: Newsreader renders cleanly on display headings ("Focus", "HOME", "STATS", "SETTINGS", "SET TIMER"), Work Sans on body and UI controls, Space Mono on all numerals, timers, and breakdown lists.
2. **Exposure Ramp**: Multi-app usage ring on Home shows distinct 7-step tonal gradient across segments; 7-day bar chart on Stats displays `chart-ink-4` with amber highlight on today.
3. **Contact Frames**: `FRAME [NN] // LABEL` headers render consistently on Home, Stats, and Settings.
4. **Themes**: Seamless toggling between Darkroom (`#121110`) and Light Table (`#F6F4EF`) with matching system status bar contrast.
