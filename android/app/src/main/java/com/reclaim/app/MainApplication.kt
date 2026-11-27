package com.reclaim.app

import android.app.Application
import android.content.res.Configuration

import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.ReactHost
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.load
import com.facebook.react.defaults.DefaultReactNativeHost
import com.facebook.react.soloader.OpenSourceMergedSoMapping
import com.facebook.soloader.SoLoader

import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ReactNativeHostWrapper

class MainApplication : Application(), ReactApplication {

  override val reactNativeHost: ReactNativeHost = ReactNativeHostWrapper(
        this,
        object : DefaultReactNativeHost(this) {
          override fun getPackages(): List<ReactPackage> {
            val packages = PackageList(this).packages.toMutableList()
            packages.add(ReclaimPackage())
            return packages
          }

          override fun getJSMainModuleName(): String = ".expo/.virtual-metro-entry"

          override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG && BuildConfig.RECLAIM_DEV_SERVER

          override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
          override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
      }
  )

  override val reactHost: ReactHost
    get() = ReactNativeHostWrapper.createReactHost(applicationContext, reactNativeHost)

  override fun onCreate() {
    super.onCreate()
    SoLoader.init(this, OpenSourceMergedSoMapping)
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      load()
    }
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
    val initExecutor = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
      Thread(r, "ReclaimAppInit").apply { isDaemon = true }
    }
    initExecutor.execute {
      try {
        ReclaimNotificationManager.initChannels(this)
        SecurityHelper.ensureDailyResetIfNeeded(this)
        SecurityHelper.restoreLockedApps(this)
        SecurityHelper.scheduleMidnightReset(this)
        SecurityHelper.rescheduleActiveFocusAlarmIfNeeded(this)
        AccessibilityWatchdogWorker.schedule(this)
        WeeklySummaryReceiver.scheduleWeeklySummaryAlarm(this)
        ReclaimWidgetProvider.updateAllWidgets(this)
        AppMonitorService.ensureRunningIfNeeded(this)
      } catch (_: Exception) {
      } finally {
        initExecutor.shutdown()
      }
    }
  }

  override fun onTrimMemory(level: Int) {
    super.onTrimMemory(level)
    if (level >= TRIM_MEMORY_UI_HIDDEN) {
      try {
        com.facebook.drawee.backends.pipeline.Fresco.getImagePipeline().clearMemoryCaches()
      } catch (_: Exception) {}
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
  }
}
