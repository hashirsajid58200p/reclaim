package com.timecell.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
}
