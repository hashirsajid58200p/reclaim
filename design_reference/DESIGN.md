---
name: Ledger Instrument
colors:
  light:
    canvas: '#F3EFE7'
    surface: '#FAF7F0'
    ink: '#262220'
    ink-muted: '#6B6459'
    hairline: '#DCD5C8'
    brass: '#A67C3D'
    locked-red: '#A8462F'
    chart-ink-1: '#262220'
    chart-ink-2: '#4A4038'
    chart-ink-3: '#6B6459'
    chart-ink-4: '#8C8171'
    chart-ink-5: '#A89A85'
    chart-ink-6: '#C4B9A6'
    chart-ink-7: '#DCD5C8'
  dark:
    canvas: '#17140F'
    surface: '#221E18'
    ink: '#EDE6D8'
    ink-muted: '#9C9284'
    hairline: '#362F26'
    brass: '#C99A4E'
    locked-red: '#C1503A'
    chart-ink-1: '#EDE6D8'
    chart-ink-2: '#D6CBB8'
    chart-ink-3: '#BFB29C'
    chart-ink-4: '#9C9284'
    chart-ink-5: '#7D7364'
    chart-ink-6: '#5E564A'
    chart-ink-7: '#362F26'
typography:
  display-lg:
    fontFamily: Libre Caslon Text
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.01em
  display-lg-mobile:
    fontFamily: Libre Caslon Text
    fontSize: 30px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Libre Caslon Text
    fontSize: 26px
    fontWeight: '400'
    lineHeight: 34px
    letterSpacing: 0em
  headline-sm:
    fontFamily: Libre Caslon Text
    fontSize: 20px
    fontWeight: '400'
    lineHeight: 28px
    letterSpacing: 0em
  body-lg:
    fontFamily: Public Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0.01em
  body-sm:
    fontFamily: Public Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-caps:
    fontFamily: Public Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.12em
  metric-xl:
    fontFamily: IBM Plex Mono
    fontSize: 44px
    fontWeight: '500'
    lineHeight: 48px
    letterSpacing: -0.04em
  metric-xl-mobile:
    fontFamily: IBM Plex Mono
    fontSize: 32px
    fontWeight: '500'
    lineHeight: 36px
    letterSpacing: -0.03em
  data-mono:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0em
  data-mono-bold:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: 0.02em
spacing:
  gutter: 0.75rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

The design system operates at the intersection of a mid-century Braun precision device and an 18th-century maritime chronometer logbook. Designed strictly for mindful friction and intentional digital detox, the interface intentionally rejects modern software ephemera: no synthetic blurs, no skeuomorphic soft bevels, no bubbly rounded corners, and no gamified celebration states.

The emotional signature is stoic, tactile, and permanent. The UI behaves like calibrated instrument metal placed against heavyweight cotton-rag paper. It evokes quietude, discipline, and uncompromising archival permanence. Interactions must feel measured and deliberative, prioritizing legible tabular records over dopamine-inducing animations.

**Only one palette source exists: the `colors.light` and `colors.dark` maps in the frontmatter above.** Any other color value found anywhere in the codebase (a different hex for "dark background," a leftover Material You token, a stray blue or purple) is a defect, not a variant, and must be corrected to match this file.

## Colors

The system employs two calibrated operational modes mirroring physical instrument contexts:

### Light Palette ("Ledger Paper")
- **Canvas (`#F3EFE7`)**: Unbleached bone-paper backdrop providing a low-strain, warm ground.
- **Surface (`#FAF7F0`)**: Crisp archival bond paper tier for active data fields, ledger rows, and meter housings.
- **Text / Primary Ink (`#262220`)**: Deep burnt umber-black, delivering high contrast without the clinical glare of `#000000`.
- **Faded / Secondary Ink (`#6B6459`)**: Weathered carbon ink for timestamps, metadata, and structural markings.
- **Hairline Rule (`#DCD5C8`)**: 1px structural separator matching physical ledger book ruled lines.
- **Active Brass (`#A67C3D`)**: Polished instrument accent signaling live states, active tracking, and focal indicators.
- **Locked Red (`#A8462F`)**: Oxide ink denoting locked device state, restricted apps, and strict boundaries.

