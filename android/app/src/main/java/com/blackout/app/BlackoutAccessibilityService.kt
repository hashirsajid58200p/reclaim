package com.blackout.app

import android.accessibilityservice.AccessibilityService
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import java.util.Calendar

class BlackoutAccessibilityService : AccessibilityService() {

    companion object {
        private const val TAG = "BlackoutAccessibility"

        var lockedPackages: MutableSet<String> = mutableSetOf()
        var instance: BlackoutAccessibilityService? = null
        val appNameCache: java.util.concurrent.ConcurrentHashMap<String, String> = java.util.concurrent.ConcurrentHashMap()

        // Real-time tracking
        var currentForegroundPackage: String? = null
        var currentSessionStartTime: Long = 0L
        var sessionUsageMap: MutableMap<String, Long> = mutableMapOf()
    }

    private var windowManager: WindowManager? = null
    private var overlayView: LinearLayout? = null
    private var overlayParams: WindowManager.LayoutParams? = null

    // Minimal Blocked Overlay UI element references
    private var lockIconView: ImageView? = null
    private var headlineTextView: TextView? = null
    private var metaTextView: TextView? = null
    private var homeButtonRef: Button? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    private var overlayShownTime: Long = 0L
    private var isTransitioningToHome = false
    private var lastBlockedPackage: String? = null
    private var lastBlockedMode: BlockMode? = null
    private var overlayThemeKey: String? = null

    data class ThemeColorSet(val fill: String, val onFill: String, val containerDark: String, val borderDark: String)

    private fun nativeFont(bold: Boolean = false): android.graphics.Typeface =
        try {
            android.graphics.Typeface.createFromAsset(assets, "fonts/Inter-${if (bold) "SemiBold" else "Regular"}.otf")
        } catch (_: Exception) { android.graphics.Typeface.create("sans-serif", if (bold) android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL) }

    private fun isNativeDark(): Boolean {
        val prefs = SecurityHelper.getAppPrefs(this)
        return when (prefs.getString("pref_appearance_mode", "system")) {
            "light" -> false
            "dark" -> true
            else -> (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
        }
    }

    private fun getNativeThemeColors(): ThemeColorSet {
        val prefs = SecurityHelper.getAppPrefs(this)
        val theme = (prefs.getString("pref_color_theme", "coral") ?: "coral").lowercase()
        return when (theme) {
            "ocean" -> ThemeColorSet("#8ED3CC", "#102D2A", "#1A3B37", "#276862")
            "glacier" -> ThemeColorSet("#9CBFF0", "#142438", "#1F3147", "#315D94")
            "mint" -> ThemeColorSet("#A9D8B2", "#193322", "#1F3826", "#326343")
            "apricot" -> ThemeColorSet("#EDB075", "#302113", "#402816", "#8B4C1F")
            else -> ThemeColorSet("#E8A08F", "#2A1714", "#3B231E", "#965043") // Coral fallback
        }
    }

    // Monotonic 10-Second Countdown Overlay State
    private var countdownOverlayView: View? = null
    private var isCountdownShowing = false
    private var countdownPackage: String? = null
    private var countdownAppName: String? = null
    private var countdownDeadlineMs: Long = 0L
    private var countdownSeconds = 10
    private var countdownTv: TextView? = null
    private var countdownToneGen: ToneGenerator? = null

    enum class BlockMode {
        DAILY_LIMIT,
        DOWNTIME,
        FOCUS_SESSION,
        CATEGORY_LIMIT
    }

    private val autoDismissRunnable = Runnable {
        Log.i(TAG, "5-second readable minimum expired: navigating to Home screen")
        isTransitioningToHome = true
        sendToHome()
    }

    private val safetyTimeoutRunnable: Runnable = Runnable {
        isTransitioningToHome = false
        val rootPkg = try {
            rootInActiveWindow?.packageName?.toString()?.takeIf { !isIgnoredPackage(it) }
        } catch (_: Exception) { null }
        val activePkg = rootPkg ?: currentForegroundPackage
        val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager
        val isInteractive = powerManager?.isInteractive ?: true

        val stillBlocked = isInteractive && activePkg != null && !isLauncherOrHome(activePkg) && !isIgnoredPackage(activePkg) &&
            !SecurityHelper.isPackageExcludedFromEnforcement(this, activePkg) &&
            (
                (SecurityHelper.isFocusSessionActive(this) && !isDialerOrEmergency(activePkg)) ||
                (getPackageCategory(activePkg).let { it.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this, it) }) ||
                isAppBlocked(activePkg)
            )

        if (stillBlocked) {
            Log.w(TAG, "safetyTimeoutRunnable: user still in blocked package $activePkg, keeping overlay and retrying sendToHome()")
            isTransitioningToHome = true
            sendToHome()
            mainHandler.postDelayed(safetyTimeoutRunnable, 6000L)
        } else {
            Log.w(TAG, "safetyTimeoutRunnable: dismissing overlay")
            hideOverlay()
        }
    }

