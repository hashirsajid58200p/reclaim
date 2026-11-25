package com.reclaim.app

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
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
                AppMonitorService.handleFocusSessionEnded()
            }

            if (!SecurityHelper.hasAnyActiveEnforcement(applicationContext)) {
                ReclaimWidgetProvider.updateAllWidgets(applicationContext)
                return Result.success()
            }

            // Always anchor foreground monitoring via AppMonitorService when enforcement is active
            AppMonitorService.ensureRunningIfNeeded(applicationContext)
            SecurityHelper.scheduleMidnightReset(applicationContext)
            SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(applicationContext)

            val mode = SecurityHelper.getEnforcementMode(applicationContext)
            if (mode == SecurityHelper.MODE_BANKING_SAFE) {
                ReclaimNotificationManager.clearWatchdogDelivery(applicationContext)
                if (AppMonitorService.isRunning) {
                    ReclaimLogger.d(applicationContext, "Watchdog", "Banking-Safe Monitor verified active.")
                } else {
                    ReclaimLogger.w(applicationContext, "Watchdog", "Banking-Safe Monitor not running; attempted restart.")
                }
            } else {
                val status = SecurityHelper.getAccessibilityServiceStatus(applicationContext)
                when (status.state) {
                    "ACTIVE" -> {
                        ReclaimLogger.d(applicationContext, "Watchdog", "Instant Shield accessibility service verified active.")
                        ReclaimNotificationManager.clearWatchdogDelivery(applicationContext)
                    }
                    "NEEDS_REBIND" -> {
                        ReclaimLogger.w(
                            applicationContext,
                            "Watchdog",
                            "Accessibility service needs rebind (enabledInSettings=${status.enabledInSettings}, boundInAm=${status.boundInAm}, instanceAlive=${status.instanceAlive}). Fallback AppMonitorService active."
                        )
                        ReclaimNotificationManager.sendWatchdogAlert(
                            applicationContext,
                            "Reclaim needs a quick refresh",
                            "Toggle Accessibility off and back on (fallback protection is active)"
                        )
                    }
                    else -> {
                        ReclaimLogger.w(
                            applicationContext,
                            "Watchdog",
                            "Accessibility service disabled in Settings while in Instant Shield mode. Fallback AppMonitorService active."
                        )
                        ReclaimNotificationManager.sendWatchdogAlert(
                            applicationContext,
                            "Instant Shield paused",
                            "Tap to re-enable Accessibility (Banking-Safe fallback active)"
                        )
                    }
                }
            }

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
                ReclaimLogger.i(context, "Watchdog", "Enqueued 15m periodic protection watchdog.")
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
                ReclaimLogger.i(context, "Watchdog", "Scheduled 20s post-boot protection watchdog check.")
            } catch (e: Exception) {
                ReclaimLogger.e(context, "Watchdog", "Failed to schedule post-boot watchdog check", e)
            }
        }
    }
}
