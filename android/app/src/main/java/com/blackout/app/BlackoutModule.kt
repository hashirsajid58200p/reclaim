package com.blackout.app

import android.Manifest
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.os.Vibrator
import android.os.VibrationEffect
import android.os.VibratorManager
import android.os.VibrationAttributes
import com.facebook.react.bridge.*
import java.io.ByteArrayOutputStream
import java.util.*

open class BlackoutModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val TAG = "BlackoutModule"
    }

    override fun getName(): String {
        return "BlackoutModule"
    }

    @ReactMethod
    fun isDeviceAdminActive(promise: Promise) {
        try {
            val dpm = reactApplicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(reactApplicationContext, BlackoutDeviceAdminReceiver::class.java)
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
            val adminComponent = ComponentName(reactApplicationContext, BlackoutDeviceAdminReceiver::class.java)
            if (!dpm.isAdminActive(adminComponent)) {
                val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                    putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                    putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Blackout requires Device Administrator privileges to prevent unauthorized uninstallation while app limits are active.")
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
            if (BlackoutAccessibilityService.instance != null) {
                promise.resolve(true)
                return
            }

            val am = reactApplicationContext.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            val isEnabledInAm = enabledServices?.any { 
                it.resolveInfo?.serviceInfo?.packageName == reactApplicationContext.packageName 
            } == true
            if (isEnabledInAm) {
                promise.resolve(true)
                return
            }

            val contentResolver = reactApplicationContext.contentResolver
            val enabledSetting = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
            val isEnabled = enabledSetting != null && (
                enabledSetting.contains("BlackoutAccessibilityService") ||
                enabledSetting.contains("TimeCellAccessibilityService") ||
                enabledSetting.contains(reactApplicationContext.packageName)
            )
            Log.d(TAG, "hasAccessibilityPermission: $isEnabled")
            promise.resolve(isEnabled)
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
        val set = mutableSetOf<String>()
        for (i in 0 until packagesList.size()) {
            packagesList.getString(i)?.let { set.add(it) }
        }
        BlackoutAccessibilityService.lockedPackages = set
        Log.d(TAG, "setLockedPackages in-memory: $set")
    }

    @ReactMethod
    fun syncLockedAppsToNative(lockedAppsJson: String) {
        Log.d(TAG, "syncLockedAppsToNative called: $lockedAppsJson")
        SecurityHelper.saveLockedApps(reactApplicationContext, lockedAppsJson)
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit().putString("locked_apps_json", lockedAppsJson).apply()
        } catch (e: Exception) {
            Log.e(TAG, "Error saving locked_apps_json to BlackoutPrefs", e)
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
            val selfPkg = reactApplicationContext.packageName

            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val homeApps = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val homePackages = homeApps.mapNotNull { it.activityInfo?.packageName }.toSet()

            val seen = mutableSetOf<String>()

            for (info in resolveInfos) {
                val pkg = info.activityInfo.packageName
                if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                    pkg == "com.timecell.app" || pkg.startsWith("com.timecell")) {
                    continue
                }
                if (homePackages.contains(pkg) || pkg.contains("systemui") || pkg.contains("launcher") || pkg.contains("navigationbar")) {
                    continue
                }
                if (seen.contains(pkg)) continue
                seen.add(pkg)

                val appName = info.loadLabel(pm).toString()
                val iconUri = getAppIconUri(pm, info.activityInfo.applicationInfo)

                val map = WritableNativeMap().apply {
                    putString("packageName", pkg)
                    putString("appName", appName)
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
            val usageStatsManager = reactApplicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val array = WritableNativeArray()
            val dayNames = arrayOf("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")
            val pm = reactApplicationContext.packageManager
            val selfPkg = reactApplicationContext.packageName

            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val homeApps = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val homePackages = homeApps.mapNotNull { it.activityInfo?.packageName }.toMutableSet()
            homePackages.addAll(listOf("com.transsion.XOSLauncher", "com.android.launcher", "com.android.launcher3", "com.google.android.apps.nexuslauncher", "com.sec.android.app.launcher"))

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

                var dayTotalMs = 0L
                if (i == 6) {
                    val (todayMap, _) = getTodayUsageEventsMap(reactApplicationContext)
                    for ((pkg, timeMs) in todayMap) {
                        if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                            pkg == "com.timecell.app" || pkg.startsWith("com.timecell") ||
                            pkg == "android" || pkg.contains("systemui") || pkg.contains("launcher") ||
                            pkg.contains("navigationbar") || homePackages.contains(pkg)) {
                            continue
                        }
                        if (timeMs <= 0) continue
                        dayTotalMs += timeMs
                    }
                } else {
                    val stats = usageStatsManager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, dayEnd)
                    if (stats != null) {
                        val packageUsageMap = mutableMapOf<String, Long>()
                        for (stat in stats) {
                            val pkg = stat.packageName ?: continue
                            if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                                pkg == "com.timecell.app" || pkg.startsWith("com.timecell") ||
                                pkg == "android" || pkg.contains("systemui") || pkg.contains("launcher") ||
                                pkg.contains("navigationbar") || homePackages.contains(pkg)) {
                                continue
                            }
                            if (stat.totalTimeInForeground <= 0) continue
                            if (stat.firstTimeStamp > dayEnd || stat.lastTimeStamp < dayStart) continue
                            val validTime = Math.min(stat.totalTimeInForeground, 24L * 3600 * 1000)
                            val existing = packageUsageMap[pkg] ?: 0L
                            if (validTime > existing) {
                                packageUsageMap[pkg] = validTime
                            }
                        }
                        for ((_, timeMs) in packageUsageMap) {
                            dayTotalMs += timeMs
                        }
                    }
                }

                dayTotalMs = Math.min(dayTotalMs, 24L * 3600 * 1000)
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
            val usageStatsManager = reactApplicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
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

            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val homeApps = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val homePackages = homeApps.mapNotNull { it.activityInfo?.packageName }.toSet()

            val array = WritableNativeArray()
            val selfPkg = reactApplicationContext.packageName

            val (packageUsageMap, openCountMap) = if (dayOffset == 0) {
                getTodayUsageEventsMap(reactApplicationContext)
            } else {
                val stats = usageStatsManager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startTime, endTime)
                val map = mutableMapOf<String, Long>()
                stats?.forEach { stat ->
                    val pkg = stat.packageName ?: return@forEach
                    if (stat.firstTimeStamp > endTime || stat.lastTimeStamp < startTime) return@forEach
                    val validTime = Math.min(stat.totalTimeInForeground, 24L * 3600 * 1000)
                    if (validTime <= 0) return@forEach
                    val existing = map[pkg] ?: 0L
                    if (validTime > existing) {
                        map[pkg] = validTime
                    }
                }
                Pair(map, emptyMap<String, Int>())
            }

            val filteredList = mutableListOf<Triple<String, Long, Int>>()
            for ((pkg, timeMs) in packageUsageMap) {
                if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                    pkg == "com.timecell.app" || pkg.startsWith("com.timecell")) {
                    continue
                }
                if (pkg.contains("systemui") || pkg.contains("launcher") || pkg.contains("navigationbar") ||
                    pkg == "android" || homePackages.contains(pkg)) {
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
            BlackoutAccessibilityService.instance?.handleBankingExclusionsUpdated()
        } catch (e: Exception) {
            Log.e(TAG, "Error saving banking exclusions", e)
        }
    }

    @ReactMethod
    fun pauseEnforcement(promise: Promise) {
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit().putBoolean("enforcement_paused", true).apply()
            BlackoutAccessibilityService.instance?.pauseAndDisable()
            BlackoutNotificationManager.updateStatusBarNotification(reactApplicationContext, true)
            Log.d(TAG, "Enforcement paused by user for banking compatibility")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Error pausing enforcement", e)
            promise.resolve(false)
        }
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
        promise.resolve(prefs.getBoolean("enforcement_paused", false))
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
            BlackoutNotificationManager.updateStatusBarNotification(reactApplicationContext, statusEnabled)
            Log.d(TAG, "Synced notification settings: warnings=$warningsEnabled, locks=$locksEnabled, reset=$resetEnabled, status=$statusEnabled")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to sync notification settings", e)
        }
    }

    @ReactMethod
    fun getDiagnostics(promise: Promise) {
        try {
            val isAccessibilityActive = BlackoutAccessibilityService.instance != null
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
            val adminComponent = ComponentName(reactApplicationContext, BlackoutDeviceAdminReceiver::class.java)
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
            BlackoutNotificationManager.initChannels(reactApplicationContext)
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
        try {
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            if (!prefs.getBoolean("haptic_feedback_enabled", true)) {
                return
            }

            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = reactApplicationContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator ?: (reactApplicationContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)
            } else {
                @Suppress("DEPRECATION")
                reactApplicationContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            } ?: return

            if (!vibrator.hasVibrator()) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val effect = when (type) {
                    "tick", "selection" -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            try {
                                VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK)
                            } catch (e: Exception) {
                                VibrationEffect.createOneShot(35L, 190)
                            }
                        } else {
                            VibrationEffect.createOneShot(35L, 190)
                        }
                    }
                    "pulse", "toggle" -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            try {
                                VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK)
                            } catch (e: Exception) {
                                VibrationEffect.createOneShot(50L, 230)
                            }
                        } else {
                            VibrationEffect.createOneShot(50L, 230)
                        }
                    }
                    "stamp", "heavy" -> VibrationEffect.createOneShot(70L, 255)
                    "test" -> {
                        val timings = longArrayOf(0, 50, 60, 50)
                        val amplitudes = intArrayOf(0, 220, 0, 255)
                        VibrationEffect.createWaveform(timings, amplitudes, -1)
                    }
                    "success" -> {
                        val timings = longArrayOf(0, 35, 45, 45)
                        val amplitudes = intArrayOf(0, 180, 0, 240)
                        VibrationEffect.createWaveform(timings, amplitudes, -1)
                    }
                    "strike" -> {
                        val timings = longArrayOf(0, 50, 50, 80)
                        val amplitudes = intArrayOf(0, 220, 0, 255)
                        VibrationEffect.createWaveform(timings, amplitudes, -1)
                    }
                    else -> VibrationEffect.createOneShot(35L, 190)
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val attrs = VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_TOUCH)
                        .build()
                    vibrator.vibrate(effect, attrs)
                } else {
                    vibrator.vibrate(effect)
                }
            } else {
                @Suppress("DEPRECATION")
                val duration = when (type) {
                    "tick", "selection" -> 35L
                    "pulse", "toggle" -> 50L
                    "stamp", "heavy" -> 70L
                    "test" -> 110L
                    "success" -> 80L
                    "strike" -> 130L
                    else -> 35L
                }
                @Suppress("DEPRECATION")
                vibrator.vibrate(duration)
            }
        } catch (e: Exception) {
            Log.w(TAG, "triggerHaptic error", e)
        }
    }

    @ReactMethod
    fun setAppIcon(iconVersion: String, promise: Promise) {
        try {
            val pm = reactApplicationContext.packageManager
            val pkgName = reactApplicationContext.packageName
            val isDark = iconVersion.equals("dark", ignoreCase = true)

            val lightAlias = ComponentName(pkgName, "$pkgName.MainActivityLight")
            val darkAlias = ComponentName(pkgName, "$pkgName.MainActivityDark")

            val enableAlias = if (isDark) darkAlias else lightAlias
            val disableAlias = if (isDark) lightAlias else darkAlias

            pm.setComponentEnabledSetting(
                enableAlias,
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            )
            pm.setComponentEnabledSetting(
                disableAlias,
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP
            )

            Log.d(TAG, "setAppIcon changed to: $iconVersion")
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
            BlackoutLogger.e(reactApplicationContext, TAG, "Failed to syncCategoryLimits", e)
        }
    }

    @ReactMethod
    fun startFocusSession(durationMinutes: Int, promise: Promise) {
        try {
            val until = SecurityHelper.startFocusSession(reactApplicationContext, durationMinutes)
            BlackoutWidgetProvider.updateAllWidgets(reactApplicationContext)
            promise.resolve(until.toDouble())
        } catch (e: Exception) {
            BlackoutLogger.e(reactApplicationContext, TAG, "Failed startFocusSession", e)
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
            val usageStatsManager = reactApplicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            if (usageStatsManager == null) {
                promise.resolve(WritableNativeArray())
                return
            }

            val array = WritableNativeArray()
            val dayNames = arrayOf("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")
            val pm = reactApplicationContext.packageManager
            val selfPkg = reactApplicationContext.packageName

            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val homeApps = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val homePackages = homeApps.mapNotNull { it.activityInfo?.packageName }.toMutableSet()
            homePackages.addAll(listOf("com.transsion.XOSLauncher", "com.android.launcher", "com.android.launcher3", "com.google.android.apps.nexuslauncher", "com.sec.android.app.launcher"))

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

                var dayTotalMs = 0L
                if (i == 29) {
                    val (todayMap, _) = getTodayUsageEventsMap(reactApplicationContext)
                    for ((pkg, timeMs) in todayMap) {
                        if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                            pkg == "com.timecell.app" || pkg.startsWith("com.timecell") ||
                            pkg == "android" || pkg.contains("systemui") || pkg.contains("launcher") ||
                            pkg.contains("navigationbar") || homePackages.contains(pkg)) {
                            continue
                        }
                        if (timeMs <= 0) continue
                        dayTotalMs += timeMs
                    }
                } else {
                    val stats = usageStatsManager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, dayEnd)
                    if (stats != null) {
                        val packageUsageMap = mutableMapOf<String, Long>()
                        for (stat in stats) {
                            val pkg = stat.packageName ?: continue
                            if (pkg == selfPkg || pkg == "com.blackout.app" || pkg.startsWith("com.blackout") ||
                                pkg == "com.timecell.app" || pkg.startsWith("com.timecell") ||
                                pkg == "android" || pkg.contains("systemui") || pkg.contains("launcher") ||
                                pkg.contains("navigationbar") || homePackages.contains(pkg)) {
                                continue
                            }
                            if (stat.totalTimeInForeground <= 0) continue
                            if (stat.firstTimeStamp > dayEnd || stat.lastTimeStamp < dayStart) continue
                            val validTime = Math.min(stat.totalTimeInForeground, 24L * 3600 * 1000)
                            val existing = packageUsageMap[pkg] ?: 0L
                            if (validTime > existing) {
                                packageUsageMap[pkg] = validTime
                            }
                        }
                        for ((_, timeMs) in packageUsageMap) {
                            dayTotalMs += timeMs
                        }
                    }
                }
                dayTotalMs = Math.min(dayTotalMs, 24L * 3600 * 1000)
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
            BlackoutLogger.e(reactApplicationContext, TAG, "Failed getMonthlyUsageStats", e)
            promise.reject("MONTHLY_STATS_ERROR", e.message)
        }
    }

    @ReactMethod
    fun exportLogs(promise: Promise) {
        try {
            val logs = BlackoutLogger.getLogs(reactApplicationContext)
            promise.resolve(logs)
        } catch (e: Exception) {
            promise.reject("LOG_ERROR", e.message)
        }
    }

    @ReactMethod
    fun clearLogs(promise: Promise) {
        try {
            val success = BlackoutLogger.clearLogs(reactApplicationContext)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("CLEAR_LOG_ERROR", e.message)
        }
    }

    @ReactMethod
    fun logMessage(level: String, tag: String, message: String) {
        BlackoutLogger.appendLog(reactApplicationContext, level, tag, message)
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
            BlackoutWidgetProvider.updateAllWidgets(reactApplicationContext)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("RESTORE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun syncTheme(colorTheme: String, appearanceMode: String, isDark: Boolean) {
        try {
            val validThemes = listOf("coral", "ocean", "glacier", "mint", "apricot")
            val sanitized = if (validThemes.contains(colorTheme.lowercase())) colorTheme.lowercase() else "coral"
            val prefs = SecurityHelper.getAppPrefs(reactApplicationContext)
            prefs.edit()
                .putString("pref_color_theme", sanitized)
                .putString("pref_appearance_mode", appearanceMode)
                .putBoolean("pref_is_dark", isDark)
                .apply()
            BlackoutWidgetProvider.updateAllWidgets(reactApplicationContext)
        } catch (e: Exception) {
            BlackoutLogger.e(reactApplicationContext, TAG, "Failed to syncTheme", e)
        }
    }
}
