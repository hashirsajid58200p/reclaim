package com.reclaim.app
import expo.modules.splashscreen.SplashScreenManager

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.core.view.WindowCompat

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

open class MainActivity : ReactActivity() {
  companion object {
    @Volatile
    private var skipNextStopReconcile: Boolean = false

    fun suppressNextStopReconcile() {
      skipNextStopReconcile = true
    }

    private val VALID_THEMES = setOf("glacier", "coral", "ocean", "mint", "apricot")
    private const val PREF_DESIRED_LAUNCHER = "pref_desired_launcher_component"
    private const val DEFAULT_LAUNCHER = "MainActivityLight"
    private val launcherExecutor = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
      Thread(r, "ReclaimLauncherSync").apply { isDaemon = true }
    }
    private val LAUNCHER_CLASSES = listOf(
      "MainActivityLight",
      "MainActivityDark",
      "MainActivityCoralLight",
      "MainActivityCoralDark",
      "MainActivityOceanLight",
      "MainActivityOceanDark",
      "MainActivityMintLight",
      "MainActivityMintDark",
      "MainActivityApricotLight",
      "MainActivityApricotDark"
    )

    internal fun launcherSimpleNameForKey(iconKey: String): String {
      return when (iconKey.trim().lowercase()) {
        "dark", "glacier_dark" -> "MainActivityDark"
        "coral_light" -> "MainActivityCoralLight"
        "coral_dark" -> "MainActivityCoralDark"
        "ocean_light" -> "MainActivityOceanLight"
        "ocean_dark" -> "MainActivityOceanDark"
        "mint_light" -> "MainActivityMintLight"
        "mint_dark" -> "MainActivityMintDark"
        "apricot_light" -> "MainActivityApricotLight"
        "apricot_dark" -> "MainActivityApricotDark"
        else -> DEFAULT_LAUNCHER
      }
    }

    internal fun isAliasStateEffectivelyEnabled(state: Int, simpleName: String): Boolean {
      return when (state) {
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
        PackageManager.COMPONENT_ENABLED_STATE_DISABLED -> false
        else -> simpleName == DEFAULT_LAUNCHER
      }
    }

    fun isAliasEffectivelyEnabled(pm: PackageManager, pkgName: String, simpleName: String): Boolean {
      val state = pm.getComponentEnabledSetting(ComponentName(pkgName, "$pkgName.$simpleName"))
      return isAliasStateEffectivelyEnabled(state, simpleName)
    }

    fun resolveDesiredLauncherComponent(context: Context): String {
      val pkgName = context.packageName
      val prefs = SecurityHelper.getAppPrefs(context)
      if (prefs.contains("pref_color_theme") || prefs.contains("pref_appearance_mode")) {
        val (themeKey, iconMode) = resolveActiveIconPair(context)
        return "$pkgName.${launcherSimpleNameForKey("${themeKey}_${iconMode}")}"
      }
      val saved = prefs.getString(PREF_DESIRED_LAUNCHER, null)
      val savedSimple = saved?.substringAfterLast(".")
      if (saved != null && savedSimple in LAUNCHER_CLASSES) {
        return "$pkgName.$savedSimple"
      }
      val (themeKey, iconMode) = resolveActiveIconPair(context)
      return "$pkgName.${launcherSimpleNameForKey("${themeKey}_${iconMode}")}"
    }

    fun reconcileLauncherComponents(context: Context, runningClassName: String? = null): Boolean {
      val targetClassName = resolveDesiredLauncherComponent(context)
      return updateLauncherComponents(context, targetClassName, runningClassName)
    }

