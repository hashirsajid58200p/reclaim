package com.reclaim.app
import expo.modules.splashscreen.SplashScreenManager

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import java.lang.ref.WeakReference

class MainActivity : ReactActivity() {
  companion object {
    private val VALID_THEMES = setOf("glacier", "coral", "ocean", "mint", "apricot")
    private var splashOverlayRef: WeakReference<View>? = null

    fun resolveActiveIconPair(context: Context): Pair<String, String> {
      val prefs = SecurityHelper.getAppPrefs(context)
      val rawTheme = (prefs.getString("pref_color_theme", "glacier") ?: "glacier").lowercase()
      val themeKey = if (VALID_THEMES.contains(rawTheme)) rawTheme else "glacier"
      val appearance = prefs.getString("pref_appearance_mode", "system") ?: "system"
      val isDark = when (appearance) {
        "dark" -> true
        "light" -> false
        else -> {
          val nightMask = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
          if (nightMask == Configuration.UI_MODE_NIGHT_UNDEFINED) {
            prefs.getBoolean("pref_is_dark", false)
          } else {
            nightMask == Configuration.UI_MODE_NIGHT_YES
          }
        }
      }
      // Contrast inversion: dark theme uses light icon, light theme uses dark icon
      val iconMode = if (isDark) "light" else "dark"
      return Pair(themeKey, iconMode)
    }

    private fun resolveSplashBgColor(themeKey: String, isDark: Boolean): Int {
      val hex = if (isDark) {
        when (themeKey) {
          "coral" -> "#1D1817"
          "ocean" -> "#151D1C"
          "mint" -> "#161D18"
          "apricot" -> "#1E1A15"
          else -> "#161A22"
        }
      } else {
        when (themeKey) {
          "coral" -> "#FAF0EC"
          "ocean" -> "#EDF7F6"
          "mint" -> "#EEF7F0"
          "apricot" -> "#FAF3E8"
          else -> "#EEF4FB"
        }
      }
      return Color.parseColor(hex)
    }

    private fun attachBrandedSplash(activity: Activity, themeKey: String, iconMode: String) {
      try {
        val isDark = iconMode == "light"
        val bgColor = resolveSplashBgColor(themeKey, isDark)
        activity.window?.setBackgroundDrawable(ColorDrawable(bgColor))

        val decor = activity.window?.decorView as? ViewGroup ?: return
        splashOverlayRef?.get()?.let { stale ->
          (stale.parent as? ViewGroup)?.removeView(stale)
        }

        val density = activity.resources.displayMetrics.density
        val overlay = FrameLayout(activity).apply {
          setBackgroundColor(bgColor)
          isClickable = true
          isFocusable = true
        }

        val resId = activity.resources.getIdentifier(
          "ic_launcher_${themeKey}_${iconMode}",
          "mipmap",
          activity.packageName
        )
        if (resId != 0) {
          val iconSizePx = (108 * density).toInt()
          val cornerRadiusPx = 26f * density
          val iconView = ImageView(activity).apply {
            setImageResource(resId)
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = GradientDrawable().apply {
              cornerRadius = cornerRadiusPx
              setColor(bgColor)
            }
            clipToOutline = true
          }
          val lp = FrameLayout.LayoutParams(iconSizePx, iconSizePx, Gravity.CENTER)
          overlay.addView(iconView, lp)
        }

        decor.addView(
          overlay,
          ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
        )
        splashOverlayRef = WeakReference(overlay)

        // Failsafe dismissal if JS initialization takes longer than expected
        Handler(Looper.getMainLooper()).postDelayed({
          hideBrandedSplash()
        }, 1800L)
      } catch (_: Exception) {}
    }

    fun hideBrandedSplash() {
      Handler(Looper.getMainLooper()).post {
        val overlay = splashOverlayRef?.get() ?: return@post
        splashOverlayRef = null
        overlay.animate()
          .alpha(0f)
          .setDuration(180L)
          .withEndAction {
            (overlay.parent as? ViewGroup)?.removeView(overlay)
          }
          .start()
      }
    }

    fun applyThemedTaskDescription(activity: Activity, themeKey: String, iconMode: String) {
      try {
        val safeTheme = if (VALID_THEMES.contains(themeKey)) themeKey else "glacier"
        val safeMode = if (iconMode == "dark") "dark" else "light"
        val resId = activity.resources.getIdentifier(
          "ic_launcher_${safeTheme}_${safeMode}",
          "mipmap",
          activity.packageName
        )
        if (resId == 0) return
        val label = activity.getString(R.string.app_name)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          activity.setTaskDescription(
            ActivityManager.TaskDescription.Builder()
              .setLabel(label)
              .setIcon(resId)
              .build()
          )
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          @Suppress("DEPRECATION")
          activity.setTaskDescription(ActivityManager.TaskDescription(label, resId))
        } else {
          val bmp = BitmapFactory.decodeResource(activity.resources, resId)
          if (bmp != null) {
            @Suppress("DEPRECATION")
            activity.setTaskDescription(ActivityManager.TaskDescription(label, bmp))
          }
        }
      } catch (_: Exception) {}
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    // Set themed SplashScreen BEFORE SplashScreenManager / super.onCreate so launch matches active icon
    val (themeKey, iconMode) = resolveActiveIconPair(this)
    val capTheme = themeKey.replaceFirstChar { it.uppercase() }
    val capMode = iconMode.replaceFirstChar { it.uppercase() }
    val splashThemeId = resources.getIdentifier(
      "Theme_App_SplashScreen_${capTheme}_${capMode}",
      "style",
      packageName
    )
    if (splashThemeId != 0) {
      setTheme(splashThemeId)
    }

    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
    attachBrandedSplash(this, themeKey, iconMode)
    SplashScreenManager.hide()
    applyThemedTaskDescription(this, themeKey, iconMode)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }

  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
      super.onConfigurationChanged(newConfig)
      val currentNightMode = newConfig.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
      val isDark = currentNightMode == android.content.res.Configuration.UI_MODE_NIGHT_YES
      val params = com.facebook.react.bridge.Arguments.createMap()
      params.putBoolean("isDark", isDark)
      reactInstanceManager.currentReactContext
          ?.getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          ?.emit("onSystemThemeChanged", params)
  }
}
