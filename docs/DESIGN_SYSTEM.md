---
name: Reclaim Design System & Five-Theme Personalization
themes:
  glacier:
    name: Glacier
    default: true
    accentFill: '#9CBFF0'
    lightModeAccentInk: '#315D94'
    onAccentText: '#142438'
    darkModeAccentInk: '#9CBFF0'
    contrastRatio: '8.4:1 (AAA)'
  coral:
    name: Coral
    accentFill: '#E8A08F'
    lightModeAccentInk: '#965043'
    onAccentText: '#2A1714'
    darkModeAccentInk: '#E8A08F'
    contrastRatio: '7.3:1 (AAA)'
  ocean:
    name: Ocean
    accentFill: '#8ED3CC'
    lightModeAccentInk: '#276862'
    onAccentText: '#102D2A'
    darkModeAccentInk: '#8ED3CC'
    contrastRatio: '9.2:1 (AAA)'
  mint:
    name: Mint
    accentFill: '#A9D8B2'
    lightModeAccentInk: '#326343'
    onAccentText: '#193322'
    darkModeAccentInk: '#A9D8B2'
    contrastRatio: '7.9:1 (AAA)'
  apricot:
    name: Apricot
    accentFill: '#EDB075'
    lightModeAccentInk: '#8B4C1F'
    onAccentText: '#302113'
    darkModeAccentInk: '#EDB075'
    contrastRatio: '7.1:1 (AAA)'
neutrals:
  dark:
    background: '#000000'
    surface: '#080808'
    surfaceRaised: '#080808'
    surfaceMuted: '#000000'
    textPrimary: '#F5F4F0'
    textSecondary: '#A6A49E'
    textTertiary: '#787670'
    borderSubtle: '#222220'
    borderControl: '#6E6C66'
    chartNeutral: '#222220'
    chartTertiary: '#A6A49E'
    chartTrack: '#000000'
  light:
    background: '#FAF9F5'
    surface: '#FFFFFF'
    surfaceRaised: '#FFFFFF'
    surfaceMuted: '#FAF9F5'
    textPrimary: '#181715'
    textSecondary: '#5F5D57'
    textTertiary: '#838079'
    borderSubtle: '#E6E3DA'
    borderControl: '#838079'
    chartNeutral: '#E6E3DA'
    chartTertiary: '#5F5D57'
    chartTrack: '#FAF9F5'
semantics:
  danger:
    light: '#A43C46'
    dark: '#F0A6AF'
    containerLight: '#FBECEE'
    containerDark: '#3C252D'
  warning:
    light: '#785A21'
    dark: '#DBC48E'
    containerLight: '#FAF2DC'
    containerDark: '#3D321A'
  success:
    light: '#35694F'
    dark: '#A2CFB3'
    containerLight: '#E5F5EB'
    containerDark: '#1E3827'
typography:
  family: 'Inter, system-ui, -apple-system, sans-serif'
  monoFamily: 'Inter with tabular numerals, monospace'
  scale:
    heroUsage: '32 / 36, Inter-SemiBold'
    majorMetric: '28 / 34, Inter-SemiBold'
    summaryMetric: '24 / 28, Inter-SemiBold'
    screenTitle: '20 / 26, Inter-SemiBold'
    brandTitle: '17 / 22, Inter-SemiBold'
    modalTitle: '16 / 22, Inter-SemiBold'
    appName: '13.5 / 18, Inter-Medium'
radii:
  xs: 4px
  sm: 6px
  md: 10px
  segmented: 10px
  input: 12px
  button: 14px
  card: 16px
  heroCard: 18px
  dialog: 20px
  sheet: 22px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  xxl: 24px
  huge: 32px
  touchTarget: 44px
motion:
  pressResponseMs: 90ms
  selectionTransitionMs: 160ms
  dialogTransitionMs: 180ms
  screenTransitionMs: 160ms
  chartUpdateMs: 260ms
---

# Reclaim Design System: Five-Theme Personalization

## 1. Brand & Philosophy

**Reclaim** is an Android-focused digital-wellbeing and attention protection application built with React Native, Expo, TypeScript, and custom Kotlin services.

Its philosophy is: **"Your attention, your choice."**
The interface feels calm, precise, dependable, and deeply respectful of user intent. It avoids frantic gamification, neon accents, or manipulative dark patterns.

---

## 2. Five Color Themes & Appearance Independence

Reclaim features five approved pastel themes defined in [`src/theme/tokens.ts`](../src/theme/tokens.ts). **Glacier** (`#9CBFF0`) is the default theme.

| Identifier | Display Name | Accent Fill | Light Mode Ink | Dark Mode Ink | On-Accent Text | Contrast |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `glacier` | **Glacier** (Default) | `#9CBFF0` | `#315D94` | `#9CBFF0` | `#142438` | 8.4:1 (AAA) |
| `coral` | **Coral** | `#E8A08F` | `#965043` | `#E8A08F` | `#2A1714` | 7.3:1 (AAA) |
| `ocean` | **Ocean** | `#8ED3CC` | `#276862` | `#8ED3CC` | `#102D2A` | 9.2:1 (AAA) |
| `mint` | **Mint** | `#A9D8B2` | `#326343` | `#A9D8B2` | `#193322` | 7.9:1 (AAA) |
| `apricot` | **Apricot** | `#EDB075` | `#8B4C1F` | `#EDB075` | `#302113` | 7.1:1 (AAA) |

### Appearance Independence

