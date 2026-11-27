package com.reclaim.app

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.quicksettings.TileService
import android.util.Log
import java.util.concurrent.Executors

class MidnightResetReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "MidnightResetReceiver"
        private const val KEY_LAST_RESET_DATE = "last_reset_date"
        private val receiverExecutor = Executors.newSingleThreadExecutor { r ->
            Thread(r, "ReclaimReceiverBg").apply { isDaemon = true }
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val appCtx = context.applicationContext ?: context
        val pendingResult = goAsync()
        receiverExecutor.execute {
            try {
                handleAction(appCtx, action)
            } catch (e: Exception) {
                ReclaimLogger.e(appCtx, TAG, "Receiver error handling $action", e)
            } finally {
                pendingResult.finish()
            }
        }
    }

    private fun handleAction(context: Context, action: String) {
        Log.d(TAG, "MidnightResetReceiver triggered. Action: $action")

        val isBootOrUnlock = action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == Intent.ACTION_USER_UNLOCKED

        val isClockOrAlarmChange = action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED

        when {
            isBootOrUnlock -> {
                ReclaimLogger.i(context, TAG, "Boot/unlock/package-replaced ($action). Restoring locks & ensuring monitor service.")
                ReclaimNotificationManager.clearWatchdogDelivery(context)
                SecurityHelper.ensureDailyResetIfNeeded(context)
                SecurityHelper.restoreLockedApps(context)
                SecurityHelper.scheduleMidnightReset(context)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(context)
                AccessibilityWatchdogWorker.schedule(context)
                AccessibilityWatchdogWorker.schedulePostBootCheck(context)
                WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
                AppMonitorService.ensureRunningIfNeeded(context)
                ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
                ReclaimWidgetProvider.updateAllWidgets(context)
                val unlockedCount = SecurityHelper.consumePendingMidnightResetCount(context)
                if (unlockedCount > 0) {
                    ReclaimNotificationManager.sendMidnightResetNotification(context, unlockedCount)
                }
            }
            isClockOrAlarmChange -> {
                ReclaimLogger.i(context, TAG, "Clock/alarm change ($action). Rescheduling alarms & syncing monitor.")
                SecurityHelper.ensureDailyResetIfNeeded(context)
                SecurityHelper.restoreLockedApps(context)
                SecurityHelper.scheduleMidnightReset(context)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(context)
                WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
                AccessibilityWatchdogWorker.schedule(context)
                AppMonitorService.ensureRunningIfNeeded(context)
                ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
                ReclaimWidgetProvider.updateAllWidgets(context)
                val unlockedCount = SecurityHelper.consumePendingMidnightResetCount(context)
                if (unlockedCount > 0) {
                    ReclaimNotificationManager.sendMidnightResetNotification(context, unlockedCount)
                }
            }
            action == SecurityHelper.ACTION_FOCUS_END -> {
                Log.d(TAG, "Focus session expiration alarm triggered.")
                SecurityHelper.isFocusSessionActive(context)
                ReclaimAccessibilityService.instance?.handleFocusSessionEnded()
                AppMonitorService.handleFocusSessionEnded()
                ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
                AppMonitorService.ensureRunningIfNeeded(context)
                ReclaimWidgetProvider.updateAllWidgets(context)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    try {
                        TileService.requestListeningState(
                            context,
                            ComponentName(context, ReclaimTileService::class.java)
                        )
                    } catch (_: Exception) {}
                }
            }
            action == SecurityHelper.ACTION_MIDNIGHT_RESET -> {
                val crossed = SecurityHelper.ensureDailyResetIfNeeded(context)
                val prefs = SecurityHelper.getAppPrefs(context)
                val todayStr = SecurityHelper.getTodayDateString()
                val lastResetDate = prefs.getString(KEY_LAST_RESET_DATE, null)
                if (!crossed && lastResetDate != todayStr) {
                    ReclaimLogger.i(context, TAG, "Midnight reached for date: $todayStr. Performing daily reset.")
                    val resetCount = SecurityHelper.resetMidnightLocks(context)
                    SecurityHelper.consumePendingMidnightResetCount(context)
                    prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
                    ReclaimNotificationManager.sendMidnightResetNotification(context, resetCount)
                } else {
                    val pendingCount = SecurityHelper.consumePendingMidnightResetCount(context)
                    if (pendingCount > 0) {
                        ReclaimNotificationManager.sendMidnightResetNotification(context, pendingCount)
                    } else {
                        Log.d(TAG, "Midnight reset already executed for date $todayStr. Skipping duplicate reset.")
                    }
                }
                SecurityHelper.scheduleMidnightReset(context)
                AppMonitorService.ensureRunningIfNeeded(context)
                ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
                ReclaimWidgetProvider.updateAllWidgets(context)
            }
            action == AppMonitorService.ACTION_ENSURE_MONITOR -> {
                AppMonitorService.ensureRunningIfNeeded(context)
            }
            else -> {
                Log.d(TAG, "Ignoring unexpected broadcast action: $action")
            }
        }
    }
}
