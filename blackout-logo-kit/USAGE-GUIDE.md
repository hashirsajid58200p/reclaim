# Blackout — Pure Event Horizon

Approved direction: B, Pure Event Horizon (Gargantua). Updated 22 November 2026.

## Identity
The gravitational Einstein photon halo, tilted accretion beam, and central dark singularity express shutting out distractions into quiet focus. Use the symbol as a consistent identifier, without adding clocks, stars, locks or interface controls.

## Files
- `svg/`: editable, filled vector masters. Symbol, outlined wordmark, horizontal and stacked lockups; black, white and five theme variants.
- `png/`: transparent symbol exports from 16 to 1024 px; proportional wordmark and lockup exports at 512, 1024 and 2048 px widths. Source raster renders are also retained.
- `android/res/`: standalone resource package, including adaptive XML, vector foreground, background, monochrome and notification artwork, plus legacy launcher and notification PNG densities.
- `presentation/`: SVG and PNG brand overview.
- `licenses/Work-Sans-OFL.txt`: font license.
- `asset-manifest.json`: file inventory.

## Colors and appearance
| Theme | Accent | Ink on light backgrounds | Ink on accent |
|---|---|---|---|
| Coral, default | #E8A08F | #965043 | #2A1714 |
| Ocean | #8ED3CC | #276862 | #102D2A |
| Glacier | #9CBFF0 | #315D94 | #142438 |
| Mint | #A9D8B2 | #326343 | #193322 |
| Apricot | #EDB075 | #8B4C1F | #302113 |

Use accent-colored symbols on dark #151515 or #272727 surfaces. On light #F7F7F3 or white surfaces, use black/neutral #202020 or the corresponding deeper ink above; pastel accents are reserved for containers and larger decorative artwork. Use white on dark backgrounds. Keep the launcher and store identity Coral with #2A1714 artwork. In-app personalization may recolor the symbol without changing geometry. Android's themed launcher icons use system-selected colors, independently of the five app themes.

## Typography and lockups
Wordmark: title-case Blackout, Work Sans SemiBold, matching the interface family. All SVG wordmarks are converted to paths; installed fonts are not required. Work Sans is licensed under SIL OFL 1.1; the complete license is included. Do not redistribute an altered font under the original name. The artwork is an outline export, not a new font.

Use the horizontal lockup when space permits, stacked in narrow brand placements, and symbol alone in the launcher, widget or tile. Do not put the wordmark in a launcher icon. PNG lockups are cropped to their visible bounds; add clear space in layout.

## Clear space and size
Keep at least 24 units of clear space around the visible symbol on its 256-unit construction grid (about 12% of the visible symbol height). Do not count transparent padding as automatically satisfying a layout's clear space.

Recommended display minimum: 24 px for general UI symbol use; 16 px export is supplied for favicons and constrained contexts and should be inspected at actual device scale. Horizontal wordmark minimum: 120 px total width. Below that, use symbol alone. Print sizes need physical proofing; start at 8 mm symbol height. No Pantone matching or press-proofed CMYK values are supplied.

## Android assets
The adaptive foreground and monochrome canvas is 108 × 108 dp. Essential geometry is centred using a 0.265 scale from the 256-unit master, keeping it within the central 66 dp safe circle. Foreground has no tile, shadow or baked launcher mask. Background is full-bleed Coral. PNG layers are 432 × 432 px (xxxhdpi). Android XML is supplied in addition to SVG; SVG itself is not an Android drawable resource.

`mipmap-anydpi-v26/ic_blackout.xml` provides background and foreground. `mipmap-anydpi-v33/ic_blackout.xml` adds the monochrome layer. Legacy density icons are included. The resource package is not connected to the app manifest. Integration requires referencing `@mipmap/ic_blackout` and selecting the supplied notification drawable, or configuring equivalent Expo assets. Existing app assets have not been replaced.

Google Play art: 512 × 512 px PNG, full bleed, no pre-rounded corners or shadow. Play applies its own treatment. Adaptive and store exports follow the documented dimensions; a real launcher, themed-icon and store-upload check still remains after integration. No Android build or device test was performed for this standalone kit.

Sources checked:
- https://developer.android.com/develop/ui/compose/system/icon_design_adaptive
- https://developer.android.com/distribute/google-play/resources/icon-design-specifications
- https://googlefonts.github.io/Work-Sans/

## Incorrect use
Do not stretch, rotate the crescent, reposition the core, shrink the gap, add a glow or gradient to the master, place pastel artwork on low-contrast light backgrounds, outline the symbol, or introduce another color theme. Avoid crowded photo backgrounds; use a solid container first. Keep monochrome versions genuinely one color.

## Validation and limits
The selected symbol was rendered and visually inspected in monochrome and small-size previews. SVG audits found no symbol failures; wordmark audits flag the original font's diagonal angles and point count, which are preserved intentionally rather than distorted to satisfy geometric heuristics. Wordmarks contain no live text, rasters, filters or external fonts. PNG transparency and output dimensions are checked by the build script. Resource XML is parsed for well-formedness; platform compilation remains an integration check.

This kit does not establish trademark clearance or guaranteed originality. No app behavior, health benefit, certification or competitor endorsement is claimed.
