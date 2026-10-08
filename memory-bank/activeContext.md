# Active Context

## Current Status: Stats Screen Redesign & Complete Date-Range PDF Export Fully Implemented & Hardware Verified

### Device Session Details
- **Target Device**: Infinix X6833B (`10275333B5001336`).
- **Installed Build**: Debug APK (`com.blackout.app`).
- **Metro Dev Server**: Active on `http://localhost:8081` with reverse proxy (`adb reverse tcp:8081 tcp:8081`).
- **Permissions**: Usage stats (`PACKAGE_USAGE_STATS`) and overlay (`SYSTEM_ALERT_WINDOW`) granted. Live data verified across Home and Stats.

### Phase: Approved Stats Screen Redesign & Date-Range PDF Export
- **Design Alignment & Scope**:
  - Implemented the approved Stats screen redesign matching the reference specification.
  - Structure:
    1. **Overview Tab**:
       - Compact Date Navigation: `< Today, 8 Oct >` with previous/next buttons and disabled forward state for future dates.
       - Screen-Time Summary Card: "Screen time" (selected-day total) & "Daily average" (rolling 7-day average) in `Xh YYm` format, subtle vertical divider, raw foreground usage accounting (hidden apps never subtracted).
       - 7-Day Activity Chart: "This week" header with total duration, 7 bars with Title Case weekday labels ("Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"), stable vertical Y scale (`18h`, `9h`, `0`), theme-shade data fills, white outline on selected day, touch bar selection with auto-fit duration label and dynamic breakdown update.
       - App Breakdown Section: Sorted descending foreground usage, real installed-app icons, titles, right-aligned formatted times, thin proportional theme-accent usage bars, 0 row arrows.
       - Strict Display Visibility Filter: Only apps with raw usage $> 60,000$ ms are shown. All valid usage preserved for overall totals, chart metrics, and exports. Empty state: "No apps used for more than a minute."
       - Expandable List: Initially top 6 apps, "Show remaining apps" button with downward chevron expands all qualifying apps in place, changes to "Show fewer apps" with upward chevron to collapse.
       - Export Action Placement: Theme-colored outline button "Export activity report" with download icon at bottom of scroll content.
    2. **Last 30 Days Tab**:
       - Header: `< 9 Sep – 8 Oct 2026 >` (exact 30 consecutive local calendar dates).
       - Native 30-Day Query: Updated `getMonthlyUsageStats` in `BlackoutModule.kt` to query 30 consecutive calendar days (`-29..0`) returning `year`, `month`, `dayOfMonth`, and `timestamp` metadata.
       - Calendar Heatmap: 7 weekday columns (`S, M, T, W, T, F, S`), leading empty cells aligned to start weekday, 30 numbered interactive date cells, relative intensity fills using active theme shades, high-contrast selection outline.
       - Coordinated Legend: Restrained `Less [5 swatches] More` without "No data" badge.
       - Selected-Day Details: Selected date (e.g. `Sat, 3 Oct`) and formatted total duration (`12h 19m`), "App usage" list initially showing top 3 apps, expandable via "Show remaining apps".
       - Export Action: Bottom "Export activity report" outline button.
    3. **Export Bottom Sheet**:
       - Accessible drag handle, title "Export report", close button, subtitle "Choose a date range for your screen-time report."
       - Independently selectable From and To date fields with calendar icons, formatted with full years.
       - Selected day count (`{count} day/days selected`), calculated accurately across calendar days.
       - Quick-range preset pills: "Today", "Last 7 days", "Last 30 days" with active theme fill.
       - "Report includes" checklist with checkmark badges for Screen-time summary, Daily totals, Complete app breakdown, and Activity charts.
       - Exact PDF filename preview: `Screen Time (DATE_FROM-DATE_TO).pdf` (e.g., `Screen Time (7 Oct-7 Oct).pdf`, `Screen Time (9 Sep-8 Oct).pdf`).
       - Dismissable via close button or Android hardware back press.
    4. **Printable PDF Generation & Native Sharing (`src/services/exportService.ts`)**:
       - Generates complete local printable HTML via `expo-print`: Blackout branding, approved Concept B eclipse logo, metadata, summary card, chronological daily usage table, CSS activity bar chart, complete aggregated app breakdown (including sub-minute apps formatted in seconds, e.g. `42s`), and per-day breakdowns.
       - Copies generated cache PDF via `expo-file-system/legacy` to preserve the exact required filename (`Screen Time (DATE_FROM-DATE_TO).pdf`).
       - Invokes `expo-sharing` native share sheet, allowing saving to device, Bluetooth, email, messaging, or cloud apps.
