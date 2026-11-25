package com.reclaim.app

import android.Manifest
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.ClipData
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.Process
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.*
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.util.*

open class ReclaimModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val TAG = "ReclaimModule"
    }

    override fun getName(): String {
        return "ReclaimModule"
    }

    @ReactMethod
    fun isDeviceAdminActive(promise: Promise) {
        try {
            val dpm = reactApplicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(reactApplicationContext, ReclaimDeviceAdminReceiver::class.java)
            val isActive = dpm.isAdminActive(adminComponent)
            Log.d(TAG, "isDeviceAdminActive: $isActive")
            promise.resolve(isActive)
        } catch (e: Exception) {
            Log.e(TAG, "isDeviceAdminActive error", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun requestDeviceAdmin(promise: Promise) {
        try {
            val dpm = reactApplicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(reactApplicationContext, ReclaimDeviceAdminReceiver::class.java)
            if (!dpm.isAdminActive(adminComponent)) {
                val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                    putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                    putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Reclaim requires Device Administrator privileges to prevent unauthorized uninstallation while app limits are active.")
                }
                val activity = reactApplicationContext.currentActivity
                if (activity != null) {
                    activity.startActivity(intent)
                } else {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    reactApplicationContext.startActivity(intent)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "requestDeviceAdmin error", e)
            promise.reject("DEVICE_ADMIN_ERROR", e.message)
        }
    }

    @ReactMethod
    fun hasUsageStatsPermission(promise: Promise) {
        try {
            val appOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            } else {
                appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            }
            val granted = mode == AppOpsManager.MODE_ALLOWED
            Log.d(TAG, "hasUsageStatsPermission: $granted")
            promise.resolve(granted)
        } catch (e: Exception) {
            Log.e(TAG, "hasUsageStatsPermission error", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openUsageStatsSettings() {
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactApplicationContext.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "openUsageStatsSettings error", e)
        }
    }

    @ReactMethod
    fun hasOverlayPermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val canDraw = Settings.canDrawOverlays(reactApplicationContext)
            Log.d(TAG, "hasOverlayPermission: $canDraw")
            promise.resolve(canDraw)
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openOverlaySettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + reactApplicationContext.packageName)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactApplicationContext.startActivity(intent)
            } catch (e: Exception) {
                Log.e(TAG, "openOverlaySettings error", e)
            }
        }
    }

    @ReactMethod
    fun hasAccessibilityPermission(promise: Promise) {
        try {
            if (ReclaimAccessibilityService.instance != null) {
                promise.resolve(true)
                return
            }

            val am = reactApplicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabledInAm = enabledServices?.any {
                it.resolveInfo?.serviceInfo?.packageName == reactApplicationContext.packageName
            } == true

            val contentResolver = reactApplicationContext.contentResolver
            val enabledSetting = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
            val isEnabledInSettings = enabledSetting != null && (
                enabledSetting.contains("ReclaimAccessibilityService") ||
                enabledSetting.contains(reactApplicationContext.packageName)
            )

            if (!isEnabledInAm && !isEnabledInSettings) {
                promise.resolve(false)
                return
            }

            // Service is enabled in Settings; wait up to 1500ms for onServiceConnected while rebinding.
            Thread {
                var attempts = 0
                while (attempts < 15 && ReclaimAccessibilityService.instance == null) {
                    try { Thread.sleep(100) } catch (_: InterruptedException) { break }
                    attempts++
                }
                val isBound = ReclaimAccessibilityService.instance != null
                Log.d(TAG, "hasAccessibilityPermission: settingEnabled=true, isBound=$isBound")
                promise.resolve(isBound)
            }.start()
        } catch (e: Exception) {
            Log.e(TAG, "hasAccessibilityPermission error", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openAccessibilitySettings() {
        try {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactApplicationContext.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "openAccessibilitySettings error", e)
        }
    }

    @ReactMethod
    fun setLockedPackages(packagesList: ReadableArray) {
        // Reconcile against persisted native locks; a stale JS list cannot clear them.
        SecurityHelper.restoreLockedApps(reactApplicationContext)
    }

    @ReactMethod
    fun syncLockedAppsToNative(lockedAppsJson: String) {
        SecurityHelper.saveLockedApps(reactApplicationContext, lockedAppsJson)
    }

    @ReactMethod
    fun getLockedApps(promise: Promise) {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(reactApplicationContext)
            promise.resolve(SecurityHelper.getAppPrefs(reactApplicationContext).getString("locked_apps_json", "[]") ?: "[]")
        } catch (error: Exception) {
            promise.reject("LOCKS_UNAVAILABLE", "Saved daily locks could not be loaded", error)
        }
    }

    private fun getAppIconUri(pm: PackageManager, appInfo: ApplicationInfo): String {
        return try {
            val packageName = appInfo.packageName
            val cacheDir = reactApplicationContext.cacheDir
            val iconFile = java.io.File(cacheDir, "icon_${packageName.replace(".", "_")}.png")
            if (!iconFile.exists()) {
                val iconDrawable = pm.getApplicationIcon(appInfo)
                val bitmap = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bitmap)
                iconDrawable.setBounds(0, 0, 96, 96)
                iconDrawable.draw(canvas)
                val outputStream = java.io.FileOutputStream(iconFile)
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, outputStream)
                outputStream.flush()
                outputStream.close()
            }
            "file://" + iconFile.absolutePath
        } catch (e: Exception) {
            Log.e(TAG, "Icon error for ${appInfo.packageName}", e)
            ""
        }
    }

    private fun getAppIconUriByPackage(pm: PackageManager, packageName: String): String {
        return try {
            val appInfo = pm.getApplicationInfo(packageName, 0)
            getAppIconUri(pm, appInfo)
        } catch (e: Exception) {
            ""
        }
    }

    private fun getTodayUsageEventsMap(context: Context): Pair<Map<String, Long>, Map<String, Int>> {
        return SecurityHelper.getTodayUsageEventsMap(context)
    }

    @ReactMethod
    fun getTodayUsage(packageName: String, promise: Promise) {
        try {
            val usageOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            @Suppress("DEPRECATION")
            val usageMode = usageOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            if (usageMode != AppOpsManager.MODE_ALLOWED) throw SecurityException("Usage access is not enabled")
            val totalTimeMs = SecurityHelper.getTodayPackageUsage(reactApplicationContext, packageName)
            Log.d(TAG, "getTodayUsage for $packageName: $totalTimeMs ms")
            promise.resolve(totalTimeMs.toDouble())
        } catch (e: Exception) {
            Log.e(TAG, "getTodayUsage error for $packageName", e)
            promise.resolve(0.0)
        }
    }

    @ReactMethod
    fun unlockPackage(packageName: String, promise: Promise) {
        try {
            val success = SecurityHelper.unlockPackage(reactApplicationContext, packageName)
            promise.resolve(success)
        } catch (e: Exception) {
            Log.e(TAG, "unlockPackage error for $packageName", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        try {
            val pm = reactApplicationContext.packageManager
            val intent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolveInfos = pm.queryIntentActivities(intent, 0)
            val array = WritableNativeArray()

            val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)
            val imePackages = SecurityHelper.getImePackages(reactApplicationContext)
            val todayUsageMap = try { SecurityHelper.getTodayUsageEventsMap(reactApplicationContext).first } catch (_: Exception) { emptyMap() }

            val seen = mutableSetOf<String>()
            val selfPkg = reactApplicationContext.packageName

            for (info in resolveInfos) {
                val pkg = info.activityInfo.packageName
                if (pkg == selfPkg || pkg == "com.reclaim.app" || pkg.startsWith("com.reclaim")) {
                    continue
                }
                if (SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)) {
                    continue
                }
                if (seen.contains(pkg)) continue
                seen.add(pkg)

                val appName = info.loadLabel(pm).toString()
                val iconUri = getAppIconUri(pm, info.activityInfo.applicationInfo)

                val map = WritableNativeMap().apply {
                    putString("packageName", pkg)
                    putString("appName", appName)
                    putString("category", SecurityHelper.inferAppCategory(reactApplicationContext, pkg, null))
                    putDouble("usedTodayMs", (todayUsageMap[pkg] ?: 0L).toDouble())
                    putString("iconUri", iconUri)
                    putString("iconBase64", "")
                }
                array.pushMap(map)
            }
            Log.d(TAG, "getInstalledApps returned ${array.size()} apps")
            promise.resolve(array)
        } catch (e: Exception) {
            Log.e(TAG, "getInstalledApps error", e)
            promise.reject("INSTALLED_APPS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getWeeklyUsageStats(promise: Promise) {
        try {
            val usageOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            @Suppress("DEPRECATION")
            val usageMode = usageOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            if (usageMode != AppOpsManager.MODE_ALLOWED) throw SecurityException("Usage access is not enabled")
            val array = WritableNativeArray()
            val dayNames = arrayOf("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")

            val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)
            val imePackages = SecurityHelper.getImePackages(reactApplicationContext)

            for (i in 0..6) {
                val dayCal = Calendar.getInstance(TimeZone.getDefault()).apply {
                    add(Calendar.DAY_OF_YEAR, -6 + i)
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                val dayName = dayNames[dayCal.get(Calendar.DAY_OF_WEEK) - 1]
                val dayStart = dayCal.timeInMillis
                val nextMidnightCal = (dayCal.clone() as Calendar).apply {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
                val dayEnd = if (i == 6) System.currentTimeMillis() else (nextMidnightCal.timeInMillis - 1)

                val (usageMap, _) = if (i == 6) {
                    getTodayUsageEventsMap(reactApplicationContext)
                } else SecurityHelper.getUsageEventsMap(reactApplicationContext, dayStart, dayEnd)
                val dayTotalMs = usageMap.entries.filter { (pkg, _) ->
                    !SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)
                }.sumOf { it.value }.coerceAtMost(dayEnd - dayStart)
                val month = dayCal.get(Calendar.MONTH) + 1
                val day = dayCal.get(Calendar.DAY_OF_MONTH)
                val map = WritableNativeMap().apply {
                    putString("day", dayName)
                    putString("dateStr", "$month/$day")
                    putDouble("totalUsageMs", dayTotalMs.toDouble())
                }
                array.pushMap(map)
            }
            promise.resolve(array)
        } catch (e: Exception) {
            Log.e(TAG, "getWeeklyUsageStats error", e)
            promise.reject("WEEKLY_STATS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getDayUsageStats(dayOffset: Int, promise: Promise) {
        try {
            val usageOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            @Suppress("DEPRECATION")
            val usageMode = usageOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            if (usageMode != AppOpsManager.MODE_ALLOWED) throw SecurityException("Usage access is not enabled")
            val pm = reactApplicationContext.packageManager

            val calendar = Calendar.getInstance(TimeZone.getDefault()).apply {
                add(Calendar.DAY_OF_YEAR, dayOffset)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val startTime = calendar.timeInMillis
            val nextMidnightCal = (calendar.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, 1)
            }
            val endTime = if (dayOffset == 0) System.currentTimeMillis() else (nextMidnightCal.timeInMillis - 1)

            val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)
            val imePackages = SecurityHelper.getImePackages(reactApplicationContext)

            val array = WritableNativeArray()

            val (packageUsageMap, openCountMap) = if (dayOffset == 0) {
                getTodayUsageEventsMap(reactApplicationContext)
            } else SecurityHelper.getUsageEventsMap(reactApplicationContext, startTime, endTime)

            val filteredList = mutableListOf<Triple<String, Long, Int>>()
            for ((pkg, timeMs) in packageUsageMap) {
                if (SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)) {
                    continue
                }
                if (timeMs <= 0) continue
                filteredList.add(Triple(pkg, timeMs, openCountMap[pkg] ?: 0))
            }
            filteredList.sortByDescending { it.second }

            for ((pkg, timeMs, openCount) in filteredList) {
                var appName = pkg
                try {
                    val appInfo = pm.getApplicationInfo(pkg, 0)
                    appName = pm.getApplicationLabel(appInfo).toString()
                } catch (e: Exception) {
                    appName = pkg.substringAfterLast(".").replaceFirstChar { it.uppercase() }
                }

                val iconUri = getAppIconUriByPackage(pm, pkg)

                val map = WritableNativeMap().apply {
                    putString("packageName", pkg)
                    putString("appName", appName)
                    putDouble("usedMs", timeMs.toDouble())
                    putInt("openCount", openCount)
                    putString("iconUri", iconUri)
                    putString("iconBase64", "")
                }
                array.pushMap(map)
            }
            promise.resolve(array)
        } catch (e: Exception) {
            Log.e(TAG, "getDayUsageStats error", e)
            promise.reject("DAY_STATS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun hasNotificationPermission(promise: Promise) {
        val areEnabled = NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val runtimeGranted = ContextCompat.checkSelfPermission(
                reactApplicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            promise.resolve(areEnabled && runtimeGranted)
        } else {
            promise.resolve(areEnabled)
        }
    }

    @ReactMethod
    fun requestNotificationPermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val activity = reactApplicationContext.currentActivity
            if (activity != null) {
                val permissionAware = activity as? com.facebook.react.modules.core.PermissionAwareActivity
                if (permissionAware != null) {
                    permissionAware.requestPermissions(
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                        1011,
                        object : com.facebook.react.modules.core.PermissionListener {
                            override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray): Boolean {
                                val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
                                val areEnabled = NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
                                promise.resolve(granted && areEnabled)
                                return true
                            }
                        }
                    )
                    return
                }
            }
        }
        val areEnabled = NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
        promise.resolve(areEnabled)
    }

    @ReactMethod
    fun syncBankingExclusions(packagesJson: String) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit().putString("excluded_banking_packages", packagesJson).apply()
            Log.d(TAG, "Synced banking exclusions: $packagesJson")
            ReclaimAccessibilityService.instance?.handleBankingExclusionsUpdated()
        } catch (e: Exception) {
            Log.e(TAG, "Error saving banking exclusions", e)
        }
    }

    @ReactMethod
    fun pauseEnforcement(promise: Promise) {
        // This compatibility API no longer disables the service or existing locks.
        SecurityHelper.getAppPrefs(reactApplicationContext).edit().putBoolean("enforcement_paused", false).apply()
        promise.resolve(false)
    }

    @ReactMethod
    fun resumeEnforcement(promise: Promise) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit().putBoolean("enforcement_paused", false).apply()
            Log.d(TAG, "Enforcement resumed by user")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Error resuming enforcement", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun isEnforcementPaused(promise: Promise) {
        val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
        promise.resolve(false)
    }

    @ReactMethod
    fun openNotificationSettings() {
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, reactApplicationContext.packageName)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${reactApplicationContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            reactApplicationContext.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "openNotificationSettings error", e)
        }
    }

    @ReactMethod
    fun isBatteryOptimizationIgnored(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val pm = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val isIgnored = pm?.isIgnoringBatteryOptimizations(reactApplicationContext.packageName) ?: false
            promise.resolve(isIgnored)
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun requestIgnoreBatteryOptimization(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val pm = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
                if (pm != null && !pm.isIgnoringBatteryOptimizations(reactApplicationContext.packageName)) {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:${reactApplicationContext.packageName}")
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                    reactApplicationContext.startActivity(intent)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "requestIgnoreBatteryOptimization error", e)
            promise.reject("BATTERY_OPT_ERROR", e.message)
        }
    }

    @ReactMethod
    fun syncNotificationSettings(warningsEnabled: Boolean, locksEnabled: Boolean, resetEnabled: Boolean, statusEnabled: Boolean = true) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit()
                .putBoolean("notif_warnings_enabled", warningsEnabled)
                .putBoolean("notif_locks_enabled", locksEnabled)
                .putBoolean("notif_reset_enabled", resetEnabled)
                .putBoolean("notif_status_enabled", statusEnabled)
                .apply()
            ReclaimAccessibilityService.instance?.refreshNotificationPreferences()
            ReclaimNotificationManager.updateStatusBarNotification(reactApplicationContext, statusEnabled)
            Log.d(TAG, "Synced notification settings: warnings=$warningsEnabled, locks=$locksEnabled, reset=$resetEnabled, status=$statusEnabled")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to sync notification settings", e)
        }
    }

    @ReactMethod
    fun getDiagnostics(promise: Promise) {
        try {
            val isAccessibilityActive = ReclaimAccessibilityService.instance != null
            val pm = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val isBatteryIgnored = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pm?.isIgnoringBatteryOptimizations(reactApplicationContext.packageName) ?: false
            } else true

            val isNotifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(
                    reactApplicationContext,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
            } else {
                NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
            }

            val dpm = reactApplicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(reactApplicationContext, ReclaimDeviceAdminReceiver::class.java)
            val isAdminActive = dpm.isAdminActive(adminComponent)

            val map = Arguments.createMap().apply {
                putBoolean("isAccessibilityActive", isAccessibilityActive)
                putBoolean("isBatteryIgnored", isBatteryIgnored)
                putBoolean("isNotificationGranted", isNotifGranted)
                putBoolean("isDeviceAdminActive", isAdminActive)
                putDouble("nextMidnightTimestamp", SecurityHelper.getNextMidnightTimestamp().toDouble())
            }
            promise.resolve(map)
        } catch (e: Exception) {
            Log.e(TAG, "getDiagnostics error", e)
            promise.reject("DIAGNOSTICS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun rearmDiagnostics(promise: Promise) {
        try {
            SecurityHelper.scheduleMidnightReset(reactApplicationContext)
            ReclaimNotificationManager.initChannels(reactApplicationContext)
            getDiagnostics(promise)
        } catch (e: Exception) {
            Log.e(TAG, "rearmDiagnostics error", e)
            promise.reject("REARM_ERROR", e.message)
        }
    }

    @ReactMethod
    fun syncDowntimeSettings(
        enabled: Boolean,
        startHour: Int,
        startMinute: Int,
        endHour: Int,
        endMinute: Int,
        activeDays: String
    ) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit()
                .putBoolean("downtime_enabled", enabled)
                .putInt("downtime_start_hour", startHour)
                .putInt("downtime_start_min", startMinute)
                .putInt("downtime_end_hour", endHour)
                .putInt("downtime_end_min", endMinute)
                .putString("downtime_active_days", activeDays)
                .apply()
            Log.d(TAG, "Synced downtime settings: enabled=$enabled, $startHour:$startMinute - $endHour:$endMinute, days=$activeDays")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to sync downtime settings", e)
        }
    }

    @ReactMethod
    fun syncHapticSetting(enabled: Boolean) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit().putBoolean("haptic_feedback_enabled", enabled).apply()
            Log.d(TAG, "Synced haptic setting: $enabled")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to sync haptic setting", e)
        }
    }

    @ReactMethod
    fun triggerHaptic(type: String) {
        SecurityHelper.performHaptic(reactApplicationContext, type)
    }

    @ReactMethod
    fun setAppIcon(iconKey: String, promise: Promise) {
        try {
            val pkgName = reactApplicationContext.packageName
            val normalized = iconKey.trim().lowercase()

            val aliasMap = mapOf(
                "light" to "$pkgName.MainActivityLight",
                "dark" to "$pkgName.MainActivityDark",
                "glacier_light" to "$pkgName.MainActivityLight",
                "glacier_dark" to "$pkgName.MainActivityDark",
                "coral_light" to "$pkgName.MainActivityCoralLight",
                "coral_dark" to "$pkgName.MainActivityCoralDark",
                "ocean_light" to "$pkgName.MainActivityOceanLight",
                "ocean_dark" to "$pkgName.MainActivityOceanDark",
                "mint_light" to "$pkgName.MainActivityMintLight",
                "mint_dark" to "$pkgName.MainActivityMintDark",
                "apricot_light" to "$pkgName.MainActivityApricotLight",
                "apricot_dark" to "$pkgName.MainActivityApricotDark"
            )
            val targetName = aliasMap[normalized] ?: "$pkgName.MainActivityLight"
            val activity = reactApplicationContext.currentActivity
            val runningName = activity?.componentName?.className
            val changed = MainActivity.updateLauncherComponents(
                reactApplicationContext,
                targetName,
                runningName
            )

            val resolvedPair = when (normalized) {
                "dark" -> Pair("glacier", "dark")
                "light" -> Pair("glacier", "light")
                else -> {
                    val parts = normalized.split("_")
                    val tk = if (parts.size == 2 && parts[0] in setOf("glacier", "coral", "ocean", "mint", "apricot")) parts[0] else "glacier"
                    val md = if (parts.size == 2 && parts[1] == "dark") "dark" else "light"
                    Pair(tk, md)
                }
            }

            if (changed) {
                Log.d(TAG, "setAppIcon changed to: $normalized ($targetName)")
            }
            activity?.runOnUiThread {
                MainActivity.applyThemedTaskDescription(activity, resolvedPair.first, resolvedPair.second)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "setAppIcon error", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun syncCategoryLimits(categoryLimitsJson: String) {
        try {
            SecurityHelper.saveCategoryLimits(reactApplicationContext, categoryLimitsJson)
        } catch (e: Exception) {
            ReclaimLogger.e(reactApplicationContext, TAG, "Failed to syncCategoryLimits", e)
        }
    }

    private fun refreshFocusSurfaces() {
        ReclaimWidgetProvider.updateAllWidgets(reactApplicationContext)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                android.service.quicksettings.TileService.requestListeningState(
                    reactApplicationContext,
                    ComponentName(reactApplicationContext, ReclaimTileService::class.java)
                )
            } catch (_: Exception) {}
        }
    }

    @ReactMethod
    fun startFocusSession(durationMinutes: Int, promise: Promise) {
        try {
            val until = SecurityHelper.startFocusSession(reactApplicationContext, durationMinutes)
            refreshFocusSurfaces()
            promise.resolve(until.toDouble())
        } catch (e: Exception) {
            ReclaimLogger.e(reactApplicationContext, TAG, "Failed startFocusSession", e)
            promise.reject("FOCUS_SESSION_ERROR", e.message)
        }
    }

    @ReactMethod
    fun stopFocusSession(promise: Promise) {
        try {
            val stopped = SecurityHelper.stopFocusSession(reactApplicationContext)
            refreshFocusSurfaces()
            promise.resolve(stopped)
        } catch (e: Exception) {
            ReclaimLogger.e(reactApplicationContext, TAG, "Failed stopFocusSession", e)
            promise.reject("FOCUS_SESSION_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getFocusSessionStatus(promise: Promise) {
        try {
            val active = SecurityHelper.isFocusSessionActive(reactApplicationContext)
            val until = SecurityHelper.getFocusSessionUntil(reactApplicationContext)
            val duration = SecurityHelper.getFocusSessionDuration(reactApplicationContext)
            val map = WritableNativeMap().apply {
                putBoolean("active", active)
                putDouble("endTimestamp", until.toDouble())
                putInt("durationMinutes", duration)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("STATUS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun getMonthlyUsageStats(promise: Promise) {
        try {
            val usageOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            @Suppress("DEPRECATION")
            val usageMode = usageOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactApplicationContext.packageName)
            if (usageMode != AppOpsManager.MODE_ALLOWED) throw SecurityException("Usage access is not enabled")
            val usageStatsManager = reactApplicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            if (usageStatsManager == null) {
                promise.resolve(WritableNativeArray())
                return
            }

            val array = WritableNativeArray()
            val dayNames = arrayOf("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")

            val homePackages = SecurityHelper.getHomePackages(reactApplicationContext)
            val imePackages = SecurityHelper.getImePackages(reactApplicationContext)

            for (i in 0..29) {
                val dayCal = Calendar.getInstance(TimeZone.getDefault()).apply {
                    add(Calendar.DAY_OF_YEAR, -29 + i)
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                val dayName = dayNames[dayCal.get(Calendar.DAY_OF_WEEK) - 1]
                val dayStart = dayCal.timeInMillis
                val nextMidnightCal = (dayCal.clone() as Calendar).apply {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
                val dayEnd = if (i == 29) System.currentTimeMillis() else (nextMidnightCal.timeInMillis - 1)

                val (usageMap, _) = if (i == 29) {
                    getTodayUsageEventsMap(reactApplicationContext)
                } else SecurityHelper.getUsageEventsMap(reactApplicationContext, dayStart, dayEnd)
                val dayTotalMs = if (usageMap.isNotEmpty() || i == 29) {
                    usageMap.entries.filter { (pkg, _) ->
                        !SecurityHelper.isExcludedFromUsageTotal(reactApplicationContext, pkg, homePackages, imePackages)
                    }.sumOf { it.value }.coerceAtMost(dayEnd - dayStart)
                } else {
                    val dailyStats = usageStatsManager.queryUsageStats(
                        UsageStatsManager.INTERVAL_DAILY,
                        dayStart,
                        dayEnd
                    ) ?: emptyList()
                    val bestBucketStart = dailyStats
                        .map { stat ->
                            val overlap = Math.min(stat.lastTimeStamp, dayEnd) - Math.max(stat.firstTimeStamp, dayStart)
                            stat.firstTimeStamp to overlap
                        }
                        .maxByOrNull { it.second }
                        ?.first
                    dailyStats.asSequence()
                        .filter { bestBucketStart == null || it.firstTimeStamp == bestBucketStart }
                        .filter { it.totalTimeInForeground > 0L }
                        .filter {
                            !SecurityHelper.isExcludedFromUsageTotal(
                                reactApplicationContext,
                                it.packageName,
                                homePackages,
                                imePackages
                            )
                        }
                        .sumOf { it.totalTimeInForeground }
                        .coerceAtMost(dayEnd - dayStart)
                }
                val month = dayCal.get(Calendar.MONTH) + 1
                val day = dayCal.get(Calendar.DAY_OF_MONTH)
                val year = dayCal.get(Calendar.YEAR)
                val map = WritableNativeMap().apply {
                    putString("day", dayName)
                    putString("dateStr", "$month/$day")
                    putDouble("totalUsageMs", dayTotalMs.toDouble())
                    putInt("dayOfMonth", day)
                    putInt("month", month)
                    putInt("year", year)
                    putDouble("timestamp", dayStart.toDouble())
                }
                array.pushMap(map)
            }
            promise.resolve(array)
        } catch (e: Exception) {
            ReclaimLogger.e(reactApplicationContext, TAG, "Failed getMonthlyUsageStats", e)
            promise.reject("MONTHLY_STATS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun exportLogs(promise: Promise) {
        try {
            val logs = ReclaimLogger.getLogs(reactApplicationContext)
            promise.resolve(logs)
        } catch (e: Exception) {
            promise.reject("LOG_ERROR", e.message)
        }
    }

    @ReactMethod
    fun clearLogs(promise: Promise) {
        try {
            val success = ReclaimLogger.clearLogs(reactApplicationContext)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("CLEAR_LOG_ERROR", e.message)
        }
    }

    @ReactMethod
    fun logMessage(level: String, tag: String, message: String) {
        ReclaimLogger.appendLog(reactApplicationContext, level, tag, message)
    }

    @ReactMethod
    fun getNativePrefsSnapshot(promise: Promise) {
        try {
            val snapshot = SecurityHelper.getNativePrefsSnapshot(reactApplicationContext)
            promise.resolve(snapshot)
        } catch (e: Exception) {
            promise.reject("SNAPSHOT_ERROR", e.message)
        }
    }

    @ReactMethod
    fun restoreNativePrefsSnapshot(snapshotJson: String, promise: Promise) {
        try {
            val success = SecurityHelper.restoreNativePrefsSnapshot(reactApplicationContext, snapshotJson)
            ReclaimWidgetProvider.updateAllWidgets(reactApplicationContext)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("RESTORE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun syncTheme(colorTheme: String, appearanceMode: String, isDark: Boolean) {
        try {
            val validThemes = listOf("coral", "ocean", "glacier", "mint", "apricot")
            val sanitized = if (validThemes.contains(colorTheme.lowercase())) colorTheme.lowercase() else "glacier"
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit()
                .putString("pref_color_theme", sanitized)
                .putString("pref_appearance_mode", appearanceMode)
                .putBoolean("pref_is_dark", isDark)
                .apply()
            ReclaimWidgetProvider.updateAllWidgets(reactApplicationContext)
        } catch (e: Exception) {
            ReclaimLogger.e(reactApplicationContext, TAG, "Failed to syncTheme", e)
        }
    }

    @ReactMethod
    fun shareFile(fileUri: String, mimeType: String, dialogTitle: String, promise: Promise) {
        try {
            val parsedPath = Uri.parse(fileUri).path
            val targetFile = if (!parsedPath.isNullOrBlank()) File(parsedPath) else null
            if (targetFile == null || !targetFile.exists()) {
                promise.reject("SHARE_FILE_MISSING", "Exported file could not be found.")
                return
            }
            val canonicalFile = targetFile.canonicalFile
            val cacheRoot = reactApplicationContext.cacheDir.canonicalPath
            val filesRoot = reactApplicationContext.filesDir.canonicalPath
            if (!canonicalFile.path.startsWith(cacheRoot) && !canonicalFile.path.startsWith(filesRoot)) {
                promise.reject("SHARE_FILE_FORBIDDEN", "Cannot share file outside app storage.")
                return
            }

            val contentUri = FileProvider.getUriForFile(
                reactApplicationContext,
                "${reactApplicationContext.packageName}.SharingFileProvider",
                canonicalFile
            )
            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                putExtra(Intent.EXTRA_STREAM, contentUri)
                setTypeAndNormalize(mimeType.ifBlank { "application/pdf" })
                clipData = ClipData.newRawUri(dialogTitle, contentUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(sendIntent, dialogTitle).apply {
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val resInfoList = reactApplicationContext.packageManager.queryIntentActivities(
                chooser,
                PackageManager.MATCH_DEFAULT_ONLY
            )
            for (resolveInfo in resInfoList) {
                reactApplicationContext.grantUriPermission(
                    resolveInfo.activityInfo.packageName,
                    contentUri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
            val activity = reactApplicationContext.currentActivity
            if (activity != null) {
                activity.startActivity(chooser)
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                reactApplicationContext.startActivity(chooser)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "shareFile error", e)
            promise.reject("SHARE_FILE_ERROR", e.message ?: "Could not open share sheet.")
        }
    }

    @ReactMethod
    fun readRawResourceBase64(resourceName: String, promise: Promise) {
        try {
            val resId = reactApplicationContext.resources.getIdentifier(
                resourceName,
                "raw",
                reactApplicationContext.packageName
            )
            if (resId == 0) {
                promise.resolve(null)
                return
            }
            val bytes = reactApplicationContext.resources.openRawResource(resId).use { it.readBytes() }
            promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
        } catch (e: Exception) {
            Log.e(TAG, "readRawResourceBase64 error", e)
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun savePdfToDownloads(fileUri: String, filename: String, promise: Promise) {
        try {
            val parsedPath = Uri.parse(fileUri).path
            val targetFile = if (!parsedPath.isNullOrBlank()) File(parsedPath) else null
            if (targetFile == null || !targetFile.exists()) {
                promise.reject("DOWNLOAD_FILE_MISSING", "Exported file could not be found.")
                return
            }
            val canonicalFile = targetFile.canonicalFile
            val cacheRoot = reactApplicationContext.cacheDir.canonicalPath
            val filesRoot = reactApplicationContext.filesDir.canonicalPath
            if (!canonicalFile.path.startsWith(cacheRoot) && !canonicalFile.path.startsWith(filesRoot)) {
                promise.reject("DOWNLOAD_FILE_FORBIDDEN", "Cannot access file outside app storage.")
                return
            }

            val baseName = File(filename).name.ifBlank { "Screen Time Report.pdf" }
            val safeName = if (baseName.endsWith(".pdf", ignoreCase = true)) baseName else "$baseName.pdf"

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = reactApplicationContext.contentResolver
                try {
                    resolver.delete(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        "${MediaStore.Downloads.DISPLAY_NAME} = ?",
                        arrayOf(safeName)
                    )
                } catch (_: Exception) {
                    // Best-effort cleanup of previous app-owned export with same name
                }
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Could not create entry in Downloads.")
                try {
                    resolver.openOutputStream(itemUri)?.use { outStream ->
                        FileInputStream(canonicalFile).use { inStream ->
                            inStream.copyTo(outStream)
                        }
                    } ?: throw IllegalStateException("Could not open Downloads output stream.")
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(itemUri, values, null, null)
                } catch (writeErr: Exception) {
                    resolver.delete(itemUri, null, null)
                    throw writeErr
                }
                promise.resolve("Downloads/$safeName")
            } else {
                @Suppress("DEPRECATION")
                val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (!downloadsDir.exists()) {
                    downloadsDir.mkdirs()
                }
                val destFile = File(downloadsDir, safeName)
                canonicalFile.copyTo(destFile, overwrite = true)
                promise.resolve("Downloads/$safeName")
            }
        } catch (e: Exception) {
            Log.e(TAG, "savePdfToDownloads error", e)
            promise.reject("DOWNLOAD_PDF_ERROR", e.message ?: "Could not save PDF to Downloads.")
        }
    }
}
