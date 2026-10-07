---
name: Quiet Focus Utility
colors:
  dark:
    background: '#121619'
    surface: '#1B2126'
    surfaceRaised: '#242C32'
    surfaceMuted: '#20282E'
    textPrimary: '#EDF1F4'
    textSecondary: '#B1BDC6'
    borderSubtle: '#35424B'
    accent: '#91C8BE'
    onAccent: '#102A26'
    accentContainer: '#213C37'
    onAccentContainer: '#C4E8DF'
    danger: '#F0ADB3'
    warning: '#ECC38B'
    success: '#91C8BE'
  light:
    background: '#F7F8FA'
    surface: '#FFFFFF'
    surfaceRaised: '#FFFFFF'
    surfaceMuted: '#EEF1F4'
    textPrimary: '#172027'
    textSecondary: '#53616C'
    borderSubtle: '#DCE2E7'
    accent: '#2F6F68'
    onAccent: '#FFFFFF'
    accentContainer: '#E3EFEC'
    onAccentContainer: '#244F49'
    danger: '#A33D45'
    warning: '#B46B18'
    success: '#2F6F68'
typography:
  headline-lg:
    fontFamily: Work Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 34px
  headline-md:
    fontFamily: Work Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 26px
  headline-sm:
    fontFamily: Work Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Work Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Work Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Work Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  button-label:
    fontFamily: Work Sans
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
  mono-timer:
    fontFamily: Space Mono
    fontSize: 32px
    fontWeight: '400'
    lineHeight: 40px
radii:
  sm: 6px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
---

# Blackout Design System: Quiet Focus Utility

## 1. Brand & Philosophy
**Blackout** is an Android-focused digital-wellbeing and mobile self-control application. Its core message is:
> "I can understand my usage and choose where my attention goes."

The visual identity is modeled around the **"Quiet Focus Utility"** design language:
- **Restrained & Mature**: Cool neutral gray surfaces (`#F7F8FA` in light, `#121619` in dark) eliminate sensory overload.
- **One Cohesive Accent**: A calming, muted teal (`#2F6F68` in light, `#91C8BE` in dark) guides the eye to primary metrics, active toggles, and forward progress.
- **Clear Information Hierarchy**: Bold, readable sentence-case headings paired with comfortable line heights.
- **Zero Gimmicks**: No neon colors, glassmorphism, claymorphism, heavy drop-shadows, fake camera frames, or aggressive alarm red walls.
- **Ergonomic Radii**: Standardized curve scale (6px indicators, 10px buttons/inputs, 12px cards, 16px sheets/modals).
- **High Accessibility**: Guaranteed minimum 48×48 dp touch targets across all touchable surfaces.

---

## 2. Color System

### Semantic Tokens

| Role | Light (`#HEX`) | Dark (`#HEX`) | Description |
|---|---|---|---|
| `background` | `#F7F8FA` | `#121619` | App background canvas |
| `surface` | `#FFFFFF` | `#1B2126` | Standard card and container ground |
| `surfaceRaised` | `#FFFFFF` | `#242C32` | Elevated cards, dialog surfaces |
| `surfaceMuted` | `#EEF1F4` | `#20282E` | Subtle track fills, input wells |
| `textPrimary` | `#172027` | `#EDF1F4` | Primary titles, metrics, and high-contrast text |
| `textSecondary` | `#53616C` | `#B1BDC6` | Supporting labels, descriptions, and metadata |
| `borderSubtle` | `#DCE2E7` | `#35424B` | Structural hairline dividers and card outlines |
| `accent` | `#2F6F68` | `#91C8BE` | Muted teal for active progress, selected pills, CTAs |
| `onAccent` | `#FFFFFF` | `#102A26` | High-contrast text on solid teal accent fills |
| `accentContainer` | `#E3EFEC` | `#213C37` | Soft teal tint for active status chips |
| `onAccentContainer`| `#244F49` | `#C4E8DF` | Contrast text inside soft teal chips |
| `danger` | `#A33D45` | `#F0ADB3` | Lockout state, destructive actions, limit warnings |
| `warning` | `#B46B18` | `#ECC38B` | Approaching limit threshold (>=80%) |
| `success` | `#2F6F68` | `#91C8BE` | Successfully saved states and completed milestones |

