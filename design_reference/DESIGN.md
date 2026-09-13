---
name: Darkroom Instrument
colors:
  dark:
    canvas: '#121110'
    surface: '#1E1B18'
    ink: '#EDEAE2'
    ink-muted: '#948D80'
    hairline: '#332E27'
    amber: '#E0973F'
    locked-red: '#B5453A'
    chart-ink-1: '#EDEAE2'
    chart-ink-2: '#CFCBC1'
    chart-ink-3: '#B2ACA1'
    chart-ink-4: '#948D80'
    chart-ink-5: '#746D62'
    chart-ink-6: '#544E45'
    chart-ink-7: '#332E27'
  light:
    canvas: '#F6F4EF'
    surface: '#FFFFFF'
    ink: '#1B1A17'
    ink-muted: '#726C60'
    hairline: '#DAD6CC'
    amber: '#C1752F'
    locked-red: '#93332B'
    chart-ink-1: '#1B1A17'
    chart-ink-2: '#38352F'
    chart-ink-3: '#555148'
    chart-ink-4: '#726C60'
    chart-ink-5: '#958F84'
    chart-ink-6: '#B7B3A8'
    chart-ink-7: '#DAD6CC'
typography:
  display-lg:
    fontFamily: Newsreader
    fontSize: 40px
    fontWeight: '400'
    lineHeight: 48px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Newsreader
    fontSize: 32px
    fontWeight: '400'
    lineHeight: 38px
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Newsreader
    fontSize: 28px
    fontWeight: '400'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Newsreader
    fontSize: 22px
    fontWeight: '400'
    lineHeight: 28px
    letterSpacing: '0'
  headline-sm:
    fontFamily: Newsreader
    fontSize: 18px
    fontWeight: '500'
    lineHeight: 24px
    letterSpacing: '0'
  body-lg:
    fontFamily: Work Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: Work Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: '0'
  body-sm:
    fontFamily: Work Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-caps:
    fontFamily: Work Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.12em
  mono-timer-lg:
    fontFamily: Space Mono
    fontSize: 44px
    fontWeight: '400'
    lineHeight: 48px
    letterSpacing: -0.04em
  mono-timer-lg-mobile:
    fontFamily: Space Mono
    fontSize: 32px
    fontWeight: '400'
    lineHeight: 36px
    letterSpacing: -0.03em
  mono-stat:
    fontFamily: Space Mono
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: -0.01em
  mono-caption:
    fontFamily: Space Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 14px
    letterSpacing: 0.05em
spacing:
  gutter: 0.75rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system is modeled after the exacting discipline of the photographic darkroom and the inspection light table. It operates not as a playful or gamified habit tracker, but as a deliberate optical instrument — drawing direct cues from mid-century industrial design (Braun, Leica, Dieter Rams) and archival print culture (contact sheets, negative sleeves, technical film margins).

The interface prioritizes focus, intentionality, and tactile restraint. Every screen reflects a flat, mechanical clarity: completely devoid of decorative gradients, blurred scrims, ambient shadows, or soft consumer-facing pill shapes. Instead, spatial structure is governed strictly by hair-thin rule lines, precise tabular data, and editorial typography.

The emotional tone is calm, uncompromising, and archival. Interacting with the product should feel akin to operating a finely machined shutter dial or evaluating 35mm exposures under a magnifying loupe: steady, calculated, and free of digital noise.

**Only one palette source exists: the `colors.dark` and `colors.light` maps in the frontmatter above.** Any color value found anywhere in the codebase that isn't one of these — a leftover Material You token, a navy blue, a brass gold, anything from an earlier pass — is a defect to correct, not a variant to keep.

## Colors

The system uses two dedicated atmospheric palettes representing the physical dualities of film processing:

