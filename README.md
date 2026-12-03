<div align="center">
  <img src="brand/svg/reclaim-lockup-horizontal.svg" alt="Reclaim" width="320" />

  <p><strong>An analog-inspired, offline, zero-telemetry Android digital wellbeing utility.</strong></p>

  <p>
    <a href="https://github.com/hashirsajid58200p/reclaim/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/hashirsajid58200p/reclaim/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/hashirsajid58200p/reclaim?style=flat-square" alt="License: GPL-3.0-or-later" /></a>
    <a href="https://github.com/hashirsajid58200p/reclaim/releases"><img src="https://img.shields.io/github/v/release/hashirsajid58200p/reclaim?style=flat-square" alt="GitHub Release" /></a>
    <img src="https://img.shields.io/badge/Platform-Android%207.0%2B%20(API%2024%2B)-2ea44f?style=flat-square&logo=android&logoColor=white" alt="Platform: Android 7.0+" />
    <img src="https://img.shields.io/badge/Privacy-100%25%20Offline%20%7C%20Zero%20INTERNET-1f6feb?style=flat-square" alt="100% Offline" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Expo-SDK%2054-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo SDK 54" />
    <img src="https://img.shields.io/badge/React%20Native-0.81-61dafb?style=flat-square&logo=react&logoColor=black" alt="React Native 0.81" />
    <img src="https://img.shields.io/badge/Kotlin-Native%20Services-7f52ff?style=flat-square&logo=kotlin&logoColor=white" alt="Kotlin Native Services" />
    <img src="https://img.shields.io/badge/TypeScript-5.3-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.3" />
  </p>
</div>

This is the official repository of **Reclaim** (*"Your attention, your choice."*), an open-source, local-only Android screen-time and app-limit utility built with React Native, Expo, TypeScript, and native Kotlin background services. There are no user accounts, no cloud sync, no analytics SDKs, and **no `INTERNET` permission in release builds**.

---

## Visual Showcase (Captured on Android)

| Home Dashboard | Daily App Limits | Add App Limit |
| :---: | :---: | :---: |
| <img src="docs/screenshots/01-home-dashboard.png" alt="Home Dashboard" height="280" /> | <img src="docs/screenshots/02-daily-limits.png" alt="Daily App Limits" height="280" /> | <img src="docs/screenshots/03-add-limit.png" alt="Add App Limit" height="280" /> |

| Usage Stats Overview | 30-Day Usage Heatmap | Themes & Category Limits |
| :---: | :---: | :---: |
| <img src="docs/screenshots/04-stats-overview.png" alt="Usage Stats Overview" height="280" /> | <img src="docs/screenshots/05-stats-heatmap.png" alt="30-Day Usage Heatmap" height="280" /> | <img src="docs/screenshots/06-settings-themes.png" alt="Themes and Category Limits" height="280" /> |

### Five-Theme Pastel System (Light & Dark)

| Glacier (Default) | Coral | Ocean | Mint | Apricot |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/07-theme-glacier-light.png" alt="Glacier Light Theme" height="240" /> | <img src="docs/screenshots/08-theme-coral-light.png" alt="Coral Light Theme" height="240" /> | <img src="docs/screenshots/09-theme-ocean-light.png" alt="Ocean Light Theme" height="240" /> | <img src="docs/screenshots/10-theme-mint-stats.png" alt="Mint Light Theme" height="240" /> | <img src="docs/screenshots/11-theme-apricot-light.png" alt="Apricot Light Theme" height="240" /> |

---

## Architecture Overview

