package com.blackout.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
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

        val isBoot = action == Intent.ACTION_BOOT_COMPLETED ||
                     action == "android.intent.action.QUICKBOOT_POWERON" ||
                     action == Intent.ACTION_MY_PACKAGE_REPLACED

        if (isBoot) {
            Log.d(TAG, "Device booted or package replaced ($action). Restoring locks and scheduling alarms.")
            val didReset = SecurityHelper.ensureDailyResetIfNeeded(context)
            SecurityHelper.restoreLockedApps(context)
            SecurityHelper.scheduleMidnightReset(context)
            AccessibilityWatchdogWorker.schedule(context)
            WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(context)
            val statusEnabled = prefs.getBoolean("notif_status_enabled", true)
            BlackoutNotificationManager.updateStatusBarNotification(context, statusEnabled)
            BlackoutWidgetProvider.updateAllWidgets(context)
            if (didReset) {
                val appsCount = try {
                    org.json.JSONArray(SecurityHelper.getAppPrefs(context).getString("locked_apps_json", "[]") ?: "[]").length()
                } catch (_: Exception) { 0 }
                BlackoutNotificationManager.sendMidnightResetNotification(context, appsCount)
            }
        } else {
            // Standard midnight reset alarm
            if (lastResetDate != todayStr) {
                Log.d(TAG, "Midnight reached for date: $todayStr. Performing daily reset.")
                val resetCount = SecurityHelper.resetMidnightLocks(context)
                prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
                BlackoutNotificationManager.sendMidnightResetNotification(context, resetCount)
            } else {
                Log.d(TAG, "Midnight reset already executed for date $todayStr. Skipping duplicate reset.")
            }
            SecurityHelper.scheduleMidnightReset(context)
            BlackoutWidgetProvider.updateAllWidgets(context)
        }
    }
}
