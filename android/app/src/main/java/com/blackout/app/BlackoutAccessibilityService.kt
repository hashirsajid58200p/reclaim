package com.blackout.app

import android.accessibilityservice.AccessibilityService
import android.app.NotificationChannel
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

    // Blocked Overlay UI element references (Approved Screenshot 2)
    private var tagTextView: TextView? = null
    private var headlineTextView: TextView? = null
    private var subtitleTextView: TextView? = null
    private var usageStatsTextView: TextView? = null
    private var progressBarFillView: View? = null
    private var dateNumberTextView: TextView? = null
    private var lockBadgeView: FrameLayout? = null
    private var homeButtonRef: Button? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    private var overlayShownTime: Long = 0L
    private var isTransitioningToHome = false
    private var lastBlockedPackage: String? = null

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

    // Monotonic 10-Second Countdown Overlay State
    private var countdownOverlayView: View? = null
    private var isCountdownShowing = false
    private var countdownPackage: String? = null
    private var countdownAppName: String? = null
    private var countdownDeadlineMs: Long = 0L
    private var countdownSeconds = 10
    private var countdownTv: TextView? = null
    private var countdownSubTv: TextView? = null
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

    private val safetyTimeoutRunnable = Runnable {
        Log.w(TAG, "safetyTimeoutRunnable: 10s fallback timeout reached, dismissing overlay")
        hideOverlay()
        cancelLockedAppNotification()
        isTransitioningToHome = false
        lastBlockedPackage = null
    }

    private val countdownRunnable = object : Runnable {
        override fun run() {
            if (!isCountdownShowing || countdownPackage == null) return

            val now = System.currentTimeMillis()
            val remaining = Math.max(0, ((countdownDeadlineMs - now + 999) / 1000).toInt())
            countdownSeconds = remaining

            if (countdownSeconds <= 0) {
                val targetPkg = countdownPackage ?: ""
                removeCountdownOverlay()
                enforceBlock(targetPkg)
            } else {
                playCountdownTickFeedback()
                countdownTv?.text = countdownSeconds.toString()
                val appLabel = countdownAppName ?: "App"
                countdownSubTv?.text = "$appLabel locks in ${countdownSeconds}s"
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
                    return
                }

                val activePkg = currentForegroundPackage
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
                        if (overlayView?.visibility == View.VISIBLE) {
                            val elapsed = System.currentTimeMillis() - overlayShownTime
                            if (isTransitioningToHome || elapsed >= 5000L) {
                                hideOverlay()
                                removeCountdownOverlay()
                                cancelLockedAppNotification()
                            }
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
        createNotificationChannel()
        SecurityHelper.restoreLockedApps(this)
        mainHandler.post(safetyNetRunnable)
        Log.i(TAG, "BlackoutAccessibilityService connected successfully")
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
            if (overlayView?.visibility == View.VISIBLE && !isTransitioningToHome) {
                val elapsed = System.currentTimeMillis() - overlayShownTime
                if (elapsed >= 5000L) {
                    hideOverlay()
                    removeCountdownOverlay()
                    cancelLockedAppNotification()
                    lastBlockedPackage = null
                }
            }
            return
        }

        // 3. Ignore system UI popups
        if (eventPkg.contains("systemui") || eventPkg.contains("navigationbar")) return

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
                cancelLockedAppNotification()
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
                hideOverlay()
                cancelLockedAppNotification()
            }
            checkCountdownIfAboutToBlock(eventPkg)
        }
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
                        lockedPackages.remove(packageName)
                        return false
                    }

                    val scheduleType = itemObj.optString("scheduleType", "everyday")
                    if (!SecurityHelper.isScheduleActiveToday(scheduleType)) {
                        lockedPackages.remove(packageName)
                        return false
                    }

                    val isLocked = itemObj.optBoolean("isLocked", false)
                    if (isLocked || lockedPackages.contains(packageName)) {
                        return true
                    }

                    val dailyLimitMs = itemObj.optDouble("dailyLimitMs", 0.0)
                    val weekendLimitMs = itemObj.optDouble("weekendLimitMs", 0.0)
                    val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(dailyLimitMs, weekendLimitMs)
                    val initialUsageMs = itemObj.optDouble("initialUsageMs", 0.0)

                    if (effectiveLimitMs > 0) {
                        val liveUsage = SecurityHelper.getTodayPackageUsage(this, packageName)
                        val elapsedUsage = Math.max(0.0, liveUsage.toDouble() - initialUsageMs)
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
     * Initializes the Blocked App Overlay matching Approved Screenshot 2.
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

        // Root fullscreen layout (Charcoal dark surface #121212)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#121212"))
            val padH = (24 * density).toInt()
            val padV = (36 * density).toInt()
            setPadding(padH, padV, padH, padV)
            isClickable = true
            isFocusable = true
            setOnTouchListener { _, _ -> true }
            visibility = View.GONE
        }

        // Top Brand Title: "Blackout"
        val brandTitle = TextView(this).apply {
            text = "Blackout"
            setTextColor(Color.parseColor("#8E8E93"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.START
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (32 * density).toInt()
            }
        }
        root.addView(brandTitle)

        // Center Content Container
        val centerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            ).apply {
                gravity = Gravity.CENTER
            }
        }

        // 1. Calendar Card Graphic with circular lock badge (72dp x 72dp)
        val calendarContainer = FrameLayout(this).apply {
            val sizePx = (76 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(sizePx, sizePx).apply {
                bottomMargin = (24 * density).toInt()
            }
        }

        // Base calendar card (white rounded rect)
        val calendarCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 16f * density
                setColor(Color.WHITE)
            }
            background = bg
            layoutParams = FrameLayout.LayoutParams(
                (68 * density).toInt(),
                (68 * density).toInt()
            ).apply {
                gravity = Gravity.TOP or Gravity.START
            }
        }

        // Red top header bar on calendar
        val redTopBar = View(this).apply {
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadii = floatArrayOf(
                    16f * density, 16f * density,
                    16f * density, 16f * density,
                    0f, 0f, 0f, 0f
                )
                setColor(Color.parseColor("#E65050"))
            }
            background = bg
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (20 * density).toInt()
            )
        }
        calendarCard.addView(redTopBar)

        val dayNum = Calendar.getInstance().get(Calendar.DAY_OF_MONTH)
        val dayNumTv = TextView(this).apply {
            text = dayNum.toString()
            setTextColor(Color.parseColor("#1C1C1E"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            )
        }
        dateNumberTextView = dayNumTv
        calendarCard.addView(dayNumTv)
        calendarContainer.addView(calendarCard)

        // Lock Badge overlaid bottom-right
        val lockBadge = FrameLayout(this).apply {
            val badgeSize = (28 * density).toInt()
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.OVAL
                setColor(Color.parseColor("#E8A08F"))
            }
            background = bg
            layoutParams = FrameLayout.LayoutParams(badgeSize, badgeSize).apply {
                gravity = Gravity.BOTTOM or Gravity.END
            }
        }
        val lockIconTv = TextView(this).apply {
            text = "🔒"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            gravity = Gravity.CENTER
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        lockBadge.addView(lockIconTv)
        lockBadgeView = lockBadge
        calendarContainer.addView(lockBadge)
        centerContainer.addView(calendarContainer)

        // 2. Tag: "DAILY LIMIT REACHED"
        val tagTv = TextView(this).apply {
            text = "DAILY LIMIT REACHED"
            setTextColor(Color.parseColor("#E8A08F"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            letterSpacing = 0.08f
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (10 * density).toInt()
            }
        }
        tagTextView = tagTv
        centerContainer.addView(tagTv)

        // 3. Headline: "{AppName} is paused"
        val headlineTv = TextView(this).apply {
            text = "App is paused"
            setTextColor(Color.parseColor("#FFFFFF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        headlineTextView = headlineTv
        centerContainer.addView(headlineTv)

        // 4. Subtitle: "You've used your daily allowance."
        val subtitleTv = TextView(this).apply {
            text = "You've used your daily allowance."
            setTextColor(Color.parseColor("#9E9E9E"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (28 * density).toInt()
            }
        }
        subtitleTextView = subtitleTv
        centerContainer.addView(subtitleTv)

        // 5. Usage Card Container (#1E1E1E)
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 16f * density
                setColor(Color.parseColor("#1E1E1E"))
            }
            background = bg
            val p = (18 * density).toInt()
            setPadding(p, p, p, p)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (24 * density).toInt()
            }
        }

        // Card Row 1: Today's usage
        val row1 = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val usageLabelTv = TextView(this).apply {
            text = "Today's usage"
            setTextColor(Color.parseColor("#AAAAAA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val usageValTv = TextView(this).apply {
            text = "30m / 30m"
            setTextColor(Color.parseColor("#FFFFFF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.END
        }
        usageStatsTextView = usageValTv
        row1.addView(usageLabelTv)
        row1.addView(usageValTv)
        card.addView(row1)

        // Progress Bar
        val progressTrack = FrameLayout(this).apply {
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 4f * density
                setColor(Color.parseColor("#2E2E2E"))
            }
            background = bg
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (7 * density).toInt()
            ).apply {
                topMargin = (10 * density).toInt()
                bottomMargin = (16 * density).toInt()
            }
        }
        val progressFill = View(this).apply {
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 4f * density
                setColor(Color.parseColor("#E8A08F"))
            }
            background = bg
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        progressBarFillView = progressFill
        progressTrack.addView(progressFill)
        card.addView(progressTrack)

        // Divider
        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#2A2A2A"))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (1 * density).toInt()
            ).apply {
                bottomMargin = (14 * density).toInt()
            }
        }
        card.addView(divider)

        // Card Row 2: Clock & Unlocks at midnight 12:00 AM
        val row2 = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val clockIcon = TextView(this).apply {
            text = "🕒"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setPadding(0, 0, (8 * density).toInt(), 0)
        }
        val unlockLabelTv = TextView(this).apply {
            text = "Unlocks at midnight"
            setTextColor(Color.parseColor("#AAAAAA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val unlockTimeTv = TextView(this).apply {
            text = "12:00 AM"
            setTextColor(Color.parseColor("#FFFFFF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            gravity = Gravity.END
        }
        row2.addView(clockIcon)
        row2.addView(unlockLabelTv)
        row2.addView(unlockTimeTv)
        card.addView(row2)

        centerContainer.addView(card)

        // 6. Action Button: "Go to Home screen"
        val themeColors = getNativeThemeColors()
        val homeBtn = Button(this).apply {
            text = "Go to Home screen"
            setTextColor(Color.parseColor(themeColors.onFill))
            val btnBg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = 14f * density
                setColor(Color.parseColor(themeColors.fill))
            }
            background = btnBg
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            minHeight = (52 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (52 * density).toInt()
            )
            setOnClickListener {
                Log.i(TAG, "User explicitly tapped Go to Home screen")
                mainHandler.removeCallbacks(autoDismissRunnable)
                isTransitioningToHome = true
                sendToHome()
            }
        }
        homeButtonRef = homeBtn
        centerContainer.addView(homeBtn)

        // 7. Footer: "Available again tomorrow."
        val footerTv = TextView(this).apply {
            text = "Available again tomorrow."
            setTextColor(Color.parseColor("#777777"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = (14 * density).toInt()
            }
        }
        centerContainer.addView(footerTv)

        root.addView(centerContainer)

        try {
            windowManager?.addView(root, params)
            overlayView = root
            Log.d(TAG, "Initialized approved Blocked App Overlay matching Screenshot 2 (initial: GONE)")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to attach overlay view to WindowManager", e)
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

            val themeColors = getNativeThemeColors()

            // Update theme accent colors on badge, button, progress fill, and tag
            (homeButtonRef?.background as? android.graphics.drawable.GradientDrawable)?.setColor(Color.parseColor(themeColors.fill))
            homeButtonRef?.setTextColor(Color.parseColor(themeColors.onFill))
            (lockBadgeView?.background as? android.graphics.drawable.GradientDrawable)?.setColor(Color.parseColor(themeColors.fill))
            (progressBarFillView?.background as? android.graphics.drawable.GradientDrawable)?.setColor(Color.parseColor(themeColors.fill))
            tagTextView?.setTextColor(Color.parseColor(themeColors.fill))

            // Update current date number on calendar icon
            val currentDayNum = Calendar.getInstance().get(Calendar.DAY_OF_MONTH)
            dateNumberTextView?.text = currentDayNum.toString()

            // Calculate usage / allowance string
            var usageStr = "30m / 30m"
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
                            val limitMin = Math.round(effectiveLimitMs / 60000.0).toInt()
                            usageStr = "${limitMin}m / ${limitMin}m"
                            break
                        }
                    }
                }
            } catch (e: Exception) {}
            usageStatsTextView?.text = usageStr

            when (mode) {
                BlockMode.FOCUS_SESSION -> {
                    tagTextView?.text = "FOCUS SESSION"
                    headlineTextView?.text = "Focus session active"
                    subtitleTextView?.text = "$targetAppName is locked during your focus session."
                }
                BlockMode.CATEGORY_LIMIT -> {
                    tagTextView?.text = "CATEGORY LIMIT REACHED"
                    headlineTextView?.text = "$targetAppName is paused"
                    subtitleTextView?.text = "Category limit reached for ${extraInfo.ifEmpty { "bundle" }}."
                }
                BlockMode.DOWNTIME -> {
                    tagTextView?.text = "QUIET HOURS ACTIVE"
                    headlineTextView?.text = "$targetAppName is paused"
                    subtitleTextView?.text = "This app is restricted during quiet hours."
                }
                BlockMode.DAILY_LIMIT -> {
                    tagTextView?.text = "DAILY LIMIT REACHED"
                    headlineTextView?.text = "$targetAppName is paused"
                    subtitleTextView?.text = "You've used your daily allowance."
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
                    val initialUsageMs = itemObj.optDouble("initialUsageMs", 0.0)
                    val totalUsage = Math.max(0.0, liveUsageMs - initialUsageMs)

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
                countdownDeadlineMs = System.currentTimeMillis() + (remainingSecs * 1000L)

                var targetAppName = packageName
                try {
                    val appInfo = packageManager.getApplicationInfo(packageName, 0)
                    targetAppName = packageManager.getApplicationLabel(appInfo).toString()
                } catch (e: Exception) {
                    targetAppName = packageName
                }
                countdownAppName = targetAppName

                val density = resources.displayMetrics.density
                val layout = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    val bgDrawable = android.graphics.drawable.GradientDrawable().apply {
                        shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                        cornerRadius = 12f * density
                        setColor(Color.parseColor("#EE181818"))
                        setStroke((1f * density).toInt(), Color.parseColor("#3B3B3B"))
                    }
                    background = bgDrawable
                    val padH = (24 * density).toInt()
                    val padV = (16 * density).toInt()
                    setPadding(padH, padV, padH, padV)
                }

                val tagText = TextView(this).apply {
                    text = "LIMIT ENDING SOON"
                    setTextColor(Color.parseColor("#E8A08F"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    letterSpacing = 0.08f
                }
                layout.addView(tagText)

                val numText = TextView(this).apply {
                    text = countdownSeconds.toString()
                    setTextColor(Color.parseColor("#FFFFFF"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 36f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setPadding(0, 4, 0, 4)
                }
                countdownTv = numText
                layout.addView(numText)

                val subText = TextView(this).apply {
                    text = "$targetAppName locks in ${countdownSeconds}s"
                    setTextColor(Color.parseColor("#B0B0B0"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                }
                countdownSubTv = subText
                layout.addView(subText)

                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                }

                val widthPx = (280 * density).toInt()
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
                    y = (60 * density).toInt()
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
                cancelLockedAppNotification()
            }
        }
    }

    fun pauseAndDisable() {
        mainHandler.post {
            hideOverlay()
            removeCountdownOverlay()
            cancelLockedAppNotification()
            mainHandler.removeCallbacksAndMessages(null)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    disableSelf()
                    Log.i(TAG, "disableSelf() called successfully to pause AccessibilityService for banking")
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to call disableSelf()", e)
                }
            }
        }
    }
}
