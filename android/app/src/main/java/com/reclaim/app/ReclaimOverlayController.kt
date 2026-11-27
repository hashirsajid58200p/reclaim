package com.reclaim.app

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import java.util.Locale

class ReclaimOverlayController(
    private val context: Context,
    private val windowType: Int,
    private val mainHandler: Handler,
    private val tag: String,
    private val fromAccessibilityService: Boolean,
    private val onCloseToHome: () -> Boolean,
    private val onOverlayStateChanged: ((overlayVisible: Boolean) -> Unit)? = null,
    private val onBackgroundCheckRequested: ((Runnable) -> Unit)? = null
) {
    enum class BlockMode {
        DAILY_LIMIT,
        FOCUS_SESSION,
        CATEGORY_LIMIT,
        TAMPER_PROTECTION
    }

    data class BlockScreenRefs(
        val root: FrameLayout,
        val catImage: ImageView,
        val headline: TextView,
        val meta: TextView,
        val closeBtn: Button
    )

    companion object {
        @Volatile private var sharedClosingTargetPackage: String? = null
        @Volatile private var sharedClosingUntilMs: Long = 0L

        fun suppressPackageBriefly(packageName: String, untilElapsedMs: Long) {
            sharedClosingTargetPackage = packageName
            sharedClosingUntilMs = untilElapsedMs
        }

        fun isPackageSuppressedBriefly(packageName: String): Boolean {
            return sharedClosingTargetPackage == packageName &&
                SystemClock.elapsedRealtime() < sharedClosingUntilMs
        }

        fun applySystemBarAppearance(view: View, dark: Boolean) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    view.windowInsetsController?.let { controller ->
                        val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                            WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                        controller.setSystemBarsAppearance(if (!dark) mask else 0, mask)
                    }
                } else {
                    @Suppress("DEPRECATION")
                    var flags = view.systemUiVisibility
                    @Suppress("DEPRECATION")
                    if (!dark) {
                        flags = flags or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            flags = flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                        }
                    } else {
                        flags = flags and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            flags = flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
                        }
                    }
                    @Suppress("DEPRECATION")
                    view.systemUiVisibility = flags
                }
            } catch (_: Exception) {}
        }

        fun createBlockScreenView(
            context: Context,
            fromAccessibilityService: Boolean = false,
            onCloseClick: () -> Unit
        ): BlockScreenRefs {
            val density = context.resources.displayMetrics.density
            val root = FrameLayout(context).apply {
                isClickable = true
                isFocusable = false
                setOnTouchListener { _, _ -> true }
            }

            val centerContainer = LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                val padH = (28 * density).toInt()
                val padV = (36 * density).toInt()
                setPadding(padH, padV, padH, padV)
            }

            val catImg = ImageView(context).apply {
                setImageResource(ReclaimAccessibilityService.getNativeOverlayCatDrawable(context))
                scaleType = ImageView.ScaleType.FIT_CENTER
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                val widthPx = (220 * density).toInt()
                val heightPx = (168 * density).toInt()
                layoutParams = LinearLayout.LayoutParams(widthPx, heightPx).apply {
                    bottomMargin = (22 * density).toInt()
                }
            }
            centerContainer.addView(catImg)

            val headlineTv = TextView(context).apply {
                typeface = ReclaimAccessibilityService.nativeFont(context, "Bold")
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
            centerContainer.addView(headlineTv)

            val metaTv = TextView(context).apply {
                typeface = ReclaimAccessibilityService.nativeFont(context, "Medium")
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
            centerContainer.addView(metaTv)

            val btnHeight = (48 * density).toInt()
            val btnHPad = (32 * density).toInt()
            val btnMinW = (200 * density).toInt()
            val btn = Button(context).apply {
                text = "Close app"
                isAllCaps = false
                stateListAnimator = null
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                typeface = ReclaimAccessibilityService.nativeFont(context, "SemiBold")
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
                    SecurityHelper.performHaptic(context, "tick", fromAccessibilityService = fromAccessibilityService)
                    onCloseClick()
                }
            }
            centerContainer.addView(btn)

            val scrollView = ScrollView(context).apply {
                isFillViewport = true
                isVerticalScrollBarEnabled = false
                overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS
                setOnTouchListener { _, _ -> false }
            }
            val scrollContent = FrameLayout(context)
            scrollContent.addView(
                centerContainer,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.CENTER
                )
            )
            scrollView.addView(
                scrollContent,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT
                )
            )

            root.setOnApplyWindowInsetsListener { _, insets ->
                val (left, top, right, bottom) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val sysBars = insets.getInsets(
                        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                    )
                    intArrayOf(sysBars.left, sysBars.top, sysBars.right, sysBars.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    intArrayOf(
                        insets.systemWindowInsetLeft,
                        insets.systemWindowInsetTop,
                        insets.systemWindowInsetRight,
                        insets.systemWindowInsetBottom
                    )
                }
                scrollView.setPadding(left, top, right, bottom)
                insets
            }

            root.addView(
                scrollView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )

            return BlockScreenRefs(
                root = root,
                catImage = catImg,
                headline = headlineTv,
                meta = metaTv,
                closeBtn = btn
            )
        }

        fun applyBlockScreenTheme(
            context: Context,
            refs: BlockScreenRefs,
            dark: Boolean = ReclaimAccessibilityService.isNativeDark(context),
            surfaces: ReclaimAccessibilityService.Companion.NativeSurfaceSet =
                ReclaimAccessibilityService.getNativeSurfaces(context, dark)
        ) {
            val density = context.resources.displayMetrics.density
            val themeColors = ReclaimAccessibilityService.getNativeThemeColors(context)

            refs.root.setBackgroundColor(surfaces.canvas)
            applySystemBarAppearance(refs.root, dark)
            refs.catImage.setImageResource(ReclaimAccessibilityService.getNativeOverlayCatDrawable(context))
            refs.headline.setTextColor(surfaces.primary)
            refs.meta.setTextColor(surfaces.secondary)
            refs.closeBtn.apply {
                val onFillColor = Color.parseColor(themeColors.onFill)
                setTextColor(onFillColor)
                val bgDrawable = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 14f * density
                    setColor(Color.parseColor(themeColors.fill))
                }
                val rippleColor = ColorUtils.setAlphaComponent(onFillColor, 46)
                background = RippleDrawable(ColorStateList.valueOf(rippleColor), bgDrawable, null)
            }
        }
    }

    private val windowManager: WindowManager? =
        context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager

    private var lastActivityLaunchPkg: String? = null
    private var lastActivityLaunchAt: Long = 0L
    private val blockOverlayGen = java.util.concurrent.atomic.AtomicLong(0L)
    private val countdownGen = java.util.concurrent.atomic.AtomicLong(0L)
    @Volatile private var released: Boolean = false

    // Monotonic 10-Second Countdown Overlay State
    private var countdownOverlayView: View? = null
    @Volatile var isCountdownShowing: Boolean = false
        private set
    @Volatile internal var countdownPackage: String? = null
    @Volatile private var countdownMode: BlockMode = BlockMode.DAILY_LIMIT
    @Volatile private var countdownExtraInfo: String = ""
    private var countdownDeadlineMs: Long = 0L
    private var countdownSeconds: Int = 10
    @Volatile private var countdownTv: TextView? = null
    @Volatile private var countdownToneGen: ToneGenerator? = null

    // On-demand Block Screen State (detached via removeViewImmediate when hidden)
    private var blockOverlayRefs: BlockScreenRefs? = null
    private var blockOverlayView: FrameLayout? = null
    private var blockOverlayAttached: Boolean = false

    @Volatile var activeOverlayPackage: String? = null
        private set
    @Volatile var activeOverlayMode: BlockMode? = null
        private set
    @Volatile var closingTargetPackage: String? = null
    @Volatile var closingFromHomeUntilMs: Long = 0L
    @Volatile var currentForegroundPackage: String? = null

    private val audioManager: AudioManager? by lazy {
        context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }
    private val audioFocusListener = AudioManager.OnAudioFocusChangeListener {}
    @Volatile private var activeAudioFocusRequest: Any? = null

    private fun pauseBackgroundMediaAudio() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val attrs = android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
                val req = android.media.AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setOnAudioFocusChangeListener(audioFocusListener, mainHandler)
                    .build()
                am.requestAudioFocus(req)
                activeAudioFocusRequest = req
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(audioFocusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
            }
            mainHandler.postDelayed({ releaseTransientAudioFocus() }, 400L)
        } catch (_: Exception) {}
    }

    private fun releaseTransientAudioFocus() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                (activeAudioFocusRequest as? android.media.AudioFocusRequest)?.let {
                    am.abandonAudioFocusRequest(it)
                }
                activeAudioFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(audioFocusListener)
            }
        } catch (_: Exception) {}
    }

    fun isOverlayOrCountdownActive(): Boolean {
        return activeOverlayPackage != null || isCountdownShowing
    }

    fun isScreenLockedOrOff(): Boolean {
        return SecurityHelper.isScreenLockedOrOff(context)
    }

    fun isRecentsEvent(pkg: String?, cls: String?): Boolean {
        val c = cls?.lowercase(Locale.US) ?: ""
        if (c.contains("recents") || c.contains("overview")) return true
        val p = pkg?.lowercase(Locale.US) ?: ""
        return p.contains("quickstep")
    }

    fun isIgnoredPackage(packageName: String): Boolean {
        val lower = packageName.lowercase(Locale.US)
        if (lower == context.packageName || lower == "com.reclaim.app" || lower.startsWith("com.reclaim")) {
            return true
        }
        return SecurityHelper.isIgnoredSystemPackage(packageName, SecurityHelper.getImePackages(context))
    }

    fun isLauncherOrHome(packageName: String): Boolean {
        if (SecurityHelper.getHomePackages(context).any { it.equals(packageName, ignoreCase = true) }) {
            return true
        }
        val lower = packageName.lowercase(Locale.US)
        return lower.contains("launcher") ||
            lower.contains("trebuchet") ||
            lower.contains("quickstep") ||
            lower.contains("nexuslauncher") ||
            lower.contains("shade") ||
            lower.contains("bitpit")
    }

    fun isDialerOrEmergency(packageName: String): Boolean {
        val lower = packageName.lowercase(Locale.US)
        return lower.contains("dialer") ||
            lower.contains("telecom") ||
            lower.contains("phone") ||
            lower.contains("incall") ||
            lower == "com.android.server.telecom" ||
            lower.contains("emergency")
    }

    private val countdownRunnable = object : Runnable {
        override fun run() {
            if (released || !isCountdownShowing || countdownPackage == null) return

            if (isScreenLockedOrOff()) {
                removeCountdownOverlay()
                return
            }

            val now = SystemClock.elapsedRealtime()
            val remainingMs = countdownDeadlineMs - now
            val remaining = if (remainingMs <= 0L) 0 else Math.max(1, ((remainingMs + 999L) / 1000L).toInt())
            countdownSeconds = remaining

            if (countdownSeconds <= 0) {
                val targetPkg = countdownPackage ?: ""
                val mode = countdownMode
                val extra = countdownExtraInfo
                removeCountdownOverlay()
                if (targetPkg.isNotEmpty()) {
                    val verifyAndLock = Runnable {
                        if (released) return@Runnable
                        val activePkgs = SecurityHelper.getActiveForegroundPackagesIncremental(context.applicationContext)
                        val stillInTarget = if (activePkgs.isNotEmpty()) {
                            activePkgs.contains(targetPkg) || activePkgs.all { isIgnoredPackage(it) } && currentForegroundPackage == targetPkg
                        } else {
                            currentForegroundPackage == targetPkg
                        }
                        if (!isScreenLockedOrOff() && stillInTarget) {
                            if (mode == BlockMode.DAILY_LIMIT) {
                                ReclaimAccessibilityService.lockedPackages.add(targetPkg)
                                SecurityHelper.lockPackage(context.applicationContext, targetPkg)
                            } else if (mode == BlockMode.CATEGORY_LIMIT && extra.isNotEmpty()) {
                                SecurityHelper.lockCategoryUntilMidnight(context.applicationContext, extra)
                            }
                            enforceBlock(targetPkg, mode, extra)
                        }
                    }
                    if (onBackgroundCheckRequested != null) {
                        onBackgroundCheckRequested.invoke(verifyAndLock)
                    } else {
                        verifyAndLock.run()
                    }
                }
            } else {
                playCountdownTickFeedback()
                countdownTv?.text = countdownSeconds.toString()
                val nextStepDelay = Math.min(1000L, Math.max(250L, remainingMs - ((remaining - 1) * 1000L)))
                mainHandler.postDelayed(this, nextStepDelay)
            }
        }
    }

    private fun playCountdownTickFeedback() {
        val prefs = SecurityHelper.getAppPrefs(context)
        if (prefs.getBoolean("haptic_feedback_enabled", true)) {
            SecurityHelper.performHaptic(context, "tick", fromAccessibilityService = fromAccessibilityService)
        }
        try {
            if (countdownToneGen == null) {
                countdownToneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 60)
            }
            countdownToneGen?.startTone(ToneGenerator.TONE_PROP_BEEP, 70)
        } catch (_: Exception) {
            // Audio stream may be unavailable in silent/DND mode
        }
    }

    private fun visibleBlockOverlayLayoutParams(): WindowManager.LayoutParams {
        return WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            windowType,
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

    private fun ensureBlockOverlayView(): FrameLayout {
        blockOverlayView?.let { return it }
        val refs = createBlockScreenView(context, fromAccessibilityService) {
            handleCloseOverlayClicked()
        }
        blockOverlayRefs = refs
        blockOverlayView = refs.root
        return refs.root
    }

    private fun applyBlockOverlayTheme() {
        val refs = blockOverlayRefs ?: return
        applyBlockScreenTheme(context, refs)
    }

    fun showBlockOverlay(packageName: String, mode: BlockMode, headline: String, meta: String) {
        if (released) return
        val gen = blockOverlayGen.incrementAndGet()
        val action = Runnable {
            if (released || blockOverlayGen.get() != gen) return@Runnable
            try {
                if (isScreenLockedOrOff() ||
                    isLauncherOrHome(packageName) ||
                    isRecentsEvent(packageName, null) ||
                    packageName == context.packageName ||
                    packageName == "com.reclaim.app" ||
                    packageName.startsWith("com.reclaim")
                ) {
                    hideBlockOverlay()
                    return@Runnable
                }

                val view = ensureBlockOverlayView()
                applyBlockOverlayTheme()
                blockOverlayRefs?.headline?.text = headline
                blockOverlayRefs?.meta?.text = meta

                val params = visibleBlockOverlayLayoutParams()
                if (!blockOverlayAttached) {
                    view.visibility = View.VISIBLE
                    windowManager?.addView(view, params)
                    blockOverlayAttached = true
                    view.requestApplyInsets()
                } else {
                    view.visibility = View.VISIBLE
                    windowManager?.updateViewLayout(view, params)
                }
                val dark = ReclaimAccessibilityService.isNativeDark(context)
                view.post { applySystemBarAppearance(view, dark) }
                activeOverlayPackage = packageName
                activeOverlayMode = mode
                onOverlayStateChanged?.invoke(true)
            } catch (e: Exception) {
                Log.e(tag, "Failed to display overlay block screen, falling back to home", e)
                blockOverlayAttached = false
                blockOverlayRefs = null
                blockOverlayView = null
                activeOverlayPackage = null
                activeOverlayMode = null
                if (!released) {
                    onCloseToHome()
                }
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    fun hideBlockOverlay() {
        blockOverlayGen.incrementAndGet()
        val hadActive = activeOverlayPackage != null ||
            activeOverlayMode != null ||
            blockOverlayAttached ||
            blockOverlayView != null
        activeOverlayPackage = null
        activeOverlayMode = null
        if (!hadActive) return

        val action = Runnable {
            try {
                val view = blockOverlayView
                if (blockOverlayAttached && view != null) {
                    windowManager?.removeViewImmediate(view)
                }
            } catch (e: Exception) {
                Log.w(tag, "Error removing block overlay", e)
            } finally {
                blockOverlayAttached = false
                blockOverlayRefs?.catImage?.setImageDrawable(null)
                blockOverlayRefs = null
                blockOverlayView = null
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
        closingFromHomeUntilMs = SystemClock.elapsedRealtime() + 280L
        onCloseToHome()
        mainHandler.postDelayed({
            val checkAndHide = Runnable {
                val fg = SecurityHelper.getLatestActiveForegroundPackageIncremental(context) ?: currentForegroundPackage
                if (fg == null || fg != closedPkg || isLauncherOrHome(fg) || isScreenLockedOrOff()) {
                    hideBlockOverlay()
                    closingTargetPackage = null
                    closingFromHomeUntilMs = 0L
                }
            }
            if (onBackgroundCheckRequested != null) {
                onBackgroundCheckRequested.invoke(checkAndHide)
            } else {
                checkAndHide.run()
            }
        }, 280L)
    }

    fun enforceBlock(packageName: String, mode: BlockMode = BlockMode.DAILY_LIMIT, extraInfo: String = "") {
        if (released) return
        if (mode != BlockMode.TAMPER_PROTECTION && SecurityHelper.isPackageExcludedFromEnforcement(context, packageName)) {
            hideBlockOverlay()
            return
        }
        val now = SystemClock.elapsedRealtime()
        if ((closingTargetPackage == packageName && now < closingFromHomeUntilMs) ||
            (sharedClosingTargetPackage == packageName && now < sharedClosingUntilMs)
        ) {
            return
        }
        val alreadyActiveInActivity =
            BlockOverlayActivity.isVisible &&
                BlockOverlayActivity.activePackage == packageName &&
                BlockOverlayActivity.activeMode == mode
        val alreadyVisibleForSame =
            alreadyActiveInActivity ||
                (activeOverlayPackage == packageName &&
                    activeOverlayMode == mode &&
                    blockOverlayAttached &&
                    blockOverlayView?.visibility == View.VISIBLE)
        if (alreadyVisibleForSame) return

        if (BuildConfig.DEBUG) {
            Log.i(tag, "enforceBlock triggered for package: $packageName (mode=$mode, extra=$extraInfo)")
        }
        removeCountdownOverlay()
        if (mode != BlockMode.TAMPER_PROTECTION) {
            pauseBackgroundMediaAudio()
        }

        if (mode == BlockMode.DAILY_LIMIT) {
            ReclaimAccessibilityService.lockedPackages.add(packageName)
            SecurityHelper.lockPackage(context.applicationContext, packageName)
        } else if (mode == BlockMode.CATEGORY_LIMIT && extraInfo.isNotEmpty()) {
            SecurityHelper.lockCategoryUntilMidnight(context.applicationContext, extraInfo)
        }

        SecurityHelper.performHaptic(context, "stamp", fromAccessibilityService = fromAccessibilityService)

        val targetAppName = resolveAppName(packageName)
        val (headline, meta) = buildBlockCopy(targetAppName, mode, extraInfo)
        if (mode == BlockMode.DAILY_LIMIT) {
            ReclaimNotificationManager.sendLockoutNotification(context, packageName, targetAppName)
        } else if (mode == BlockMode.CATEGORY_LIMIT && extraInfo.isNotEmpty()) {
            ReclaimNotificationManager.sendCategoryLockoutNotification(context, extraInfo, targetAppName)
        }

        // Cover the blocked app instantaneously with the WindowManager shield, then launch
        // BlockOverlayActivity to force the blocked app out of foreground (pausing feed & audio).
        showBlockOverlay(packageName, mode, headline, meta)
        val launchCooldown = lastActivityLaunchPkg == packageName && (now - lastActivityLaunchAt) < 350L
        if (!launchCooldown) {
            lastActivityLaunchPkg = packageName
            lastActivityLaunchAt = now
            BlockOverlayActivity.launch(context, packageName, mode, headline, meta) {
                hideBlockOverlay()
            }
        }
    }

    private fun resolveAppName(packageName: String): String {
        ReclaimAccessibilityService.appNameCache[packageName]?.let { return it }
        return try {
            val pm = context.packageManager
            val appInfo = pm.getApplicationInfo(packageName, 0)
            pm.getApplicationLabel(appInfo).toString().also {
                ReclaimAccessibilityService.appNameCache[packageName] = it
            }
        } catch (_: Exception) {
            packageName
        }
    }

    private fun buildBlockCopy(
        targetAppName: String,
        mode: BlockMode,
        extraInfo: String
    ): Pair<String, String> {
        return when (mode) {
            BlockMode.FOCUS_SESSION -> "Focus session active" to "$targetAppName is blocked until your focus session ends"
            BlockMode.CATEGORY_LIMIT -> {
                val catLabel = extraInfo.trim().lowercase(Locale.US).replaceFirstChar { it.uppercase() }.ifEmpty { "Category" }
                "$targetAppName is locked" to "$catLabel limit reached. Unlocks at 12:00 AM."
            }
            BlockMode.DAILY_LIMIT -> {
                "$targetAppName is locked" to "Daily limit reached. Unlocks at 12:00 AM."
            }
            BlockMode.TAMPER_PROTECTION -> {
                "Uninstall protection active" to extraInfo.ifEmpty {
                    "Uninstall and protection controls stay locked until 12:00 AM."
                }
            }
        }
    }

    fun isAppBlocked(packageName: String): Boolean {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(context)
            val now = System.currentTimeMillis()
            val entry = SecurityHelper.getParsedLockedApp(context, packageName) ?: return false

            val lockExpired = entry.lockExpirationTimestamp > 0L && now >= entry.lockExpirationTimestamp
            if (lockExpired) {
                ReclaimAccessibilityService.lockedPackages.remove(packageName)
                SecurityHelper.ensureDailyResetIfNeeded(context)
            }

            if (!SecurityHelper.isScheduleActiveToday(entry.scheduleType)) {
                ReclaimAccessibilityService.lockedPackages.remove(packageName)
                return false
            }

            val isLocked = !lockExpired && entry.isLocked
            if (isLocked || ReclaimAccessibilityService.lockedPackages.contains(packageName)) {
                return true
            }

            val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs)
            val storedUsedMs = if (lockExpired) 0.0 else entry.usedTodayMs
            val rawInitial = if (lockExpired) 0.0 else entry.initialUsageMs

            if (effectiveLimitMs > 0) {
                val liveUsage = SecurityHelper.getTodayPackageUsage(context, packageName).toDouble()
                val effectiveInitial = if (liveUsage >= rawInitial) rawInitial else 0.0
                val elapsedUsage = Math.max(storedUsedMs, Math.max(0.0, liveUsage - effectiveInitial))
                if (elapsedUsage >= effectiveLimitMs) {
                    return true
                }
            }
            return false
        } catch (e: Exception) {
            Log.e(tag, "Error checking isAppBlocked", e)
        }
        return false
    }

    fun checkCountdownIfAboutToBlock(packageName: String) {
        try {
            SecurityHelper.ensureDailyResetIfNeeded(context)
            if (SecurityHelper.isPackageExcludedFromEnforcement(context, packageName)) {
                return
            }

            val fiveMinMs = 5 * 60 * 1000L
            var bestRemainingMs = Long.MAX_VALUE
            var bestMode = BlockMode.DAILY_LIMIT
            var bestExtra = ""

            val appCategory = SecurityHelper.getPackageCategory(context, packageName)
            val catUsageCap = if (appCategory.isNotEmpty()) {
                SecurityHelper.getCategoryUsageAndCapMs(context, appCategory)
            } else {
                null
            }
            if (catUsageCap != null) {
                val (catUsageMs, catCapMs) = catUsageCap
                val catRemaining = catCapMs - catUsageMs
                if (catRemaining in 1L..fiveMinMs) {
                    val remainingMins = Math.max(1, Math.ceil(catRemaining / 60000.0).toInt())
                    val catLabel = appCategory.lowercase(Locale.US).replaceFirstChar { it.uppercase() }
                    ReclaimNotificationManager.sendWarningNotification(
                        context,
                        "cat_$appCategory",
                        "$catLabel apps",
                        remainingMins
                    )
                }
                if (catRemaining in 1L until 10_000L) {
                    bestRemainingMs = catRemaining
                    bestMode = BlockMode.CATEGORY_LIMIT
                    bestExtra = appCategory
                }
            }

            val entry = SecurityHelper.getParsedLockedApp(context, packageName)
            if (entry != null && SecurityHelper.isScheduleActiveToday(entry.scheduleType)) {
                val effectiveLimitMs = SecurityHelper.getEffectiveDailyLimitMs(entry.dailyLimitMs, entry.weekendLimitMs)
                if (effectiveLimitMs > 0) {
                    val liveUsageMs = SecurityHelper.getTodayPackageUsage(context, packageName).toDouble()
                    val effectiveInitial = if (liveUsageMs >= entry.initialUsageMs) entry.initialUsageMs else 0.0
                    val totalUsage = Math.max(entry.usedTodayMs, Math.max(0.0, liveUsageMs - effectiveInitial))
                    val appRemainingMs = (effectiveLimitMs - totalUsage).toLong()

                    if (appRemainingMs in 1L..fiveMinMs) {
                        val appName = resolveAppName(packageName)
                        val remainingMins = Math.max(1, Math.ceil(appRemainingMs / 60000.0).toInt())
                        ReclaimNotificationManager.sendWarningNotification(context, packageName, appName, remainingMins)
                    }
                    if (appRemainingMs in 1L until 10_000L && appRemainingMs < bestRemainingMs) {
                        bestRemainingMs = appRemainingMs
                        bestMode = BlockMode.DAILY_LIMIT
                        bestExtra = ""
                    }
                }
            }

            if (bestRemainingMs in 1L until 10_000L) {
                showCountdownOverlay(packageName, bestRemainingMs, bestMode, bestExtra)
            } else {
                removeCountdownOverlay()
            }
        } catch (e: Exception) {
            Log.e(tag, "Error checking countdown", e)
        }
    }

    fun showCountdownOverlay(
        packageName: String,
        remainingMs: Long,
        mode: BlockMode = BlockMode.DAILY_LIMIT,
        extraInfo: String = ""
    ) {
        if (released) return
        if (isCountdownShowing && countdownPackage == packageName) {
            countdownMode = mode
            countdownExtraInfo = extraInfo
            return
        }
        val clampedMs = Math.max(1000L, Math.min(10_000L, remainingMs))
        val remainingSecs = Math.max(1, Math.min(10, ((clampedMs + 999L) / 1000L).toInt()))

        val gen = countdownGen.incrementAndGet()
        val action = Runnable {
            if (released || countdownGen.get() != gen) return@Runnable
            try {
                mainHandler.removeCallbacks(countdownRunnable)
                val prev = countdownOverlayView
                if (prev != null) {
                    try {
                        windowManager?.removeViewImmediate(prev)
                    } catch (e: Exception) {
                        Log.w(tag, "countdownOverlayView was not attached", e)
                    }
                    countdownOverlayView = null
                }
                isCountdownShowing = false

                countdownPackage = packageName
                countdownMode = mode
                countdownExtraInfo = extraInfo
                countdownSeconds = remainingSecs
                countdownDeadlineMs = SystemClock.elapsedRealtime() + clampedMs

                val density = context.resources.displayMetrics.density
                val themeColors = ReclaimAccessibilityService.getNativeThemeColors(context)
                val widthPx = Math.round(70f * density)
                val heightPx = Math.round(80f * density)
                val accentTextColor = Color.parseColor(themeColors.fill)

                val layout = FrameLayout(context).apply {
                    alpha = 1.0f
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }

                val catImg = ImageView(context).apply {
                    setImageResource(ReclaimAccessibilityService.getNativeCountdownCatDrawable(context))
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

                val numText = TextView(context).apply {
                    text = countdownSeconds.toString()
                    setTextColor(accentTextColor)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
                    typeface = ReclaimAccessibilityService.nativeFont(context, "Bold")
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

                val params = WindowManager.LayoutParams(
                    widthPx,
                    heightPx,
                    windowType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    // Android 12+ drops touches below TYPE_APPLICATION_OVERLAY if opacity > 0.8f
                    alpha = if (
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        windowType == WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    ) 0.78f else 1.0f
                    gravity = Gravity.TOP or Gravity.START
                    x = (12 * density).toInt()
                    val statusBarId = context.resources.getIdentifier("status_bar_height", "dimen", "android")
                    val statusBarHeight = if (statusBarId > 0) {
                        context.resources.getDimensionPixelSize(statusBarId)
                    } else {
                        (24 * density).toInt()
                    }
                    y = statusBarHeight + (8 * density).toInt()
                }

                windowManager?.addView(layout, params)
                countdownOverlayView = layout
                isCountdownShowing = true

                playCountdownTickFeedback()
                val firstTickDelay = Math.min(1000L, Math.max(250L, clampedMs - ((remainingSecs - 1) * 1000L)))
                mainHandler.postDelayed(countdownRunnable, firstTickDelay)
            } catch (e: Exception) {
                Log.e(tag, "Failed to display countdown overlay", e)
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    fun removeCountdownOverlay() {
        countdownGen.incrementAndGet()
        val hadCountdown = isCountdownShowing || countdownPackage != null || countdownOverlayView != null
        isCountdownShowing = false
        countdownPackage = null
        if (!hadCountdown) return

        val action = Runnable {
            mainHandler.removeCallbacks(countdownRunnable)
            countdownTv = null
            try {
                countdownToneGen?.release()
            } catch (_: Exception) {}
            countdownToneGen = null
            try {
                val view = countdownOverlayView
                if (view != null) {
                    windowManager?.removeViewImmediate(view)
                    countdownOverlayView = null
                }
                isCountdownShowing = false
                countdownPackage = null
            } catch (e: Exception) {
                Log.w(tag, "Error removing countdown overlay", e)
                countdownOverlayView = null
            }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run()
        } else {
            mainHandler.post(action)
        }
    }

    fun evaluatePolledForegroundPackages(latestActivePackages: List<String>) {
        if (released) return
        val latestActivePkg = latestActivePackages.firstOrNull()
        if (isScreenLockedOrOff()) {
            hideBlockOverlay()
            if (isCountdownShowing) removeCountdownOverlay()
            return
        }

        if (BlockOverlayActivity.isVisible && BlockOverlayActivity.activeMode == BlockMode.FOCUS_SESSION) {
            if (!SecurityHelper.isFocusSessionActive(context)) {
                return
            }
        }

        val effectiveCandidate = latestActivePkg ?: currentForegroundPackage
        if (effectiveCandidate == context.packageName ||
            effectiveCandidate == "com.reclaim.app" ||
            (effectiveCandidate != null && effectiveCandidate.startsWith("com.reclaim"))
        ) {
            if (latestActivePkg != null) {
                currentForegroundPackage = latestActivePkg
            }
            hideBlockOverlay()
            if (isCountdownShowing) removeCountdownOverlay()
            return
        }

        if (latestActivePkg != null && SecurityHelper.isTamperCandidatePackage(context, latestActivePkg)) {
            val activeCls = SecurityHelper.getActiveForegroundClassName(latestActivePkg)
            val tamperReason = SecurityHelper.detectTamperReason(context, latestActivePkg, activeCls)
            if (tamperReason != null) {
                enforceBlock(latestActivePkg, BlockMode.TAMPER_PROTECTION, tamperReason)
                return
            }
        }

        if (latestActivePkg != null && isIgnoredPackage(latestActivePkg) && latestActivePackages.size <= 1) {
            return
        }

        val visibleApps = latestActivePackages.filter {
            it.isNotEmpty() && !isIgnoredPackage(it) && !isLauncherOrHome(it) && !isRecentsEvent(it, null)
        }
        val filteredLatest = visibleApps.firstOrNull() ?: latestActivePkg?.takeIf { !isIgnoredPackage(it) }
        val activePkg = filteredLatest ?: currentForegroundPackage
        if (filteredLatest != null) {
            currentForegroundPackage = filteredLatest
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

        if (isLauncherOrHome(activePkg) || isRecentsEvent(activePkg, null)) {
            // In split-screen/freeform, check secondary active pane before clearing.
            val secondaryBlocked = visibleApps.firstOrNull { cand ->
                !SecurityHelper.isPackageExcludedFromEnforcement(context, cand) && (
                    (SecurityHelper.isFocusSessionActive(context) && !isDialerOrEmergency(cand)) ||
                        run {
                            val c = SecurityHelper.getPackageCategory(context, cand)
                            c.isNotEmpty() && !SecurityHelper.isSystemCriticalOrDialer(cand) && SecurityHelper.isCategoryLimitExceeded(context, c)
                        } ||
                        isAppBlocked(cand)
                    )
            }
            if (secondaryBlocked == null) {
                hideBlockOverlay()
                if (isCountdownShowing) removeCountdownOverlay()
                return
            }
        }

        val candidatesToCheck = if (visibleApps.isNotEmpty()) visibleApps else listOf(activePkg)
        var blockedEntry: Triple<String, BlockMode, String>? = null
        val focusActive = SecurityHelper.isFocusSessionActive(context)
        for (pkg in candidatesToCheck) {
            if (SecurityHelper.isPackageExcludedFromEnforcement(context, pkg)) continue
            if (focusActive && !isDialerOrEmergency(pkg)) {
                blockedEntry = Triple(pkg, BlockMode.FOCUS_SESSION, "")
                break
            }
            val appCategory = SecurityHelper.getPackageCategory(context, pkg)
            if (appCategory.isNotEmpty() && !SecurityHelper.isSystemCriticalOrDialer(pkg) && SecurityHelper.isCategoryLimitExceeded(context, appCategory)) {
                blockedEntry = Triple(pkg, BlockMode.CATEGORY_LIMIT, appCategory)
                break
            }
            if (isAppBlocked(pkg)) {
                blockedEntry = Triple(pkg, BlockMode.DAILY_LIMIT, "")
                break
            }
        }

        if (blockedEntry != null) {
            val (blockedPkg, mode, extra) = blockedEntry
            if (activeOverlayPackage != null && activeOverlayPackage != blockedPkg) {
                hideBlockOverlay()
            }
            enforceBlock(blockedPkg, mode, extra)
            return
        }

        if (activeOverlayPackage != null && activeOverlayPackage != activePkg) {
            hideBlockOverlay()
        }

        if (SecurityHelper.isPackageExcludedFromEnforcement(context, activePkg)) {
            hideBlockOverlay()
            if (isCountdownShowing && countdownPackage == activePkg) {
                removeCountdownOverlay()
            }
            return
        }

        hideBlockOverlay()
        checkCountdownIfAboutToBlock(activePkg)
    }

    fun handleBankingExclusionsUpdated() {
        mainHandler.post {
            val actPkg = BlockOverlayActivity.activePackage
            if (actPkg != null && SecurityHelper.isPackageExcludedFromEnforcement(context, actPkg)) {
                BlockOverlayActivity.dismissIfPackageExcluded(actPkg)
            }
            val fg = currentForegroundPackage
            if (fg != null && SecurityHelper.isPackageExcludedFromEnforcement(context, fg)) {
                removeCountdownOverlay()
                if (activeOverlayPackage == fg) {
                    hideBlockOverlay()
                }
            }
        }
    }

    fun handleFocusSessionEnded() {
        mainHandler.post {
            BlockOverlayActivity.dismissIfFocusEnded()
            if (activeOverlayMode == BlockMode.FOCUS_SESSION) {
                val task = Runnable {
                    val fg = SecurityHelper.getLatestActiveForegroundPackageIncremental(context) ?: currentForegroundPackage
                    if (fg != null && !isScreenLockedOrOff() && !isLauncherOrHome(fg) && !SecurityHelper.isPackageExcludedFromEnforcement(context, fg)) {
                        val cat = SecurityHelper.getPackageCategory(context, fg)
                        if (cat.isNotEmpty() && SecurityHelper.isCategoryLimitExceeded(context, cat)) {
                            enforceBlock(fg, BlockMode.CATEGORY_LIMIT, cat)
                            return@Runnable
                        }
                        if (isAppBlocked(fg)) {
                            enforceBlock(fg, BlockMode.DAILY_LIMIT)
                            return@Runnable
                        }
                    }
                    hideBlockOverlay()
                }
                if (onBackgroundCheckRequested != null) {
                    onBackgroundCheckRequested.invoke(task)
                } else {
                    task.run()
                }
            }
        }
    }

    fun release() {
        released = true
        releaseTransientAudioFocus()
        BlockOverlayActivity.clearHideHook()
        mainHandler.removeCallbacksAndMessages(null)
        removeCountdownOverlay()
        hideBlockOverlay()
    }
}
