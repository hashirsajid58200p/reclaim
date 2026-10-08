package com.blackout.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object BlackoutNotificationManager {
    private const val TAG = "BlackoutNotification"

    const val CHANNEL_ALERTS = "blackout_alerts"
    const val CHANNEL_DAILY = "blackout_daily"
    const val CHANNEL_STATUS = "blackout_status"

    private const val PREFS_NAME = "BlackoutPrefs"
    private const val LEGACY_PREFS_NAME = "TimeCellPrefs"
    private const val KEY_NOTIF_WARNINGS = "notif_warnings_enabled"
    private const val KEY_NOTIF_LOCKS = "notif_locks_enabled"
    private const val KEY_NOTIF_RESET = "notif_reset_enabled"
    private const val KEY_NOTIF_STATUS = "notif_status_enabled"
    private const val KEY_ENFORCEMENT_PAUSED = "enforcement_paused"

    private const val STATUS_BAR_NOTIFICATION_ID = 9005

    // Deduplication map scoped to current date
    private val warnedPackagesToday = mutableSetOf<String>()
    private var lastWarningDate: String = ""

    private fun ensureWarningDate() {
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        if (today != lastWarningDate) {
            warnedPackagesToday.clear()
            lastWarningDate = today
        }
    }

    fun resetDailyWarnings() {
        warnedPackagesToday.clear()
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        lastWarningDate = today
        Log.d(TAG, "Cleared warnedPackagesToday for new day ($today)")
    }

    fun initChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return

            // Channel 1: High Priority Heads-up Alerts (5m warnings & lockout events)
            val alertsChannel = NotificationChannel(
                CHANNEL_ALERTS,
                "Blackout Lock & Warning Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Critical warnings when allowances near completion and lockout confirmations"
                enableVibration(true)
                setShowBadge(true)
            }
            manager.createNotificationChannel(alertsChannel)

            // Channel 2: Daily Reports (Midnight Reset)
            val dailyChannel = NotificationChannel(
                CHANNEL_DAILY,
                "Daily Focus Briefs",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Midnight reset notifications and daily focus reports"
                enableVibration(false)
                setShowBadge(true)
            }
            manager.createNotificationChannel(dailyChannel)

            // Channel 3: Ongoing Status Bar Indicator (Low Importance)
            val statusChannel = NotificationChannel(
                CHANNEL_STATUS,
                "Ongoing Focus Monitor",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Persistent status bar indicator showing active limits and screen time"
                enableVibration(false)
                setShowBadge(false)
            }
            manager.createNotificationChannel(statusChannel)

            Log.d(TAG, "Blackout notification channels initialized successfully")
        }
    }

    private fun getLaunchPendingIntent(context: Context): PendingIntent {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?: Intent(context, MainActivity::class.java)
        launchIntent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
        return PendingIntent.getActivity(context, 0, launchIntent, flags)
    }

    private fun getPrefBoolean(context: Context, key: String, defaultVal: Boolean): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (prefs.contains(key)) return prefs.getBoolean(key, defaultVal)
        val oldPrefs = context.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
        return oldPrefs.getBoolean(key, defaultVal)
    }

    fun sendWarningNotification(context: Context, packageName: String, appName: String, remainingMins: Int) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_WARNINGS, true)) {
                return
            }

            ensureWarningDate()

            // Deduplicate: Send warning only once per package per date
            if (warnedPackagesToday.contains(packageName)) {
                return
            }

            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("$appName: 5 minutes remaining")
                .setContentText("$remainingMins minutes remaining today before this app locks until midnight.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            val notifId = (packageName.hashCode() and 0x7FFFFFFF) % 10000 + 1000
            if (manager != null) {
                manager.notify(notifId, builder.build())
                // Only record successful delivery after notify() succeeds
                warnedPackagesToday.add(packageName)
                Log.d(TAG, "Sent 5m warning notification for $appName (ID: $notifId)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send warning notification", e)
        }
    }

    fun sendLockoutNotification(context: Context, packageName: String, appName: String) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_LOCKS, true)) {
                return
            }

            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("$appName is locked")
                .setContentText("You've reached your daily limit for $appName. Locked until midnight.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            val notifId = (packageName.hashCode() and 0x7FFFFFFF) % 10000 + 2000
            manager?.notify(notifId, builder.build())
            Log.d(TAG, "Sent lockout notification for $appName (ID: $notifId)")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send lockout notification", e)
        }
    }

    fun sendMidnightResetNotification(context: Context, unlockedCount: Int) {
        try {
            // Bookkeeping reset happens unconditionally
            resetDailyWarnings()

            if (!getPrefBoolean(context, KEY_NOTIF_RESET, true)) {
                return
            }

            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val textContent = if (unlockedCount > 0) {
                "Midnight reset complete. Daily limits for $unlockedCount apps have been restored."
            } else {
                "Midnight reset complete. Daily allowances restored."
            }

            val builder = NotificationCompat.Builder(context, CHANNEL_DAILY)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("Daily limits reset")
                .setContentText(textContent)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.notify(9001, builder.build())
            Log.d(TAG, "Sent midnight reset notification")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send midnight reset notification", e)
        }
    }

    fun clearWarning(packageName: String) {
        warnedPackagesToday.remove(packageName)
    }

    fun updateStatusBarNotification(context: Context, isEnabled: Boolean, summaryText: String? = null) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (!isEnabled || !getPrefBoolean(context, KEY_NOTIF_STATUS, true)) {
                manager.cancel(STATUS_BAR_NOTIFICATION_ID)
                return
            }

            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)

            val isPaused = getPrefBoolean(context, KEY_ENFORCEMENT_PAUSED, false)
            val contentText = summaryText ?: if (isPaused) {
                "Blackout • Monitoring mode (enforcement paused)"
            } else {
                "Blackout active • Discipline mode running"
            }

            val builder = NotificationCompat.Builder(context, CHANNEL_STATUS)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("Blackout Active")
                .setContentText(contentText)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOngoing(true)
                .setContentIntent(pendingIntent)

            manager.notify(STATUS_BAR_NOTIFICATION_ID, builder.build())
        } catch (e: Exception) {
            Log.e(TAG, "Failed to update status bar notification", e)
        }
    }

    fun sendWatchdogAlert(context: Context) {
        try {
            // Do NOT alert or fight intentional user pause for banking apps
            if (getPrefBoolean(context, KEY_ENFORCEMENT_PAUSED, false)) {
                Log.d(TAG, "Enforcement intentionally paused by user. Suppressing watchdog notification.")
                return
            }

            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("Protection Paused by System")
                .setContentText("Accessibility service was disabled in the background. Tap to re-enable enforcement.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.notify(9003, builder.build())
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send watchdog alert", e)
        }
    }

    fun sendWeeklySummary(context: Context, totalUsageHours: Double, diffPercent: Double) {
        try {
            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)
            val text = if (diffPercent < -1.0) {
                String.format(java.util.Locale.US, "Weekly screen time: %.1fh (%.0f%% less than prior week). Steady discipline.", totalUsageHours, Math.abs(diffPercent))
            } else if (diffPercent > 1.0) {
                String.format(java.util.Locale.US, "Weekly screen time: %.1fh (+%.0f%% vs prior week). Review your focus ledger.", totalUsageHours, diffPercent)
            } else {
                String.format(java.util.Locale.US, "Weekly screen time: %.1fh. Steady rhythm preserved.", totalUsageHours)
            }
            val builder = NotificationCompat.Builder(context, CHANNEL_DAILY)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("Weekly Discipline Summary")
                .setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.notify(9004, builder.build())
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send weekly summary notification", e)
        }
    }
}
