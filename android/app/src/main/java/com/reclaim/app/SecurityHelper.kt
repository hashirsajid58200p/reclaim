package com.reclaim.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

object SecurityHelper {
    private const val TAG = "ReclaimSecurity"
    private const val PREFS_FILE = "ReclaimSecurePrefs"
    private const val LEGACY_PREFS_FILE = "TimeCellSecurePrefs"
    private const val KEY_LOCKED_APPS_JSON = "locked_apps_json"
    private const val KEY_LOCK_EXPIRATION = "lock_expiration_timestamp"
    private const val KEY_HAS_ACTIVE_LOCKS = "has_active_locks"
    private const val KEY_LAST_RESET_DATE = "last_reset_date"
    private const val KEY_PENDING_MIDNIGHT_RESET_DATE = "pending_midnight_reset_date"
    private const val KEY_PENDING_MIDNIGHT_RESET_COUNT = "pending_midnight_reset_count"
    const val ACTION_FOCUS_END = "com.reclaim.app.ACTION_FOCUS_END"
    const val ACTION_MIDNIGHT_RESET = "com.reclaim.app.ACTION_MIDNIGHT_RESET"
    const val PREF_ENFORCEMENT_MODE = "pref_enforcement_mode"
    const val MODE_BANKING_SAFE = "banking_safe"
    const val MODE_INSTANT_ACCESSIBILITY = "instant_accessibility"
    private const val PACKAGE_CACHE_TTL_MS = 5 * 60 * 1000L
    @Volatile private var appPrefsMigrated: Boolean = false
    @Volatile private var cachedSecurePrefs: SharedPreferences? = null
    @Volatile private var cachedHomePackages: Set<String>? = null
    @Volatile private var cachedHomePackagesAt: Long = 0L
    @Volatile private var cachedImePackages: Set<String>? = null
    @Volatile private var cachedImePackagesAt: Long = 0L
    @Volatile private var cachedInstallerPackages: Set<String>? = null
    @Volatile private var cachedInstallerPackagesAt: Long = 0L
    private val cachedAppCategories = ConcurrentHashMap<String, String>()

    internal data class ParsedLockedApp(
        val packageName: String,
        val category: String,
        val scheduleType: String,
        val dailyLimitMs: Double,
        val weekendLimitMs: Double,
        val isLocked: Boolean,
        val usedTodayMs: Double,
        val initialUsageMs: Double,
        val lockDate: String,
        val lockExpirationTimestamp: Long
    )

    @Volatile private var cachedLockedJsonRaw: String? = null
    @Volatile private var cachedLockedAppsList: List<ParsedLockedApp> = emptyList()
    @Volatile private var cachedLockedAppsMap: Map<String, ParsedLockedApp> = emptyMap()
    private val lockedSnapshotLock = Any()

    @Volatile private var cachedCategoryLimitsRaw: String? = null
    @Volatile private var cachedCategoryLimitsMap: Map<String, Long> = emptyMap()
    private val categoryLimitsLock = Any()

    @Volatile private var cachedBankingRaw: String? = null
    @Volatile private var cachedBankingSet: Set<String> = emptySet()
    private val bankingExclusionsLock = Any()

    private val todayDateFormatter: ThreadLocal<SimpleDateFormat> = ThreadLocal.withInitial {
        SimpleDateFormat("yyyy-MM-dd", Locale.US)
    }

    fun getTodayDateString(): String {
        return (todayDateFormatter.get() ?: SimpleDateFormat("yyyy-MM-dd", Locale.US)).format(Date())
    }

    fun isDisplayInteractive(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
        return pm?.isInteractive ?: true
    }

    fun isScreenLockedOrOff(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
        val isInteractive = pm?.isInteractive ?: true
        val isKeyguardLocked = km?.isKeyguardLocked ?: false
        return !isInteractive || isKeyguardLocked
    }

