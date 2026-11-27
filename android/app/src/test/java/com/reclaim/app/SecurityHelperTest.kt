package com.reclaim.app

import android.content.pm.PackageManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class SecurityHelperTest {

    private fun getCalendarForDay(dayOfWeek: Int): Calendar {
        return Calendar.getInstance().apply {
            set(Calendar.DAY_OF_WEEK, dayOfWeek)
        }
    }

    @Test
    fun testIsScheduleActiveToday_everyday() {
        val monday = getCalendarForDay(Calendar.MONDAY)
        val saturday = getCalendarForDay(Calendar.SATURDAY)
        val sunday = getCalendarForDay(Calendar.SUNDAY)

        assertTrue(SecurityHelper.isScheduleActiveToday("everyday", monday))
        assertTrue(SecurityHelper.isScheduleActiveToday("everyday", saturday))
        assertTrue(SecurityHelper.isScheduleActiveToday("everyday", sunday))
        assertTrue(SecurityHelper.isScheduleActiveToday("EVERYDAY", monday))
    }

    @Test
    fun testIsScheduleActiveToday_weekdays() {
        val monday = getCalendarForDay(Calendar.MONDAY)
        val wednesday = getCalendarForDay(Calendar.WEDNESDAY)
        val friday = getCalendarForDay(Calendar.FRIDAY)
        val saturday = getCalendarForDay(Calendar.SATURDAY)
        val sunday = getCalendarForDay(Calendar.SUNDAY)

        assertTrue(SecurityHelper.isScheduleActiveToday("weekdays", monday))
        assertTrue(SecurityHelper.isScheduleActiveToday("weekdays", wednesday))
        assertTrue(SecurityHelper.isScheduleActiveToday("weekdays", friday))
        assertFalse(SecurityHelper.isScheduleActiveToday("weekdays", saturday))
        assertFalse(SecurityHelper.isScheduleActiveToday("weekdays", sunday))
        assertTrue(SecurityHelper.isScheduleActiveToday("WEEKDAYS", monday))
    }

    @Test
    fun testIsScheduleActiveToday_weekends() {
        val monday = getCalendarForDay(Calendar.MONDAY)
        val wednesday = getCalendarForDay(Calendar.WEDNESDAY)
        val friday = getCalendarForDay(Calendar.FRIDAY)
        val saturday = getCalendarForDay(Calendar.SATURDAY)
        val sunday = getCalendarForDay(Calendar.SUNDAY)

        assertFalse(SecurityHelper.isScheduleActiveToday("weekends", monday))
        assertFalse(SecurityHelper.isScheduleActiveToday("weekends", wednesday))
        assertFalse(SecurityHelper.isScheduleActiveToday("weekends", friday))
        assertTrue(SecurityHelper.isScheduleActiveToday("weekends", saturday))
        assertTrue(SecurityHelper.isScheduleActiveToday("weekends", sunday))
        assertTrue(SecurityHelper.isScheduleActiveToday("WEEKENDS", saturday))
    }

    @Test
    fun testGetEffectiveDailyLimitMs_usesWeekendLimitOnWeekends() {
        val weekdayLimit = 1800000.0 // 30 mins
        val weekendLimit = 3600000.0 // 60 mins

        val monday = getCalendarForDay(Calendar.MONDAY)
        val saturday = getCalendarForDay(Calendar.SATURDAY)
        val sunday = getCalendarForDay(Calendar.SUNDAY)

        assertEquals(weekdayLimit, SecurityHelper.getEffectiveDailyLimitMs(weekdayLimit, weekendLimit, monday), 0.001)
        assertEquals(weekendLimit, SecurityHelper.getEffectiveDailyLimitMs(weekdayLimit, weekendLimit, saturday), 0.001)
        assertEquals(weekendLimit, SecurityHelper.getEffectiveDailyLimitMs(weekdayLimit, weekendLimit, sunday), 0.001)
    }

    @Test
    fun testGetEffectiveDailyLimitMs_fallsBackToWeekdayWhenWeekendZero() {
        val weekdayLimit = 1800000.0 // 30 mins
        val weekendLimit = 0.0

        val saturday = getCalendarForDay(Calendar.SATURDAY)
        assertEquals(weekdayLimit, SecurityHelper.getEffectiveDailyLimitMs(weekdayLimit, weekendLimit, saturday), 0.001)
    }

    @Test
    fun testComputeUsageEventsMap_unlockRaceCountsAfterKeyguardHidden() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 600_000L
        val chrome = "com.android.chrome"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_SCREEN_NON_INTERACTIVE, midnight + 10_000L, null, null),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_KEYGUARD_SHOWN, midnight + 10_500L, null, null),
            // Unlock race: ACTIVITY_RESUMED fires BEFORE SCREEN_INTERACTIVE and KEYGUARD_HIDDEN
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 20_000L, chrome, "ChromeTabbedActivity", 101),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_SCREEN_INTERACTIVE, midnight + 20_500L, null, null),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_KEYGUARD_HIDDEN, midnight + 21_000L, null, null),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 121_000L, chrome, "ChromeTabbedActivity", 101)
        )

        val (usage, opens) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(100_000L, usage[chrome])
        assertEquals(1, opens[chrome])
    }

    @Test
    fun testComputeUsageEventsMap_staleStoppedInstanceDoesNotCloseNewInstance() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 600_000L
        val ig = "com.instagram.android"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, ig, "InstagramMainActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 11_000L, ig, "InstagramMainActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 11_200L, ig, "InstagramMainActivity", 2),
            // Stale stop for instanceId=1 must NOT kill instanceId=2
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_STOPPED, midnight + 12_000L, ig, "InstagramMainActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 211_200L, ig, "InstagramMainActivity", 2)
        )

        val (usage, _) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(201_000L, usage[ig])
    }

    @Test
    fun testComputeUsageEventsMap_legacyRefcountIgnoresStaleStopped() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 600_000L
        val ig = "com.instagram.android"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, ig, "InstagramMainActivity"),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 11_000L, ig, "InstagramMainActivity"),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 11_200L, ig, "InstagramMainActivity"),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_STOPPED, midnight + 12_000L, ig, "InstagramMainActivity"),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 111_200L, ig, "InstagramMainActivity")
        )

        val (usage, _) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = false,
            liveInteractive = true
        )

        assertEquals(101_000L, usage[ig])
    }

    @Test
    fun testComputeUsageEventsMap_unrelatedOverlayOrRecentsDoesNotCloseActiveApp() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 600_000L
        val ig = "com.instagram.android"
        val launcher = "com.transsion.XOSLauncher"
        val resolver = "com.android.intentresolver"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, ig, "InstagramMainActivity", 10),
            // Aborted swipe-up to RecentsActivity without IG pausing
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 20_000L, launcher, "RecentsActivity", 20),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 21_000L, launcher, "RecentsActivity", 20),
            // System resolver/dialog overlay without IG pausing
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 30_000L, resolver, "ResolverActivity", 30),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 32_000L, resolver, "ResolverActivity", 30),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 110_000L, ig, "InstagramMainActivity", 10)
        )

        val (usage, opens) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = setOf(launcher),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(100_000L, usage[ig])
        assertEquals(1, opens[ig])
        assertFalse(usage.containsKey(resolver))
    }

    @Test
    fun testComputeUsageEventsMap_overnightSessionAndLiveTrailing() {
        val midnight = 1_000_000_000L
        val sixHoursMs = 6 * 3600 * 1000L
        val endTime = midnight + 3_600_000L
        val yt = "com.google.android.youtube"
        val reclaim = "com.reclaim.app"

        val events = listOf(
            // Started 6h before midnight, closed 30m after midnight
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight - sixHoursMs, yt, "WatchActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 1_800_000L, yt, "WatchActivity", 1),
            // Trailing open session for Reclaim itself
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 2_000_000L, reclaim, "MainActivity", 2)
        )

        val (usageInteractive, _) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(1_800_000L, usageInteractive[yt])
        assertEquals(1_600_000L, usageInteractive[reclaim])

        val (usageLocked, _) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = false
        )
        assertEquals(1_800_000L, usageLocked[yt])
        assertFalse(usageLocked.containsKey(reclaim))
    }

    @Test
    fun testInferAppCategoryFromPackage_andCategoryHelpers() {
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.ss.android.ugc.trill"))
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.zhiliaoapp.musically"))
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.snapchat.android"))
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.instagram.barcelona"))
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.discord"))
        assertEquals("BROWSERS", SecurityHelper.inferAppCategoryFromPackage("com.microsoft.emmx"))
        assertEquals("BROWSERS", SecurityHelper.inferAppCategoryFromPackage("org.mozilla.fenix"))
        assertEquals("GAMES", SecurityHelper.inferAppCategoryFromPackage("com.supercell.clashroyale"))
        assertEquals("MEDIA", SecurityHelper.inferAppCategoryFromPackage("com.disney.disneyplus"))
        // Explicit override wins
        assertEquals("TOOLS", SecurityHelper.inferAppCategoryFromPackage("com.discord", "TOOLS"))

        // Untracked + tracked combined without double counting, launcher excluded
        val usageMap = mapOf(
            "com.instagram.android" to 1_200_000L,
            "com.ss.android.ugc.trill" to 600_000L,
            "com.android.chrome" to 900_000L,
            "com.transsion.XOSLauncher" to 300_000L
        )
        val totalSocial = SecurityHelper.computeCategoryTotalUsage(
            usageMap = usageMap,
            trackedCategoryOverrides = mapOf("com.instagram.android" to "SOCIAL"),
            excludedPackages = setOf("com.transsion.XOSLauncher"),
            targetCategory = "SOCIAL"
        ) { pkg, overrideCat ->
            SecurityHelper.inferAppCategoryFromPackage(pkg, overrideCat) ?: "TOOLS"
        }
        assertEquals(1_800_000L, totalSocial)

        assertTrue(SecurityHelper.shouldClearCategoryLock(0L, 1_800_000L))
        assertTrue(SecurityHelper.shouldClearCategoryLock(-1L, 1_800_000L))
        assertTrue(SecurityHelper.shouldClearCategoryLock(2_000_000L, 1_800_000L))
        assertFalse(SecurityHelper.shouldClearCategoryLock(1_800_000L, 1_800_000L))
        assertFalse(SecurityHelper.shouldClearCategoryLock(1_500_000L, 1_800_000L))
    }

    @Test
    fun testComputeUsageEventsMap_appCloseStopsClockToMillisecond() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 3_600_000L
        val ig = "com.instagram.android"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, ig, "MainActivity", 42),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 52_345L, ig, "MainActivity", 42),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_STOPPED, midnight + 52_900L, ig, "MainActivity", 42),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_DESTROYED, midnight + 53_500L, ig, "MainActivity", 42)
        )

        val (usage, opens) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(42_345L, usage[ig])
        assertEquals(1, opens[ig])
    }

    @Test
    fun testComputeUsageEventsMap_swipeAwayAndZeroInstanceFallbackStopClockImmediately() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 3_600_000L
        val tiktok = "com.zhiliaoapp.musically"

        val events = listOf(
            // Session 1: swiped away from recents emitting ACTIVITY_DESTROYED directly
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, tiktok, "SplashActivity", 11),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_DESTROYED, midnight + 28_765L, tiktok, "SplashActivity", 11),
            // Session 2: reopened 30s later, closed with instanceId=0 fallback on PAUSED
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 60_000L, tiktok, "SplashActivity", 99),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 65_432L, tiktok, "SplashActivity", 0)
        )

        val (usage, opens) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(18_765L + 5_432L, usage[tiktok])
        assertEquals(2, opens[tiktok])
    }

    @Test
    fun testComputeUsageEventsMap_screenOffKeyguardAndShutdownStopClockImmediately() {
        val midnight = 1_000_000_000L
        val endTime = midnight + 3_600_000L
        val yt = "com.google.android.youtube"

        val events = listOf(
            // Session 1: screen off
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, yt, "WatchActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_SCREEN_NON_INTERACTIVE, midnight + 22_345L, null, null),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_SCREEN_INTERACTIVE, midnight + 100_000L, null, null),
            // Session 2: keyguard shown stops clock immediately; paused before unlock
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 110_000L, yt, "WatchActivity", 2),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_KEYGUARD_SHOWN, midnight + 117_655L, null, null),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, midnight + 117_700L, yt, "WatchActivity", 2),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_KEYGUARD_HIDDEN, midnight + 200_000L, null, null),
            // Session 3: device shutdown (must NOT resume or trail to endTime)
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 300_000L, yt, "WatchActivity", 3),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_DEVICE_SHUTDOWN, midnight + 303_000L, null, null)
        )

        val (usage, _) = SecurityHelper.computeUsageEventsMap(
            events = events,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )

        assertEquals(12_345L + 7_655L + 3_000L, usage[yt])

        // Session ending in KEYGUARD_SHOWN (phone still locked at rangeEnd) must not trail
        val lockedEvents = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, midnight + 10_000L, yt, "WatchActivity", 4),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_KEYGUARD_SHOWN, midnight + 15_250L, null, null)
        )
        val (lockedUsage, _) = SecurityHelper.computeUsageEventsMap(
            events = lockedEvents,
            rangeStart = midnight,
            rangeEnd = endTime,
            homePackages = emptySet(),
            imePackages = emptySet(),
            useInstanceId = true,
            liveInteractive = true
        )
        assertEquals(5_250L, lockedUsage[yt])
    }

    @Test
    fun testCategoryTotalsAcrossAllFourBundlesIncludeUntrackedApps() {
        assertEquals("BROWSERS", SecurityHelper.inferAppCategoryFromPackage("com.transsion.phoenix"))
        assertEquals("SOCIAL", SecurityHelper.inferAppCategoryFromPackage("com.vkontakte.android"))
        assertEquals("MEDIA", SecurityHelper.inferAppCategoryFromPackage("com.peacocktv.peacockandroid"))

        val usageMap = mapOf(
            "com.instagram.android" to 600_000L, // tracked SOCIAL
            "com.vkontakte.android" to 300_000L, // untracked SOCIAL
            "com.supercell.clashroyale" to 900_000L, // untracked GAMES
            "com.google.android.youtube" to 1_200_000L, // untracked MEDIA
            "com.peacocktv.peacockandroid" to 300_000L, // untracked MEDIA
            "com.android.chrome" to 450_000L, // untracked BROWSERS
            "com.transsion.phoenix" to 150_000L, // untracked BROWSERS
            "com.reclaim.app" to 500_000L // excluded
        )

        val resolver: (String, String?) -> String = { pkg, overrideCat ->
            SecurityHelper.inferAppCategoryFromPackage(pkg, overrideCat) ?: "TOOLS"
        }
        val excluded = setOf("com.reclaim.app")
        val overrides = mapOf("com.instagram.android" to "SOCIAL")

        assertEquals(900_000L, SecurityHelper.computeCategoryTotalUsage(usageMap, overrides, excluded, "SOCIAL", resolver))
        assertEquals(900_000L, SecurityHelper.computeCategoryTotalUsage(usageMap, overrides, excluded, "GAMES", resolver))
        assertEquals(1_500_000L, SecurityHelper.computeCategoryTotalUsage(usageMap, overrides, excluded, "MEDIA", resolver))
        assertEquals(600_000L, SecurityHelper.computeCategoryTotalUsage(usageMap, overrides, excluded, "BROWSERS", resolver))
    }

    @Test
    fun testResolveActiveForegroundPackage_abortedRecentsSwipeUpRestoresUnderlyingApp() {
        val base = 1_000_000_000L
        val calc = "com.transsion.calculator"
        val launcher = "com.transsion.XOSLauncher"
        val systemUi = "com.android.systemui"

        // 1. User opens locked Calculator, then enters RecentsActivity (without Calculator pausing)
        val duringRecentsEvents = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 1_000L, calc, "Calculator", 10),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 5_000L, launcher, "RecentsActivity", 20)
        )
        assertEquals(
            launcher,
            SecurityHelper.resolveActiveForegroundPackage(
                events = duringRecentsEvents,
                homePackages = setOf(launcher),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )

        // 2. User aborts Recents swipe-up back onto Calculator (no new ACTIVITY_RESUMED for Calculator)
        val abortedRecentsEvents = duringRecentsEvents + listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 5_500L, launcher, "RecentsActivity", 20)
        )
        assertEquals(
            calc,
            SecurityHelper.resolveActiveForegroundPackage(
                events = abortedRecentsEvents,
                homePackages = setOf(launcher),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )

        // 3. AOSP SystemUI Recents behaves identically: hides while open, restores Calculator on pause
        val systemUiRecentsOpen = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 1_000L, calc, "Calculator", 10),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 8_000L, systemUi, "com.android.systemui.recents.RecentsActivity", 30)
        )
        assertEquals(
            systemUi,
            SecurityHelper.resolveActiveForegroundPackage(
                events = systemUiRecentsOpen,
                homePackages = setOf(launcher),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )
        val systemUiRecentsAborted = systemUiRecentsOpen + listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 8_500L, systemUi, "com.android.systemui.recents.RecentsActivity", 30)
        )
        assertEquals(
            calc,
            SecurityHelper.resolveActiveForegroundPackage(
                events = systemUiRecentsAborted,
                homePackages = setOf(launcher),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )
    }

    @Test
    fun testResolveActiveForegroundPackage_switchingAppAToAppBReturnsAppB() {
        val base = 1_000_000_000L
        val appA = "com.transsion.calculator"
        val appB = "com.android.settings"

        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 1_000L, appA, "Calculator", 11),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 3_000L, appA, "Calculator", 11),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 3_100L, appB, "Settings", 22)
        )
        assertEquals(
            appB,
            SecurityHelper.resolveActiveForegroundPackage(
                events = events,
                homePackages = emptySet(),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )
    }

    @Test
    fun testResolveActiveForegroundPackage_screenOffOrKeyguardLockedReturnsNull() {
        val base = 1_000_000_000L
        val calc = "com.transsion.calculator"
        val events = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 1_000L, calc, "Calculator", 10)
        )

        assertNull(
            SecurityHelper.resolveActiveForegroundPackage(
                events = events,
                homePackages = emptySet(),
                imePackages = emptySet(),
                isInteractive = false,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )
        assertNull(
            SecurityHelper.resolveActiveForegroundPackage(
                events = events,
                homePackages = emptySet(),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = true,
                useInstanceId = true
            )
        )
        assertNull(
            SecurityHelper.resolveActiveForegroundPackage(
                events = events + SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_DEVICE_SHUTDOWN, base + 2_000L, null, null),
                homePackages = emptySet(),
                imePackages = emptySet(),
                isInteractive = true,
                isKeyguardLocked = false,
                useInstanceId = true
            )
        )
    }

    @Test
    fun testIsAliasStateEffectivelyEnabled_handlesManifestDefaultsAndOverrides() {
        assertTrue(
            MainActivity.isAliasStateEffectivelyEnabled(
                PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,
                "MainActivityLight"
            )
        )
        assertFalse(
            MainActivity.isAliasStateEffectivelyEnabled(
                PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,
                "MainActivityDark"
            )
        )
        assertFalse(
            MainActivity.isAliasStateEffectivelyEnabled(
                PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,
                "MainActivityCoralLight"
            )
        )
        assertTrue(
            MainActivity.isAliasStateEffectivelyEnabled(
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                "MainActivityDark"
            )
        )
        assertFalse(
            MainActivity.isAliasStateEffectivelyEnabled(
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                "MainActivityLight"
            )
        )
    }

    @Test
    fun testIncrementalForegroundCursor_matchesFullReplayAcrossOverlappingWindows() {
        val base = 2_000_000_000L
        val ig = "com.instagram.android"
        val yt = "com.google.android.youtube"
        val launcher = "com.transsion.XOSLauncher"

        val allEvents = listOf(
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 1_000L, ig, "MainActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 5_000L, ig, "MainActivity", 1),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 5_100L, yt, "WatchActivity", 2),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 8_000L, launcher, "RecentsActivity", 3),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 8_500L, launcher, "RecentsActivity", 3),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_PAUSED, base + 12_000L, yt, "WatchActivity", 2),
            SecurityHelper.UsageEventRecord(SecurityHelper.EVENT_ACTIVITY_RESUMED, base + 12_500L, ig, "MainActivity", 4)
        )

        val cursor = SecurityHelper.ForegroundCursorState()
        // Batch 1: first 3 events
        val firstRes = SecurityHelper.applyForegroundEvents(cursor, allEvents.subList(0, 3), emptySet(), useInstanceId = true)
        assertEquals(yt, firstRes)

        // Batch 2: overlapping window [lastEventTimestamp - 1000ms, ...] including duplicate boundary event
        val overlapRes = SecurityHelper.applyForegroundEvents(cursor, allEvents.subList(2, 5), emptySet(), useInstanceId = true)
        assertEquals(yt, overlapRes)

        // Batch 3: remaining events
        val finalRes = SecurityHelper.applyForegroundEvents(cursor, allEvents.subList(4, 7), emptySet(), useInstanceId = true)
        val fullRes = SecurityHelper.resolveActiveForegroundPackage(
            events = allEvents,
            homePackages = setOf(launcher),
            imePackages = emptySet(),
            isInteractive = true,
            isKeyguardLocked = false,
            useInstanceId = true
        )
        assertEquals(fullRes, finalRes)
        assertEquals(ig, finalRes)
    }

    @Test
    fun testIsKnownBankingPackage_matchesPakistaniAndGlobalFinancialAppsOnly() {
        val expectedBanking = listOf(
            "invo8.meezan.mb",
            "com.scb.pk.bmw",
            "com.raqamidigital.cbt",
            "com.techlogix.mobilinkcustomer",
            "pk.com.telenor.phoenix",
            "com.ublfm.smartsavings",
            "com.nayapay.app",
            "com.sadapay.app",
            "com.payoneer.android",
            "com.kastfinance.app",
            "com.binance.dev",
            "com.google.android.apps.walletnfcrel",
            "com.x8bit.bitwarden",
            "com.google.android.apps.authenticator2"
        )
        for (pkg in expectedBanking) {
            assertTrue("Expected banking match for $pkg", SecurityHelper.isKnownBankingPackage(pkg))
        }

        val nonBanking = listOf(
            "com.instagram.android",
            "com.google.android.youtube",
            "com.android.chrome",
            "com.spotify.music",
            "com.whatsapp",
            "com.google.android.play.games",
            "com.reclaim.app"
        )
        for (pkg in nonBanking) {
            assertFalse("Unexpected banking match for $pkg", SecurityHelper.isKnownBankingPackage(pkg))
        }
    }

    @Test
    fun testPhase1Constants_matchContract() {
        assertEquals("com.reclaim.app.ACTION_MIDNIGHT_RESET", SecurityHelper.ACTION_MIDNIGHT_RESET)
        assertEquals("banking_safe", SecurityHelper.MODE_BANKING_SAFE)
        assertEquals("instant_accessibility", SecurityHelper.MODE_INSTANT_ACCESSIBILITY)
    }

    @Test
    fun testLauncherAliasResolution_mapsThemesAndDefaultOnlyEnabledState() {
        assertEquals("MainActivityLight", MainActivity.launcherSimpleNameForKey("light"))
        assertEquals("MainActivityLight", MainActivity.launcherSimpleNameForKey("glacier_light"))
        assertEquals("MainActivityDark", MainActivity.launcherSimpleNameForKey("dark"))
        assertEquals("MainActivityDark", MainActivity.launcherSimpleNameForKey("glacier_dark"))
        assertEquals("MainActivityCoralLight", MainActivity.launcherSimpleNameForKey("coral_light"))
        assertEquals("MainActivityOceanDark", MainActivity.launcherSimpleNameForKey("ocean_dark"))
        assertEquals("MainActivityMintLight", MainActivity.launcherSimpleNameForKey("mint_light"))
        assertEquals("MainActivityApricotDark", MainActivity.launcherSimpleNameForKey("apricot_dark"))
        assertEquals("MainActivityLight", MainActivity.launcherSimpleNameForKey("unknown_key"))

        assertTrue(MainActivity.isAliasStateEffectivelyEnabled(PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, "MainActivityLight"))
        assertFalse(MainActivity.isAliasStateEffectivelyEnabled(PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, "MainActivityOceanLight"))
        assertTrue(MainActivity.isAliasStateEffectivelyEnabled(PackageManager.COMPONENT_ENABLED_STATE_ENABLED, "MainActivityOceanLight"))
        assertFalse(MainActivity.isAliasStateEffectivelyEnabled(PackageManager.COMPONENT_ENABLED_STATE_DISABLED, "MainActivityLight"))
    }

    @Test
    fun testComputeCategoryTotalUsage_excludesBankingAndSelfAppsWithoutBlockingExplicitOverrides() {
        val usageMap = mapOf(
            "com.reclaim.app" to 300_000L,
            "com.nayapay.app" to 900_000L,
            "com.android.calculator2" to 420_000L
        )
        val totalTools = SecurityHelper.computeCategoryTotalUsage(
            usageMap = usageMap,
            trackedCategoryOverrides = emptyMap(),
            excludedPackages = setOf("com.reclaim.app", "com.nayapay.app"),
            targetCategory = "TOOLS"
        ) { pkg, overrideCat ->
            SecurityHelper.inferAppCategoryFromPackage(pkg, overrideCat) ?: "TOOLS"
        }
        assertEquals(420_000L, totalTools)
    }

    @Test
    fun testIsSystemCriticalOrDialer_protectsSettingsAndEmergencyApps() {
        assertTrue(SecurityHelper.isSystemCriticalOrDialer("com.android.settings"))
        assertTrue(SecurityHelper.isSystemCriticalOrDialer("com.google.android.dialer"))
        assertTrue(SecurityHelper.isSystemCriticalOrDialer("com.android.server.telecom"))
        assertTrue(SecurityHelper.isSystemCriticalOrDialer("com.android.emergency"))
        assertFalse(SecurityHelper.isSystemCriticalOrDialer("com.instagram.android"))
    }

    @Test
    fun testEvaluateTamperSignal_protectsReclaimOnlyWhenLocksAreActive() {
        // Unlocked state: always allow Device Admin / Settings / Uninstall
        assertNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = false,
                adminActive = true,
                packageName = "com.android.settings",
                className = "com.android.settings.applications.specialaccess.deviceadmin.DeviceAdminAdd",
                eventText = "Reclaim Protection"
            )
        )

        // Locked state + active admin + DeviceAdminAdd -> blocked
        assertNotNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = true,
                adminActive = true,
                packageName = "com.android.settings",
                className = "com.android.settings.applications.specialaccess.deviceadmin.DeviceAdminAdd",
                eventText = "Reclaim Protection Deactivate"
            )
        )

        // Locked state + App Info for Reclaim -> blocked
        assertNotNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = true,
                adminActive = false,
                packageName = "com.android.settings",
                className = "com.android.settings.applications.InstalledAppDetailsTop",
                eventText = "Reclaim Force stop Uninstall"
            )
        )

        // Locked state + PackageInstaller uninstalling Reclaim -> blocked
        assertNotNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = true,
                adminActive = false,
                packageName = "com.google.android.packageinstaller",
                className = "com.android.packageinstaller.UninstallerActivity",
                eventText = "Reclaim Do you want to uninstall this app?"
            )
        )

        // Locked state + uninstalling unrelated app -> allowed
        assertNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = true,
                adminActive = false,
                packageName = "com.google.android.packageinstaller",
                className = "com.android.packageinstaller.UninstallerActivity",
                eventText = "Instagram Do you want to uninstall this app?"
            )
        )

        // Locked state + normal Settings (Wi-Fi) -> allowed
        assertNull(
            SecurityHelper.evaluateTamperSignal(
                hasActiveLocks = true,
                adminActive = true,
                packageName = "com.android.settings",
                className = "com.android.settings.Settings\$WifiSettingsActivity",
                eventText = "Wi-Fi"
            )
        )
    }
}
