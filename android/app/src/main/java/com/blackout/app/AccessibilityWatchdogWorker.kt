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
            val focusActive = SecurityHelper.isFocusSessionActive(applicationContext)
            if (!focusActive) {
                BlackoutAccessibilityService.instance?.handleFocusSessionEnded()
            }

            // Check if user has tracked apps, category limits, or focus configured
            val prefs = SecurityHelper.getAppPrefs(applicationContext)
            val jsonString = prefs.getString("locked_apps_json", null)
            val hasTrackedApps = jsonString != null && jsonString.trim() != "[]" && jsonString.length > 5
            val hasCategoryLimits = SecurityHelper.getCategoryLimits(applicationContext).values.any { it > 0L }

            if (!hasTrackedApps && !hasCategoryLimits && !focusActive) {
                BlackoutWidgetProvider.updateAllWidgets(applicationContext)
                return Result.success()
            }

            // Check if accessibility service is running
            val am = applicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabled = enabledServices?.any {
                it.resolveInfo?.serviceInfo?.packageName == applicationContext.packageName &&
                    it.resolveInfo?.serviceInfo?.name?.contains("BlackoutAccessibilityService") == true
            } ?: false
            val isBound = BlackoutAccessibilityService.instance != null

            if (!isEnabled || !isBound) {
                BlackoutLogger.w(applicationContext, "Watchdog", "Accessibility service inactive (isEnabled=$isEnabled, isBound=$isBound) with active enforcement. Sending alert.")
                BlackoutNotificationManager.sendWatchdogAlert(applicationContext)
            } else {
                BlackoutLogger.d(applicationContext, "Watchdog", "Accessibility service verified active.")
                val statusEnabled = prefs.getBoolean("notif_status_enabled", true)
                BlackoutAccessibilityService.instance?.refreshNotificationPreferences()
                if (statusEnabled && !BlackoutNotificationManager.isStatusBarNotificationActive(applicationContext)) {
                    BlackoutNotificationManager.updateStatusBarNotification(applicationContext, true)
                }
                SecurityHelper.scheduleMidnightReset(applicationContext)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(applicationContext)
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
        private const val POST_BOOT_WORK_NAME = "BlackoutPostBootWatchdog"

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

        fun schedulePostBootCheck(context: Context) {
            try {
                val oneShot = OneTimeWorkRequestBuilder<AccessibilityWatchdogWorker>()
                    .setInitialDelay(20, TimeUnit.SECONDS)
                    .build()
                WorkManager.getInstance(context).enqueueUniqueWork(
                    POST_BOOT_WORK_NAME,
                    ExistingWorkPolicy.REPLACE,
                    oneShot
                )
                BlackoutLogger.i(context, "Watchdog", "Scheduled 20s post-boot accessibility watchdog check.")
            } catch (e: Exception) {
                BlackoutLogger.e(context, "Watchdog", "Failed to schedule post-boot watchdog check", e)
            }
        }
    }
}
