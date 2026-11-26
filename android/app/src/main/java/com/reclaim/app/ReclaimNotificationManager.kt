package com.reclaim.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object ReclaimNotificationManager {
    private const val TAG = "ReclaimNotification"

    const val CHANNEL_ALERTS = "reclaim_alerts_v2"
    const val CHANNEL_DAILY = "reclaim_daily_v2"
    const val CHANNEL_STATUS = "reclaim_status_v3"
    private const val LEGACY_CHANNEL_STATUS_V2 = "reclaim_status_v2"

    private const val PREFS_NAME = "ReclaimPrefs"
    private const val LEGACY_PREFS_NAME = "TimeCellPrefs"
    private const val KEY_NOTIF_WARNINGS = "notif_warnings_enabled"
    private const val KEY_NOTIF_LOCKS = "notif_locks_enabled"
    private const val KEY_NOTIF_RESET = "notif_reset_enabled"
    private const val KEY_NOTIF_STATUS = "notif_status_enabled"
    private const val KEY_ENFORCEMENT_PAUSED = "enforcement_paused"

    const val STATUS_BAR_NOTIFICATION_ID = 9005
    private const val KEY_WATCHDOG_LAST_ALERT_MS = "watchdog_last_alert_ms"
    private const val WATCHDOG_COOLDOWN_MS = 30 * 60 * 1000L

    // Deduplication sets scoped to current date
    private val warnedPackagesToday = mutableSetOf<String>()
    private val lockedPackagesToday = mutableSetOf<String>()
    private var lastDeliveryDate: String = ""

    private val dateFormatter: ThreadLocal<SimpleDateFormat> = ThreadLocal.withInitial {
        SimpleDateFormat("yyyy-MM-dd", Locale.US)
    }

    private fun formatTodayDate(): String {
        return (dateFormatter.get() ?: SimpleDateFormat("yyyy-MM-dd", Locale.US)).format(Date())
    }

    private fun ensureDeliveryDate() {
        val today = formatTodayDate()
        if (today != lastDeliveryDate) {
            warnedPackagesToday.clear()
            lockedPackagesToday.clear()
            lastDeliveryDate = today
        }
    }

    fun resetDailyWarnings() {
        warnedPackagesToday.clear()
        lockedPackagesToday.clear()
        val today = formatTodayDate()
        lastDeliveryDate = today
        Log.d(TAG, "Cleared daily notification deduplication sets for new day ($today)")
    }

    fun initChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return

            // Remove deprecated duplicate legacy channels if present
            manager.deleteNotificationChannel("reclaim_channel")
            manager.deleteNotificationChannel(LEGACY_CHANNEL_STATUS_V2)

            // Channel 1: High Priority Heads-up Alerts (5m warnings & lockout events)
            val alertsChannel = NotificationChannel(
                CHANNEL_ALERTS,
                "App limits",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Alerts before an app limit is reached"
                enableVibration(true)
                setShowBadge(true)
            }
            manager.createNotificationChannel(alertsChannel)

            // Channel 2: Daily Reports (Midnight Reset)
            val dailyChannel = NotificationChannel(
                CHANNEL_DAILY,
                "Activity summaries",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Daily limit resets and weekly summaries"
                enableVibration(false)
                setSound(null, null)
                setShowBadge(false)
            }
            manager.createNotificationChannel(dailyChannel)

            // Channel 3: Foreground Shield Status (Min Importance = zero status-bar icon clutter)
            val statusChannel = NotificationChannel(
                CHANNEL_STATUS,
                "Persistent notification",
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = "Keeps app limits active in the background"
                enableVibration(false)
                setSound(null, null)
                setShowBadge(false)
            }
            manager.createNotificationChannel(statusChannel)

            Log.d(TAG, "Reclaim notification channels initialized successfully")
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

    private fun deliveryKey(kind: String, packageName: String) = "notification_${kind}_$packageName"

    private fun deliveredToday(context: Context, kind: String, packageName: String): Boolean {
        val today = formatTodayDate()
        return SecurityHelper.getAppPrefs(context).getString(deliveryKey(kind, packageName), null) == today
    }

    private fun recordDelivery(context: Context, kind: String, packageName: String) {
        val today = formatTodayDate()
        SecurityHelper.getAppPrefs(context).edit().putString(deliveryKey(kind, packageName), today).apply()
    }

    private fun canPostNotifications(context: Context): Boolean {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        }
        return true
    }

    @Synchronized
    fun sendWarningNotification(context: Context, packageName: String, appName: String, remainingMins: Int) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_WARNINGS, true) || !canPostNotifications(context)) {
                return
            }

            ensureDeliveryDate()

            // Deduplicate: Send warning only once per package per date
            if (warnedPackagesToday.contains(packageName) || deliveredToday(context, "warning", packageName)) {
                return
            }

            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("$appName · ${remainingMins}m left")
                .setContentText("Will block at limit until 12:00 AM")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            if (manager != null) {
                manager.notify(packageName, 1001, builder.build())
                // Only record successful delivery after notify() succeeds
                warnedPackagesToday.add(packageName)
                recordDelivery(context, "warning", packageName)
                Log.d(TAG, "Sent 5m warning notification for $appName ($packageName:1001)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send warning notification", e)
        }
    }

    @Synchronized
    fun sendLockoutNotification(context: Context, packageName: String, appName: String) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_LOCKS, true) || !canPostNotifications(context)) {
                return
            }

            ensureDeliveryDate()

            // Deduplicate: Send lockout alert only once per package per date
            if (lockedPackagesToday.contains(packageName) || deliveredToday(context, "lock", packageName)) {
                return
            }
            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("$appName locked")
                .setContentText("Unlocks at 12:00 AM")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            if (manager != null) {
                manager.cancel(packageName, 1001)
                manager.notify(packageName, 1002, builder.build())
                lockedPackagesToday.add(packageName)
                recordDelivery(context, "lock", packageName)
                Log.d(TAG, "Sent lockout notification for $appName ($packageName:1002)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send lockout notification", e)
        }
    }

    @Synchronized
    fun sendCategoryLockoutNotification(context: Context, category: String, appName: String) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_LOCKS, true) || !canPostNotifications(context)) {
                return
            }
            val normalizedCat = category.trim().uppercase(Locale.US)
            if (normalizedCat.isEmpty()) return
            val dedupeKey = "cat_$normalizedCat"

            ensureDeliveryDate()
            if (lockedPackagesToday.contains(dedupeKey) || deliveredToday(context, "lock", dedupeKey)) {
                return
            }
            initChannels(context)

            val catLabel = normalizedCat.lowercase(Locale.US).replaceFirstChar { it.uppercase() }
            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("$catLabel limit reached")
                .setContentText("$catLabel category unlocks at 12:00 AM")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            if (manager != null) {
                manager.notify(dedupeKey, 1003, builder.build())
                lockedPackagesToday.add(dedupeKey)
                recordDelivery(context, "lock", dedupeKey)
                Log.d(TAG, "Sent category lockout notification for $catLabel ($dedupeKey:1003)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send category lockout notification", e)
        }
    }

    fun sendMidnightResetNotification(context: Context, unlockedCount: Int) {
        try {
            // Bookkeeping reset happens unconditionally
            resetDailyWarnings()
            val managerForCleanup = context.getSystemService(NotificationManager::class.java)
            val apps = org.json.JSONArray(SecurityHelper.getAppPrefs(context).getString("locked_apps_json", "[]") ?: "[]")
            for (i in 0 until apps.length()) {
                val pkg = apps.optJSONObject(i)?.optString("packageName") ?: continue
                managerForCleanup?.cancel(pkg, 1001)
                managerForCleanup?.cancel(pkg, 1002)
            }
            for (cat in listOf("SOCIAL", "GAMES", "MEDIA", "BROWSERS", "TOOLS")) {
                managerForCleanup?.cancel("cat_$cat", 1003)
            }

            if (!getPrefBoolean(context, KEY_NOTIF_RESET, true) || unlockedCount <= 0 || deliveredToday(context, "reset", "daily") || !canPostNotifications(context)) {
                return
            }

            initChannels(context)

            val pendingIntent = getLaunchPendingIntent(context)
            val textContent = "$unlockedCount app${if (unlockedCount == 1) "" else "s"} unlocked"

            val builder = NotificationCompat.Builder(context, CHANNEL_DAILY)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("Limits reset")
                .setContentText(textContent)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.notify(9001, builder.build())
            if (manager != null) recordDelivery(context, "reset", "daily")
            Log.d(TAG, "Sent midnight reset notification")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send midnight reset notification", e)
        }
    }

    fun clearWarning(packageName: String) {
        warnedPackagesToday.remove(packageName)
        lockedPackagesToday.remove(packageName)
    }

    fun buildActiveSummary(context: Context): String {
        return try {
            if (SecurityHelper.isFocusSessionActive(context)) {
                return "Focus session active"
            }
            val prefs = SecurityHelper.getAppPrefs(context)
            val jsonStr = prefs.getString("locked_apps_json", "[]") ?: "[]"
            val apps = org.json.JSONArray(jsonStr)
            var activeCount = 0
            for (i in 0 until apps.length()) {
                val item = apps.optJSONObject(i) ?: continue
                val scheduleType = item.optString("scheduleType", "everyday")
                if (!SecurityHelper.isScheduleActiveToday(scheduleType)) continue
                val effectiveLimit = SecurityHelper.getEffectiveDailyLimitMs(
                    item.optDouble("dailyLimitMs", 0.0),
                    item.optDouble("weekendLimitMs", 0.0)
                )
                if (effectiveLimit > 0.0) activeCount++
            }
            activeCount += SecurityHelper.getCategoryLimits(context).values.count { it > 0L }
            if (activeCount > 0) {
                "$activeCount limit${if (activeCount == 1) "" else "s"} active"
            } else {
                "App limits active"
            }
        } catch (_: Exception) {
            "App limits active"
        }
    }

    fun buildStatusBarNotification(context: Context, summaryText: String? = null): android.app.Notification? {
        return try {
            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)
            val contentText = summaryText?.takeIf { it.isNotBlank() } ?: buildActiveSummary(context)

            NotificationCompat.Builder(context, CHANNEL_STATUS)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("Reclaim is active")
                .setContentText(contentText)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setOngoing(true)
                .setSilent(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setContentIntent(pendingIntent)
                .build()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to build status bar notification", e)
            null
        }
    }

    fun isStatusBarNotificationActive(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
        return try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return false
            manager.activeNotifications.any { it.id == STATUS_BAR_NOTIFICATION_ID }
        } catch (_: Exception) {
            false
        }
    }

    fun updateStatusBarNotification(context: Context, isEnabled: Boolean, summaryText: String? = null) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (!isEnabled) {
                manager.cancel(STATUS_BAR_NOTIFICATION_ID)
                return
            }

            val notification = buildStatusBarNotification(context, summaryText) ?: return
            manager.notify(STATUS_BAR_NOTIFICATION_ID, notification)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to update status bar notification", e)
        }
    }

    fun clearWatchdogDelivery(context: Context) {
        try {
            val prefs = SecurityHelper.getAppPrefs(context)
            prefs.edit()
                .remove(KEY_WATCHDOG_LAST_ALERT_MS)
                .remove(deliveryKey("watchdog", "service"))
                .apply()
            context.getSystemService(NotificationManager::class.java)?.cancel(9003)
        } catch (_: Exception) {}
    }

    fun sendWatchdogAlert(
        context: Context,
        title: String = "Accessibility turned off",
        text: String = "Tap to turn Accessibility back on"
    ) {
        try {
            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle(title)
                .setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            val prefs = SecurityHelper.getAppPrefs(context)
            val now = System.currentTimeMillis()
            val lastAlertAt = prefs.getLong(KEY_WATCHDOG_LAST_ALERT_MS, 0L)
            if (lastAlertAt <= 0L || (now - lastAlertAt) >= WATCHDOG_COOLDOWN_MS || now < lastAlertAt) {
                manager.notify(9003, builder.build())
                prefs.edit()
                    .putLong(KEY_WATCHDOG_LAST_ALERT_MS, now)
                    .remove(deliveryKey("watchdog", "service"))
                    .apply()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send watchdog alert", e)
        }
    }

    fun sendWeeklySummary(context: Context, totalUsageHours: Double, diffPercent: Double) {
        try {
            if (!getPrefBoolean(context, KEY_NOTIF_RESET, true) || deliveredToday(context, "weekly", "summary") || !canPostNotifications(context)) return
            initChannels(context)
            val pendingIntent = getLaunchPendingIntent(context)
            val hoursStr = String.format(Locale.US, "%.1f", totalUsageHours)
            val deltaPart = when {
                diffPercent < -1.0 -> String.format(Locale.US, " (−%.0f%% vs last week)", Math.abs(diffPercent))
                diffPercent > 1.0 -> String.format(Locale.US, " (+%.0f%% vs last week)", diffPercent)
                else -> ""
            }
            val text = "${hoursStr}h this week${deltaPart}"
            val builder = NotificationCompat.Builder(context, CHANNEL_DAILY)
                .setSmallIcon(R.drawable.reclaim_notification)
                .setColor(android.graphics.Color.parseColor(ReclaimWidgetProvider.getThemeAccentHex(context)))
                .setContentTitle("Weekly summary")
                .setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(NotificationManager::class.java)
            manager?.notify(9004, builder.build())
            if (manager != null) recordDelivery(context, "weekly", "summary")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to send weekly summary notification", e)
        }
    }
}
