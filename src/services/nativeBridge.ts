import { NativeModules, Platform } from "react-native";
import * as IntentLauncher from "expo-intent-launcher";

const { TimeCellModule } = NativeModules;
const NativeTimeCell = TimeCellModule;

export interface NativePermissionsStatus {
  usageStats: boolean;
  overlay: boolean;
  accessibility: boolean;
  deviceAdmin: boolean;
  notifications: boolean;
  batteryOptimization: boolean;
}

export const NativeBridge = {
  async isDeviceAdminActive(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.isDeviceAdminActive) {
      try {
        return await NativeTimeCell.isDeviceAdminActive();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  async requestDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.requestDeviceAdmin) {
      try {
        return await NativeTimeCell.requestDeviceAdmin();
      } catch {
        return false;
      }
    }
    return true;
  },

  async checkUsageStatsPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.hasUsageStatsPermission) {
      try {
        return await NativeTimeCell.hasUsageStatsPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openUsageStatsSettings(): void {
    if (Platform.OS === "android") {
      if (NativeTimeCell?.openUsageStatsSettings) {
        NativeTimeCell.openUsageStatsSettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.USAGE_ACCESS_SETTINGS").catch(() => {});
      }
    }
  },

  async checkOverlayPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.hasOverlayPermission) {
      try {
        return await NativeTimeCell.hasOverlayPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openOverlaySettings(): void {
    if (Platform.OS === "android") {
      if (NativeTimeCell?.openOverlaySettings) {
        NativeTimeCell.openOverlaySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.action.MANAGE_OVERLAY_PERMISSION").catch(() => {});
      }
    }
  },

  async checkAccessibilityPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.hasAccessibilityPermission) {
      try {
        return await NativeTimeCell.hasAccessibilityPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openAccessibilitySettings(): void {
    if (Platform.OS === "android") {
      if (NativeTimeCell?.openAccessibilitySettings) {
        NativeTimeCell.openAccessibilitySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.ACCESSIBILITY_SETTINGS").catch(() => {});
      }
    }
  },

  syncLockedPackages(packageNames: string[]): void {
    if (Platform.OS === "android" && NativeTimeCell?.setLockedPackages) {
      NativeTimeCell.setLockedPackages(packageNames);
    }
  },

  syncLockedAppsToNative(lockedAppsJson: string): void {
    if (Platform.OS === "android" && NativeTimeCell?.syncLockedAppsToNative) {
      NativeTimeCell.syncLockedAppsToNative(lockedAppsJson);
    }
  },

  async getTodayUsageStats(packageName: string): Promise<number> {
    if (Platform.OS === "android" && NativeTimeCell?.getTodayUsage) {
      try {
        return await NativeTimeCell.getTodayUsage(packageName);
      } catch {
        return 0;
      }
    }
    return 0;
  },

  async getWeeklyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number }>> {
    if (Platform.OS === "android" && NativeTimeCell?.getWeeklyUsageStats) {
      try {
        const stats = await NativeTimeCell.getWeeklyUsageStats();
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
    if (Platform.OS === "android" && NativeTimeCell?.getDayUsageStats) {
      try {
        const stats = await NativeTimeCell.getDayUsageStats(dayOffset);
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
    if (Platform.OS === "android" && NativeTimeCell?.uninstallPackage) {
      try {
        return await NativeTimeCell.uninstallPackage(packageName);
      } catch {
        return false;
      }
    }
    return false;
  },

  async unlockPackage(packageName: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.unlockPackage) {
      try {
        return await NativeTimeCell.unlockPackage(packageName);
      } catch (error) {
        console.error("NativeBridge.unlockPackage error:", error);
        return false;
      }
    }
    return true;
  },

  async getInstalledApps(): Promise<Array<{ packageName: string; appName: string; category?: string; iconBase64?: string; iconUri?: string; usedTodayMs?: number }>> {
    if (Platform.OS === "android" && NativeTimeCell?.getInstalledApps) {
      try {
        const apps = await NativeTimeCell.getInstalledApps();
        if (Array.isArray(apps) && apps.length > 0) {
          return apps.sort((a, b) => a.appName.localeCompare(b.appName));
        }
        console.error("NativeTimeCell.getInstalledApps returned empty or invalid data");
        return [];
      } catch (error) {
        console.error("Failed to fetch installed apps from native module:", error);
        return [];
      }
    }
    if (Platform.OS !== "android") {
      return [
        { packageName: "com.whatsapp", appName: "WhatsApp", usedTodayMs: 3600000 },
        { packageName: "com.instagram.android", appName: "Instagram", usedTodayMs: 5400000 },
        { packageName: "com.google.android.youtube", appName: "YouTube", usedTodayMs: 7200000 },
        { packageName: "com.twitter.android", appName: "X", usedTodayMs: 1800000 },
        { packageName: "com.android.chrome", appName: "Chrome", usedTodayMs: 2400000 },
      ];
    }
    console.error("NativeTimeCell.getInstalledApps is not available on this platform");
    return [];
  },

  async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.hasNotificationPermission) {
      try {
        return await NativeTimeCell.hasNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.requestNotificationPermission) {
      try {
        return await NativeTimeCell.requestNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async isBatteryOptimizationIgnored(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.isBatteryOptimizationIgnored) {
      try {
        return await NativeTimeCell.isBatteryOptimizationIgnored();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestIgnoreBatteryOptimization(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.requestIgnoreBatteryOptimization) {
      try {
        return await NativeTimeCell.requestIgnoreBatteryOptimization();
      } catch {
        return false;
      }
    }
    return true;
  },

  syncNotificationSettings(warningsEnabled: boolean, locksEnabled: boolean, resetEnabled: boolean): void {
    if (Platform.OS === "android" && NativeTimeCell?.syncNotificationSettings) {
      try {
        NativeTimeCell.syncNotificationSettings(warningsEnabled, locksEnabled, resetEnabled);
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
    if (Platform.OS === "android" && NativeTimeCell?.syncDowntimeSettings) {
      try {
        if (!downtime) {
          NativeTimeCell.syncDowntimeSettings(false, 22, 0, 6, 0, "everyday");
        } else {
          NativeTimeCell.syncDowntimeSettings(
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
    if (Platform.OS === "android" && NativeTimeCell?.syncHapticSetting) {
      try {
        NativeTimeCell.syncHapticSetting(enabled);
      } catch (e) {
        console.warn("Failed to syncHapticSetting", e);
      }
    }
  },

  triggerHaptic(type: "tick" | "pulse" | "stamp" | "strike" | "heavy" | "success"): void {
    if (Platform.OS === "android" && NativeTimeCell?.triggerHaptic) {
      try {
        NativeTimeCell.triggerHaptic(type);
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
    if (Platform.OS === "android" && NativeTimeCell?.rearmDiagnostics) {
      try {
        return await NativeTimeCell.rearmDiagnostics();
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
    if (Platform.OS === "android" && NativeTimeCell?.getDiagnostics) {
      try {
        return await NativeTimeCell.getDiagnostics();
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
    if (Platform.OS === "android" && NativeTimeCell?.setAppIcon) {
      try {
        return await NativeTimeCell.setAppIcon(iconVersion);
      } catch (e) {
        console.warn("setAppIcon failed", e);
        return false;
      }
    }
    return true;
  },

  syncCategoryLimits(categoryLimits: Record<string, number>): void {
    if (Platform.OS === "android" && NativeTimeCell?.syncCategoryLimits) {
      try {
        NativeTimeCell.syncCategoryLimits(JSON.stringify(categoryLimits));
      } catch (e) {
        console.warn("Failed syncCategoryLimits", e);
      }
    }
  },

  async startFocusSession(durationMinutes: number): Promise<number> {
    if (Platform.OS === "android" && NativeTimeCell?.startFocusSession) {
      try {
        return await NativeTimeCell.startFocusSession(durationMinutes);
      } catch (e) {
        console.warn("Failed startFocusSession", e);
      }
    }
    return Date.now() + durationMinutes * 60 * 1000;
  },

  async getFocusSessionStatus(): Promise<{ active: boolean; endTimestamp: number; durationMinutes: number }> {
    if (Platform.OS === "android" && NativeTimeCell?.getFocusSessionStatus) {
      try {
        return await NativeTimeCell.getFocusSessionStatus();
      } catch (e) {
        console.warn("Failed getFocusSessionStatus", e);
      }
    }
    return { active: false, endTimestamp: 0, durationMinutes: 25 };
  },

  async getMonthlyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number }>> {
    if (Platform.OS === "android" && NativeTimeCell?.getMonthlyUsageStats) {
      try {
        const stats = await NativeTimeCell.getMonthlyUsageStats();
        if (Array.isArray(stats)) {
          return stats;
        }
      } catch (e) {
        console.warn("Failed getMonthlyUsageStats", e);
      }
    }
    // Fallback: 28 days
    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const fallback = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      fallback.push({
        day: dayNames[d.getDay()],
        dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
        totalUsageMs: 0,
        dayOfMonth: d.getDate(),
      });
    }
    return fallback;
  },

  async exportLogs(): Promise<string> {
    if (Platform.OS === "android" && NativeTimeCell?.exportLogs) {
      try {
        return await NativeTimeCell.exportLogs();
      } catch (e) {
        return `Error reading logs: ${e}`;
      }
    }
    return "Diagnostic logging is only available on Android devices.";
  },

  async clearLogs(): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.clearLogs) {
      try {
        return await NativeTimeCell.clearLogs();
      } catch {
        return false;
      }
    }
    return true;
  },

  logMessage(level: "DEBUG" | "INFO" | "WARN" | "ERROR", tag: string, message: string): void {
    if (Platform.OS === "android" && NativeTimeCell?.logMessage) {
      try {
        NativeTimeCell.logMessage(level, tag, message);
      } catch {}
    }
  },

  async getNativePrefsSnapshot(): Promise<string> {
    if (Platform.OS === "android" && NativeTimeCell?.getNativePrefsSnapshot) {
      try {
        return await NativeTimeCell.getNativePrefsSnapshot();
      } catch (e) {
        console.warn("getNativePrefsSnapshot failed", e);
      }
    }
    return "{}";
  },

  async restoreNativePrefsSnapshot(snapshotJson: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeTimeCell?.restoreNativePrefsSnapshot) {
      try {
        return await NativeTimeCell.restoreNativePrefsSnapshot(snapshotJson);
      } catch (e) {
        console.warn("restoreNativePrefsSnapshot failed", e);
        return false;
      }
    }
    return true;
  },
};