### Dark Palette ("Night Ledger")
- **Canvas (`#17140F`)**: Deep espresso night watch background.
- **Surface (`#221E18`)**: Smoked oak tier for panels and counters.
- **Text / Primary Ink (`#EDE6D8`)**: Bleached vellum foreground ink.
- **Faded / Secondary Ink (`#9C9284`)**: Soft ash for secondary metrics and axis marks.
- **Hairline Rule (`#362F26`)**: Incised grid rule.
- **Active Brass (`#C99A4E`)**: Illuminated brass register.
- **Locked Red (`#C1503A`)**: Distant beacon oxide red.

Color is treated exclusively as mechanical indication. Gradients, saturation bursts, and semi-transparent color washes are forbidden. **Brass and Locked Red are semantic, not decorative** — Brass always means "active / allowed / in progress," Locked Red always means "locked / restricted / over limit." Never use either color for something that isn't one of those two states.

## Data Visualization — The Ink Ramp

This is the piece the previous pass was missing: when the Home dashboard shows a multi-segment usage ring for several tracked apps at once, or the Stats screen shows a 7-day bar chart, two functional accents are not enough colors to tell every segment apart. The fix is not to add random hues — it's a **single tonal ramp within the existing ink family**, ordered by rank. This stays disciplined (it's still monochrome ink, just at seven measured densities) instead of turning into a rainbow chart, which would break the whole "instrument, not app" premise.

### How it works
- Sort the segments (apps, or days) by usage, descending.
- Assign colors from the ramp below in order: rank 1 gets `chart-ink-1`, rank 2 gets `chart-ink-2`, and so on.
- If there are more than 7 segments, everything past rank 6 collapses into a single "Other" bucket using `chart-ink-7` (the lightest/faintest tone) rather than repeating or inventing new colors.
- **Exception:** if a specific segment (an app, or a day) is currently in a *locked* state, it always renders in Locked Red regardless of its rank in the ramp. Locked status overrides rank-based ink.
- On the Stats 7-day bar chart specifically: the currently selected/today bar uses Brass, a day that ended in a hard lock uses Locked Red, and every other ordinary day uses `chart-ink-3` (the mid-tone) at full opacity — not the full 7-step ramp, since days aren't ranked by usage the way apps are.

### Ramp values (already listed in frontmatter, repeated here for reference)
| Rank | Light | Dark |
|---|---|---|
| 1 (most used / darkest in light, brightest in dark) | `#262220` | `#EDE6D8` |
| 2 | `#4A4038` | `#D6CBB8` |
| 3 | `#6B6459` | `#BFB29C` |
| 4 | `#8C8171` | `#9C9284` |
| 5 | `#A89A85` | `#7D7364` |
| 6 | `#C4B9A6` | `#5E564A` |
| 7 / "Other" (lightest in light, darkest in dark) | `#DCD5C8` | `#362F26` |

Note the ramp deliberately reverses direction between themes: in light mode, prominence = darker; in dark mode, prominence = lighter. This keeps rank 1 always the highest-contrast segment against its own canvas.

## Typography

The typographical hierarchy is strictly disciplined across three distinct roles:

1. **The Logbook Author (`Libre Caslon Text`)**: Used for page titles, section headers, and philosophical prompts. Grounded, scholarly, and permanent.
2. **The Instrument Frame (`Public Sans`)**: Used for UI structure, status readouts, controls, and body documentation. All structural labels, section headers, and button states must be set in all-caps with generous tracking (`0.12em`).
3. **The Chronometer Register (`IBM Plex Mono`)**: Used for durations, countdown clocks, timestamps, byte-counts, and ledger row figures. Always rendered with tabular figures to ensure razor-sharp vertical alignment across data columns.

## Layout & Spacing

The layout is driven by a strict ledger grid. Mobile views adhere to a rigid 4-column framework; tablet and expanded viewports shift to an 8-column layout. Elements never float loosely; they dock against structural 1px hairlines.

