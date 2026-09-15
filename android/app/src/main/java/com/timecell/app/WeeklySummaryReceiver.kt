package com.timecell.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar
import java.util.TimeZone

class WeeklySummaryReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        TimeCellLogger.i(context, TAG, "WeeklySummaryReceiver triggered.")

        // Reschedule next Sunday
        scheduleWeeklySummaryAlarm(context)

        // Calculate this week vs last week
        try {
            val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
            val now = System.currentTimeMillis()
            val oneWeekMs = 7 * 24 * 3600 * 1000L

            val thisWeekStart = now - oneWeekMs
            val priorWeekStart = thisWeekStart - oneWeekMs

            // Query daily usage stats
            val thisWeekStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, thisWeekStart, now)
            val priorWeekStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, priorWeekStart, thisWeekStart)

            var thisWeekTotalMs = 0L
            for (stat in thisWeekStats) {
                thisWeekTotalMs += stat.totalTimeInForeground
            }

            var priorWeekTotalMs = 0L
            for (stat in priorWeekStats) {
                priorWeekTotalMs += stat.totalTimeInForeground
            }

            val totalHours = thisWeekTotalMs / 3600000.0
            val diffPercent = if (priorWeekTotalMs > 0) {
                ((thisWeekTotalMs - priorWeekTotalMs).toDouble() / priorWeekTotalMs.toDouble()) * 100.0
            } else {
                0.0
            }

            TimeCellNotificationManager.sendWeeklySummary(context, totalHours, diffPercent)
        } catch (e: Exception) {
            TimeCellLogger.e(context, TAG, "Failed computing weekly summary", e)
        }
    }

    companion object {
        private const val TAG = "WeeklySummary"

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
                TimeCellLogger.i(context, TAG, "Scheduled weekly summary alarm for ${calendar.time}")
            } catch (e: Exception) {
                TimeCellLogger.e(context, TAG, "Failed scheduling weekly summary alarm", e)
            }
        }
    }
}
