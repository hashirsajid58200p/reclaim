# BLACKOUT — FINAL POLISH, CONSISTENCY, RECENTS/REBOOT & MODERNIZATION PLAN

- **Project**: Blackout (`com.blackout.app`, React Native `0.81.5` / Expo SDK `54` / Hermes `0.12.0` / Kotlin Android Native Module & AccessibilityService)
- **Workspace**: `/home/hashirsajid58200p/Documents/Coding/Projects/apps/blackout`
- **Target Device**: Infinix X6833B (`10275333B5001336`), Android 14 (API 34, `targetSdk=35`), XOS Launcher (`com.transsion.XOSLauncher`) + Niagara Launcher (`bitpit.launcher`)
- **Audit Inputs**:
  - `ui-consistency-auditor` (#96): Complete JS/TS/UI/PDF/`modern-web-guidance`/Hermes symbol audit
  - `native-stack-auditor` (#97): Live ADB `dumpsys` + Recents screenshots + Cold-boot trace + Kotlin/XML audit
  - **100% Cross-Verified** by `plan-architect` directly against source files, `libhermes.so`, Jest assertions, `modern-web-guidance` CLI output, and `/tmp/audit_recents_*.png` captures.

---

# Part 1: Verified Audit Findings

## 1A. Typography & Number Font Fix (`SpaceMono` Removal -> Tabular `Inter`)

Every numeric readout, quota, duration, timer, and date currently switches mid-row between `Inter` (words) and `SpaceMono` (numbers), creating visual dissonance. In addition, `Newsreader` and `WorkSans` are loaded/installed despite zero UI usage.

| Layer | File & Exact Lines | Current Code | Required Replacement |
| :--- | :--- | :--- | :--- |
| **Font Loading** | `App.tsx:11-18, 121-124` | Imports & loads `SpaceMono_400Regular`, `SpaceMono_700Bold`, `Newsreader_500Medium`, `Newsreader_600SemiBold` | Remove imports and `useFonts` entries; keep only `Inter-Regular`, `Inter-Medium`, `Inter-SemiBold`, `Inter-Bold` |
| **Dependencies** | `package.json:15-17` | `@expo-google-fonts/newsreader`, `space-mono`, `work-sans` | Remove unused `@expo-google-fonts/*` packages (or uninstall on build) |
| **Tailwind Map** | `tailwind.config.js:105-114` | `mono`, `mono-regular`, `mono-medium` -> `SpaceMono_400Regular`; `mono-semibold`, `mono-bold` -> `SpaceMono_700Bold`; `serif*` / `editorial*` -> `Newsreader_*` | Map `mono`, `mono-regular`, `mono-medium` -> `["Inter-Medium"]`; `mono-semibold`, `mono-bold` -> `["Inter-SemiBold"]`; remove unused `serif*` / `editorial*` aliases |
| **DonutChart** | `src/components/DonutChart.tsx:361, 417` | Tooltip value (`:361`) and legend value (`:417`) use `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` |
| **HomeScreen** | `src/screens/HomeScreen.tsx:607` | Top-3 duration (`12px`) uses `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` |
| **HomeScreen** | `src/screens/HomeScreen.tsx:684` | Focus timer (`24px`) uses `SpaceMono_400Regular` | `Inter-SemiBold` + `fontVariant: ["tabular-nums"]` |
| **HomeScreen** | `src/screens/HomeScreen.tsx:914` | App limit subtext (`Xh of Yh`, `11.5px`) uses `SpaceMono_400Regular` | `Inter-Regular` + `fontVariant: ["tabular-nums"]` (keeps subtext lighter than `Inter-Medium` title) |
| **HomeScreen** | `src/screens/HomeScreen.tsx:936` | Remaining time (`Xm left`, `11.5px`) uses `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` |
| **HomeScreen** | `src/screens/HomeScreen.tsx:1104, 1135, 1169` | Stepper Hours, `:`, Minutes (`16px`) use `SpaceMono_400Regular` | `Inter-SemiBold` + `fontVariant: ["tabular-nums"]` (moved to shared `AllowanceEditorModal`) |
| **StatsScreen** | `src/screens/StatsScreen.tsx:1116, 1188, 1555, 1627` | Overview & 30-Day app/Other durations (`12px`) use `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` (unified in `AppBreakdownCard`) |
| **AddAppScreen** | `src/screens/AddAppScreen.tsx:314` | Row usage subtext (`Xm today`, `11.5px`) uses `SpaceMono_400Regular` | `Inter-Regular` + `fontVariant: ["tabular-nums"]` |
| **AddAppScreen** | `src/screens/AddAppScreen.tsx:333` | Trailing allowance (`Xh / day`, `11.5px`) uses `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` |
| **AddAppScreen** | `src/screens/AddAppScreen.tsx:663, 761, 784, 821` | Sheet readout (`20px`) & steppers (`16px`) use `SpaceMono_400Regular` | `Inter-SemiBold` + `fontVariant: ["tabular-nums"]` (unified in `AllowanceEditorModal`) |
| **SettingsScreen** | `src/screens/SettingsScreen.tsx:488` | Category subtext (`X of Y today`) uses `SpaceMono_400Regular` | `Inter-Regular` + `fontVariant: ["tabular-nums"]` |
| **SettingsScreen** | `src/screens/SettingsScreen.tsx:506, 824, 871, 919` | Category quota, `"X of 3 active"`, `"X excluded"`, `appVersion` use `SpaceMono_400Regular` | `Inter-Medium` (or `Inter-Regular` when `"Off"` / `"None"`) + `fontVariant: ["tabular-nums"]` |
| **OnboardingScreen** | `src/screens/OnboardingScreen.tsx:186, 206` | Example minutes (`12px`) and `"30m / 30m"` (`11.5px`) use `SpaceMono_400Regular` | `Inter-Medium` + `fontVariant: ["tabular-nums"]` |
| **PDF Export HTML** | `src/services/exportService.ts:208, 277, 302, 364` | `.mono`, `.metric-value`, `.section-note`, `.num-cell` declare `"SF Mono", "Space Mono", ui-monospace, monospace` | Inherit body `Inter` sans-serif stack (`font-family: inherit; font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1;`) |
| **Native Kotlin & XML** | `BlackoutAccessibilityService.kt:53-56`<br>`res/layout/timecell_widget.xml:24, 34, 67` | `nativeFont()` only supports `Regular`/`SemiBold`; dead `timecell_widget.xml` uses `fontFamily="monospace"` | Extend `nativeFont(weight)` for `Regular`/`Medium`/`SemiBold`; delete dead `timecell_widget.xml` & `timecell_widget_info.xml` |
| **Test Updates** | `src/__tests__/exportService.test.ts:80, 120` | Asserts `"SF Mono", "Space Mono", ui-monospace, monospace` | Update to assert `font-variant-numeric: tabular-nums;` and `not.toContain("Space Mono")` |

---

## 1B. Zero-Grey Dark & Warm Light Surface Audit

Every container, card, track, calendar cell, chart bar, native overlay, home-screen widget, and PDF element must strictly use **Pure Dark (`#000000` canvas / `#080808` surface + `#222220` 1px hairline)** or **Warm Light (`#FAF9F5` canvas / `#FFFFFF` surface + `#E6E3DA` 1px hairline)**, with theme accent (`accent` / `accentContainer`) for active states. Zero neutral grey fills (`#F4F2EC`, `#0C0C0B`, `#121211`, `#F2F0E9`, `#EAE7DF`, `#9F9D98`, `#8F8D88`, `#121212`, `rgba(255,255,255,0.03)`, `#E6E3DA` solid bar fills, `#121110`, `#c8c8c8`).

| Layer | File & Exact Lines | Grey Offender Found | Exact Zero-Grey Replacement |
| :--- | :--- | :--- | :--- |
| **Tokens** | `src/theme/tokens.ts:14-15, 186-187, 204, 206, 208, 218, 237, 239` | Dark: `surfaceRaised: "#0C0C0B"`, `surfaceMuted: "#121211"`, `chartNeutral: "#222220"`, `chartSecondary: "#9F9D98"`, `chartTrack: "#222220"`.<br>Light: `surfaceMuted: "#F4F2EC"`, `chartSecondary: "#8F8D88"`, `chartTrack: "#EAE7DF"` | Dark: `surfaceRaised: "#080808"`, `surfaceMuted: "#000000"`, `chartTrack: "#000000"`, `chartSecondary: accentDef.containerDark` (never grey!).<br>Light: `surfaceRaised: "#FFFFFF"`, `surfaceMuted: "#FAF9F5"`, `chartTrack: "#FAF9F5"`, `chartSecondary: accentDef.containerLight`.<br>Keep `chartNeutral` strictly for `1px` hairlines only (`#222220` / `#E6E3DA`) |
| **Tailwind** | `tailwind.config.js:14, 39-40, 82-91` | `"surface-muted": "#F4F2EC"`, `"surface-raised-dark": "#0C0C0B"`, `"surface-muted-dark": "#121211"`, `"chart-secondary"`: `#8F8D88`/`#9F9D98`, `"chart-track"`: `#EAE7DF`/`#222220` | Align to `#FAF9F5` / `#000000` / `#080808` and `#F9EBE7` / `#3B231E` |
| **Card** | `src/components/ui/Card.tsx:22-27` | `variant === "muted"` uses `tokens.surfaceMuted`; `"raised"` uses `tokens.surfaceRaised` | `variant === "muted"` -> `tokens.background`; `"raised"` -> `tokens.surface` |
| **StatusPill** | `src/components/ui/StatusPill.tsx:23` | Initializes `backgroundColor = tokens.surfaceMuted` | Initialize `backgroundColor = "transparent"` |
| **ProgressBar** | `src/components/ui/ProgressBar.tsx:51-56` | Track `height: 3, backgroundColor: tokens.chartTrack` (grey bar) | `height: 4, borderRadius: 2, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle` (2px inner bar) |
| **DonutChart** | `src/components/DonutChart.tsx:206-213` | Base `<Circle stroke={tokens.chartTrack} />` fills grey ring (`#EAE7DF` / `#222220`) | Render base ring stroke in `tokens.surface` (`#080808` / `#FFFFFF`) bounded by `1px` inner (`r - strokeWidth/2`) and outer (`r + strokeWidth/2`) `tokens.borderSubtle` hairline rings (zero grey fill even at 0m!) |
| **HomeScreen** | `src/screens/HomeScreen.tsx:307` | Fallback remainder slice color `tokens.chartTrack` | `palette[topApps.length] || tokens.shades[topApps.length % tokens.shades.length]` |
| **HomeScreen** | `src/screens/HomeScreen.tsx:583-600` | Top-3 bar track `height: 2.5, backgroundColor: tokens.chartTrack` | `height: 4, borderRadius: 2, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`; inner bar `height: "100%", borderRadius: 1` |
| **StatsScreen** | `src/screens/StatsScreen.tsx:955, 970` | Unselected 7-day bars use `tokens.chartSecondary` (`#9F9D98` / `#8F8D88`); rotated text uses `isDark ? "#121212" : "#FFFFFF"` | When `item.totalUsageMs <= 0`: `backgroundColor: tokens.background`, `borderWidth: 1`, `borderColor: tokens.borderSubtle`. When `> 0` & unselected: `backgroundColor: tokens.accentContainer`, `borderWidth: 1`, `borderColor: "${tokens.accent}55"`. Rotated text color: `isSelected ? tokens.onAccent : tokens.onAccentContainer` |
| **StatsScreen** | `src/screens/StatsScreen.tsx:1096, 1169, 1179, 1535, 1608, 1618` | App tracks use `tokens.chartTrack`; `"Other"` bar fill uses `tokens.chartSecondary` | Track: `height: 4, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`. `"Other"` fill: `tokens.shades[2]` |
| **StatsScreen** | `src/screens/StatsScreen.tsx:1327, 1407` | Dark 0-usage calendar cells & legend swatch use `"rgba(255,255,255,0.03)"` (renders `#101010` grey on `#080808` card) | `tokens.background` (`#000000` / `#FAF9F5`) + `borderWidth: 1, borderColor: tokens.borderSubtle` |
| **StatsScreen** | `src/screens/StatsScreen.tsx:1942` | Date picker overlay scrim uses `"rgba(0,0,0,0.7)"` (vs `"rgba(0,0,0,0.6)"` everywhere else) | Standardize to `"rgba(0,0,0,0.6)"` (`AddAppScreen.tsx:603` `bg-black/50` also -> `bg-black/60`) |
| **Onboarding** | `src/screens/OnboardingScreen.tsx:188, 208, 345` | `:188` bar track uses `tokens.chartTrack`; `:208` inline bar instead of `<ProgressBar />`; `:345` inactive pagination dots use `tokens.chartTrack` | `:188` `height: 4, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`; `:208` `<ProgressBar progressPercent={100} />`; `:345` inactive dots `backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle` |
| **PDF HTML** | `src/services/exportService.ts:356, 370, 440` | `:356` `#F2F0E9` row border; `:370` `.bar-track { background: #F2F0E9; }`; `:440` unavailable bar `background: #E6E3DA;` | `:356` `var(--border-subtle)` (`#E6E3DA`); `:370` `background: var(--bg-canvas); border: 1px solid var(--border-subtle);`; `:440` `background: var(--bg-canvas); border: 1px solid var(--border-subtle);` |
| **Native Overlay & Widget** | `BlackoutAccessibilityService.kt`<br>`BlackoutWidgetProvider.kt:70-72`<br>`res/layout/blackout_widget.xml`<br>`res/layout/timecell_widget.xml`<br>`res/values/styles.xml:12`, `colors.xml:4` | `BlackoutWidgetProvider.kt` uses `#000000`/`#FFFFFF` bg without border, `#F5F5F2`/`#202020`, `#B8B8B5`/`#626260` cool grey; `blackout_widget.xml` uses system grey `progress_horizontal` track; `timecell_widget.xml` has `#121110`; `styles.xml:12` has `#c8c8c8`; `colors.xml:4` has `#023c69` | Overlay & Widget strictly use `#000000`/`#080808` (`#222220` border) & `#FAF9F5`/`#FFFFFF` (`#E6E3DA` border), `#F5F4F0`/`#181715` primary, `#A6A49E`/`#5F5D57` secondary; add `widget_bg_dark/light.xml` + `widget_progress_dark/light.xml`; delete `timecell_widget.xml` & `timecell_widget_info.xml`; replace `#c8c8c8` -> `#838079` and `#023c69` -> `#E8A08F` |
| **Test Updates** | `src/__tests__/theme.test.ts:45-64` | Asserts `#F4F2EC`, `#0C0C0B`, `#121211`, `#8F8D88`, `#9F9D98` | Update expectations to `#FAF9F5`, `#080808`, `#000000`, `COLOR_THEMES[theme].containerLight/Dark` |

---

## 1C. Complete UI Spacing, Padding & Type-Hierarchy Inconsistency Table

| Dimension | Current Inconsistencies Found (Exact Files & Lines) | Unified Standard |
| :--- | :--- | :--- |
| **Top Safe-Area Padding** | `NavigationHeader.tsx:28-29` (`AddAppScreen`) uses `insets.top + 20`; `HomeScreen.tsx:332-333`, `StatsScreen.tsx:659-660`, `SettingsScreen.tsx:280-281`, `PermissionsScreen.tsx:27-28` use `+ 14`; `OnboardingScreen.tsx:42-43` uses `+ 12` (Android) / `14` (iOS) | **All 6 screens**: Android `Math.max(insets.top, StatusBar.currentHeight || 0) + 20`; iOS `Math.max(insets.top, 20)` |
| **Horizontal Page Margin** | `OnboardingScreen.tsx:112, 117, 161, 342` uses `24px`; all other 5 screens + `NavigationHeader` + `Modal` use `20px` (`px-5`) | **`20px` (`spacing.pageMargin`) across all 6 screens** |
| **Bottom Scroll Padding** | Tab screens hardcode `88` (`HomeScreen.tsx:366`) vs `100` (`StatsScreen.tsx:706`, `SettingsScreen.tsx:300`) ignoring `insets.bottom`; non-tab screens use `56` (`AddAppScreen:565`), `32` (`PermissionsScreen:155`), `Math.max(insets.bottom, 18)` (`OnboardingScreen:342`) | Tab screens: **`76 + Math.max(insets.bottom, 12)`**; Non-tab scroll screens: **`24 + Math.max(insets.bottom, 16)`** |
| **Screen Headers** | `StatsScreen:670`, `SettingsScreen:287`, `PermissionsScreen:178` = `20px / lh 24 / -0.3`; `OnboardingScreen:122` = `20px / lh 26 / -0.4`; `NavigationHeader:72` = `19px / lh 24 / -0.3` (asserted in `homeRedesign.test.ts:151`); `OnboardingScreen:113-114` logo `size={20}`, text `16px` vs `HomeScreen:347-352` logo `size={18}`, text `17px / lh 22 / -0.2` | Non-home screen titles: **`20px / lh 26 / -0.3 / Inter-SemiBold`**. Brand header (`HomeScreen` & `OnboardingScreen`): **`BlackoutLogo size={18}` + `17px / lh 22 / -0.2 / Inter-SemiBold`**. Back chevron (`NavigationHeader:61` & `PermissionsScreen:171`): **`18px, strokeWidth={1.65}`** |
| **Modal / Sheet Titles** | 4 different sizes: `14.5px` (`StatsScreen:1960`), `15px` (`HomeScreen:1006`, `AddAppScreen:623`), `16px` (`Modal:125`, `SettingsScreen:1129`), `17px` (`SettingsScreen:975`, `StatsScreen:1761`) | **All modal & bottom-sheet titles**: **`16px / lh 22 / Inter-SemiBold`** |
| **Section Headings & Subtext** | Section headings mostly `13px / Inter-Medium` (missing `lineHeight: 18` in `StatsScreen`, `SettingsScreen`, `PermissionsScreen`, `AddAppScreen`); `SettingsScreen:356` `"Color theme"` `11.5px` vs `OnboardingScreen:271` `13px` | Section headings: **`13px / lh 18 / Inter-Medium`** (`textSecondary`). Card sub-heading (`SettingsScreen:356`): **`12px / lh 16 / Inter-Medium`**. Section subtext (`SettingsScreen:433`): **`11.5px / lh 16 / Inter-Regular`** (`textTertiary`) |
| **Row Titles & Row Subtext** | Row titles mix `13.5px` (`HomeScreen`, `AddAppScreen`, `SettingsScreen`, `PermissionsScreen`, `OnboardingScreen`) vs **`13px`** (`HomeScreen:829`, `StatsScreen:1084, 1158, 1524, 1597`, `SettingsScreen:1264`). Subtext strictly smaller (`11.5px` / `12px`), but `StatsScreen` omits `lineHeight` | **Every row title**: **`13.5px / lh 18 / Inter-Medium`** (`textPrimary`). **Every row subtext**: **`11.5px / lh 16 / Inter-Regular`** (`textSecondary`). **Trailing row values/quotas**: **`12px / lh 16 / Inter-Medium`** (`tabular-nums`). Notice `11.5 / 12 < 13.5` everywhere! |
| **Buttons** | Primary/Modal buttons mix `13px` (`Button.tsx:145`, `HomeScreen:1241, 1261`, `SettingsScreen:1070, 1091`, `StatsScreen:1259, 1700`) vs `13.5px` (`OnboardingScreen:367`, `PermissionsScreen:449`, `AddAppScreen:882`, `SettingsScreen:1309`, `StatsScreen:1920`). `PermissionsScreen:294, 412` compact button `minHeight: 30` (`< 32`) | Standard 40dp button: **`height: 40, borderRadius: 8, 13px / lh 18 / Inter-SemiBold`**. Compact inline button (`Start`, `Enable`): **`minHeight: 32, borderRadius: 8, 12px / lh 16 / Inter-SemiBold`** (`hitSlop` >= 8) |
| **Card & Row Padding** | `HomeScreen:559-560` uses `px: 11, py: 9`; `:891` uses `padding: 12`; `StatsScreen` rows use `py: 9, px: 12`, empty/loading `16`/`18`; `SettingsScreen` multi-row cards use `py-2.5 px-3.5` (`10v x 14h`), Feedback card `padding: 12`; `OnboardingScreen:198` `padding: 14`; `InlineNotice:20` `p-2.5` (`10`) | Standard Card: **`padding: 12, borderRadius: 12`**. List row inside grouped Card: **`paddingVertical: 10, paddingHorizontal: 12`** (`py-2.5 px-3`). Inset row divider (with `28dp` icon): **`marginLeft: 50`** (`12 + 28 + 10`) |
| **Radii & Sheets** | `AddAppScreen:348` `+` button `14` (circle) vs `HomeScreen:799, 857` `8`; `AddAppScreen:410, 481, 504` `7` & `:466` `10`; `HomeScreen:1067` & `AddAppScreen:721` stepper box `10`; `StatsScreen:1953` date modal `12`; `AddAppScreen:603`, `SettingsScreen:1112`, `StatsScreen:1723` miss drag handle and/or backdrop dismiss | **Cards/Dropdowns**: `12px`; **Modals/Bottom Sheets**: `14px` (with drag handle + `TouchableWithoutFeedback` backdrop dismiss + `rgba(0,0,0,0.6)` scrim); **Controls/Buttons/Inputs/Chips/Steppers/Action `+`**: `8px`; **Pills/Calendar cells**: `6px` |
| **Icons** | UI icons mix `13px`, `14px`, `15px`, `16px`, `17px` (`BottomNavBar:70`), `18px`; App icons mix `24dp` (`HomeScreen:1003`), `28dp`, `32dp` (`AddAppScreen:616`); checkmarks use `strokeWidth` `1.8`, `2.2`, `2.6` | **All AppIcons**: **`28dp`**. **All standard UI icons** (`Search`, `Download`, `X`, `Trash2`, `ShieldAlert`, `CircleAlert`, `ChevronLeft/Right` nav, `Layers`, `Calendar`, `BottomNavBar`): **`16px`, `strokeWidth={1.65}`**. **Inline micro chevrons/checks/plays**: **`14px`, `strokeWidth={1.65}`** (only `Check` inside 32dp swatch `14px / 2.2`). **Header back chevrons**: **`18px / 1.65`** |
| **Micro-Chart Readability** | `StatsScreen:904-910` Y-axis labels `9.5px`; `:968` rotated bar labels `8.5px` | Y-axis labels: **`10.5px / lh 14 / Inter-Regular / tabular-nums`** (matching X-axis weekday labels `:991`). Rotated bar labels (`barHeightPx >= 48`): **`9.5px / lh 12 / Inter-SemiBold / tabular-nums`** |
| **Punctuation, Copy & Dates** | Mixed trailing periods on single-sentence descriptions (`OnboardingScreen:17-20`, `HomeScreen:212`, `StatsScreen:146, 638`); dev jargon `"zero telemetry"` (`PermissionsScreen:195`); legacy `"Night Watch"` / `"monolith"` (`motivationMessages.json:191, 381, 426`); US date format `"Oct 7, 2026"` in PDF (`exportService.ts:128-146`) vs `"7 Oct 2026"` in UI (`StatsScreen:550`) | Single-line UI subtitles/errors omit trailing period; multi-sentence body copy uses standard punctuation. Replace `"zero telemetry"` -> `"Screen time and limits stay private on your device"`. Remove `"Night Watch"` / `"monolith"` copy in `motivationMessages.json`. Standardize PDF dates via `Intl.DateTimeFormat("en-GB", ...)` to `"7 Oct 2026"` and fix `generateTextReport` `:77` UTC ISO timestamp to local `YYYY-MM-DD HH:mm` |
| **AI Slop / Duplication** | `HomeScreen:1014-1219` & `AddAppScreen:672-864` duplicate ~200 lines of allowance modal; `StatsScreen` duplicates ~170 lines between Overview & 30-Day breakdown; `PermissionsScreen` duplicates `requiredItems`/`optionalItems` JSX (~70 lines) and uses custom `"Enabled"` badge instead of `<StatusPill />`; `OnboardingScreen` duplicates Donut SVG & inline progress bar; `AddAppScreen:194-239` duplicates `inferAppCategory` + dead `GENERAL` branch | Extract `<AllowanceEditorModal>`, `<AppBreakdownCard>`, `renderPermissionCard()` in `PermissionsScreen`, reuse `<StatusPill>`, `<DonutChart interactive={false} />`, `<ProgressBar />`, and rely on `inferAppCategory` in `AddAppScreen` |

---

## 1D. Banking Apps & AddApp Sorting + Package ID Removal

1. **`src/screens/SettingsScreen.tsx` (Banking & Sensitive Apps modal)**:
   - **Delete raw `com.*` package IDs**: Delete lines **1269–1278** (`<Text ...>{item.packageName}</Text>`). Row renders `AppIcon(28dp)` + `item.appName` (`13.5px / lh 18 / Inter-Medium`) + `<Switch>`. Keep `packageName` only as an invisible search fallback (or search `appName` + `packageName`).
   - **Sort toggled-ON excluded apps to top**: Lines **1222–1226** currently pass `installedApps.filter(...)` directly without sorting by `bankingExclusions`. Add `useMemo` `sortedBankingApps`:
     - Build `excludedSet = new Set(bankingExclusions)`
     - Filter by `bankingSearch`
     - Sort via `sortCopy`: excluded (`excludedSet.has(pkg) ? 0 : 1`) first, then `a.appName.localeCompare(b.appName)`
     - Pass `extraData={bankingExclusions}` to `FlatList` (`:1221`).
2. **`src/screens/AddAppScreen.tsx` (Locked -> Tracked -> Remaining Sorting + Clean Rows)**:
   - Currently `trackedMap` (`:249-253`) is declared *after* `filteredApps` (`:184-247`), so `:241-246` ignores tracked/locked status.
   - **Fix**:
     - Move `trackedMap` declaration above `filteredApps` and include `trackedMap` in `filteredApps` `useMemo` dependencies.
     - Simplify category filter (`:193-239`) to `app.category === selectedCategory.toUpperCase()` (since `:125` already runs `inferAppCategory`).
     - Compute tier for each app: `const tier = (pkg: string) => { const t = trackedMap.get(pkg); return !t ? 2 : t.isLocked ? 0 : 1; };` (`0` = Locked, `1` = Tracked/Active, `2` = Remaining).
     - Sort by `tierDiff !== 0 ? tierDiff : sortMode === "usage" ? ((b.usedTodayMs || 0) - (a.usedTodayMs || 0)) || a.appName.localeCompare(b.appName) : a.appName.localeCompare(b.appName)`.
     - Pass `extraData={trackedMap}` to `FlatList`.
     - Remove `opacity: isAlreadyTracked ? 0.6 : 1` (`:293` -> `1`) so locked/tracked rows at the top read cleanly; fix `formatUsage()` (`:278-280`) to omit `0m` on exact hours (`"1h today"` matching `formatAllowance`); change `+` button radius (`:348`) from `14` to `8`.

---

## 1E. Recents / Overlay / Background-Apps Task-Stack Root Cause & Architecture Fix

### Live Reproduction Proof (`10275333B5001336`, Android 14 API 34)
1. Launching locked `com.transsion.calculator` triggered `BlackoutAccessibilityService.enforceBlock()` -> launched `com.blackout.app/.BlockedAppActivity` into a **brand-new task** (`Task #452`, `Displayed +204ms`, with `Window{Splash Screen com.blackout.app}`):
   - `dumpsys activity recents`: `Recent #0 Task #452 BlockedAppActivity`, `Recent #1 Task #431 com.transsion.calculator`, `Recent #3 Task #449 com.blackout.app/.MainActivity`.
2. Pressing `KEYCODE_APP_SWITCH` (Recents) reproduced the exact two-frame bug seen in `/tmp/audit_recents_250ms.png` and `/tmp/audit_recents_850ms.png`:
   - **250ms**: XOS Quickstep (`com.transsion.XOSLauncher/.RecentsActivity`) rendered **`BlockedAppActivity` as a standalone Blackout card** beside `Calculator`.
   - **850ms**: `BlockedAppActivity.onStop()` -> `android:noHistory="true"` destroyed the activity (`Activities=[]`) -> `android:excludeFromRecents="true"` purged the card -> **the Blackout card visibly wiped away mid-Recents and snapped onto unlocked `Calculator` (`Task #431`)**.

### Why `BlockedAppActivity` & Pre-`5eab9a6` Overlays Both Failed
- **Why `BlockedAppActivity` cannot work in Recents**: Service-launched activities require `FLAG_ACTIVITY_NEW_TASK`. With `taskAffinity=""`, Android isolates `BlockedAppActivity` into a separate Blackout task (`t452`) — it can NEVER sit inside `Calculator`'s task (`t431`). With `MainActivity`'s affinity, it hijacks Blackout's own Recents card. With `finishAndRemoveTask()` on pause, Quickstep still snapshots and flashes the Blackout tile before purging it. Furthermore, `SplashScreen` + `+204ms` async Activity launch lets fast app switches expose `BlockedAppActivity` over an unrelated second app.
- **Why pre-`5eab9a6` `TYPE_APPLICATION_OVERLAY` failed**: It omitted `FLAG_NOT_FOCUSABLE` (stealing Back/navigation gestures and freezing touch) and enforced a `5000ms` `overlayShownTime` lock-in (pinning the lock screen over Home and unrelated apps for 5s).

### Exact Target Architecture — Foreground-Bound Non-Focusable `TYPE_ACCESSIBILITY_OVERLAY`
1. **Replace `BlockedAppActivity` launch in `BlackoutAccessibilityService.enforceBlock()` with a fullscreen `WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY` (`ty=2032`) window** (already proven working on `10275333B5001336` via the countdown badge at `BlackoutAccessibilityService.kt:767`):
   - **Visible LayoutParams flags**:
     `FLAG_NOT_FOCUSABLE or FLAG_LAYOUT_IN_SCREEN or FLAG_LAYOUT_NO_LIMITS` (NO `FLAG_NOT_TOUCHABLE` while visible; `layoutInDisplayCutoutMode = LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES` on API 28+ so status/nav/cutout areas are 100% covered in `#000000` Dark / `#FAF9F5` Warm Light).
   - **Hidden LayoutParams flags**:
     `view.visibility = View.GONE` + `FLAG_NOT_FOCUSABLE or FLAG_NOT_TOUCHABLE or FLAG_LAYOUT_IN_SCREEN` (or `removeView` — keeping cached root view toggled via `View.VISIBLE` / `View.GONE` + `updateViewLayout` guarantees `<4ms` synchronous show/hide with zero inflation delay and zero touch leakage).
   - **Zero touch-freeze / gesture-hang**: `FLAG_NOT_FOCUSABLE` lets Back/Edge-Back/Recents gestures (`NavigationBar0`, `TrEdgeBackGestureHandler0`) and Notification Shade (`ty=2040` sits above `ty=2032`) operate normally, while the opaque fullscreen root (`isClickable = true`, `setOnTouchListener { _, _ -> true }`) consumes all touches over the locked app underneath.
2. **Strict Foreground-Binding Invariant (Zero Cross-App Leakage & Zero Recents Phantom Card)**:
   - Zero `overlayShownTime` 5-second lock-in. Maintain `activeOverlayPackage: String?`.
   - Immediately call `hideBlockOverlay()` whenever ANY of these occur:
     - `!powerManager.isInteractive || keyguardManager.isKeyguardLocked`
     - `isLauncherOrHome(pkg)` or `isRecentsEvent(event)` (`event.className` contains `"Recents"` or `"Overview"`, covering both `XOSLauncher/RecentsActivity` and AOSP SystemUI Overview)
     - `pkg == packageName` (`com.blackout.app`)
     - `SecurityHelper.isPackageExcludedFromEnforcement(this, pkg)`
     - Package is no longer blocked (`!isPackageCurrentlyBlocked(pkg)`).
   - Fix `SecurityHelper.getLatestForegroundPackage()` (`:1125-1155`) + `BlackoutAccessibilityService.safetyNetRunnable` (`:143-216`):
     - Replace `minTimestampMs` + `EVENT_ACTIVITY_RESUMED`-only scan with a pure, unit-tested component-aware `resolveActiveForegroundPackage(events, homePackages, imePackages, isInteractive, isKeyguardLocked)` over the recent window (handling `ACTIVITY_RESUMED`, `PAUSED`, `STOPPED`, `DESTROYED`, `SCREEN_NON_INTERACTIVE`, `KEYGUARD_SHOWN`, `DEVICE_SHUTDOWN`).
     - Why critical: When a user swipes up partially into `RecentsActivity` (`XOSLauncher`) and aborts back onto a locked app (`Calculator`), Android emits `ACTIVITY_PAUSED(XOSLauncher)` without emitting a new `ACTIVITY_RESUMED(Calculator)`! Component-aware tracking detects `Calculator`'s activity instance is still active and re-locks immediately.
   - Poll `safetyNetRunnable` at `400ms` while `activeOverlayPackage != null` (else `1000ms`), and check `KeyguardManager.isKeyguardLocked` in addition to `PowerManager.isInteractive`.
   - On `"Close"` button tap: trigger `SecurityHelper.performHaptic(this, "tick")`, set `closingFromHomeUntilMs = elapsedRealtime() + 400L`, call `sendToHome()`, hide immediately once Launcher/another app arrives (and schedule a 400ms check that hides if foreground is no longer the closed locked package) — eliminating even the brief underlying flash during `sendToHome()` transition.
   - **Android 14 Platform Note**: `TaskSnapshot` captures only `BASE_APPLICATION` surfaces within an app's own task (`TYPE_ACCESSIBILITY_OVERLAY` is excluded from Recents thumbnails by Android WindowManagerService). Eliminating `BlockedAppActivity` removes the separate Blackout task & wiping card completely, prevents overlay leakage onto unrelated apps, and covers any reopened locked app in `<16ms`. Keep `canRetrieveWindowContent="false"`, `accessibilityFlags="flagDefault"`, `accessibilityEventTypes="typeWindowStateChanged"`, and ZERO `rootInActiveWindow` (`auditRegression.test.ts:199-228` & banking-app compatibility).
   - Retire `BlockedAppActivity.kt` and remove its `<activity>` declaration from `AndroidManifest.xml:77-85` and `plugins/withBlackoutNativeModule.js:165-188`.

---

## 1F. Phone Reboot / Restart Survival Audit

Cold boot trace on Infinix X6833B: PIN Unlock -> `MainApplication.onCreate()` -> `BlackoutAccessibilityService.onServiceConnected()` / `MidnightResetReceiver.onReceive(BOOT_COMPLETED)` -> `WeeklySummaryReceiver` / `AccessibilityWatchdogWorker` -> later JS `AppContext` hydration.

**7 Concrete Reboot Gaps Found & Exact Fixes**:
1. **Watchdog Alert Silenced for Rest of Day After Reboot (`BlackoutNotificationManager.kt:343`, `AccessibilityWatchdogWorker.kt:42-44`)**:
   - `notification_watchdog_service` (`2026-11-22`) persists in `BlackoutPrefs`. If a watchdog alert was sent earlier that day and the service fails to rebind after reboot, `!deliveredToday("watchdog", "service")` silently drops the alert.
   - **Fix**: Clear `notification_watchdog_service` in `BlackoutAccessibilityService.onServiceConnected()` AND on `BOOT_COMPLETED`/`USER_UNLOCKED` (or use a 30-minute cooldown timestamp instead of a full-day suppression) so a post-reboot dead/unbound service ALWAYS alerts.
2. **Midnight Reset Notification Race on Overnight Reboot (`MainApplication.kt:50` vs `MidnightResetReceiver.kt:29, 37-42`)**:
   - `MainApplication.onCreate()` runs *before* `BOOT_COMPLETED` and discards `ensureDailyResetIfNeeded()`, setting `last_reset_date = today`. Then `MidnightResetReceiver` sees `didReset == false` and skips `sendMidnightResetNotification()`, and `:38-40` counted total tracked apps rather than unlocked apps.
   - **Fix**: Store `pending_midnight_reset_date` + `pending_midnight_reset_count` (count of apps where `isLocked == true` before reset) inside `SecurityHelper.resetMidnightLocks()`; consume it in `MidnightResetReceiver` on boot (`!deliveredToday("reset", "daily")`) so overnight-reboot reset notifications fire accurately once.
3. **Missing Boot, Clock, & Alarm Broadcast Actions + Slow Post-Boot Watchdog (`AndroidManifest.xml:52-65`, `plugins/withBlackoutNativeModule.js:121-163`)**:
   - Missing `android.intent.action.USER_UNLOCKED`, `android.intent.action.TIME_SET`, `android.intent.action.TIMEZONE_CHANGED`, and `android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` (keep out of `directBootAware` because `BlackoutPrefs` & `WorkManager` live in Credential-Encrypted storage unlocked at `USER_UNLOCKED`).
   - `AccessibilityWatchdogWorker` runs every 15m (`ExistingPeriodicWorkPolicy.KEEP`), leaving up to 15m blind post-reboot.
   - **Fix**: Register the missing actions on `MidnightResetReceiver` & `WeeklySummaryReceiver` (and sync `plugins/withBlackoutNativeModule.js`), ignore notification dispatch on `TIME_SET`/`TIMEZONE_CHANGED`/`SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` (reschedule alarms + check daily reset + update widgets/status), and add `AccessibilityWatchdogWorker.schedulePostBootCheck(context)` (`OneTimeWorkRequest` with 20s initial delay triggered on `BOOT_COMPLETED`/`USER_UNLOCKED`).
4. **Android 14 Dismissed Ongoing Status Notification (`9005`) Proof & Fix**:
   - Live `dumpsys` showed `BlackoutAccessibilityService` `isForeground=true foregroundId=9005` while `dumpsys notification` had **zero** active `9005` record (Android 14 lets users swipe away FGS notifications, and `startForeground` when already foreground does not re-post).
   - **Fix**: In `BlackoutAccessibilityService.promoteToForegroundIfAllowed()` and `AccessibilityWatchdogWorker.doWork()`, check `NotificationManager.activeNotifications.any { it.id == STATUS_BAR_NOTIFICATION_ID }` (API 23+); if `notif_status_enabled == true` and ID `9005` is missing, invoke `BlackoutNotificationManager.updateStatusBarNotification(context, true, summary)` after `startForeground`.
5. **Focus Session Expiration Leaves Stale Notification/Widget/Tile (`SecurityHelper.kt:1463-1475`, `BlackoutAccessibilityService.kt:420`)**:
   - No alarm/worker fires at `focus_session_until`, so after Focus ends (including across reboot), notification (`"Focus session active"`), widget (`"Focus"`), and QS Tile stay stale until the 15m watchdog or app open. Also `enforceBlock` (`:420`) never notified for `CATEGORY_LIMIT` / `FOCUS_SESSION`.
   - **Fix**: Add `ACTION_FOCUS_END` to `MidnightResetReceiver` and schedule an `AlarmManager` wakeup (`requestCode = 1003`) at `focus_session_until` in `SecurityHelper.startFocusSession()` (and restore it in `MidnightResetReceiver` on boot / `MainApplication.onCreate()` if `isFocusSessionActive()`), refreshing status notification, widget, and accessibility overlay immediately on expiration! Also trigger `BlackoutNotificationManager.sendLockoutNotification` cleanly for `CATEGORY_LIMIT` (optional/deduped by category).
6. **UsageStats Keyguard Startup & KeyStore Early-Boot Fallback (`SecurityHelper.kt:954-959, 740, 1224`)**:
   - `EVENT_DEVICE_STARTUP` (`:958`) sets `isKeyguardActive = false` even though cold boot starts locked on Keyguard. Fix: `isKeyguardActive = true` on `EVENT_DEVICE_STARTUP` (note: unlocked phones without keyguard emit `ACTIVITY_RESUMED`, wait — verify unit tests! If `EVENT_DEVICE_STARTUP` sets `isKeyguardActive = true`, and a phone has "Swipe/None" lockscreen, does Android emit `KEYGUARD_HIDDEN`? On Android 10+ with `None` screen lock, `KEYGUARD_HIDDEN` may not emit after `DEVICE_STARTUP`! Better safe rule: keep `isKeyguardActive = true` on `DEVICE_STARTUP` ONLY until `KEYGUARD_HIDDEN` OR wait — on `KeyguardManager.isKeyguardLocked` for live trailing sessions, `liveInteractive` already checks `!(km?.isKeyguardLocked ?: false)` at `:1069`! What if `DEVICE_STARTUP` sets `isKeyguardActive = false` vs `true`? Wait: if a phone sits at PIN screen for 10 minutes after reboot, `ACTIVITY_RESUMED` is NOT emitted for user apps (only `SystemUI` Keyguard, which is ignored!). So `countingStart` is empty during PIN screen anyway! Setting `isKeyguardActive = true` on `EVENT_DEVICE_STARTUP` can zero out an unlocked-"None" device's first session if `KEYGUARD_HIDDEN` doesn't fire, whereas keeping `isKeyguardActive` reset when `KEYGUARD_HIDDEN` OR checking `liveInteractive = (pm?.isInteractive ?: true) && !(km?.isKeyguardLocked ?: false)` at `:1069` already protects live trailing sessions! Let's document this carefully and ensure `EVENT_DEVICE_SHUTDOWN` sets `isKeyguardActive = true` (already done at `:945`) while `hasActiveLocks` (`:740`) and `unlockPackage` (`:1224`) fall back from `getPreferences(context)` to `getAppPrefs(context)` when `KEY_LOCKED_APPS_JSON` is missing!).
7. **Post-Reboot Accessibility Binding Check (`BlackoutModule.kt:155-179`)**:
   - Slow XOS boot binding (>800ms) can return `false` while `isEnabledInSettings` is `true` and the service is mid-bind. Extend bind polling gracefully to `1500ms` (15 × 100ms) when `isEnabledInSettings == true` (while STILL returning `false` if unbound/crashed after 1500ms so `Crashed services` is never masked!), AND emit `onAccessibilityStateChanged` from `BlackoutAccessibilityService.onServiceConnected()` / `onDestroy()` via `RCTDeviceEventEmitter` if ReactContext is active so `AppContext` updates immediately.

---

## 1G. `/modern-web-guidance` & React Native / Hermes Modernization

1. **`modern-web-guidance legacy-scan` + Hermes `0.12.0` Runtime Guard**:
   - `npx -y modern-web-guidance@latest legacy-scan src --json` reported **3** `js/copying-array-methods` findings (`StatsScreen.tsx:177`, `StatsScreen.tsx:231`, `motivationEngine.ts:133`), plus `nativeBridge.ts:188` mutates native array in-place via `apps.sort(...)`.
   - **Verified `libhermes.so` Symbols**: Inspection of compiled `android/app/build/intermediates/merged_native_libs/debug/mergeDebugNativeLibs/out/lib/arm64-v8a/libhermes.so` proves **`Array.prototype.toSorted`, `Object.groupBy`, `Map.groupBy`, `structuredClone`, and `Temporal` DO NOT EXIST in Hermes `0.12.0`** (only `findLast`, `findLastIndex`, `toReversed`, `toSpliced`, `with` exist). Calling `.toSorted()` directly crashes on Android!
   - **Safe Upgrade**: Create `src/utils/sort.ts` with `export const sortCopy = <T>(items: readonly T[], compareFn: (a: T, b: T) => number): T[] => typeof (items as any).toSorted === "function" ? (items as any).toSorted(compareFn) : [...items].sort(compareFn);` and apply it at `StatsScreen.tsx:177, 231`, `motivationEngine.ts:133`, `nativeBridge.ts:188`, `AddAppScreen.tsx`, `SettingsScreen.tsx`, and `HomeScreen.tsx`.
2. **React Native Runtime & Lifecycle Bugs**:
   - **`src/context/AppContext.tsx:2, 202-216`**: `new NativeEventEmitter()` (0 args) triggers RN `NativeEventEmitter` warning because `MainActivity.kt:73-74` emits via `RCTDeviceEventEmitter`. Replace with `DeviceEventEmitter.addListener("onSystemThemeChanged", ...)`.
   - **`src/context/AppContext.tsx:501`**: `JSON.stringify(previous) === JSON.stringify(updatedApps)` runs every 3s over base64 icons. Replace with a lightweight `areTrackedAppsEqual(a, b)` field comparator.
   - **`src/context/AppContext.tsx:416, 466, 658-690`**: Mount `init` uses stale `sysScheme` closure before `await` (fix via `sysSchemeRef` or `Appearance.getColorScheme()` fallback); `syncStreak` (`:658`) reads `streakRecord` outside deps without an `active` guard; `:679` depends on whole `settings` object instead of `settings.lastCelebratedMilestone`.
   - **`src/utils/useReducedMotion.ts:5` + `src/components/AnimatedScreen.tsx:15-24`**: `useReducedMotion` initializes `true`, causing `AnimatedScreen` to snap to `opacity: 1` without setting `hasPlayedRef.current = true`, then flash `1 -> 0 -> 1` milliseconds later when `isReduceMotionEnabled()` resolves `false`! Initialize `useReducedMotion` cleanly (`null` pending -> `false` or track `isResolved` / set `hasPlayedRef.current = true` once mounted).
   - **Async Unmount Guards, Redundant Polls & Splash Timer**:
     - `App.tsx:66-71`: Clear fallback `setTimeout` immediately when `isInitialized` becomes `true`.
     - `PermissionsScreen.tsx:19-23` (`isMounted` guard) & `:39-43` (remove redundant 2.5s poll or defer to `AppContext` + `AppState` active listener).
     - `AddAppScreen.tsx:99-118` & `SettingsScreen.tsx:186-204`: Add request-id / `isMountedRef` guard so stale `getInstalledAppsResult` responses never update unmounted/closed state.
     - `HomeScreen.tsx:137-149` & `AddAppScreen.tsx:79-97`: Add `.stopAnimation()` + `reduceMotion` check on stepper bump (unified in `AllowanceEditorModal`).
     - `HomeScreen.tsx:107-109, 252-254` & `StatsScreen.tsx:151-153`: Remove redundant mount fetches when `AppContext` already hydrates and exposes live state (or keep lightweight refresh on explicit pull/focus without duplicate concurrent storms).
3. **`exportService.ts` Modern HTML/CSS Upgrades (`modern-web-guidance`: `css`, `html`, `responsive-table`, `color`)**:
   - Declare `<meta name="color-scheme" content="light" />` and `:root { color-scheme: light; --bg-page: #FFFFFF; --bg-canvas: #FAF9F5; --text-primary: #181715; --text-secondary: #5F5D57; --text-tertiary: #838079; --border-subtle: #E6E3DA; --accent: ${safeAccentHex}; }` instead of hardcoded hex repetition (`css` guide).
   - Remove global `* { margin: 0; padding: 0; }` wildcard (`css` guide "No global resets"): keep `*, *::before, *::after { box-sizing: border-box; }` and scope `body, h1, h2, p, table, th, td { margin: 0; padding: 0; }`.
   - Use semantic HTML5 landmarks (`<header class="masthead">`, `<main>`, `<section aria-labelledby="...">`, `<footer class="footer">`, `<time datetime="...">`), semantic `<caption>` + `<th scope="col">` on both tables (`html` & `responsive-table` guides).
   - Add `@media print` pagination hygiene (`thead { display: table-header-group; }`, `tr, .masthead, .metrics-strip, .chart-area { break-inside: avoid; }`, `.section-header { break-after: avoid; }`).
   - Replace `toLocaleDateString("en-US", ...)` (`:128-146`) with explicit `Intl.DateTimeFormat("en-GB", ...)` (`7 Oct 2026` consistency), fix `generateTextReport` `:77` UTC `toISOString()` timestamp to local `YYYY-MM-DD HH:mm`, and update default `accentHex` (`:125, :551, :573`) from `#EDB075` to Coral `#E8A08F`.

---

# Part 2: Exact Unified Design Spec

## 2.1 Color Tokens (Pure Dark & Warm Light — Zero Grey Surfaces)

| Token | Dark Mode | Light Mode | Usage Rule |
| :--- | :--- | :--- | :--- |
| `background` | `#000000` | `#FAF9F5` | Screen canvas, nested inset boxes/steppers, empty tracks, 0-usage calendar cells |
| `surface` | `#080808` | `#FFFFFF` | Cards, grouped lists, bottom sheets, dialogs, inactive chips/dropdowns, widget background |
| `surfaceRaised` | `#080808` | `#FFFFFF` | Unified with `surface` (no `#0C0C0B` grey) |
| `surfaceMuted` | `#000000` | `#FAF9F5` | Unified with `background` + `1px` `borderSubtle` (no `#121211` / `#F4F2EC` grey) |
| `textPrimary` | `#F5F4F0` | `#181715` | Screen titles, hero metrics, row titles, modal titles, widget primary |
| `textSecondary` | `#A6A49E` | `#5F5D57` | Section headings, row subtext, inactive controls, widget secondary |
| `textTertiary` | `#787670` | `#838079` | Section subtext, muted captions, inactive bottom-nav icons, hint text |
| `borderSubtle` | `#222220` | `#E6E3DA` | `1px` card borders, row dividers, empty track outlines, widget outline (`1dp`) |
| `borderControl` | `#6E6C66` | `#838079` | Unchecked switch outline, unselected color swatch ring |
| `chartNeutral` | `#222220` | `#E6E3DA` | Hairline divider only (never solid fill) |
| `chartTrack` | `#000000` | `#FAF9F5` | Used strictly inside `1px` `borderSubtle` tracks (never `#222220`/`#EAE7DF` grey fill) |
| `chartSecondary` | `accentDef.containerDark` | `accentDef.containerLight` | Active-theme container tint (no `#9F9D98`/`#8F8D88` grey) |
| `accent` / `onAccent` | `COLOR_THEMES[t].accentFill` / `onAccentText` | Same | Primary CTAs, active bars, switches, active presets |
| `accentContainer` / `onAccentContainer` | `COLOR_THEMES[t].containerDark` / `onContainerDark` | `containerLight` / `onContainerLight` | Selected tab/row/chip fill, unselected bar tint (`+ 1px accent/33%`), bottom nav active pill |
| `danger` / `warning` / `success` | `#F0A6AF` / `#DBC48E` / `#A2CFB3` | `#A43C46` / `#785A21` / `#35694F` | Semantic alerts & `StatusPill` variants (`*Container` pairs unchanged) |

## 2.2 Unified Type Scale (`Inter` Only, Tabular Numerals via `fontVariant: ["tabular-nums"]`)

> **Strict Hierarchy Guarantee**: Every subtext/meta/value label (`10.5px`–`12px`) is strictly smaller and muted compared to its parent row title (`13.5px`), section heading (`13px`), modal title (`16px`), or screen title (`20px`). Zero `SpaceMono` or `Newsreader` anywhere.

| Role | Size / Line-Height | Font Family | Tracking / Features | Color | Where Used |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `heroUsage` | `32px / 36px` | `Inter-SemiBold` | `-0.6`, `tabular-nums` | `textPrimary` | `HomeScreen` hero metric |
| `majorMetric` | `28px / 34px` | `Inter-SemiBold` | `-0.5`, `tabular-nums` | `textPrimary` | `StatsScreen` 30-day metric, `Onboarding` example metric |
| `summaryMetric` | `24px / 28px` | `Inter-SemiBold` | `-0.5`, `tabular-nums` | `textPrimary` / `accent` | `StatsScreen` Overview 2-col metrics, `HomeScreen` active focus timer |
| `screenTitle` | `20px / 26px` | `Inter-SemiBold` | `-0.3` | `textPrimary` | `Stats`, `Settings`, `Permissions`, `NavigationHeader`, `Onboarding` slide titles |
| `brandTitle` | `17px / 22px` | `Inter-SemiBold` | `-0.2` | `textPrimary` | `HomeScreen` & `OnboardingScreen` `"Blackout"` header lockup (with `BlackoutLogo size={18}`) |
| `modalTitle` | `16px / 22px` | `Inter-SemiBold` | `0` | `textPrimary` | `Modal.tsx`, Edit/Add Allowance, Category Editor, Banking Modal, Export Sheet, Date Picker |
| `stepperDigit` | `16px / 22px` | `Inter-SemiBold` | `tabular-nums` | `textPrimary` | Stepper Hours, `:`, Minutes |
| `rowTitle` | `13.5px / 18px` | `Inter-Medium` | `0` | `textPrimary` | Every app row, setting row, permission card, empty-state title, `"Other"`, Onboarding row |
| `sectionHeading` | `13px / 18px` | `Inter-Medium` | `0` | `textSecondary` | All section headers (`App activity`, `Focus session`, `Appearance`, etc.) |
| `body` | `13px / 19px` | `Inter-Regular` | `0` | `textSecondary` | Modal body copy, search input text, onboarding slide copy |
| `button` | `13px / 18px` | `Inter-SemiBold` | `0` | `onAccent` / `textPrimary` | All 40dp primary/secondary/danger buttons & sheet CTAs |
| `compactButton` | `12px / 16px` | `Inter-SemiBold` | `0` | `onAccent` / `textPrimary` | Inline 32dp actions (`Start`, `Enable`), `"Show remaining apps"`, preset chips |
| `rowValue` | `12px / 16px` | `Inter-Medium` | `tabular-nums` | `textPrimary` / `accentInk` / `textSecondary` | Trailing durations, quotas (`Off` uses `Inter-Regular`), `"X of 3 active"`, card sub-label `"Color theme"`, `"View more apps"` |
| `subtext` | `11.5px / 16px` | `Inter-Regular` | `tabular-nums` (if numeric) | `textSecondary` / `textTertiary` | Row subtitles (`Xm of Ym`, `Xm today`, Settings/Permission subtitles), section subtext, modal helper |
| `axisAndNav` | `10.5px / 14px` | `Inter-Medium` / `Inter-SemiBold` | `tabular-nums` | `textSecondary` / `accentInk` | `StatusPill`, `BottomNavBar` labels, 7-day X/Y axis labels, stepper unit labels (`Hours`/`Minutes`) |
| `nativeOverlayTitle` / `Meta` | `18sp` / `12.5sp` | `Inter-SemiBold` / `Inter-Regular` | `tnum` on meta | `#F5F4F0`/`#181715` & `#A6A49E`/`#5F5D57` | `BlackoutAccessibilityService` fullscreen overlay (`Close` button `13sp Inter-SemiBold`) |

## 2.3 Unified Layout, Spacing, Radii & Icon Constants

- **Page Horizontal Margin**: `20px` (`px-5`) across all 6 screens, `NavigationHeader`, and `Modal`.
- **Top Safe-Area Padding**: Android `Math.max(insets.top, StatusBar.currentHeight || 0) + 20`; iOS `Math.max(insets.top, 20)`.
- **Bottom Scroll Padding**: Tab screens (`Home`, `Stats`, `Settings`) = `76 + Math.max(insets.bottom, 12)`; Non-tab scroll screens (`AddApp`, `Permissions`, `Onboarding`) = `24 + Math.max(insets.bottom, 16)`.
- **Card / List Padding**: Cards = `padding: 12`; List rows inside grouped cards = `paddingVertical: 10, paddingHorizontal: 12` (`py-2.5 px-3`); Inset divider (beside `28dp` icon) = `marginLeft: 50`.
- **Bottom Sheet Padding**: `paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 18)` with centered `32 x 3.5` drag handle + `TouchableWithoutFeedback` backdrop dismiss over `rgba(0,0,0,0.6)` scrim.
- **Radii**: `14px` modals & bottom sheets (`borderTopLeftRadius`/`borderTopRightRadius`); `12px` cards & dropdown menus; `8px` buttons, inputs, segmented controls, chips, `+` action buttons, stepper boxes; `6px` `StatusPill` & 30-day calendar cells; `2px` (`height: 4`) bordered progress tracks.
- **Icons**: App icons = `28dp` (`borderRadius: 7`); Primary UI icons (`Navigation` tabs, rows, Search, Download, X, Trash2, ShieldAlert, CircleAlert, Calendar, ChevronLeft/Right date nav, Layers) = `16px, strokeWidth={1.65}`; Header back chevrons = `18px, strokeWidth={1.65}`; Inline micro chevrons/checks/plays = `14px, strokeWidth={1.65}` (`Check` in 32dp color swatch = `14px, strokeWidth={2.2}`).

---

# Part 3: File-by-File Implementation Blueprint

## 3.1 Foundation, Theme, Utils & Context (`src/`)

1. **`package.json`** (`:15-17`):
   - Remove unused `@expo-google-fonts/newsreader`, `@expo-google-fonts/space-mono`, `@expo-google-fonts/work-sans` (run `npm uninstall` or remove from `dependencies` and refresh lockfile).
2. **`App.tsx`**:
   - `:11-18, 121-124`: Remove `SpaceMono_*` and `Newsreader_*` imports & `useFonts` entries.
   - `:66-71`: Clear fallback splash `setTimeout` immediately inside `:58-63` when `isInitialized` becomes `true` (store timer ref or clear inside combined `useEffect`).
3. **`tailwind.config.js`**:
   - `:14` `"surface-muted": "#FAF9F5"`, `:39` `"surface-raised-dark": "#080808"`, `:40` `"surface-muted-dark": "#000000"`.
   - `:82-91`: `"chart-secondary": "#F9EBE7"`, `"chart-secondary-dark": "#3B231E"`, `"chart-track": "#FAF9F5"`, `"chart-track-dark": "#000000"`.
   - `:105-114`: Map `mono`, `mono-regular`, `mono-medium` -> `["Inter-Medium"]`; `mono-semibold`, `mono-bold` -> `["Inter-SemiBold"]`; remove `serif*` & `editorial*` entries.
4. **`src/theme/tokens.ts`**:
   - `:14-15`: Update JSDoc to reflect zero-grey neutrals (`#FAF9F5`/`#FFFFFF` light, `#000000`/`#080808` dark).
   - `:186-187`: Dark `surfaceRaised: "#080808"`, `surfaceMuted: "#000000"`.
   - `:206, 208`: Dark `chartSecondary: accentDef.containerDark`, `chartTrack: "#000000"`.
   - `:218, 237, 239`: Light `surfaceMuted: "#FAF9F5"`, `chartSecondary: accentDef.containerLight`, `chartTrack: "#FAF9F5"`.
   - `:258-325`: Expand `typography` scale with `brandTitle` (`17/22 Inter-SemiBold`), `modalTitle` (`16/22 Inter-SemiBold`), `rowTitle` (`13.5/18 Inter-Medium`), `rowValue` (`12/16 Inter-Medium`), `subtext` (`11.5/16 Inter-Regular`), `axisLabel` (`10.5/14 Inter-Medium`), and update `appName` (`13.5/18`), `sectionHeading` (`13/18`), `screenTitle` (`20/26`).
5. **`src/utils/sort.ts`** *(NEW)*:
   - Export `sortCopy<T>(items: readonly T[], compareFn: (a: T, b: T) => number): T[]` using native `toSorted` when available and `[...items].sort(compareFn)` fallback for Hermes `0.12.0`.
6. **`src/utils/useReducedMotion.ts`** (`:4-13`):
   - Replace `useState(true)` with `useState(false)` (safe non-flicker default while `AccessibilityInfo.isReduceMotionEnabled()` resolves asynchronously) and guard `subscription?.remove?.()`.
7. **`src/services/nativeBridge.ts`** (`:188`):
   - Replace `const sorted = apps.sort(...)` with `const sorted = sortCopy(apps, (a, b) => a.appName.localeCompare(b.appName));` (prevents mutating bridge payload).
8. **`src/services/motivationEngine.ts`** (`:133`):
   - Replace `[...trackedApps].sort(...)` with `sortCopy(trackedApps, (a, b) => b.usedTodayMs - a.usedTodayMs)[0]`.
9. **`src/data/motivationMessages.json`** (`:191, 381, 426`):
   - `:191`: Replace `"The monolith holds. No exceptions, no regrets."` -> `"The boundary holds. No exceptions, no regrets."`
   - `:381, 426`: Replace `"Night Watch active..."` / `"Night Watch stands sentinel..."` -> `"Quiet hours active. Let the screen rest."` / `"Evening stillness restores your focus."`
10. **`src/context/AppContext.tsx`**:
    - `:2, 202-216`: Replace `NativeEventEmitter` import & `new NativeEventEmitter()` with `DeviceEventEmitter.addListener("onSystemThemeChanged", ...)`.
    - `:108, 416`: Add `sysSchemeRef` so `init()` uses live `sysSchemeRef.current` instead of mount-time closure.
    - `:455-459`: Remove duplicate permission polling conflict by letting `AppContext` run the single foreground poll (10s) and immediately trigger on `onAccessibilityStateChanged` native event when available.
    - `:501`: Replace `JSON.stringify(previous) === JSON.stringify(updatedApps)` with a fast `areTrackedAppsEqual(previous, updatedApps)` helper comparing length and scalar fields (`packageName`, `dailyLimitMs`, `weekendLimitMs`, `usedTodayMs`, `isLocked`, `scheduleType`, `lockDate`, `lockExpirationTimestamp`, `category`, `iconUri`) without stringifying base64 icons.
    - `:658-677`: Add `let active = true` cleanup + read `StorageService.getFocusStreakRecord()` cleanly without stale `streakRecord` closure.
    - `:679-690`: Narrow dependency array from `[activeStreak, streakRecord, settings]` to `[activeStreak, streakRecord, settings.lastCelebratedMilestone, mutateSettings]`.
11. **`src/services/exportService.ts`**:
    - `:77`: Replace `now.toISOString().replace("T", " ").substring(0, 16)` with local `formatLocalDateTime(now)` (`YYYY-MM-DD HH:mm`).
    - `:125, 551, 573`: Change default `accentHex` from `"#EDB075"` to `"#E8A08F"` (Coral default) and validate hex via `/^#[0-9a-fA-F]{6}$/`.
    - `:128-146`: Format dates with explicit `Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })` -> `"7 Oct 2026"` matching UI (`generateRangePdfHtml` subtitle & footer).
    - `:178`: Use `sortCopy(Array.from(appMap.values()), (a, b) => b.usedMs - a.usedMs)`.
    - `:185-210, 356, 370, 440`: Add `<meta name="color-scheme" content="light" />`, `:root` CSS custom properties, replace `* { margin: 0; padding: 0; }` with `*, *::before, *::after { box-sizing: border-box; }` + scoped margin/padding reset, replace `#F2F0E9`/`#E6E3DA` bar tracks with `background: var(--bg-canvas); border: 1px solid var(--border-subtle);`, remove `"SF Mono", "Space Mono", ui-monospace, monospace`, add `@media print` `thead { display: table-header-group; }`, `tr, .masthead, .metrics-strip, .chart-area { break-inside: avoid; }`, `.section-header { break-after: avoid; }`.
    - `:395-526`: Upgrade to semantic `<header class="masthead">`, `<main>`, `<section>`, `<footer class="footer">`, `<time datetime="...">`, `<caption class="sr-only">`, and `<th scope="col">`.

## 3.2 Shared Components (`src/components/`)

1. **`src/components/AnimatedScreen.tsx`** (`:15-45`):
   - With `useReducedMotion` starting `false` and checking `hasPlayedRef.current` before playing, mount animation plays smoothly once with zero `1 -> 0 -> 1` opacity flash.
2. **`src/components/ui/Card.tsx`** (`:22-27`):
   - Replace `tokens.surfaceMuted` / `tokens.surfaceRaised` with `tokens.background` (`variant === "muted"`) and `tokens.surface` (`"default"` / `"raised"`).
3. **`src/components/ui/StatusPill.tsx`** (`:23`):
   - Change initial `let backgroundColor = "transparent"`.
4. **`src/components/ui/ProgressBar.tsx`** (`:50-68`):
   - Change track to `height: 4, borderRadius: 2, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle, overflow: "hidden"`; inner bar `borderRadius: 1`.
5. **`src/components/ui/InlineNotice.tsx`** (`:20-26`):
   - Unify `p-3` (`12px`) padding and `size={16}` icons (`CircleAlert`, `RotateCcw`).
6. **`src/components/NavigationHeader.tsx`** (`:61, 72-75`):
   - `:61`: `ChevronLeft size={18} strokeWidth={1.65}`.
   - `:72-73`: `fontSize: 20, lineHeight: 26, letterSpacing: -0.3` (matching all screens).
7. **`src/components/BottomNavBar.tsx`** (`:70, 77-78`):
   - `:70`: `IconComponent size={16} strokeWidth={1.65}`.
   - `:77-78`: `fontSize: 10.5, lineHeight: 14`.
8. **`src/components/DonutChart.tsx`**:
   - `:42`: Default `strokeWidth = 14`.
   - `:206-213`: Replace grey `<Circle stroke={tokens.chartTrack} />` with `<Circle stroke={tokens.surface} strokeWidth={strokeWidth} />` + two `1px` `tokens.borderSubtle` hairline rings at `r = radius - strokeWidth / 2` and `r = radius + strokeWidth / 2`.
   - `:361, 417`: Replace `SpaceMono_400Regular` with `Inter-Medium` + `fontVariant: ["tabular-nums"]`; tooltip title `11.5px / 15` (`:348`), value `11px / 14` (`:359`).
9. **`src/components/ui/AllowanceEditorModal.tsx`** *(NEW)*:
   - Unifies the duplicated allowance editor modals (`HomeScreen.tsx:981-1271` & `AddAppScreen.tsx:597-888`) into one clean bottom-sheet `Modal`:
     - `rgba(0,0,0,0.6)` scrim with `TouchableWithoutFeedback` backdrop light-dismiss + centered `32 x 3.5` drag handle
     - `AppIcon` **`28dp`**, title **`16px / lh 22 / Inter-SemiBold`**, subtitle `"Set daily allowance"` (`12px / lh 16 / Inter-Regular`), `X` (`16px / 1.65`)
     - Summary readout (`20px / lh 26 / Inter-SemiBold / tabular-nums` inside `accentContainer`)
     - Presets (`5m`, `15m`, `30m`, `1h`, `2h`) with `8px` radius, `12px / lh 16` labels
     - Stepper container `backgroundColor: tokens.background, borderColor: tokens.borderSubtle, borderRadius: 8`, `"Hours"` / `"Minutes"` (`10.5px / lh 14`), `36x36` `8px`-radius buttons, `16px / lh 22 / Inter-SemiBold / tabular-nums` digits, `.stopAnimation()` + `useReducedMotion()` on bump animation
     - `SlidingSegmentedControl` (`Everyday`, `Weekdays`, `Weekends`, `height: 34, borderRadius: 8`)
     - Footer actions (`40dp` height, `8px` radius, `13px / lh 18 / Inter-SemiBold` button labels).
10. **`src/components/AppBreakdownCard.tsx`** *(NEW)*:
    - Unifies the duplicated Overview & Last-30-Days app breakdown cards in `StatsScreen`:
      - Loading (`p-4`) & Empty (`p-4`, `"No app usage recorded for this date"`, `12px / lh 17`)
      - Populated rows: `py-2.5 px-3` (`10v x 12h`), `AppIcon` `28dp` + `10dp` gap, app title `13.5px / lh 18 / Inter-Medium`, progress track `height: 4, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`, `"Other"` fill `tokens.shades[2]` & `Layers` `size={16}`, duration `12px / lh 16 / Inter-Medium / tabular-nums`, inset `marginLeft: 50` hairline dividers, expand toggle (`12px / lh 16 / Inter-SemiBold` + `ChevronUp`/`ChevronDown` `size={14}`).

## 3.3 Screens (`src/screens/`)

1. **`src/screens/OnboardingScreen.tsx`**:
   - `:41-43`: Top padding `+ 20` (Android) / `Math.max(insets.top, 20)` (iOS).
   - `:112-115`: `paddingHorizontal: 20`; `BlackoutLogo size={18}`; `"Blackout"` `fontSize: 17, lineHeight: 22, letterSpacing: -0.2`.
   - `:117, 161, 342`: `paddingHorizontal: 20`; bottom padding `Math.max(insets.bottom, 16) + 8`.
   - `:17-20, 127`: Remove trailing periods on single-sentence slide captions; `letterSpacing: -0.3`.
   - `:171-175`: Replace duplicate SVG with `<DonutChart size={116} strokeWidth={14} totalMs={138 * 60000} slices={...} tokens={tokens} showCenterText={false} showLegend={false} interactive={false} />`.
   - `:186, 188, 206, 208`: `SpaceMono_400Regular` -> `Inter-Medium`; track `:188` `height: 4, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`; `:198` `padding: 12`; `:208` `<ProgressBar progressPercent={100} />`.
   - `:345`: Inactive dots `backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`.
   - `:367`: CTA `fontSize: 13, lineHeight: 18`.
2. **`src/screens/PermissionsScreen.tsx`**:
   - `:19-23`: Add `let active = true` guard on `isOnboardingCompleted()`.
   - `:25-28, 155`: Top padding `+ 20`; bottom padding `24 + Math.max(insets.bottom, 16)`.
   - `:39-43`: Remove redundant `2500ms` timer (rely on `AppState` active listener + `AppContext` 10s poll).
   - `:169-171`: Match `NavigationHeader` back button (`w-8 h-8 -ml-1 mr-2`, `ChevronLeft size={18} strokeWidth={1.65}`).
   - `:178-179, 195, 206, 322`: Title `lineHeight: 26`; subtitle `:195` `"Screen time and limits stay private on your device"`; section headings `lineHeight: 18`.
   - `:213-429`: Extract `renderPermissionCard(item, isRequired)`, replace custom `"Enabled"` badge (`:268-284, 384-400`) with `<StatusPill status="active" label="Enabled" />`, and set `Enable` button `minHeight: 32, borderRadius: 8`.
   - `:449, 459-462`: Bottom button `fontSize: 13, lineHeight: 18`; note `lineHeight: 16`.
3. **`src/screens/HomeScreen.tsx`**:
   - `:107-109, 252-254`: Avoid redundant double fetch when `AppContext` already updates on foreground; keep `refreshUsageStats` / `refreshFocusSession` only if unhydrated or explicit retry.
   - `:332-333, 366`: Top padding `+ 20`; ScrollView `paddingBottom: 76 + Math.max(insets.bottom, 12)`.
   - `:389, 505, 954`: `ShieldAlert size={16}`, `ChevronRight size={14}`, `Trash2 size={16}`.
   - `:307, 559-560, 583-607`: Remainder slice uses `tokens.shades[...]`; Top-3 row padding `paddingHorizontal: 12, paddingVertical: 10`; usage track `height: 4, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle`; duration `Inter-Medium` + `tabular-nums`.
   - `:684`: Focus countdown `Inter-SemiBold` + `tabular-nums`.
   - `:829, 891, 914, 936`: Empty row title `13.5px / lh 18`; limit rows `paddingHorizontal: 12, paddingVertical: 10`; subtext `Inter-Regular` + `tabular-nums`; remaining `Inter-Medium` + `tabular-nums`.
   - `:981-1271`: Replace inline modal + stepper animations (`:134-149`) with `<AllowanceEditorModal>`.
4. **`src/screens/StatsScreen.tsx`**:
   - `:146, 638, 645`: Clean short error copy consistency; `:177, 231` use `sortCopy(...)`.
   - `:659-672, 706`: Top padding `+ 20`, title `lineHeight: 26`, ScrollView `paddingBottom: 76 + Math.max(insets.bottom, 12)`.
   - `:744, 776, 1256, 1284, 1695, 1784, 1916`: Standardize nav chevrons, `Download`, `X`, `CalendarIcon` (header) to `size={16}`; export `From`/`To` `CalendarIcon` (`:1846, 1871`) `size={14}`.
   - `:797, 829, 874, 883, 1010, 1259, 1288, 1424, 1450, 1700`: Add explicit `lineHeight` (`16`/`18`).
   - `:904-912, 955, 962-984`: Y-axis `10.5px / lh 14`; bar fill `tokens.background` + `borderSubtle` (when `0`) or `tokens.accentContainer` + `${tokens.accent}55` (when `> 0` unselected) or `tokens.accent` (selected); rotated bar label `9.5px / lh 12` (`barHeightPx >= 48`) with `tokens.onAccentContainer` / `tokens.onAccent` (remove `#121212`).
   - `:1032-1232, 1472-1671`: Replace both duplicated breakdown lists with `<AppBreakdownCard>`.
   - `:1327, 1407`: Replace `isDark ? "rgba(255,255,255,0.03)" : "transparent"` with `tokens.background` + `1px` `tokens.borderSubtle`.
   - `:1723-1929`: Add `TouchableWithoutFeedback` backdrop dismiss on Export sheet, title `:1761` `16px / lh 22`, button `:1920` `13px / lh 18`; Date Picker `:1942` `"rgba(0,0,0,0.6)"`, `:1953` `borderRadius: 14`, `:1960` `16px / lh 22`.
5. **`src/screens/AddAppScreen.tsx`**:
   - `:99-118`: Add `isMountedRef` / request-counter guard on `loadInstalledApps`.
   - `:184-253`: Move `trackedMap` above `filteredApps`, simplify category filter to `app.category === selectedCategory.toUpperCase()`, sort `locked (0) -> tracked (1) -> remaining (2)` then `usage` or `alpha`, pass `extraData={trackedMap}` to `FlatList`.
   - `:278-280, 293, 314, 333, 348`: Omit `0m` on exact hours (`formatUsage`); remove `opacity: 0.6` (`-> 1`); `SpaceMono` -> `Inter-Regular` (subtext) / `Inter-Medium` (allowance); `+` button `borderRadius: 8`.
   - `:379, 395, 410, 466, 481, 504, 565`: `Search` & `X` `size={16}`; chips/sort items `borderRadius: 8`; dropdown `borderRadius: 12`; `FlatList` `paddingBottom: 24 + Math.max(insets.bottom, 16)`.
   - `:597-888` & `:76-97`: Replace inline modal + stepper animations with `<AllowanceEditorModal>`.
6. **`src/screens/SettingsScreen.tsx`**:
   - `:186-204`: Add request-id guard so closing Banking modal cancels stale async updates.
   - `:280-289, 300`: Top padding `+ 20`; header `lineHeight: 26`; ScrollView `paddingBottom: 76 + Math.max(insets.bottom, 12)`.
   - `:356`: `"Color theme"` sub-label `12px / lh 16 / Inter-Medium`.
   - `:462, 546, 586, 626, 665, 725, 790, 841`: Standardize card row padding to `py-2.5 px-3` (`10v x 12h`); add `lineHeight: 18` on titles / `16` on subtext; replace `SpaceMono` (`:488, 506, 824, 871, 919`) with `Inter-Regular` / `Inter-Medium` + `tabular-nums`.
   - `:975, 991, 1043`: Category title `16px / lh 22`, `X size={16}`, preset text `12px`.
   - `:1112-1315`: Add `TouchableWithoutFeedback` backdrop dismiss + drag handle on Banking modal; memoize `sortedBankingApps` (`excluded` first, then `localeCompare`) using `sortCopy` + `extraData={bankingExclusions}`; **delete lines `1269-1278` (`{item.packageName}`)**; row title `:1264` `13.5px / lh 18`; `X`/`Search` `size={16}`; Done button `:1309` `13px / lh 18`.

## 3.4 Native Android (`android/`, `plugins/`)

1. **`android/app/src/main/AndroidManifest.xml`** & **`plugins/withBlackoutNativeModule.js`**:
   - On `MidnightResetReceiver`: add `USER_UNLOCKED`, `TIME_SET`, `TIMEZONE_CHANGED`, `android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`, plus internal `com.blackout.app.ACTION_FOCUS_END`.
   - On `WeeklySummaryReceiver`: add `TIME_SET`, `TIMEZONE_CHANGED`, `android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`.
   - Remove `<activity android:name=".BlockedAppActivity" .../>` from `AndroidManifest.xml:77-85` and remove/strip it in `plugins/withBlackoutNativeModule.js:165-188`.
   - Keep `accessibility_service_config.xml` & `withBlackoutNativeModule.js` (`canRetrieveWindowContent="false"`, `accessibilityFlags="flagDefault"`, `accessibilityEventTypes="typeWindowStateChanged"`).
2. **`android/app/src/main/java/com/blackout/app/BlockedAppActivity.kt`**:
   - Delete file once `BlackoutAccessibilityService` uses `TYPE_ACCESSIBILITY_OVERLAY` exclusively (no Activity/Recents task creation).
3. **`android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt`**:
   - Extend `nativeFont(weight: String)` for `Regular`, `Medium`, `SemiBold`.
   - Replace `BlockedAppActivity` launch in `enforceBlock()` (`:424-437`) with cached fullscreen `blockOverlayView` attached via `WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY`:
     - Visible flags: `FLAG_NOT_FOCUSABLE or FLAG_LAYOUT_IN_SCREEN or FLAG_LAYOUT_NO_LIMITS` (`layoutInDisplayCutoutMode = SHORT_EDGES` on API 28+); root `isClickable = true`, `setOnTouchListener { _, _ -> true }`.
     - Hidden flags: `View.GONE` + `FLAG_NOT_FOCUSABLE or FLAG_NOT_TOUCHABLE or FLAG_LAYOUT_IN_SCREEN`.
     - Zero-grey styling synced with `tokens.ts`: bg `#000000` (Dark) / `#FAF9F5` (Light), headline `#F5F4F0` / `#181715` (`18sp Inter-SemiBold`), meta `#A6A49E` / `#5F5D57` (`12.5sp Inter-Regular`, `tnum`), `Close` button `8dp` radius, `minHeight = 40dp`, `13sp Inter-SemiBold`, active theme `accent` + `onAccent`.
     - Fallback to `sendToHome()` if `addView` throws.
   - Bind overlay strictly to foreground state (`activeOverlayPackage` + zero 5s lock-in):
     - Add `isRecentsEvent(pkg, cls)` + `KeyguardManager.isKeyguardLocked` check in both `onAccessibilityEvent` and `safetyNetRunnable`.
     - Immediately `hideBlockOverlay()` on `!isInteractive`, `isKeyguardLocked`, `isLauncherOrHome`, `isRecentsEvent`, self `com.blackout.app`, excluded banking apps, or non-blocked apps.
     - Poll `safetyNetRunnable` at `400ms` while `activeOverlayPackage != null` (else `1000ms`), calling component-aware `SecurityHelper.getLatestActiveForegroundPackage(this)` so aborted Recents swipe-ups re-lock immediately.
     - On `"Close"` tap: haptic tick, `sendToHome()`, hide cleanly on arrival at Launcher or 400ms check if foreground left blocked app.
   - In `onServiceConnected()`: clear `notification_watchdog_service` dedup key; emit `onAccessibilityStateChanged` if ReactContext exists; in `promoteToForegroundIfAllowed()`, check `NotificationManager.activeNotifications` (API 23+) and re-post ID `9005` via `BlackoutNotificationManager.updateStatusBarNotification` if Android 14 swiped it away while `notif_status_enabled == true`.
4. **`android/app/src/main/java/com/blackout/app/SecurityHelper.kt`**:
   - Add pure, unit-tested `resolveActiveForegroundPackage(events, homePackages, imePackages, isInteractive, isKeyguardLocked)` + `getLatestActiveForegroundPackage(context)` (tracking `activeInstances` across `RESUMED`/`PAUSED`/`STOPPED`/`DESTROYED`/`SCREEN_NON_INTERACTIVE`/`KEYGUARD_SHOWN`/`DEVICE_SHUTDOWN`).
   - Fix `hasActiveLocks` (`:740`) and `unlockPackage` (`:1224`) to fall back to `getAppPrefs(context)` `"locked_apps_json"` when encrypted prefs lack it on early boot.
   - In `resetMidnightLocks()`: record `pending_midnight_reset_date = todayStr` and `pending_midnight_reset_count = lockedBeforeResetCount` in `BlackoutPrefs` so `MidnightResetReceiver` never loses overnight reset notifications if `MainApplication.onCreate()` ran first.
   - Add `scheduleFocusSessionExpirationRefresh(context, until)` (exact/inexact alarm `requestCode = 1003` with `ACTION_FOCUS_END`) called from `startFocusSession` and boot restoration.
5. **`android/app/src/main/java/com/blackout/app/MidnightResetReceiver.kt`**, **`WeeklySummaryReceiver.kt`**, **`AccessibilityWatchdogWorker.kt`**, **`MainApplication.kt`**:
   - Handle `USER_UNLOCKED`, `TIME_SET`, `TIMEZONE_CHANGED`, `SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`, and `ACTION_FOCUS_END` cleanly (reschedule alarms/watchdog/widgets/status notification without falsely emitting reset or weekly alerts on clock changes).
   - On `BOOT_COMPLETED` / `USER_UNLOCKED`: clear stale watchdog daily dedup, schedule `AccessibilityWatchdogWorker.schedulePostBootCheck(context)` (`20s` one-shot), check `pending_midnight_reset_count` to deliver midnight reset notice accurately, reschedule Focus expiration alarm if `isFocusSessionActive()`.
   - In `WeeklySummaryReceiver`: return early without sending summary on `TIME_SET`, `TIMEZONE_CHANGED`, `SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` (only reschedule Sunday alarm).
   - In `AccessibilityWatchdogWorker.doWork()`: verify `9005` status notification is in `activeNotifications` when `notif_status_enabled == true`; check `Focus` expiration state; alert immediately when `!isEnabled || !isBound` using 30m cooldown instead of once-per-day suppression.
6. **`android/app/src/main/java/com/blackout/app/BlackoutModule.kt`** (`:155-179, 730-739`):
   - Extend `hasAccessibilityPermission` settings-enabled wait loop to `1500ms` (15 × 100ms) for slower post-reboot service binds (still returning `false` if crashed/unbound after 1500ms).
   - Remove unused `TimeCell` legacy string checks where obsolete (or keep only safe migration fallback if needed).
7. **`android/app/src/main/java/com/blackout/app/BlackoutNotificationManager.kt`**:
   - Clean up unused `notifId` locals (`:159, 199`); add `clearWatchdogDelivery(context)` / cooldown check for `sendWatchdogAlert`; ensure `updateStatusBarNotification` checks `activeNotifications` if re-posting `9005`.
8. **Widget, Drawables, Colors & Copy**:
   - Delete `android/app/src/main/res/layout/timecell_widget.xml` and `android/app/src/main/res/xml/timecell_widget_info.xml`.
   - Create `res/drawable/widget_bg_dark.xml` (`#080808` + `1dp` `#222220`, `12dp` radius), `res/drawable/widget_bg_light.xml` (`#FFFFFF` + `1dp` `#E6E3DA`, `12dp` radius), `res/drawable/widget_progress_dark.xml` (`#000000` + `1dp` `#222220` track), `res/drawable/widget_progress_light.xml` (`#FAF9F5` + `1dp` `#E6E3DA` track).
   - Update `BlackoutWidgetProvider.kt` & `res/layout/blackout_widget.xml`: align colors to `#080808`/`#FFFFFF`, `#F5F4F0`/`#181715`, `#A6A49E`/`#5F5D57`; apply custom widget bg & progress drawables; sentence-case fallback text (`"Blackout"`, `"Active"`, `"All clear"`, `"Within daily limits"`).
   - Update `res/values/styles.xml:12` (`#838079`), `res/values/colors.xml:4` (`#E8A08F`), `BlackoutTileService.kt:23, 27` & `BlackoutDeviceAdminReceiver.kt:17, 23` (sentence case, no trailing period).

## 3.5 Test Suite Blueprint (`src/__tests__/` & `android/app/src/test/`)

1. **`src/__tests__/theme.test.ts`**: Update token expectations (`surfaceRaised`, `surfaceMuted`, `chartSecondary`, `chartTrack`) to zero-grey tokens.
2. **`src/__tests__/exportService.test.ts`**: Update font expectation from `Space Mono` to `tabular-nums`, assert zero `Space Mono`, semantic `<header>`, `<main>`, `<th scope="col">`, `<caption>`, `<meta name="color-scheme" content="light">`, and `D MMM YYYY` date format.
3. **`src/__tests__/homeRedesign.test.ts`**: Update `NavigationHeader` assertion (`fontSize: 19` -> `fontSize: 20`).
4. **`src/__tests__/auditRegression.test.ts`**:
   - Assert zero `SpaceMono` across `App.tsx`, `tailwind.config.js`, `src/components/**`, `src/screens/**`, `src/services/exportService.ts`.
   - Assert zero grey tokens/hexes (`#F4F2EC`, `#0C0C0B`, `#121211`, `#F2F0E9`, `#EAE7DF`, `#9F9D98`, `#8F8D88`, `#121212`, `rgba(255,255,255,0.03)`) across `tokens.ts`, `tailwind.config.js`, `components/`, `screens/`, `exportService.ts`.
   - Assert Banking modal removes `item.packageName` and sorts excluded apps first; `AddAppScreen` sorts `locked -> tracked -> remaining`; `AppContext` uses `DeviceEventEmitter` (not `NativeEventEmitter`).
   - Assert `AndroidManifest.xml` & `plugins/withBlackoutNativeModule.js` omit `.BlockedAppActivity`, include `USER_UNLOCKED` / `TIME_SET` / `TIMEZONE_CHANGED`, and preserve `canRetrieveWindowContent="false"`, `flagDefault`, and zero `rootInActiveWindow`.
5. **`android/app/src/test/java/com/blackout/app/SecurityHelperTest.kt`**:
   - Add tests for `resolveActiveForegroundPackage`: aborted Recents swipe-up restores underlying locked package; switching locked App A -> App B returns App B; screen-off / keyguard locked returns `null`.

---

# Part 4: Verification Plan

## 4.1 Static & Automated Verification
1. **TypeScript**: `npx tsc --noEmit` -> exit `0` with zero errors.
2. **Jest Unit & Regression Suite**: `npm test -- --runInBand` -> all suites & tests pass (0 skipped, 0 relaxed assertions).
3. **Android Unit Tests & Debug APK Build**:
   ```bash
   cd android && ./gradlew testDebugUnitTest assembleDebug
   ```
   -> `BUILD SUCCESSFUL`, all `SecurityHelperTest` cases pass.
4. **Hermes Bytecode Safety Check**: Verify no `.toSorted()`, `Object.groupBy()`, `structuredClone()`, or `Temporal` exists in `src/` without Hermes-safe fallback (`sortCopy`).

## 4.2 Live ADB Verification on Infinix X6833B (`10275333B5001336`)
1. **Install & Clean Launch**:
   - `adb -s 10275333B5001336 install -r android/app/build/outputs/apk/debug/app-debug.apk`
   - Verify Accessibility Service bound (`dumpsys accessibility`), `9005` status notification actively present in `dumpsys notification --noredact`, zero `FATAL EXCEPTION` in `logcat`.
2. **Recents / Overlay / Cross-App Leak Test (Critical)**:
   - Set `1m` limit on `com.transsion.calculator` (or Chrome), reach limit, launch Calculator -> verify `TYPE_ACCESSIBILITY_OVERLAY` draws instantaneously (`dumpsys window windows` shows `ty=2032` without any `BlockedAppActivity` task or `Splash Screen`).
   - Press Recents (`adb -s 10275333B5001336 shell input keyevent KEYCODE_APP_SWITCH`), capture screenshot at `250ms` & `850ms` + `dumpsys activity recents`:
     - Verify **zero** phantom/wiping `Blackout` card appears in Recents.
     - Verify overlay hides immediately on Recents (`XOSLauncher/RecentsActivity`).
   - Abort Recents back onto Calculator / tap Calculator in Recents -> verify overlay re-covers Calculator in `<16ms` without flashing unlocked UI permanently.
   - Switch directly from locked Calculator via notification / Recents to an unblocked app (e.g., Settings) -> verify overlay disappears immediately and **never** appears over the second app.
   - Tap `"Close"` on overlay -> verify haptic tick + clean return to Home without touch freeze or Back-button hang.
3. **Reboot / Restart Survival Simulation & Cold Reboot**:
   - Trigger `adb -s 10275333B5001336 shell am broadcast -a android.intent.action.TIME_SET` and `ACTION_BOOT_COMPLETED` / `USER_UNLOCKED` (plus full `adb -s 10275333B5001336 reboot` when authorized) -> after unlock, verify:
     - `BlackoutAccessibilityService` bound automatically (`instance != null`), `9005` status notification visible (`dumpsys notification`), `MidnightResetReceiver` (`1001`), `WeeklySummaryReceiver` (`2002`), and `AccessibilityWatchdogWorker` alarms/jobs scheduled (`dumpsys alarm`, `dumpsys jobscheduler`).
     - Launching previously-locked app immediately blocks; unlocked limited apps keep accurate `usedTodayMs`; active Focus session survives reboot and auto-clears notification/widget on expiration.
     - Test swiping away `9005` notification -> watchdog/rebind restores `9005` when `Protection status` is ON.
4. **UI Visual & Feature Verification (Screenshots Inspected via `adb exec-out screencap -p`)**:
   - **Dark Mode & Warm Light Mode Screenshots** across `Home`, `Stats (Overview + 30-Day + Export PDF)`, `AddApp`, `Settings`, `Banking Modal`, `Permissions`:
     - Verify **zero grey surfaces/tracks/bars/calendar cells** (`#000000`/`#080808` Dark, `#FAF9F5`/`#FFFFFF` Light + `1px` hairlines).
     - Verify **tabular `Inter` numbers** everywhere (`SpaceMono` completely gone), consistent spacing (`20px` margins, unified `insets.top + 20` headers), and `subtext < heading` hierarchy on every row/card/modal.
     - Verify **Banking Modal**: zero `com.*` package names beneath app names; toggled-ON excluded apps sorted cleanly at the top.
     - Verify **AddAppScreen**: locked apps pinned at top (`Locked`), followed by active tracked apps (`Active`), then remaining installed apps.
     - Verify **PDF Export** renders cleanly with `Inter` tabular figures, `#FAF9F5` bordered tracks, and `D MMM YYYY` dates.
