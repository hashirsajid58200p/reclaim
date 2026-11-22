package com.blackout.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.SharedPreferences
import android.os.Build
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import java.util.Calendar
import java.util.TimeZone

object SecurityHelper {
    private const val TAG = "BlackoutSecurity"
    private const val PREFS_FILE = "BlackoutSecurePrefs"
    private const val LEGACY_PREFS_FILE = "TimeCellSecurePrefs"
    private const val KEY_LOCKED_APPS_JSON = "locked_apps_json"
    private const val KEY_LOCK_EXPIRATION = "lock_expiration_timestamp"
    private const val KEY_HAS_ACTIVE_LOCKS = "has_active_locks"
    private const val KEY_LAST_RESET_DATE = "last_reset_date"
    @Volatile private var cachedSecurePrefs: SharedPreferences? = null

    fun getTodayDateString(): String {
        return java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    }

    fun getAppPrefs(context: Context): SharedPreferences {
        val prefs = context.getSharedPreferences("BlackoutPrefs", Context.MODE_PRIVATE)
        val legacyPrefs = context.getSharedPreferences("TimeCellPrefs", Context.MODE_PRIVATE)
        if (prefs.all.isEmpty() && legacyPrefs.all.isNotEmpty()) {
            val editor = prefs.edit()
            for ((key, value) in legacyPrefs.all) {
                when (value) {
                    is Boolean -> editor.putBoolean(key, value)
                    is Int -> editor.putInt(key, value)
                    is Long -> editor.putLong(key, value)
                    is Float -> editor.putFloat(key, value)
                    is String -> editor.putString(key, value)
                    is Set<*> -> @Suppress("UNCHECKED_CAST") editor.putStringSet(key, value as Set<String>)
                }
            }
            editor.apply()
        }
        if (prefs.getBoolean("enforcement_paused", false)) {
            prefs.edit().putBoolean("enforcement_paused", false).apply()
        }
        return prefs
    }

    private fun getPreferences(context: Context): SharedPreferences {
        cachedSecurePrefs?.let { return it }
        synchronized(this) {
            cachedSecurePrefs?.let { return it }
            val appCtx = context.applicationContext ?: context
            val initialized = try {
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()

                val prefs = EncryptedSharedPreferences.create(
                    appCtx,
                    PREFS_FILE,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                )

                // Migrate from legacy encrypted prefs if empty
                if (prefs.all.isEmpty()) {
                    try {
                        val legacyPrefs = EncryptedSharedPreferences.create(
                            appCtx,
                            LEGACY_PREFS_FILE,
                            masterKey,
                            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                        )
                        if (legacyPrefs.all.isNotEmpty()) {
                            val editor = prefs.edit()
                            for ((key, value) in legacyPrefs.all) {
                                when (value) {
                                    is Boolean -> editor.putBoolean(key, value)
                                    is Int -> editor.putInt(key, value)
                                    is Long -> editor.putLong(key, value)
                                    is Float -> editor.putFloat(key, value)
                                    is String -> editor.putString(key, value)
                                    is Set<*> -> @Suppress("UNCHECKED_CAST") editor.putStringSet(key, value as Set<String>)
                                }
                            }
                            editor.apply()
                        }
                    } catch (_: Exception) {
                        // Ignore legacy migration error
                    }
                }
                prefs
            } catch (e: Exception) {
                Log.w(TAG, "EncryptedSharedPreferences init failed, falling back to private prefs", e)
                val prefs = appCtx.getSharedPreferences("BlackoutPrivatePrefs", Context.MODE_PRIVATE)
                if (prefs.all.isEmpty()) {
                    val legacyPrivate = appCtx.getSharedPreferences("TimeCellPrivatePrefs", Context.MODE_PRIVATE)
                    if (legacyPrivate.all.isNotEmpty()) {
                        val editor = prefs.edit()
                        for ((key, value) in legacyPrivate.all) {
                            when (value) {
                                is Boolean -> editor.putBoolean(key, value)
                                is Int -> editor.putInt(key, value)
                                is Long -> editor.putLong(key, value)
                                is Float -> editor.putFloat(key, value)
                                is String -> editor.putString(key, value)
                                is Set<*> -> @Suppress("UNCHECKED_CAST") editor.putStringSet(key, value as Set<String>)
                            }
                        }
                        editor.apply()
                    }
                }
                prefs
            }
            cachedSecurePrefs = initialized
            return initialized
        }
    }

    private val KNOWN_LAUNCHER_PACKAGES = setOf(
        "com.transsion.XOSLauncher",
        "com.transsion.hilauncher",
        "com.android.launcher",
        "com.android.launcher3",
        "com.google.android.apps.nexuslauncher",
        "com.sec.android.app.launcher",
        "com.miui.home",
        "com.oppo.launcher",
        "com.huawei.android.launcher",
        "org.lineageos.trebuchet",
        "com.android.quickstep",
        "bitpit.launcher"
    )

    fun getHomePackages(context: Context): Set<String> {
        val result = KNOWN_LAUNCHER_PACKAGES.toMutableSet()
        try {
            val pm = context.packageManager
            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val allHome = pm.queryIntentActivities(homeIntent, 0)
            allHome.mapNotNullTo(result) { it.activityInfo?.packageName }
            val defaultHome = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            defaultHome.mapNotNullTo(result) { it.activityInfo?.packageName }
        } catch (_: Exception) {}
        return result
    }

