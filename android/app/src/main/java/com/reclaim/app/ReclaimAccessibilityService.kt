package com.reclaim.app

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.os.Looper
import android.os.PowerManager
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
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import java.util.Calendar

class ReclaimAccessibilityService : AccessibilityService() {

    companion object {
        private const val TAG = "ReclaimAccessibility"

        var lockedPackages: MutableSet<String> = mutableSetOf()
        var instance: ReclaimAccessibilityService? = null
        val appNameCache: java.util.concurrent.ConcurrentHashMap<String, String> = java.util.concurrent.ConcurrentHashMap()

        // Real-time tracking
        var currentForegroundPackage: String? = null
        var currentSessionStartTime: Long = 0L
        var sessionUsageMap: MutableMap<String, Long> = mutableMapOf()
    }

    private var windowManager: WindowManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    private var lastBlockedPackage: String? = null
    private var lastBlockedMode: BlockMode? = null
    private var lastBlockLaunchedAt: Long = 0L

    data class ThemeColorSet(val fill: String, val onFill: String, val containerDark: String, val borderDark: String)
    data class NativeSurfaceSet(
        val canvas: Int,
        val surface: Int,
        val border: Int,
        val primary: Int,
        val secondary: Int
    )

    private fun nativeFont(weight: String = "Regular"): android.graphics.Typeface {
        val assetWeight = when (weight) {
            "SemiBold", "Bold", "Medium" -> weight
            else -> "Regular"
        }
        return try {
            android.graphics.Typeface.createFromAsset(assets, "fonts/Inter-$assetWeight.otf")
        } catch (_: Exception) {
            val style = if (assetWeight == "SemiBold" || assetWeight == "Bold") android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL
            android.graphics.Typeface.create("sans-serif", style)
        }
    }

