# Blackout audit — 8 October 2026

## Scope and confidence

Report only: no application code changed. Reviewed the six screen implementations, app/context/navigation, theme and shared components, storage/native bridge/export/haptics services, Android usage and enforcement code, receivers, notifications, widget/tile, configuration plugin and tests. This is a source audit, not a claim that every runtime path or dependency is safe.

TypeScript compilation passed. Jest passed: 9 suites, 66 tests. Android compilation/unit tests could not run: Gradle attempted to write its wrapper lock in a read-only cache. ADB could not start its server in the sandbox, so no phone, logcat, vibration, PDF rendering or frame-rate verification was possible. Passing JavaScript tests does not validate native enforcement.

**Confirmed** means the cited code demonstrates the behavior or missing implementation. **Risk** means a credible failure path needs a focused reproduction. **Unverified symptom** means the user's observation is recorded but its complete cause has not been established. High = incorrect enforcement/data or broken important action; Medium = misleading behavior/usability/performance; Low = polish/maintenance. Line references identify entry points, not necessarily the entire affected function.

## Highest-priority findings

### 01 — A failed installed-app query can delete saved limits

**High · confirmed failure path.** `src/context/AppContext.tsx:261` and `src/services/nativeBridge.ts:195`.

The bridge converts installed-app retrieval failures into an empty list. With auto-clean enabled by default, refresh filters saved packages against that empty list, persists the shortened list and synchronizes it to native enforcement. An unavailable query therefore becomes indistinguishable from uninstalling every app. User-created limits can disappear. Return an explicit query failure, preserve saved records on failure, and clean only after a successful inventory. Verify by forcing the native query to reject with several limits saved.

### 02 — Blocked overlay immediately sends the user Home

**High · confirmed.** `android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt:160`, `:376`.

Enforcement calls `sendToHome()` immediately; launcher detection schedules hiding roughly 400 ms later. The five-second timeout is a fallback dismissal, not a five-second readable minimum. This explains the rapidly disappearing screen. The reported crash remains unverified: navigation to Home must not be described as a proven crash. Keep the blocking surface visible for the requested minimum, prevent interaction with the blocked app, and navigate/dismiss through one controlled state machine. Test repeated reopen, Back, Home and app switching.

### 03 — Notification Grant has no native request implementation

**High · confirmed.** `src/services/nativeBridge.ts:233`; `android/app/src/main/java/com/blackout/app/BlackoutModule.kt`.

