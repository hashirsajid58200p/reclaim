package com.reclaim.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.view.WindowManager

class AppMonitorService : Service() {

    companion object {
        private const val TAG = "AppMonitorService"
        const val ACTION_ENSURE_MONITOR = "com.reclaim.app.ACTION_ENSURE_MONITOR"
        const val ACTION_STOP_MONITOR = "com.reclaim.app.ACTION_STOP_MONITOR"

        @Volatile var isRunning: Boolean = false
            private set

        @Volatile private var instance: AppMonitorService? = null

        fun shouldRun(context: Context): Boolean {
            return SecurityHelper.hasAnyActiveEnforcement(context)
        }

        fun ensureRunningIfNeeded(context: Context) {
            val appCtx = context.applicationContext ?: context
            if (!shouldRun(appCtx)) {
                if (isRunning) {
                    try {
                        appCtx.stopService(Intent(appCtx, AppMonitorService::class.java))
                    } catch (_: Exception) {}
                }
                return
            }

            // If already running, wake its monitor thread / refresh notification without IPC overhead if possible
            instance?.let { running ->
                running.refreshStateAndNotification()
                return
            }

            val intent = Intent(appCtx, AppMonitorService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    appCtx.startForegroundService(intent)
                } else {
                    appCtx.startService(intent)
                }
            } catch (e: Exception) {
                // On Android 12+ background FGS starts outside boot/alarm exemptions can throw ForegroundServiceStartNotAllowedException
                ReclaimLogger.w(appCtx, TAG, "Could not start AppMonitorService foreground service: ${e.message}")
            }
        }

        fun onAccessibilityUnboundFallback(context: Context) {
            ensureRunningIfNeeded(context)
            instance?.wakePollingIfEligible()
        }

        fun handleBankingExclusionsUpdated() {
            instance?.overlayController?.handleBankingExclusionsUpdated()
        }

        fun handleFocusSessionEnded() {
            instance?.overlayController?.handleFocusSessionEnded()
        }

        fun handleMidnightReset() {
            instance?.overlayController?.let { ctrl ->
                instance?.mainHandler?.post {
                    BlockOverlayActivity.dismissActive()
                    ctrl.removeCountdownOverlay()
                    ctrl.hideBlockOverlay()
                }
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
                    monitorHandler?.removeCallbacks(monitorRunnable)
                    SecurityHelper.resetForegroundCursor()
                    overlayController?.hideBlockOverlay()
                    overlayController?.removeCountdownOverlay()
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    SecurityHelper.resetForegroundCursor()
                    wakePollingIfEligible()
                    monitorHandler?.postDelayed({
                        if (instance === this@AppMonitorService) {
                            wakePollingIfEligible()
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
                ReclaimAccessibilityService.instance?.syncMonitoredPackagesToServiceInfo()
                ensureRunningIfNeeded(context)
            }
        }
    }

    private val monitorRunnable = object : Runnable {
        override fun run() {
            val ctrl = overlayController ?: return
            var shouldReschedule = false
            var nextDelayMs = 150L
            try {
                if (!shouldRun(this@AppMonitorService)) {
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    stopForegroundAndSelf()
                    return
                }

                if (!SecurityHelper.isDisplayInteractive(this@AppMonitorService)) {
                    // Screen truly off: stop polling cleanly until SCREEN_ON.
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    return
                }

                val isInstantWithBoundA11y =
                    SecurityHelper.getEnforcementMode(this@AppMonitorService) == SecurityHelper.MODE_INSTANT_ACCESSIBILITY &&
                        ReclaimAccessibilityService.instance != null

                if (isInstantWithBoundA11y) {
                    // Instant Shield is bound & active; AppMonitorService acts purely as FGS survival anchor.
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    return
                }

                shouldReschedule = true
                if (ctrl.isScreenLockedOrOff()) {
                    // Screen interactive on keyguard (or Screen Lock = None transition): low-power 1000ms poll.
                    ctrl.hideBlockOverlay()
                    ctrl.removeCountdownOverlay()
                    nextDelayMs = 1000L
                    return
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this@AppMonitorService)) {
                    nextDelayMs = 2000L
                    return
                }

                val latestPkgs = SecurityHelper.getActiveForegroundPackagesIncremental(this@AppMonitorService)
                ctrl.evaluatePolledForegroundPackages(latestPkgs)
                val activePkg = ctrl.currentForegroundPackage
                val inSelfApp = activePkg != null &&
                    (activePkg == packageName || activePkg == "com.reclaim.app" || activePkg.startsWith("com.reclaim"))
                nextDelayMs = when {
                    ctrl.isOverlayOrCountdownActive() || BlockOverlayActivity.isVisible -> 350L
                    inSelfApp -> 350L
                    activePkg != null &&
                        SecurityHelper.getParsedLockedApp(this@AppMonitorService, activePkg) == null &&
                        SecurityHelper.getCategoryLimits(this@AppMonitorService).isEmpty() &&
                        !SecurityHelper.isFocusSessionActive(this@AppMonitorService) -> 200L
                    else -> 150L
                }
            } catch (e: Exception) {
                ReclaimLogger.e(this@AppMonitorService, TAG, "Monitor loop error", e)
                nextDelayMs = 1000L
            } finally {
                if (shouldReschedule && instance === this@AppMonitorService) {
                    monitorHandler?.postDelayed(this, nextDelayMs)
                }
            }
        }
    }

    private fun overlayWindowType(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
    }

    private fun sendToHome(): Boolean {
        return try {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            startActivity(homeIntent)
            true
        } catch (e: Exception) {
            ReclaimLogger.w(this, TAG, "Home intent launch failed", e)
            false
        }
    }

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        instance = this

        val thread = HandlerThread("ReclaimMonitorThread", Process.THREAD_PRIORITY_BACKGROUND)
        thread.start()
        monitorThread = thread
        monitorHandler = Handler(thread.looper)

        overlayController = ReclaimOverlayController(
            context = this,
            windowType = overlayWindowType(),
            mainHandler = mainHandler,
            tag = TAG,
            fromAccessibilityService = false,
            onCloseToHome = { sendToHome() },
            onBackgroundCheckRequested = { task ->
                monitorHandler?.post(task) ?: task.run()
            }
        )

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

        promoteToForeground()
        ReclaimLogger.i(this, TAG, "AppMonitorService created")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Always satisfy Android's 5s startForeground requirement first when started via startForegroundService
        promoteToForeground()

        if (intent?.action == ACTION_STOP_MONITOR || !shouldRun(this)) {
            stopForegroundAndSelf()
            return START_NOT_STICKY
        }

        wakePollingIfEligible()
        return START_STICKY
    }