```mermaid
flowchart TB
    UI["React Native + NativeWind UI<br/>(Home, Stats, AddApp, Settings, Profile)"]
    CTX["AppContext + AsyncStorage<br/>(Limits, Schedules, Focus Mode, Themes)"]
    BRIDGE["Typed nativeBridge<br/>(ReclaimPackage.kt / ReclaimModule.kt)"]

    subgraph Kotlin["Native Kotlin Core (com.reclaim.app)"]
        MON["AppMonitorService<br/>(specialUse Foreground Service + UsageEvents)"]
        ACC["ReclaimAccessibilityService<br/>(Optional instant_accessibility, scoped packageNames)"]
        OVL["ReclaimOverlayController<br/>(Countdown & Block Overlays)"]
        SEC["SecurityHelper<br/>(EncryptedSharedPreferences AES256-GCM + Banking Exclusions)"]
        REC["MidnightResetReceiver, ReclaimTileService & ReclaimWidgetProvider"]
    end

    UI <--> CTX
    CTX <--> BRIDGE
    BRIDGE <--> MON
    BRIDGE <--> ACC
    BRIDGE <--> SEC
    MON --> OVL
    ACC --> OVL
    MON -.->|"Zero-gap fallback on unbind"| ACC
    REC --> SEC
```

---

## Key Features

- **Daily App & Category Allowances:** Per-app daily time budgets with optional weekday/weekend schedules, category-level caps, and automatic midnight reset at `12:00 AM` local time.
- **Focus Mode & Quick Settings Tile:** One-tap presets (**Me Time** 30 min, **Deep Study** 1 hr, **Work Time** 2 hr) accessible from Home or the Android Quick Settings Tile (`ReclaimTileService`).
- **Dual-Engine Android Persistence:**
  - **`banking_safe` (Default):** Runs `AppMonitorService` (`specialUse` foreground service) with screen-state-aware `UsageEvents` polling and `TYPE_APPLICATION_OVERLAY` blocking—zero wakeups while the screen is off and zero active Accessibility inspection of sensitive apps.
  - **`instant_accessibility` (Optional):** Uses `ReclaimAccessibilityService` (`TYPE_ACCESSIBILITY_OVERLAY`) scoped dynamically to tracked apps while `AppMonitorService` acts as a foreground survival anchor with zero-gap fallback on unbind.
- **Banking & 2FA App Compatibility:** Automatically detects common banking, mobile-wallet, fintech, and authenticator apps and keeps them open during Focus Mode (unless individually/category limited); never reads window contents (`canRetrieveWindowContent="false"`) or inspects `FLAG_SECURE` banking screens.
- **Usage Analytics & Offline Reports:** 7-day activity bar chart, 30-day usage heatmap, Home Screen Widget (`ReclaimWidgetProvider`), and offline HTML-to-PDF report export.
- **Five-Theme Pastel Design System:** **Glacier** (`#9CBFF0`, default), Coral, Ocean, Mint, and Apricot across Light and OLED Dark modes with bundled Inter typography.

## Permissions & Privacy Transparency

Release builds explicitly remove `android.permission.INTERNET` (`tools:node="remove"` in [`android/app/src/release/AndroidManifest.xml`](android/app/src/release/AndroidManifest.xml)). Debug builds retain `INTERNET` solely to connect to the Metro bundler during local development.

| Permission | Purpose |
| --- | --- |
| `PACKAGE_USAGE_STATS` | Reads local app foreground usage totals and incremental `UsageEvents` for limit tracking and charts. |
| `SYSTEM_ALERT_WINDOW` | Displays the blocking overlay and 10-second countdown pill in `banking_safe` mode. |
| `BIND_ACCESSIBILITY_SERVICE` | Optional (`instant_accessibility` mode only). Declared with `canRetrieveWindowContent="false"`. |
| `QUERY_ALL_PACKAGES` | Lists launcher apps so you can select apps to limit and auto-detect banking/2FA exclusions. |
| `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_SPECIAL_USE` | Keeps `AppMonitorService` resilient against OS background kills during active enforcement. |
| `SCHEDULE_EXACT_ALARM` | Fires midnight limit resets and focus-session end alarms accurately at `12:00 AM` / session end. |
| `RECEIVE_BOOT_COMPLETED` | Re-arms monitoring and midnight reset alarms after reboot or app update (`USER_UNLOCKED`, `MY_PACKAGE_REPLACED`). |
| `POST_NOTIFICATIONS` | Optional warning (5 minutes left), lockout, midnight reset summary, and silent service status notifications. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Optional OEM battery exemption to prevent aggressive background killing of `AppMonitorService`. |
| `CAMERA` | Optional local profile avatar photo capture (never uploaded). |

