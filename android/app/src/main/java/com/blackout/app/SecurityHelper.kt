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
        return prefs
    }

    private fun getPreferences(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()

            val prefs = EncryptedSharedPreferences.create(
                context,
                PREFS_FILE,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )

            // Migrate from legacy encrypted prefs if empty
            if (prefs.all.isEmpty()) {
                try {
                    val legacyPrefs = EncryptedSharedPreferences.create(
                        context,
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
                } catch (e: Exception) {
                    // Ignore legacy migration error
                }
            }
            prefs
        } catch (e: Exception) {
            Log.w(TAG, "EncryptedSharedPreferences init failed, falling back to private prefs", e)
            val prefs = context.getSharedPreferences("BlackoutPrivatePrefs", Context.MODE_PRIVATE)
            if (prefs.all.isEmpty()) {
                val legacyPrivate = context.getSharedPreferences("TimeCellPrivatePrefs", Context.MODE_PRIVATE)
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

    /**
     * Safely stores locked apps and sets the 12:00 AM next day expiration timestamp.
     */
    fun saveLockedApps(context: Context, jsonString: String) {
        try {
            val prefs = getPreferences(context)
            val nextMidnight = getNextMidnightTimestamp()
            val now = System.currentTimeMillis()

            val blockedSet = mutableSetOf<String>()
            try {
                val jsonArray = JSONArray(jsonString)
                for (i in 0 until jsonArray.length()) {
                    val item = jsonArray.optJSONObject(i)
                    if (item != null) {
                        val pkg = item.optString("packageName")
                        val itemExpiration = item.optLong("lockExpirationTimestamp", 0L)
                        if (itemExpiration > 0L && now >= itemExpiration) {
                            // Lock has expired; do not block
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

            val hasLocks = blockedSet.isNotEmpty()
            prefs.edit()
                .putString(KEY_LOCKED_APPS_JSON, jsonString)
                .putLong(KEY_LOCK_EXPIRATION, if (hasLocks) nextMidnight else 0L)
                .putBoolean(KEY_HAS_ACTIVE_LOCKS, hasLocks)
                .apply()

            val blackoutPrefs = getAppPrefs(context)
            blackoutPrefs.edit().putString("locked_apps_json", jsonString).apply()

            BlackoutAccessibilityService.lockedPackages = blockedSet
            scheduleMidnightReset(context)
            Log.d(TAG, "Saved locked apps. Has active locks: $hasLocks, next midnight: $nextMidnight, packages: $blockedSet")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to save locked apps in SecurityHelper", e)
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
    fun resetMidnightLocks(context: Context) {
        try {
            val prefs = getPreferences(context)
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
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
                        item.remove("lockedAtTimestamp")
                        updatedArray.put(item)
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

            val blackoutPrefs = getAppPrefs(context)
            val bEditor = blackoutPrefs.edit()
            val allEntries = blackoutPrefs.all
            for ((key, _) in allEntries) {
                if (key.startsWith("realtime_usage_")) {
                    bEditor.remove(key)
                }
            }
            if (updatedJsonString != null) {
                bEditor.putString("locked_apps_json", updatedJsonString)
            }
            bEditor.apply()

            BlackoutAccessibilityService.lockedPackages.clear()
            BlackoutAccessibilityService.instance?.resetDailyUsage()
            Log.d(TAG, "Midnight reset successfully completed: lock flags cleared.")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to reset midnight locks", e)
        }
    }

    /**
     * Checks if there are active locks that have NOT yet expired at midnight.
     */
    fun hasActiveLocks(context: Context): Boolean {
        return try {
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
                        val liveUsage = getTodayPackageUsage(context, pkg)
                        val liveElapsed = Math.max(0.0, liveUsage.toDouble() - initialUsageMs)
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
    fun getTodayUsageEventsMap(context: Context): Pair<Map<String, Long>, Map<String, Int>> {
        val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return Pair(emptyMap(), emptyMap())
        val usageMap = mutableMapOf<String, Long>()
        val openCountMap = mutableMapOf<String, Int>()

        val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val todayMidnight = calendar.timeInMillis
        // Bound lookback to start of today to guarantee midnight boundary
        val queryStart = todayMidnight - (60 * 1000L)
        val endTime = System.currentTimeMillis()

        val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
        val pm = context.packageManager
        val homeApps = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
        val homePackages = homeApps.mapNotNull { it.activityInfo?.packageName }.toMutableSet()
        homePackages.addAll(listOf(
            "com.transsion.XOSLauncher",
            "com.android.launcher",
            "com.android.launcher3",
            "com.google.android.apps.nexuslauncher",
            "com.sec.android.app.launcher",
            "com.miui.home",
            "com.oppo.launcher",
            "com.huawei.android.launcher"
        ))

        fun isIgnoredSystemPackage(pkg: String): Boolean {
            val lower = pkg.lowercase()
            return lower == "android" ||
                    lower.contains("systemui") ||
                    lower.contains("navigationbar") ||
                    lower.contains("resolver") ||
                    lower.contains("permissioncontroller")
        }

        fun addDuration(pkg: String, start: Long, end: Long) {
            val effectiveStart = Math.max(start, todayMidnight)
            val effectiveEnd = Math.min(Math.max(end, todayMidnight), endTime)
            val duration = effectiveEnd - effectiveStart
            if (duration > 0) {
                usageMap[pkg] = (usageMap[pkg] ?: 0L) + duration
            }
        }

        try {
            val events = usageStatsManager.queryEvents(queryStart, endTime) ?: return Pair(emptyMap(), emptyMap())
            val event = UsageEvents.Event()

            var currentPkg: String? = null
            var currentStart = 0L
            var isScreenInteractive = true
            var isKeyguardActive = false
            var lastClosedPkg: String? = null
            var lastClosedTime = 0L
            val lastOpenTimeMap = mutableMapOf<String, Long>()

            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val type = event.eventType
                val time = event.timeStamp
                val pkg = event.packageName

                when (type) {
                    16 /* SCREEN_NON_INTERACTIVE */,
                    17 /* KEYGUARD_SHOWN */,
                    26 /* DEVICE_SHUTDOWN */ -> {
                        if (currentPkg != null && currentStart > 0L) {
                            addDuration(currentPkg!!, currentStart, time)
                            lastClosedPkg = currentPkg
                            lastClosedTime = time
                            currentPkg = null
                            currentStart = 0L
                        }
                        if (type == 16) isScreenInteractive = false
                        if (type == 17) isKeyguardActive = true
                        if (type == 26) {
                            isScreenInteractive = false
                            isKeyguardActive = true
                        }
                    }

                    15 /* SCREEN_INTERACTIVE */ -> {
                        isScreenInteractive = true
                    }

                    18 /* KEYGUARD_HIDDEN */ -> {
                        isKeyguardActive = false
                    }

                    UsageEvents.Event.ACTIVITY_PAUSED -> {
                        if (pkg != null && currentPkg == pkg && currentStart > 0L) {
                            addDuration(currentPkg!!, currentStart, time)
                            lastClosedPkg = currentPkg
                            lastClosedTime = time
                            currentPkg = null
                            currentStart = 0L
                        }
                    }

                    UsageEvents.Event.ACTIVITY_STOPPED -> {
                        if (pkg != null && currentPkg == pkg && currentStart > 0L) {
                            addDuration(currentPkg!!, currentStart, time)
                            lastClosedPkg = currentPkg
                            lastClosedTime = time
                            currentPkg = null
                            currentStart = 0L
                        }
                    }

                    UsageEvents.Event.ACTIVITY_RESUMED -> {
                        if (pkg == null || isIgnoredSystemPackage(pkg)) {
                            continue
                        }

                        if (currentPkg != null) {
                            if (currentPkg == pkg) {
                                // Intra-app continuation
                                addDuration(currentPkg!!, currentStart, time)
                                currentStart = time
                            } else {
                                // Transition to different package
                                addDuration(currentPkg!!, currentStart, time)
                                lastClosedPkg = currentPkg
                                lastClosedTime = time
                                currentPkg = null
                                currentStart = 0L

                                if (isScreenInteractive && !isKeyguardActive) {
                                    currentPkg = pkg
                                    currentStart = time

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
                addDuration(currentPkg!!, currentStart, endTime)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in getTodayUsageEventsMap", e)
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
            val prefs = getPreferences(context)
            val nextMidnight = getNextMidnightTimestamp()

            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
            val jsonArray = if (jsonString != null) JSONArray(jsonString) else JSONArray()
            val updated = JSONArray()
            var found = false

            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i)
                if (item != null) {
                    if (item.optString("packageName") == packageName) {
                        item.put("isLocked", true)
                        item.put("lockExpirationTimestamp", nextMidnight)
                        item.put("lockedAtTimestamp", System.currentTimeMillis())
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
     * Checks if Scheduled Downtime ("Night Watch") is currently in effect.
     */
    fun isDowntimeActive(context: Context): Boolean {
        try {
            val prefs = getAppPrefs(context)
            val enabled = prefs.getBoolean("downtime_enabled", false)
            if (!enabled) return false

            val activeDays = prefs.getString("downtime_active_days", "everyday") ?: "everyday"
            val cal = Calendar.getInstance()
            val dayOfWeek = cal.get(Calendar.DAY_OF_WEEK)

            val isDayActive = when (activeDays.lowercase()) {
                "weekdays" -> dayOfWeek in Calendar.MONDAY..Calendar.FRIDAY
                "weekends" -> dayOfWeek == Calendar.SATURDAY || dayOfWeek == Calendar.SUNDAY
                else -> true
            }
            if (!isDayActive) return false

            val startHour = prefs.getInt("downtime_start_hour", 22)
            val startMin = prefs.getInt("downtime_start_min", 0)
            val endHour = prefs.getInt("downtime_end_hour", 6)
            val endMin = prefs.getInt("downtime_end_min", 0)

            val currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
            val startMinutes = startHour * 60 + startMin
            val endMinutes = endHour * 60 + endMin

            return if (startMinutes < endMinutes) {
                currentMinutes in startMinutes until endMinutes
            } else if (startMinutes > endMinutes) {
                currentMinutes >= startMinutes || currentMinutes < endMinutes
            } else {
                false
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error checking isDowntimeActive", e)
            return false
        }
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
        val limits = getCategoryLimits(context)
        val capMs = limits[category.uppercase()] ?: return false
        if (capMs <= 0) return false

        val totalUsage = getCategoryTotalUsage(context, category)
        return totalUsage >= capMs
    }

    fun getCategoryTotalUsage(context: Context, category: String): Long {
        var totalUsage = 0L
        try {
            val prefs = getAppPrefs(context)
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null) ?: return 0L
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i) ?: continue
                val itemCategory = item.optString("category", "").uppercase()
                if (itemCategory == category.uppercase()) {
                    val pkg = item.optString("packageName")
                    var usedTodayMs = item.optLong("usedTodayMs", 0L)
                    val initialUsageMs = item.optLong("initialUsageMs", 0L)
                    if (pkg.isNotEmpty()) {
                        val liveUsage = getTodayPackageUsage(context, pkg)
                        val liveElapsed = Math.max(0L, liveUsage - initialUsageMs)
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
                editor.putString(KEY_LOCKED_APPS_JSON, appsJson)
                saveLockedApps(context, appsJson)
            }
            if (obj.has("category_limits_json")) {
                val catJson = obj.getString("category_limits_json")
                editor.putString(KEY_CATEGORY_LIMITS_JSON, catJson)
            }
            if (obj.has("downtime_enabled")) editor.putBoolean("downtime_enabled", obj.getBoolean("downtime_enabled"))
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
}