- Appearance mode (`system`, `light`, `dark`) and color theme are independent orthogonal preferences.
- Supporting surfaces use warm cream / OLED black neutrals with zero banned grey tokens:
  - **Light Mode**: Warm cream canvas (`#FAF9F5`), crisp white cards (`#FFFFFF`), hairline borders (`#E6E3DA`).
  - **Dark Mode**: Pure OLED black canvas (`#000000`), elevated dark surfaces (`#080808`), hairline borders (`#222220`).
- **Light-mode contrast rule:** Pastel `tokens.accent` is reserved for fills paired with `tokens.onAccent`; text, icons, and active indicators on light surfaces use `tokens.accentInk` for WCAG compliance.

---

## 3. Semantic Status Colors

Semantic status colors are independent from the user's selected accent:

- **Danger / Locked**: `#A43C46` (Light, container `#FBECEE`) / `#F0A6AF` (Dark, container `#3C252D`)
- **Warning**: `#785A21` (Light, container `#FAF2DC`) / `#DBC48E` (Dark, container `#3D321A`)
- **Success**: `#35694F` (Light, container `#E5F5EB`) / `#A2CFB3` (Dark, container `#1E3827`)

Changing the theme never alters semantic error, warning, or locked states, and statuses always pair with clear textual labels and icons.

---

## 4. Typography Scale

- **Bundled Family**: **Inter** (`Inter-Regular`, `Inter-Medium`, `Inter-SemiBold`, `Inter-Bold` in `assets/fonts/` and `android/app/src/main/assets/fonts/`)
- **Numeric Display**: Tabular numerals for usage totals, timers, allowances, and charts.

| Token | Size / Line Height | Font Family | Usage |
| :--- | :--- | :--- | :--- |
| `heroUsage` | 32 / 36 | `Inter-SemiBold` | Home orbital central total |
| `majorMetric` | 28 / 34 | `Inter-SemiBold` | Screen summary metrics |
| `summaryMetric` | 24 / 28 | `Inter-SemiBold` | Secondary stat callouts |
| `screenTitle` | 20 / 26 | `Inter-SemiBold` | Screen headers |
| `brandTitle` | 17 / 22 | `Inter-SemiBold` | Brand & navigation titles |
| `modalTitle` | 16 / 22 | `Inter-SemiBold` | Modal & sheet headers |
| `rowTitle` / `appName` | 13.5 / 18 | `Inter-Medium` | App & setting rows |

Dynamic Type / Android font scaling is supported without truncation.

---

## 5. Spacing, Geometry & Component Radii

- **Spacing scale**: `4, 8, 12, 16, 20, 24, 32` dp (`pageMargin: 20`, `touchTarget: 44`).
- **Radii scale**: `xs: 4`, `sm: 6`, `md: 10`, `segmented: 10`, `input: 12`, `button: 14`, `card: 16`, `heroCard: 18`, `dialog: 20`, `sheet: 22`, `full: 9999` (avatars & circular orbitals always use `size / 2` explicitly).

---

## 6. Shared Component Specifications

### Buttons (`src/components/ui/Button.tsx`)

- **Primary**: Pastel accent fill (`tokens.accent`) with high-contrast dark text (`tokens.onAccent`).
- **Secondary**: Neutral surface with subtle border (`tokens.borderSubtle`), text `tokens.textPrimary`.
- **Destructive**: Semantic danger fill or danger border with danger text.
- **Touch Target**: Minimum `44 dp` height across interactive controls.

### Mechanical Switches (`src/components/ui/Switch.tsx`)

- Enabled track uses `tokens.accent`; disabled track uses `tokens.borderSubtle`.
- Thumb uses high-contrast surface (`#FFFFFF` in light, `#F5F4F0` in dark).

---

## 7. Data Visualizations

### Home Orbital Usage Chart (`src/components/charts/OrbitalUsageChart.tsx`)

- Displays today's tracked usage with a 10-step theme shade ramp (`THEME_DONUT_SHADES_LIGHT` / `THEME_DONUT_SHADES_DARK`).
- Provides accessible summary text and TalkBack labels.

### 7-Day Activity Bar Chart & 28-Day Heatmap (`src/screens/StatsScreen.tsx`)

- Non-selected bars use `tokens.chartSecondary` (or muted accent container); selected day bar uses `tokens.accent` / `tokens.accentInk`.
- 28-day sequential heatmap renders a theme-derived intensity ramp with `"Less"` and `"More"` legend labels.

---

## 8. Motion & Haptics

- **Motion tokens** (`src/theme/tokens.ts`): `pressResponseMs: 90`, `selectionTransitionMs: 160`, `dialogTransitionMs: 180`, `screenTransitionMs: 160`, `chartUpdateMs: 260`.
- **Reduced Motion**: Singleton `useReducedMotion` hook (`src/hooks/useReducedMotion.ts`) backed by `AccessibilityInfo.isReduceMotionEnabled()`.
- **Haptics** (`src/services/haptics.ts`): `selection`, `tick`, `pulse`, `stamp`, `success`, and `strike`.

---

## 9. Native Android Surfaces & Bridge

Theme preferences synchronize with Kotlin native storage via `NativeBridge.syncTheme(colorTheme, appearanceMode, isDark)`:

- Persisted in `ReclaimPrefs` (`pref_color_theme`, `pref_appearance_mode`, `pref_is_dark`).
- **Blocking & Countdown Overlays (`ReclaimOverlayController.kt`)**: Render with the user's selected theme palette and light/dark mode even when React Native is unmounted.
- **Home Widget (`ReclaimWidgetProvider.kt`)**: Reads `pref_color_theme` to style 5-theme widget backgrounds, progress tints, and status pills.
- **Splash Screen**: Glacier Light `#EEF4FB` (`colors.xml` and `app.json`).