    private val countdownRunnable = object : Runnable {
        override fun run() {
            if (!isCountdownShowing || countdownPackage == null) return

            val now = SystemClock.elapsedRealtime()
            val remaining = Math.max(0, ((countdownDeadlineMs - now + 999) / 1000).toInt())
            countdownSeconds = remaining

            if (countdownSeconds <= 0) {
                val targetPkg = countdownPackage ?: ""
                removeCountdownOverlay()
                if (targetPkg.isNotEmpty()) {
                    lockedPackages.add(targetPkg)
                    SecurityHelper.lockPackage(applicationContext, targetPkg)
                    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                    val isInteractive = pm?.isInteractive ?: true
                    if (isInteractive && currentForegroundPackage == targetPkg) {
                        enforceBlock(targetPkg, BlockMode.DAILY_LIMIT)
                    }
                }
            } else {
                playCountdownTickFeedback()
                countdownTv?.text = countdownSeconds.toString()
                mainHandler.postDelayed(this, 1000L)
            }
        }
    }

    private fun playCountdownTickFeedback() {
        val prefs = SecurityHelper.getAppPrefs(this)
        if (prefs.getBoolean("haptic_feedback_enabled", true)) {
            triggerOverlayHaptic()
        }
        if (prefs.getBoolean("countdown_sound_enabled", true)) {
            try {
                if (countdownToneGen == null) {
                    countdownToneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 60)
                }
                countdownToneGen?.startTone(ToneGenerator.TONE_PROP_BEEP, 70)
            } catch (e: Exception) {
                // Audio stream may be unavailable in silent/DND mode
            }
        }
    }

    private val safetyNetRunnable = object : Runnable {
        override fun run() {
            try {
                val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager
                val isInteractive = powerManager?.isInteractive ?: true
                if (!isInteractive) {
                    // Device display is off: do not charge elapsed usage or enact blocks
                    if (isCountdownShowing) removeCountdownOverlay()
                    return
                }

                val rootPkg = try {
                    rootInActiveWindow?.packageName?.toString()?.takeIf { !isIgnoredPackage(it) }
                } catch (_: Exception) { null }
                val activePkg = rootPkg ?: currentForegroundPackage
                if (rootPkg != null) currentForegroundPackage = rootPkg

                if (activePkg != null && !isIgnoredPackage(activePkg)) {
                    // Sensitive banking exclusion check
                    if (SecurityHelper.isPackageExcludedFromEnforcement(this@BlackoutAccessibilityService, activePkg)) {
                        if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage == activePkg) {
                            hideOverlay()
                        }
                        if (isCountdownShowing && countdownPackage == activePkg) {
                            removeCountdownOverlay()
                        }
                        return
                    }

                    if (isLauncherOrHome(activePkg)) {
                        if (isCountdownShowing) removeCountdownOverlay()
                        if (overlayView?.visibility == View.VISIBLE) {
                            val elapsed = System.currentTimeMillis() - overlayShownTime
                            if (isTransitioningToHome || elapsed >= 5000L) {
                                hideOverlay()
                            }
                        } else if (isTransitioningToHome) {
                            isTransitioningToHome = false
                            lastBlockedPackage = null
                            lastBlockedMode = null
                        }
                    } else if (SecurityHelper.isFocusSessionActive(this@BlackoutAccessibilityService) &&
                        !isDialerOrEmergency(activePkg)) {
                        enforceBlock(activePkg, BlockMode.FOCUS_SESSION)
                    } else {
                        val appCategory = getPackageCategory(activePkg)
                        if (appCategory.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this@BlackoutAccessibilityService, appCategory)) {
                            enforceBlock(activePkg, BlockMode.CATEGORY_LIMIT, appCategory)
                        } else if (isAppBlocked(activePkg)) {
                            Log.w(TAG, "Safety net detected active blocked package: $activePkg")
                            enforceBlock(activePkg, BlockMode.DAILY_LIMIT)
                        } else {
                            checkCountdownIfAboutToBlock(activePkg)
                        }
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Safety net runnable error", e)
            } finally {
                mainHandler.postDelayed(this, 1000L)
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        windowManager = getSystemService(WINDOW_SERVICE) as? WindowManager
        BlackoutNotificationManager.initChannels(this)
        (getSystemService(NotificationManager::class.java))?.cancel(1001)
        SecurityHelper.ensureDailyResetIfNeeded(this)
        SecurityHelper.restoreLockedApps(this)
        SecurityHelper.scheduleMidnightReset(this)
        AccessibilityWatchdogWorker.schedule(this)
        promoteToForegroundIfAllowed()
        mainHandler.removeCallbacks(safetyNetRunnable)
        mainHandler.post(safetyNetRunnable)
        Log.i(TAG, "BlackoutAccessibilityService connected successfully")
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        SecurityHelper.ensureDailyResetIfNeeded(this)
        SecurityHelper.restoreLockedApps(this)
        SecurityHelper.scheduleMidnightReset(this)
        promoteToForegroundIfAllowed()
    }

    private fun promoteToForegroundIfAllowed() {
        val summary = BlackoutNotificationManager.buildActiveSummary(this)
        try {
            val statusEnabled = SecurityHelper.getAppPrefs(this).getBoolean("notif_status_enabled", true)
            if (!statusEnabled) return
            val notification = BlackoutNotificationManager.buildStatusBarNotification(this, summary) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    BlackoutNotificationManager.STATUS_BAR_NOTIFICATION_ID,
                    notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else {
                startForeground(BlackoutNotificationManager.STATUS_BAR_NOTIFICATION_ID, notification)
            }
        } catch (e: Exception) {
            Log.w(TAG, "startForeground fallback to standard ongoing notification", e)
            BlackoutNotificationManager.updateStatusBarNotification(this, true, summary)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        instance = null
        mainHandler.removeCallbacksAndMessages(null)
        countdownToneGen?.release()
        countdownToneGen = null
        if (overlayView != null) {
            try {
                windowManager?.removeView(overlayView)
            } catch (e: Exception) {
                Log.w(TAG, "Error removing overlayView on destroy", e)
            }
            overlayView = null
        }
        if (countdownOverlayView != null) {
            try {
                windowManager?.removeView(countdownOverlayView)
            } catch (e: Exception) {
                Log.w(TAG, "Error removing countdownOverlayView on destroy", e)
            }
            countdownOverlayView = null
        }
        Log.i(TAG, "BlackoutAccessibilityService destroyed")
    }

    override fun onInterrupt() {
        Log.w(TAG, "BlackoutAccessibilityService interrupted")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val eventPkg = event.packageName?.toString() ?: return

        // 1. Banking / sensitive-app exclusion check
        if (SecurityHelper.isPackageExcludedFromEnforcement(this, eventPkg)) {
            if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage == eventPkg) {
                hideOverlay()
            }
            if (isCountdownShowing && countdownPackage == eventPkg) {
                removeCountdownOverlay()
            }
            return
        }

        // 2. Self-package handling
        if (eventPkg == packageName || eventPkg == "com.blackout.app" || eventPkg.startsWith("com.blackout")) {
            removeCountdownOverlay()
            currentForegroundPackage = eventPkg
            if (overlayView?.visibility == View.VISIBLE && !isTransitioningToHome) {
                val elapsed = System.currentTimeMillis() - overlayShownTime
                if (elapsed >= 5000L) {
                    hideOverlay()
                }
            }
            return
        }

        // 3. Ignore IME (keyboards) and non-app system packages before mutating foreground state
        if (isIgnoredPackage(eventPkg)) return

        // 4. User changed foreground package: dismiss countdown for prior package
        if (isCountdownShowing && countdownPackage != eventPkg) {
            removeCountdownOverlay()
        }

        currentForegroundPackage = eventPkg
        currentSessionStartTime = System.currentTimeMillis()

        // 5. User arrived at Launcher/Home
        if (isLauncherOrHome(eventPkg)) {
            Log.i(TAG, "Arrived at launcher: $eventPkg, isTransitioningToHome=$isTransitioningToHome")
            removeCountdownOverlay()
            val elapsed = System.currentTimeMillis() - overlayShownTime
            if (isTransitioningToHome || elapsed >= 5000L) {
                hideOverlay()
                isTransitioningToHome = false
                mainHandler.removeCallbacks(autoDismissRunnable)
                mainHandler.removeCallbacks(safetyTimeoutRunnable)
            }
            return
        }

        // 6. Check if Focus Session is active
        if (SecurityHelper.isFocusSessionActive(this)) {
            if (!isIgnoredPackage(eventPkg) && !isLauncherOrHome(eventPkg) && !isDialerOrEmergency(eventPkg)) {
                Log.i(TAG, "Focus session active, blocking package: $eventPkg")
                enforceBlock(eventPkg, BlockMode.FOCUS_SESSION)
                return
            }
        }

        // 7. Check Category Bundle Limit
        val appCategory = getPackageCategory(eventPkg)
        if (appCategory.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this, appCategory)) {
            Log.i(TAG, "Category bundle limit reached for $appCategory, blocking $eventPkg")
            enforceBlock(eventPkg, BlockMode.CATEGORY_LIMIT, appCategory)
            return
        }

        // 8. Check Daily App Limit
        if (isAppBlocked(eventPkg)) {
            Log.i(TAG, "App is blocked: $eventPkg, triggering enforceBlock")
            enforceBlock(eventPkg, BlockMode.DAILY_LIMIT)
        } else {
            if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage != eventPkg && !isTransitioningToHome) {
                val elapsed = System.currentTimeMillis() - overlayShownTime
                if (elapsed >= 5000L) {
                    hideOverlay()
                }
            }
            checkCountdownIfAboutToBlock(eventPkg)
        }
    }

    private fun enforceBlock(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        if (lastBlockedPackage == packageName && lastBlockedMode == mode &&
            (overlayView?.visibility == View.VISIBLE || isTransitioningToHome)) return
        lastBlockedPackage = packageName
        lastBlockedMode = mode
        Log.i(TAG, "enforceBlock triggered for package: $packageName (mode=$mode, extra=$extraInfo)")
        removeCountdownOverlay()

        if (mode == BlockMode.DAILY_LIMIT) {
            lockedPackages.add(packageName)
            SecurityHelper.lockPackage(applicationContext, packageName)
        }

        triggerOverlayHaptic()
        showOverlay(packageName, mode, extraInfo)

        lastBlockedPackage = packageName
        isTransitioningToHome = false
        overlayShownTime = System.currentTimeMillis()

        // Readable minimum: maintain overlay visible for 5-6s before auto-dismissal
        mainHandler.removeCallbacks(autoDismissRunnable)
        mainHandler.postDelayed(autoDismissRunnable, 6000L)

        mainHandler.removeCallbacks(safetyTimeoutRunnable)
        mainHandler.postDelayed(safetyTimeoutRunnable, 12000L)
    }

    private fun isDialerOrEmergency(packageName: String): Boolean {
        val lower = packageName.lowercase()
        return lower.contains("dialer") ||
                lower.contains("telecom") ||
                lower.contains("phone") ||
                lower.contains("incall") ||
                lower == "com.android.server.telecom" ||
                lower.contains("emergency")
    }

    private fun getPackageCategory(packageName: String): String {
        try {
            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null)
            if (jsonString != null) {
                val jsonArray = JSONArray(jsonString)
                for (i in 0 until jsonArray.length()) {
                    val item = jsonArray.optJSONObject(i) ?: continue
                    if (item.optString("packageName") == packageName) {
                        return SecurityHelper.inferAppCategory(this, packageName, item.optString("category", ""))
                    }
                }
            }
        } catch (_: Exception) {}
        return SecurityHelper.inferAppCategory(this, packageName, null)
    }

    private fun isIgnoredPackage(packageName: String): Boolean {
        val lower = packageName.lowercase(java.util.Locale.US)
        if (lower == "com.blackout.app" ||
            lower.startsWith("com.blackout") ||
            lower == "com.timecell.app" ||
            lower.startsWith("com.timecell")) {
            return true
        }
        return SecurityHelper.isIgnoredSystemPackage(packageName, SecurityHelper.getImePackages(this))
    }

    private fun isLauncherOrHome(packageName: String): Boolean {
        val lower = packageName.lowercase()
        if (lower.contains("launcher") || lower.contains("trebuchet") ||
            lower.contains("quickstep") || lower.contains("nexuslauncher") ||
            lower.contains("shade") || lower.contains("bitpit")) {
            return true
        }
        try {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolveInfos = packageManager.queryIntentActivities(intent, 0)
            for (info in resolveInfos) {
                if (info.activityInfo?.packageName.equals(packageName, ignoreCase = true)) {
                    return true
                }
            }
        } catch (e: Exception) {
            // Ignore
        }
        return false
    }

    private fun triggerOverlayHaptic() {
        try {
            val prefs = SecurityHelper.getAppPrefs(this)
            if (!prefs.getBoolean("haptic_feedback_enabled", true)) return
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? android.os.VibratorManager
                vm?.defaultVibrator ?: (getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator)
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator
            } ?: return

            if (!vibrator.hasVibrator()) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val timings = longArrayOf(0, 40, 50, 70)
                val amplitudes = intArrayOf(0, 220, 0, 255)
                val effect = android.os.VibrationEffect.createWaveform(timings, amplitudes, -1)
                try {
                    vibrator.vibrate(effect)
                } catch (e: Exception) {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(60L)
                }
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(60L)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Overlay haptic error", e)
        }
    }

    private fun sendToHome(): Boolean {
        var success = performGlobalAction(GLOBAL_ACTION_HOME)
        if (!success) {
            Log.w(TAG, "performGlobalAction(GLOBAL_ACTION_HOME) returned false, retrying immediately...")
            success = performGlobalAction(GLOBAL_ACTION_HOME)
            if (!success) {
                Log.w(TAG, "performGlobalAction(GLOBAL_ACTION_HOME) retry returned false, launching Home intent fallback")
                try {
                    val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                        addCategory(Intent.CATEGORY_HOME)
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                    startActivity(homeIntent)
                    return true
                } catch (e: Exception) {
                    Log.e(TAG, "Home intent fallback failed", e)
                }
            }
        }
        return success
    }

    private fun isAppBlocked(packageName: String): Boolean {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(this)
            val now = System.currentTimeMillis()
            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null) ?: return false
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val itemObj = jsonArray.optJSONObject(i) ?: continue
                val pkg = itemObj.optString("packageName")
                if (pkg == packageName) {
                    var lockExpirationTimestamp = itemObj.optLong("lockExpirationTimestamp", 0L)
                    if (lockExpirationTimestamp <= 0L) {
                        val lockDate = itemObj.optString("lockDate", "")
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
                                    lockExpirationTimestamp = cal.timeInMillis
                                }
                            } catch (e: Exception) {}
                        }
                    }

                    val lockExpired = lockExpirationTimestamp > 0L && now >= lockExpirationTimestamp
                    if (lockExpired) {
                        lockedPackages.remove(packageName)
                        SecurityHelper.ensureDailyResetIfNeeded(this)
                    }

                    val scheduleType = itemObj.optString("scheduleType", "everyday")
                    if (!SecurityHelper.isScheduleActiveToday(scheduleType)) {
                        lockedPackages.remove(packageName)
                        return false
                    }

                    val isLocked = !lockExpired && itemObj.optBoolean("isLocked", false)
                    if (isLocked || lockedPackages.contains(packageName)) {
                        return true
                    }

                    val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    val storedUsedMs = if (lockExpired) 0.0 else itemObj.optDouble("usedTodayMs", 0.0)
                    val rawInitial = if (lockExpired) 0.0 else itemObj.optDouble("initialUsageMs", 0.0)

                    if (effectiveLimitMs > 0) {
                        val liveUsage = SecurityHelper.getTodayPackageUsage(this, packageName).toDouble()
                        val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
                        val elapsedUsage = Math.max(storedUsedMs, Math.max(0.0, liveUsage - effectiveInitial))
                        if (elapsedUsage >= effectiveLimitMs) {
                            return true
                        }
                    }
                    return false
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error checking isAppBlocked", e)
        }
        return false
    }

    /**
     * Initializes the quiet, minimal Blocked App Overlay.
     */
    private fun initOverlayView() {
        if (overlayView != null) return

        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
        }
        overlayParams = params

        val density = resources.displayMetrics.density
        val dark = isNativeDark()
        val primary = Color.parseColor(if (dark) "#F5F5F2" else "#202020")
        val secondary = Color.parseColor(if (dark) "#B8B8B5" else "#626260")
        val themeColors = getNativeThemeColors()

        // Fullscreen minimal canvas (#000000 dark / #F7F7F3 light)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor(if (dark) "#000000" else "#F7F7F3"))
            val padH = (24 * density).toInt()
            val padV = (32 * density).toInt()
            setPadding(padH, padV, padH, padV)
            isClickable = true
            isFocusable = true
            setOnTouchListener { _, _ -> true }
            visibility = View.GONE
        }

        val centerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        // 1. Subtle 24dp lock icon tinted secondary
        val lockIcon = ImageView(this).apply {
            setImageResource(R.drawable.blackout_lock)
            setColorFilter(secondary)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            val sizePx = (24 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(sizePx, sizePx).apply {
                bottomMargin = (16 * density).toInt()
            }
        }
        lockIconView = lockIcon
        centerContainer.addView(lockIcon)

        // 2. Title (22sp SemiBold, primary, centered)
        val headlineTv = TextView(this).apply {
            typeface = nativeFont(true)
            includeFontPadding = false
            text = "App is locked"
            setTextColor(primary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (8 * density).toInt()
            }
        }
        headlineTextView = headlineTv
        centerContainer.addView(headlineTv)

        // 3. Single quiet meta line (14sp Regular, secondary, centered)
        val metaTv = TextView(this).apply {
            typeface = nativeFont(false)
            includeFontPadding = false
            text = "Unlocks at 12:00 AM"
            setTextColor(secondary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (28 * density).toInt()
            }
        }
        metaTextView = metaTv
        centerContainer.addView(metaTv)

        // 4. Single 48dp button (12dp radius): "Close"
        val homeBtn = Button(this).apply {
            text = "Close"
            isAllCaps = false
            stateListAnimator = null
            setTextColor(Color.parseColor(themeColors.onFill))
            background = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 12f * density
                setColor(Color.parseColor(themeColors.fill))
            }
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = nativeFont(true)
            includeFontPadding = false
            gravity = Gravity.CENTER
            minHeight = (48 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (48 * density).toInt()
            )
            setOnClickListener {
                Log.i(TAG, "User tapped Close on blocked overlay")
                mainHandler.removeCallbacks(autoDismissRunnable)
                isTransitioningToHome = true
                sendToHome()
            }
        }
        homeButtonRef = homeBtn
        centerContainer.addView(homeBtn)

        root.addView(centerContainer)

        try {
            windowManager?.addView(root, params)
            overlayView = root
            Log.d(TAG, "Initialized minimal Blocked App Overlay (initial: GONE)")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to attach overlay view to WindowManager", e)
        }
    }

    private fun formatDurationCompact(ms: Double): String {
        val minutes = Math.floor(ms / 60000.0).toInt()
        return if (minutes >= 60) {
            val h = minutes / 60
            val m = minutes % 60
            if (m == 0) "${h}h" else "${h}h ${m}m"
        } else {
            "${minutes}m"
        }
    }

    private fun showOverlay(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        val action = Runnable {
            val themeKey = "${isNativeDark()}:${getNativeThemeColors().fill}"
            if (overlayView != null && overlayThemeKey != themeKey) {
                try { windowManager?.removeView(overlayView) } catch (_: Exception) {}
                overlayView = null
            }
            if (overlayView == null) initOverlayView()
            overlayThemeKey = themeKey
            val view = overlayView ?: return@Runnable

            var targetAppName = appNameCache[packageName]
            if (targetAppName == null) {
                try {
                    val appInfo = packageManager.getApplicationInfo(packageName, 0)
                    targetAppName = packageManager.getApplicationLabel(appInfo).toString()
                    appNameCache[packageName] = targetAppName
                } catch (e: Exception) {
                    targetAppName = packageName
                }
            }

            val themeColors = getNativeThemeColors()
            (homeButtonRef?.background as? android.graphics.drawable.GradientDrawable)?.setColor(Color.parseColor(themeColors.fill))
            homeButtonRef?.setTextColor(Color.parseColor(themeColors.onFill))

            var dailyMetaLine = "Daily limit reached · Unlocks at 12:00 AM"
            if (mode == BlockMode.DAILY_LIMIT) {
                try {
                    val prefs = SecurityHelper.getAppPrefs(this)
                    val jsonString = prefs.getString("locked_apps_json", null)
                    if (jsonString != null) {
                        val jsonArray = JSONArray(jsonString)
                        for (i in 0 until jsonArray.length()) {
                            val item = jsonArray.optJSONObject(i) ?: continue
                            if (item.optString("packageName") == packageName) {
                                val dailyLimitMs = item.optDouble("dailyLimitMs", 0.0)
                                val weekendLimitMs = item.optDouble("weekendLimitMs", 0.0)
                                val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                                if (effectiveLimitMs > 0.0) {
                                    val used = Math.max(item.optDouble("usedTodayMs", 0.0), effectiveLimitMs)
                                    dailyMetaLine = "${formatDurationCompact(used)} of ${formatDurationCompact(effectiveLimitMs)} · Unlocks at 12:00 AM"
                                }
                                break
                            }
                        }
                    }
                } catch (_: Exception) {}
            }

            when (mode) {
                BlockMode.FOCUS_SESSION -> {
                    headlineTextView?.text = "Focus session active"
                    metaTextView?.text = "$targetAppName is paused until focus ends"
                }
                BlockMode.CATEGORY_LIMIT -> {
                    val catLabel = extraInfo.trim().lowercase().replaceFirstChar { it.uppercase() }.ifEmpty { "Category" }
                    headlineTextView?.text = "$targetAppName is locked"
                    metaTextView?.text = "$catLabel limit reached · Unlocks at 12:00 AM"
                }
                BlockMode.DOWNTIME -> {
                    headlineTextView?.text = "$targetAppName is locked"
                    metaTextView?.text = "Unlocks when quiet hours end"
                }
                BlockMode.DAILY_LIMIT -> {
                    headlineTextView?.text = "$targetAppName is locked"
                    metaTextView?.text = dailyMetaLine
                    BlackoutNotificationManager.sendLockoutNotification(this, packageName, targetAppName)
                }
            }

            if (view.visibility != View.VISIBLE) {
                overlayParams?.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                try {
                    windowManager?.updateViewLayout(view, overlayParams)
                } catch (e: Exception) {
                    Log.e(TAG, "Failed updating overlay layout params", e)
                }
                view.visibility = View.VISIBLE
                Log.d(TAG, "Overlay visibility set to VISIBLE for $packageName (mode=$mode)")
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    private fun hideOverlay() {
        mainHandler.removeCallbacks(autoDismissRunnable)
        mainHandler.removeCallbacks(safetyTimeoutRunnable)
        isTransitioningToHome = false
        lastBlockedPackage = null
        lastBlockedMode = null
        val action = Runnable {
            val view = overlayView ?: return@Runnable
            if (view.visibility != View.GONE) {
                view.visibility = View.GONE
                overlayParams?.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                try {
                    windowManager?.updateViewLayout(view, overlayParams)
                } catch (e: Exception) {
                    Log.e(TAG, "Failed updating overlay params to GONE", e)
                }
                Log.d(TAG, "Overlay visibility set to GONE")
            }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    private fun checkCountdownIfAboutToBlock(packageName: String) {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(this)
            if (SecurityHelper.isPackageExcludedFromEnforcement(this, packageName)) {
                return
            }

            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null) ?: return
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val itemObj = jsonArray.optJSONObject(i) ?: continue
                if (itemObj.optString("packageName") == packageName) {
                    val scheduleType = itemObj.optString("scheduleType", "everyday")
                    if (!SecurityHelper.isScheduleActiveToday(scheduleType)) {
                        return
                    }

                    val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    if (effectiveLimitMs <= 0) return

                    val liveUsageMs = SecurityHelper.getTodayPackageUsage(this, packageName).toDouble()
                    val rawInitial = itemObj.optDouble("initialUsageMs", 0.0)
                    val effectiveInitial = if (liveUsageMs >= rawInitial) rawInitial else 0.0
                    val storedUsedMs = itemObj.optDouble("usedTodayMs", 0.0)
                    val totalUsage = Math.max(storedUsedMs, Math.max(0.0, liveUsageMs - effectiveInitial))

                    val fiveMinMs = 5 * 60 * 1000.0
                    if (totalUsage >= (effectiveLimitMs - fiveMinMs) && totalUsage < effectiveLimitMs) {
                        var appName = packageName
                        try {
                            val appInfo = packageManager.getApplicationInfo(packageName, 0)
                            appName = packageManager.getApplicationLabel(appInfo).toString()
                        } catch (e: Exception) {}
                        val remainingMs = (effectiveLimitMs - totalUsage).toLong()
                        val remainingMins = Math.max(1, Math.ceil(remainingMs / 60000.0).toInt())
                        BlackoutNotificationManager.sendWarningNotification(this, packageName, appName, remainingMins)
                    }

                    if (totalUsage >= (effectiveLimitMs - 10000.0) && totalUsage < effectiveLimitMs) {
                        val remainingMs = (effectiveLimitMs - totalUsage).toLong()
                        val remainingSecs = Math.max(1, Math.min(10, ((remainingMs + 999) / 1000).toInt()))
                        showCountdownOverlay(packageName, remainingSecs)
                    } else if (totalUsage < (effectiveLimitMs - 10000.0)) {
                        removeCountdownOverlay()
                    }
                    return
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error checking countdown", e)
        }
    }

    private fun showCountdownOverlay(packageName: String, remainingSecs: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            return
        }

        // Avoid competing countdown timers if already active for this package
        if (isCountdownShowing && countdownPackage == packageName) {
            return
        }

        val action = Runnable {
            try {
                mainHandler.removeCallbacks(countdownRunnable)
                if (countdownOverlayView != null) {
                    try {
                        windowManager?.removeView(countdownOverlayView)
                    } catch (e: Exception) {
                        Log.w(TAG, "countdownOverlayView was not attached", e)
                    }
                    countdownOverlayView = null
                }
                isCountdownShowing = false

                countdownPackage = packageName
                countdownSeconds = remainingSecs
                countdownDeadlineMs = SystemClock.elapsedRealtime() + (remainingSecs * 1000L)

                var targetAppName = packageName
                try {
                    val appInfo = packageManager.getApplicationInfo(packageName, 0)
                    targetAppName = packageManager.getApplicationLabel(appInfo).toString()
                } catch (e: Exception) {
                    targetAppName = packageName
                }
                countdownAppName = targetAppName

                val density = resources.displayMetrics.density
                val dark = isNativeDark()
                val themeColors = getNativeThemeColors()
                val surfaceColor = Color.parseColor(if (dark) "#121212" else "#FFFFFF")
                val accentFillColor = Color.parseColor(themeColors.fill)
                val accentTextColor = Color.parseColor(if (dark) themeColors.fill else themeColors.borderDark)
                val layout = FrameLayout(this).apply {
                    background = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.OVAL
                        setColor(surfaceColor)
                        setStroke((2 * density).toInt(), accentFillColor)
                    }
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }
                val numText = TextView(this).apply {
                    text = countdownSeconds.toString()
                    setTextColor(accentTextColor)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
                    typeface = nativeFont(true)
                    includeFontPadding = false
                    gravity = Gravity.CENTER
                }
                countdownTv = numText
                layout.addView(numText, FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                }

                val widthPx = (52 * density).toInt()
                val params = WindowManager.LayoutParams(
                    widthPx,
                    widthPx,
                    layoutType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.LEFT
                    x = (12 * density).toInt()
                    val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
                    val statusBarHeight = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else (24 * density).toInt()
                    y = statusBarHeight + (12 * density).toInt()
                }

                windowManager?.addView(layout, params)
                countdownOverlayView = layout
                isCountdownShowing = true

                playCountdownTickFeedback()
                mainHandler.postDelayed(countdownRunnable, 1000L)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to display countdown overlay", e)
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    private fun removeCountdownOverlay() {
        mainHandler.removeCallbacks(countdownRunnable)
        isCountdownShowing = false
        countdownPackage = null
        countdownTv = null
        countdownToneGen?.release()
        countdownToneGen = null
        val action = Runnable {
            try {
                if (countdownOverlayView != null) {
                    windowManager?.removeView(countdownOverlayView)
                    countdownOverlayView = null
                }
                isCountdownShowing = false
                countdownPackage = null
                countdownAppName = null
                countdownToneGen?.release()
                countdownToneGen = null
            } catch (e: Exception) {
                Log.w(TAG, "Error removing countdown overlay", e)
            }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    fun refreshNotificationPreferences() {
        val enabled = SecurityHelper.getAppPrefs(this).getBoolean("notif_status_enabled", true)
        if (!enabled) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                } else {
                    @Suppress("DEPRECATION")
                    stopForeground(true)
                }
            } catch (_: Exception) {}
            BlackoutNotificationManager.updateStatusBarNotification(this, false)
        } else {
            promoteToForegroundIfAllowed()
        }
    }

    fun resetDailyUsage() {
        sessionUsageMap.clear()
        currentSessionStartTime = System.currentTimeMillis()
    }

    fun handleBankingExclusionsUpdated() {
        mainHandler.post {
            val fg = currentForegroundPackage
            if (fg != null && SecurityHelper.isPackageExcludedFromEnforcement(this, fg)) {
                hideOverlay()
                removeCountdownOverlay()
            }
        }
    }

    fun pauseAndDisable() {
        SecurityHelper.getAppPrefs(this).edit().putBoolean("enforcement_paused", false).apply()
    }
}
