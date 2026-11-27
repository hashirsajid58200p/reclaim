package com.reclaim.app

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.util.Log
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.ConcurrentHashMap

class ReclaimAccessibilityService : AccessibilityService() {

    companion object {
        private const val TAG = "ReclaimAccessibility"

        val lockedPackages: MutableSet<String> = ConcurrentHashMap.newKeySet()
        @Volatile var instance: ReclaimAccessibilityService? = null
        val appNameCache: ConcurrentHashMap<String, String> = ConcurrentHashMap()
        private val fontCache = ConcurrentHashMap<String, Typeface>()

        data class ThemeColorSet(
            val fill: String,
            val onFill: String,
            val lightInk: String
        )

        data class NativeSurfaceSet(
            val canvas: Int,
            val surface: Int,
            val border: Int,
            val primary: Int,
            val secondary: Int
        )

        fun nativeFont(context: Context, weight: String = "Regular"): Typeface {
            val assetWeight = when (weight) {
                "SemiBold", "Bold", "Medium" -> weight
                else -> "Regular"
            }
            fontCache[assetWeight]?.let { return it }
            val loaded = try {
                Typeface.createFromAsset(context.assets, "fonts/Inter-$assetWeight.otf")
            } catch (_: Exception) {
                val style = if (assetWeight == "SemiBold" || assetWeight == "Bold") Typeface.BOLD else Typeface.NORMAL
                Typeface.create("sans-serif", style)
            }
            fontCache[assetWeight] = loaded
            return loaded
        }

        fun isNativeDark(context: Context): Boolean {
            val prefs = SecurityHelper.getAppPrefs(context)
            return when (prefs.getString("pref_appearance_mode", "system")) {
                "light" -> false
                "dark" -> true
                else -> (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
        }

        fun getNativeThemeKey(context: Context): String {
            val prefs = SecurityHelper.getAppPrefs(context)
            return (prefs.getString("pref_color_theme", "glacier") ?: "glacier").lowercase()
        }

        fun getNativeThemeColors(context: Context): ThemeColorSet {
            return when (getNativeThemeKey(context)) {
                "ocean" -> ThemeColorSet("#8ED3CC", "#102D2A", "#276862")
                "coral" -> ThemeColorSet("#E8A08F", "#2A1714", "#965043")
                "mint" -> ThemeColorSet("#A9D8B2", "#193322", "#326343")
                "apricot" -> ThemeColorSet("#EDB075", "#302113", "#8B4C1F")
                else -> ThemeColorSet("#9CBFF0", "#142438", "#315D94")
            }
        }

        fun getNativeSurfaces(context: Context, dark: Boolean): NativeSurfaceSet {
            val key = getNativeThemeKey(context)
            val hexes = if (dark) {
                when (key) {
                    "ocean" -> arrayOf("#151D1C", "#1D2726", "#2D3C3A", "#F0F6F5", "#A0B0AE")
                    "coral" -> arrayOf("#1D1817", "#26201E", "#382E2B", "#F7F2F0", "#B3A6A2")
                    "mint" -> arrayOf("#161D18", "#1E2721", "#2E3D33", "#F0F7F2", "#A1B0A6")
                    "apricot" -> arrayOf("#1E1A15", "#27221B", "#393127", "#F7F3EE", "#B3AAA0")
                    else -> arrayOf("#161A22", "#1F242F", "#30384A", "#F0F4FA", "#A1AAB8")
                }
            } else {
                when (key) {
                    "ocean" -> arrayOf("#EDF7F6", "#FAFEFD", "#CFE5E3", "#141C1B", "#4F6361")
                    "coral" -> arrayOf("#FAF0EC", "#FFFDFC", "#EADAD4", "#1C1716", "#635855")
                    "mint" -> arrayOf("#EEF7F0", "#FAFEFB", "#D0E5D5", "#141D17", "#506356")
                    "apricot" -> arrayOf("#FAF3E8", "#FFFDF9", "#EAE0D0", "#1C1915", "#635B52")
                    else -> arrayOf("#EEF4FB", "#FBFDFF", "#D2DFF0", "#151922", "#525D70")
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

        fun getNativeOverlayCatDrawable(context: Context): Int {
            return when (getNativeThemeKey(context)) {
                "ocean" -> R.drawable.overlay_cat_ocean
                "coral" -> R.drawable.overlay_cat_coral
                "mint" -> R.drawable.overlay_cat_mint
                "apricot" -> R.drawable.overlay_cat_apricot
                else -> R.drawable.overlay_cat_glacier
            }
        }

        fun getNativeCountdownCatDrawable(context: Context): Int {
            return when (getNativeThemeKey(context)) {
                "ocean" -> R.drawable.countdown_cat_ocean
                "coral" -> R.drawable.countdown_cat_coral
                "mint" -> R.drawable.countdown_cat_mint
                "apricot" -> R.drawable.countdown_cat_apricot
                else -> R.drawable.countdown_cat_glacier
            }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var monitorThread: HandlerThread? = null
    private var monitorHandler: Handler? = null
    private var overlayController: ReclaimOverlayController? = null

    private var screenReceiverRegistered = false
    private var packageReceiverRegistered = false

    private val screenStateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    monitorHandler?.removeCallbacks(safetyNetRunnable)
                    SecurityHelper.resetForegroundCursor()
                    overlayController?.hideBlockOverlay()
                    overlayController?.removeCountdownOverlay()
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    SecurityHelper.resetForegroundCursor()
                    scheduleSafetyNetIfEligible()
                    monitorHandler?.postDelayed({
                        if (instance === this@ReclaimAccessibilityService) {
                            scheduleSafetyNetIfEligible()
                        }
                    }, 350L)
                }
            }
        }
    }

    private val packageChangeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent?) {
            val replacing = intent?.getBooleanExtra(Intent.EXTRA_REPLACING, false) == true
            val pkg = intent?.data?.schemeSpecificPart
            monitorHandler?.post {
                SecurityHelper.invalidatePackageCaches()
                if (intent?.action == Intent.ACTION_PACKAGE_REMOVED && !replacing && !pkg.isNullOrEmpty()) {
                    SecurityHelper.pruneUninstalledPackage(context, pkg)
                }
                syncMonitoredPackagesInternal()
                AppMonitorService.ensureRunningIfNeeded(applicationContext)
            }
        }
    }

    private fun overlayWindowType(): Int {
        // Explicit WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY | FLAG_NOT_FOCUSABLE
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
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

    private fun isInstantAccessibilityActive(): Boolean {
        return SecurityHelper.getEnforcementMode(this) == SecurityHelper.MODE_INSTANT_ACCESSIBILITY
    }

    private val safetyNetRunnable = object : Runnable {
        override fun run() {
            val ctrl = overlayController ?: return
            var shouldReschedule = false
            var nextDelayMs = 3000L
            try {
                if (!isInstantAccessibilityActive() || !SecurityHelper.hasAnyActiveEnforcement(this@ReclaimAccessibilityService)) {
                    BlockOverlayActivity.dismissIfFocusEnded()
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    return
                }

                if (!SecurityHelper.isDisplayInteractive(this@ReclaimAccessibilityService)) {
                    // Display is truly off: stop polling completely until SCREEN_ON.
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    return
                }

                shouldReschedule = true
                if (ctrl.isScreenLockedOrOff()) {
                    // Display is interactive on keyguard (or unlocking without USER_PRESENT / Screen Lock = None): keep low-power polling.
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    nextDelayMs = 1000L
                    return
                }

                val latestActivePkgs = SecurityHelper.getActiveForegroundPackagesIncremental(
                    this@ReclaimAccessibilityService
                )
                ctrl.evaluatePolledForegroundPackages(latestActivePkgs)

                val activePkg = ctrl.currentForegroundPackage
                nextDelayMs = when {
                    ctrl.isOverlayOrCountdownActive() -> 400L
                    activePkg != null && isTrackedOrCategoryMonitored(activePkg) -> 1000L
                    else -> 3000L
                }
            } catch (e: Exception) {
                Log.e(TAG, "Safety net runnable error", e)
                nextDelayMs = 2000L
            } finally {
                if (shouldReschedule && instance === this@ReclaimAccessibilityService) {
                    monitorHandler?.postDelayed(this, nextDelayMs)
                }
            }
        }
    }

    private fun isTrackedOrCategoryMonitored(pkg: String): Boolean {
        return try {
            if (SecurityHelper.getParsedLockedApp(this, pkg) != null) return true
            val catLimits = SecurityHelper.getCategoryLimits(this)
            if (catLimits.values.any { it > 0L }) {
                val cat = SecurityHelper.getPackageCategory(this, pkg)
                if ((catLimits[cat] ?: 0L) > 0L) return true
            }
            SecurityHelper.isFocusSessionActive(this)
        } catch (_: Exception) {
            false
        }
    }

    private fun scheduleSafetyNetIfEligible() {
        val ctrl = overlayController ?: return
        val handler = monitorHandler ?: return
        handler.removeCallbacks(safetyNetRunnable)
        if (SecurityHelper.isDisplayInteractive(this) &&
            isInstantAccessibilityActive() &&
            SecurityHelper.hasAnyActiveEnforcement(this)
        ) {
            handler.post(safetyNetRunnable)
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        ReclaimLogger.i(this, TAG, "ReclaimAccessibilityService connected")

        val thread = HandlerThread("ReclaimA11yMonitorThread", Process.THREAD_PRIORITY_BACKGROUND)
        thread.start()
        monitorThread = thread
        monitorHandler = Handler(thread.looper)

        overlayController = ReclaimOverlayController(
            context = this,
            windowType = overlayWindowType(),
            mainHandler = mainHandler,
            tag = TAG,
            fromAccessibilityService = true,
            onCloseToHome = { sendToHome() },
            onOverlayStateChanged = { overlayVisible ->
                if (overlayVisible) {
                    monitorHandler?.removeCallbacks(safetyNetRunnable)
                    monitorHandler?.postDelayed(safetyNetRunnable, 400L)
                }
            },
            onBackgroundCheckRequested = { task ->
                monitorHandler?.post(task) ?: task.run()
            }
        )

        registerDynamicReceivers()

        monitorHandler?.post {
            if (instance !== this@ReclaimAccessibilityService) return@post
            try {
                ReclaimNotificationManager.clearWatchdogDelivery(this@ReclaimAccessibilityService)
                ReclaimNotificationManager.initChannels(this@ReclaimAccessibilityService)
                SecurityHelper.ensureDailyResetIfNeeded(this@ReclaimAccessibilityService)
                SecurityHelper.restoreLockedApps(this@ReclaimAccessibilityService)
                SecurityHelper.scheduleMidnightReset(this@ReclaimAccessibilityService)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(this@ReclaimAccessibilityService)
                AccessibilityWatchdogWorker.schedule(this@ReclaimAccessibilityService)
                syncMonitoredPackagesInternal()
                AppMonitorService.ensureRunningIfNeeded(applicationContext)
                scheduleSafetyNetIfEligible()
            } catch (e: Exception) {
                ReclaimLogger.e(this@ReclaimAccessibilityService, TAG, "Error during onServiceConnected initialization", e)
            }
        }

        emitAccessibilityStateChanged(true)
        Log.i(TAG, "ReclaimAccessibilityService connected successfully")
    }

    private fun registerDynamicReceivers() {
        if (!screenReceiverRegistered) {
            try {
                val screenFilter = IntentFilter().apply {
                    addAction(Intent.ACTION_SCREEN_OFF)
                    addAction(Intent.ACTION_SCREEN_ON)
                    addAction(Intent.ACTION_USER_PRESENT)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    registerReceiver(screenStateReceiver, screenFilter, Context.RECEIVER_NOT_EXPORTED)
                } else {
                    registerReceiver(screenStateReceiver, screenFilter)
                }
                screenReceiverRegistered = true
            } catch (e: Exception) {
                ReclaimLogger.w(this, TAG, "Failed registering screenStateReceiver", e)
            }
        }
        if (!packageReceiverRegistered) {
            try {
                val pkgFilter = IntentFilter().apply {
                    addAction(Intent.ACTION_PACKAGE_ADDED)
                    addAction(Intent.ACTION_PACKAGE_REMOVED)
                    addAction(Intent.ACTION_PACKAGE_REPLACED)
                    addDataScheme("package")
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    registerReceiver(packageChangeReceiver, pkgFilter, Context.RECEIVER_NOT_EXPORTED)
                } else {
                    registerReceiver(packageChangeReceiver, pkgFilter)
                }
                packageReceiverRegistered = true
            } catch (e: Exception) {
                ReclaimLogger.w(this, TAG, "Failed registering packageChangeReceiver", e)
            }
        }
    }

    private fun unregisterDynamicReceivers() {
        if (screenReceiverRegistered) {
            try { unregisterReceiver(screenStateReceiver) } catch (_: Exception) {}
            screenReceiverRegistered = false
        }
        if (packageReceiverRegistered) {
            try { unregisterReceiver(packageChangeReceiver) } catch (_: Exception) {}
            packageReceiverRegistered = false
        }
    }

    private fun cleanupOverlaysAndHandlers() {
        unregisterDynamicReceivers()
        monitorHandler?.removeCallbacksAndMessages(null)
        monitorThread?.quitSafely()
        monitorThread = null
        monitorHandler = null
        mainHandler.removeCallbacksAndMessages(null)
        overlayController?.release()
        overlayController = null
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        val appCtx = applicationContext ?: this
        val task = Runnable {
            try {
                SecurityHelper.ensureDailyResetIfNeeded(appCtx)
                SecurityHelper.restoreLockedApps(appCtx)
                SecurityHelper.scheduleMidnightReset(appCtx)
                SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(appCtx)
                AccessibilityWatchdogWorker.schedule(appCtx)
                AppMonitorService.ensureRunningIfNeeded(appCtx)
                scheduleSafetyNetIfEligible()
            } catch (e: Exception) {
                Log.e(TAG, "Error in onTaskRemoved", e)
            }
        }
        val handler = monitorHandler
        if (handler != null) {
            handler.post(task)
        } else {
            java.util.concurrent.Executors.newSingleThreadExecutor().let { exec ->
                exec.execute {
                    try {
                        task.run()
                    } finally {
                        exec.shutdown()
                    }
                }
            }
        }
    }

    override fun onUnbind(intent: Intent?): Boolean {
        ReclaimLogger.w(this, TAG, "ReclaimAccessibilityService unbound by system")
        if (instance === this) {
            instance = null
        }
        cleanupOverlaysAndHandlers()
        emitAccessibilityStateChanged(false)
        // Seamless zero-gap fallback to UsageEvents + TYPE_APPLICATION_OVERLAY
        AppMonitorService.onAccessibilityUnboundFallback(applicationContext)
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        super.onDestroy()
        if (instance === this) {
            instance = null
        }
        cleanupOverlaysAndHandlers()
        emitAccessibilityStateChanged(false)
        AppMonitorService.onAccessibilityUnboundFallback(applicationContext)
        ReclaimLogger.i(this, TAG, "ReclaimAccessibilityService destroyed")
    }

    override fun onInterrupt() {
        ReclaimLogger.w(this, TAG, "ReclaimAccessibilityService interrupted")
    }

    fun syncMonitoredPackagesToServiceInfo() {
        val handler = monitorHandler
        if (handler != null && Looper.myLooper() != handler.looper) {
            handler.post { syncMonitoredPackagesInternal() }
            return
        }
        syncMonitoredPackagesInternal()
    }

    private fun syncMonitoredPackagesInternal() {
        try {
            val info = serviceInfo ?: return
            if (!isInstantAccessibilityActive() || !SecurityHelper.hasAnyActiveEnforcement(this)) {
                // Idle or Banking-Safe Mode: monitor zero packages to avoid redundant accessibility wakeups
                info.packageNames = emptyArray()
                setServiceInfo(info)
                monitorHandler?.removeCallbacks(safetyNetRunnable)
                overlayController?.hideBlockOverlay()
                overlayController?.removeCountdownOverlay()
                return
            }

            val focusActive = SecurityHelper.isFocusSessionActive(this)
            if (focusActive) {
                info.packageNames = null
                setServiceInfo(info)
                scheduleSafetyNetIfEligible()
                return
            }

            val targetPackages = mutableSetOf<String>()
            targetPackages.addAll(SecurityHelper.getHomePackages(this))
            // Keep own package & SystemUI monitored so returning to Reclaim or opening Recents/Shade dismisses overlays fast.
            targetPackages.add(packageName)
            targetPackages.add("com.android.systemui")
            val trackedSet = mutableSetOf<String>()
            for (entry in SecurityHelper.getParsedLockedApps(this)) {
                trackedSet.add(entry.packageName)
                targetPackages.add(entry.packageName)
            }

            val catLimits = SecurityHelper.getCategoryLimits(this).filterValues { it > 0L }.keys
            if (catLimits.isNotEmpty()) {
                val pm = packageManager
                val mainIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                val launchables = pm.queryIntentActivities(mainIntent, 0)
                for (ri in launchables) {
                    val pkg = ri.activityInfo?.packageName ?: continue
                    if (pkg == packageName || pkg.startsWith("com.reclaim")) continue
                    val cat = SecurityHelper.inferAppCategory(this, pkg, null)
                    if (cat in catLimits) {
                        targetPackages.add(pkg)
                    }
                }
            }

            if (SecurityHelper.hasActiveLocksFast(this)) {
                targetPackages.add("com.android.settings")
                targetPackages.addAll(SecurityHelper.getPackageInstallerPackages(this))
            }

            info.packageNames = if (targetPackages.isEmpty()) emptyArray() else targetPackages.toTypedArray()
            setServiceInfo(info)
            scheduleSafetyNetIfEligible()
        } catch (e: Exception) {
            ReclaimLogger.w(this, TAG, "syncMonitoredPackagesToServiceInfo failed", e)
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val ctrl = overlayController ?: return
        try {
            if (event == null) return
            if (!isInstantAccessibilityActive()) {
                ctrl.hideBlockOverlay()
                ctrl.removeCountdownOverlay()
                return
            }

            if (ctrl.isScreenLockedOrOff()) {
                ctrl.hideBlockOverlay()
                ctrl.removeCountdownOverlay()
                return
            }

            if (event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
                monitorHandler?.post {
                    if (instance !== this@ReclaimAccessibilityService) return@post
                    val activePkgs = SecurityHelper.getActiveForegroundPackagesIncremental(this@ReclaimAccessibilityService)
                    ctrl.evaluatePolledForegroundPackages(activePkgs)
                    scheduleSafetyNetIfEligible()
                }
                return
            }

            val eventPkg = event.packageName?.toString() ?: return
            val eventCls = event.className?.toString()
            val eventText = buildString {
                for (part in event.text) {
                    if (!part.isNullOrBlank()) {
                        if (isNotEmpty()) append(' ')
                        append(part)
                    }
                }
                val desc = event.contentDescription
                if (!desc.isNullOrBlank()) {
                    if (isNotEmpty()) append(' ')
                    append(desc)
                }
            }

            if (ctrl.isRecentsEvent(eventPkg, eventCls)) {
                ctrl.hideBlockOverlay()
                ctrl.removeCountdownOverlay()
                ctrl.currentForegroundPackage = eventPkg
                return
            }

            if (eventPkg == packageName || eventPkg == "com.reclaim.app" || eventPkg.startsWith("com.reclaim")) {
                val isSelfOverlayWindow =
                    eventCls == android.widget.FrameLayout::class.java.name ||
                        eventCls?.startsWith("android.widget.") == true ||
                        eventCls?.contains("BlockOverlayActivity") == true
                if (isSelfOverlayWindow) {
                    return
                }
                ctrl.hideBlockOverlay()
                ctrl.removeCountdownOverlay()
                ctrl.currentForegroundPackage = eventPkg
                return
            }

            val isTamperCandidate = SecurityHelper.isTamperCandidatePackage(this, eventPkg)
            if (!isTamperCandidate && ctrl.isIgnoredPackage(eventPkg)) return

            if (ctrl.isCountdownShowing && ctrl.countdownPackage != eventPkg) {
                ctrl.removeCountdownOverlay()
            }
            if (ctrl.activeOverlayPackage != null && ctrl.activeOverlayPackage != eventPkg) {
                ctrl.hideBlockOverlay()
            }
            if (ctrl.closingTargetPackage != null && eventPkg != ctrl.closingTargetPackage) {
                ctrl.closingTargetPackage = null
                ctrl.closingFromHomeUntilMs = 0L
            }

            ctrl.currentForegroundPackage = eventPkg

            if (ctrl.isLauncherOrHome(eventPkg)) {
                if (BuildConfig.DEBUG) {
                    Log.i(TAG, "Arrived at launcher: $eventPkg")
                }
                ctrl.hideBlockOverlay()
                ctrl.removeCountdownOverlay()
                ctrl.closingTargetPackage = null
                ctrl.closingFromHomeUntilMs = 0L
                return
            }

            // Offload UsageStats checks onto monitorHandler, re-verifying live foreground before enforcing
            monitorHandler?.post {
                try {
                    if (instance !== this@ReclaimAccessibilityService) return@post
                    if (ctrl.currentForegroundPackage != eventPkg ||
                        ctrl.isLauncherOrHome(ctrl.currentForegroundPackage ?: "") ||
                        ctrl.isScreenLockedOrOff()
                    ) {
                        return@post
                    }
                    if (isTamperCandidate) {
                        val tamperReason = SecurityHelper.detectTamperReason(
                            this@ReclaimAccessibilityService,
                            eventPkg,
                            eventCls,
                            eventText
                        )
                        if (tamperReason != null) {
                            ctrl.enforceBlock(eventPkg, ReclaimOverlayController.BlockMode.TAMPER_PROTECTION, tamperReason)
                            return@post
                        }
                        if (ctrl.isIgnoredPackage(eventPkg)) {
                            return@post
                        }
                    }
                    if (SecurityHelper.isPackageExcludedFromEnforcement(this@ReclaimAccessibilityService, eventPkg)) {
                        ctrl.hideBlockOverlay()
                        if (ctrl.isCountdownShowing) {
                            ctrl.removeCountdownOverlay()
                        }
                        return@post
                    }
                    if (SecurityHelper.isFocusSessionActive(this@ReclaimAccessibilityService)) {
                        if (!ctrl.isIgnoredPackage(eventPkg) && !ctrl.isLauncherOrHome(eventPkg) && !ctrl.isDialerOrEmergency(eventPkg)) {
                            if (ctrl.currentForegroundPackage == eventPkg) {
                                ctrl.enforceBlock(eventPkg, ReclaimOverlayController.BlockMode.FOCUS_SESSION)
                            }
                            return@post
                        }
                    }

                    // Instant fast-path for already-locked per-app entries before running UsageEvents scans
                    val trackedEntry = SecurityHelper.getParsedLockedApp(this@ReclaimAccessibilityService, eventPkg)
                    if (trackedEntry != null &&
                        SecurityHelper.isScheduleActiveToday(trackedEntry.scheduleType) &&
                        (trackedEntry.isLocked || lockedPackages.contains(eventPkg))
                    ) {
                        if (ctrl.currentForegroundPackage == eventPkg) {
                            ctrl.enforceBlock(eventPkg, ReclaimOverlayController.BlockMode.DAILY_LIMIT)
                        }
                        return@post
                    }

                    val appCategory = SecurityHelper.getPackageCategory(this@ReclaimAccessibilityService, eventPkg)
                    val isExplicitlyTracked = trackedEntry != null
                    if (appCategory.isNotEmpty() &&
                        (isExplicitlyTracked || !SecurityHelper.isSystemCriticalOrDialer(eventPkg)) &&
                        SecurityHelper.isCategoryLimitExceeded(this@ReclaimAccessibilityService, appCategory)
                    ) {
                        if (ctrl.currentForegroundPackage == eventPkg) {
                            ctrl.enforceBlock(eventPkg, ReclaimOverlayController.BlockMode.CATEGORY_LIMIT, appCategory)
                        }
                        return@post
                    }

                    if (ctrl.isAppBlocked(eventPkg)) {
                        if (ctrl.currentForegroundPackage == eventPkg) {
                            ctrl.enforceBlock(eventPkg, ReclaimOverlayController.BlockMode.DAILY_LIMIT)
                        }
                    } else {
                        ctrl.hideBlockOverlay()
                        ctrl.checkCountdownIfAboutToBlock(eventPkg)
                    }
                } catch (bgErr: Exception) {
                    ReclaimLogger.w(this@ReclaimAccessibilityService, TAG, "Monitor thread event error", bgErr)
                }
                scheduleSafetyNetIfEligible()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error handling accessibility event", e)
        }
    }

    fun performHomeAction(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)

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

    fun resetDailyUsage() {
        SecurityHelper.resetForegroundCursor()
        mainHandler.post {
            BlockOverlayActivity.dismissActive()
            overlayController?.removeCountdownOverlay()
            overlayController?.hideBlockOverlay()
        }
    }

    fun handleBankingExclusionsUpdated() {
        syncMonitoredPackagesToServiceInfo()
        overlayController?.handleBankingExclusionsUpdated()
    }

    fun handleFocusSessionEnded() {
        syncMonitoredPackagesToServiceInfo()
        overlayController?.handleFocusSessionEnded()
    }
}
