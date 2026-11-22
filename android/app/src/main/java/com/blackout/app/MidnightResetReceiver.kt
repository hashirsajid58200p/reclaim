package com.blackout.app

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.quicksettings.TileService
import android.util.Log

class MidnightResetReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "MidnightResetReceiver"
        private const val KEY_LAST_RESET_DATE = "last_reset_date"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action
        Log.d(TAG, "MidnightResetReceiver triggered. Action: $action")

        val todayStr = SecurityHelper.getTodayDateString()
        val prefs = SecurityHelper.getAppPrefs(context)
        val lastResetDate = prefs.getString(KEY_LAST_RESET_DATE, null)
        val statusEnabled = prefs.getBoolean("notif_status_enabled", true)

        val isBootOrUnlock = action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == Intent.ACTION_USER_UNLOCKED

        val isClockOrAlarmChange = action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED

        when {
            isBootOrUnlock -> {
                Log.d(TAG, "Device booted, unlocked, or package replaced ($action). Restoring locks and scheduling alarms.")
                BlackoutNotificationManager.clearWatchdogDelivery(context)
                SecurityHelper.ensureDailyResetIfNeeded(context)
                SecurityHelper.restoreLockedApps(context)
                SecurityHelper.scheduleMidnightReset(context)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(context)
                AccessibilityWatchdogWorker.schedule(context)
                AccessibilityWatchdogWorker.schedulePostBootCheck(context)
                WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                BlackoutNotificationManager.updateStatusBarNotification(context, statusEnabled)
                BlackoutWidgetProvider.updateAllWidgets(context)
                val unlockedCount = SecurityHelper.consumePendingMidnightResetCount(context)
                if (unlockedCount > 0) {
                    BlackoutNotificationManager.sendMidnightResetNotification(context, unlockedCount)
                }
            }
            isClockOrAlarmChange -> {
                Log.d(TAG, "System time/timezone or alarm permission changed ($action). Rescheduling alarms and syncing widgets.")
                SecurityHelper.ensureDailyResetIfNeeded(context)
                SecurityHelper.restoreLockedApps(context)
                SecurityHelper.scheduleMidnightReset(context)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(context)
                WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
                AccessibilityWatchdogWorker.schedule(context)
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                BlackoutNotificationManager.updateStatusBarNotification(context, statusEnabled)
                BlackoutWidgetProvider.updateAllWidgets(context)
                val unlockedCount = SecurityHelper.consumePendingMidnightResetCount(context)
                if (unlockedCount > 0) {
                    BlackoutNotificationManager.sendMidnightResetNotification(context, unlockedCount)
                }
            }
            action == SecurityHelper.ACTION_FOCUS_END -> {
                Log.d(TAG, "Focus session expiration alarm triggered.")
                SecurityHelper.isFocusSessionActive(context)
                BlackoutAccessibilityService.instance?.handleFocusSessionEnded()
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                BlackoutNotificationManager.updateStatusBarNotification(context, statusEnabled)
                BlackoutWidgetProvider.updateAllWidgets(context)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    try {
                        TileService.requestListeningState(
                            context,
                            ComponentName(context, BlackoutTileService::class.java)
                        )
                    } catch (_: Exception) {}
                }
            }
            else -> {
                // Standard midnight reset alarm
                if (lastResetDate != todayStr) {
                    Log.d(TAG, "Midnight reached for date: $todayStr. Performing daily reset.")
                    val resetCount = SecurityHelper.resetMidnightLocks(context)
                    SecurityHelper.consumePendingMidnightResetCount(context)
                    prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
                    BlackoutNotificationManager.sendMidnightResetNotification(context, resetCount)
                } else {
                    Log.d(TAG, "Midnight reset already executed for date $todayStr. Skipping duplicate reset.")
                }
                SecurityHelper.scheduleMidnightReset(context)
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                BlackoutWidgetProvider.updateAllWidgets(context)
            }
        }
    }
}