---

## 3. Typography Hierarchy

Blackout standardizes on **Work Sans / Android System Sans-Serif** for all interface text, reserving **Space Mono** strictly for numerical timers and digital countdown readouts:

1. **Screen Title (`headline-lg`)**: 28px / 34px line height, weight 700. Sentence case.
2. **Section Header (`headline-md`)**: 20px / 26px line height, weight 600.
3. **Card Title (`headline-sm`)**: 18px / 24px line height, weight 600.
4. **Body (`body-lg`)**: 16px / 24px line height, weight 400.
5. **Supporting Body (`body-md`)**: 14px / 20px line height, weight 400 or 500.
6. **Captions (`body-sm`)**: 12px / 16px line height, weight 400.
7. **Button Labels**: 15px / 20px line height, weight 600. Sentence case.
8. **Timer Readouts (`mono-timer`)**: Space Mono, 32–44px, tabular numerals.

---

## 4. Spacing, Radii & Depth

### Spacing Scale
- `4px` (`xs`): Micro-badge padding, gap between icon and label.
- `8px` (`sm`): Tag padding, tight element gap.
- `12px` (`md`): Form control padding, row item spacing.
- `16px` (`lg`): Standard card internal padding, list item gutter.
- `20px` (`xl`): Screen horizontal page margins.
- `24px` (`2xl`): Inter-section spacing.
- `32px` (`3xl`): Hero section margin.

### Corner Radii
- `6px` (`sm`): Progress bar tracks, status badges, small indicators.
- `10px` (`md`): Buttons, search inputs, number steppers.
- `12px` (`lg`): Content cards, application list rows, preset tiles.
- `16px` (`xl`): Modals, confirmation dialogs, bottom sheets.
- `9999px` (`full`): Switch tracks, circular avatar badges, floating action buttons.

---

## 5. Components & Interactions

### Buttons
- **Primary**: Solid teal accent fill with high-contrast text (`onAccent`).
- **Secondary**: Surface fill with `borderSubtle` and `textPrimary`.
- **Danger**: Restrained dark coral/crimson background with clear warning intent.
- **Ghost**: Transparent background, subtle press state.
- **Touch Target**: Minimum 48×48 dp height and width.
- **State Feedback**: Activity indicator spinner during asynchronous commits; duplicate submissions prevented.

### Switches
- Modern Android toggle switch with 48×48 dp hitSlop.
- Smooth 150ms animated thumb glide.
- Calming teal fill when active (`accent`), neutral gray track when inactive.
- Accessible role and checked state semantics.

### App Rows
- Native app icon (44×44 dp) without artificial desaturation.
- App name in medium weight, with package name or category underneath.
- Daily allowance and today's usage clearly paired.
- Clean status badge indicating locked or active allowance.

### Modals & Dialogs
- Centered or bottom-sheet layout with 16px rounded corners.
- Dark scrim backdrop (`rgba(0, 0, 0, 0.6)`).
- Clear primary affirmative action paired with a distinct neutral dismiss action.
- Android hardware back button cleanly closes without unintended operations.

### Motion & Haptics
- **Screen Transitions**: Subtle 120ms fade; never replay disorienting entry slides upon tab reselection.
- **Reduced Motion**: Fully respected via `AccessibilityInfo.isReduceMotionEnabled`.
- **Haptics**: Semantic selection and confirmation bursts using `expo-haptics`. Never infer haptic intensity from button title text.

---

## 6. Native Android Surfaces
- **Accessibility Service Blocking Overlay (`BlackoutAccessibilityService.kt`)**: Matches the dark palette (`#121619` canvas, `#1B2126` card, 12dp corner radius, `#EDF1F4` typography, `#91C8BE` teal resume button, and `#F0ADB3` danger badge).
- **Home Screen Widget (`blackout_widget.xml`)**: Cohesive dark canvas with subtle rounded container, teal progress fill, and clean readable typography.
- **PDF & Text Reports (`exportService.ts`)**: Clean, print-friendly white layout with teal highlights, sans-serif typography, and clear tabular layout.
