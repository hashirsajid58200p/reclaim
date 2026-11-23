package com.reclaim.app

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
                ReclaimAccessibilityService.instance?.handleFocusSessionEnded()
            }

            // Check if user has tracked apps, category limits, or focus configured
            val prefs = SecurityHelper.getAppPrefs(applicationContext)
            val jsonString = prefs.getString("locked_apps_json", null)
            val hasTrackedApps = jsonString != null && jsonString.trim() != "[]" && jsonString.length > 5
            val hasCategoryLimits = SecurityHelper.getCategoryLimits(applicationContext).values.any { it > 0L }

            if (!hasTrackedApps && !hasCategoryLimits && !focusActive) {
                ReclaimWidgetProvider.updateAllWidgets(applicationContext)
                return Result.success()
            }

            // Check if accessibility service is running
            val am = applicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabled = enabledServices?.any {
                it.resolveInfo?.serviceInfo?.packageName == applicationContext.packageName &&
                    it.resolveInfo?.serviceInfo?.name?.contains("ReclaimAccessibilityService") == true
            } ?: false
            val isBound = ReclaimAccessibilityService.instance != null

            if (!isEnabled || !isBound) {
                ReclaimLogger.w(applicationContext, "Watchdog", "Accessibility service inactive (isEnabled=$isEnabled, isBound=$isBound) with active enforcement. Sending alert.")
                ReclaimNotificationManager.sendWatchdogAlert(applicationContext)
            } else {
                ReclaimLogger.d(applicationContext, "Watchdog", "Accessibility service verified active.")
                val statusEnabled = prefs.getBoolean("notif_status_enabled", true)
                ReclaimAccessibilityService.instance?.refreshNotificationPreferences()
                if (statusEnabled && !ReclaimNotificationManager.isStatusBarNotificationActive(applicationContext)) {
                    ReclaimNotificationManager.updateStatusBarNotification(applicationContext, true)
                }
                SecurityHelper.scheduleMidnightReset(applicationContext)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(applicationContext)
            }

            // Refresh widgets as part of periodic work
            ReclaimWidgetProvider.updateAllWidgets(applicationContext)

        } catch (e: Exception) {
            ReclaimLogger.e(applicationContext, "Watchdog", "Watchdog execution error", e)
        }
        return Result.success()
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "ReclaimAccessibilityWatchdog"
        private const val POST_BOOT_WORK_NAME = "ReclaimPostBootWatchdog"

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
                ReclaimLogger.i(context, "Watchdog", "Enqueued 15m periodic accessibility watchdog.")
            } catch (e: Exception) {
                ReclaimLogger.e(context, "Watchdog", "Failed to schedule periodic watchdog", e)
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
                ReclaimLogger.i(context, "Watchdog", "Scheduled 20s post-boot accessibility watchdog check.")
            } catch (e: Exception) {
                ReclaimLogger.e(context, "Watchdog", "Failed to schedule post-boot watchdog check", e)
            }
        }
    }
}
