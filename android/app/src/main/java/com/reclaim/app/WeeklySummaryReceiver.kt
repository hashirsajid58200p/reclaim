package com.reclaim.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar
import java.util.TimeZone
import java.util.concurrent.Executors

class WeeklySummaryReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action
        val appCtx = context.applicationContext ?: context
        val pendingResult = goAsync()
        summaryExecutor.execute {
            try {
                handleReceive(appCtx, action)
            } finally {
                pendingResult.finish()
            }
        }
    }

    private fun handleReceive(context: Context, action: String?) {
        ReclaimLogger.i(context, TAG, "WeeklySummaryReceiver triggered (action=$action).")

        // Reschedule next Sunday
        scheduleWeeklySummaryAlarm(context)

        if (action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == Intent.ACTION_USER_UNLOCKED ||
            action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED) {
            return
        }

        // Calculate this week vs last week
        try {
            if (!SecurityHelper.hasUsageStatsPermission(context)) return
            val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
            val now = System.currentTimeMillis()
            val oneWeekMs = 7 * 24 * 3600 * 1000L

            val thisWeekStart = now - oneWeekMs
            val priorWeekStart = thisWeekStart - oneWeekMs

            val homePackages = SecurityHelper.getHomePackages(context)
            val imePackages = SecurityHelper.getImePackages(context)

            // Query daily usage stats & deduplicate overlapping buckets per package/day
            val thisWeekStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, thisWeekStart, now)
            val priorWeekStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, priorWeekStart, thisWeekStart)

            fun sumWindowMs(
                stats: List<android.app.usage.UsageStats>?,
                windowStart: Long,
                windowEnd: Long
            ): Long {
                if (stats == null) return 0L
                val bucketMap = HashMap<Pair<String, Long>, Long>()
                val toleranceStart = windowStart - 24 * 3600_000L
                for (stat in stats) {
                    if (stat.lastTimeStamp <= windowStart || stat.firstTimeStamp >= windowEnd) continue
                    if (stat.firstTimeStamp < toleranceStart) continue
                    if (SecurityHelper.isExcludedFromUsageTotal(context, stat.packageName, homePackages, imePackages)) continue
                    val key = Pair(stat.packageName, stat.firstTimeStamp)
                    val prev = bucketMap[key] ?: 0L
                    if (stat.totalTimeInForeground > prev) {
                        bucketMap[key] = stat.totalTimeInForeground
                    }
                }
                return bucketMap.values.sum().coerceAtMost(windowEnd - windowStart)
            }

            val thisWeekTotalMs = sumWindowMs(thisWeekStats, thisWeekStart, now)
            val priorWeekTotalMs = sumWindowMs(priorWeekStats, priorWeekStart, thisWeekStart)

            val totalHours = thisWeekTotalMs / 3600000.0
            val diffPercent = if (priorWeekTotalMs > 0) {
                ((thisWeekTotalMs - priorWeekTotalMs).toDouble() / priorWeekTotalMs.toDouble()) * 100.0
            } else {
                0.0
            }

            ReclaimNotificationManager.sendWeeklySummary(context, totalHours, diffPercent)
        } catch (e: Exception) {
            ReclaimLogger.e(context, TAG, "Failed computing weekly summary", e)
        }
    }

    companion object {
        private const val TAG = "WeeklySummary"
        private val summaryExecutor = Executors.newSingleThreadExecutor { r ->
            Thread(r, "ReclaimWeeklyBg").apply { isDaemon = true }
        }

        fun scheduleWeeklySummaryAlarm(context: Context) {
            try {
                val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val intent = Intent(context, WeeklySummaryReceiver::class.java)
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
                val pendingIntent = PendingIntent.getBroadcast(context, 2002, intent, flags)

                // Schedule for upcoming Sunday at 8:00 PM (20:00)
                val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
                    set(Calendar.HOUR_OF_DAY, 20)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                    while (get(Calendar.DAY_OF_WEEK) != Calendar.SUNDAY || timeInMillis <= System.currentTimeMillis()) {
                        add(Calendar.DAY_OF_YEAR, 1)
                    }
                }

                val triggerTime = calendar.timeInMillis
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    if (alarmManager.canScheduleExactAlarms()) {
                        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                    } else {
                        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                    }
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                } else {
                    alarmManager.set(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                }
                ReclaimLogger.i(context, TAG, "Scheduled weekly summary alarm for ${calendar.time}")
            } catch (e: Exception) {
                ReclaimLogger.e(context, TAG, "Failed scheduling weekly summary alarm", e)
            }
        }
    }
}