    fun hasUsageStatsPermission(context: Context): Boolean {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? android.app.AppOpsManager ?: return false
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    context.packageName
                )
            }
            mode == android.app.AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    fun isSystemCriticalOrDialer(packageName: String): Boolean {
        val lower = packageName.lowercase(Locale.US)
        return lower == "com.android.settings" ||
            lower.contains("dialer") ||
            lower.contains("telecom") ||
            lower.contains("phone") ||
            lower.contains("incall") ||
            lower == "com.android.server.telecom" ||
            lower.contains("emergency")
    }

    fun getAppPrefs(context: Context): SharedPreferences {
        val prefs = context.getSharedPreferences("ReclaimPrefs", Context.MODE_PRIVATE)
        if (!appPrefsMigrated) {
            synchronized(this) {
                if (!appPrefsMigrated) {
                    val legacyPrefs = context.getSharedPreferences("TimeCellPrefs", Context.MODE_PRIVATE)
                    if (!prefs.contains("locked_apps_json") && !prefs.contains("pref_color_theme") && legacyPrefs.all.isNotEmpty()) {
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
                    appPrefsMigrated = true
                }
            }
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
                val prefs = appCtx.getSharedPreferences("ReclaimPrivatePrefs", Context.MODE_PRIVATE)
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

    fun invalidatePackageCaches() {
        cachedHomePackages = null
        cachedHomePackagesAt = 0L
        cachedImePackages = null
        cachedImePackagesAt = 0L
        cachedInstallerPackages = null
        cachedInstallerPackagesAt = 0L
        cachedAppCategories.clear()
    }

    internal fun getParsedLockedApps(context: Context): List<ParsedLockedApp> {
        val raw = getAppPrefs(context).getString(KEY_LOCKED_APPS_JSON, null)
        if (raw.isNullOrEmpty()) {
            synchronized(lockedSnapshotLock) {
                cachedLockedAppsList = emptyList()
                cachedLockedAppsMap = emptyMap()
                cachedLockedJsonRaw = null
            }
            return emptyList()
        }
        if (raw == cachedLockedJsonRaw) return cachedLockedAppsList
        synchronized(lockedSnapshotLock) {
            if (raw == cachedLockedJsonRaw) return cachedLockedAppsList
            val list = mutableListOf<ParsedLockedApp>()
            val map = HashMap<String, ParsedLockedApp>()
            try {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val pkg = item.optString("packageName")
                    if (pkg.isEmpty()) continue
                    val lockDate = item.optString("lockDate", "")
                    var lockExp = item.optLong("lockExpirationTimestamp", 0L)
                    if (lockExp <= 0L && lockDate.isNotEmpty()) {
                        val parts = lockDate.split("-")
                        if (parts.size == 3) {
                            try {
                                val cal = Calendar.getInstance().apply {
                                    set(parts[0].toInt(), parts[1].toInt() - 1, parts[2].toInt(), 0, 0, 0)
                                    set(Calendar.MILLISECOND, 0)
                                    add(Calendar.DAY_OF_YEAR, 1)
                                }
                                lockExp = cal.timeInMillis
                            } catch (_: Exception) {}
                        }
                    }
                    val parsed = ParsedLockedApp(
                        packageName = pkg,
                        category = if (item.isNull("category")) "" else item.optString("category", ""),
                        scheduleType = item.optString("scheduleType", "everyday"),
                        dailyLimitMs = item.optDouble("dailyLimitMs", 0.0),
                        weekendLimitMs = item.optDouble("weekendLimitMs", 0.0),
                        isLocked = item.optBoolean("isLocked", false),
                        usedTodayMs = item.optDouble("usedTodayMs", 0.0),
                        initialUsageMs = item.optDouble("initialUsageMs", 0.0),
                        lockDate = lockDate,
                        lockExpirationTimestamp = lockExp
                    )
                    list.add(parsed)
                    map[pkg] = parsed
                }
            } catch (_: Exception) {}
            cachedLockedAppsList = list
            cachedLockedAppsMap = map
            cachedLockedJsonRaw = raw
            return list
        }
    }

    internal fun getParsedLockedApp(context: Context, packageName: String): ParsedLockedApp? {
        getParsedLockedApps(context)
        return cachedLockedAppsMap[packageName]
    }

    fun getHomePackages(context: Context): Set<String> {
        val now = System.currentTimeMillis()
        val cached = cachedHomePackages
        if (cached != null && now >= cachedHomePackagesAt && (now - cachedHomePackagesAt) < PACKAGE_CACHE_TTL_MS) {
            return cached
        }
        val result = KNOWN_LAUNCHER_PACKAGES.toMutableSet()
        try {
            val pm = context.packageManager
            val homeIntent = Intent(Intent.ACTION_MAIN, null).apply { addCategory(Intent.CATEGORY_HOME) }
            val defaultHome = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            defaultHome.mapNotNullTo(result) { info ->
                val pkg = info.activityInfo?.packageName
                val actName = info.activityInfo?.name
                if (pkg == null || pkg == "com.android.settings" || actName == "com.android.settings.FallbackHome") {
                    null
                } else {
                    pkg
                }
            }
        } catch (_: Exception) {}
        result.remove("com.android.settings")
        val immutable = result.toSet()
        cachedHomePackages = immutable
        cachedHomePackagesAt = now
        return immutable
    }

    fun getImePackages(context: Context): Set<String> {
        val now = System.currentTimeMillis()
        val cached = cachedImePackages
        if (cached != null && now >= cachedImePackagesAt && (now - cachedImePackagesAt) < PACKAGE_CACHE_TTL_MS) {
            return cached
        }
        val resolved = try {
            val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? android.view.inputmethod.InputMethodManager
            imm?.inputMethodList?.mapNotNull { it.packageName }?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }
        cachedImePackages = resolved
        cachedImePackagesAt = now
        return resolved
    }

    fun getPackageInstallerPackages(context: Context): Set<String> {
        val now = System.currentTimeMillis()
        val cached = cachedInstallerPackages
        if (cached != null && now >= cachedInstallerPackagesAt && (now - cachedInstallerPackagesAt) < PACKAGE_CACHE_TTL_MS) {
            return cached
        }
        val result = mutableSetOf(
            "com.android.packageinstaller",
            "com.google.android.packageinstaller"
        )
        try {
            val pm = context.packageManager
            val deleteIntent = Intent(Intent.ACTION_DELETE, Uri.fromParts("package", context.packageName, null))
            pm.queryIntentActivities(deleteIntent, 0).mapNotNullTo(result) { it.activityInfo?.packageName }
        } catch (_: Exception) {}
        val immutable = result.toSet()
        cachedInstallerPackages = immutable
        cachedInstallerPackagesAt = now
        return immutable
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
        if (pkg == context.packageName || pkg == "com.reclaim.app" || pkg.startsWith("com.reclaim")) return true
        if (homePackages.contains(pkg) || imePackages.contains(pkg)) return true
        val lower = pkg.lowercase(java.util.Locale.US)
        if (lower.contains("launcher") || lower.contains("trebuchet") || lower.contains("quickstep")) {
            return true
        }
        return isIgnoredSystemPackage(pkg, imePackages)
    }

    private val VALID_CATEGORIES = setOf("SOCIAL", "GAMES", "MEDIA", "BROWSERS", "TOOLS")

    private val SOCIAL_EXACT_PACKAGES = setOf(
        "com.ss.android.ugc.trill",
        "com.zhiliaoapp.musically",
        "com.zhiliaoapp.musically.go",
        "com.ss.android.ugc.aweme",
        "com.snapchat.android",
        "com.instagram.barcelona",
        "com.discord",
        "com.x.android",
        "com.bereal.ft",
        "xyz.blueskyweb.app",
        "org.thoughtcrime.securesms",
        "com.viber.voip",
        "jp.naver.line.android",
        "com.tencent.mm",
        "com.tumblr",
        "com.quora.android",
        "com.tinder",
        "com.bumble.app",
        "co.hinge.app",
        "com.kakao.talk",
        "org.joinmastodon.android",
        "com.vkontakte.android",
        "com.imo.android.imoim",
        "com.sina.weibo",
        "com.zhihu.android",
        "com.badoo.mobile",
        "com.grindrapp.android"
    )

    private val MEDIA_EXACT_PACKAGES = setOf(
        "com.disney.disneyplus",
        "com.wbd.stream",
        "com.hbo.hbonow",
        "com.hulu.plus",
        "com.soundcloud.android",
        "deezer.android.app",
        "com.aspiro.tidal",
        "com.pandora.android",
        "com.shazam.android",
        "com.apple.android.music",
        "com.amazon.avod.thirdpartyclient",
        "com.plexapp.android",
        "org.xbmc.kodi",
        "com.crunchyroll.crunchyroid",
        "tv.danmaku.bili",
        "com.dailymotion.dailymotion",
        "com.vimeo.android.videoapp",
        "com.audible.application",
        "com.amazon.kindle",
        "com.peacocktv.peacockandroid",
        "com.tubitv",
        "tv.pluto.android",
        "com.jiocinema.app",
        "com.sonyliv",
        "com.zee5.international",
        "au.com.shiftyjelly.pocketcasts",
        "com.google.android.apps.podcasts",
        "com.bandcamp.android",
        "com.bambuna.podcastaddict"
    )

    private val BROWSER_EXACT_PACKAGES = setOf(
        "com.microsoft.emmx",
        "org.mozilla.fenix",
        "org.mozilla.focus",
        "com.ucmobile.intl",
        "com.ecosia.android",
        "org.torproject.torbrowser",
        "com.kiwibrowser.browser",
        "com.vivaldi.browser",
        "com.yandex.browser",
        "com.sec.android.app.sbrowser",
        "com.transsion.phoenix",
        "com.naver.whale",
        "org.cromite.cromite",
        "com.cloudmosa.puffinfree"
    )

    private val GAME_PACKAGE_PREFIXES = listOf(
        "com.supercell.",
        "com.tencent.ig",
        "com.pubg.",
        "com.activision.",
        "com.dts.freefire",
        "com.mojang.",
        "com.roblox.",
        "com.king.",
        "com.kiloo.",
        "com.mihoyo.",
        "com.hoyoverse.",
        "com.riotgames.",
        "com.mobile.legends",
        "com.nianticlabs.",
        "com.miniclip.",
        "com.ea.gp.",
        "com.innersloth.",
        "com.chess",
        "com.outfit7.",
        "com.zynga.",
        "com.playrix.",
        "com.rovio.",
        "com.gameloft."
    )

    internal fun inferAppCategoryFromPackage(packageName: String, existingCategory: String? = null): String? {
        val upper = existingCategory?.trim()?.uppercase(java.util.Locale.US) ?: ""
        if (upper in VALID_CATEGORIES) {
            return upper
        }
        val lower = packageName.lowercase(java.util.Locale.US)
        if (lower in SOCIAL_EXACT_PACKAGES ||
            lower.contains("whatsapp") || lower.contains("instagram") || lower.contains("twitter") ||
            lower.contains("facebook") || lower.contains("snapchat") || lower.contains("tiktok") ||
            lower.contains("telegram") || lower.contains("reddit") || lower.contains("discord") ||
            lower.contains("threads") || lower.contains("linkedin") || lower.contains("pinterest") ||
            lower.contains("messenger") || lower.contains("musically") || lower.contains("ugc.trill")) {
            return "SOCIAL"
        }
        if (lower in MEDIA_EXACT_PACKAGES ||
            lower.contains("youtube") || lower.contains("netflix") || lower.contains("spotify") ||
            lower.contains("primevideo") || lower.contains("hotstar") || lower.contains("twitch") ||
            lower.contains("vlc") || lower.contains("music") || lower.contains("video") ||
            lower.contains("player") || lower.contains("mxtech")) {
            return "MEDIA"
        }
        if (lower in BROWSER_EXACT_PACKAGES ||
            lower.contains("chrome") || lower.contains("firefox") || lower.contains("browser") ||
            lower.contains("opera") || lower.contains("brave") || lower.contains("duckduckgo") ||
            lower.endsWith(".edge") || lower.contains(".edge.")) {
            return "BROWSERS"
        }
        if (lower.contains("game") || GAME_PACKAGE_PREFIXES.any { lower.startsWith(it) }) {
            return "GAMES"
        }
        return null
    }

    fun inferAppCategory(context: Context, packageName: String, existingCategory: String? = null): String {
        inferAppCategoryFromPackage(packageName, existingCategory)?.let { return it }
        cachedAppCategories[packageName]?.let { return it }
        val resolved = try {
            val appInfo = context.packageManager.getApplicationInfo(packageName, 0)
            var foundCat: String? = null
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                foundCat = when (appInfo.category) {
                    android.content.pm.ApplicationInfo.CATEGORY_GAME -> "GAMES"
                    android.content.pm.ApplicationInfo.CATEGORY_SOCIAL -> "SOCIAL"
                    android.content.pm.ApplicationInfo.CATEGORY_VIDEO,
                    android.content.pm.ApplicationInfo.CATEGORY_AUDIO -> "MEDIA"
                    else -> null
                }
            }
            @Suppress("DEPRECATION")
            if (foundCat == null && (appInfo.flags and android.content.pm.ApplicationInfo.FLAG_IS_GAME) != 0) {
                foundCat = "GAMES"
            }
            foundCat ?: "TOOLS"
        } catch (_: Exception) {
            "TOOLS"
        }
        cachedAppCategories[packageName] = resolved
        return resolved
    }

    fun getPackageCategory(context: Context, packageName: String): String {
        val overrideCat = getParsedLockedApp(context, packageName)?.category
        return inferAppCategory(context, packageName, overrideCat)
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

            var needsReset = lastResetDate != null && todayStr > lastResetDate
            if (!needsReset) {
                val entries = getParsedLockedApps(context)
                val dateNotRolledBack = lastResetDate == null || todayStr >= lastResetDate
                for (entry in entries) {
                    if ((dateNotRolledBack && entry.lockDate.isNotEmpty() && todayStr > entry.lockDate) ||
                        (dateNotRolledBack && entry.lockExpirationTimestamp in 1..now)
                    ) {
                        needsReset = true
                        break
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
            val appPrefs = getAppPrefs(context)
            val lastResetDate = appPrefs.getString(KEY_LAST_RESET_DATE, null)
            val dateNotRolledBack = lastResetDate == null || todayStr >= lastResetDate
            val incoming = JSONArray(jsonString)
            val canonical = JSONArray()
            val retained = linkedMapOf<String, org.json.JSONObject>()
            val previous = JSONArray(appPrefs.getString("locked_apps_json", "[]") ?: "[]")
            for (i in 0 until incoming.length()) {
                val item = incoming.optJSONObject(i) ?: continue
                val pkg = item.optString("packageName")
                if (pkg.isNotEmpty()) {
                    val existingDate = item.optString("lockDate", "")
                    val existingExp = item.optLong("lockExpirationTimestamp", 0L)
                    val isStaleYesterday = dateNotRolledBack && (
                        (existingDate.isNotEmpty() && existingDate < todayStr) ||
                            (existingExp in 1L..now)
                        )
                    if (isStaleYesterday) {
                        item.put("isLocked", false)
                        item.put("usedTodayMs", 0.0)
                        item.put("initialUsageMs", 0.0)
                        item.put("lockExpirationTimestamp", 0L)
                        item.remove("lockedAtTimestamp")
                    }
                    if (existingDate.isEmpty() || existingDate != todayStr) {
                        item.put("lockDate", todayStr)
                    }
                    item.put("category", inferAppCategory(context, pkg, if (item.isNull("category")) "" else item.optString("category", "")))
                    retained[pkg] = item
                }
            }
            for (i in 0 until previous.length()) {
                val item = previous.optJSONObject(i) ?: continue
                if (isPersistedDailyLockActive(item)) {
                    val pkg = item.optString("packageName")
                    val updated = retained[pkg]
                    if (updated != null) {
                        // Preserve lock state without throwing away metadata/category/icon/schedule updates
                        updated.put("isLocked", true)
                        updated.put("lockDate", todayStr)
                        updated.put("usedTodayMs", Math.max(item.optDouble("usedTodayMs", 0.0), updated.optDouble("usedTodayMs", 0.0)))
                        val prevExp = item.optLong("lockExpirationTimestamp", 0L)
                        if (prevExp > 0L) {
                            updated.put("lockExpirationTimestamp", prevExp)
                        }
                        if (updated.optLong("lockedAtTimestamp", 0L) <= 0L && item.optLong("lockedAtTimestamp", 0L) > 0L) {
                            updated.put("lockedAtTimestamp", item.optLong("lockedAtTimestamp", 0L))
                        }
                        retained[pkg] = updated
                    } else {
                        item.put("isLocked", true)
                        item.put("lockDate", todayStr)
                        item.put("category", inferAppCategory(context, pkg, if (item.isNull("category")) "" else item.optString("category", "")))
                        retained[pkg] = item
                    }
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
                        val rawInitial = item.optDouble("initialUsageMs", 0.0)
                        val liveElapsed = if (effectiveLimitMs > 0 && pkg.isNotEmpty()) {
                            try {
                                val liveUsage = getTodayPackageUsage(context, pkg).toDouble()
                                val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
                                Math.max(0.0, liveUsage - effectiveInitial)
                            } catch (_: Exception) {
                                0.0
                            }
                        } else {
                            0.0
                        }
                        val currentElapsed = Math.max(0.0, Math.max(usedTodayMs, liveElapsed))
                        if (pkg.isNotEmpty() && (isLocked || (effectiveLimitMs > 0 && currentElapsed >= effectiveLimitMs))) {
                            blockedSet.add(pkg)
                            if (effectiveLimitMs > 0 && currentElapsed >= effectiveLimitMs) {
                                item.put("isLocked", true)
                                item.put("usedTodayMs", currentElapsed)
                                if (itemExpiration <= 0L) item.put("lockExpirationTimestamp", nextMidnight)
                            }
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

            val reclaimPrefs = getAppPrefs(context)
            reclaimPrefs.edit().putString("locked_apps_json", canonicalJson).apply()

            ReclaimAccessibilityService.lockedPackages.apply {
                addAll(blockedSet)
                retainAll(blockedSet)
            }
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
        val entry = getParsedLockedApp(context, packageName) ?: return false
        val now = System.currentTimeMillis()
        val exp = entry.lockExpirationTimestamp
        val persistedActive = (exp <= 0L || now < exp) && (
            entry.isLocked ||
                (isScheduleActiveToday(entry.scheduleType) &&
                    getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs) > 0 &&
                    entry.usedTodayMs >= getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs))
            )
        if (persistedActive) return true
        if (!isScheduleActiveToday(entry.scheduleType)) return false
        val limit = getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs)
        if (limit <= 0) return false
        val liveUsage = try {
            getTodayPackageUsage(context, packageName).toDouble()
        } catch (_: Exception) {
            0.0
        }
        val effectiveInitial = if (liveUsage >= entry.initialUsageMs) entry.initialUsageMs else 0.0
        val elapsed = Math.max(0.0, liveUsage - effectiveInitial)
        return elapsed >= limit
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
            val intent = Intent(context, MidnightResetReceiver::class.java).apply {
                action = ACTION_MIDNIGHT_RESET
            }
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
                val intent = Intent(context, MidnightResetReceiver::class.java).apply {
                    action = ACTION_MIDNIGHT_RESET
                }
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
     * Returns the count of apps that were locked prior to the reset and persists pending metadata
     * so MidnightResetReceiver still delivers the reset notice if MainApplication ran first.
     */
    @Synchronized
    fun resetMidnightLocks(context: Context): Int {
        var lockedBeforeResetCount = 0
        try {
            val prefs = getPreferences(context)
            val reclaimPrefs = getAppPrefs(context)
            val todayStr = getTodayDateString()
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
                ?: reclaimPrefs.getString("locked_apps_json", null)
            var updatedJsonString: String? = null
            if (jsonString != null) {
                val jsonArray = JSONArray(jsonString)
                val updatedArray = JSONArray()
                for (i in 0 until jsonArray.length()) {
                    val item = jsonArray.optJSONObject(i)
                    if (item != null) {
                        val wasLocked = item.optBoolean("isLocked", false) || isPersistedDailyLockActive(item)
                        if (wasLocked) {
                            lockedBeforeResetCount++
                        }
                        item.put("isLocked", false)
                        item.put("usedTodayMs", 0.0)
                        item.put("initialUsageMs", 0.0)
                        item.put("lockExpirationTimestamp", 0L)
                        item.put("lockDate", todayStr)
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

            val bEditor = reclaimPrefs.edit()
            val allEntries = reclaimPrefs.all
            for ((key, value) in allEntries) {
                if (key.startsWith("category_locked_until_")) {
                    if ((value as? Long ?: 0L) > 0L) {
                        lockedBeforeResetCount++
                    }
                    bEditor.remove(key)
                }
            }
            if (updatedJsonString != null) {
                bEditor.putString("locked_apps_json", updatedJsonString)
            }
            bEditor.putString(KEY_LAST_RESET_DATE, todayStr)
            bEditor.putString(KEY_PENDING_MIDNIGHT_RESET_DATE, todayStr)
            bEditor.putInt(KEY_PENDING_MIDNIGHT_RESET_COUNT, lockedBeforeResetCount)
            bEditor.apply()

            ReclaimAccessibilityService.lockedPackages.clear()
            ReclaimAccessibilityService.instance?.resetDailyUsage()
            AppMonitorService.handleMidnightReset()
            android.os.Handler(android.os.Looper.getMainLooper()).post {
                BlockOverlayActivity.dismissActive()
            }
            ReclaimNotificationManager.resetDailyWarnings()
            Log.d(TAG, "Midnight reset successfully completed: lock flags cleared ($lockedBeforeResetCount locked apps unlocked).")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to reset midnight locks", e)
        }
        return lockedBeforeResetCount
    }

    fun consumePendingMidnightResetCount(context: Context): Int {
        return try {
            val prefs = getAppPrefs(context)
            val date = prefs.getString(KEY_PENDING_MIDNIGHT_RESET_DATE, null)
            val count = prefs.getInt(KEY_PENDING_MIDNIGHT_RESET_COUNT, 0)
            prefs.edit()
                .remove(KEY_PENDING_MIDNIGHT_RESET_DATE)
                .remove(KEY_PENDING_MIDNIGHT_RESET_COUNT)
                .apply()
            if (date == getTodayDateString() && count > 0) count else 0
        } catch (_: Exception) {
            0
        }
    }

    fun hasActiveLocksFast(context: Context): Boolean {
        return try {
            ensureDailyResetIfNeeded(context)
            if (isFocusSessionActive(context)) return true
            val now = System.currentTimeMillis()
            val reclaimPrefs = getAppPrefs(context)
            for (cat in VALID_CATEGORIES) {
                if (reclaimPrefs.getLong("category_locked_until_$cat", 0L) > now) return true
            }
            val prefs = getPreferences(context)
            val expiration = prefs.getLong(KEY_LOCK_EXPIRATION, 0L)
            if (expiration > 0L && now < expiration && prefs.getBoolean(KEY_HAS_ACTIVE_LOCKS, false)) {
                return true
            }
            for (entry in getParsedLockedApps(context)) {
                if (entry.lockExpirationTimestamp > 0L && now >= entry.lockExpirationTimestamp) continue
                if (!isScheduleActiveToday(entry.scheduleType)) continue
                val effectiveLimitMs = getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs)
                if (entry.isLocked || (effectiveLimitMs > 0 && entry.usedTodayMs >= effectiveLimitMs)) {
                    return true
                }
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Checks if there are active locks that have NOT yet expired at midnight.
     */
    fun hasActiveLocks(context: Context): Boolean {
        return try {
            ensureDailyResetIfNeeded(context)
            if (isFocusSessionActive(context)) return true
            val now = System.currentTimeMillis()
            val reclaimPrefs = getAppPrefs(context)
            for (cat in VALID_CATEGORIES) {
                if (reclaimPrefs.getLong("category_locked_until_$cat", 0L) > now) {
                    return true
                }
            }
            val prefs = getPreferences(context)
            val expiration = prefs.getLong(KEY_LOCK_EXPIRATION, 0L)

            if (expiration > 0 && now >= expiration) {
                Log.d(TAG, "Midnight passed (now=$now >= expiration=$expiration). Clearing active locks.")
                resetMidnightLocks(context)
                return false
            }

            val entries = getParsedLockedApps(context)
            for (entry in entries) {
                val itemExpiration = entry.lockExpirationTimestamp
                if (itemExpiration > 0L && now >= itemExpiration) {
                    continue
                }
                if (!isScheduleActiveToday(entry.scheduleType)) {
                    continue
                }
                var usedTodayMs = entry.usedTodayMs
                val effectiveLimitMs = getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs)
                if (effectiveLimitMs > 0) {
                    val liveUsage = getTodayPackageUsage(context, entry.packageName).toDouble()
                    val effectiveInitial = if (liveUsage >= entry.initialUsageMs) entry.initialUsageMs else 0.0
                    val liveElapsed = Math.max(0.0, liveUsage - effectiveInitial)
                    if (liveElapsed > usedTodayMs) {
                        usedTodayMs = liveElapsed
                    }
                }
                if (entry.isLocked || (effectiveLimitMs > 0 && Math.max(0.0, usedTodayMs) >= effectiveLimitMs)) {
                    return true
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
    fun getTodayUsageEventsMap(
        context: Context,
        maxAgeMs: Long = 2500L
    ): Pair<Map<String, Long>, Map<String, Int>> {
        val start = Calendar.getInstance(TimeZone.getDefault()).apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val now = System.currentTimeMillis()
        val cached = cachedUsage
        if (cached != null && cachedUsageDate == start && now >= cachedUsageAt && now - cachedUsageAt < maxAgeMs) return cached
        return getUsageEventsMap(context, start, now).also {
            cachedUsage = it
            cachedUsageAt = now
            cachedUsageDate = start
        }
    }

    internal data class UsageEventRecord(
        val eventType: Int,
        val timeStamp: Long,
        val packageName: String?,
        val className: String?,
        val instanceId: Int = 0
    )

    internal const val EVENT_ACTIVITY_RESUMED = 1
    internal const val EVENT_ACTIVITY_PAUSED = 2
    internal const val EVENT_SCREEN_INTERACTIVE = 15
    internal const val EVENT_SCREEN_NON_INTERACTIVE = 16
    internal const val EVENT_KEYGUARD_SHOWN = 17
    internal const val EVENT_KEYGUARD_HIDDEN = 18
    internal const val EVENT_ACTIVITY_STOPPED = 23
    internal const val EVENT_ACTIVITY_DESTROYED = 24
    internal const val EVENT_DEVICE_SHUTDOWN = 26
    internal const val EVENT_DEVICE_STARTUP = 27

    internal fun computeUsageEventsMap(
        events: Iterable<UsageEventRecord>,
        rangeStart: Long,
        rangeEnd: Long,
        homePackages: Set<String>,
        imePackages: Set<String>,
        useInstanceId: Boolean = true,
        liveInteractive: Boolean = true
    ): Pair<Map<String, Long>, Map<String, Int>> {
        val usageMap = mutableMapOf<String, Long>()
        val openCountMap = mutableMapOf<String, Int>()
        val todayMidnight = rangeStart
        val endTime = rangeEnd

        fun addDuration(pkg: String, start: Long, end: Long) {
            val effectiveStart = Math.max(start, todayMidnight)
            val effectiveEnd = Math.min(Math.max(end, todayMidnight), endTime)
            val duration = effectiveEnd - effectiveStart
            if (duration > 0) {
                usageMap[pkg] = (usageMap[pkg] ?: 0L) + duration
            }
        }

        // API 30+: pkg -> Set<"$cls#$instanceId">
        val activeInstances = mutableMapOf<String, MutableSet<String>>()
        // Pre-API 30: pkg -> Map<cls, refcount>
        val legacyActiveCounts = mutableMapOf<String, MutableMap<String, Int>>()
        val countingStart = mutableMapOf<String, Long>()

        var isScreenInteractive = true
        var isKeyguardActive = false
        val lastClosedTimeMap = mutableMapOf<String, Long>()
        val lastOpenTimeMap = mutableMapOf<String, Long>()

        fun hasActiveInstances(pkg: String): Boolean {
            return if (useInstanceId) {
                activeInstances[pkg]?.isNotEmpty() == true
            } else {
                legacyActiveCounts[pkg]?.isNotEmpty() == true
            }
        }

        fun getActivePackages(): Set<String> {
            return if (useInstanceId) activeInstances.keys else legacyActiveCounts.keys
        }

        fun clearAllActiveInstances() {
            activeInstances.clear()
            legacyActiveCounts.clear()
        }

        fun startClockIfNeeded(pkg: String, time: Long) {
            if (countingStart.containsKey(pkg)) return
            countingStart[pkg] = time
            val lastClosedTime = lastClosedTimeMap[pkg] ?: 0L
            val isSamePkgReopen = lastClosedTime > 0L && (time - lastClosedTime) < 2000L
            val isRapidDuplicate = (time - (lastOpenTimeMap[pkg] ?: 0L)) < 2000L
            if (!isSamePkgReopen && !isRapidDuplicate && time >= todayMidnight && !homePackages.contains(pkg)) {
                openCountMap[pkg] = (openCountMap[pkg] ?: 0) + 1
                lastOpenTimeMap[pkg] = time
            }
        }

        fun flushAllClocks(time: Long) {
            for ((pkg, start) in countingStart) {
                if (start > 0L) {
                    addDuration(pkg, start, time)
                    lastClosedTimeMap[pkg] = time
                }
            }
            countingStart.clear()
        }

        fun resumeAllActiveClocks(time: Long) {
            if (!isScreenInteractive || isKeyguardActive) return
            for (pkg in getActivePackages()) {
                startClockIfNeeded(pkg, time)
            }
        }

        for (ev in events) {
            val type = ev.eventType
            val time = ev.timeStamp
            val pkg = ev.packageName
            val cls = ev.className ?: ""

            when (type) {
                EVENT_SCREEN_NON_INTERACTIVE,
                EVENT_DEVICE_SHUTDOWN -> {
                    flushAllClocks(time)
                    clearAllActiveInstances()
                    isScreenInteractive = false
                    if (type == EVENT_DEVICE_SHUTDOWN) {
                        isKeyguardActive = true
                    }
                }

                EVENT_KEYGUARD_SHOWN -> {
                    flushAllClocks(time)
                    isKeyguardActive = true
                }

                EVENT_DEVICE_STARTUP -> {
                    countingStart.clear()
                    clearAllActiveInstances()
                    isScreenInteractive = true
                    isKeyguardActive = false
                }

                EVENT_SCREEN_INTERACTIVE -> {
                    isScreenInteractive = true
                    resumeAllActiveClocks(time)
                }

                EVENT_KEYGUARD_HIDDEN -> {
                    isKeyguardActive = false
                    resumeAllActiveClocks(time)
                }

                EVENT_ACTIVITY_PAUSED,
                EVENT_ACTIVITY_STOPPED,
                EVENT_ACTIVITY_DESTROYED -> {
                    if (pkg == null) continue
                    if (useInstanceId) {
                        val set = activeInstances[pkg] ?: continue
                        val key = "$cls#${ev.instanceId}"
                        if (cls.isNotEmpty() || ev.instanceId != 0) {
                            val removed = set.remove(key)
                            if (!removed && ev.instanceId == 0 && cls.isNotEmpty()) {
                                set.removeAll { it.startsWith("$cls#") }
                            }
                        } else {
                            set.clear()
                        }
                        if (set.isEmpty()) {
                            activeInstances.remove(pkg)
                        }
                    } else {
                        if (type != EVENT_ACTIVITY_PAUSED) continue
                        val counts = legacyActiveCounts[pkg] ?: continue
                        if (cls.isNotEmpty()) {
                            val next = (counts[cls] ?: 0) - 1
                            if (next <= 0) counts.remove(cls) else counts[cls] = next
                        } else {
                            counts.clear()
                        }
                        if (counts.isEmpty()) {
                            legacyActiveCounts.remove(pkg)
                        }
                    }
                    if (!hasActiveInstances(pkg)) {
                        val start = countingStart.remove(pkg)
                        if (start != null && start > 0L) {
                            addDuration(pkg, start, time)
                            lastClosedTimeMap[pkg] = time
                        }
                    }
                }

                EVENT_ACTIVITY_RESUMED -> {
                    if (pkg == null) continue
                    if (isIgnoredSystemPackage(pkg, imePackages)) {
                        // Do NOT close other packages when system dialogs/overlays/IMEs resume
                        continue
                    }
                    if (useInstanceId) {
                        activeInstances.getOrPut(pkg) { mutableSetOf() }.add("$cls#${ev.instanceId}")
                    } else {
                        val counts = legacyActiveCounts.getOrPut(pkg) { mutableMapOf() }
                        counts[cls] = (counts[cls] ?: 0) + 1
                    }
                    if (isScreenInteractive && !isKeyguardActive) {
                        startClockIfNeeded(pkg, time)
                    }
                }
            }
        }

        // Close trailing open sessions up to endTime ONLY if interactive and unlocked
        if (isScreenInteractive && !isKeyguardActive && liveInteractive) {
            for ((pkg, start) in countingStart) {
                if (start > 0L) {
                    addDuration(pkg, start, endTime)
                }
            }
        }

        return Pair(usageMap, openCountMap)
    }

    private val getInstanceIdMethod: java.lang.reflect.Method? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                UsageEvents.Event::class.java.getMethod("getInstanceId")
            } catch (_: Throwable) {
                null
            }
        } else {
            null
        }
    }

    fun getUsageEventsMap(context: Context, rangeStart: Long, rangeEnd: Long): Pair<Map<String, Long>, Map<String, Int>> {
        val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: throw IllegalStateException("Usage tracking is unavailable")

        val queryStart = rangeStart - (24 * 3600 * 1000L)
        val endTime = rangeEnd
        val homePackages = getHomePackages(context)
        val imePackages = getImePackages(context)
        val instanceMethod = getInstanceIdMethod
        val useInstanceId = instanceMethod != null

        val isLiveQuery = endTime >= System.currentTimeMillis() - 5000L
        val liveInteractive = if (isLiveQuery) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
            val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
            (pm?.isInteractive ?: true) && !(km?.isKeyguardLocked ?: false)
        } else {
            true
        }

        return try {
            val events = usageStatsManager.queryEvents(queryStart, endTime)
                ?: throw IllegalStateException("Usage tracking is unavailable")
            val event = UsageEvents.Event()
            val eventIterable = Iterable {
                object : Iterator<UsageEventRecord> {
                    override fun hasNext(): Boolean = events.hasNextEvent()
                    override fun next(): UsageEventRecord {
                        events.getNextEvent(event)
                        val instanceId = if (instanceMethod != null) {
                            try {
                                (instanceMethod.invoke(event) as? Int) ?: 0
                            } catch (_: Throwable) {
                                0
                            }
                        } else {
                            0
                        }
                        return UsageEventRecord(
                            eventType = event.eventType,
                            timeStamp = event.timeStamp,
                            packageName = event.packageName,
                            className = event.className,
                            instanceId = instanceId
                        )
                    }
                }
            }
            computeUsageEventsMap(
                events = eventIterable,
                rangeStart = rangeStart,
                rangeEnd = endTime,
                homePackages = homePackages,
                imePackages = imePackages,
                useInstanceId = useInstanceId,
                liveInteractive = liveInteractive
            )
        } catch (e: Exception) {
            Log.e(TAG, "Error reading foreground usage events", e)
            throw e
        }
    }

    fun getTodayPackageUsage(context: Context, packageName: String, maxAgeMs: Long = 750L): Long {
        val (usageMap, _) = getTodayUsageEventsMap(context, maxAgeMs)
        return usageMap[packageName] ?: 0L
    }

    internal class ForegroundCursorState {
        val activeInstances = mutableMapOf<String, MutableSet<String>>()
        val legacyActiveCounts = mutableMapOf<String, MutableMap<String, Int>>()
        val activeOrder = linkedMapOf<String, Long>()
        val activeClassNames = mutableMapOf<String, String>()
        var lastEventTimestamp: Long = 0L
        var lastSeenAtTimestamp = mutableSetOf<UsageEventRecord>()

        fun reset() {
            activeInstances.clear()
            legacyActiveCounts.clear()
            activeOrder.clear()
            activeClassNames.clear()
            lastEventTimestamp = 0L
            lastSeenAtTimestamp.clear()
        }

        fun hasActive(pkg: String, useInstanceId: Boolean): Boolean {
            return if (useInstanceId) {
                activeInstances[pkg]?.isNotEmpty() == true
            } else {
                legacyActiveCounts[pkg]?.isNotEmpty() == true
            }
        }
    }

    private val foregroundLock = Any()
    private val sharedForegroundCursor = ForegroundCursorState()

    fun resetForegroundCursor() {
        synchronized(foregroundLock) {
            sharedForegroundCursor.reset()
        }
    }

    internal fun applyForegroundEvents(
        state: ForegroundCursorState,
        events: Iterable<UsageEventRecord>,
        imePackages: Set<String>,
        useInstanceId: Boolean = true
    ): String? {
        for (ev in events) {
            if (ev.timeStamp < state.lastEventTimestamp) {
                continue
            }
            if (ev.timeStamp == state.lastEventTimestamp && state.lastEventTimestamp > 0L) {
                if (!state.lastSeenAtTimestamp.add(ev)) {
                    continue
                }
            } else if (ev.timeStamp > state.lastEventTimestamp) {
                state.lastEventTimestamp = ev.timeStamp
                state.lastSeenAtTimestamp.clear()
                state.lastSeenAtTimestamp.add(ev)
            }

            val type = ev.eventType
            val pkg = ev.packageName
            val cls = ev.className ?: ""

            when (type) {
                EVENT_DEVICE_SHUTDOWN -> {
                    state.activeInstances.clear()
                    state.legacyActiveCounts.clear()
                    state.activeOrder.clear()
                    state.activeClassNames.clear()
                }

                EVENT_ACTIVITY_PAUSED,
                EVENT_ACTIVITY_STOPPED,
                EVENT_ACTIVITY_DESTROYED -> {
                    if (pkg.isNullOrEmpty()) continue
                    if (useInstanceId) {
                        val set = state.activeInstances[pkg] ?: continue
                        val key = "$cls#${ev.instanceId}"
                        if (cls.isNotEmpty() || ev.instanceId != 0) {
                            val removed = set.remove(key)
                            if (!removed && ev.instanceId == 0 && cls.isNotEmpty()) {
                                set.removeAll { it.startsWith("$cls#") }
                            }
                        } else {
                            set.clear()
                        }
                        if (set.isEmpty()) {
                            state.activeInstances.remove(pkg)
                        }
                    } else {
                        if (type != EVENT_ACTIVITY_PAUSED) continue
                        val counts = state.legacyActiveCounts[pkg] ?: continue
                        if (cls.isNotEmpty()) {
                            val next = (counts[cls] ?: 0) - 1
                            if (next <= 0) counts.remove(cls) else counts[cls] = next
                        } else {
                            counts.clear()
                        }
                        if (counts.isEmpty()) {
                            state.legacyActiveCounts.remove(pkg)
                        }
                    }
                    if (!state.hasActive(pkg, useInstanceId)) {
                        state.activeOrder.remove(pkg)
                        state.activeClassNames.remove(pkg)
                    }
                }

                EVENT_ACTIVITY_RESUMED -> {
                    if (pkg.isNullOrEmpty()) continue
                    val isRecentsClass = cls.contains("recents", ignoreCase = true) ||
                        cls.contains("overview", ignoreCase = true)
                    if (!isRecentsClass && isIgnoredSystemPackage(pkg, imePackages)) {
                        continue
                    }
                    if (useInstanceId) {
                        state.activeInstances.getOrPut(pkg) { mutableSetOf() }.add("$cls#${ev.instanceId}")
                    } else {
                        val counts = state.legacyActiveCounts.getOrPut(pkg) { mutableMapOf() }
                        counts[cls] = (counts[cls] ?: 0) + 1
                    }
                    state.activeOrder.remove(pkg)
                    state.activeOrder[pkg] = ev.timeStamp
                    if (cls.isNotEmpty()) {
                        state.activeClassNames[pkg] = cls
                    }
                }
            }
        }
        return state.activeOrder.keys.lastOrNull()
    }

    internal fun resolveActiveForegroundPackage(
        events: Iterable<UsageEventRecord>,
        homePackages: Set<String>,
        imePackages: Set<String>,
        isInteractive: Boolean,
        isKeyguardLocked: Boolean,
        useInstanceId: Boolean = true
    ): String? {
        if (!isInteractive || isKeyguardLocked) return null
        val state = ForegroundCursorState()
        return applyForegroundEvents(state, events, imePackages, useInstanceId)
    }

    private fun buildUsageEventIterable(
        events: UsageEvents,
        instanceMethod: java.lang.reflect.Method?
    ): Iterable<UsageEventRecord> {
        val event = UsageEvents.Event()
        return Iterable {
            object : Iterator<UsageEventRecord> {
                override fun hasNext(): Boolean = events.hasNextEvent()
                override fun next(): UsageEventRecord {
                    events.getNextEvent(event)
                    val instanceId = if (instanceMethod != null) {
                        try {
                            (instanceMethod.invoke(event) as? Int) ?: 0
                        } catch (_: Throwable) {
                            0
                        }
                    } else {
                        0
                    }
                    return UsageEventRecord(
                        eventType = event.eventType,
                        timeStamp = event.timeStamp,
                        packageName = event.packageName,
                        className = event.className,
                        instanceId = instanceId
                    )
                }
            }
        }
    }

    fun getActiveForegroundPackagesIncremental(
        context: Context,
        seedLookbackMs: Long = 4 * 3600_000L
    ): List<String> {
        return try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
            val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
            val isInteractive = pm?.isInteractive ?: true
            val isKeyguardLocked = km?.isKeyguardLocked ?: false
            if (!isInteractive || isKeyguardLocked) return emptyList()

            val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
                ?: return emptyList()
            val now = System.currentTimeMillis()
            val instanceMethod = getInstanceIdMethod
            val useInstanceId = instanceMethod != null
            val imePackages = getImePackages(context)

            synchronized(foregroundLock) {
                if (sharedForegroundCursor.lastEventTimestamp > now + 5000L) {
                    sharedForegroundCursor.reset()
                }
                val queryStart = if (sharedForegroundCursor.lastEventTimestamp > 0L) {
                    Math.max(0L, sharedForegroundCursor.lastEventTimestamp - 1000L)
                } else {
                    Math.max(0L, now - seedLookbackMs)
                }
                if (queryStart >= now) {
                    return sharedForegroundCursor.activeOrder.keys.toList().asReversed()
                }
                val events = usageStatsManager.queryEvents(queryStart, now)
                    ?: return sharedForegroundCursor.activeOrder.keys.toList().asReversed()
                val iterable = buildUsageEventIterable(events, instanceMethod)
                applyForegroundEvents(sharedForegroundCursor, iterable, imePackages, useInstanceId)
                if (sharedForegroundCursor.lastEventTimestamp == 0L) {
                    sharedForegroundCursor.lastEventTimestamp = Math.max(0L, now - 1000L)
                }
                sharedForegroundCursor.activeOrder.keys.toList().asReversed()
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun getLatestActiveForegroundPackageIncremental(
        context: Context,
        seedLookbackMs: Long = 4 * 3600_000L
    ): String? {
        return getActiveForegroundPackagesIncremental(context, seedLookbackMs).firstOrNull()
    }

    fun getActiveForegroundClassName(packageName: String): String? {
        return synchronized(foregroundLock) {
            sharedForegroundCursor.activeClassNames[packageName]
        }
    }

    /**
     * Locks a package immediately by updating SharedPreferences and in-memory set.
     */
    @Synchronized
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

            val reclaimPrefs = getAppPrefs(context)
            reclaimPrefs.edit().putString("locked_apps_json", updated.toString()).apply()

            ReclaimAccessibilityService.lockedPackages.add(packageName)
            Log.d(TAG, "Marked package as locked: $packageName")
        } catch (e: Exception) {
            Log.e(TAG, "Error marking package locked", e)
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

    internal fun parseCategoryLimitsJson(jsonString: String): Map<String, Long> {
        val result = mutableMapOf<String, Long>()
        val obj = org.json.JSONObject(jsonString)
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            result[k.trim().uppercase(java.util.Locale.US)] = obj.optLong(k, 0L)
        }
        return result
    }

    internal fun shouldClearCategoryLock(newCapMs: Long, currentUsageMs: Long): Boolean {
        return newCapMs <= 0L || newCapMs > currentUsageMs
    }

    @Synchronized
    fun saveCategoryLimits(context: Context, jsonString: String) {
        try {
            val prefs = getAppPrefs(context)
            val existingLimits = getCategoryLimits(context)
            val parsedLimits = try {
                parseCategoryLimitsJson(jsonString)
            } catch (_: Exception) {
                emptyMap()
            }
            val now = System.currentTimeMillis()
            val finalLimits = parsedLimits.toMutableMap()
            val allCats = existingLimits.keys + parsedLimits.keys
            for (cat in allCats) {
                val existingCap = existingLimits[cat] ?: 0L
                if (existingCap <= 0L) continue
                val lockUntil = prefs.getLong("category_locked_until_$cat", 0L)
                val isLockedUntilMidnight = lockUntil > now
                val isLiveExhausted = try {
                    getCategoryTotalUsage(context, cat) >= existingCap
                } catch (_: Exception) {
                    false
                }
                if (isLockedUntilMidnight || isLiveExhausted) {
                    // Enforce immutable category lock until 12:00 AM
                    finalLimits[cat] = existingCap
                }
            }
            val finalJson = org.json.JSONObject().apply {
                for ((cat, cap) in finalLimits) {
                    put(cat, cap)
                }
            }.toString()
            val editor = prefs.edit().putString(KEY_CATEGORY_LIMITS_JSON, finalJson)
            for (prefKey in prefs.all.keys) {
                if (!prefKey.startsWith("category_locked_until_")) continue
                val cat = prefKey.removePrefix("category_locked_until_").trim().uppercase(java.util.Locale.US)
                val lockUntil = prefs.getLong(prefKey, 0L)
                if (lockUntil > now) {
                    continue
                }
                val newCapMs = finalLimits[cat] ?: 0L
                val currentUsageMs = if (newCapMs > 0L) {
                    try { getCategoryTotalUsage(context, cat) } catch (_: Exception) { 0L }
                } else {
                    0L
                }
                if (shouldClearCategoryLock(newCapMs, currentUsageMs)) {
                    editor.remove(prefKey)
                }
            }
            editor.apply()
            ReclaimLogger.d(context, TAG, "Saved category limits: $finalJson")
        } catch (e: Exception) {
            ReclaimLogger.e(context, TAG, "Failed to save category limits", e)
        }
    }

    fun getCategoryLimits(context: Context): Map<String, Long> {
        return try {
            val prefs = getAppPrefs(context)
            val jsonString = prefs.getString(KEY_CATEGORY_LIMITS_JSON, null)
            if (jsonString.isNullOrEmpty()) return emptyMap()
            if (jsonString == cachedCategoryLimitsRaw) return cachedCategoryLimitsMap
            synchronized(categoryLimitsLock) {
                if (jsonString == cachedCategoryLimitsRaw) return cachedCategoryLimitsMap
                parseCategoryLimitsJson(jsonString).also {
                    cachedCategoryLimitsMap = it
                    cachedCategoryLimitsRaw = jsonString
                }
            }
        } catch (e: Exception) {
            ReclaimLogger.e(context, TAG, "Failed to parse category limits", e)
            emptyMap()
        }
    }

    internal fun getCategoryUsageAndCapMs(context: Context, category: String): Pair<Long, Long>? {
        if (category.isEmpty()) return null
        val cat = category.trim().uppercase(Locale.US)
        val capMs = getCategoryLimits(context)[cat] ?: return null
        if (capMs <= 0L) return null
        val totalUsage = getCategoryTotalUsage(context, cat)
        return Pair(totalUsage, capMs)
    }

    @Synchronized
    fun lockCategoryUntilMidnight(context: Context, category: String) {
        if (category.isEmpty()) return
        val cat = category.trim().uppercase(Locale.US)
        if (cat !in VALID_CATEGORIES) return
        val capMs = getCategoryLimits(context)[cat] ?: return
        if (capMs <= 0L) return
        getAppPrefs(context).edit().putLong("category_locked_until_$cat", getNextMidnightTimestamp()).apply()
    }

    @Synchronized
    fun isCategoryLimitExceeded(context: Context, category: String): Boolean {
        if (category.isEmpty()) return false
        ensureDailyResetIfNeeded(context)
        val cat = category.trim().uppercase(Locale.US)
        val prefs = getAppPrefs(context)
        val key = "category_locked_until_$cat"
        val capMs = getCategoryLimits(context)[cat]
        if (capMs == null || capMs <= 0L) {
            if (prefs.contains(key)) {
                prefs.edit().remove(key).apply()
            }
            return false
        }
        if (prefs.getLong(key, 0L) > System.currentTimeMillis()) return true
        val reached = getCategoryTotalUsage(context, cat) >= capMs
        if (reached) prefs.edit().putLong(key, getNextMidnightTimestamp()).apply()
        return reached
    }

    internal fun computeCategoryTotalUsage(
        usageMap: Map<String, Long>,
        trackedCategoryOverrides: Map<String, String>,
        excludedPackages: Set<String>,
        targetCategory: String,
        resolveCategory: (pkg: String, overrideCat: String?) -> String
    ): Long {
        val normalizedTarget = targetCategory.trim().uppercase(java.util.Locale.US)
        if (normalizedTarget.isEmpty()) return 0L
        var totalUsage = 0L
        for ((pkg, usedMs) in usageMap) {
            if (usedMs <= 0L || excludedPackages.contains(pkg)) continue
            if (resolveCategory(pkg, trackedCategoryOverrides[pkg]) == normalizedTarget) {
                totalUsage += usedMs
            }
        }
        return totalUsage
    }

    fun getCategoryTotalUsage(context: Context, category: String): Long {
        val targetCategory = category.trim().uppercase(Locale.US)
        if (targetCategory.isEmpty()) return 0L
        return try {
            val (usageMap, _) = getTodayUsageEventsMap(context, 750L)
            val trackedOverrides = mutableMapOf<String, String>()
            for (entry in getParsedLockedApps(context)) {
                val rawCat = entry.category.trim().uppercase(Locale.US)
                if (rawCat in VALID_CATEGORIES) {
                    trackedOverrides[entry.packageName] = rawCat
                }
            }
            val homePackages = getHomePackages(context)
            val imePackages = getImePackages(context)
            val bankingExclusions = getBankingExclusionsSet(context)
            val selfPkg = context.packageName
            val excludedPackages = usageMap.keys.filterTo(mutableSetOf()) { pkg ->
                pkg == selfPkg ||
                    pkg == "com.reclaim.app" ||
                    pkg.startsWith("com.reclaim") ||
                    (bankingExclusions.contains(pkg) && !trackedOverrides.containsKey(pkg)) ||
                    (isSystemCriticalOrDialer(pkg) && !trackedOverrides.containsKey(pkg)) ||
                    isExcludedFromUsageTotal(context, pkg, homePackages, imePackages)
            }
            computeCategoryTotalUsage(
                usageMap = usageMap,
                trackedCategoryOverrides = trackedOverrides,
                excludedPackages = excludedPackages,
                targetCategory = targetCategory
            ) { pkg, overrideCat ->
                inferAppCategory(context, pkg, overrideCat)
            }
        } catch (e: Exception) {
            ReclaimLogger.e(context, TAG, "Error calculating category usage for $category", e)
            0L
        }
    }

    // --- Manual Focus Session ---
    private const val KEY_FOCUS_SESSION_ACTIVE = "focus_session_active"
    private const val KEY_FOCUS_SESSION_UNTIL = "focus_session_until"
    private const val KEY_FOCUS_SESSION_ELAPSED_UNTIL = "focus_session_elapsed_until"
    private const val KEY_FOCUS_SESSION_BOOT_COUNT = "focus_session_boot_count"
    private const val KEY_FOCUS_SESSION_DURATION = "focus_session_duration"

    private fun currentBootCount(context: Context): Int {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
            } else {
                -1
            }
        } catch (_: Exception) {
            -1
        }
    }

    fun startFocusSession(context: Context, durationMinutes: Int): Long {
        if (isFocusSessionActive(context)) return getFocusSessionUntil(context)
        require(durationMinutes in 1..180) { "Choose a focus duration between 1 and 180 minutes" }
        val prefs = getAppPrefs(context)
        val durationMs = durationMinutes * 60 * 1000L
        val until = System.currentTimeMillis() + durationMs
        val elapsedUntil = SystemClock.elapsedRealtime() + durationMs
        val bootCount = currentBootCount(context)
        prefs.edit()
            .putBoolean(KEY_FOCUS_SESSION_ACTIVE, true)
            .putLong(KEY_FOCUS_SESSION_UNTIL, until)
            .putLong(KEY_FOCUS_SESSION_ELAPSED_UNTIL, elapsedUntil)
            .putInt(KEY_FOCUS_SESSION_BOOT_COUNT, bootCount)
            .putInt(KEY_FOCUS_SESSION_DURATION, durationMinutes)
            .apply()
        scheduleFocusSessionExpirationRefresh(context, until)
        AppMonitorService.ensureRunningIfNeeded(context)
        ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
        ReclaimLogger.i(context, TAG, "Started Focus Session: $durationMinutes min, until $until")
        return until
    }

    fun stopFocusSession(context: Context): Boolean {
        val prefs = getAppPrefs(context)
        prefs.edit()
            .putBoolean(KEY_FOCUS_SESSION_ACTIVE, false)
            .putLong(KEY_FOCUS_SESSION_UNTIL, 0L)
            .putLong(KEY_FOCUS_SESSION_ELAPSED_UNTIL, 0L)
            .apply()
        try {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
            val intent = Intent(context, MidnightResetReceiver::class.java).apply {
                action = ACTION_FOCUS_END
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getBroadcast(context, 1003, intent, flags)
            alarmManager?.cancel(pendingIntent)
            pendingIntent?.cancel()
        } catch (e: Exception) {
            Log.w(TAG, "Failed cancelling focus expiration alarm", e)
        }
        ReclaimAccessibilityService.instance?.handleFocusSessionEnded()
        AppMonitorService.handleFocusSessionEnded()
        ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
        AppMonitorService.ensureRunningIfNeeded(context)
        ReclaimLogger.i(context, TAG, "Stopped Focus Session manually")
        return true
    }

    fun scheduleFocusSessionExpirationRefresh(context: Context, untilMs: Long) {
        try {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, MidnightResetReceiver::class.java).apply {
                action = ACTION_FOCUS_END
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getBroadcast(context, 1003, intent, flags)
            if (untilMs <= System.currentTimeMillis()) {
                alarmManager.cancel(pendingIntent)
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, untilMs, pendingIntent)
                } else {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, untilMs, pendingIntent)
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, untilMs, pendingIntent)
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, untilMs, pendingIntent)
            }
            Log.d(TAG, "Scheduled Focus Session expiration alarm for $untilMs")
        } catch (e: Exception) {
            Log.w(TAG, "Failed scheduling focus expiration alarm", e)
        }
    }

    fun rescheduleActiveFocusAlarmIfNeeded(context: Context) {
        if (isFocusSessionActive(context)) {
            val until = getFocusSessionUntil(context)
            if (until > System.currentTimeMillis()) {
                scheduleFocusSessionExpirationRefresh(context, until)
            }
        }
    }

    private fun resolveFocusRemainingMs(context: Context, prefs: SharedPreferences): Long {
        if (!prefs.getBoolean(KEY_FOCUS_SESSION_ACTIVE, false)) return 0L
        val elapsedUntil = prefs.getLong(KEY_FOCUS_SESSION_ELAPSED_UNTIL, 0L)
        val savedBootCount = prefs.getInt(KEY_FOCUS_SESSION_BOOT_COUNT, -1)
        val nowBootCount = currentBootCount(context)
        val sameBoot = savedBootCount < 0 || nowBootCount < 0 || savedBootCount == nowBootCount
        if (elapsedUntil > 0L && sameBoot) {
            return Math.max(0L, elapsedUntil - SystemClock.elapsedRealtime())
        }
        val until = prefs.getLong(KEY_FOCUS_SESSION_UNTIL, 0L)
        return Math.max(0L, until - System.currentTimeMillis())
    }

    fun isFocusSessionActive(context: Context): Boolean {
        val prefs = getAppPrefs(context)
        if (!prefs.getBoolean(KEY_FOCUS_SESSION_ACTIVE, false)) return false
        val remainingMs = resolveFocusRemainingMs(context, prefs)
        if (remainingMs <= 0L) {
            prefs.edit()
                .putBoolean(KEY_FOCUS_SESSION_ACTIVE, false)
                .putLong(KEY_FOCUS_SESSION_ELAPSED_UNTIL, 0L)
                .apply()
            ReclaimAccessibilityService.instance?.handleFocusSessionEnded()
            AppMonitorService.handleFocusSessionEnded()
            return false
        }
        return true
    }

    fun getFocusSessionUntil(context: Context): Long {
        val prefs = getAppPrefs(context)
        if (!isFocusSessionActive(context)) return 0L
        val remainingMs = resolveFocusRemainingMs(context, prefs)
        return if (remainingMs > 0L) System.currentTimeMillis() + remainingMs else 0L
    }

    fun getFocusSessionDuration(context: Context): Int {
        val prefs = getAppPrefs(context)
        return prefs.getInt(KEY_FOCUS_SESSION_DURATION, 25)
    }

    fun getEnforcementMode(context: Context): String {
        val raw = getAppPrefs(context).getString(PREF_ENFORCEMENT_MODE, MODE_BANKING_SAFE)
        return if (raw == MODE_INSTANT_ACCESSIBILITY) MODE_INSTANT_ACCESSIBILITY else MODE_BANKING_SAFE
    }

    fun setEnforcementMode(context: Context, mode: String): String {
        val sanitized = if (mode == MODE_INSTANT_ACCESSIBILITY) MODE_INSTANT_ACCESSIBILITY else MODE_BANKING_SAFE
        getAppPrefs(context).edit().putString(PREF_ENFORCEMENT_MODE, sanitized).apply()
        return sanitized
    }

    fun hasAnyActiveEnforcement(context: Context): Boolean {
        return try {
            if (isFocusSessionActive(context)) return true
            if (getCategoryLimits(context).values.any { it > 0L }) return true
            val entries = getParsedLockedApps(context)
            for (entry in entries) {
                if (entry.isLocked) return true
                if (isScheduleActiveToday(entry.scheduleType) &&
                    getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs) > 0.0
                ) {
                    return true
                }
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    @Synchronized
    fun pruneUninstalledPackage(context: Context, packageName: String): Boolean {
        if (packageName.isEmpty() || packageName.startsWith("custom.")) return false
        var changed = false
        try {
            val prefs = getPreferences(context)
            val appPrefs = getAppPrefs(context)
            val jsonString = prefs.getString(KEY_LOCKED_APPS_JSON, null)
                ?: appPrefs.getString("locked_apps_json", null)
            if (!jsonString.isNullOrEmpty()) {
                val arr = JSONArray(jsonString)
                val updated = JSONArray()
                var removedFromLocked = false
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i)
                    if (obj != null && obj.optString("packageName") == packageName) {
                        removedFromLocked = true
                    } else {
                        updated.put(arr.get(i))
                    }
                }
                if (removedFromLocked) {
                    val outJson = updated.toString()
                    prefs.edit().putString(KEY_LOCKED_APPS_JSON, outJson).apply()
                    appPrefs.edit().putString("locked_apps_json", outJson).apply()
                    ReclaimAccessibilityService.lockedPackages.remove(packageName)
                    changed = true
                }
            }
            val exRaw = appPrefs.getString("excluded_banking_packages", null)
            if (!exRaw.isNullOrEmpty()) {
                val arr = JSONArray(exRaw)
                val updatedEx = JSONArray()
                var removedEx = false
                for (i in 0 until arr.length()) {
                    val pkg = arr.optString(i)
                    if (pkg == packageName) {
                        removedEx = true
                    } else if (pkg.isNotEmpty()) {
                        updatedEx.put(pkg)
                    }
                }
                if (removedEx) {
                    appPrefs.edit().putString("excluded_banking_packages", updatedEx.toString()).apply()
                    changed = true
                }
            }
        } catch (_: Exception) {}
        return changed
    }

    data class AccessibilityStatus(
        val state: String,
        val enabledInSettings: Boolean,
        val boundInAm: Boolean,
        val instanceAlive: Boolean,
        val restrictedSettingsLikely: Boolean
    )

    data class OtherAccessibilityServiceInfo(
        val id: String,
        val packageName: String,
        val label: String,
        val capabilities: Int
    )

    fun getAccessibilityServiceStatus(context: Context): AccessibilityStatus {
        val expectedComponent = android.content.ComponentName(context, ReclaimAccessibilityService::class.java)
        val expectedFlattened = expectedComponent.flattenToString()
        val expectedShort = expectedComponent.flattenToShortString()

        val enabledInSettings = try {
            val raw = android.provider.Settings.Secure.getString(
                context.contentResolver,
                android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: ""
            raw.split(':')
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .any { token ->
                    token.equals(expectedFlattened, ignoreCase = true) ||
                        token.equals(expectedShort, ignoreCase = true) ||
                        android.content.ComponentName.unflattenFromString(token) == expectedComponent
                }
        } catch (_: Exception) {
            false
        }

        val boundInAm = try {
            val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
            val enabledServices = am?.getEnabledAccessibilityServiceList(
                android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK
            )
            enabledServices?.any { info ->
                val svc = info.resolveInfo?.serviceInfo
                svc != null &&
                    svc.packageName == context.packageName &&
                    (svc.name == ReclaimAccessibilityService::class.java.name ||
                        svc.name == ".ReclaimAccessibilityService")
            } == true
        } catch (_: Exception) {
            false
        }

        val instanceAlive = ReclaimAccessibilityService.instance != null
        val state = when {
            instanceAlive -> "ACTIVE"
            enabledInSettings || boundInAm -> "NEEDS_REBIND"
            else -> "DISABLED"
        }
        val restrictedSettingsLikely = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !enabledInSettings
        return AccessibilityStatus(
            state = state,
            enabledInSettings = enabledInSettings,
            boundInAm = boundInAm,
            instanceAlive = instanceAlive,
            restrictedSettingsLikely = restrictedSettingsLikely
        )
    }

    fun getOtherEnabledAccessibilityServices(context: Context): List<OtherAccessibilityServiceInfo> {
        return try {
            val pm = context.packageManager
            val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
                ?: return emptyList()
            val list = am.getEnabledAccessibilityServiceList(
                android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK
            ) ?: return emptyList()

            val seen = mutableSetOf<String>()
            val result = mutableListOf<OtherAccessibilityServiceInfo>()
            for (info in list) {
                val svc = info.resolveInfo?.serviceInfo ?: continue
                val pkg = svc.packageName ?: continue
                if (pkg == context.packageName || pkg.startsWith("com.reclaim")) continue
                val appFlags = svc.applicationInfo?.flags ?: 0
                val isSystemApp = (appFlags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0 &&
                    (appFlags and android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0
                if (isSystemApp) continue
                val id = info.id ?: android.content.ComponentName(pkg, svc.name).flattenToString()
                if (!seen.add(id)) continue
                val label = try {
                    info.resolveInfo.loadLabel(pm)?.toString()?.takeIf { it.isNotBlank() }
                        ?: pm.getApplicationLabel(svc.applicationInfo).toString()
                } catch (_: Exception) {
                    pkg
                }
                result.add(
                    OtherAccessibilityServiceInfo(
                        id = id,
                        packageName = pkg,
                        label = label,
                        capabilities = info.capabilities
                    )
                )
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    private val KNOWN_BANKING_PREFIXES = listOf(
        // Pakistani Banks, Fintech & Wallets
        "invo8.meezan",
        "com.scb.",
        "com.raqamidigital",
        "com.techlogix.mobilinkcustomer",
        "pk.com.telenor.phoenix",
        "com.ubl",
        "com.hbl.",
        "com.mcb.",
        "com.alfalah.",
        "com.faysalbank",
        "com.nayapay",
        "com.sadapay",
        "com.zindigi",
        "com.finleap.daira",
        "com.fauricash.",
        "com.personale.credit.",
        "com.dhan.quick.",
        // Global Banks, Wallets, Crypto, 2FA & Password Managers
        "com.payoneer",
        "com.kastfinance",
        "com.binance",
        "com.google.android.apps.wallet",
        "com.paypal",
        "com.transferwise",
        "com.wise.",
        "com.revolut",
        "com.x8bit.bitwarden",
        "com.google.android.apps.authenticator2",
        "com.authy.authy",
        "com.okta.android.auth",
        "com.azure.authenticator",
        "com.coinbase.",
        "com.chase.",
        "com.bankofamerica.",
        "com.wf.wellsfargomobile",
        "com.citi.",
        "uk.co.hsbc.",
        "com.monzo.",
        "com.starlingbank.",
        "com.nu.production"
    )

    private val BANKING_KEYWORD_REGEX = Regex(
        "(^|[._\\s-])(bank|banking|wallet|paisa|payoneer|paypal|nayapay|sadapay|easypaisa|jazzcash|authenticator|bitwarden|fintech|remit)([._\\s-]|$)"
    )

    internal fun isKnownBankingPackage(packageName: String, appLabel: String = ""): Boolean {
        val lowerPkg = packageName.lowercase(java.util.Locale.US)
        if (lowerPkg.isEmpty() || lowerPkg.startsWith("com.reclaim")) return false
        if (KNOWN_BANKING_PREFIXES.any { lowerPkg.startsWith(it) }) {
            return true
        }
        if (BANKING_KEYWORD_REGEX.containsMatchIn(lowerPkg)) {
            return true
        }
        val lowerLabel = appLabel.lowercase(java.util.Locale.US)
        if (lowerLabel.isNotEmpty() && BANKING_KEYWORD_REGEX.containsMatchIn(lowerLabel)) {
            return true
        }
        return false
    }

    fun getDetectedBankingPackages(context: Context): List<String> {
        return try {
            val pm = context.packageManager
            val intent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolveInfos = pm.queryIntentActivities(intent, 0)
            val detected = linkedSetOf<String>()
            for (ri in resolveInfos) {
                val pkg = ri.activityInfo?.packageName ?: continue
                if (pkg == context.packageName || pkg.startsWith("com.reclaim")) continue
                val label = try { ri.loadLabel(pm)?.toString() ?: "" } catch (_: Exception) { "" }
                if (isKnownBankingPackage(pkg, label)) {
                    detected.add(pkg)
                }
            }
            detected.toList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun getBankingExclusionsSet(context: Context): Set<String> {
        return try {
            val prefs = getAppPrefs(context)
            val jsonString = prefs.getString("excluded_banking_packages", null)
            if (jsonString.isNullOrEmpty()) return emptySet()
            if (jsonString == cachedBankingRaw) return cachedBankingSet
            synchronized(bankingExclusionsLock) {
                if (jsonString == cachedBankingRaw) return cachedBankingSet
                val array = JSONArray(jsonString)
                val set = mutableSetOf<String>()
                for (i in 0 until array.length()) {
                    val pkg = array.optString(i)
                    if (pkg.isNotEmpty()) set.add(pkg)
                }
                val immutable = set.toSet()
                cachedBankingSet = immutable
                cachedBankingRaw = jsonString
                immutable
            }
        } catch (_: Exception) {
            emptySet()
        }
    }

    /**
     * Checks if a package is explicitly excluded from blocking enforcement (e.g., banking exclusions during Focus).
     * Active daily limits and reached category caps still enforce.
     */
    fun isPackageExcludedFromEnforcement(context: Context, packageName: String): Boolean {
        return try {
            if (hasDailyLockForPackage(context, packageName)) return false
            val isExplicitlyTracked = getParsedLockedApp(context, packageName) != null
            if (!isExplicitlyTracked && isSystemCriticalOrDialer(packageName)) return true
            val appCat = getPackageCategory(context, packageName)
            if (appCat.isNotEmpty() && isCategoryLimitExceeded(context, appCat)) return false
            val isBankingExcluded = getBankingExclusionsSet(context).contains(packageName)
            isBankingExcluded && !isExplicitlyTracked
        } catch (_: Exception) {
            false
        }
    }

    fun isTamperCandidatePackage(context: Context, packageName: String): Boolean {
        val lower = packageName.lowercase(Locale.US)
        return lower == "com.android.settings" ||
            lower.contains("packageinstaller") ||
            getPackageInstallerPackages(context).contains(packageName)
    }

    /**
     * Pure tamper rule evaluator for active-lock uninstall / Device Admin / App Info protection.
     */
    internal fun evaluateTamperSignal(
        hasActiveLocks: Boolean,
        adminActive: Boolean,
        packageName: String,
        className: String?,
        eventText: String?,
        installerPackages: Set<String> = emptySet()
    ): String? {
        if (!hasActiveLocks) return null
        val lowerPkg = packageName.lowercase(Locale.US)
        val lowerCls = (className ?: "").lowercase(Locale.US)
        val lowerText = (eventText ?: "").lowercase(Locale.US)

        if (lowerPkg == "com.android.settings") {
            if (adminActive && (lowerCls.contains("deviceadminadd") || (lowerCls.contains("deviceadmin") && lowerText.contains("reclaim")))) {
                if (lowerText.isEmpty() || lowerText.contains("reclaim") || lowerText.contains("device admin") || lowerText.contains("deactivate")) {
                    return "Uninstall protection stays locked while apps or Focus Mode are active."
                }
            }
            val sensitiveSettingsScreen = lowerCls.contains("installedappdetails") ||
                lowerCls.contains("appinfo") ||
                lowerCls.contains("accessibility") ||
                lowerCls.contains("subsettings")
            if (sensitiveSettingsScreen && lowerText.contains("reclaim")) {
                return "Reclaim settings and uninstall controls are locked until 12:00 AM."
            }
        }

        val isInstaller = lowerPkg.contains("packageinstaller") || installerPackages.contains(packageName)
        if (isInstaller && lowerText.contains("reclaim") &&
            (lowerCls.contains("uninstall") || lowerText.contains("uninstall") || lowerText.contains("remove"))
        ) {
            return "Uninstall protection is active until locked apps reset at 12:00 AM."
        }
        return null
    }

    /**
     * Detects uninstall / Force-Stop / Device-Admin deactivation attempts targeting Reclaim
     * while at least one limit, category cap, or focus lock is active.
     */
    fun detectTamperReason(
        context: Context,
        packageName: String,
        className: String?,
        eventText: String? = null
    ): String? {
        val hasLocks = hasActiveLocksFast(context)
        if (!hasLocks) return null
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val adminComp = ComponentName(context, ReclaimDeviceAdminReceiver::class.java)
        val adminActive = try {
            dpm?.isAdminActive(adminComp) == true
        } catch (_: Exception) {
            false
        }
        return evaluateTamperSignal(
            hasActiveLocks = true,
            adminActive = adminActive,
            packageName = packageName,
            className = className,
            eventText = eventText,
            installerPackages = getPackageInstallerPackages(context)
        )
    }

    private fun createDefaultAmplitudeEffect(type: String): android.os.VibrationEffect {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            when (type) {
                "tick", "selection" -> android.os.VibrationEffect.createOneShot(30L, android.os.VibrationEffect.DEFAULT_AMPLITUDE)
                "pulse" -> android.os.VibrationEffect.createOneShot(40L, android.os.VibrationEffect.DEFAULT_AMPLITUDE)
                "stamp" -> android.os.VibrationEffect.createOneShot(55L, android.os.VibrationEffect.DEFAULT_AMPLITUDE)
                else -> android.os.VibrationEffect.createOneShot(30L, android.os.VibrationEffect.DEFAULT_AMPLITUDE)
            }
        } else {
            throw UnsupportedOperationException("VibrationEffect requires API 26+")
        }
    }

    /**
     * Triggers crisp haptic feedback using predefined hardware-backed effects on API 29+
     * (falling back to DEFAULT_AMPLITUDE waveforms/one-shots when amplitude control is absent)
     * and USAGE_ACCESSIBILITY / USAGE_HARDWARE_FEEDBACK on API 33+ for reliable Android 14 playback.
     */
    fun performHaptic(context: Context, type: String, fromAccessibilityService: Boolean = false) {
        try {
            val prefs = getAppPrefs(context)
            if (!prefs.getBoolean("haptic_feedback_enabled", true)) {
                return
            }

            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? android.os.VibratorManager
                vm?.defaultVibrator ?: (context.getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator)
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator
            } ?: return

            if (!vibrator.hasVibrator()) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val effect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val predefinedId = when (type) {
                        "tick", "selection" -> android.os.VibrationEffect.EFFECT_TICK
                        "pulse" -> android.os.VibrationEffect.EFFECT_CLICK
                        "stamp" -> android.os.VibrationEffect.EFFECT_HEAVY_CLICK
                        else -> android.os.VibrationEffect.EFFECT_TICK
                    }
                    val predefinedSupported = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        vibrator.areAllEffectsSupported(predefinedId) == android.os.Vibrator.VIBRATION_EFFECT_SUPPORT_YES
                    } else {
                        true
                    }
                    if (predefinedSupported) {
                        android.os.VibrationEffect.createPredefined(predefinedId)
                    } else {
                        createDefaultAmplitudeEffect(type)
                    }
                } else {
                    createDefaultAmplitudeEffect(type)
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val usage = if (fromAccessibilityService) {
                        android.os.VibrationAttributes.USAGE_ACCESSIBILITY
                    } else {
                        android.os.VibrationAttributes.USAGE_HARDWARE_FEEDBACK
                    }
                    try {
                        val attrs = android.os.VibrationAttributes.Builder()
                            .setUsage(usage)
                            .build()
                        vibrator.vibrate(effect, attrs)
                    } catch (_: Exception) {
                        vibrator.vibrate(effect)
                    }
                } else {
                    try {
                        val audioAttrs = android.media.AudioAttributes.Builder()
                            .setUsage(android.media.AudioAttributes.USAGE_ALARM)
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                        @Suppress("DEPRECATION")
                        vibrator.vibrate(effect, audioAttrs)
                    } catch (_: Exception) {
                        vibrator.vibrate(effect)
                    }
                }
            } else {
                @Suppress("DEPRECATION")
                val duration = when (type) {
                    "tick", "selection" -> 30L
                    "pulse" -> 40L
                    "stamp" -> 55L
                    else -> 30L
                }
                @Suppress("DEPRECATION")
                vibrator.vibrate(duration)
            }
        } catch (e: Exception) {
            Log.w(TAG, "performHaptic error", e)
        }
    }
}
