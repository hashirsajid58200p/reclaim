# Active Context

## Current Status: Comprehensive Bug & UI Glitch Audit Completed (`issues.md`)
- Conducted exhaustive end-to-end audit across React Native UI/UX, Navigation Lifecycle, Theme Engine, SVG Visualizations, Storage Services, and Native Android subsystems (`BlackoutModule.kt`, `BlackoutAccessibilityService.kt`, `SecurityHelper.kt`, `MidnightResetReceiver.kt`).
- Generated detailed audit artifact `issues.md` in the repository root cataloging 16 concrete issues with technical root causes, hardware reproduction steps, and actionable code fixes.
- User-reported startup theme switching/flickering bug analyzed in detail: traced to premature `SplashScreen.hideAsync()` before `AppContext` initialization, un-hydrated default `themeMode: "system"` state, async `StorageService.getSettings()` race, and Android cold-boot color scheme delay.
- Ready for phased bug removal and resolution execution.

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