- **Verification & Testing**:
  - TypeScript compilation: clean (`npx tsc --noEmit` exited 0).
  - Jest test suites: 9 passed, 66 passed (`npm test -- --runInBand`), including `src/__tests__/statsRedesign.test.ts`.
  - Android physical device (`10275333B5001336`): Tested and verified all interactions and states with adb screencap.

### Phase: Approved Home Screen Redesign
- **Design Alignment & Scope**:
  - Implemented the approved Home screen design from the latest preview specification.
  - Structure (top to bottom):
    1. **Compact Brand Header**: Approved Balanced eclipse logo on left (`<BlackoutLogo size={24} />`), "Blackout" calm semibold Work Sans lockup. Removed tagline ("Your attention, your choice."). Safe-area aligned, no extraneous action icons.
    2. **Screen-Time Hero (Horizontal layout)**:
       - Left: "Today" subtle label, large readable total metric (e.g. "29m" / "5h 56m", truthful empty states, no redundant "0h"), "Screen time" supporting label.
       - Right: Interactive Donut chart (~136dp diameter, generous central opening, clean theme-shade segments, no duplicate total in center hole).
       - Bottom helper: "Tap a segment for app usage" (no negative comparison).
    3. **Theme Shade Families (`src/theme/tokens.ts`)**:
       - 4-shade progression for all 5 personalization themes (Coral, Ocean, Glacier, Mint, Apricot) in both dark and light modes.
       - Shade 1 (base accent), Shade 2 (modestly lighter), Shade 3 (lighter again), Shade 4 (lightest version for remaining-app aggregate).
       - Exposed via `getThemeShades(colorTheme, isDark)` and integrated into `tokens.shades`.
    4. **Interactive Donut & Tooltip (`src/components/DonutChart.tsx`)**:
       - Polar coordinate hit-testing on the ring (`Math.atan2`). Central hole and outside taps safely dismiss selection.
       - Floating anchored tooltip displaying app name and formatted time (e.g. "Instagram 12m", "Remaining apps 6m"), with automatic viewport boundary clamping and pointer caret.
       - Selected segment outline separation and linked activity row highlight.
    5. **App Activity Section**:
       - Header: "App activity" on left, "View more apps >" on right with one single chevron navigating to Stats screen (`navigation.navigate('Stats')`).
       - Exactly top 3 most-used apps from real foreground device usage (`todayDeviceUsage`).
       - Each row: real app icon (36dp), app name, right-aligned usage time, thin usage bar normalized to the top app, filled with matching `tokens.shades[idx]`.
       - No individual row arrows. No 4th aggregate row.
       - Row tap selects matching donut segment and displays anchored tooltip.
    6. **Compact Focus Session Controls**:
       - Inactive state: "Choose a duration", unified segmented control (15m | 25m | 45m | 60m), compact "Start" button with play icon.
       - Active state: "Focus active • Non-essential apps locked", live countdown (`MM:SS`), and compact "End focus session" button with confirmation modal.
    7. **App Limits Section**:
       - Header: "App limits" with single circular theme-accent plus action button.
       - Empty state: compact horizontal grouped row with stacked outline icon (`Layers`), "No limits set", "Add a daily allowance", and plus action.
       - Populated state: compact list preserving allowance, used/remaining time, lock pill, edit modal, delete confirmation, and header plus button.
       - Removed bottom floating action button (FAB) to preserve single obvious add action.
    8. **Daily Insights Removal**:
       - Completely removed Daily Insights section, streak milestone card, and delta text from Home.
- **Verification & Testing**:
  - TypeScript compilation: clean (`npx tsc --noEmit` exited 0).
  - Test suites: 7 passed, 43 passed (`npm test -- --runInBand`), including `src/__tests__/homeRedesign.test.ts` and `src/__tests__/theme.test.ts`.
  - Physical Android device (`10275333B5001336`): Built debug APK, installed via `adb install -r -d`, tested on screen:
    - Inactive home screen verified.
    - Donut slice taps and anchored tooltips verified.
    - Central hole tap dismiss verified.
    - "View more apps >" navigation to Stats verified.
    - Focus session start, live countdown, and end session confirmation dialog verified.
  - Outlined Work Sans SemiBold wordmark path integrated for horizontal lockup.
