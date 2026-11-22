---
name: Blackout Design System & Five-Theme Personalization
themes:
  coral:
    name: Coral
    default: true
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
  glacier:
    name: Glacier
    accentFill: '#9CBFF0'
    lightModeAccentInk: '#315D94'
    onAccentText: '#142438'
    darkModeAccentInk: '#9CBFF0'
    contrastRatio: '8.4:1 (AAA)'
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
    surface: '#000000'
    surfaceRaised: '#000000'
    surfaceMuted: '#202020'
    textPrimary: '#F5F5F2'
    textSecondary: '#B8B8B5'
    textTertiary: '#999995'
    borderSubtle: '#3B3B3B'
    borderControl: '#777773'
    chartSecondary: '#9F9D98'
    chartTertiary: '#C8C7C3'
    chartTrack: '#414141'
  light:
    background: '#F7F7F3'
    surface: '#FFFFFF'
    surfaceRaised: '#FFFFFF'
    surfaceMuted: '#EFEFEB'
    textPrimary: '#202020'
    textSecondary: '#626260'
    textTertiary: '#74746F'
    borderSubtle: '#E3E3DE'
    borderControl: '#858580'
    chartSecondary: '#8F8D88'
    chartTertiary: '#C8C7C3'
    chartTrack: '#E0E0DC'
semantics:
  danger:
    light: '#99222E'
    dark: '#F0A6AF'
    containerLight: '#FDF2F3'
    containerDark: '#3A2024'
  warning:
    light: '#8F5B1D'
    dark: '#EDB075'
    containerLight: '#FFF8F0'
    containerDark: '#3A2818'
  success:
    light: '#2C6B4F'
    dark: '#A9D8B2'
    containerLight: '#F0F9F4'
    containerDark: '#1E3528'
typography:
  family: 'Inter, system-ui, -apple-system, sans-serif'
  monoFamily: 'Inter with tabular numerals, monospace'
  scale:
    screenTitle: '28 / 34, semibold'
    majorMetric: '36 / 44, semibold'
    sectionHeading: '18 / 24, semibold'
    appName: '16 / 22, medium'
    body: '16 / 24, regular'
    supportingText: '14 / 20, regular'
    button: '15 / 20, semibold'
    caption: '12 / 16, regular'
radii:
  panel: 16px
  button: 12px
  input: 12px
  dialog: 20px
  segmentedControl: 12px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  '2xl': 24px
  '3xl': 32px
motion:
  pressFeedback: 100ms
  selectionChange: 180ms
  dialogTransition: 220ms
  chartInterpolation: 260ms
---

# Blackout Design System: Five-Theme Personalization

## 1. Brand & Philosophy
**Blackout** is an Android-focused digital-wellbeing and attention protection application built with React Native, Expo, TypeScript, and custom Kotlin services.

Its philosophy is: **"Your attention, your choice."**
The interface feels calm, precise, dependable, and deeply respectful of user intent. It avoids frantic gamification, neon accents, or manipulative dark patterns.

---

## 2. Five Color Themes & Appearance Independence

Blackout features five approved pastel themes. **Coral** is the default theme.

| Identifier | Display Name | Accent Fill | Light Mode Ink | Dark Mode Ink | On-Accent Text | Contrast |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `coral` | **Coral** (Default) | `#E8A08F` | `#965043` | `#E8A08F` | `#2A1714` | 7.3:1 (AAA) |
| `ocean` | **Ocean** | `#8ED3CC` | `#276862` | `#8ED3CC` | `#102D2A` | 9.2:1 (AAA) |
| `glacier` | **Glacier** | `#9CBFF0` | `#315D94` | `#9CBFF0` | `#142438` | 8.4:1 (AAA) |
| `mint` | **Mint** | `#A9D8B2` | `#326343` | `#A9D8B2` | `#193322` | 7.9:1 (AAA) |
| `apricot` | **Apricot** | `#EDB075` | `#8B4C1F` | `#EDB075` | `#302113` | 7.1:1 (AAA) |

### Appearance Independence
- Appearance mode (`system`, `light`, `dark`) and color theme are independent orthogonal preferences.
- Supporting surfaces use shared neutral palettes:
  - **Light Mode**: Ivory-white canvas (`#F7F7F3`), crisp white cards (`#FFFFFF`), subtle muted surfaces (`#EFEFEB`).
  - **Dark Mode**: Neutral charcoal canvas (`#000000`), charcoal surfaces (`#000000`), raised panels (`#000000`).
- **Zero purple/lavender UI tint**: Secondary chart segments, non-selected bars, borders, and shadows use strictly neutral stone-gray tones (`#8F8D88`, `#9F9D98`, `#C8C7C3`, `#414141`).

---

## 3. Semantic Status Colors

Semantic status colors are completely independent from the user's selected accent:
- **Danger / Locked**: `#99222E` (Light) / `#F0A6AF` (Dark)
- **Warning**: `#8F5B1D` (Light) / `#EDB075` (Dark)
- **Success**: `#2C6B4F` (Light) / `#A9D8B2` (Dark)

Changing the theme (e.g. to Mint or Coral) never changes whether an app is locked or whether an operation succeeded. Semantic statuses always pair with clear textual labels and icons.

---

## 4. Typography Scale

- **Family**: Inter / Android System Sans
- **Monospace Family**: Inter with tabular numerals (for numbers, timers, allowances, and charts)