    private fun isNativeDark(): Boolean {
        val prefs = SecurityHelper.getAppPrefs(this)
        return when (prefs.getString("pref_appearance_mode", "system")) {
            "light" -> false
            "dark" -> true
            else -> (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
        }
    }

    private fun getNativeThemeKey(): String {
        val prefs = SecurityHelper.getAppPrefs(this)
        return (prefs.getString("pref_color_theme", "glacier") ?: "glacier").lowercase()
    }

    private fun getNativeThemeColors(): ThemeColorSet {
        return when (getNativeThemeKey()) {
            "ocean" -> ThemeColorSet("#8ED3CC", "#102D2A", "#1A3B37", "#276862")
            "glacier" -> ThemeColorSet("#9CBFF0", "#142438", "#1F3147", "#315D94")
            "mint" -> ThemeColorSet("#A9D8B2", "#193322", "#1F3826", "#326343")
            "apricot" -> ThemeColorSet("#EDB075", "#302113", "#402816", "#8B4C1F")
            else -> ThemeColorSet("#E8A08F", "#2A1714", "#3B231E", "#965043") // Coral fallback
        }
    }

    private fun getNativeSurfaces(dark: Boolean): NativeSurfaceSet {
        val key = getNativeThemeKey()
        val hexes = if (dark) {
            when (key) {
                "ocean" -> arrayOf("#151D1C", "#1D2726", "#2D3C3A", "#F0F6F5", "#A0B0AE")
                "glacier" -> arrayOf("#161A22", "#1F242F", "#30384A", "#F0F4FA", "#A1AAB8")
                "mint" -> arrayOf("#161D18", "#1E2721", "#2E3D33", "#F0F7F2", "#A1B0A6")
                "apricot" -> arrayOf("#1E1A15", "#27221B", "#393127", "#F7F3EE", "#B3AAA0")
                else -> arrayOf("#1D1817", "#26201E", "#382E2B", "#F7F2F0", "#B3A6A2")
            }
        } else {
            when (key) {
                "ocean" -> arrayOf("#EDF7F6", "#FAFEFD", "#CFE5E3", "#141C1B", "#4F6361")
                "glacier" -> arrayOf("#EEF4FB", "#FBFDFF", "#D2DFF0", "#151922", "#525D70")
                "mint" -> arrayOf("#EEF7F0", "#FAFEFB", "#D0E5D5", "#141D17", "#506356")
                "apricot" -> arrayOf("#FAF3E8", "#FFFDF9", "#EAE0D0", "#1C1915", "#635B52")
                else -> arrayOf("#FAF0EC", "#FFFDFC", "#EADAD4", "#1C1716", "#635855")
            }
        }
        return NativeSurfaceSet(
            canvas = Color.parseColor(hexes[0]),
            surface = Color.parseColor(hexes[1]),
            border = Color.parseColor(hexes[2]),
            primary = Color.parseColor(hexes[3]),
            secondary = Color.parseColor(hexes[4])
        )
    }

    private fun getNativeOverlayCatDrawable(): Int {
        return when (getNativeThemeKey()) {
            "ocean" -> R.drawable.overlay_cat_ocean
            "glacier" -> R.drawable.overlay_cat_glacier
            "mint" -> R.drawable.overlay_cat_mint
            "apricot" -> R.drawable.overlay_cat_apricot
            else -> R.drawable.overlay_cat_coral
        }
    }

    private fun getNativeCountdownCatDrawable(): Int {
        return when (getNativeThemeKey()) {
            "ocean" -> R.drawable.countdown_cat_ocean
            "glacier" -> R.drawable.countdown_cat_glacier
            "mint" -> R.drawable.countdown_cat_mint
            "apricot" -> R.drawable.countdown_cat_apricot
            else -> R.drawable.countdown_cat_coral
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

    // Foreground-bound TYPE_ACCESSIBILITY_OVERLAY Block Screen State
    private var blockOverlayView: FrameLayout? = null
    private var blockOverlayAttached = false
    private var blockOverlayBadge: TextView? = null
    private var blockOverlayCatImage: ImageView? = null
    private var blockOverlayHeadline: TextView? = null
    private var blockOverlayMeta: TextView? = null
    private var blockOverlayCloseBtn: Button? = null
    @Volatile private var activeOverlayPackage: String? = null
    @Volatile private var activeOverlayMode: BlockMode? = null
    @Volatile private var closingTargetPackage: String? = null
    @Volatile private var closingFromHomeUntilMs: Long = 0L

    enum class BlockMode {
        DAILY_LIMIT,
        DOWNTIME,
        FOCUS_SESSION,
        CATEGORY_LIMIT
    }

    private fun isScreenLockedOrOff(): Boolean {
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val isInteractive = pm?.isInteractive ?: true
        val isKeyguardLocked = km?.isKeyguardLocked ?: false
        return !isInteractive || isKeyguardLocked
    }

    private fun isRecentsEvent(pkg: String?, cls: String?): Boolean {
        val c = cls?.lowercase(java.util.Locale.US) ?: ""
        if (c.contains("recents") || c.contains("overview")) return true
        val p = pkg?.lowercase(java.util.Locale.US) ?: ""
        return p.contains("quickstep")
    }

    private fun emitAccessibilityStateChanged(enabled: Boolean) {
        try {
            val app = application as? MainApplication ?: return
            if (!app.reactNativeHost.hasInstance()) return
            val reactCtx = app.reactNativeHost.reactInstanceManager.currentReactContext ?: return
            val params = Arguments.createMap().apply {
                putBoolean("enabled", enabled)
            }
            reactCtx
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                ?.emit("onAccessibilityStateChanged", params)
        } catch (_: Exception) {}
    }

    private val countdownRunnable = object : Runnable {
        override fun run() {
            if (!isCountdownShowing || countdownPackage == null) return

            if (isScreenLockedOrOff()) {
                removeCountdownOverlay()
                return
            }

            val now = SystemClock.elapsedRealtime()
            val remaining = Math.max(0, ((countdownDeadlineMs - now + 999) / 1000).toInt())
            countdownSeconds = remaining

            if (countdownSeconds <= 0) {
                val targetPkg = countdownPackage ?: ""
                removeCountdownOverlay()
                if (targetPkg.isNotEmpty()) {
                    lockedPackages.add(targetPkg)
                    SecurityHelper.lockPackage(applicationContext, targetPkg)
                    val activePkg = SecurityHelper.getLatestActiveForegroundPackage(applicationContext)
                        ?: currentForegroundPackage
                    if (!isScreenLockedOrOff() && activePkg == targetPkg) {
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
            triggerOverlayHaptic("tick")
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
                if (isScreenLockedOrOff()) {
                    // Display is off or keyguard is active: immediately hide overlay & countdown
                    hideBlockOverlay()
                    if (isCountdownShowing) removeCountdownOverlay()
                    return
                }

                val latestActivePkg = SecurityHelper.getLatestActiveForegroundPackage(
                    this@ReclaimAccessibilityService
                )

                // Never self-block or re-trigger while Reclaim is active
                val effectiveCandidate = latestActivePkg ?: currentForegroundPackage
                if (effectiveCandidate == packageName ||
                    effectiveCandidate == "com.reclaim.app" ||
                    (effectiveCandidate != null && effectiveCandidate.startsWith("com.reclaim"))
                ) {
                    if (latestActivePkg != null) {
                        currentForegroundPackage = latestActivePkg
                        currentSessionStartTime = System.currentTimeMillis()
                    }
                    hideBlockOverlay()
                    if (isCountdownShowing) removeCountdownOverlay()
                    return
                }

                if (latestActivePkg != null && isIgnoredPackage(latestActivePkg)) {
                    // SystemUI Recents/Overview or Reclaim self-package detected as top active component
                    hideBlockOverlay()
                    if (isCountdownShowing) removeCountdownOverlay()
                    return
                }

                val filteredLatest = latestActivePkg?.takeIf { !isIgnoredPackage(it) }
                val activePkg = filteredLatest ?: currentForegroundPackage
                if (filteredLatest != null) {
                    currentForegroundPackage = filteredLatest
                    currentSessionStartTime = System.currentTimeMillis()
                    if (closingTargetPackage != null && filteredLatest != closingTargetPackage) {
                        closingTargetPackage = null
                        closingFromHomeUntilMs = 0L
                    }
                }

                if (activePkg == null || isIgnoredPackage(activePkg)) {
                    if (activeOverlayPackage != null) {
                        hideBlockOverlay()
                    }
                    return
                }

                // Sensitive banking exclusion check
                if (SecurityHelper.isPackageExcludedFromEnforcement(this@ReclaimAccessibilityService, activePkg)) {
                    hideBlockOverlay()
                    if (isCountdownShowing && countdownPackage == activePkg) {
                        removeCountdownOverlay()
                    }
                    return
                }

                if (isLauncherOrHome(activePkg) || isRecentsEvent(activePkg, null)) {
                    hideBlockOverlay()
                    if (isCountdownShowing) removeCountdownOverlay()
                    lastBlockedPackage = null
                    lastBlockedMode = null
                    lastBlockLaunchedAt = 0L
                    return
                }

                if (activeOverlayPackage != null && activeOverlayPackage != activePkg) {
                    hideBlockOverlay()
                }

                if (SecurityHelper.isFocusSessionActive(this@ReclaimAccessibilityService) &&
                    !isDialerOrEmergency(activePkg)) {
                    enforceBlock(activePkg, BlockMode.FOCUS_SESSION)
                } else {
                    val appCategory = getPackageCategory(activePkg)
                    if (appCategory.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this@ReclaimAccessibilityService, appCategory)) {
                        enforceBlock(activePkg, BlockMode.CATEGORY_LIMIT, appCategory)
                    } else if (isAppBlocked(activePkg)) {
                        Log.w(TAG, "Safety net detected active blocked package: $activePkg")
                        enforceBlock(activePkg, BlockMode.DAILY_LIMIT)
                    } else {
                        hideBlockOverlay()
                        checkCountdownIfAboutToBlock(activePkg)
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Safety net runnable error", e)
            } finally {
                val nextDelayMs = if (activeOverlayPackage != null || isCountdownShowing) 400L else 1000L
                mainHandler.postDelayed(this, nextDelayMs)
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        windowManager = getSystemService(WINDOW_SERVICE) as? WindowManager
        lastBlockedPackage = null
        lastBlockedMode = null
        lastBlockLaunchedAt = 0L
        closingTargetPackage = null
        closingFromHomeUntilMs = 0L
        try {
            ReclaimNotificationManager.clearWatchdogDelivery(this)
            ReclaimNotificationManager.initChannels(this)
            (getSystemService(NotificationManager::class.java))?.cancel(1001)
            SecurityHelper.ensureDailyResetIfNeeded(this)
            SecurityHelper.restoreLockedApps(this)
            SecurityHelper.scheduleMidnightReset(this)
            SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(this)
            AccessibilityWatchdogWorker.schedule(this)
            promoteToForegroundIfAllowed()
        } catch (e: Exception) {
            Log.e(TAG, "Error during onServiceConnected initialization", e)
        }
        try {
            mainHandler.removeCallbacks(safetyNetRunnable)
            mainHandler.post(safetyNetRunnable)
        } catch (e: Exception) {
            Log.e(TAG, "Error starting safetyNetRunnable", e)
        }
        emitAccessibilityStateChanged(true)
        Log.i(TAG, "ReclaimAccessibilityService connected successfully")
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        try {
            SecurityHelper.ensureDailyResetIfNeeded(this)
            SecurityHelper.restoreLockedApps(this)
            SecurityHelper.scheduleMidnightReset(this)
            SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(this)
            AccessibilityWatchdogWorker.schedule(this)
            promoteToForegroundIfAllowed()
            mainHandler.removeCallbacks(safetyNetRunnable)
            mainHandler.post(safetyNetRunnable)
        } catch (e: Exception) {
            Log.e(TAG, "Error in onTaskRemoved", e)
        }
    }

    private fun stopForegroundStatusNotification() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        } catch (_: Exception) {}
        try {
            NotificationManagerCompat.from(this).cancel(ReclaimNotificationManager.STATUS_BAR_NOTIFICATION_ID)
        } catch (_: Exception) {}
        ReclaimNotificationManager.updateStatusBarNotification(this, false)
    }

    private fun promoteToForegroundIfAllowed() {
        val statusEnabled = try {
            SecurityHelper.getAppPrefs(this).getBoolean("notif_status_enabled", true)
        } catch (_: Exception) {
            true
        }
        if (!statusEnabled) {
            stopForegroundStatusNotification()
            return
        }
        val summary = ReclaimNotificationManager.buildActiveSummary(this)
        try {
            val notification = ReclaimNotificationManager.buildStatusBarNotification(this, summary) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    ReclaimNotificationManager.STATUS_BAR_NOTIFICATION_ID,
                    notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else {
                startForeground(ReclaimNotificationManager.STATUS_BAR_NOTIFICATION_ID, notification)
            }
            // Android 14 allows swiping away FGS notifications; re-post explicitly if dismissed while enabled
            if (!ReclaimNotificationManager.isStatusBarNotificationActive(this)) {
                ReclaimNotificationManager.updateStatusBarNotification(this, true, summary)
            }
        } catch (e: Exception) {
            Log.w(TAG, "startForeground fallback to standard ongoing notification", e)
            ReclaimNotificationManager.updateStatusBarNotification(this, statusEnabled, summary)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        instance = null
        emitAccessibilityStateChanged(false)
        mainHandler.removeCallbacksAndMessages(null)
        try {
            countdownToneGen?.release()
        } catch (_: Exception) {}
        countdownToneGen = null
        if (countdownOverlayView != null) {
            try {
                windowManager?.removeView(countdownOverlayView)
            } catch (e: Exception) {
                Log.w(TAG, "Error removing countdownOverlayView on destroy", e)
            }
            countdownOverlayView = null
        }
        activeOverlayPackage = null
        activeOverlayMode = null
        if (blockOverlayAttached && blockOverlayView != null) {
            try {
                windowManager?.removeView(blockOverlayView)
            } catch (e: Exception) {
                Log.w(TAG, "Error removing blockOverlayView on destroy", e)
            }
        }
        blockOverlayAttached = false
        blockOverlayView = null
        Log.i(TAG, "ReclaimAccessibilityService destroyed")
    }

    override fun onInterrupt() {
        Log.w(TAG, "ReclaimAccessibilityService interrupted")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        try {
            if (event == null) return
            if (isScreenLockedOrOff()) {
                hideBlockOverlay()
                removeCountdownOverlay()
                return
            }

            val eventPkg = event.packageName?.toString() ?: return
            val eventCls = event.className?.toString()

            // 0. Recents / Overview dismissal (covers XOSLauncher RecentsActivity and SystemUI Overview)
            if (isRecentsEvent(eventPkg, eventCls)) {
                hideBlockOverlay()
                removeCountdownOverlay()
                currentForegroundPackage = eventPkg
                currentSessionStartTime = System.currentTimeMillis()
                return
            }

            // 1. Banking / sensitive-app exclusion check
            if (SecurityHelper.isPackageExcludedFromEnforcement(this, eventPkg)) {
                hideBlockOverlay()
                if (isCountdownShowing && countdownPackage == eventPkg) {
                    removeCountdownOverlay()
                }
                currentForegroundPackage = eventPkg
                currentSessionStartTime = System.currentTimeMillis()
                return
            }

            // 2. Self-package handling (ignore our own TYPE_ACCESSIBILITY_OVERLAY FrameLayout/widget window events)
            if (eventPkg == packageName || eventPkg == "com.reclaim.app" || eventPkg.startsWith("com.reclaim")) {
                val isSelfOverlayWindow =
                    eventCls == android.widget.FrameLayout::class.java.name ||
                        eventCls?.startsWith("android.widget.") == true ||
                        (eventCls?.contains("MainActivity") != true &&
                            SecurityHelper.getLatestActiveForegroundPackage(this) != packageName)
                if (isSelfOverlayWindow) {
                    return
                }
                hideBlockOverlay()
                removeCountdownOverlay()
                currentForegroundPackage = eventPkg
                currentSessionStartTime = System.currentTimeMillis()
                return
            }

            // 3. Ignore IME (keyboards) and non-app system packages before mutating foreground state
            if (isIgnoredPackage(eventPkg)) return

            // 4. User changed foreground package: dismiss prior countdown/overlay immediately
            if (isCountdownShowing && countdownPackage != eventPkg) {
                removeCountdownOverlay()
            }
            if (activeOverlayPackage != null && activeOverlayPackage != eventPkg) {
                hideBlockOverlay()
            }
            if (closingTargetPackage != null && eventPkg != closingTargetPackage) {
                closingTargetPackage = null
                closingFromHomeUntilMs = 0L
            }

            currentForegroundPackage = eventPkg
            currentSessionStartTime = System.currentTimeMillis()

            // 5. User arrived at Launcher/Home
            if (isLauncherOrHome(eventPkg)) {
                Log.i(TAG, "Arrived at launcher: $eventPkg")
                hideBlockOverlay()
                removeCountdownOverlay()
                lastBlockedPackage = null
                lastBlockedMode = null
                lastBlockLaunchedAt = 0L
                closingTargetPackage = null
                closingFromHomeUntilMs = 0L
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
                hideBlockOverlay()
                checkCountdownIfAboutToBlock(eventPkg)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error handling accessibility event", e)
        }
    }

    private fun overlayWindowType(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
    }

    private fun visibleBlockOverlayLayoutParams(): WindowManager.LayoutParams {
        return WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            alpha = 1.0f
            gravity = Gravity.TOP or Gravity.START
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
    }

    private fun hiddenBlockOverlayLayoutParams(): WindowManager.LayoutParams {
        return WindowManager.LayoutParams(
            0,
            0,
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            alpha = 0.0f
            gravity = Gravity.TOP or Gravity.START
        }
    }

    private fun ensureBlockOverlayView(): FrameLayout {
        blockOverlayView?.let { return it }

        val density = resources.displayMetrics.density
        val root = FrameLayout(this).apply {
            isClickable = true
            isFocusable = false
            setOnTouchListener { _, _ -> true }
        }

        val centerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            val padH = (28 * density).toInt()
            val padV = (36 * density).toInt()
            setPadding(padH, padV, padH, padV)
        }

        val badgeTv = TextView(this).apply {
            typeface = nativeFont("SemiBold")
            includeFontPadding = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            gravity = Gravity.CENTER
            val hPad = (14 * density).toInt()
            val vPad = (6 * density).toInt()
            setPadding(hPad, vPad, hPad, vPad)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (20 * density).toInt()
            }
        }
        blockOverlayBadge = badgeTv
        centerContainer.addView(badgeTv)

        val catImg = ImageView(this).apply {
            setImageResource(getNativeOverlayCatDrawable())
            scaleType = ImageView.ScaleType.FIT_CENTER
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            val widthPx = (220 * density).toInt()
            val heightPx = (168 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(widthPx, heightPx).apply {
                bottomMargin = (22 * density).toInt()
            }
        }
        blockOverlayCatImage = catImg
        centerContainer.addView(catImg)

        val headlineTv = TextView(this).apply {
            typeface = nativeFont("Bold")
            letterSpacing = -0.02f
            includeFontPadding = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (8 * density).toInt()
            }
        }
        blockOverlayHeadline = headlineTv
        centerContainer.addView(headlineTv)

        val metaTv = TextView(this).apply {
            typeface = nativeFont("Medium")
            fontFeatureSettings = "tnum"
            includeFontPadding = false
            setLineSpacing(0f, 1.25f)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (30 * density).toInt()
            }
        }
        blockOverlayMeta = metaTv
        centerContainer.addView(metaTv)

        val btnHeight = (48 * density).toInt()
        val btnHPad = (32 * density).toInt()
        val btnMinW = (200 * density).toInt()
        val btn = Button(this).apply {
            text = "Close App"
            isAllCaps = false
            stateListAnimator = null
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = nativeFont("SemiBold")
            includeFontPadding = false
            gravity = Gravity.CENTER
            setPadding(btnHPad, 0, btnHPad, 0)
            minWidth = btnMinW
            minimumWidth = btnMinW
            minHeight = btnHeight
            minimumHeight = btnHeight
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                btnHeight
            )
            setOnClickListener {
                triggerOverlayHaptic("tick")
                handleCloseOverlayClicked()
            }
        }
        blockOverlayCloseBtn = btn
        centerContainer.addView(btn)

        root.addView(
            centerContainer,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        )
        blockOverlayView = root
        return root
    }

    private fun applyBlockOverlayTheme(mode: BlockMode) {
        val density = resources.displayMetrics.density
        val dark = isNativeDark()
        val surfaces = getNativeSurfaces(dark)
        val themeColors = getNativeThemeColors()
        val badgeText = when (mode) {
            BlockMode.FOCUS_SESSION -> "Focus mode"
            BlockMode.DOWNTIME -> "Downtime"
            BlockMode.CATEGORY_LIMIT -> "Category limit"
            BlockMode.DAILY_LIMIT -> "Daily limit"
        }

        blockOverlayView?.setBackgroundColor(surfaces.canvas)
        blockOverlayBadge?.apply {
            text = badgeText
            setTextColor(Color.parseColor(if (dark) themeColors.fill else themeColors.borderDark))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 999f * density
                setColor(surfaces.surface)
                setStroke(Math.max(1, Math.round(1f * density)), surfaces.border)
            }
        }
        blockOverlayCatImage?.setImageResource(getNativeOverlayCatDrawable())
        blockOverlayHeadline?.setTextColor(surfaces.primary)
        blockOverlayMeta?.setTextColor(surfaces.secondary)
        blockOverlayCloseBtn?.apply {
            setTextColor(Color.parseColor(themeColors.onFill))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 14f * density
                setColor(Color.parseColor(themeColors.fill))
            }
        }
    }

    private fun showBlockOverlay(packageName: String, mode: BlockMode, headline: String, meta: String) {
        val action = Runnable {
            try {
                if (isScreenLockedOrOff() ||
                    isLauncherOrHome(packageName) ||
                    isRecentsEvent(packageName, null) ||
                    packageName == this@ReclaimAccessibilityService.packageName ||
                    packageName == "com.reclaim.app" ||
                    packageName.startsWith("com.reclaim") ||
                    SecurityHelper.isPackageExcludedFromEnforcement(this@ReclaimAccessibilityService, packageName)
                ) {
                    hideBlockOverlay()
                    return@Runnable
                }

                val view = ensureBlockOverlayView()
                applyBlockOverlayTheme(mode)
                blockOverlayHeadline?.text = headline
                blockOverlayMeta?.text = meta

                val params = visibleBlockOverlayLayoutParams()
                if (!blockOverlayAttached) {
                    view.visibility = View.VISIBLE
                    windowManager?.addView(view, params)
                    blockOverlayAttached = true
                } else {
                    view.visibility = View.VISIBLE
                    windowManager?.updateViewLayout(view, params)
                }
                activeOverlayPackage = packageName
                activeOverlayMode = mode
                mainHandler.removeCallbacks(safetyNetRunnable)
                mainHandler.postDelayed(safetyNetRunnable, 400L)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to display TYPE_ACCESSIBILITY_OVERLAY block screen, falling back to sendToHome()", e)
                blockOverlayAttached = false
                activeOverlayPackage = null
                activeOverlayMode = null
                sendToHome()
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    private fun hideBlockOverlay() {
        activeOverlayPackage = null
        activeOverlayMode = null
        val action = Runnable {
            try {
                val view = blockOverlayView
                if (blockOverlayAttached && view != null) {
                    view.visibility = View.GONE
                    windowManager?.updateViewLayout(view, hiddenBlockOverlayLayoutParams())
                }
            } catch (e: Exception) {
                Log.w(TAG, "Error hiding block overlay", e)
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    private fun handleCloseOverlayClicked() {
        val closedPkg = activeOverlayPackage
        closingTargetPackage = closedPkg
        closingFromHomeUntilMs = SystemClock.elapsedRealtime() + 400L
        sendToHome()
        mainHandler.postDelayed({
            val fg = SecurityHelper.getLatestActiveForegroundPackage(this) ?: currentForegroundPackage
            if (fg == null || fg != closedPkg || isLauncherOrHome(fg) || isScreenLockedOrOff()) {
                hideBlockOverlay()
                closingTargetPackage = null
                closingFromHomeUntilMs = 0L
            }
        }, 400L)
    }

    private fun enforceBlock(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        val now = SystemClock.elapsedRealtime()
        if (closingTargetPackage == packageName && now < closingFromHomeUntilMs) {
            return
        }
        val alreadyVisibleForSame = activeOverlayPackage == packageName &&
            activeOverlayMode == mode &&
            blockOverlayAttached &&
            blockOverlayView?.visibility == View.VISIBLE
        if (alreadyVisibleForSame) return

        lastBlockedPackage = packageName
        lastBlockedMode = mode
        lastBlockLaunchedAt = now
        Log.i(TAG, "enforceBlock triggered for package: $packageName (mode=$mode, extra=$extraInfo)")
        removeCountdownOverlay()

        if (mode == BlockMode.DAILY_LIMIT) {
            lockedPackages.add(packageName)
            SecurityHelper.lockPackage(applicationContext, packageName)
        }

        triggerOverlayHaptic("stamp")

        val targetAppName = resolveAppName(packageName)
        val (headline, meta) = buildBlockCopy(packageName, targetAppName, mode, extraInfo)
        if (mode == BlockMode.DAILY_LIMIT) {
            ReclaimNotificationManager.sendLockoutNotification(this, packageName, targetAppName)
        } else if (mode == BlockMode.CATEGORY_LIMIT && extraInfo.isNotEmpty()) {
            ReclaimNotificationManager.sendCategoryLockoutNotification(this, extraInfo, targetAppName)
        }

        showBlockOverlay(packageName, mode, headline, meta)
    }

    private fun resolveAppName(packageName: String): String {
        appNameCache[packageName]?.let { return it }
        return try {
            val appInfo = packageManager.getApplicationInfo(packageName, 0)
            packageManager.getApplicationLabel(appInfo).toString().also {
                appNameCache[packageName] = it
            }
        } catch (_: Exception) {
            packageName
        }
    }

    private fun buildBlockCopy(
        packageName: String,
        targetAppName: String,
        mode: BlockMode,
        extraInfo: String
    ): Pair<String, String> {
        return when (mode) {
            BlockMode.FOCUS_SESSION -> "Focus session active" to "$targetAppName is paused until focus ends"
            BlockMode.CATEGORY_LIMIT -> {
                val catLabel = extraInfo.trim().lowercase().replaceFirstChar { it.uppercase() }.ifEmpty { "Category" }
                "$targetAppName is locked" to "$catLabel limit reached · Unlocks at 12:00 AM"
            }
            BlockMode.DOWNTIME -> "$targetAppName is locked" to "Unlocks when quiet hours end"
            BlockMode.DAILY_LIMIT -> {
                var dailyMetaLine = "Daily limit reached · Unlocks at 12:00 AM"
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
                "$targetAppName is locked" to dailyMetaLine
            }
        }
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
        return SecurityHelper.getPackageCategory(this, packageName)
    }

    private fun isIgnoredPackage(packageName: String): Boolean {
        val lower = packageName.lowercase(java.util.Locale.US)
        if (lower == "com.reclaim.app" || lower.startsWith("com.reclaim")) {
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

    private fun triggerOverlayHaptic(type: String = "stamp") {
        SecurityHelper.performHaptic(this, type, fromAccessibilityService = true)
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
                        ReclaimNotificationManager.sendWarningNotification(this, packageName, appName, remainingMins)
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
                val themeColors = getNativeThemeColors()
                val widthPx = Math.round(70f * density)
                val heightPx = Math.round(80f * density)
                val accentTextColor = Color.parseColor(themeColors.fill)

                val layout = FrameLayout(this).apply {
                    alpha = 1.0f
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }

                val catImg = ImageView(this).apply {
                    setImageResource(getNativeCountdownCatDrawable())
                    scaleType = ImageView.ScaleType.FIT_XY
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }
                layout.addView(
                    catImg,
                    FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                )

                val numText = TextView(this).apply {
                    text = countdownSeconds.toString()
                    setTextColor(accentTextColor)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
                    typeface = nativeFont("Bold")
                    fontFeatureSettings = "tnum"
                    includeFontPadding = false
                    gravity = Gravity.CENTER
                }
                countdownTv = numText

                val circleCx = 0.4473f * widthPx
                val circleCy = 0.6929f * heightPx
                val numBoxW = Math.round(0.54f * widthPx)
                val numBoxH = Math.round(0.46f * heightPx)
                val numLp = FrameLayout.LayoutParams(numBoxW, numBoxH).apply {
                    gravity = Gravity.TOP or Gravity.START
                    leftMargin = Math.round(circleCx - numBoxW / 2f)
                    topMargin = Math.round(circleCy - numBoxH / 2f)
                }
                layout.addView(numText, numLp)

                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                }

                val params = WindowManager.LayoutParams(
                    widthPx,
                    heightPx,
                    layoutType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    alpha = 1.0f
                    gravity = Gravity.TOP or Gravity.START
                    x = (12 * density).toInt()
                    val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
                    val statusBarHeight = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else (24 * density).toInt()
                    y = statusBarHeight + (8 * density).toInt()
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
        try {
            countdownToneGen?.release()
        } catch (_: Exception) {}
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
                try {
                    countdownToneGen?.release()
                } catch (_: Exception) {}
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
            stopForegroundStatusNotification()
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
                removeCountdownOverlay()
                if (activeOverlayPackage == fg) {
                    hideBlockOverlay()
                }
            }
        }
    }

    fun handleFocusSessionEnded() {
        mainHandler.post {
            if (activeOverlayMode == BlockMode.FOCUS_SESSION) {
                val fg = SecurityHelper.getLatestActiveForegroundPackage(this) ?: currentForegroundPackage
                if (fg != null && !isScreenLockedOrOff() && !isLauncherOrHome(fg) && !SecurityHelper.isPackageExcludedFromEnforcement(this, fg)) {
                    val cat = getPackageCategory(fg)
                    if (cat.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(this, cat)) {
                        enforceBlock(fg, BlockMode.CATEGORY_LIMIT, cat)
                        return@post
                    }
                    if (isAppBlocked(fg)) {
                        enforceBlock(fg, BlockMode.DAILY_LIMIT)
                        return@post
                    }
                }
                hideBlockOverlay()
            }
        }
    }

    fun pauseAndDisable() {
        SecurityHelper.getAppPrefs(this).edit().putBoolean("enforcement_paused", false).apply()
    }
}