    private fun refreshStateAndNotification() {
        promoteToForeground()
        if (!shouldRun(this)) {
            stopForegroundAndSelf()
        } else {
            wakePollingIfEligible()
        }
    }

    fun wakePollingIfEligible() {
        val ctrl = overlayController ?: return
        val handler = monitorHandler ?: return
        handler.removeCallbacks(monitorRunnable)

        val isInstantWithBoundA11y =
            SecurityHelper.getEnforcementMode(this) == SecurityHelper.MODE_INSTANT_ACCESSIBILITY &&
                ReclaimAccessibilityService.instance != null

        if (isInstantWithBoundA11y) {
            ctrl.hideBlockOverlay()
            ctrl.removeCountdownOverlay()
            return
        }

        if (SecurityHelper.isDisplayInteractive(this) && shouldRun(this)) {
            handler.post(monitorRunnable)
        }
    }

    private fun promoteToForeground() {
        try {
            ReclaimNotificationManager.initChannels(this)
            val summary = ReclaimNotificationManager.buildActiveSummary(this)
            val notification = ReclaimNotificationManager.buildStatusBarNotification(this, summary) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    ReclaimNotificationManager.STATUS_BAR_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else {
                startForeground(ReclaimNotificationManager.STATUS_BAR_NOTIFICATION_ID, notification)
            }
        } catch (e: Exception) {
            ReclaimLogger.w(this, TAG, "promoteToForeground error", e)
        }
    }

    private fun stopForegroundAndSelf() {
        isRunning = false
        if (instance === this) {
            instance = null
        }
        monitorHandler?.removeCallbacks(monitorRunnable)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        } catch (_: Exception) {}
        stopSelf()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        try {
            if (!shouldRun(this)) return
            val alarmManager = getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val recoveryIntent = Intent(this, MidnightResetReceiver::class.java).apply {
                action = ACTION_ENSURE_MONITOR
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            val pendingIntent = PendingIntent.getBroadcast(this, 1009, recoveryIntent, flags)
            val triggerAt = SystemClock.elapsedRealtime() + 1000L
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pendingIntent)
                } else {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pendingIntent)
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pendingIntent)
            } else {
                alarmManager.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pendingIntent)
            }
            ReclaimLogger.i(this, TAG, "Scheduled 1s AppMonitorService recovery ping on task removal")
        } catch (e: Exception) {
            ReclaimLogger.w(this, TAG, "onTaskRemoved recovery ping error", e)
        }
    }

    override fun onDestroy() {
        isRunning = false
        if (instance === this) {
            instance = null
        }
        monitorHandler?.removeCallbacksAndMessages(null)
        monitorThread?.quitSafely()
        monitorThread = null
        monitorHandler = null

        if (screenReceiverRegistered) {
            try { unregisterReceiver(screenStateReceiver) } catch (_: Exception) {}
            screenReceiverRegistered = false
        }
        if (packageReceiverRegistered) {
            try { unregisterReceiver(packageChangeReceiver) } catch (_: Exception) {}
            packageReceiverRegistered = false
        }

        overlayController?.release()
        overlayController = null
        ReclaimLogger.i(this, TAG, "AppMonitorService destroyed")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