- **In-App Vector Component (`src/components/ui/BlackoutLogo.tsx`)**:
  - Zero-raster SVG component using `react-native-svg` (`Svg`, `Path`, `G`).
  - Supports configurable `size`, `color`, `variant` ('symbol' | 'horizontal'), and accessibility props (`accessible={false}` when decorative alongside text, `accessibilityLabel="Blackout"` when standalone).
  - Automatically resolves theme-aware colors: `tokens.accent` on dark surfaces, `tokens.accentInk` on light surfaces.
  - Deployed in `OnboardingScreen.tsx` header and `SettingsScreen.tsx` About card.
- **Asset Generation Pipeline (`scripts/sync_logos.py`)**:
  - Sourced exclusively from `blackout-logo-kit/` (fails if missing; completely detached from deprecated `Logos/`).
  - Generated `assets/icon.png` (1024x1024 opaque Coral `#E8A08F` background with `#2A1714` symbol).
  - Generated `assets/adaptive-icon.png` (432x432 transparent foreground) and `assets/blackout-monochrome.png` (432x432 monochrome silhouette for Android 13+ themed icons).
  - Generated `assets/splash-icon.png` (512x512 with centered Coral symbol) and `assets/favicon.png` (512x512 transparent).
  - Completely erased obsolete `time_cell_*` and `blackout_master_logo*` legacy files.
- **Android Native Resources (`android/app/src/main/res/`)**:
  - Merged vector drawables into `drawable/`: `blackout_background.xml`, `blackout_foreground.xml`, `blackout_monochrome.xml`, `blackout_notification.xml` (24dp `#FFFFFF`).
  - Generated density drawables (`mdpi` through `xxxhdpi`) for `blackout_notification.png`, `ic_notification.png`, and `splashscreen_logo.png`.
  - Generated legacy and density mipmaps (`mdpi` through `xxxhdpi`) for `ic_blackout.png`, `ic_launcher.png`, and circular-masked `ic_launcher_round.png`.
  - Configured adaptive XML descriptors in `mipmap-anydpi-v26/` and `mipmap-anydpi-v33/` (`ic_blackout`, `ic_launcher`, `ic_launcher_round`, `ic_launcher_dark`, `ic_launcher_round_dark`).
  - Updated `colors.xml`: `splashscreen_background` to `#151515`, `iconBackground` to `#E8A08F`.
  - Updated `BlackoutTileService`, `BlackoutNotificationManager.kt`, and `BlackoutAccessibilityService.kt` to reference `blackout_notification`.
- **Expo Configuration (`app.json`)**:
  - Primary icon: `./assets/icon.png`.
  - Adaptive icon: `backgroundColor` `#E8A08F`, `foregroundImage` `./assets/adaptive-icon.png`, `monochromeImage` `./assets/blackout-monochrome.png`.
  - Splash: `backgroundColor` `#151515`, `image` `./assets/splash-icon.png`.
  - Favicon: `./assets/favicon.png`.
- **Verification**:
  - `npm test -- --runInBand`: 6 test suites passed, 37 tests passed.
  - `npx tsc --noEmit`: 0 errors.
  - `./gradlew assembleDebug`: `BUILD SUCCESSFUL in 1m 10s`.

### Phase: Approved Design Implementation & Five-Theme System
- **Theme Foundation & Architecture (`src/types/index.ts`, `src/theme/tokens.ts`, `tailwind.config.js`)**:
  - Implemented the five approved color themes with verified AAA contrast pairings:
    1. **Coral (Default)**: Fill `#E8A08F`, Light ink `#965043`, Dark ink `#E8A08F`, On-accent text `#2A1714` (7.3:1 AAA)
    2. **Ocean**: Fill `#8ED3CC`, Light ink `#276862`, Dark ink `#8ED3CC`, On-accent text `#102D2A` (9.2:1 AAA)
    3. **Glacier**: Fill `#9CBFF0`, Light ink `#315D94`, Dark ink `#9CBFF0`, On-accent text `#142438` (8.4:1 AAA)
    4. **Mint**: Fill `#A9D8B2`, Light ink `#326343`, Dark ink `#A9D8B2`, On-accent text `#193322` (7.9:1 AAA)
    5. **Apricot**: Fill `#EDB075`, Light ink `#8B4C1F`, Dark ink `#EDB075`, On-accent text `#302113` (7.1:1 AAA)
  - Paired with shared neutral canvases:
    - **Light Mode**: Ivory-white canvas (`#F7F7F3`), crisp white surfaces (`#FFFFFF`), muted surfaces (`#EFEFEB`), border subtle (`#E3E3DE`), text primary (`#202020`), text secondary (`#626260`).
    - **Dark Mode**: Charcoal canvas (`#151515`), charcoal surfaces (`#272727`), raised surfaces (`#333333`), muted surfaces (`#202020`), border subtle (`#3B3B3B`), text primary (`#F5F5F2`), text secondary (`#B8B8B5`).
  - **Zero Purple/Lavender UI Tint**: Secondary chart segments and non-selected bars use strictly neutral stone-gray tones (`#8F8D88`, `#9F9D98`, `#C8C7C3`, `#414141`).
  - **Independent Semantic Colors**: Danger (`#99222E`/`#F0A6AF`), Warning (`#8F5B1D`/`#EDB075`), Success (`#2C6B4F`/`#A9D8B2`).
