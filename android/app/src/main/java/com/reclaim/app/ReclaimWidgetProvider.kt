package com.reclaim.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray

class ReclaimWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val appCtx = context.applicationContext ?: context
        val pendingResult = goAsync()
        widgetExecutor.execute {
            try {
                for (widgetId in appWidgetIds) {
                    updateAppWidget(appCtx, appWidgetManager, widgetId)
                }
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        private val widgetExecutor = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
            Thread(r, "ReclaimWidgetUpdate").apply { isDaemon = true }
        }
        private fun isWidgetDark(context: Context): Boolean {
            val prefs = SecurityHelper.getAppPrefs(context)
            return when (prefs.getString("pref_appearance_mode", "system")) {
                "light" -> false
                "dark" -> true
                else -> (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
        }

        private val PROGRESS_VIEW_IDS = intArrayOf(
            R.id.widget_progress,
            R.id.widget_progress_light,
            R.id.widget_progress_coral_dark,
            R.id.widget_progress_coral_light,
            R.id.widget_progress_ocean_dark,
            R.id.widget_progress_ocean_light,
            R.id.widget_progress_mint_dark,
            R.id.widget_progress_mint_light,
            R.id.widget_progress_apricot_dark,
            R.id.widget_progress_apricot_light
        )

        fun getThemeAccentHex(context: Context): String {
            return ReclaimAccessibilityService.getNativeThemeColors(context).fill
        }

        private fun getThemeLightInkHex(context: Context): String {
            return ReclaimAccessibilityService.getNativeThemeColors(context).lightInk
        }

        private fun resolveWidgetBgDrawable(themeKey: String, dark: Boolean): Int {
            return when (themeKey) {
                "coral" -> if (dark) R.drawable.widget_bg_coral_dark else R.drawable.widget_bg_coral_light
                "ocean" -> if (dark) R.drawable.widget_bg_ocean_dark else R.drawable.widget_bg_ocean_light
                "mint" -> if (dark) R.drawable.widget_bg_mint_dark else R.drawable.widget_bg_mint_light
                "apricot" -> if (dark) R.drawable.widget_bg_apricot_dark else R.drawable.widget_bg_apricot_light
                else -> if (dark) R.drawable.widget_bg_glacier_dark else R.drawable.widget_bg_glacier_light
            }
        }

        private fun resolveProgressViewId(themeKey: String, dark: Boolean): Int {
            return when (themeKey) {
                "coral" -> if (dark) R.id.widget_progress_coral_dark else R.id.widget_progress_coral_light
                "ocean" -> if (dark) R.id.widget_progress_ocean_dark else R.id.widget_progress_ocean_light
                "mint" -> if (dark) R.id.widget_progress_mint_dark else R.id.widget_progress_mint_light
                "apricot" -> if (dark) R.id.widget_progress_apricot_dark else R.id.widget_progress_apricot_light
                else -> if (dark) R.id.widget_progress else R.id.widget_progress_light
            }
        }

        private fun setWidgetProgress(
            views: RemoteViews,
            themeKey: String,
            dark: Boolean,
            accentColor: Int,
            progress: Int
        ) {
            val activeId = resolveProgressViewId(themeKey, dark)
            for (viewId in PROGRESS_VIEW_IDS) {
                views.setViewVisibility(viewId, if (viewId == activeId) View.VISIBLE else View.GONE)
            }
            views.setProgressBar(activeId, 100, progress, false)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                views.setColorStateList(activeId, "setProgressTintList", ColorStateList.valueOf(accentColor))
            }
        }

        fun updateAppWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.reclaim_widget)

            // Setup click PendingIntent to launch app via active launcher alias
            val launchIntent = (context.packageManager.getLaunchIntentForPackage(context.packageName)
                ?: Intent(context, MainActivity::class.java)).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getActivity(context, 0, launchIntent, flags)
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            val dark = isWidgetDark(context)
            val themeKey = ReclaimAccessibilityService.getNativeThemeKey(context)
            val surfaces = ReclaimAccessibilityService.getNativeSurfaces(context, dark)
            val bgDrawableRes = resolveWidgetBgDrawable(themeKey, dark)
            val primaryColor = surfaces.primary
            val secondaryColor = surfaces.secondary
            val accentColor = Color.parseColor(getThemeAccentHex(context))
            val statusAccentColor = if (dark) accentColor else Color.parseColor(getThemeLightInkHex(context))

            views.setInt(R.id.widget_root, "setBackgroundResource", bgDrawableRes)
            views.setTextColor(R.id.widget_header, secondaryColor)
            views.setTextColor(R.id.widget_app_name, primaryColor)
            views.setTextColor(R.id.widget_remaining, secondaryColor)

            // Check Focus Session
            if (SecurityHelper.isFocusSessionActive(context)) {
                val remainingMs = SecurityHelper.getFocusSessionUntil(context) - System.currentTimeMillis()
                val remainingMins = Math.max(1, Math.round(remainingMs / 60000.0).toInt())
                views.setTextViewText(R.id.widget_header, "Reclaim")
                views.setTextViewText(R.id.widget_status, "Focus")
                views.setTextColor(R.id.widget_status, statusAccentColor)
                views.setTextViewText(R.id.widget_app_name, "Focus session active")
                views.setTextViewText(R.id.widget_remaining, "${remainingMins}m remaining")
                setWidgetProgress(views, themeKey, dark, accentColor, 100)
                appWidgetManager.updateAppWidget(appWidgetId, views)
                return
            }

            // Read tracked apps
            try {
                SecurityHelper.ensureDailyResetIfNeeded(context)
                val prefs = SecurityHelper.getAppPrefs(context)
                val jsonString = prefs.getString("locked_apps_json", null)
                val jsonArray = if (jsonString != null) JSONArray(jsonString) else JSONArray()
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
                        if (usedMs >= effectiveLimitMs) {
                            isAnyLocked = true
                            lockedAppName = appName
                            break
                        }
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

                val categoryLimits = SecurityHelper.getCategoryLimits(context)
                val lockedCat = categoryLimits.entries.firstOrNull { (cat, cap) ->
                    cap > 0L && SecurityHelper.isCategoryLimitExceeded(context, cat)
                }?.key
                val hasActiveCategoryLimits = categoryLimits.values.any { it > 0L }

                if (isAnyLocked) {
                    views.setTextViewText(R.id.widget_header, "Reclaim")
                    views.setTextViewText(R.id.widget_status, "Locked")
                    views.setTextColor(R.id.widget_status, statusAccentColor)
                    views.setTextViewText(R.id.widget_app_name, lockedAppName)
                    views.setTextViewText(R.id.widget_remaining, "Locked until 12:00 AM")
                    setWidgetProgress(views, themeKey, dark, accentColor, 100)
                } else if (lockedCat != null) {
                    val catLabel = lockedCat.lowercase().replaceFirstChar { it.uppercase() }
                    views.setTextViewText(R.id.widget_header, "Reclaim")
                    views.setTextViewText(R.id.widget_status, "Locked")
                    views.setTextColor(R.id.widget_status, statusAccentColor)
                    views.setTextViewText(R.id.widget_app_name, "$catLabel limit reached")
                    views.setTextViewText(R.id.widget_remaining, "Locked until 12:00 AM")
                    setWidgetProgress(views, themeKey, dark, accentColor, 100)
                } else if (mostConstrainedApp != null) {
                    views.setTextViewText(R.id.widget_header, "Reclaim")
                    views.setTextViewText(R.id.widget_status, "Active")
                    views.setTextColor(R.id.widget_status, statusAccentColor)
                    views.setTextViewText(R.id.widget_app_name, mostConstrainedApp)
                    views.setTextViewText(R.id.widget_remaining, "${mostConstrainedRemainingMins}m left · $highestPercent% used")
                    setWidgetProgress(views, themeKey, dark, accentColor, highestPercent)
                } else if (jsonArray.length() > 0 || hasActiveCategoryLimits) {
                    views.setTextViewText(R.id.widget_header, "Reclaim")
                    views.setTextViewText(R.id.widget_status, "Clear")
                    views.setTextColor(R.id.widget_status, secondaryColor)
                    views.setTextViewText(R.id.widget_app_name, "All clear")
                    views.setTextViewText(R.id.widget_remaining, "Within daily limits")
                    setWidgetProgress(views, themeKey, dark, accentColor, 0)
                } else {
                    views.setTextViewText(R.id.widget_header, "Reclaim")
                    views.setTextViewText(R.id.widget_status, "Ready")
                    views.setTextColor(R.id.widget_status, secondaryColor)
                    views.setTextViewText(R.id.widget_app_name, "No limits set")
                    views.setTextViewText(R.id.widget_remaining, "Tap to add an app")
                    setWidgetProgress(views, themeKey, dark, accentColor, 0)
                }
            } catch (e: Exception) {
                ReclaimLogger.e(context, "ReclaimWidget", "Error updating widget view", e)
                setWidgetProgress(views, themeKey, dark, accentColor, 0)
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        fun updateAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
            val componentName = ComponentName(context, ReclaimWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(componentName)
            for (id in ids) {
                updateAppWidget(context, appWidgetManager, id)
            }
        }
    }
}
