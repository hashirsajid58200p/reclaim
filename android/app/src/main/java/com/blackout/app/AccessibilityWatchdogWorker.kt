package com.blackout.app

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.view.accessibility.AccessibilityManager
import androidx.work.*
import java.util.concurrent.TimeUnit

class AccessibilityWatchdogWorker(
    context: Context,
    workerParams: WorkerParameters
) : Worker(context, workerParams) {

    override fun doWork(): Result {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(applicationContext)
            SecurityHelper.restoreLockedApps(applicationContext)

            // Check if user has tracked apps configured
            val prefs = applicationContext.getSharedPreferences("BlackoutPrefs", Context.MODE_PRIVATE)
            var jsonString = prefs.getString("locked_apps_json", null)
            if (jsonString == null) {
                val oldPrefs = applicationContext.getSharedPreferences("TimeCellPrefs", Context.MODE_PRIVATE)
                jsonString = oldPrefs.getString("locked_apps_json", null)
            }
            val hasTrackedApps = jsonString != null && jsonString.trim() != "[]" && jsonString.length > 5

            if (!hasTrackedApps) {
                return Result.success()
            }

            // Check if accessibility service is running
            val am = applicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabled = enabledServices?.any {
                it.resolveInfo?.serviceInfo?.packageName == applicationContext.packageName &&
                (it.resolveInfo?.serviceInfo?.name?.contains("BlackoutAccessibilityService") == true ||
                 it.resolveInfo?.serviceInfo?.name?.contains("TimeCellAccessibilityService") == true)
            } ?: false
            val isBound = BlackoutAccessibilityService.instance != null

            if (!isEnabled || !isBound) {
                BlackoutLogger.w(applicationContext, "Watchdog", "Accessibility service inactive (isEnabled=$isEnabled, isBound=$isBound) with active tracked apps. Sending alert.")
                BlackoutNotificationManager.sendWatchdogAlert(applicationContext)
            } else {
                BlackoutLogger.d(applicationContext, "Watchdog", "Accessibility service verified active.")
                val statusEnabled = SecurityHelper.getAppPrefs(applicationContext).getBoolean("notif_status_enabled", true)
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                BlackoutNotificationManager.updateStatusBarNotification(applicationContext, statusEnabled)
                SecurityHelper.scheduleMidnightReset(applicationContext)
            }

            // Refresh widgets as part of periodic work
            BlackoutWidgetProvider.updateAllWidgets(applicationContext)

        } catch (e: Exception) {
            BlackoutLogger.e(applicationContext, "Watchdog", "Watchdog execution error", e)
        }
        return Result.success()
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "BlackoutAccessibilityWatchdog"

        fun schedule(context: Context) {
            try {
                val workRequest = PeriodicWorkRequestBuilder<AccessibilityWatchdogWorker>(15, TimeUnit.MINUTES)
                    .setConstraints(
                        Constraints.Builder()
                            .setRequiresBatteryNotLow(false)
                            .build()
                    )
                    .build()

                WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                    UNIQUE_WORK_NAME,
                    ExistingPeriodicWorkPolicy.KEEP,
                    workRequest
                )
                BlackoutLogger.i(context, "Watchdog", "Enqueued 15m periodic accessibility watchdog.")
            } catch (e: Exception) {
                BlackoutLogger.e(context, "Watchdog", "Failed to schedule periodic watchdog", e)
            }
        }
    }
}