### Dark Mode — 'The Darkroom' (Default)
Engineered for low-light discipline and minimal visual stimulation:
- **Canvas (Background):** `#121110` (deep matte photographic emulsion charcoal)
- **Surface (Card / Plate):** `#1E1B18` (dense graphite ground)
- **Primary Ink:** `#EDEAE2` (bleached unexposed paper white)
- **Secondary Ink:** `#948D80` (faded exposure lead)
- **Hairline / Rule:** `#332E27` (subdued exposure guide)
- **Accent Active (Safelight Amber):** `#E0973F` (amber wavelength indicating running sessions/in-progress exposures)
- **Accent Locked (Darkroom Red):** `#B5453A` (deep orthochromatic red signaling hard lockouts and restricted applications)

### Light Mode — 'The Light Table'
Engineered to emulate back-illuminated matte inspection surfaces:
- **Canvas (Background):** `#F6F4EF` (unbleached rag paper ground)
- **Surface (Card / Plate):** `#FFFFFF` (pure milky inspection glass)
- **Primary Ink:** `#1B1A17` (carbon print ink)
- **Secondary Ink:** `#726C60` (faded contact margin gray)
- **Hairline / Rule:** `#DAD6CC` (neutral scoring hairline)
- **Accent Active (Safelight Amber):** `#C1752F` (dense sodium amber)
- **Accent Locked (Darkroom Red):** `#93332B` (deep carmine lockout red)

### Usage Rules
- Pure black `#000000` is strictly avoided to preserve paper-like matte texture.
- Accents are functional indicators of physical states: Safelight Amber is restricted to active timers and operational states; Darkroom Red is restricted to hardened blocks and locked applications. Neither is ever used decoratively.

## Data Visualization — The Exposure Ramp

Two accents are not enough colors to tell several tracked apps (or several days) apart on the Home usage ring or the Stats 7-day chart. Rather than introducing arbitrary hues, which would break the instrument premise, both palettes extend into a **seven-step tonal ramp within the ink family itself** — the visual equivalent of a step-wedge exposure test strip, where the same emulsion is shown at seven measured densities.

### Rule
- Rank tracked apps (or days) by usage, descending. Rank 1 gets `chart-ink-1`, rank 2 gets `chart-ink-2`, and so on.
- Anything past rank 6 collapses into a single "remainder" bucket using `chart-ink-7` rather than repeating a color or inventing a new one.
- **Override:** any segment that is currently in a locked state always renders in Darkroom Red regardless of its rank.
- On the Stats 7-day bar chart specifically: today/the selected day uses Safelight Amber, a day that ended in a hard lock uses Darkroom Red, and every other ordinary day uses `chart-ink-4` (the mid-density step) at full strength.

### Ramp values
| Step | Dark | Light |
|---|---|---|
| 1 (brightest in dark / darkest in light — highest rank) | `#EDEAE2` | `#1B1A17` |
| 2 | `#CFCBC1` | `#38352F` |
| 3 | `#B2ACA1` | `#555148` |
| 4 (= Secondary Ink) | `#948D80` | `#726C60` |
| 5 | `#746D62` | `#958F84` |
| 6 | `#544E45` | `#B7B3A8` |
| 7 (= Hairline — remainder bucket) | `#332E27` | `#DAD6CC` |

Ranks 1, 4, and 7 deliberately land exactly on Primary Ink, Secondary Ink, and Hairline — the ramp is built from tokens that already exist elsewhere in the system, not a separate palette bolted on for charts.

## Typography

The typographic hierarchy is tri-cameral, each family dedicated to a distinct functional level:

1. **Newsreader (Editorial display):** Used for session titles, reflective state headings, and primary narrative anchors. Set with literary elegance, breathing natural historical authority into block screens.
2. **Work Sans (Interface utilitarian):** A neutral grotesque used for explanations, options, list items, and system prompts. Captions and status chips strictly use `label-caps` in uppercase with wide tracking (`+0.12em`) to mimic darkroom equipment stampings.
3. **Space Mono (Instrument metrics):** Tabular figures, countdown clocks, interval metrics, and camera-like frame indices (e.g., `EXP. 24/36`, `00:42:19`). Numerical data must always be rendered with Space Mono to guarantee fixed character widths and mechanical precision.

