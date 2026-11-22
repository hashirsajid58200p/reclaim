# Blackout implementation pass — 9 October 2026

Implemented at the user's request without tests, builds, previews, screenshots, or device verification. The previous 79-test result predates this pass and does not validate these changes.

## Requested fixes

- Lock notifications are delivered once per app per local day, persisted across service restarts. Visible overlay refreshes do not replay haptics, relock the package, or restart dismissal timers.
- Calendar numbers use Inter with explicit centering, tabular numerals and Android font padding disabled.
- Notifications use clearer app-specific copy, stable package-tagged IDs, quieter summary channels and silent ongoing status. Warnings reflect actual remaining minutes. Daily reset clears old app notices, respects preferences and avoids empty summaries.
- Home uses the same three permission requirements as onboarding and Settings: usage access, overlays, accessibility. Legacy device admin is optional.
- Added space between the donut hero and App activity.
- Weekly chart labels stay inside bars: vertical for tall bars, compact horizontal for short bars. Chart scale now occupies its full available plotting area.
- Removed the global suspension control and disabled the native suspension API. Old paused preferences migrate to active enforcement. Banking/focus exclusions cannot bypass reached daily or category limits.
- Bundled four Inter weights and licenses for offline use; native overlays use the same fonts. All main dark surfaces are OLED black.
- Countdown is a non-interactive 52dp circle at the top left, below the status bar, with only its number. Its deadline uses monotonic elapsed time.
- Eclipse crescent follows light/dark text contrast; inner disc uses the exact selected theme accent. Horizontal branding uses Inter.

## Related repairs

- Shared app artwork component handles URI failures, embedded artwork and neutral vector fallback across Home, activity, Add app and Settings. Native lock and clock emoji/text glyphs were replaced with vector drawables.
- Foreground usage snapshots are shared and overlapping calls coalesce. A single poller handles tracked allowances under the same mutex as user edits, with a midnight boundary guard. Weekly history refresh is throttled separately.
- Settings writes merge against persisted settings under the mutation mutex, preventing stale full-object writes from overwriting newer preferences.
- Native daily locks survive stale JS sync lists, removal from incoming arrays and snapshot restores. JavaScript hydrates native lock state; allowance changes/removal check fresh usage.
- Backup restore refuses to overwrite active daily locks. Native snapshot restoration no longer overwrites canonical merged locks.
- Historical totals and app breakdowns use one event-reconstructed, calendar-day-clipped method. Query failures propagate as errors instead of fabricated empty data. Permission revocation is rejected natively.
- Activity pages show retrieval errors with retry; historical selection and live today refresh independently. The 30-day range refreshes at local day boundaries and today's heatmap total stays live.
- PDF exports do not manufacture zero-usage days after query failures, and failure to save the requested filename is an export failure.
- Focus sessions cannot be shortened/cancelled via Home or Quick Settings; daily locks remain until 12:00 AM independently of focus duration. Native overlay copy differentiates focus expiry from daily locks and avoids invented usage figures.
- Settings header respects safe-area insets. Button text can wrap. Reduced-motion settings are observed by buttons, switches, dialogs and progress fills. Progress fills use a native-driven transform instead of JS-driven width animation.

## Scope and status

Existing routes and tab order are preserved: onboarding → permissions → Home; Home / Your activity / Settings, with Add app entered from Home. No new navigation framework or speculative features were introduced.

All changes are implementation-only and unverified. Native changes and bundled Android fonts require a new native build; a JavaScript refresh alone cannot apply them. Physical notification behavior, OEM permission behavior, installed font rendering, overlays, midnight transitions, large text and historical data availability remain for the user's verification. This pass does not establish that the app is bug-free.