See [`docs/PERMISSIONS_AND_PRIVACY.md`](docs/PERMISSIONS_AND_PRIVACY.md) for the complete permission-by-permission audit and `aapt2` verification instructions.

## Building from Source

### Prerequisites

- **Node.js** `>= 20.0.0` (with npm)
- **JDK 17** (`JAVA_HOME` configured)
- **Android SDK** Platform 35 & Build Tools `35.0.0` (`ANDROID_HOME` configured)
- **Python 3** + `Pillow` (optional, for `brand/` asset sync checks)

### Setup & Verification

```bash
# 1. Install JS dependencies (.npmrc sets legacy-peer-deps=true)
npm ci

# 2. Point Gradle at your local Android SDK (untracked)
echo "sdk.dir=/path/to/Android/Sdk" > android/local.properties

# 3. Verify TypeScript, Jest unit tests, and brand assets
npm run tsc
npm test
npm run brand:check

# 4. Run Android JUnit tests and build a Debug APK
cd android && ./gradlew testDebugUnitTest assembleDebug --no-daemon
```

For signed release builds, ProGuard/R8 configuration, and verifying zero `INTERNET` permission in the release APK, see [`docs/BUILDING_RELEASE.md`](docs/BUILDING_RELEASE.md).

## Project Structure

```text
reclaim/
├── android/                  # Native Kotlin services, receivers, widget, tile & Gradle config
├── assets/
│   ├── avatars/              # 50 themed preset avatars (male/ and female/)
│   ├── brand/                # Generated app icons, splash icon & favicon
│   ├── fonts/                # Bundled Inter OTF weights + SIL OFL 1.1 / Apache-2.0 licenses
│   └── illustrations/        # Themed illustrations (home, limits, onboarding, pdf, permissions, stats)
├── brand/                    # Authoritative SVG/PNG/XML vector logo kit
├── docs/                     # Architecture, design system, permissions, release build docs & screenshots/
├── plugins/                  # Expo config plugin (withReclaimNativeModule.js)
├── scripts/                  # Brand asset pipeline (sync_logos.py)
└── src/
    ├── __tests__/            # Jest unit & regression test suites
    ├── components/           # charts/, modals/, navigation/, ui/
    ├── constants/            # Asset maps (assets.ts)
    ├── context/              # Global state & native sync (AppContext.tsx)
    ├── hooks/                # React hooks (useReducedMotion.ts)
    ├── screens/              # App screens (Home, Stats, AddApp, Settings, Profile, Permissions, Welcome, Onboarding)
    ├── services/             # nativeBridge, storage, exportService, profileAvatar, haptics
    ├── shims/                # Metro reanimated shim (reanimated-mock.js)
    ├── theme/                # Design tokens & five-theme palettes (tokens.ts)
    ├── types/                # Shared TypeScript interfaces
    └── utils/                # Sort and limit suggestion helpers
```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Dual-engine enforcement, JS/Kotlin bridge, storage, and background lifecycle
- [`docs/PERMISSIONS_AND_PRIVACY.md`](docs/PERMISSIONS_AND_PRIVACY.md) — Manifest permissions, banking-safe design, and zero-`INTERNET` verification
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — Five-theme color tokens, typography, radii, and motion
- [`docs/BUILDING_RELEASE.md`](docs/BUILDING_RELEASE.md) — Release keystore setup, env-based signing, and ProGuard/R8 guide
- [`CHANGELOG.md`](CHANGELOG.md) — Version release notes

## Feedback, Contributing & Security

- Bug reports and feature requests can be submitted on [GitHub Issues](https://github.com/hashirsajid58200p/reclaim/issues).
- Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) before opening a pull request.
- Report security or privacy vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## License & Attribution

- Reclaim is licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)** — see [`LICENSE`](LICENSE).
- Typography uses the **Inter** font family (`assets/fonts/`), licensed under the SIL Open Font License 1.1 / Apache License 2.0 — see [`assets/fonts/LICENSE.txt`](assets/fonts/LICENSE.txt) and [`assets/fonts/Apache-2.0.txt`](assets/fonts/Apache-2.0.txt).
