# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Reclaim Native Modules, Services, Receivers, Workers & Widgets
-keep class com.reclaim.app.ReclaimModule { *; }
-keep class com.reclaim.app.ReclaimPackage { *; }
-keep class com.reclaim.app.ReclaimAccessibilityService { *; }
-keep class com.reclaim.app.AppMonitorService { *; }
-keep class com.reclaim.app.AccessibilityWatchdogWorker { *; }
-keep class com.reclaim.app.MidnightResetReceiver { *; }
-keep class com.reclaim.app.WeeklySummaryReceiver { *; }
-keep class com.reclaim.app.ReclaimDeviceAdminReceiver { *; }
-keep class com.reclaim.app.ReclaimWidgetProvider { *; }
-keep class com.reclaim.app.ReclaimTileService { *; }
-keep class com.reclaim.app.MainActivity* { *; }
-keep class com.reclaim.app.MainApplication { *; }
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}
