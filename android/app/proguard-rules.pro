# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in proguard-android.txt.
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Kotlin & Reflection metadata
-keepattributes RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,Signature,InnerClasses,EnclosingMethod
-keep class kotlin.Metadata { *; }

# React Native TurboModule, Hermes & Expo bridge safety
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class expo.modules.** { *; }

# Reclaim native React Native bridge (@ReactMethod reflection)
-keep class com.reclaim.app.ReclaimModule { *; }
-keep class com.reclaim.app.ReclaimPackage { *; }
-keepclassmembers class * extends com.facebook.react.bridge.ReactContextBaseJavaModule {
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# Preserve Android manifest entrypoints, WorkManager workers & native helpers
-keep public class com.reclaim.app.MainActivity* { *; }
-keep public class com.reclaim.app.BlockOverlayActivity { *; }
-keep public class com.reclaim.app.MainApplication { *; }
-keep public class com.reclaim.app.ReclaimAccessibilityService { *; }
-keep public class com.reclaim.app.AppMonitorService { *; }
-keep public class com.reclaim.app.AccessibilityWatchdogWorker { *; }
-keep public class com.reclaim.app.MidnightResetReceiver { *; }
-keep public class com.reclaim.app.WeeklySummaryReceiver { *; }
-keep public class com.reclaim.app.ReclaimDeviceAdminReceiver { *; }
-keep public class com.reclaim.app.ReclaimWidgetProvider { *; }
-keep public class com.reclaim.app.ReclaimTileService { *; }
-keep class com.reclaim.app.ReclaimOverlayController { *; }
-keep class com.reclaim.app.ReclaimNotificationManager { *; }
-keep class com.reclaim.app.ReclaimLogger { *; }
-keep class com.reclaim.app.SecurityHelper { *; }

# Compile-only annotations referenced by Google Tink inside androidx.security
-dontwarn com.google.errorprone.annotations.CanIgnoreReturnValue
-dontwarn com.google.errorprone.annotations.CheckReturnValue
-dontwarn com.google.errorprone.annotations.Immutable
-dontwarn com.google.errorprone.annotations.RestrictedApi
