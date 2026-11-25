# Changelog

All notable changes to Reclaim are documented in this file.

## [1.0.0] - Initial Open-Source Release

### Added
- **Dual-Engine Android Enforcement:** `AppMonitorService` (`specialUse` foreground service with screen-state-aware `UsageEvents` polling) as the default `banking_safe` engine, plus optional `ReclaimAccessibilityService` (`instant_accessibility` mode) with zero-gap fallback.
- **Banking App Compatibility:** Default `banking_safe` mode avoids active Accessibility inspection; `ReclaimAccessibilityService` sets `canRetrieveWindowContent="false"`, `FLAG_NOT_FOCUSABLE`, dynamic `packageNames` scoping, and automatic/user-configurable banking, wallet, and 2FA app exclusions.
- **App Limits, Schedules & Focus Mode:** Daily per-app allowances with weekday/weekend schedules, category limits, Downtime ("Night Watch"), Focus Mode presets (`Me Time`, `Deep Study`, `Work Time`), Quick Settings Tile (`ReclaimTileService`), and Home Screen Widget (`ReclaimWidgetProvider`).
- **Offline Analytics & Exports:** 7-day bar chart, 28/30-day intensity heatmap, streak tracking, and offline HTML-to-PDF / plain-text usage report export.
- **Five-Theme Pastel Design System:** Glacier (`#9CBFF0`, default), Coral, Ocean, Mint, and Apricot across Light and OLED Dark modes with Inter typography and WCAG-verified contrast tokens.
- **Zero-Network Release Builds:** `INTERNET` permission restricted to `debug` builds and explicitly stripped (`tools:node="remove"`) from `release` builds; env-based release signing (`RECLAIM_RELEASE_*` / `RECLAIM_UPLOAD_*`) and hardened ProGuard/R8 rules.
