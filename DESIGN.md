---
name: Space for Attention
colors:
  dark:
    background: '#11151B'
    surface: '#1A2029'
    surfaceRaised: '#222B37'
    surfaceMuted: '#202832'
    textPrimary: '#EDF2F7'
    textSecondary: '#8C9CAE'
    borderSubtle: '#303C4D'
    accent: '#A3BFE1'
    onAccent: '#11151B'
    accentContainer: '#233245'
    onAccentContainer: '#C7DBF0'
    danger: '#F0A6AF'
    warning: '#E8BA82'
    success: '#8FD4B2'
  light:
    background: '#F5F7FA'
    surface: '#FFFFFF'
    surfaceRaised: '#FFFFFF'
    surfaceMuted: '#EEF2F6'
    textPrimary: '#1A2029'
    textSecondary: '#5E6F84'
    borderSubtle: '#DFE5ED'
    accent: '#385D86'
    onAccent: '#FFFFFF'
    accentContainer: '#E6EDF5'
    onAccentContainer: '#2B4A6F'
    danger: '#99222E'
    warning: '#8F5B1D'
    success: '#2C6B4F'
typography:
  headline-hero:
    fontFamily: Work Sans
    fontSize: 44px
    fontWeight: '600'
    lineHeight: 52px
  headline-lg:
    fontFamily: Work Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 30px
  headline-md:
    fontFamily: Work Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  headline-sm:
    fontFamily: Work Sans
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Work Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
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
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  '2xl': 24px
  '3xl': 32px
  '4xl': 40px
---

# Blackout Design System: Space for Attention

## 1. Brand & Philosophy
**Blackout** is an Android-focused digital-wellbeing and mobile self-control application. Its core message is:
> "I can understand my usage and choose where my attention goes."

The visual identity is modeled around the **"Space for Attention"** design language:
- **Restrained Charcoal Canvas**: Charcoal canvas (`#F5F7FA` in light, `#11151B` in dark) eliminates sensory clutter and eye strain.
- **One Desaturated Blue Accent**: A calm, focused slate-blue (`#385D86` in light, `#A3BFE1` in dark) guides the eye strictly to primary progress, selected states, and intentional CTAs.
- **Flat Canvas Hierarchy**: Content lives directly on the canvas with generous 4-unit spacing. Cards are reserved strictly for grouped focus tasks, modals, and settings groups — never wrapping individual rows in repetitive raised cards.
- **Clear Information Hierarchy**: Prominent hero number (44/52), left-aligned section titles (24/30), and comfortable line heights.
- **Zero Gimmicks**: No neon colors, glassmorphism, claymorphism, heavy drop-shadows, fake camera frames, decorative donut charts, or alarm red walls.
- **Ergonomic Radii**: Standardized curve scale (6px indicators, 12px buttons/inputs, 16px cards, 20px dialogs/modals).
- **High Accessibility**: Guaranteed minimum 48×48 dp touch targets across all touchable surfaces.

---

## 2. Color System

### Semantic Tokens

| Role | Light (`#HEX`) | Dark (`#HEX`) | Description |
|---|---|---|---|
| `background` | `#F5F7FA` | `#11151B` | App background canvas |
| `surface` | `#FFFFFF` | `#1A2029` | Standard card and container ground |
| `surfaceRaised` | `#FFFFFF` | `#222B37` | Elevated cards, dialog surfaces |
| `surfaceMuted` | `#EEF2F6` | `#202832` | Subtle track fills, input wells |
| `textPrimary` | `#1A2029` | `#EDF2F7` | Primary titles, metrics, and high-contrast text |
| `textSecondary` | `#5E6F84` | `#8C9CAE` | Supporting labels, descriptions, and metadata |
| `borderSubtle` | `#DFE5ED` | `#303C4D` | Structural hairline dividers and card outlines |
| `accent` | `#385D86` | `#A3BFE1` | Desaturated blue for active progress, selected pills, CTAs |
| `onAccent` | `#FFFFFF` | `#11151B` | High-contrast text on solid blue accent fills |
| `accentContainer` | `#E6EDF5` | `#233245` | Soft blue tint for active status chips |
| `onAccentContainer`| `#2B4A6F` | `#C7DBF0` | Contrast text inside soft blue chips |
| `danger` | `#99222E` | `#F0A6AF` | Lockout state, destructive actions, limit warnings |
| `warning` | `#8F5B1D` | `#E8BA82` | Approaching limit threshold (>=80%) |
| `success` | `#2C6B4F` | `#8FD4B2` | Successfully saved states and completed milestones |

