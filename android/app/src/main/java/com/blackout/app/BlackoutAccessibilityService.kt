package com.blackout.app

import android.accessibilityservice.AccessibilityService
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import java.util.Calendar

class BlackoutAccessibilityService : AccessibilityService() {

    companion object {
        private const val TAG = "BlackoutAccessibility"
        const val NOTIFICATION_CHANNEL_ID = "blackout_channel"
        const val NOTIFICATION_ID = 1001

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
    private var stampBoxView: LinearLayout? = null
    private var stampTv: TextView? = null
    private var titleTv: TextView? = null
    private var appNameTextView: TextView? = null
    private var warningTextView: TextView? = null
    private var homeButtonRef: Button? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    data class ThemeColorSet(val fill: String, val onFill: String, val containerDark: String, val borderDark: String)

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

    // 10-Second Countdown Overlay State
    private var countdownOverlayView: View? = null
    private var isCountdownShowing = false
    private var countdownPackage: String? = null
    private var countdownSeconds = 10
    private var countdownTv: TextView? = null
    private var countdownSubTv: TextView? = null

    private fun isPackageTracked(packageName: String): Boolean {
        try {
            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null) ?: return false
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val itemObj = jsonArray.optJSONObject(i) ?: continue
                if (itemObj.optString("packageName") == packageName) {
                    return true
                }
            }
        } catch (e: Exception) {}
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
                getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator
            } ?: return

            if (!vibrator.hasVibrator()) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val timings = longArrayOf(0, 40, 50, 70)
                val amplitudes = intArrayOf(0, 220, 0, 255)
                val effect = android.os.VibrationEffect.createWaveform(timings, amplitudes, -1)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val attrs = android.os.VibrationAttributes.Builder()
                        .setUsage(android.os.VibrationAttributes.USAGE_HARDWARE_FEEDBACK)
                        .build()
                    vibrator.vibrate(effect, attrs)
                } else {
                    vibrator.vibrate(effect)
                }
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(longArrayOf(0, 40, 50, 70), -1)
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
                    Log.e(TAG, "Failed to launch home intent fallback", e)
                }
            }
        } else {
            Log.i(TAG, "performGlobalAction(GLOBAL_ACTION_HOME) succeeded")
        }
        return success
    }

    enum class BlockMode {
        DAILY_LIMIT,
        DOWNTIME,
        FOCUS_SESSION,
        CATEGORY_LIMIT
    }

    private fun enforceBlock(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        Log.i(TAG, "enforceBlock triggered for package: $packageName (mode=$mode, extra=$extraInfo)")
        removeCountdownOverlay()
        if (mode == BlockMode.DAILY_LIMIT) {
            lockedPackages.add(packageName)
            SecurityHelper.lockPackage(applicationContext, packageName)
            notifyLockedAppIfApplicable(packageName)
        }
        triggerOverlayHaptic()
        showOverlay(packageName, mode, extraInfo)

        isTransitioningToHome = true
        lastBlockedPackage = packageName

        mainHandler.removeCallbacks(hideOverlayRunnable)
        sendToHome()

        mainHandler.removeCallbacks(safetyTimeoutRunnable)
        mainHandler.postDelayed(safetyTimeoutRunnable, 5000L)
    }

    private fun enforceBlock(packageName: String, isDowntime: Boolean) {
        enforceBlock(packageName, if (isDowntime) BlockMode.DOWNTIME else BlockMode.DAILY_LIMIT)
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
            val jsonString = prefs.getString("locked_apps_json", null) ?: return ""
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val item = jsonArray.optJSONObject(i) ?: continue
                if (item.optString("packageName") == packageName) {
                    return item.optString("category", "")
                }
            }
        } catch (e: Exception) {}
        return ""
    }

    private fun isIgnoredPackage(packageName: String): Boolean {
        val lower = packageName.lowercase()
        return lower == "com.blackout.app" ||
                lower.startsWith("com.blackout") ||
                lower == "com.timecell.app" ||
                lower.startsWith("com.timecell") ||
                lower.contains("systemui") ||
                lower.contains("navigationbar")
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

    private var isTransitioningToHome = false
    private var lastBlockedPackage: String? = null

    private val hideOverlayRunnable = Runnable {
        Log.i(TAG, "hideOverlayRunnable: dismissing overlay")
        hideOverlay()
        cancelLockedAppNotification()
        isTransitioningToHome = false
        lastBlockedPackage = null
    }

    private val safetyTimeoutRunnable = Runnable {
        Log.w(TAG, "safetyTimeoutRunnable: 5s timeout reached without launcher confirmation, dismissing overlay")
        hideOverlay()
        cancelLockedAppNotification()
        isTransitioningToHome = false
        lastBlockedPackage = null
    }

    private val countdownRunnable = object : Runnable {
        override fun run() {
            if (!isCountdownShowing || countdownPackage == null) return

            countdownSeconds--
            if (countdownSeconds <= 0) {
                val targetPkg = countdownPackage ?: ""
                enforceBlock(targetPkg)
            } else {
                countdownTv?.text = countdownSeconds.toString()
                countdownSubTv?.text = "Daily limit ends in ${countdownSeconds}s"
                mainHandler.postDelayed(this, 1000L)
            }
        }
    }

    private val safetyNetRunnable = object : Runnable {
        override fun run() {
            try {
                if (!isTransitioningToHome) {
                    val activePkg = rootInActiveWindow?.packageName?.toString() ?: currentForegroundPackage
                    if (activePkg != null && !isIgnoredPackage(activePkg)) {
                        if (isLauncherOrHome(activePkg)) {
                            if (overlayView?.visibility == View.VISIBLE) {
                                hideOverlay()
                                removeCountdownOverlay()
                                cancelLockedAppNotification()
                            }
                        } else if (SecurityHelper.isDowntimeActive(this@BlackoutAccessibilityService) && isPackageTracked(activePkg)) {
                            Log.w(TAG, "Safety net detected active Night Watch package: $activePkg")
                            enforceBlock(activePkg, isDowntime = true)
                        } else if (isAppBlocked(activePkg)) {
                            Log.w(TAG, "Safety net detected active blocked package: $activePkg")
                            enforceBlock(activePkg, isDowntime = false)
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

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        serviceInfo = serviceInfo.apply {
            flags = flags or android.accessibilityservice.AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
            notificationTimeout = 0L
        }
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        initOverlayView()
        SecurityHelper.scheduleMidnightReset(this)
        mainHandler.post(safetyNetRunnable)
        Log.d(TAG, "Blackout Accessibility Service connected successfully")
    }

    fun resetDailyUsage() {
        try {
            currentSessionStartTime = 0L
            currentForegroundPackage = null
            isTransitioningToHome = false
            lastBlockedPackage = null
            mainHandler.removeCallbacks(hideOverlayRunnable)
            mainHandler.removeCallbacks(safetyTimeoutRunnable)
            hideOverlay()
            removeCountdownOverlay()
            cancelLockedAppNotification()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return

        Log.i(TAG, "onAccessibilityEvent: pkg=$pkg, isTransitioningToHome=$isTransitioningToHome")

        // 1. If user opened Blackout itself, dismiss overlay if open
        if (isIgnoredPackage(pkg)) {
            if (isTransitioningToHome) {
                Log.d(TAG, "Ignoring self package event during transition to home")
                return
            }
            if (overlayView?.visibility == View.VISIBLE || isCountdownShowing) {
                hideOverlay()
                removeCountdownOverlay()
                cancelLockedAppNotification()
                lastBlockedPackage = null
            }
            return
        }

        // 2. Ignore system UI popups
        if (pkg.contains("systemui") || pkg.contains("navigationbar")) return

        // 3. User changed foreground package: dismiss countdown for previous package immediately
        if (isCountdownShowing && countdownPackage != pkg) {
            removeCountdownOverlay()
        }

        currentForegroundPackage = pkg
        currentSessionStartTime = System.currentTimeMillis()

        // 4. User arrived at Launcher/Home
        if (isLauncherOrHome(pkg)) {
            Log.i(TAG, "Arrived at launcher: $pkg, isTransitioningToHome=$isTransitioningToHome")
            removeCountdownOverlay()
            if (isTransitioningToHome) {
                mainHandler.removeCallbacks(safetyTimeoutRunnable)
                mainHandler.removeCallbacks(hideOverlayRunnable)
                mainHandler.postDelayed(hideOverlayRunnable, 400L)
            } else if (overlayView?.visibility == View.VISIBLE) {
                hideOverlay()
                cancelLockedAppNotification()
            }
            return
        }

        // 5. Check if Manual Focus Session is active
        if (SecurityHelper.isFocusSessionActive(this)) {
            if (!isIgnoredPackage(pkg) && !isLauncherOrHome(pkg) && !isDialerOrEmergency(pkg)) {
                Log.i(TAG, "Focus session active, blocking package: $pkg")
                enforceBlock(pkg, BlockMode.FOCUS_SESSION)
                return
            }
        }

        // 6. Check if Night Watch scheduled downtime is active
        if (SecurityHelper.isDowntimeActive(this) && isPackageTracked(pkg)) {
            Log.i(TAG, "Night Watch scheduled downtime active for $pkg, triggering enforceBlock")
            enforceBlock(pkg, BlockMode.DOWNTIME)
            return
        }

        // 7. Check Category Bundle Limit
        val appCategory = getPackageCategory(pkg)
        if (appCategory.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this, appCategory)) {
            Log.i(TAG, "Category bundle limit reached for $appCategory, blocking $pkg")
            enforceBlock(pkg, BlockMode.CATEGORY_LIMIT, appCategory)
            return
        }

        // 8. Check if app is blocked by daily limit
        if (isAppBlocked(pkg)) {
            Log.i(TAG, "App is blocked: $pkg, triggering enforceBlock")
            enforceBlock(pkg, BlockMode.DAILY_LIMIT)
        } else {
            if (overlayView?.visibility == View.VISIBLE && lastBlockedPackage != pkg && !isTransitioningToHome) {
                hideOverlay()
                cancelLockedAppNotification()
            }
            checkCountdownIfAboutToBlock(pkg)
        }
    }

    private fun isAppBlocked(packageName: String): Boolean {
        try {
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

                    if (lockExpirationTimestamp > 0L && now >= lockExpirationTimestamp) {
                        // Lock expired
                        Log.d(TAG, "Lock expired for $packageName. Allowing access.")
                        lockedPackages.remove(packageName)
                        return false
                    }

                    val scheduleType = itemObj.optString("scheduleType", "everyday")
                    if (!SecurityHelper.isScheduleActiveToday(scheduleType)) {
                        lockedPackages.remove(packageName)
                        return false
                    }

                    // Schedule is active and not expired: if in-memory lockedPackages contains it or isLocked flag is set
                    val isLocked = itemObj.optBoolean("isLocked", false)
                    if (isLocked || lockedPackages.contains(packageName)) {
                        return true
                    }

                    val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    var usedTodayMs = itemObj.optDouble("usedTodayMs", 0.0)
                    val initialUsageMs = itemObj.optDouble("initialUsageMs", 0.0)

                    if (effectiveLimitMs > 0) {
                        val liveUsage = SecurityHelper.getTodayPackageUsage(this, packageName)
                        val liveElapsed = Math.max(0.0, liveUsage.toDouble() - initialUsageMs)
                        if (liveElapsed > usedTodayMs) {
                            usedTodayMs = liveElapsed
                        }
                    }

                    val currentElapsed = Math.max(0.0, usedTodayMs)
                    if (effectiveLimitMs > 0 && currentElapsed >= effectiveLimitMs) {
                        lockedPackages.add(packageName)
                        return true
                    } else {
                        lockedPackages.remove(packageName)
                        return false
                    }
                }
            }
            lockedPackages.remove(packageName)
        } catch (e: Exception) {
            Log.e(TAG, "Error parsing locked_apps_json", e)
        }
        return false
    }

    private fun initOverlayView() {
        if (overlayView != null) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            Log.w(TAG, "Overlay permission not granted")
            return
        }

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
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
        }
        overlayParams = params

        val density = resources.displayMetrics.density

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#151515")) // Charcoal Canvas
            setPadding((32 * density).toInt(), (32 * density).toInt(), (32 * density).toInt(), (32 * density).toInt())
            isClickable = true
            isFocusable = true
            setOnTouchListener { _, _ -> true }
            visibility = View.GONE
        }

        val iconBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            val drawable = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 8f * density
                setColor(Color.parseColor("#382025"))
                setStroke((1f * density).toInt(), Color.parseColor("#E06A78"))
            }
            background = drawable
            val padH = (16 * density).toInt()
            val padV = (8 * density).toInt()
            setPadding(padH, padV, padH, padV)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (28 * density).toInt()
            }
        }
        val stampText = TextView(this).apply {
            text = "DAILY LIMIT REACHED"
            setTextColor(Color.parseColor("#F0A6AF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            letterSpacing = 0.05f
        }
        stampBoxView = iconBox
        stampTv = stampText
        iconBox.addView(stampText)
        layout.addView(iconBox)

        // Title: Blackout
        val titleText = TextView(this).apply {
            text = "Blackout"
            setTextColor(Color.parseColor("#F5F5F2"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            letterSpacing = 0.02f
        }
        titleTv = titleText
        layout.addView(titleText)

        appNameTextView = TextView(this).apply {
            text = "App is locked"
            setTextColor(Color.parseColor("#F5F5F2"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(0, (14 * density).toInt(), 0, (8 * density).toInt())
        }
        layout.addView(appNameTextView)

        warningTextView = TextView(this).apply {
            text = "You've reached your daily limit for this app.\nIt will unlock automatically at midnight."
            setTextColor(Color.parseColor("#B8B8B5"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            setPadding(0, (8 * density).toInt(), 0, (36 * density).toInt())
            setLineSpacing(10f, 1.15f)
        }
        layout.addView(warningTextView)

        val initialTheme = getNativeThemeColors()
        val homeButton = Button(this).apply {
            text = "Go to Home screen"
            setTextColor(Color.parseColor(initialTheme.onFill))
            val btnDrawable = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 12f * density
                setColor(Color.parseColor(initialTheme.fill))
            }
            background = btnDrawable
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            val padH = (32 * density).toInt()
            val padV = (14 * density).toInt()
            setPadding(padH, padV, padH, padV)
            minHeight = (48 * density).toInt()
            setOnClickListener {
                isTransitioningToHome = true
                sendToHome()
                mainHandler.removeCallbacks(hideOverlayRunnable)
                mainHandler.postDelayed(hideOverlayRunnable, 400L)
            }
        }
        homeButtonRef = homeButton
        layout.addView(homeButton)

        try {
            windowManager?.addView(layout, params)
            overlayView = layout
            Log.d(TAG, "Persistent overlay view added to WindowManager (initial: GONE)")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to add persistent overlay view to WindowManager", e)
        }
    }

    private fun showOverlay(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        val action = Runnable {
            if (overlayView == null) {
                initOverlayView()
            }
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

            val density = resources.displayMetrics.density
            val themeColors = getNativeThemeColors()

            // Synchronize button styling with current active theme
            (homeButtonRef?.background as? android.graphics.drawable.GradientDrawable)?.setColor(Color.parseColor(themeColors.fill))
            homeButtonRef?.setTextColor(Color.parseColor(themeColors.onFill))

            when (mode) {
                BlockMode.FOCUS_SESSION -> {
                    val drawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 8f * density
                        setColor(Color.parseColor(themeColors.containerDark))
                        setStroke((1f * density).toInt(), Color.parseColor(themeColors.borderDark))
                    }
                    stampBoxView?.background = drawable
                    stampTv?.text = "FOCUS SESSION"
                    stampTv?.setTextColor(Color.parseColor(themeColors.fill))
                    titleTv?.text = "Focus Session"
                    appNameTextView?.text = "$targetAppName is locked"
                    warningTextView?.text = "Focus session in progress.\nNon-essential applications are locked."
                }
                BlockMode.CATEGORY_LIMIT -> {
                    val drawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 8f * density
                        setColor(Color.parseColor("#382025"))
                        setStroke((1f * density).toInt(), Color.parseColor("#E06A78"))
                    }
                    stampBoxView?.background = drawable
                    stampTv?.text = "CATEGORY QUOTA"
                    stampTv?.setTextColor(Color.parseColor("#F0A6AF"))
                    titleTv?.text = "Blackout"
                    appNameTextView?.text = "$targetAppName is locked"
                    warningTextView?.text = "Collective limit for '${extraInfo.ifEmpty { "bundle" }}' reached.\nAll apps in this category are locked until midnight."
                }
                BlockMode.DOWNTIME -> {
                    val drawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 8f * density
                        setColor(Color.parseColor(themeColors.containerDark))
                        setStroke((1f * density).toInt(), Color.parseColor(themeColors.borderDark))
                    }
                    stampBoxView?.background = drawable
                    stampTv?.text = "DOWNTIME ACTIVE"
                    stampTv?.setTextColor(Color.parseColor(themeColors.fill))
                    titleTv?.text = "Night Watch"
                    appNameTextView?.text = "$targetAppName is paused"
                    val windowStr = SecurityHelper.getDowntimeWindowString(this)
                    warningTextView?.text = "Night Watch is active ($windowStr).\nThis app is restricted during quiet hours."
                }
                BlockMode.DAILY_LIMIT -> {
                    val drawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 8f * density
                        setColor(Color.parseColor("#382025"))
                        setStroke((1f * density).toInt(), Color.parseColor("#E06A78"))
                    }
                    stampBoxView?.background = drawable
                    stampTv?.text = "DAILY LIMIT REACHED"
                    stampTv?.setTextColor(Color.parseColor("#F0A6AF"))
                    titleTv?.text = "Blackout"
                    appNameTextView?.text = "$targetAppName is locked"
                    warningTextView?.text = "You've reached your daily limit for $targetAppName.\nIt will unlock automatically at midnight."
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
                    Log.e(TAG, "Failed to update overlay params to visible", e)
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
                    Log.e(TAG, "Failed to update overlay params to gone", e)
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

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "App Locks",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Ongoing notification showing active app lock status and time remaining"
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun updateLockedAppNotification(appName: String, usedMs: Long, limitMs: Long) {
        try {
            val progress = if (limitMs > 0) ((usedMs.toDouble() / limitMs) * 100).toInt().coerceIn(0, 100) else 100
            val remainingMs = Math.max(0, limitMs - usedMs)
            val remainingMin = Math.max(0, Math.ceil(remainingMs / 60000.0).toInt())

            val textContent = if (remainingMs <= 0 || progress >= 100) {
                "100% used • Locked until midnight"
            } else {
                "$progress% used • $remainingMin mins remaining"
            }

            val builder = NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
                .setSmallIcon(R.drawable.blackout_notification)
                .setContentTitle("$appName Locked")
                .setContentText(textContent)
                .setProgress(100, progress, false)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)

            val manager = getSystemService(NotificationManager::class.java)
            manager?.notify(NOTIFICATION_ID, builder.build())
        } catch (e: Exception) {
            Log.e(TAG, "Error updating notification", e)
        }
    }

    private fun cancelLockedAppNotification() {
        try {
            val manager = getSystemService(NotificationManager::class.java)
            manager?.cancel(NOTIFICATION_ID)
        } catch (e: Exception) {
            Log.e(TAG, "Error canceling notification", e)
        }
    }

    private fun notifyLockedAppIfApplicable(packageName: String) {
        try {
            var appName = packageName
            try {
                val appInfo = packageManager.getApplicationInfo(packageName, 0)
                appName = packageManager.getApplicationLabel(appInfo).toString()
            } catch (e: Exception) {}

            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null)
            if (jsonString != null) {
                val jsonArray = JSONArray(jsonString)
                for (i in 0 until jsonArray.length()) {
                    val itemObj = jsonArray.optJSONObject(i) ?: continue
                    if (itemObj.optString("packageName") == packageName) {
                        val usedMs = itemObj.optDouble("usedTodayMs", 0.0).toLong()
                        val limitMs = itemObj.optDouble("dailyLimitMs", 0.0).toLong()
                        updateLockedAppNotification(appName, usedMs, limitMs)
                        return
                    }
                }
            }
            updateLockedAppNotification(appName, 100L, 100L)
        } catch (e: Exception) {
            Log.e(TAG, "Error in notifyLockedAppIfApplicable", e)
        }
    }

    private fun checkCountdownIfAboutToBlock(packageName: String) {
        try {
            val prefs = SecurityHelper.getAppPrefs(this)
            val jsonString = prefs.getString("locked_apps_json", null) ?: return
            val jsonArray = JSONArray(jsonString)
            for (i in 0 until jsonArray.length()) {
                val itemObj = jsonArray.optJSONObject(i) ?: continue
                if (itemObj.optString("packageName") == packageName) {
                    val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    if (effectiveLimitMs <= 0) return

                    val liveUsageMs = SecurityHelper.getTodayPackageUsage(this, packageName).toDouble()
                    val baseUsage = itemObj.optDouble("usedTodayMs", 0.0)
                    val currentSessionTime = if (packageName == currentForegroundPackage && currentSessionStartTime > 0) {
                        (System.currentTimeMillis() - currentSessionStartTime).toDouble()
                    } else {
                        0.0
                    }
                    val totalUsage = Math.max(liveUsageMs, baseUsage + currentSessionTime)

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

        val updateText = Runnable {
            if (isCountdownShowing && countdownPackage == packageName) {
                countdownSeconds = remainingSecs
                countdownTv?.text = countdownSeconds.toString()
                countdownSubTv?.text = "Daily limit ends in ${countdownSeconds}s"
            }
        }

        if (isCountdownShowing && countdownPackage == packageName) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                updateText.run()
            } else {
                mainHandler.post(updateText)
            }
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

                var targetAppName = packageName
                try {
                    val appInfo = packageManager.getApplicationInfo(packageName, 0)
                    targetAppName = packageManager.getApplicationLabel(appInfo).toString().uppercase()
                } catch (e: Exception) {
                    targetAppName = packageName.uppercase()
                }

                val layout = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    val bgDrawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 12f * resources.displayMetrics.density
                        setColor(Color.parseColor("#F0151515"))
                        setStroke((1f * resources.displayMetrics.density).toInt(), Color.parseColor("#3B3B3B"))
                    }
                    background = bgDrawable
                    val padH = (24 * resources.displayMetrics.density).toInt()
                    val padV = (16 * resources.displayMetrics.density).toInt()
                    setPadding(padH, padV, padH, padV)
                }

                val tagText = TextView(this).apply {
                    text = "Limit ending soon"
                    setTextColor(Color.parseColor("#F0A6AF"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    letterSpacing = 0.05f
                }
                layout.addView(tagText)

                val numText = TextView(this).apply {
                    text = countdownSeconds.toString()
                    setTextColor(Color.parseColor("#F5F5F2"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 36f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setPadding(0, 4, 0, 4)
                }
                countdownTv = numText
                layout.addView(numText)

                val subText = TextView(this).apply {
                    text = "$targetAppName locks in ${countdownSeconds}s"
                    setTextColor(Color.parseColor("#B8B8B5"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    letterSpacing = 0.02f
                }
                countdownSubTv = subText
                layout.addView(subText)

                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                }

                val widthPx = (300 * resources.displayMetrics.density).toInt()
                val params = WindowManager.LayoutParams(
                    widthPx,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    layoutType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
                    y = (60 * resources.displayMetrics.density).toInt()
                }

                windowManager?.addView(layout, params)
                countdownOverlayView = layout
                isCountdownShowing = true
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
        val action = Runnable {
            try {
                if (countdownOverlayView != null) {
                    windowManager?.removeView(countdownOverlayView)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to remove countdown overlay", e)
            } finally {
                countdownOverlayView = null
                isCountdownShowing = false
                countdownPackage = null
                countdownTv = null
                countdownSubTv = null
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    override fun onInterrupt() {
        Log.d(TAG, "Accessibility service interrupted")
        hideOverlay()
        removeCountdownOverlay()
        cancelLockedAppNotification()
    }

    override fun onDestroy() {
        super.onDestroy()
        mainHandler.removeCallbacks(safetyNetRunnable)
        mainHandler.removeCallbacks(hideOverlayRunnable)
        mainHandler.removeCallbacks(safetyTimeoutRunnable)
        hideOverlay()
        removeCountdownOverlay()
        cancelLockedAppNotification()
        if (overlayView != null) {
            try {
                windowManager?.removeView(overlayView)
            } catch (e: Exception) {}
            overlayView = null
        }
        instance = null
        Log.d(TAG, "Blackout Accessibility service destroyed")
    }
}