    fun getImePackages(context: Context): Set<String> {
        return try {
            val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? android.view.inputmethod.InputMethodManager
            imm?.inputMethodList?.mapNotNull { it.packageName }?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun isIgnoredSystemPackage(pkg: String, imePackages: Set<String> = emptySet()): Boolean {
        if (imePackages.contains(pkg)) return true
        val lower = pkg.lowercase(java.util.Locale.US)
        return lower == "android" ||
                lower.contains("systemui") ||
                lower.contains("navigationbar") ||
                lower.contains("resolver") ||
                lower.contains("permissioncontroller") ||
                lower.contains("packageinstaller") ||
                lower.contains("inputmethod") ||
                lower.contains("keyboard")
    }

    fun isExcludedFromUsageTotal(
        context: Context,
        pkg: String,
        homePackages: Set<String> = getHomePackages(context),
        imePackages: Set<String> = getImePackages(context)
    ): Boolean {
        val selfPkg = context.packageName
        if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
            pkg == "com.timecell.app" || pkg.startsWith("com.timecell")) {
            return true
        }
        if (homePackages.contains(pkg) || imePackages.contains(pkg)) return true
        val lower = pkg.lowercase(java.util.Locale.US)
        if (lower.contains("launcher") || lower.contains("trebuchet") || lower.contains("quickstep")) {
            return true
        }
        return isIgnoredSystemPackage(pkg, imePackages)
    }

    fun inferAppCategory(context: Context, packageName: String, existingCategory: String? = null): String {
        val upper = existingCategory?.trim()?.uppercase(java.util.Locale.US) ?: ""
        if (upper in setOf("SOCIAL", "GAMES", "MEDIA", "BROWSERS", "TOOLS")) {
            return upper
        }
        val lower = packageName.lowercase(java.util.Locale.US)
        if (lower.contains("whatsapp") || lower.contains("instagram") || lower.contains("twitter") ||
            lower.contains("facebook") || lower.contains("snapchat") || lower.contains("tiktok") ||
            lower.contains("telegram") || lower.contains("reddit") || lower.contains("discord") ||
            lower.contains("threads") || lower.contains("linkedin") || lower.contains("pinterest") ||
            lower.contains("messenger")) {
            return "SOCIAL"
        }
        if (lower.contains("youtube") || lower.contains("netflix") || lower.contains("spotify") ||
            lower.contains("primevideo") || lower.contains("hotstar") || lower.contains("twitch") ||
            lower.contains("vlc") || lower.contains("music") || lower.contains("video") ||
            lower.contains("player")) {
            return "MEDIA"
        }
        if (lower.contains("chrome") || lower.contains("firefox") || lower.contains("browser") ||
            lower.contains("opera") || lower.contains("brave") || lower.contains("duckduckgo") ||
            lower.contains("edge")) {
            return "BROWSERS"
        }
        if (lower.contains("game")) {
            return "GAMES"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val appInfo = context.packageManager.getApplicationInfo(packageName, 0)
                when (appInfo.category) {
                    android.content.pm.ApplicationInfo.CATEGORY_GAME -> return "GAMES"
                    android.content.pm.ApplicationInfo.CATEGORY_SOCIAL -> return "SOCIAL"
                    android.content.pm.ApplicationInfo.CATEGORY_VIDEO,
                    android.content.pm.ApplicationInfo.CATEGORY_AUDIO -> return "MEDIA"
                }
            } catch (_: Exception) {}
        }
        return "TOOLS"
    }

    /**
     * Calculates the exact millisecond epoch for 12:00:00 AM the following day.
     */
    fun getNextMidnightTimestamp(): Long {
        val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return calendar.timeInMillis
    }

