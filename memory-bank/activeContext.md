# Active Context

## Current Status: Darkroom Instrument Design System Migration (100% Complete & Verified)
- **Mode**: Visual token migration across the entire Blackout codebase per `/DESIGN.md` (Darkroom Instrument design system).
- **Core Architecture & Hard Scope Adherence**:
  - Business logic, tracking, alarms, blocking rules, permissions flow, and native accessibility logic strictly untouched.
  - Zero new dependencies beyond the three replacement font packages (`@expo-google-fonts/newsreader`, `@expo-google-fonts/work-sans`, `@expo-google-fonts/space-mono`). Old font packages (`libre-caslon-text`, `public-sans`, `ibm-plex-mono`) uninstalled.
  - Spacing scale (4px grid) and border-radius rules (max 2px, 0px default) strictly preserved.
  - Mandatory old hex grep returned **0 results** across `src/`, `android/app/src/main/java/com/blackout/app/`, `app.json`, and `tailwind.config.js`.
  - Mandatory old font grep returned **0 results** across `src/`, `tailwind.config.js`, and `package.json`.
  - System chrome wired via `expo-system-ui` and `expo-status-bar` to track active theme canvas (`#121110` dark, `#F6F4EF` light) with proper icon contrast.
  - Clean TypeScript (`npx tsc --noEmit`) with 0 errors.
  - Clean Gradle debug build (`./gradlew assembleDebug --no-daemon`) with 0 errors.
  - Debug APK installed and verified on physical hardware (`10275333B5001336`) across Home, Stats, Settings, Add App, Stepper, and both Darkroom and Light Table modes.

## Latest Additions Completed:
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
