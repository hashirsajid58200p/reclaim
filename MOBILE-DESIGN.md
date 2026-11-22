# Blackout Mobile Design System: Five-Theme Personalization

See [DESIGN.md](file:///home/hashirsajid58200p/Documents/Coding/Projects/apps/blackout/DESIGN.md) for full design system specification and complete token mapping.

## Quick Token Reference

### Approved Five Color Themes
- **Coral (Default)**: Accent Fill `#E8A08F`, Light Ink `#965043`, Dark Ink `#E8A08F`, On-Accent Text `#2A1714` (7.3:1 AAA)
- **Ocean**: Accent Fill `#8ED3CC`, Light Ink `#276862`, Dark Ink `#8ED3CC`, On-Accent Text `#102D2A` (9.2:1 AAA)
- **Glacier**: Accent Fill `#9CBFF0`, Light Ink `#315D94`, Dark Ink `#9CBFF0`, On-Accent Text `#142438` (8.4:1 AAA)
- **Mint**: Accent Fill `#A9D8B2`, Light Ink `#326343`, Dark Ink `#A9D8B2`, On-Accent Text `#193322` (7.9:1 AAA)
- **Apricot**: Accent Fill `#EDB075`, Light Ink `#8B4C1F`, Dark Ink `#EDB075`, On-Accent Text `#302113` (7.1:1 AAA)

### Shared Neutral Palette
- **Canvas / Background**: `#F7F7F3` (Light) / `#000000` (Dark)
- **Surface / Card**: `#FFFFFF` (Light) / `#000000` (Dark)
- **Surface Raised / Dialogs**: `#FFFFFF` (Light) / `#000000` (Dark)
- **Surface Muted**: `#EFEFEB` (Light) / `#202020` (Dark)
- **Text Primary**: `#202020` (Light) / `#F5F5F2` (Dark)
- **Text Secondary**: `#626260` (Light) / `#B8B8B5` (Dark)
- **Text Tertiary**: `#74746F` (Light) / `#999995` (Dark)
- **Border Subtle**: `#E3E3DE` (Light) / `#3B3B3B` (Dark)
- **Border Control**: `#858580` (Light) / `#777773` (Dark)
- **Chart Secondary**: `#8F8D88` (Light) / `#9F9D98` (Dark) — strictly stone gray, no purple/lavender
- **Chart Tertiary**: `#C8C7C3`
- **Chart Track**: `#E0E0DC` (Light) / `#414141` (Dark)

### Semantic Status (Independent of Accent)
- **Danger / Locked**: `#99222E` (Light) / `#F0A6AF` (Dark)
- **Warning**: `#8F5B1D` (Light) / `#EDB075` (Dark)
- **Success**: `#2C6B4F` (Light) / `#A9D8B2` (Dark)

### Radii Scale
- `button / input`: 12px
- `card / grouped panel`: 16px
- `dialog / modal`: 20px
- `segmented control`: 12px
- `pill / status badge`: 6px
- `full`: 9999px

### Touch Targets
- Minimum 48×48 dp across all interactive elements.

### Typography Scale
- Major Metric: 36 / 44, SemiBold (Inter with tabular numerals)
- Screen Title: 28 / 34, SemiBold (Inter)
- Section Heading: 18 / 24, SemiBold (Inter)
- App Name / Card Title: 16 / 22, Medium (Inter)
- Body: 16 / 24, Regular (Inter)
- Supporting Text: 14 / 20, Regular (Inter)
- Button Label: 15 / 20, SemiBold (Inter)
- Caption: 12 / 16, Regular (Inter)

### Scroll Indicators
- Always hidden via `showsVerticalScrollIndicator={false}` and `showsHorizontalScrollIndicator={false}`.


## Implementation update — 9 October 2026

Inter is bundled in `assets/fonts` and native Android assets. Dark canvas and grouped surfaces are OLED black; borders define groups. The eclipse crescent follows theme contrast and its disc uses the exact theme accent. Daily locks persist until 12:00 AM, with no global suspension or early focus cancellation. Existing navigation is preserved. This implementation was not tested or visually verified, as requested. See `docs/implementation-2026-10-09.md`.