## Layout & Spacing

The layout is built upon a continuous 4px base increment structured as a physical **Contact Sheet Grid**.

### Grid Structure
- **Mobile (Default portrait):** 4-column grid, 16px (`1rem`) outer canvas margins, and 12px (`0.75rem`) gutters.
- **Card Framing:** Content modules align to proportional rectangular frames resembling standard 35mm (3:2) and medium format (1:1 or 6:7) negatives.
- **Micro Spacing:** Element padding inside cards adheres to strict intervals: 12px for compact tiles, 16px for inspection plates.

### Contact Sheet Alignment
Horizontal and vertical dividers align edge-to-edge across modules. When rendering lists of blocked applications or active sessions, rows are delimited by single-pixel grid hairlines rather than whitespace cards, simulating adjacent frames on a continuous roll of film.

## Elevation & Depth

This design system uses a strictly non-skeuomorphic, flat instrument approach with **zero box-shadows** and **zero z-axis blurs**.

- **Planar Hierarchy:** Visual depth is communicated exclusively through surface value shifts (Canvas vs. Plate Surface).
- **Hairline Boundaries:** Depth edges are delineated by 1px solid rule lines. Never use shadows to separate containers from the canvas.
- **Film Frame Overlays:** In active lockout states, overlays are matte and opaque or rendered using 1px interior bounding borders (aperture frames) rather than gradient scrims. Modals appear as framed plates flush against a darkened field.

## Shapes

The shape system enforces razor-sharp corners (`0px` default, with a maximum tolerance of `2px` for nested interactive inputs to prevent anti-aliasing artifacts on high-DPI glass).

- **Buttons, Modals, Cards, and Chips:** Absolute right angles (`border-radius: 0px`).
- **Dividers & Borders:** Sharp, continuous 1px strokes.
- **No Circular Chips or Pill Shapes:** Tags, badges, and status labels must be rendered as crisp rectangular blocks.

## Components

### Buttons
- **Primary Instrument Button:** Solid fill (Primary Ink) with inverted text color. 0px corner radius, 48px height, uppercase `label-caps` typography. High mechanical contrast.
- **Secondary / Outline Button:** Transparent background, 1px hairline border in Primary Ink or Divider color, text in Primary Ink.
- **Emergency Lock / Destructive Action:** 1px border or solid fill using Darkroom Red.
- **Press State:** Inverts foreground and background colors instantly (0ms transition) to mimic an electronic shutter release; no scale down, no ripple effect.

### Two-State Toggle (Shutter Switch)
Rounded iOS-style track switches are prohibited. Render as a single hairline-bordered rectangle split into two labeled compartments, `OFF` and `ON`, in `label-caps`. The active compartment inverts to a solid Primary Ink fill with Canvas-colored text; the inactive compartment stays transparent with Secondary Ink text. State change is an instant fill swap — no sliding thumb, no easing.

### Multi-Position Dial Selector (3+ options)
Same bracket logic as the shutter switch, extended to N equal compartments in one hairline-bordered row, divided by thin internal hairlines (e.g. `SYSTEM | LIGHT | DARK` for theme, or `DAILY | WEEKDAYS | WEEKENDS` for a schedule). Exactly one compartment is ever inverted/active.

### Data Inputs & Shutter Dials
- Numeric entry fields for time duration use `Space Mono` set at 28px or 44px.
- Underlined by a 1px persistent rule that turns to Safelight Amber when focused.
- Native steppers resemble technical barrel markings with fine tick marks spaced at 4px intervals, flanked by two square 40x40px `−`/`+` targets with 1px borders.

