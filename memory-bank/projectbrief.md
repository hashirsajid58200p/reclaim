# Project Brief: Time Cell (formerly Blackout)

## Overview
**Time Cell** is an offline, zero-telemetry, analog-inspired Android digital wellbeing application engineered for uncompromised cognitive focus, built with **React Native (Expo SDK 54 / bare workflow)** and custom **Android Native Modules (Kotlin)**. It enforces immutable daily screen-time allowances on chosen applications. Once an app reaches its set limit, it is instantly blocked for the rest of the day until midnight.

## Official Branding & Identity
- **Official Brand Name**: **`Time Cell`** (exact capitalization).
- **Official Brand Name**: **`Time Cell`** (exact capitalization).
- **Official Assets**: Sourced directly from `Logos/` folder (Master Logo, Google Play Store icon, Favicon mark, Adaptive Foreground & Background, Monochrome Notification SVG across Light and Dark variants).
- **Theme-Based Dynamic Logo & Launcher Contrast**:
  - Dark Theme (`#121110` canvas) automatically binds to Light logo mark (`favico_logo_light.png` / `MainActivityLight`) for sharp visual contrast.
  - Light Theme (`#F6F4EF` canvas) automatically binds to Dark logo mark (`favico_logo_dark.png` / `MainActivityDark`) for sharp visual contrast.
  - Dynamic Android launcher icon switching via `activity-alias` (`MainActivityLight` and `MainActivityDark`). Settings manual picker eliminated for seamless automation.
- **Preserved Internal Identifiers**: Package ID `com.blackout.app`, SharedPreferences `BlackoutPrefs`, and Kotlin bridge module names are preserved for update identity, permission stability, and persistent data continuity.

## Core Philosophy & Design Language
- **Design Aesthetic**: "Darkroom Instrument / Vintage Minimalist" per `DESIGN.md`.
- **Palette**: Darkroom (`#121110` espresso, `#1E1B18` surface, `#EDEAE2` bone, `#948D80` muted, `#332E27` hairline, `#E0973F` brass amber, `#B5453A` locked red) and Light Table (`#F6F4EF` paper, `#FFFFFF` surface, `#1B1A17` ink, `#726C60` muted, `#DAD6CC` hairline, `#C1752F` brass, `#93332B` stamp red).
- **Typography & Structure**: Newsreader (headlines/display), Work Sans (body/controls), Space Mono (timers/numerals/gauges). Sharp rectilinear geometries (0-2px radius), 1px hairline dividers, contact frame indexing (`FRAME [01] // ...`).
- **Discipline by Design**: No bypasses, no pause timers, no midday editing. Limits reset automatically at midnight.

## Tech Stack
- **Framework**: React Native `0.81.5`, React `19.1.0`, Expo `~54.0.36` (prebuild workflow).
- **Language**: TypeScript `^5.3.3`.
- **Styling**: NativeWind `^4.0.1` / Tailwind CSS `^3.4.17` with custom color tokens and dark mode support.
- **Icons**: `lucide-react-native`.
- **Storage**: `@react-native-async-storage/async-storage` (`v2.2.0`).
- **Native Android Components**:
  - `BlackoutAccessibilityService.kt`: Real-time foreground app detection (`TYPE_WINDOW_STATE_CHANGED`), redirecting blocked packages to `GLOBAL_ACTION_HOME` and displaying an overlay.
  - `BlackoutModule.kt`: React Native bridge module querying `UsageEvents` / `UsageStatsManager`, listing installed apps with Base64 icons, querying/launching permissions (Usage Stats, Draw Over Apps, Accessibility, Device Admin).
  - `BlackoutDeviceAdminReceiver.kt`: Device administrator receiver to prevent uninstalling Blackout to bypass limits.
  - `plugins/withBlackoutNativeModule.js`: Expo config plugin injecting permissions, manifest declarations, and native Kotlin source files.

## Architecture & Data Flow
1. **Frontend State & Navigation**:
   - `src/context/AppContext.tsx`: Central state management. Tracks `currentScreen`, `trackedApps`, `settings`, and native `permissions`.
   - Single-page view router in `App.tsx` switching between: `onboarding`, `permissions`, `home`, `add_app`, `blackout`, `stats`, and `settings`.
2. **Persistence**:
   - `src/services/storage.ts`: Handles `AsyncStorage` operations for `tracked_apps`, `settings`, and `onboarding_completed`.
   - Automated midnight reset logic: resets `usedTodayMs = 0` and `isLocked = false` when date differs from `lockDate`.
3. **Multi-System Data Sync**:
   - Entity: `TrackedApp` / `LockedApp`.
   - System 1 (Primary App Storage): `AsyncStorage` key `tracked_apps`.
   - System 2 (Native Android Storage): Android `SharedPreferences` (`BlackoutPrefs` -> `locked_apps_json`).
   - System 3 (Native Runtime Memory): `BlackoutAccessibilityService.lockedPackages` in-memory companion set.

## Breakpoint & Layout Standards
- **Target OS**: Android (API 26-35) with iOS compatibility scaffolding.
- **Safe Area Insets**: Dynamic calculation using `useSafeAreaInsets` + `StatusBar.currentHeight` ensuring notch and camera punch-hole clearance.
- **Horizontal Margins**: 24px (`px-margin-page`).
- **Buttons / Touch Targets**: Minimum 44-48px height with uppercase tracking.
