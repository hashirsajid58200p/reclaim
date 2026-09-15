package com.timecell.app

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
            // Check if user has tracked apps configured
            val prefs = applicationContext.getSharedPreferences("TimeCellPrefs", Context.MODE_PRIVATE)
            val jsonString = prefs.getString("locked_apps_json", null)
            val hasTrackedApps = jsonString != null && jsonString.trim() != "[]" && jsonString.length > 5

            if (!hasTrackedApps) {
                return Result.success()
            }

            // Check if accessibility service is running
            val am = applicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabled = enabledServices?.any {
                it.resolveInfo?.serviceInfo?.packageName == applicationContext.packageName &&
                it.resolveInfo?.serviceInfo?.name?.contains("TimeCellAccessibilityService") == true
            } ?: false

            if (!isEnabled) {
                TimeCellLogger.w(applicationContext, "Watchdog", "Accessibility service disabled by system with active tracked apps. Sending alert.")
                TimeCellNotificationManager.sendWatchdogAlert(applicationContext)
            } else {
                TimeCellLogger.d(applicationContext, "Watchdog", "Accessibility service verified active.")
            }

            // Refresh widgets as part of periodic work
            TimeCellWidgetProvider.updateAllWidgets(applicationContext)

        } catch (e: Exception) {
            TimeCellLogger.e(applicationContext, "Watchdog", "Watchdog execution error", e)
        }
        return Result.success()
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "TimeCellAccessibilityWatchdog"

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
                TimeCellLogger.i(context, "Watchdog", "Enqueued 15m periodic accessibility watchdog.")
            } catch (e: Exception) {
                TimeCellLogger.e(context, "Watchdog", "Failed to schedule periodic watchdog", e)
            }
        }
    }
}