### Floating Action Button
One square 56x56px control, solid Primary Ink fill, containing a centered plus glyph in the inverse Canvas color. No shadow, no elevation. This is the single exception to "no bare icons," since its function (add a tracked app) is unambiguous and persistent.

### Bottom Instrument Bar (Navigation)
Three destinations only. Flat Surface/Canvas background, 1px top hairline, no shadow. Each destination pairs a 1.25px-stroke line icon with a `label-caps` text label stacked beneath it. Active destination renders fully in Primary Ink; inactive destinations render in Secondary Ink. This is the one place icon + label travel together, since it's structural wayfinding rather than decoration.

### Contact Frames (Cards)
- Rectangular surfaces with a 1px hairline perimeter.
- Header contains an index counter in `mono-caption` (e.g., `FRAME [01] // BLOCKLIST_ALPHA`) separated from the body by a continuous 1px rule.
- Flat background (Surface color for the active theme).
- Apply this indexed-header convention consistently: the Home usage card, the Stats weekly card, and each Settings group should all carry a `FRAME [NN] // LABEL` header rather than a plain title, so the motif reads as one continuous system rather than a one-off flourish.

### Lists & Blocked Application Rows
- Full-width stacked rows separated by 1px hairlines.
- Left edge: Monospace index (`01`, `02`, `03`).
- Center: App identifier in `body-md` with package label below in `mono-caption`.
- Right edge: State indicator (e.g., `LOCKED` in Darkroom Red or `EXPOSED` in secondary ink).
- No app icon artwork inside rows — identity comes from name and index only, consistent with a contact sheet's plain frame numbering.

### Status Chips & Metadata Badges
Sharp rectangular tags, 1px hairline border, 2px vertical / 6px horizontal padding, uppercase `label-caps`. Exactly three states, no others:
- **Locked:** Darkroom Red border and text, Darkroom Red at 10% opacity fill.
- **Active / Running:** Safelight Amber border and text, Safelight Amber at 10% opacity fill.
- **Idle / Permitted:** Hairline border, Secondary Ink text, no tint fill.

### Checkboxes & Selection Toggles
- Explicitly square (16px × 16px) with a 1px border.
- Selected state: An interior solid 8px × 8px square or a crisp crosshair mark (`×`). Circular radio buttons are prohibited; selection alternatives use square matrix indicators.

### Empty States
No illustration, no mascot, no oversized centered icon. Render as a single `body-sm` line in Secondary Ink, left-aligned inside the same hairline-framed contact frame the populated state would use (e.g. "NO FRAMES EXPOSED YET"), so the layout doesn't shift when the first item appears. A single text-style action may follow directly beneath it.

### Disabled State
Any control that's valid but currently unavailable drops to 40% opacity of its normal state — same border weight and colors, no substitution, no strikethrough.

### Iconography
- Hand-drawn or curved decorative icons are strictly forbidden.
- When necessary, use technical line icons drawn with a uniform 1.25px stroke, sharp intersections, and zero rounded terminal caps.
- Icons never sit next to a text label that already says the same thing, with the single exception of the Bottom Instrument Bar above.

### System Chrome (Android status bar & navigation bar)
The OS status bar and gesture navigation bar backgrounds should match the active theme's Canvas color exactly, with light system icons on the Darkroom theme and dark system icons on the Light Table theme, so the instrument reads edge-to-edge rather than framed by leftover OS chrome.

### Native Lock / Blocked Overlay
The one native (non-React) screen in the app, and it must draw from exactly these tokens — a defect today, since it currently doesn't:
- Background: Canvas (dark palette value, regardless of the app's active theme — a hard lock is always presented as a Darkroom state).
- Plate: Surface (dark).
- Border and locked-app label: Darkroom Red (dark value).
- Remaining-time readout: Primary Ink (dark value), set in Space Mono.
- Secondary caption: Secondary Ink (dark value).
- No icon, no logo — a single hairline-bordered rectangular plate and text only, per the Iconography rule above.
