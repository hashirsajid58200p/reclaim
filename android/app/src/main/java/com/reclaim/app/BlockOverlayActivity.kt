package com.reclaim.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.WindowManager

import java.lang.ref.WeakReference

/**
 * Full-screen native lock Activity launched on top of a blocked app so Android pauses/stops
 * the underlying app immediately (silencing Reels/video audio and halting background loads).
 */
class BlockOverlayActivity : Activity() {

    companion object {
        const val EXTRA_PACKAGE = "extra_package"
        const val EXTRA_MODE = "extra_mode"
        const val EXTRA_HEADLINE = "extra_headline"
        const val EXTRA_META = "extra_meta"

        @Volatile var isVisible: Boolean = false
            private set
        @Volatile var activePackage: String? = null
            private set
        @Volatile var activeMode: ReclaimOverlayController.BlockMode? = null
            private set

        @Volatile private var activeControllerHideHook: WeakReference<(() -> Unit)>? = null
        @Volatile private var instanceRef: WeakReference<BlockOverlayActivity>? = null

        fun clearHideHook() {
            activeControllerHideHook = null
        }

        fun launch(
            context: Context,
            packageName: String,
            mode: ReclaimOverlayController.BlockMode,
            headline: String,
            meta: String,
            hideOverlayHook: () -> Unit
        ): Boolean {
            activeControllerHideHook = WeakReference(hideOverlayHook)
            return try {
                val intent = Intent(context, BlockOverlayActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP or
                            Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or
                            Intent.FLAG_ACTIVITY_NO_ANIMATION
                    )
                    putExtra(EXTRA_PACKAGE, packageName)
                    putExtra(EXTRA_MODE, mode.name)
                    putExtra(EXTRA_HEADLINE, headline)
                    putExtra(EXTRA_META, meta)
                }
                context.startActivity(intent)
                true
            } catch (_: Exception) {
                activeControllerHideHook = null
                false
            }
        }

        fun dismissIfFocusEnded() {
            if (activeMode == ReclaimOverlayController.BlockMode.FOCUS_SESSION) {
                dismissActive()
            }
        }

        fun dismissActive() {
            instanceRef?.get()?.let { act ->
                act.runOnUiThread {
                    if (!act.isFinishing && !act.isDestroyed) {
                        act.finishSafelyNoAnim()
                    }
                }
            }
        }

        fun dismissIfPackageExcluded(packageName: String) {
            if (activePackage == packageName) {
                instanceRef?.get()?.let { act ->
                    act.runOnUiThread {
                        if (!act.isFinishing && !act.isDestroyed) {
                            act.finishSafelyNoAnim()
                        }
                    }
                }
            }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var uiRefs: ReclaimOverlayController.BlockScreenRefs? = null
    private var targetPackage: String? = null
    private var closingToHome: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            overrideActivityTransition(OVERRIDE_TRANSITION_OPEN, 0, 0)
            overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, 0, 0)
        } else {
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }

        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        instanceRef = WeakReference(this)

        val pkg = intent?.getStringExtra(EXTRA_PACKAGE)
        if (!pkg.isNullOrEmpty() && ReclaimOverlayController.isPackageSuppressedBriefly(pkg)) {
            finishSafelyNoAnim()
            return
        }

        val refs = ReclaimOverlayController.createBlockScreenView(this) {
            closeToHome()
        }
        uiRefs = refs
        setContentView(refs.root)
        applyIntentData(intent)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        val pkg = intent?.getStringExtra(EXTRA_PACKAGE)
        if (!pkg.isNullOrEmpty() && ReclaimOverlayController.isPackageSuppressedBriefly(pkg)) {
            finishSafelyNoAnim()
            return
        }
        closingToHome = false
        applyIntentData(intent)
    }

    private fun applyIntentData(intent: Intent?) {
        if (intent == null) return
        val pkg = intent.getStringExtra(EXTRA_PACKAGE)
        val modeName = intent.getStringExtra(EXTRA_MODE)
        val headline = intent.getStringExtra(EXTRA_HEADLINE) ?: "App is locked"
        val meta = intent.getStringExtra(EXTRA_META) ?: "Daily limit reached. Unlocks at 12:00 AM."

        targetPackage = pkg
        activePackage = pkg
        activeMode = modeName?.let {
            try {
                ReclaimOverlayController.BlockMode.valueOf(it)
            } catch (_: Exception) {
                ReclaimOverlayController.BlockMode.DAILY_LIMIT
            }
        }

        val refs = uiRefs ?: return
        refs.headline.text = headline
        refs.meta.text = meta

        val dark = ReclaimAccessibilityService.isNativeDark(this)
        val surfaces = ReclaimAccessibilityService.getNativeSurfaces(this, dark)
        ReclaimOverlayController.applyBlockScreenTheme(this, refs, dark, surfaces)
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
        try {
            @Suppress("DEPRECATION")
            window.statusBarColor = surfaces.canvas
            @Suppress("DEPRECATION")
            window.navigationBarColor = surfaces.canvas
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.isNavigationBarContrastEnforced = false
            }
        } catch (_: Exception) {
            @Suppress("DEPRECATION")
            window.statusBarColor = Color.TRANSPARENT
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        val view = uiRefs?.root ?: return
        val dark = ReclaimAccessibilityService.isNativeDark(this)
        ReclaimOverlayController.applySystemBarAppearance(view, dark)
    }

    override fun onResume() {
        super.onResume()
        val pkg = targetPackage
        if (!pkg.isNullOrEmpty() && ReclaimOverlayController.isPackageSuppressedBriefly(pkg)) {
            finishSafelyNoAnim()
            return
        }
        isVisible = true
        closingToHome = false
        uiRefs?.root?.post {
            mainHandler.postDelayed({
                if (isVisible && !isFinishing && !closingToHome) {
                    activeControllerHideHook?.get()?.invoke()
                }
            }, 60L)
        }
    }

    override fun onPause() {
        // Keep isVisible true while shade/dialogs overlay us; onStop/onDestroy clears visibility when actually backgrounded.
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
        isVisible = false
        mainHandler.removeCallbacksAndMessages(null)
        if (!isChangingConfigurations && !isFinishing) {
            finishSafelyNoAnim()
        }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        if (instanceRef?.get() === this && !isChangingConfigurations) {
            instanceRef = null
            activeControllerHideHook = null
            isVisible = false
            activePackage = null
            activeMode = null
        }
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        closeToHome()
    }

    private fun closeToHome() {
        if (closingToHome) return
        closingToHome = true
        isVisible = false
        val closedPkg = targetPackage
        if (!closedPkg.isNullOrEmpty()) {
            ReclaimOverlayController.suppressPackageBriefly(closedPkg, SystemClock.elapsedRealtime() + 350L)
        }
        activeControllerHideHook?.get()?.invoke()
        val wentHomeViaA11y = ReclaimAccessibilityService.instance?.performHomeAction() == true
        if (!wentHomeViaA11y) {
            try {
                val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(homeIntent)
            } catch (_: Exception) {}
        }
        // Finish in onStop once Home covers us, with a 250ms fallback so the blocked app never flashes underneath.
        mainHandler.postDelayed({
            if (!isFinishing && !isDestroyed) {
                finishSafelyNoAnim()
            }
        }, 250L)
    }

    fun finishSafelyNoAnim() {
        finish()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }
    }
}
