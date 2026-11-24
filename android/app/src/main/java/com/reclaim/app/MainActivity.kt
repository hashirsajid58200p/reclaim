package com.reclaim.app
import expo.modules.splashscreen.SplashScreenManager

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

open class MainActivity : ReactActivity() {
  companion object {
    private val VALID_THEMES = setOf("glacier", "coral", "ocean", "mint", "apricot")
    private const val PREF_DESIRED_LAUNCHER = "pref_desired_launcher_component"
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

    fun updateLauncherComponents(
      context: Context,
      targetClassName: String,
      runningClassName: String?
    ): Boolean {
      var changed = false
      try {
        val pm = context.packageManager
        val pkgName = context.packageName
        SecurityHelper.getAppPrefs(context).edit()
          .putString(PREF_DESIRED_LAUNCHER, targetClassName)
          .apply()

        val targetComp = ComponentName(pkgName, targetClassName)
        if (pm.getComponentEnabledSetting(targetComp) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
          pm.setComponentEnabledSetting(
            targetComp,
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
          )
          changed = true
        }

        for (simpleName in LAUNCHER_CLASSES) {
          val fullName = "$pkgName.$simpleName"
          if (fullName == targetClassName || fullName == runningClassName) continue
          val comp = ComponentName(pkgName, fullName)
          if (pm.getComponentEnabledSetting(comp) != PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
            pm.setComponentEnabledSetting(
              comp,
              PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
              PackageManager.DONT_KILL_APP
            )
            changed = true
          }
        }
      } catch (_: Exception) {}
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
    val desired = SecurityHelper.getAppPrefs(this).getString(PREF_DESIRED_LAUNCHER, null)
    if (!desired.isNullOrEmpty() && desired == this::class.java.name) {
      updateLauncherComponents(this, desired, this::class.java.name)
    }
    applyThemedTaskDescription(this, themeKey, iconMode)
  }

  override fun onStop() {
    super.onStop()
    if (!isChangingConfigurations) {
      val desired = SecurityHelper.getAppPrefs(this).getString(PREF_DESIRED_LAUNCHER, null)
      val selfName = this::class.java.name
      if (!desired.isNullOrEmpty() && desired != selfName) {
        updateLauncherComponents(this, desired, null)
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