JavaScript checks for `requestNotificationPermission`, but that method is absent from the Kotlin module. Its fallback returns true without requesting permission. The screen can offer an action that never opens Android's runtime permission dialog. Implement a real request and recheck its result; denial and settings-disabled states must remain accurately represented. Android's requirements: [notification permission](https://developer.android.com/develop/ui/views/notifications/notification-permission).

### 04 — Countdown and daily locking disagree about consumed time

**High · confirmed.** `BlackoutAccessibilityService.kt:471`, `:846`.

Daily enforcement subtracts `initialUsageMs`; countdown takes raw device usage versus stored usage plus a session duration. If a limit is added after prior usage, warning/countdown can finish before the newly granted allowance is consumed. The session estimate may also duplicate usage already incorporated in the stored value. Use one elapsed-usage calculation for display, warnings, countdown and final blocking. Reproduce by using an app first, then adding a new allowance.

### 05 — Countdown omits the active-day schedule check

**High · confirmed.** `BlackoutAccessibilityService.kt:846`.

Countdown selects the effective daily/weekend limit but does not check whether the app's schedule is active today. Its runnable ultimately invokes enforcement. An inactive-day app can consequently enter warning/countdown logic contrary to its configured schedule. Apply the same schedule gate as normal enforcement and test weekday-only limits on weekends.

### 06 — Periodic enforcement does not cover focus/category limits

**High · confirmed coverage gap.** `BlackoutAccessibilityService.kt:274`, `:394`.

The periodic safety loop checks individual app locking and countdown. Focus and category enforcement are handled in accessibility event paths. Starting focus while another app stays open, or crossing a category allowance without switching windows, can leave enforcement waiting for an event. All active restriction types need the same periodic decision path. Test a continuously open app through both thresholds.

### 07 — Today tracking cannot reconstruct sufficiently old open sessions

**High · confirmed boundary limitation.** `SecurityHelper.kt:390`, `:404`.

The event reconstruction starts only one minute before midnight. An app opened earlier on the previous day and left foreground past midnight may have no resume event in that window; the morning portion is then missing until a later event establishes the foreground app. Persist or reconstruct the starting foreground state and clip time to the selected day. Test an uninterrupted session spanning midnight.

### 08 — Native session fallback can charge stale foreground time

**High · risk.** `BlackoutAccessibilityService.kt:367`, `:274`, `:861`.

Session timing is initialized from window events, while safety checks can fall back to `currentForegroundPackage` when the active root is unavailable. Countdown adds elapsed wall-clock session time. A stale package/session during screen-off, lock-screen or root-loss transitions can therefore produce premature warnings or locks. Verify with the screen off and with permission/system windows. Foreground identity and screen-interactive state must both be valid before advancing usage.

### 09 — Native and JavaScript stores can overwrite each other

**High · risk.** `AppContext.tsx:261`, `:400`; `SecurityHelper.kt:564`.

Native enforcement modifies its JSON, while JavaScript refresh/polling writes complete copies from AsyncStorage/state. There is no shared revision or serialized transaction spanning these writers. A stale refresh can overwrite native lock state or a newly edited limit. Establish a canonical owner and reconcile changes with versions/transactions. Test edits, native locking and app resume occurring together.

### 10 — Reboot is treated as a midnight reset

**High · confirmed.** `MidnightResetReceiver.kt:14` and its manifest boot registration.

The receiver resets locks regardless of the incoming action or whether a new local day began. A same-day reboot clears native lock flags and usage baselines. Subsequent live checks may relock, but there is still a reset/reconciliation inconsistency. Boot should restore state and schedule the next boundary; reset only when the stored local date has changed. Test reboot after an allowance is exhausted.

## Notifications, permissions and feedback

### 11 — Device administrator remains a mandatory onboarding gate

**High · confirmed product mismatch.** `AppContext.tsx:217`, `:230`; `src/screens/PermissionsScreen.tsx`.

Startup's all-permissions result still requires Device administrator. The permissions screen also retains it as required, even though the user requested removing prevent-uninstall complexity. Removing Settings UI alone has not removed the requirement. Audit the receiver, native checks, onboarding gate and configuration plugin together; do not silently force admin access for basic monitoring.

### 12 — Disabling midnight notices stops warning deduplication reset

**High · confirmed.** `BlackoutNotificationManager.kt:151`.

The reset-notice preference is checked before `warnedPackagesToday.clear()`. If reset notices are disabled while the process survives across days, warning history survives too and later daily warnings can be suppressed. Daily notification bookkeeping must reset independently of whether a reset message is sent. Test warning on two consecutive days with reset notices disabled.

### 13 — Warning marked delivered before posting succeeds

**Medium · confirmed.** `BlackoutNotificationManager.kt:98`.

The package is added to the warned set before notification posting. A denied permission or posting failure can consume the warning opportunity; granting permission afterward does not necessarily retry. Record successful delivery separately from attempted delivery, and scope deduplication to a date.

### 14 — Notification permission status is incomplete

**Medium · confirmed.** `BlackoutModule.kt`, `hasNotificationPermission`.

Checking POST_NOTIFICATIONS on newer Android versions does not establish whether app notifications or the relevant channels are enabled. Older devices also need meaningful notification-enabled checks. Show actual availability and offer the appropriate system settings action rather than declaring the feature ready from one permission bit.

### 15 — Several notification paths bypass user preferences

**Medium · confirmed inconsistency.** `BlackoutAccessibilityService.kt`, `updateLockedAppNotification`; `BlackoutNotificationManager.kt`, status/watchdog/weekly methods.

There are separate legacy and newer notification paths. They do not all share the Settings preference gates or a single status model. Audit each producer against each toggle; opening a locked app and watchdog/weekly activity must not unexpectedly ignore the selected notification posture.

### 16 — Countdown has no per-second sound or haptic

**Medium · confirmed missing requirement.** `BlackoutAccessibilityService.kt:259`.

Each tick updates text and schedules the next runnable. It does not emit the requested sound or haptic. Final-block feedback is not equivalent to countdown feedback. Add one bounded tick event per displayed second, respect sound/vibration preferences, and cancel feedback immediately when the countdown stops.

### 17 — Countdown has competing timing writers

**Medium · risk.** `BlackoutAccessibilityService.kt:259`, `:895`.

A runnable decrements an integer while safety/event checks recompute and update remaining seconds. This can create jumps or redundant overlay updates. A single monotonic deadline and one renderer should own the countdown. The reported top-left glitch still needs device reproduction, including insets, orientation and repeated app switches.

### 18 — Missing vibration is not explained by an absent permission

**Unverified symptom; investigation required.** `BlackoutModule.kt:653`; `src/services/haptics.ts`; `AndroidManifest.xml:9`.

VIBRATE is declared and native vibration code exists, including predefined effects and explicit waveforms. Do not claim vibration has not been implemented. Check the actual installed build/module registration, native preference, vibrator availability, device/system feedback settings and effect support. JavaScript silently issuing a bridge call is not proof that physical feedback occurred. The Settings test also invokes direct RN vibration, so test that independently.

## Data integrity, history and export

### 19 — Historical totals use a different accounting method

**High · confirmed consistency risk.** `BlackoutModule.kt:312`, `:402`, `:811` versus `SecurityHelper.kt:390`.

Today is event-reconstructed; older days use INTERVAL_DAILY aggregate records. Timestamp-overlap checks do not clip an aggregate to the requested day, and taking the maximum record per package can discard distinct records. Android explicitly permits aggregate query boundaries to expand to whole intervals: [UsageStatsManager](https://developer.android.com/reference/android/app/usage/UsageStatsManager). Use a consistent day-clipped method and compare today immediately before/after it becomes historical.

### 20 — Historical day duration assumes every day is 24 hours

**Medium · confirmed.** `BlackoutModule.kt:335`, `:415`, `:839`.

End times are constructed by adding 24 hours. Local daylight-saving transitions produce 23- or 25-hour days. Calculate the next local calendar midnight instead. This matters for users outside the current Pakistan timezone and after timezone changes.

### 21 — Uninstalled apps can disappear from historical reports

**Medium · confirmed filtering behavior.** `BlackoutModule.kt`, historical result/package filtering.

Historical records are filtered using the current installed/launchable app inventory. Removing an app can remove its past activity from the visible report, altering apparent historical totals. Retain historical identity separately or include unavailable packages with a stable fallback name/icon.

### 22 — Query failure is presented as zero/empty usage

**High · confirmed.** `src/services/nativeBridge.ts`, history retrieval catches; `StatsScreen.tsx:173`, `:222`, `:540`.

Several bridge methods convert failures into empty lists. Screens and export then cannot distinguish unavailable data from no usage. A PDF may consequently certify zero activity when retrieval actually failed. Carry explicit success/error/completeness status; never silently turn a permission/query failure into a valid zero report.

### 23 — Calendar totals and selected-day app list refresh differently

**Medium · confirmed.** `StatsScreen.tsx:139`, `:143`, `:186`.

The monthly calendar loads on mount while current app usage refreshes repeatedly. Today's calendar total can remain stale while its app list changes. Refresh or derive today's total from the same live snapshot; date, total and breakdown must agree.

### 24 — Expanded calendar app list resets during live refresh

**Medium · confirmed.** `StatsScreen.tsx:186`.

The effect resets expansion and depends on live today usage as well as selection. Polling can collapse “Show remaining apps” without the user changing the date. Reset expansion only when the selected day changes, and keep live updates from changing navigation/expansion state.

### 25 — Export failure can close the sheet without explaining failure

**Medium · confirmed.** `StatsScreen.tsx:556`; `src/services/exportService.ts:659`.

The export service returns false for failures/unavailable sharing, but the caller does not check that result. Some errors only reach console output. Keep the sheet open with a useful retry/error state unless export actually succeeds.

### 26 — Required PDF filename is not guaranteed

**Medium · confirmed.** `exportService.ts:628`.

If copying to the required `Screen Time (Date From-Date To).pdf` path fails, export falls back to the temporary URI. Sharing may work with the wrong filename. Treat exact naming as part of successful export, or report the failure clearly. Validate a same-day range and a multi-day range with a real generated file.

### 27 — Legacy PDF path manufactures historical breakdowns

**High if invoked · confirmed dormant-path defect.** `exportService.ts:669`, `shareLedgerAsPdf`.

The legacy export path reuses current tracked-app usage as historical breakdown data. This is not a valid historical report. It appears separate from the current range export; do not claim the active button necessarily uses it. Remove the dead path if unused or require genuine per-day records before allowing it to generate reports.

### 28 — Midnight range can become stale while Stats remains mounted

**Medium · risk.** `StatsScreen.tsx:340`, calendar/date memoization.

Date-range state is derived at mount or from data changes rather than a guaranteed local-day transition. Leaving the screen open across midnight can keep old range labels/index mappings while new usage updates. Add date-boundary refresh and verify timezone/day changes without restarting the app.

## UI, interaction and performance

### 29 — Stats/Settings request font names that are not registered

**High visual consistency issue · confirmed.** `App.tsx:115`; `StatsScreen.tsx:588` and subsequent styles; `SettingsScreen.tsx`.

Fonts loaded use names such as `WorkSans_400Regular` and `WorkSans_600SemiBold`; many styles use `WorkSans-Regular`, `WorkSans-Bold`, `WorkSans-SemiBold` and `WorkSans-Medium`. Those aliases are not registered. System fallback can explain inconsistent weight, width and spacing. Centralize actual registered family names and load every required weight. Compare all three main screens after a clean install.

### 30 — Home donut still has at most four segments

**Medium · confirmed missing requirement.** `HomeScreen.tsx:289`, `:313`.

The implementation takes three major apps and combines the rest. It does not show individual app segments up to the requested maximum of ten. Choose a clear overflow rule that preserves the displayed total and supports tapping every visible segment. Do not silently omit usage just to fit the chart.

### 31 — Donut filters can make its proportions disagree with the total

**Medium · confirmed.** `HomeScreen.tsx`, validDeviceApps/donutSlices.

The slices exclude short usage while the headline total includes broader device usage; a small remainder can also be dropped. Normalizing only retained slices makes the ring represent a different denominator. Define whether small usage is aggregated or included, then reconcile the ring against the number in its center.

### 32 — Unnecessary chart instruction remains

**Low · confirmed.** `HomeScreen.tsx:494`.

“Tap a segment for app usage” is still rendered, contrary to the explicit removal request. Remove the visible line while retaining accessible interaction descriptions.

### 33 — Stats selected tabs hardcode brown

**Medium · confirmed.** `StatsScreen.tsx:626`, `:660`.

The selected dark tab uses `#3A2B24` regardless of the selected theme. This is a direct cause of the reported brownish state and drifts from Home/Settings personalization. Use a shared semantic selected-control token with tested contrast in all five themes and both appearances.

### 34 — Calendar is a rolling history grid, not the requested complete future-padded grid

**Medium · confirmed requirement gap.** `StatsScreen.tsx:359`.

Cells add leading weekday blanks and actual historical days; they do not add trailing disabled future placeholders. Clarify the intended calendar model before implementing: rolling last 30 days already contains 30 past/current dates; a month-style grid contains variable dates and possibly future dates. Do not label fabricated future days as historical usage. Centered labels need screenshot verification; this audit does not assert misalignment solely from an older screenshot.

### 35 — Weekly values are still above bars

**Low · confirmed missing requirement.** `StatsScreen.tsx:929`, weekly chart label rendering.

The requested inside-bar vertical labels have not been implemented. Small bars cannot reliably contain rotated text, so define a readable small-value fallback and accessible equivalent rather than clipping the number.

### 36 — Emergency unlock promises an action the policy rejects

**Medium · confirmed.** `HomeScreen.tsx:244`; `storage.ts:324`.

The UI offers “Emergency unlock”, but storage explicitly refuses unlocking during the active lock period and native policy also refuses it. Decide whether early unlock is a real feature or remove the misleading action. A predictable refusal after confirmation is a broken interaction.

### 37 — Focus cancellation differs between Home and Quick Settings

**Medium · confirmed.** `HomeScreen.tsx:733`; `BlackoutTileService.kt:18`.

Home offers to end focus early; Quick Settings declares strict mode with no bypass. The product has two conflicting policies. Define one cancellation rule, communicate it consistently, and enforce it in native and JavaScript paths.

### 38 — Polling writes state even when reset made no change

**Medium · confirmed.** `storage.ts:160`, `:218`; `AppContext.tsx:401`.

The reset helper always returns a new mapped array. Polling uses array identity to set `hasUpdates`, so unchanged data still gets saved, set in state and synchronized every three seconds. Return the original array when unchanged or compare actual revisions. This adds disk/native work and rerenders that can contribute to rough interaction.

### 39 — Multiple pollers and repeated full-day scans add avoidable work

**Medium · confirmed architecture cost; magnitude unmeasured.** `AppContext.tsx:445`; `StatsScreen.tsx:143`; `SecurityHelper.kt:564`.

Context polls individual packages while screens also poll global usage. Individual package queries reconstruct the day again; native safety checks repeat related work. Consolidate one snapshot per refresh and avoid overlapping async refreshes. Measure CPU, query duration and frame drops before claiming a quantified battery improvement.

### 40 — Async full-array writes are not serialized

**Medium/High · risk.** `AppContext.tsx`, refresh/edit/poll handlers.

An async interval can start another invocation before the prior one finishes. Editing, refresh and polling can persist complete arrays captured at different times. Under slow native queries, newer changes may be replaced. Serialize mutations and reject stale refresh results. Test with deliberately delayed queries and rapid edits.

### 41 — Animation complaint needs device profiling, not just longer durations

**Unverified symptom with contributing risks.** `src/components/AnimatedScreen.tsx`; `src/components/ui/ProgressBar.tsx`; findings 38–40.

The screen fade already uses the native driver; progress width uses the JS driver, which is appropriate to inspect rather than automatically declare invalid. Frequent rerenders/native scans can affect smoothness. Measure real-device frames during chart refresh, navigation and modals; centralize motion curves and honor reduced motion throughout interactive components.

## Build, maintainability and approved design coverage

### 42 — Native test package still uses the previous brand

**High for native test compilation · confirmed source defect.** `android/app/src/test/java/com/timecell/app/SecurityHelperTest.kt:1`.

The test declares `com.timecell.app` and references `SecurityHelper` without importing the moved `com.blackout.app.SecurityHelper`. The source is therefore unresolved as written. JavaScript branding tests do not detect this native package migration failure. Correct package/imports, then run Kotlin test compilation; that build remains unverified in this environment.

### 43 — Release is signed with the debug keystore

**High for production release · confirmed.** `android/app/build.gradle:108`.

The release signing configuration uses the debug signing configuration. This is unsuitable for the final distributable identity and update chain. Configure release signing outside checked-in source and verify the produced artifact's signer before distribution. This finding does not mean a debug development build is itself compromised.

### 44 — Clean prebuild cannot reproduce the complete native integration

**High · confirmed reproducibility gap.** `plugins/withBlackoutNativeModule.js:194`, `:235`; checked-in Kotlin sources.

The configuration plugin writes selected XML/registration changes but does not recreate all custom Kotlin implementations and native integrations. A clean Expo prebuild can replace Android sources and leave registration referring to missing/incomplete functionality. Establish a reproducible native-source strategy and verify clean generation in an isolated checkout, not by deleting the working project during this audit.

### 45 — Passing tests leave important native paths uncovered

**Medium · confirmed coverage limitation.** `src/__tests__`; native test above.

The suite includes checks of strings, arrays and recreated decision logic. These do not exercise Android permission dialogs, service lifecycle, midnight rollover, actual usage events, notifications or WindowManager overlays. Add behavioral tests around canonical calculations and native instrumentation/reproduction checks for the high findings; avoid counting test quantity as enforcement reliability.

### 46 — Approved remaining flows are still implementation work

**Confirmed pending product work.** `PermissionsScreen.tsx`, `OnboardingScreen.tsx`, `AddAppScreen.tsx`, native overlay construction.

The user approved redesign references for blocked overlay, Add app, permissions and three first-open pages, and requested one combined implementation prompt later. These should be tracked as pending designs, not portrayed as already implemented just because images were approved. The old mandatory-admin permissions flow and immediate-dismiss overlay are clear examples of current/reference divergence.

## The user's ten reported issues: disposition

| Request | Audit result |
|---|---|
| Remove donut instruction | Confirmed, finding 32. |
| Up to ten donut segments | Confirmed missing, findings 30–31. |
| Remove brown Stats selection | Confirmed hardcoded color, finding 33. |
| Complete disabled future cells | Missing; calendar model must be explicit, finding 34. |
| Center dates; labels inside bars | Bar placement confirmed; date alignment needs current rendered verification, findings 34–35. |
| Physical vibration missing | Native implementation exists; device cause unverified, finding 18. |
| Rough motion | Requires profiling; contributing unnecessary work confirmed, findings 38–41. |
| Notifications not working | Missing request and notification lifecycle defects confirmed, findings 03, 12–15. |
| Countdown glitches; sound/haptic each tick | Feedback missing confirmed; timing risk and positioning symptom need device check, findings 16–17. |
| Locked overlay disappears/crashes | Immediate Home/400 ms dismissal confirmed; actual crash unverified, finding 02. |

## Recommended order for later implementation

1. Protect saved limits and reconcile native/JS state (01, 09, 38–40).
2. Unify foreground/day/schedule accounting and all enforcement modes (04–08, 10, 19–22).
3. Fix readable overlay/countdown lifecycle and notification requests (02–03, 12–18).
4. Apply approved flows and repair font/theme/chart/Stats behavior (11, 23–24, 29–37, 46).
5. Validate exports, clean builds, signing and regression coverage (25–28, 42–45).

No dependency vulnerability database scan, penetration test, installed APK analysis, real-device crash diagnosis or fully rendered accessibility audit was completed. Those are separate verification needs, not evidence of additional confirmed vulnerabilities. A numerical visual/slop score would be misleading without current rendered screens; no such score is assigned here.