    @Synchronized
    fun ensureDailyResetIfNeeded(context: Context): Boolean {
        try {
            val todayStr = getTodayDateString()
            val now = System.currentTimeMillis()
            val appPrefs = getAppPrefs(context)
            val lastResetDate = appPrefs.getString(KEY_LAST_RESET_DATE, null)

            var needsReset = lastResetDate != null && lastResetDate != todayStr
            if (!needsReset) {
                val jsonStr = appPrefs.getString("locked_apps_json", null)
                    ?: getPreferences(context).getString(KEY_LOCKED_APPS_JSON, null)
                if (jsonStr != null) {
                    val arr = JSONArray(jsonStr)
                    for (i in 0 until arr.length()) {
                        val item = arr.optJSONObject(i) ?: continue
                        val itemDate = item.optString("lockDate", "")
                        val itemExp = item.optLong("lockExpirationTimestamp", 0L)
                        if ((itemDate.isNotEmpty() && itemDate != todayStr) || (itemExp in 1..now)) {
                            needsReset = true
                            break
                        }
                    }
                }
            }

            if (needsReset) {
                Log.i(TAG, "Daily boundary crossed (lastResetDate=$lastResetDate, today=$todayStr). Executing resetMidnightLocks.")
                resetMidnightLocks(context)
                return true
            } else if (lastResetDate == null) {
                appPrefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in ensureDailyResetIfNeeded", e)
        }
        return false
    }

    /**
     * Safely stores locked apps and sets the 12:00 AM next day expiration timestamp.
     */
    @Synchronized
    fun saveLockedApps(context: Context, jsonString: String) {
        try {
            ensureDailyResetIfNeeded(context)
            val prefs = getPreferences(context)
            val nextMidnight = getNextMidnightTimestamp()
            val now = System.currentTimeMillis()
            val todayStr = getTodayDateString()

            // Native locks survive stale React snapshots, removals and restored backups.
            val incoming = JSONArray(jsonString)
            val canonical = JSONArray()
            val retained = linkedMapOf<String, org.json.JSONObject>()
            val previous = JSONArray(getAppPrefs(context).getString("locked_apps_json", "[]") ?: "[]")
            for (i in 0 until incoming.length()) {
                val item = incoming.optJSONObject(i) ?: continue
                val pkg = item.optString("packageName")
                if (pkg.isNotEmpty()) {
                    val existingDate = item.optString("lockDate", "")
                    if (existingDate.isEmpty() || existingDate != todayStr) {
                        item.put("lockDate", todayStr)
                    }
                    item.put("category", inferAppCategory(context, pkg, item.optString("category", "")))
                    retained[pkg] = item
                }
            }
            for (i in 0 until previous.length()) {
                val item = previous.optJSONObject(i) ?: continue
                if (isPersistedDailyLockActive(item)) {
                    val pkg = item.optString("packageName")
                    val updated = retained[pkg]
                    item.put("isLocked", true)
                    item.put("lockDate", todayStr)
                    item.put("category", inferAppCategory(context, pkg, item.optString("category", "")))
                    item.put("usedTodayMs", Math.max(item.optDouble("usedTodayMs", 0.0), updated?.optDouble("usedTodayMs", 0.0) ?: 0.0))
                    retained[pkg] = item
                }
            }
            for (item in retained.values) canonical.put(item)

            val blockedSet = mutableSetOf<String>()
            try {
                val jsonArray = canonical
                for (i in 0 until jsonArray.length()) {
                    val item = jsonArray.optJSONObject(i)
                    if (item != null) {
                        val pkg = item.optString("packageName")
                        val itemExpiration = item.optLong("lockExpirationTimestamp", 0L)
                        if (itemExpiration > 0L && now >= itemExpiration) {
                            // Lock has expired; clear stale expiration and do not block
                            item.put("lockExpirationTimestamp", 0L)
                            item.put("isLocked", false)
                            continue
                        }
                        val scheduleType = item.optString("scheduleType", "everyday")
                        if (!isScheduleActiveToday(scheduleType)) {
                            // Schedule not active today
                            continue
                        }

                        val isLocked = item.optBoolean("isLocked", false)
                        val usedTodayMs = item.optDouble("usedTodayMs", 0.0)
                        val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
                        val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
                        val effectiveLimitMs = getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                        val currentElapsed = Math.max(0.0, usedTodayMs)
                        if (pkg.isNotEmpty() && (isLocked || (effectiveLimitMs > 0 && currentElapsed >= effectiveLimitMs))) {
                            blockedSet.add(pkg)
                        } else if (!isLocked && (effectiveLimitMs <= 0 || currentElapsed < effectiveLimitMs)) {
                            item.put("lockExpirationTimestamp", 0L)
                        }
                    } else {
                        val pkg = jsonArray.optString(i)
                        if (pkg.isNotEmpty()) {
                            blockedSet.add(pkg)
                        }
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error parsing locked apps JSON", e)
            }

            val canonicalJson = canonical.toString()
            val hasLocks = blockedSet.isNotEmpty()
            prefs.edit()
                .putString(KEY_LOCKED_APPS_JSON, canonicalJson)
                .putLong(KEY_LOCK_EXPIRATION, if (hasLocks) nextMidnight else 0L)
                .putBoolean(KEY_HAS_ACTIVE_LOCKS, hasLocks)
                .apply()

            val blackoutPrefs = getAppPrefs(context)
            blackoutPrefs.edit().putString("locked_apps_json", canonicalJson).apply()

            BlackoutAccessibilityService.lockedPackages = blockedSet
            scheduleMidnightReset(context)
            Log.d(TAG, "Saved locked apps. Has active locks: $hasLocks, next midnight: $nextMidnight, packages: $blockedSet")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to save locked apps in SecurityHelper", e)
        }
    }

    fun isPersistedDailyLockActive(item: org.json.JSONObject): Boolean {
        var expiration = item.optLong("lockExpirationTimestamp", 0L)
        if (expiration <= 0L) {
            val parts = item.optString("lockDate", "").split("-")
            expiration = if (parts.size == 3) {
                try {
                    Calendar.getInstance().apply {
                        set(parts[0].toInt(), parts[1].toInt() - 1, parts[2].toInt(), 0, 0, 0)
                        set(Calendar.MILLISECOND, 0)
                        add(Calendar.DAY_OF_YEAR, 1)
                    }.timeInMillis
                } catch (_: Exception) { getNextMidnightTimestamp() }
            } else getNextMidnightTimestamp()
        }
        if (System.currentTimeMillis() >= expiration) return false
        val limit = getEffectiveDailyLimitMs(item.optDouble("dailyLimitMs", 0.0), item.optDouble("weekendLimitMs", 0.0))
        return item.optBoolean("isLocked", false) ||
            (isScheduleActiveToday(item.optString("scheduleType", "everyday")) && limit > 0 && item.optDouble("usedTodayMs", 0.0) >= limit)
    }

    fun hasDailyLockForPackage(context: Context, packageName: String): Boolean {
        ensureDailyResetIfNeeded(context)
        val apps = JSONArray(getAppPrefs(context).getString("locked_apps_json", "[]") ?: "[]")
        for (i in 0 until apps.length()) {
            val item = apps.optJSONObject(i) ?: continue
            if (item.optString("packageName") != packageName) continue
            if (isPersistedDailyLockActive(item)) return true
            if (!isScheduleActiveToday(item.optString("scheduleType", "everyday"))) return false
            val limit = getEffectiveDailyLimitMs(item.optDouble("dailyLimitMs", 0.0), item.optDouble("weekendLimitMs", 0.0))
            val liveUsage = getTodayPackageUsage(context, packageName).toDouble()
            val rawInitial = item.optDouble("initialUsageMs", 0.0)
            val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
            val elapsed = Math.max(0.0, liveUsage - effectiveInitial)
            return limit > 0 && elapsed >= limit
        }
        return false
    }

    fun restoreLockedApps(context: Context) {
        try {
            val jsonStr = getAppPrefs(context).getString("locked_apps_json", null)
                ?: getPreferences(context).getString(KEY_LOCKED_APPS_JSON, null)
            if (jsonStr != null) {
                saveLockedApps(context, jsonStr)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to restore locked apps in SecurityHelper", e)
        }
    }

    /**
     * Schedules an exact AlarmManager alarm to trigger MidnightResetReceiver at 12:00 AM daily.
     */
    fun scheduleMidnightReset(context: Context) {
        try {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, MidnightResetReceiver::class.java)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getBroadcast(context, 1001, intent, flags)

            val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
                add(Calendar.DAY_OF_YEAR, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val triggerTime = calendar.timeInMillis

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                } else {
                    Log.w(TAG, "SCHEDULE_EXACT_ALARM not granted, falling back to setAndAllowWhileIdle")
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerTime, pendingIntent)
            }
            Log.d(TAG, "Midnight reset alarm scheduled successfully for: $triggerTime (${calendar.time})")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to schedule exact midnight reset alarm, attempting fallback", e)
            try {
                val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                val intent = Intent(context, MidnightResetReceiver::class.java)
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
                val pendingIntent = PendingIntent.getBroadcast(context, 1001, intent, flags)
                val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
                    add(Calendar.DAY_OF_YEAR, 1)
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                alarmManager?.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, calendar.timeInMillis, pendingIntent)
                Log.d(TAG, "Fallback midnight reset alarm scheduled successfully")
            } catch (fallbackError: Exception) {
                Log.e(TAG, "Fatal: failed fallback midnight alarm schedule", fallbackError)
            }
        }
    }

    /**
     * Resets usedTodayMs and isLocked flags across all apps in SharedPreferences at midnight.
     */
    @Synchronized
    fun resetMidnightLocks(context: Context): Int {
        var resetCount = 0
        try {
            val prefs = getPreferences(context)
            val blackoutPrefs = getAppPrefs(context)
            val todayStr = getTodayDateString()
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
                ?: blackoutPrefs.getString("locked_apps_json", null)
            var updatedJsonString: String? = null
            if (jsonString != null) {
                val jsonArray = JSONArray(jsonString)
                val updatedArray = JSONArray()
                for (i in 0 until jsonArray.length()) {
                    val item = jsonArray.optJSONObject(i)
                    if (item != null) {
                        item.put("isLocked", false)
                        item.put("usedTodayMs", 0.0)
                        item.put("initialUsageMs", 0.0)
                        item.put("lockExpirationTimestamp", 0L)
                        item.put("lockDate", todayStr)
                        item.remove("lockedAtTimestamp")
                        updatedArray.put(item)
                        resetCount++
                    } else {
                        updatedArray.put(jsonArray.get(i))
                    }
                }
                updatedJsonString = updatedArray.toString()
                prefs.edit()
                    .putString(KEY_LOCKED_APPS_JSON, updatedJsonString)
                    .putLong(KEY_LOCK_EXPIRATION, 0L)
                    .putBoolean(KEY_HAS_ACTIVE_LOCKS, false)
                    .apply()
            } else {
                prefs.edit()
                    .putLong(KEY_LOCK_EXPIRATION, 0L)
                    .putBoolean(KEY_HAS_ACTIVE_LOCKS, false)
                    .apply()
            }

            val bEditor = blackoutPrefs.edit()
            val allEntries = blackoutPrefs.all
            for ((key, _) in allEntries) {
                if (key.startsWith("realtime_usage_") || key.startsWith("category_locked_until_")) {
                    bEditor.remove(key)
                }
            }
            if (updatedJsonString != null) {
                bEditor.putString("locked_apps_json", updatedJsonString)
            }
            bEditor.putString(KEY_LAST_RESET_DATE, todayStr)
            bEditor.apply()

            BlackoutAccessibilityService.lockedPackages.clear()
            BlackoutAccessibilityService.instance?.resetDailyUsage()
            BlackoutNotificationManager.resetDailyWarnings()
            Log.d(TAG, "Midnight reset successfully completed: lock flags cleared ($resetCount apps).")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to reset midnight locks", e)
        }
        return resetCount
    }

    /**
     * Checks if there are active locks that have NOT yet expired at midnight.
     */
    fun hasActiveLocks(context: Context): Boolean {
        return try {
            ensureDailyResetIfNeeded(context)
            val prefs = getPreferences(context)
            val expiration = prefs.getLong(KEY_LOCK_EXPIRATION, 0L)
            val now = System.currentTimeMillis()

            if (expiration > 0 && now >= expiration) {
                Log.d(TAG, "Midnight passed (now=$now >= expiration=$expiration). Clearing active locks.")
                resetMidnightLocks(context)
                return false
            }

            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null) ?: return false
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i)
                if (item != null) {
                    var itemExpiration = item.optLong("lockExpirationTimestamp", 0L)
                    if (itemExpiration <= 0L) {
                        val lockDate = item.optString("lockDate", "")
                        if (lockDate.isNotEmpty()) {
                            try {
                                val parts = lockDate.split("-")
                                if (parts.size == 3) {
                                    val cal = Calendar.getInstance().apply {
                                        set(Calendar.YEAR, parts[0].toInt())
                                        set(Calendar.MONTH, parts[1].toInt() - 1)
                                        set(Calendar.DAY_OF_MONTH, parts[2].toInt())
                                        add(Calendar.DAY_OF_YEAR, 1)
                                        set(Calendar.HOUR_OF_DAY, 0)
                                        set(Calendar.MINUTE, 0)
                                        set(Calendar.SECOND, 0)
                                        set(Calendar.MILLISECOND, 0)
                                    }
                                    itemExpiration = cal.timeInMillis
                                }
                            } catch (e: Exception) {}
                        }
                    }
                    if (itemExpiration > 0L && now >= itemExpiration) {
                        continue
                    }
                    val scheduleType = item.optString("scheduleType", "everyday")
                    if (!isScheduleActiveToday(scheduleType)) {
                        continue
                    }

                    val isLocked = item.optBoolean("isLocked", false)
                    var usedTodayMs = item.optDouble("usedTodayMs", 0.0)
                    val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    val initialUsageMs = item.optDouble("initialUsageMs", 0.0)
                    val pkg = item.optString("packageName")
                    if (effectiveLimitMs > 0 && pkg.isNotEmpty()) {
                        val liveUsage = getTodayPackageUsage(context, pkg).toDouble()
                        val effectiveInitial = if (liveUsage >= initialUsageMs) initialUsageMs else 0.0
                        val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
                        if (liveElapsed > usedTodayMs) {
                            usedTodayMs = liveElapsed
                        }
                    }
                    val currentElapsed = Math.max(0.0, usedTodayMs)
                    if (isLocked || (effectiveLimitMs > 0 && currentElapsed >= effectiveLimitMs)) {
                        return true
                    }
                } else {
                    val pkg = jsonArray.optString(i)
                    if (pkg.isNotEmpty()) return true
                }
            }
            false
        } catch (e: Exception) {
            Log.e(TAG, "Error checking active locks", e)
            false
        }
    }

    /**
     * Extracts precise foreground session durations since local midnight from UsageEvents.
     * Prevents session wipeouts during intra-app activity transitions and terminates counting
     * immediately upon activity pause, screen-off, or device lock.
     */
    private var cachedUsage: Pair<Map<String, Long>, Map<String, Int>>? = null
    private var cachedUsageAt = 0L
    private var cachedUsageDate = 0L

    @Synchronized
    fun getTodayUsageEventsMap(context: Context): Pair<Map<String, Long>, Map<String, Int>> {
        val start = Calendar.getInstance(TimeZone.getDefault()).apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val now = System.currentTimeMillis()
        val cached = cachedUsage
        if (cached != null && cachedUsageDate == start && now >= cachedUsageAt && now - cachedUsageAt < 1000L) return cached
        return getUsageEventsMap(context, start, now).also {
            cachedUsage = it
            cachedUsageAt = now
            cachedUsageDate = start
        }
    }

    fun getUsageEventsMap(context: Context, rangeStart: Long, rangeEnd: Long): Pair<Map<String, Long>, Map<String, Int>> {
        val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: throw IllegalStateException("Usage tracking is unavailable")
        val usageMap = mutableMapOf<String, Long>()
        val openCountMap = mutableMapOf<String, Int>()

        val todayMidnight = rangeStart
        val queryStart = rangeStart - (4 * 3600 * 1000L)
        val endTime = rangeEnd

        val homePackages = getHomePackages(context)
        val imePackages = getImePackages(context)

        fun addDuration(pkg: String, start: Long, end: Long) {
            val effectiveStart = Math.max(start, todayMidnight)
            val effectiveEnd = Math.min(Math.max(end, todayMidnight), endTime)
            val duration = effectiveEnd - effectiveStart
            if (duration > 0) {
                usageMap[pkg] = (usageMap[pkg] ?: 0L) + duration
            }
        }

        try {
            val events = usageStatsManager.queryEvents(queryStart, endTime)
                ?: throw IllegalStateException("Usage tracking is unavailable")
            val event = UsageEvents.Event()

            var currentPkg: String? = null
            var currentStart = 0L
            val activeClasses = mutableSetOf<String>()
            var isScreenInteractive = true
            var isKeyguardActive = false
            var lastClosedPkg: String? = null
            var lastClosedTime = 0L
            val lastOpenTimeMap = mutableMapOf<String, Long>()

            fun closeCurrentSession(time: Long) {
                if (currentPkg != null && currentStart > 0L) {
                    addDuration(currentPkg!!, currentStart, time)
                    lastClosedPkg = currentPkg
                    lastClosedTime = time
                }
                currentPkg = null
                currentStart = 0L
                activeClasses.clear()
            }

            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val type = event.eventType
                val time = event.timeStamp
                val pkg = event.packageName
                val cls = event.className ?: ""

                when (type) {
                    16 /* SCREEN_NON_INTERACTIVE */,
                    17 /* KEYGUARD_SHOWN */,
                    26 /* DEVICE_SHUTDOWN */ -> {
                        closeCurrentSession(time)
                        if (type == 16) isScreenInteractive = false
                        if (type == 17) isKeyguardActive = true
                        if (type == 26) {
                            isScreenInteractive = false
                            isKeyguardActive = true
                        }
                    }

                    27 /* DEVICE_STARTUP */ -> {
                        currentPkg = null
                        currentStart = 0L
                        activeClasses.clear()
                        isScreenInteractive = true
                        isKeyguardActive = false
                    }

                    15 /* SCREEN_INTERACTIVE */ -> {
                        isScreenInteractive = true
                    }

                    18 /* KEYGUARD_HIDDEN */ -> {
                        isKeyguardActive = false
                    }

                    UsageEvents.Event.ACTIVITY_PAUSED,
                    UsageEvents.Event.ACTIVITY_STOPPED,
                    24 /* ACTIVITY_DESTROYED */ -> {
                        if (pkg != null && currentPkg == pkg && currentStart > 0L) {
                            if (cls.isNotEmpty() && activeClasses.isNotEmpty()) {
                                // Only close the package session if the stopping/pausing activity
                                // is in activeClasses and no other resumed activity remains in this package.
                                if (activeClasses.remove(cls) && activeClasses.isEmpty()) {
                                    closeCurrentSession(time)
                                }
                            } else {
                                closeCurrentSession(time)
                            }
                        }
                    }

                    UsageEvents.Event.ACTIVITY_RESUMED -> {
                        if (pkg == null) continue
                        if (isIgnoredSystemPackage(pkg, imePackages)) {
                            // If a system resolver/permission dialog took foreground, close prior app session
                            // unless it is a non-activity IME package.
                            if (!imePackages.contains(pkg)) {
                                closeCurrentSession(time)
                            }
                            continue
                        }

                        if (currentPkg != null) {
                            if (currentPkg == pkg) {
                                // Intra-app activity transition: flush elapsed duration and register new activity class
                                addDuration(currentPkg!!, currentStart, time)
                                currentStart = time
                                if (cls.isNotEmpty()) {
                                    activeClasses.add(cls)
                                }
                            } else {
                                closeCurrentSession(time)
                                if (isScreenInteractive && !isKeyguardActive) {
                                    currentPkg = pkg
                                    currentStart = time
                                    if (cls.isNotEmpty()) activeClasses.add(cls)

                                    val isSamePkgReopen = (lastClosedPkg == pkg && (time - lastClosedTime) < 2000L)
                                    val isRapidDuplicate = (time - (lastOpenTimeMap[pkg] ?: 0L)) < 2000L
                                    if (!isSamePkgReopen && !isRapidDuplicate && time >= todayMidnight && !homePackages.contains(pkg)) {
                                        openCountMap[pkg] = (openCountMap[pkg] ?: 0) + 1
                                        lastOpenTimeMap[pkg] = time
                                    }
                                }
                            }
                        } else {
                            if (isScreenInteractive && !isKeyguardActive) {
                                currentPkg = pkg
                                currentStart = time
                                activeClasses.clear()
                                if (cls.isNotEmpty()) activeClasses.add(cls)

                                val isSamePkgReopen = (lastClosedPkg == pkg && (time - lastClosedTime) < 2000L)
                                val isRapidDuplicate = (time - (lastOpenTimeMap[pkg] ?: 0L)) < 2000L
                                if (!isSamePkgReopen && !isRapidDuplicate && time >= todayMidnight && !homePackages.contains(pkg)) {
                                    openCountMap[pkg] = (openCountMap[pkg] ?: 0) + 1
                                    lastOpenTimeMap[pkg] = time
                                }
                            }
                        }
                    }
                }
            }

            // Close trailing session up to endTime ONLY if interactive and unlocked
            if (currentPkg != null && currentStart > 0L && isScreenInteractive && !isKeyguardActive) {
                val isLiveQuery = endTime >= System.currentTimeMillis() - 5000L
                val liveInteractive = if (isLiveQuery) {
                    val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
                    val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
                    (pm?.isInteractive ?: true) && !(km?.isKeyguardLocked ?: false)
                } else {
                    true
                }
                if (liveInteractive) {
                    addDuration(currentPkg!!, currentStart, endTime)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error reading foreground usage events", e)
            throw e
        }

        return Pair(usageMap, openCountMap)
    }

    fun getTodayPackageUsage(context: Context, packageName: String): Long {
        val (usageMap, _) = getTodayUsageEventsMap(context)
        return usageMap[packageName] ?: 0L
    }

    /**
     * Locks a package immediately by updating SharedPreferences and in-memory set.
     */
    fun lockPackage(context: Context, packageName: String) {
        try {
            ensureDailyResetIfNeeded(context)
            val prefs = getPreferences(context)
            val nextMidnight = getNextMidnightTimestamp()
            val todayStr = getTodayDateString()

            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
                ?: getAppPrefs(context).getString("locked_apps_json", null)
            val jsonArray = if (jsonString != null) JSONArray(jsonString) else JSONArray()
            val updated = JSONArray()
            var found = false

            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i)
                if (item != null) {
                    if (item.optString("packageName") == packageName) {
                        item.put("isLocked", true)
                        item.put("lockDate", todayStr)
                        item.put("lockExpirationTimestamp", nextMidnight)
                        val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
                        val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
                        val effectiveLimitMs = getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                        val liveUsage = getTodayPackageUsage(context, packageName).toDouble()
                        val rawInitial = item.optDouble("initialUsageMs", 0.0)
                        val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
                        val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
                        item.put("usedTodayMs", Math.max(item.optDouble("usedTodayMs", 0.0), Math.max(liveElapsed, effectiveLimitMs)))
                        if (item.optLong("lockedAtTimestamp", 0L) <= 0L) item.put("lockedAtTimestamp", System.currentTimeMillis())
                        updated.put(item)
                        found = true
                    } else {
                        updated.put(item)
                    }
                } else {
                    updated.put(jsonArray.get(i))
                }
            }

            prefs.edit()
                .putString(KEY_LOCKED_APPS_JSON, updated.toString())
                .putLong(KEY_LOCK_EXPIRATION, nextMidnight)
                .putBoolean(KEY_HAS_ACTIVE_LOCKS, true)
                .apply()

            val blackoutPrefs = getAppPrefs(context)
            blackoutPrefs.edit().putString("locked_apps_json", updated.toString()).apply()

            BlackoutAccessibilityService.lockedPackages.add(packageName)
            Log.d(TAG, "Marked package as locked: $packageName")
        } catch (e: Exception) {
            Log.e(TAG, "Error marking package locked", e)
        }
    }

    /**
     * Unlocks a package ONLY if its lock period has completed (now >= expiration).
     */
    fun unlockPackage(context: Context, packageName: String): Boolean {
        try {
            val prefs = getPreferences(context)
            val expiration = prefs.getLong(KEY_LOCK_EXPIRATION, 0L)
            val now = System.currentTimeMillis()

            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null) ?: return true
            val jsonArray = JSONArray(jsonString)
            var targetItem: org.json.JSONObject? = null
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i) ?: continue
                if (item.optString("packageName") == packageName) {
                    targetItem = item
                    break
                }
            }

            if (targetItem != null) {
                val isLocked = targetItem.optBoolean("isLocked", false)
                val dailyLimitMs = targetItem.optDouble("dailyLimitMs", 0.0)
                val usedTodayMs = targetItem.optDouble("usedTodayMs", 0.0)
                val currentElapsed = Math.max(0.0, usedTodayMs)
                val currentlyLocked = isLocked || (dailyLimitMs > 0 && currentElapsed >= dailyLimitMs)

                if (currentlyLocked) {
                    val appExpiration = targetItem.optLong("lockExpirationTimestamp", 0L)
                    val effectiveExpiration = if (appExpiration > 0) appExpiration else (if (expiration > 0) expiration else getNextMidnightTimestamp())
                    if (now < effectiveExpiration) {
                        Log.w(TAG, "Cannot unlock $packageName: lock period active until $effectiveExpiration (now=$now)")
                        return false
                    }
                }
            }

            val updated = JSONArray()
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i)
                if (item != null) {
                    if (item.optString("packageName") != packageName) {
                        updated.put(item)
                    }
                } else {
                    if (jsonArray.optString(i) != packageName) {
                        updated.put(jsonArray.get(i))
                    }
                }
            }

            val hasLocks = updated.length() > 0
            prefs.edit()
                .putString(KEY_LOCKED_APPS_JSON, updated.toString())
                .putBoolean(KEY_HAS_ACTIVE_LOCKS, hasLocks)
                .apply()

            val blackoutPrefs = getAppPrefs(context)
            blackoutPrefs.edit().putString("locked_apps_json", updated.toString()).apply()

            BlackoutAccessibilityService.lockedPackages.remove(packageName)
            Log.i(TAG, "Successfully unlocked package: $packageName")
            return true
        } catch (e: Exception) {
            Log.e(TAG, "Error unlocking package $packageName", e)
            return false
        }
    }

    /**
     * Night Watch has been removed as a product feature.
     * Always returns false to guarantee apps are never blocked by legacy schedules.
     */
    fun isDowntimeActive(context: Context): Boolean {
        return false
    }

    fun getDowntimeWindowString(context: Context): String {
        return try {
            val prefs = getAppPrefs(context)
            val startHour = prefs.getInt("downtime_start_hour", 22)
            val startMin = prefs.getInt("downtime_start_min", 0)
            val endHour = prefs.getInt("downtime_end_hour", 6)
            val endMin = prefs.getInt("downtime_end_min", 0)
            String.format("%02d:%02d - %02d:%02d", startHour, startMin, endHour, endMin)
        } catch (e: Exception) {
            "22:00 - 06:00"
        }
    }

    fun isScheduleActiveToday(scheduleType: String, calendar: Calendar = Calendar.getInstance()): Boolean {
        val dayOfWeek = calendar.get(Calendar.DAY_OF_WEEK)
        return when (scheduleType.lowercase()) {
            "weekdays" -> dayOfWeek in Calendar.MONDAY..Calendar.FRIDAY
            "weekends" -> dayOfWeek == Calendar.SATURDAY || dayOfWeek == Calendar.SUNDAY
            else -> true
        }
    }

    fun getEffectiveDailyLimitMs(dailyLimitMs: Double, weekendLimitMs: Double, calendar: Calendar = Calendar.getInstance()): Double {
        val dayOfWeek = calendar.get(Calendar.DAY_OF_WEEK)
        val isWeekend = dayOfWeek == Calendar.SATURDAY || dayOfWeek == Calendar.SUNDAY
        return if (isWeekend && weekendLimitMs > 0.0) weekendLimitMs else dailyLimitMs
    }

    // --- Category Bundle Limits ---
    private const val KEY_CATEGORY_LIMITS_JSON = "category_limits_json"

    fun saveCategoryLimits(context: Context, jsonString: String) {
        try {
            val prefs = getAppPrefs(context)
            prefs.edit().putString(KEY_CATEGORY_LIMITS_JSON, jsonString).apply()
            BlackoutLogger.d(context, TAG, "Saved category limits: $jsonString")
        } catch (e: Exception) {
            BlackoutLogger.e(context, TAG, "Failed to save category limits", e)
        }
    }

    fun getCategoryLimits(context: Context): Map<String, Long> {
        val result = mutableMapOf<String, Long>()
        try {
            val prefs = getAppPrefs(context)
            val jsonString = prefs.getString(KEY_CATEGORY_LIMITS_JSON, null) ?: return result
            val obj = org.json.JSONObject(jsonString)
            val keys = obj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                result[k.uppercase()] = obj.optLong(k, 0L)
            }
        } catch (e: Exception) {
            BlackoutLogger.e(context, TAG, "Failed to parse category limits", e)
        }
        return result
    }

    fun isCategoryLimitExceeded(context: Context, category: String): Boolean {
        if (category.isEmpty()) return false
        ensureDailyResetIfNeeded(context)
        val prefs = getAppPrefs(context)
        val key = "category_locked_until_${category.uppercase()}"
        if (prefs.getLong(key, 0L) > System.currentTimeMillis()) return true
        val capMs = getCategoryLimits(context)[category.uppercase()] ?: return false
        if (capMs <= 0) return false
        val reached = getCategoryTotalUsage(context, category) >= capMs
        if (reached) prefs.edit().putLong(key, getNextMidnightTimestamp()).apply()
        return reached
    }

    fun getCategoryTotalUsage(context: Context, category: String): Long {
        var totalUsage = 0L
        try {
            val prefs = getAppPrefs(context)
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null) ?: return 0L
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i) ?: continue
                val pkg = item.optString("packageName")
                val itemCategory = inferAppCategory(context, pkg, item.optString("category", ""))
                if (itemCategory == category.uppercase(java.util.Locale.US)) {
                    var usedTodayMs = item.optLong("usedTodayMs", 0L)
                    val initialUsageMs = item.optLong("initialUsageMs", 0L)
                    if (pkg.isNotEmpty()) {
                        val liveUsage = getTodayPackageUsage(context, pkg)
                        val effectiveInitial = if (liveUsage >= initialUsageMs) initialUsageMs else 0L
                        val liveElapsed = Math.max(0L, liveUsage - effectiveInitial)
                        if (liveElapsed > usedTodayMs) {
                            usedTodayMs = liveElapsed
                        }
                    }
                    totalUsage += usedTodayMs
                }
            }
        } catch (e: Exception) {
            BlackoutLogger.e(context, TAG, "Error calculating category usage for $category", e)
        }
        return totalUsage
    }

    // --- Manual Focus Session ---
    private const val KEY_FOCUS_SESSION_ACTIVE = "focus_session_active"
    private const val KEY_FOCUS_SESSION_UNTIL = "focus_session_until"
    private const val KEY_FOCUS_SESSION_DURATION = "focus_session_duration"

    fun startFocusSession(context: Context, durationMinutes: Int): Long {
        if (isFocusSessionActive(context)) return getFocusSessionUntil(context)
        require(durationMinutes in 1..180) { "Choose a focus duration between 1 and 180 minutes" }
        val prefs = getAppPrefs(context)
        val until = System.currentTimeMillis() + (durationMinutes * 60 * 1000L)
        prefs.edit()
            .putBoolean(KEY_FOCUS_SESSION_ACTIVE, true)
            .putLong(KEY_FOCUS_SESSION_UNTIL, until)
            .putInt(KEY_FOCUS_SESSION_DURATION, durationMinutes)
            .apply()
        BlackoutLogger.i(context, TAG, "Started Focus Session: $durationMinutes min, until $until")
        return until
    }

    fun isFocusSessionActive(context: Context): Boolean {
        val prefs = getAppPrefs(context)
        val active = prefs.getBoolean(KEY_FOCUS_SESSION_ACTIVE, false)
        if (!active) return false
        val until = prefs.getLong(KEY_FOCUS_SESSION_UNTIL, 0L)
        val now = System.currentTimeMillis()
        if (now >= until) {
            prefs.edit().putBoolean(KEY_FOCUS_SESSION_ACTIVE, false).apply()
            return false
        }
        return true
    }

    fun getFocusSessionUntil(context: Context): Long {
        val prefs = getAppPrefs(context)
        return if (isFocusSessionActive(context)) prefs.getLong(KEY_FOCUS_SESSION_UNTIL, 0L) else 0L
    }

    fun getFocusSessionDuration(context: Context): Int {
        val prefs = getAppPrefs(context)
        return prefs.getInt(KEY_FOCUS_SESSION_DURATION, 25)
    }

    // --- Native Prefs Snapshot (Backup & Restore) ---
    fun getNativePrefsSnapshot(context: Context): String {
        val obj = org.json.JSONObject()
        try {
            val prefs = getAppPrefs(context)
            obj.put("locked_apps_json", prefs.getString(KEY_LOCKED_APPS_JSON, "[]"))
            obj.put("category_limits_json", prefs.getString(KEY_CATEGORY_LIMITS_JSON, "{}"))
            obj.put("downtime_enabled", prefs.getBoolean("downtime_enabled", false))
            obj.put("downtime_start_hour", prefs.getInt("downtime_start_hour", 22))
            obj.put("downtime_start_min", prefs.getInt("downtime_start_min", 0))
            obj.put("downtime_end_hour", prefs.getInt("downtime_end_hour", 6))
            obj.put("downtime_end_min", prefs.getInt("downtime_end_min", 0))
            obj.put("downtime_active_days", prefs.getString("downtime_active_days", "everyday"))
            obj.put("haptic_feedback_enabled", prefs.getBoolean("haptic_feedback_enabled", true))
        } catch (e: Exception) {
            BlackoutLogger.e(context, TAG, "Error creating native prefs snapshot", e)
        }
        return obj.toString()
    }

    fun restoreNativePrefsSnapshot(context: Context, snapshotJson: String): Boolean {
        return try {
            val obj = org.json.JSONObject(snapshotJson)
            val prefs = getAppPrefs(context)
            val editor = prefs.edit()
            if (obj.has("locked_apps_json")) {
                val appsJson = obj.getString("locked_apps_json")
                saveLockedApps(context, appsJson)
            }
            if (obj.has("category_limits_json")) {
                val catJson = obj.getString("category_limits_json")
                editor.putString(KEY_CATEGORY_LIMITS_JSON, catJson)
            }
            editor.putBoolean("downtime_enabled", false)
            editor.putBoolean("enforcement_paused", false)
            if (obj.has("downtime_start_hour")) editor.putInt("downtime_start_hour", obj.getInt("downtime_start_hour"))
            if (obj.has("downtime_start_min")) editor.putInt("downtime_start_min", obj.getInt("downtime_start_min"))
            if (obj.has("downtime_end_hour")) editor.putInt("downtime_end_hour", obj.getInt("downtime_end_hour"))
            if (obj.has("downtime_end_min")) editor.putInt("downtime_end_min", obj.getInt("downtime_end_min"))
            if (obj.has("downtime_active_days")) editor.putString("downtime_active_days", obj.getString("downtime_active_days"))
            if (obj.has("haptic_feedback_enabled")) editor.putBoolean("haptic_feedback_enabled", obj.getBoolean("haptic_feedback_enabled"))
            editor.apply()
            BlackoutLogger.i(context, TAG, "Successfully restored native prefs snapshot")
            true
        } catch (e: Exception) {
            BlackoutLogger.e(context, TAG, "Failed restoring native prefs snapshot", e)
            false
        }
    }

    /**
     * Checks if a package is explicitly excluded from blocking enforcement (e.g., sensitive banking apps).
     */
    fun isPackageExcludedFromEnforcement(context: Context, packageName: String): Boolean {
        return try {
            val prefs = getAppPrefs(context)
            // Exclusions never override a reached daily allowance.
            if (hasDailyLockForPackage(context, packageName)) return false
            val apps = JSONArray(prefs.getString("locked_apps_json", "[]") ?: "[]")
            for (i in 0 until apps.length()) {
                val item = apps.optJSONObject(i) ?: continue
                if (item.optString("packageName") == packageName && isCategoryLimitExceeded(context, item.optString("category"))) return false
            }
            val jsonString = prefs.getString("excluded_banking_packages", null) ?: return false
            val array = JSONArray(jsonString)
            for (i in 0 until array.length()) {
                if (array.optString(i) == packageName) {
                    return true
                }
            }
            false
        } catch (e: Exception) {
            false
        }
    }
}
