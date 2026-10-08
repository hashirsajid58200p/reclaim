import { NativeModules, Platform } from "react-native";
import * as IntentLauncher from "expo-intent-launcher";

const { BlackoutModule, TimeCellModule } = NativeModules;
const NativeBlackout = BlackoutModule || TimeCellModule;

export interface NativePermissionsStatus {
  usageStats: boolean;
  overlay: boolean;
  accessibility: boolean;
  deviceAdmin: boolean;
  notifications: boolean;
  batteryOptimization: boolean;
}

export interface InstalledAppsResult {
  status: "success" | "failure" | "permission_denied";
  apps: Array<{ packageName: string; appName: string; category?: string; iconBase64?: string; iconUri?: string; usedTodayMs?: number }>;
  errorMessage?: string;
}

export const NativeBridge = {
  async isDeviceAdminActive(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.isDeviceAdminActive) {
      try {
        return await NativeBlackout.isDeviceAdminActive();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  async requestDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.requestDeviceAdmin) {
      try {
        return await NativeBlackout.requestDeviceAdmin();
      } catch {
        return false;
      }
    }
    return true;
  },

  async checkUsageStatsPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.hasUsageStatsPermission) {
      try {
        return await NativeBlackout.hasUsageStatsPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openUsageStatsSettings(): void {
    if (Platform.OS === "android") {
      if (NativeBlackout?.openUsageStatsSettings) {
        NativeBlackout.openUsageStatsSettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.USAGE_ACCESS_SETTINGS").catch(() => {});
      }
    }
  },

  async checkOverlayPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.hasOverlayPermission) {
      try {
        return await NativeBlackout.hasOverlayPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openOverlaySettings(): void {
    if (Platform.OS === "android") {
      if (NativeBlackout?.openOverlaySettings) {
        NativeBlackout.openOverlaySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.action.MANAGE_OVERLAY_PERMISSION").catch(() => {});
      }
    }
  },

  async checkAccessibilityPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.hasAccessibilityPermission) {
      try {
        return await NativeBlackout.hasAccessibilityPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openAccessibilitySettings(): void {
    if (Platform.OS === "android") {
      if (NativeBlackout?.openAccessibilitySettings) {
        NativeBlackout.openAccessibilitySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.ACCESSIBILITY_SETTINGS").catch(() => {});
      }
    }
  },

  syncLockedPackages(packageNames: string[]): void {
    if (Platform.OS === "android" && NativeBlackout?.setLockedPackages) {
      NativeBlackout.setLockedPackages(packageNames);
    }
  },

  syncLockedAppsToNative(lockedAppsJson: string): void {
    if (Platform.OS === "android" && NativeBlackout?.syncLockedAppsToNative) {
      NativeBlackout.syncLockedAppsToNative(lockedAppsJson);
    }
  },

  async getTodayUsageStats(packageName: string): Promise<number> {
    if (Platform.OS === "android" && NativeBlackout?.getTodayUsage) {
      try {
        return await NativeBlackout.getTodayUsage(packageName);
      } catch {
        return 0;
      }
    }
    return 0;
  },

  async getWeeklyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number }>> {
    if (Platform.OS === "android" && NativeBlackout?.getWeeklyUsageStats) {
      try {
        const stats = await NativeBlackout.getWeeklyUsageStats();
        if (Array.isArray(stats)) {
          return stats;
        }
      } catch {
        // fallback
      }
    }
    // Dynamic fallback for the last 7 days (today is index 6)
    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const fallback = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      fallback.push({
        day: dayNames[d.getDay()],
        dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
        totalUsageMs: 0,
      });
    }
    return fallback;
  },

  async getDayUsageStats(dayOffset: number): Promise<Array<{ packageName: string; appName: string; usedMs: number; openCount?: number; iconBase64?: string; iconUri?: string }>> {
    if (Platform.OS === "android" && NativeBlackout?.getDayUsageStats) {
      try {
        const stats = await NativeBlackout.getDayUsageStats(dayOffset);
        if (Array.isArray(stats)) {
          return stats;
        }
      } catch {
        // fallback
      }
    }
    if (Platform.OS !== "android") {
      return [
        { packageName: "com.whatsapp", appName: "WhatsApp", usedMs: 3600000 },
        { packageName: "com.instagram.android", appName: "Instagram", usedMs: 5400000 },
        { packageName: "com.google.android.youtube", appName: "YouTube", usedMs: 7200000 },
      ];
    }
    return [];
  },

  async uninstallPackage(packageName: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.uninstallPackage) {
      try {
        return await NativeBlackout.uninstallPackage(packageName);
      } catch {
        return false;
      }
    }
    return false;
  },

  async unlockPackage(packageName: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.unlockPackage) {
      try {
        return await NativeBlackout.unlockPackage(packageName);
      } catch (error) {
        console.error("NativeBridge.unlockPackage error:", error);
        return false;
      }
    }
    return true;
  },

  async getInstalledAppsResult(): Promise<InstalledAppsResult> {
    if (Platform.OS === "android") {
      if (!NativeBlackout?.getInstalledApps) {
        return { status: "failure", apps: [], errorMessage: "NativeBlackout.getInstalledApps unavailable" };
      }
      try {
        const apps = await NativeBlackout.getInstalledApps();
        if (Array.isArray(apps)) {
          const sorted = apps.sort((a, b) => a.appName.localeCompare(b.appName));
          return { status: "success", apps: sorted };
        }
        return { status: "failure", apps: [], errorMessage: "Invalid installed apps payload from native" };
      } catch (error: any) {
        console.error("NativeBridge.getInstalledAppsResult error:", error);
        return { status: "failure", apps: [], errorMessage: error?.message || "Installed apps query rejected" };
      }
    }

    // Preview mock for non-Android
    return {
      status: "success",
      apps: [
        { packageName: "com.whatsapp", appName: "WhatsApp", usedTodayMs: 3600000 },
        { packageName: "com.instagram.android", appName: "Instagram", usedTodayMs: 5400000 },
        { packageName: "com.google.android.youtube", appName: "YouTube", usedTodayMs: 7200000 },
        { packageName: "com.twitter.android", appName: "X", usedTodayMs: 1800000 },
        { packageName: "com.android.chrome", appName: "Chrome", usedTodayMs: 2400000 },
      ],
    };
  },

  async getInstalledApps(): Promise<Array<{ packageName: string; appName: string; category?: string; iconBase64?: string; iconUri?: string; usedTodayMs?: number }>> {
    const result = await this.getInstalledAppsResult();
    return result.apps;
  },

  async syncBankingExclusions(packageNames: string[]): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.syncBankingExclusions) {
      try {
        NativeBlackout.syncBankingExclusions(JSON.stringify(packageNames));
        return true;
      } catch (e) {
        console.error("NativeBridge.syncBankingExclusions error:", e);
        return false;
      }
    }
    return true;
  },

  async pauseEnforcement(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.pauseEnforcement) {
      try {
        return await NativeBlackout.pauseEnforcement();
      } catch (e) {
        console.error("NativeBridge.pauseEnforcement error:", e);
        return false;
      }
    }
    return true;
  },

  async resumeEnforcement(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.resumeEnforcement) {
      try {
        await NativeBlackout.resumeEnforcement();
        if (NativeBlackout.openAccessibilitySettings) {
          NativeBlackout.openAccessibilitySettings();
        }
        return true;
      } catch (e) {
        console.error("NativeBridge.resumeEnforcement error:", e);
        return false;
      }
    }
    return true;
  },

  async isEnforcementPaused(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.isEnforcementPaused) {
      try {
        return await NativeBlackout.isEnforcementPaused();
      } catch {
        return false;
      }
    }
    return false;
  },

  async removeDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.removeDeviceAdmin) {
      try {
        return await NativeBlackout.removeDeviceAdmin();
      } catch (e) {
        console.error("NativeBridge.removeDeviceAdmin error:", e);
        return false;
      }
    }
    return true;
  },

  async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.hasNotificationPermission) {
      try {
        return await NativeBlackout.hasNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.requestNotificationPermission) {
      try {
        return await NativeBlackout.requestNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async isBatteryOptimizationIgnored(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.isBatteryOptimizationIgnored) {
      try {
        return await NativeBlackout.isBatteryOptimizationIgnored();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestIgnoreBatteryOptimization(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.requestIgnoreBatteryOptimization) {
      try {
        return await NativeBlackout.requestIgnoreBatteryOptimization();
      } catch {
        return false;
      }
    }
    return true;
  },

  syncNotificationSettings(warningsEnabled: boolean, locksEnabled: boolean, resetEnabled: boolean, statusEnabled: boolean = true): void {
    if (Platform.OS === "android" && NativeBlackout?.syncNotificationSettings) {
      try {
        NativeBlackout.syncNotificationSettings(warningsEnabled, locksEnabled, resetEnabled, statusEnabled);
      } catch (e) {
        console.warn("Failed to syncNotificationSettings", e);
      }
    }
  },

  syncDowntimeSettings(downtime?: {
    enabled: boolean;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    activeDays: string;
  }): void {
    if (Platform.OS === "android" && NativeBlackout?.syncDowntimeSettings) {
      try {
        if (!downtime) {
          NativeBlackout.syncDowntimeSettings(false, 22, 0, 6, 0, "everyday");
        } else {
          NativeBlackout.syncDowntimeSettings(
            downtime.enabled,
            downtime.startHour,
            downtime.startMinute,
            downtime.endHour,
            downtime.endMinute,
            downtime.activeDays
          );
        }
      } catch (e) {
        console.warn("Failed to syncDowntimeSettings", e);
      }
    }
  },

  syncHapticSetting(enabled: boolean): void {
    if (Platform.OS === "android" && NativeBlackout?.syncHapticSetting) {
      try {
        NativeBlackout.syncHapticSetting(enabled);
      } catch (e) {
        console.warn("Failed to syncHapticSetting", e);
      }
    }
  },

  triggerHaptic(type: "tick" | "pulse" | "stamp" | "strike" | "heavy" | "success" | "test" | "selection"): void {
    if (Platform.OS === "android" && NativeBlackout?.triggerHaptic) {
      try {
        NativeBlackout.triggerHaptic(type);
      } catch (e) {
        console.warn("Failed to triggerHaptic", e);
      }
    }
  },

  async rearmDiagnostics(): Promise<{
    isAccessibilityActive: boolean;
    isBatteryIgnored: boolean;
    isNotificationGranted: boolean;
    isDeviceAdminActive: boolean;
    nextMidnightTimestamp: number;
  }> {
    if (Platform.OS === "android" && NativeBlackout?.rearmDiagnostics) {
      try {
        return await NativeBlackout.rearmDiagnostics();
      } catch (e) {
        console.warn("rearmDiagnostics failed", e);
      }
    }
    return this.getDiagnostics();
  },

  async getDiagnostics(): Promise<{
    isAccessibilityActive: boolean;
    isBatteryIgnored: boolean;
    isNotificationGranted: boolean;
    isDeviceAdminActive: boolean;
    nextMidnightTimestamp: number;
  }> {
    if (Platform.OS === "android" && NativeBlackout?.getDiagnostics) {
      try {
        return await NativeBlackout.getDiagnostics();
      } catch (e) {
        console.warn("getDiagnostics failed", e);
      }
    }
    return {
      isAccessibilityActive: true,
      isBatteryIgnored: true,
      isNotificationGranted: true,
      isDeviceAdminActive: true,
      nextMidnightTimestamp: Date.now() + 3600000,
    };
  },

  async setAppIcon(iconVersion: "light" | "dark"): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.setAppIcon) {
      try {
        return await NativeBlackout.setAppIcon(iconVersion);
      } catch (e) {
        console.warn("setAppIcon failed", e);
        return false;
      }
    }
    return true;
  },

  syncTheme(colorTheme: string, appearanceMode: string, isDark: boolean): void {
    if (Platform.OS === "android" && NativeBlackout?.syncTheme) {
      try {
        NativeBlackout.syncTheme(colorTheme, appearanceMode, isDark);
      } catch (e) {
        console.warn("Failed syncTheme", e);
      }
    }
  },

  syncCategoryLimits(categoryLimits: Record<string, number>): void {
    if (Platform.OS === "android" && NativeBlackout?.syncCategoryLimits) {
      try {
        NativeBlackout.syncCategoryLimits(JSON.stringify(categoryLimits));
      } catch (e) {
        console.warn("Failed syncCategoryLimits", e);
      }
    }
  },

  async startFocusSession(durationMinutes: number): Promise<number> {
    if (Platform.OS === "android" && NativeBlackout?.startFocusSession) {
      return await NativeBlackout.startFocusSession(durationMinutes);
    }
    return Date.now() + durationMinutes * 60 * 1000;
  },

  async getFocusSessionStatus(): Promise<{ active: boolean; endTimestamp: number; durationMinutes: number }> {
    if (Platform.OS === "android" && NativeBlackout?.getFocusSessionStatus) {
      try {
        return await NativeBlackout.getFocusSessionStatus();
      } catch (e) {
        console.warn("Failed getFocusSessionStatus", e);
      }
    }
    return { active: false, endTimestamp: 0, durationMinutes: 25 };
  },

  async getMonthlyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number; month?: number; year?: number; timestamp?: number }>> {
    if (Platform.OS === "android" && NativeBlackout?.getMonthlyUsageStats) {
      try {
        const stats = await NativeBlackout.getMonthlyUsageStats();
        if (Array.isArray(stats)) {
          return stats;
        }
      } catch (e) {
        console.warn("Failed getMonthlyUsageStats", e);
      }
    }
    // Fallback: 30 consecutive calendar days (today is last)
    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const fallback = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      fallback.push({
        day: dayNames[d.getDay()],
        dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
        totalUsageMs: 0,
        dayOfMonth: d.getDate(),
        month: d.getMonth() + 1,
        year: d.getFullYear(),
        timestamp: d.getTime(),
      });
    }
    return fallback;
  },

  async exportLogs(): Promise<string> {
    if (Platform.OS === "android" && NativeBlackout?.exportLogs) {
      try {
        return await NativeBlackout.exportLogs();
      } catch (e) {
        return `Error reading logs: ${e}`;
      }
    }
    return "Diagnostic logging is only available on Android devices.";
  },

  async clearLogs(): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.clearLogs) {
      try {
        return await NativeBlackout.clearLogs();
      } catch {
        return false;
      }
    }
    return true;
  },

  logMessage(level: "DEBUG" | "INFO" | "WARN" | "ERROR", tag: string, message: string): void {
    if (Platform.OS === "android" && NativeBlackout?.logMessage) {
      try {
        NativeBlackout.logMessage(level, tag, message);
      } catch {}
    }
  },

  async getNativePrefsSnapshot(): Promise<string> {
    if (Platform.OS === "android" && NativeBlackout?.getNativePrefsSnapshot) {
      try {
        return await NativeBlackout.getNativePrefsSnapshot();
      } catch (e) {
        console.warn("getNativePrefsSnapshot failed", e);
      }
    }
    return "{}";
  },

  async restoreNativePrefsSnapshot(snapshotJson: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeBlackout?.restoreNativePrefsSnapshot) {
      try {
        return await NativeBlackout.restoreNativePrefsSnapshot(snapshotJson);
      } catch (e) {
        console.warn("restoreNativePrefsSnapshot failed", e);
        return false;
      }
    }
    return true;
  },
};