### Alignment and Margins
- **Margin Rhythm**: 16px outer margin on mobile, expanding to 24px on tablets.
- **Rhythm**: Internal spacing relies exclusively on 4px base increments (`4px`, `8px`, `16px`, `24px`, `40px`).
- **Dense Grid Alignment**: Where data meets timeline (e.g., daily lock records), horizontal rules (`Hairline`) must align flush from margin to margin, creating the sensation of an open balance ledger.

## Elevation & Depth

This system operates under zero optical elevation. Drop shadows, directional cast shadows, inner bevels, and atmospheric blurs are explicitly disallowed.

Depth is communicated solely through:
- **Hairline Framing**: Exactly 1px borders dividing canvas from surfaces and separating stacked ledger rows.
- **Surface Nesting**: Contrast between Canvas and Surface tiers.
- **Inverted Inks**: Active interactive states invert background and text colors (e.g., solid Ink with Surface glyphs) rather than lifting off the page.
- **Stamping / Inscription**: Locked conditions render with a solid 1px Locked Red perimeter to indicate an unbroken seal.

## Shapes

All structural elements, containers, buttons, indicators, and chips are constructed with a pure **0px border radius** (absolute rectangular geometry).

Where ergonomic tactile targets necessitate minute softening (e.g., thumb toggles or system switches), a strict maximum corner radius of **2px** is permitted. Radii beyond 2px, including modern pill containers, circular app badges, and rounded sheets, are prohibited. The visual language relies entirely on precision-milled angles and rectangular frames.

## Components

### Buttons
- **Primary ("Commit Instrument")**: 0px border-radius, 1px solid border matching ink color. In idle state: background `Ink`, label in `Surface`, set in `label-caps`. When pressed, inverts instantly without spring or bounce animations.
- **Secondary ("Inspect Log")**: Transparent background, 1px solid `Hairline` border, text in `Ink`.
- **Destructive / Strict Lock**: 1px solid `Locked Red`, text in `Locked Red`. On press, fills with solid `Locked Red` and swaps text to `Canvas`.

### Chips & Filters
- Compact rectangular frames (0px radius) with 1px `Hairline` outlines.
- Height: 24px. Padding: 0 8px.
- Selected state: solid `Ink` fill with `Surface` text, prefixed by an ASCII bracket indicator `[X]`.

### Toggle / Switch (binary)
Standard rounded-track switches are prohibited. Use a **mechanical bracket control**: a single rectangular frame split into two labeled halves, `OFF` and `ON`, each in `label-caps`. The active half receives a solid `Ink` (light mode) / `Bone` (dark mode) fill with inverted text; the inactive half stays transparent with muted ink text. No sliding thumb, no animation beyond the instant fill swap.

### Segmented Selector (3+ options)
Same bracket logic as the binary toggle, extended to N compartments in a single hairline-bordered row (e.g. theme `SYSTEM | LIGHT | DARK`, or a schedule selector `EVERYDAY | WEEKDAYS | WEEKENDS`). Exactly one compartment is ever active/inverted at a time. Compartments are equal width, divided by 1px internal hairlines.

### Stepper Control (numeric input)
Used for daily allowance minutes and Night Watch time. A monospace numeric readout (`metric-xl` or `data-mono-bold` depending on context) sits centered between two square 1px-bordered buttons (`−` and `+`), each a fixed touch target no smaller than 40x40px. No icon fill, no color change on the buttons themselves — press state inverts the pressed button only.

### Floating Action Button
A single square (0px radius) button, fixed 56x56px, solid `Ink` fill (light) / `Bone` fill (dark), 1px border matching its own fill color, containing only a centered plus glyph in the inverse color. No shadow, no elevation, no secondary FABs. This is the one place a bare icon with no label is acceptable, since its function (add an app) is unambiguous and persistent across the Home screen.