- **Context, Storage & Native Synchronization (`src/context/AppContext.tsx`, `src/services/storage.ts`, `src/services/nativeBridge.ts`)**:
  - `AppContext` provides `colorTheme`, `updateColorTheme()`, and memoized `tokens: ThemeTokens`.
  - Atomic persistence to AsyncStorage and fallback handling to default `"coral"` for missing or legacy keys.
  - Native synchronization via `NativeBridge.syncTheme(colorTheme, appearanceMode, isDark)`.
- **Native Android Surfaces & Widget (`android/app/src/main/java/com/blackout/app/`)**:
  - `BlackoutModule.kt`: Persists theme state to `BlackoutPrefs` (`pref_color_theme`, `pref_appearance_mode`, `pref_is_dark`) and triggers widget updates.
  - `BlackoutAccessibilityService.kt`: `ThemeColorSet` dynamically styles blocking overlay button, status badge, and countdown overlay.
  - `blackout_widget.xml` & `BlackoutWidgetProvider.kt`: Updated widget canvas to `#151515`, primary text `#F5F5F2`, secondary text `#B8B8B5`, and dynamic progress bar tint based on `pref_color_theme`.
- **Core Components (`src/components/ui/`, `src/components/`)**:
  - `Button.tsx`: Dynamic `tokens.accent` fill with dark `tokens.onAccent` text, neutral secondary, danger, ghost variants, 12px radius, minHeight 48dp, 0.985 press scale.
  - `Card.tsx`: 16px radius, neutral surfaces with `tokens.borderSubtle`.
  - `ProgressBar.tsx`: Thin track with `tokens.accent` fill and danger locked state.
  - `StatusPill.tsx`: Calm status badges with `tokens.accentContainer` and `tokens.dangerContainer`.
  - `MechanicalSwitch.tsx`: Accessible toggle with `tokens.accent` active track and high-contrast thumb.
  - `Modal.tsx`: 20px radius, neutral surfaces with accent/danger callouts.
  - `NavigationHeader.tsx` & `BottomNavBar.tsx`: Responsive headers and bar with dynamic `tokens`.
- **Donut Chart & Screen Implementation**:
  - `DonutChart.tsx`: `react-native-svg` circular progress chart with central Space Mono metric ("Today" caption), `tokens.accent` main segment, and stone-gray neutral secondary segments.
  - `HomeScreen.tsx`: Prominent Donut Chart, Focus session card with dynamic tokens, clean App limit rows, allowance modal, and milestone badges.
  - `SettingsScreen.tsx`: Grouped Appearance segmented control, 5-swatch Color Theme section (Coral, Ocean, Glacier, Mint, Apricot) with checkmark selection and $\ge 48\times 48$ touch targets, Night Watch curfew steppers, category limits, notifications, diagnostics, and backups.
  - `StatsScreen.tsx`: Compact day/period selector, 7-day bar chart with neutral stone-gray non-selected bars and `tokens.accent` selected bar, 28-day sequential heatmap with `tokens.accent` intensity steps, and print-friendly PDF export.
  - `AddAppScreen.tsx`: Search input with persistent label, frequently used recommendations, category filter chips, app list with allowance steppers and presets.
  - `PermissionsScreen.tsx`: Shield badge, permission cards, 48×48 hit targets, and action button.
  - `OnboardingScreen.tsx`: Editorial introduction, step indicators, and primary action.
- **Testing & Verification**:
  - `src/__tests__/theme.test.ts`: Added tests for theme resolution, persistence, fallback, legacy settings migration, and token independence.
  - TypeScript compiler (`npm run tsc -- --noEmit`): 0 errors.
  - Jest test suite (`npm test -- --runInBand`): 5 test suites passed, 31 tests passed, 0 failures.
  - Android Gradle Kotlin compilation (`./gradlew compileDebugKotlin`): `BUILD SUCCESSFUL in 1m 50s`.