---

## 3. Typography Hierarchy

Blackout standardizes on **Work Sans / Android System Sans-Serif** for all interface text, reserving **Space Mono** strictly for numerical timers:

1. **Screen Hero (`headline-hero`)**: 44px / 52px line height, weight 600.
2. **Section Title (`headline-lg`)**: 24px / 30px line height, weight 600.
3. **Card Title (`headline-md`)**: 18px / 24px line height, weight 600.
4. **Body (`body-lg`)**: 15px / 22px line height, weight 400.
5. **Supporting Body (`body-md`)**: 14px / 20px line height, weight 400 or 500.
6. **Captions (`body-sm`)**: 12px / 16px line height, weight 400.
7. **Button Labels**: 15px / 20px line height, weight 600. Sentence case.
8. **Timer Readouts (`mono-timer`)**: Space Mono, 32–44px, tabular numerals.

---

## 4. Spacing, Radii & Depth

### Strict 4-Unit Spacing Scale
- `4px` (`xs`): Micro-badge padding, gap between icon and label.
- `8px` (`sm`): Tag padding, tight element gap.
- `12px` (`md`): Form control padding, row item spacing.
- `16px` (`lg`): Standard card internal padding, list item gutter.
- `20px` (`xl`): Screen horizontal page margins.
- `24px` (`2xl`): Inter-section spacing.
- `32px` (`3xl`): Hero section margin.
- `40px` (`4xl`): Major section breaks.

### Corner Radii
- `6px` (`sm`): Status badges, small indicators.
- `12px` (`md`): Buttons, search inputs, number steppers.
- `16px` (`lg`): Content cards, focus session containers.
- `20px` (`xl`): Modals, confirmation dialogs, bottom sheets.
- `9999px` (`full`): Switch tracks, circular avatar badges.

---

## 5. Components & Interactions

### Buttons
- **Primary**: Solid blue accent fill (`#385D86` light, `#A3BFE1` dark) with high-contrast text (`onAccent`), 12px radius, minHeight 48dp. Press scale 0.985 (90ms).
- **Secondary**: Surface fill with `borderSubtle` and `textPrimary`.
- **Danger**: Restrained dark coral/crimson background with clear warning intent.
- **Ghost**: Transparent background, subtle press state.
- **Touch Target**: Minimum 48×48 dp height and width.

### Switches
- Accessible toggle switch with 48×48 dp hitSlop.
- Smooth animated thumb glide.
- Blue accent fill when active (`accent`), neutral gray track when inactive.

### App Rows
- Native app icon (40×40 dp) without artificial desaturation.
- App name in medium weight, with package name or category underneath.
- Flat row directly on canvas with hairline border divider.
- Daily allowance and today's usage clearly paired with thin 4px progress gauge.
- Status badge indicating locked or active allowance.

### Navigation Header
- Left-aligned title (24/30) with supporting subtitle (14/20).
- 48×48 dp touch target actions.
- No repeated logos across interior screens.

### Bottom Navigation Bar
- Surface background with subtle top border hairline.
- Sentence-case labels, subtle blue accent container behind active icon, 22px icons.
- No floating pill layout.

---

## 6. Native Android Surfaces
- **Accessibility Service Blocking Overlay (`BlackoutAccessibilityService.kt`)**: Matches the dark palette (`#11151B` canvas, `#1A2029` card, 12dp button radius, `#EDF2F7` typography, `#A3BFE1` blue button, and `#F0A6AF` danger badge).
- **Home Screen Widget (`blackout_widget.xml`)**: Cohesive dark canvas (`#11151B`) with subtle container, blue accent progress fill (`#A3BFE1`), and clean readable typography.
- **PDF & Text Reports (`exportService.ts`)**: Clean, print-friendly layout with blue accent highlights (`#385D86`), sans-serif typography, and clear tabular layout.