    fun updateLauncherComponents(
      context: Context,
      targetClassName: String,
      runningClassName: String?
    ): Boolean {
      var changed = false
      try {
        val pm = context.packageManager
        val pkgName = context.packageName
        val targetSimple = targetClassName.substringAfterLast(".")
        if (targetSimple !in LAUNCHER_CLASSES) return false

        SecurityHelper.getAppPrefs(context).edit()
          .putString(PREF_DESIRED_LAUNCHER, targetClassName)
          .apply()

        // Short-circuit if target is already the ONLY enabled launcher alias (0 IPCs).
        val alreadyExact = LAUNCHER_CLASSES.all { simple ->
          val shouldEnable = (simple == targetSimple)
          isAliasEffectivelyEnabled(pm, pkgName, simple) == shouldEnable
        }
        if (alreadyExact) return false

        val targetComp = ComponentName(pkgName, targetClassName)
        val desiredTargetState = if (targetSimple == DEFAULT_LAUNCHER) {
          PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
        } else {
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        }
        if (!isAliasEffectivelyEnabled(pm, pkgName, targetSimple)) {
          pm.setComponentEnabledSetting(targetComp, desiredTargetState, PackageManager.DONT_KILL_APP)
          changed = true
        }

        val activeAliasBeforeSwitch = if (runningClassName != null && runningClassName.endsWith(".MainActivity")) {
          LAUNCHER_CLASSES.firstOrNull { isAliasEffectivelyEnabled(pm, pkgName, it) }?.let { "$pkgName.$it" }
        } else {
          runningClassName
        }

        for (simpleName in LAUNCHER_CLASSES) {
          if (simpleName == targetSimple) continue
          val fullName = "$pkgName.$simpleName"
          if (fullName == activeAliasBeforeSwitch) continue
          if (!isAliasEffectivelyEnabled(pm, pkgName, simpleName)) continue
          val comp = ComponentName(pkgName, fullName)
          val disableState = if (simpleName == DEFAULT_LAUNCHER) {
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED
          } else {
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
          }
          pm.setComponentEnabledSetting(comp, disableState, PackageManager.DONT_KILL_APP)
          changed = true
        }
      } catch (e: Exception) {
        ReclaimLogger.w(context, "MainActivity", "updateLauncherComponents failed", e)
      }
      return changed
    }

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

    fun applySystemBarsTheme(activity: Activity, themeKey: String, isDark: Boolean) {
      try {
        val window = activity.window ?: return
        val canvasHex = if (isDark) {
          when (themeKey.lowercase()) {
            "ocean" -> "#151D1C"
            "coral" -> "#1D1817"
            "mint" -> "#161D18"
            "apricot" -> "#1E1A15"
            else -> "#161A22"
          }
        } else {
          when (themeKey.lowercase()) {
            "ocean" -> "#EDF7F6"
            "coral" -> "#FAF0EC"
            "mint" -> "#EEF7F0"
            "apricot" -> "#FAF3E8"
            else -> "#EEF4FB"
          }
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.parseColor(canvasHex)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          window.isNavigationBarContrastEnforced = false
        }
        WindowCompat.getInsetsController(window, window.decorView).apply {
          isAppearanceLightStatusBars = !isDark
          isAppearanceLightNavigationBars = !isDark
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
    applyThemedTaskDescription(this, themeKey, iconMode)
    applySystemBarsTheme(this, themeKey, iconMode == "light")
  }

  override fun onResume() {
    super.onResume()
    skipNextStopReconcile = false
    try {
      AppMonitorService.ensureRunningIfNeeded(this)
    } catch (_: Exception) {}
  }

  override fun startActivity(intent: Intent) {
    skipNextStopReconcile = true
    super.startActivity(intent)
  }

  override fun startActivity(intent: Intent, options: Bundle?) {
    skipNextStopReconcile = true
    super.startActivity(intent, options)
  }

  @Suppress("DEPRECATION")
  override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) {
    skipNextStopReconcile = true
    super.startActivityForResult(intent, requestCode, options)
  }

  override fun onStop() {
    super.onStop()
    if (!isChangingConfigurations) {
      if (skipNextStopReconcile) {
        skipNextStopReconcile = false
      } else {
        // Disable any deferred previous launcher activity off Main Thread once backgrounded home.
        val appCtx = applicationContext
        launcherExecutor.execute {
          reconcileLauncherComponents(appCtx, runningClassName = null)
        }
      }
    }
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

class MainActivityLight : MainActivity()
class MainActivityDark : MainActivity()
class MainActivityCoralLight : MainActivity()
class MainActivityCoralDark : MainActivity()
class MainActivityOceanLight : MainActivity()
class MainActivityOceanDark : MainActivity()
class MainActivityMintLight : MainActivity()
class MainActivityMintDark : MainActivity()
class MainActivityApricotLight : MainActivity()
class MainActivityApricotDark : MainActivity()