### Bottom Navigation Bar
Three destinations only (Home, Stats, Settings). Flat `Surface`/`Canvas` background with a 1px top hairline — no shadow. Each destination is a 1.25px-stroke line icon (19px) stacked above an uppercase `label-caps` text label. Active destination: full `Ink`/`Bone` for both icon and bold label. Inactive: `Ink-muted`/secondary tone for both, regular weight. Icon and label always travel together here — this is the one navigational exception to the "no decorative icons" rule elsewhere, since it's structural wayfinding, not decoration.

### Status Pills / Tags
Rectangular tag (0px radius), 1px border, `data-mono-bold` uppercase text, sized to content with 8px horizontal padding. Three states only: **Locked** (`Locked Red` border + text, transparent fill), **Active/Running** (`Brass` border + text, transparent fill), **Permitted/Idle** (`Hairline` border + `Ink-muted` text). No fourth color is ever introduced for a pill.

### Chronometer Displays & Countdowns
- Centerpiece display using `IBM Plex Mono`.
- Large tabular digits (`metric-xl`) centered within a bordered rectangular gauge plate.
- Secondary tick marks rendered via subtle vertical hairlines spaced strictly by 8px increments.

### Ledger Lists & Data Rows
- Spanned edge-to-edge with a bottom 1px `Hairline`.
- Left-aligned timestamp (`IBM Plex Mono`), center descriptive application name (`Public Sans`), and right-aligned duration metric (`IBM Plex Mono`).
- Striped alternating states are avoided; rows rely on hairline boundaries and consistent vertical rhythm (`space-md` top and bottom padding).
- Applications are identified by name and monospace status only — no app icon artwork inside list rows, to keep the roster reading like a manifest rather than an app drawer.

### Checkboxes & Radio Controls
- **Checkbox**: 14x14px square box, 1px solid `Ink`. Checked state displays a solid inner square (8x8px) centered within the box — never a swooping vector checkmark.
- **Radio Selector**: 14x14px square box (retaining pure angles). Active state reveals a central crosshair `+` or solid 6x6px `Brass` inner square.

### Text Inputs
- Flat `Surface` background with a mandatory bottom 1px solid line (`Ink` at rest, `Brass` on focus).
- Inactive helper labels sit above the field in `label-caps` (`Ink-muted` color).
- Active cursor is a solid 1px non-blinking or sharp-interval block cursor.
- Placeholder text uses `Ink-muted` at the same monospace or body weight as the eventual input value.

### Empty States
No illustrations, no mascots, no oversized centered icon. An empty list (e.g. "no apps tracked yet") renders as a single line of `body-sm` text in `Ink-muted`, left-aligned inside the same hairline-framed container the populated list would use, so the layout doesn't visually collapse or shift when the first item is added. A single secondary-style text action (e.g. "Add your first app") may follow directly beneath it.

### Disabled State
Any control at rest but currently unavailable (e.g. a locked app's edit button) drops to 40% opacity of its normal state — same border weight, same colors, no color substitution or added strikethrough styling.

### Cards & Grouping
- Framed in 1px `Hairline` with a `Surface` background.
- Header segments inside cards are demarcated by an internal 1px horizontal rule separating the card title from its contents. No card casting or floating overlays.

### System Chrome (Android status bar & navigation bar)
The OS status bar and gesture navigation bar backgrounds should match the current theme's `Canvas` color exactly (not a default black/white), with light system icons on the dark theme and dark system icons on the light theme, so the instrument feels edge-to-edge rather than framed by leftover OS chrome.

### Native Lock / Blocked Overlay
This is the one native (non-React) screen and it must draw from exactly the same tokens as everything else — it currently does not, and that's a defect to fix, not a separate design:
- Background: `Canvas` (dark mode value, since the overlay is always presented in the dark palette regardless of the app's active theme — a hard lock reads better as a night-watch stamp).
- Card/plate: `Surface` (dark).
- Border and locked-app label: `Locked Red` (dark value).
- Body text / remaining-time readout: `Ink` (dark value), in `IBM Plex Mono`.
- Secondary caption text: `Ink-muted` (dark value).
- No icon, no logo, no illustration — text and a single hairline-bordered rectangular stamp only, consistent with the Ledger Lists rule against decorative iconography.
