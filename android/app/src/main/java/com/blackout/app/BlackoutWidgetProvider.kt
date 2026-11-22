package com.blackout.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.widget.RemoteViews
import org.json.JSONArray

class BlackoutWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (widgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, widgetId)
        }
    }

    companion object {
        fun getThemeAccentHex(context: Context): String {
            val prefs = SecurityHelper.getAppPrefs(context)
            val theme = (prefs.getString("pref_color_theme", "coral") ?: "coral").lowercase()
            return when (theme) {
                "ocean" -> "#8ED3CC"
                "glacier" -> "#9CBFF0"
                "mint" -> "#A9D8B2"
                "apricot" -> "#EDB075"
                else -> "#E8A08F"
            }
        }

        fun updateAppWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.blackout_widget)

            // Setup click PendingIntent to launch app
            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getActivity(context, 0, launchIntent, flags)
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            val accentHex = getThemeAccentHex(context)
            val accentColor = Color.parseColor(accentHex)

            // Check Focus Session
            if (SecurityHelper.isFocusSessionActive(context)) {
                val remainingMs = SecurityHelper.getFocusSessionUntil(context) - System.currentTimeMillis()
                val remainingMins = Math.max(1, Math.round(remainingMs / 60000.0).toInt())
                views.setTextViewText(R.id.widget_header, "BLACKOUT // FOCUS SESSION")
                views.setTextViewText(R.id.widget_status, "STRICT")
                views.setTextColor(R.id.widget_status, accentColor)
                views.setTextViewText(R.id.widget_app_name, "Focus Mode Active")
                views.setTextViewText(R.id.widget_remaining, "${remainingMins}m remaining • No bypass")
                views.setProgressBar(R.id.widget_progress, 100, 100, false)
                appWidgetManager.updateAppWidget(appWidgetId, views)
                return
            }

            // Read tracked apps
            try {
                SecurityHelper.ensureDailyResetIfNeeded(context)
                val prefs = SecurityHelper.getAppPrefs(context)
                val jsonString = prefs.getString("locked_apps_json", null)
                if (jsonString != null) {
                    val jsonArray = JSONArray(jsonString)
                    var mostConstrainedApp: String? = null
                    var mostConstrainedRemainingMins = 0
                    var highestPercent = -1
                    var isAnyLocked = false
                    var lockedAppName = ""

                    for (i in 0 until jsonArray.length()) {
                        val item = jsonArray.optJSONObject(i) ?: continue
                        val pkg = item.optString("packageName")
                        val appName = item.optString("appName", pkg)
                        val scheduleType = item.optString("scheduleType", "everyday")
                        if (!SecurityHelper.isScheduleActiveToday(scheduleType)) continue

                        val isLocked = item.optBoolean("isLocked", false)
                        val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
                        val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
                        val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                        val initialUsageMs = item.optDouble("initialUsageMs", 0.0)
                        val storedUsedMs = item.optDouble("usedTodayMs", 0.0)

                        if (isLocked) {
                            isAnyLocked = true
                            lockedAppName = appName
                            break
                        }

                        if (effectiveLimitMs > 0) {
                            val liveUsage = SecurityHelper.getTodayPackageUsage(context, pkg).toDouble()
                            val effectiveInitial = if (liveUsage >= initialUsageMs) initialUsageMs else 0.0
                            val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
                            val usedMs = Math.max(storedUsedMs, liveElapsed)
                            val percent = Math.min(100, Math.round((usedMs / effectiveLimitMs) * 100).toInt())
                            val remainingMs = Math.max(0.0, effectiveLimitMs - usedMs)
                            val remainingMins = Math.max(0, Math.round(remainingMs / 60000.0).toInt())

                            if (percent > highestPercent) {
                                highestPercent = percent
                                mostConstrainedApp = appName
                                mostConstrainedRemainingMins = remainingMins
                            }
                        }
                    }

                    if (isAnyLocked) {
                        views.setTextViewText(R.id.widget_header, "BLACKOUT // DISCIPLINE")
                        views.setTextViewText(R.id.widget_status, "LOCKED")
                        views.setTextColor(R.id.widget_status, Color.parseColor("#F0A6AF"))
                        views.setTextViewText(R.id.widget_app_name, lockedAppName)
                        views.setTextViewText(R.id.widget_remaining, "Daily quota reached • Locked")
                        views.setProgressBar(R.id.widget_progress, 100, 100, false)
                    } else if (mostConstrainedApp != null) {
                        views.setTextViewText(R.id.widget_header, "BLACKOUT // MONITOR")
                        views.setTextViewText(R.id.widget_status, "ACTIVE")
                        views.setTextColor(R.id.widget_status, accentColor)
                        views.setTextViewText(R.id.widget_app_name, mostConstrainedApp)
                        views.setTextViewText(R.id.widget_remaining, "${mostConstrainedRemainingMins}m remaining ($highestPercent% used)")
                        views.setProgressBar(R.id.widget_progress, 100, highestPercent, false)
                    } else {
                        views.setTextViewText(R.id.widget_header, "BLACKOUT // DISCIPLINE")
                        views.setTextViewText(R.id.widget_status, "QUIET")
                        views.setTextColor(R.id.widget_status, Color.parseColor("#F5F5F2"))
                        views.setTextViewText(R.id.widget_app_name, "All Clear")
                        views.setTextViewText(R.id.widget_remaining, "Discipline ledger balanced")
                        views.setProgressBar(R.id.widget_progress, 100, 0, false)
                    }
                } else {
                    views.setTextViewText(R.id.widget_header, "BLACKOUT // READY")
                    views.setTextViewText(R.id.widget_status, "READY")
                    views.setTextColor(R.id.widget_status, Color.parseColor("#F5F5F2"))
                    views.setTextViewText(R.id.widget_app_name, "Tap to configure")
                    views.setTextViewText(R.id.widget_remaining, "No tracked limits set")
                    views.setProgressBar(R.id.widget_progress, 100, 0, false)
                }
            } catch (e: Exception) {
                BlackoutLogger.e(context, "BlackoutWidget", "Error updating widget view", e)
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        fun updateAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
            val componentName = ComponentName(context, BlackoutWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(componentName)
            for (id in ids) {
                updateAppWidget(context, appWidgetManager, id)
            }
        }
    }
}