| Level | Size / Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| **Screen Title** | 28 / 34 | SemiBold | Screen headers |
| **Major Metric** | 36 / 44 | SemiBold | Home donut central total |
| **Section Heading** | 18 / 24 | SemiBold | Panel group titles |
| **App Name** | 16 / 22 | Medium | App usage lists |
| **Body** | 16 / 24 | Regular | Standard copy |
| **Supporting Text** | 14 / 20 | Regular | Explanations & captions |
| **Button Label** | 15 / 20 | SemiBold | Interactive triggers |
| **Caption** | 12 / 16 | Regular | Footers & timestamps |

Dynamic Type / Android font scaling is fully supported without truncation.

---

## 5. Spacing, Geometry & Component Radii

- **Spacing scale**: 4, 8, 12, 16, 20, 24, 32 dp.
- **Horizontal screen padding**: 20 dp standard.
- **Grouped panels & cards**: 16 dp border radius.
- **Buttons & Inputs**: 12 dp border radius.
- **Modal Dialogs**: 20 dp border radius.
- **Segmented Controls**: 12 dp outer radius, 10 dp inner item radius.

---

## 6. Shared Component Specifications

### Buttons
- **Primary**: Pastel accent fill (`tokens.accent`) with high-contrast dark text (`tokens.onAccent`).
- **Secondary**: Neutral surface with subtle border (`tokens.borderSubtle`), text `tokens.textPrimary`.
- **Destructive**: Semantic danger fill or danger border with danger text.
- **Ghost / Link**: Unbordered text link with generous touch target (`minHeight: 48dp`).
- **Touch Target**: At least 48 × 48 dp across all interactive controls.
- **Feedback**: Subtle scale down to 0.985 with immediate visual feedback.

### Mechanical Switches
- Enabled track uses `tokens.accent`.
- Disabled track uses `tokens.borderSubtle`.
- Thumb uses high-contrast surface (`#FFFFFF` in light, `#F5F5F2` in dark).
- Generous hit area (`minWidth: 48dp, minHeight: 48dp`).

### Grouped Cards & Rows
- Aligned rows with consistent icon size (36-40 dp), bold app/setting name, right-aligned status or numeric value.
- Fine 1px separators (`tokens.borderSubtle`).

---

## 7. Data Visualizations

### Home Donut Chart
- Preserves prominent circular progress visualization at the top of the Home screen.
- Central total uses Inter with tabular numerals with large, readable scale and period caption ("Today").
- Main segment uses `tokens.accent`.
- Secondary segments use stone-gray neutral ramp (`#8F8D88`, `#9F9D98`, `#C8C7C3`), strictly zero lavender/purple.
- Accessible summary provided in text and TalkBack labels.

### 7-Day Activity Bar Chart
- Non-selected bars use neutral stone-gray `tokens.chartSecondary`.
- Selected day bar uses `tokens.accent` with animated height interpolation.
- Accurate scale without arbitrary clamping.

### 28-Day Sequential Heatmap
- Sequential 5-tier intensity ramp dynamically derived from `tokens.accent` (0 usage, <1h, 1-2.5h, 2.5-4h, >4h).
- Clear legend with "Less" and "More" labels.

---

## 8. Motion & Haptics

### Motion Tokens
- `pressFeedback`: 100 ms
- `selectionChange`: 180 ms
- `dialogTransition`: 220 ms
- `chartInterpolation`: 260 ms
- **Reduced Motion**: Full support via `AccessibilityInfo.isReduceMotionEnabled()`. Smooth fades replace translations.

### Haptic Vocabulary
- `HapticsService.selection()`: Immediate tactile feedback for theme swatch and segmented control changes.
- `HapticsService.tick()`: Light mechanical click for routine UI controls and steppers.
- `HapticsService.pulse()`: State toggles and switches.
- `HapticsService.stamp()`: Heavy commitment when locking an allowance.
- `HapticsService.success()`: Report export / backup completion.
- `HapticsService.strike()`: Double-strike when enforcement blocking activates.

---

## 9. Native Android Surfaces & Bridge

The TypeScript theme preferences synchronize atomically with Kotlin native storage via `NativeBridge.syncTheme(colorTheme, appearanceMode, isDark)`:
- Persisted in `BlackoutPrefs` (`pref_color_theme`, `pref_appearance_mode`, `pref_is_dark`).
- **Blocking Overlay (`BlackoutAccessibilityService.kt`)**: Displays lock icon, app name, reason, and button styled in the user's selected accent even when React Native is unmounted.
- **Countdown Floating Overlay**: Progress bar and pill rendered with the active theme color set.
- **Home Widget (`BlackoutWidgetProvider.kt`)**: Dynamically reads `pref_color_theme` to style progress tint and status pills.

---

## 10. Exports & Reports

- Clean, print-friendly light HTML and plain-text export formats.
- Theme accent used sparingly on progress distribution bars.
- High-contrast monochrome typography (`#202020` on `#FFFFFF`) for crystal-clear readability and physical printing.


## Implementation update — 9 October 2026

Inter is bundled in `assets/fonts` and native Android assets. Dark canvas and grouped surfaces are OLED black; borders define groups. The eclipse crescent follows theme contrast and its disc uses the exact theme accent. Daily locks persist until 12:00 AM, with no global suspension or early focus cancellation. Existing navigation is preserved. This implementation was not tested or visually verified, as requested. See `docs/implementation-2026-10-09.md`.
