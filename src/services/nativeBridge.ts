import { NativeModules, Platform } from "react-native";
import { TrackedApp } from "../types";
import { sortCopy } from "../utils/sort";
import * as IntentLauncher from "expo-intent-launcher";

const { ReclaimModule, BlackoutModule, TimeCellModule } = NativeModules || {};
const NativeReclaim = ReclaimModule || BlackoutModule || TimeCellModule;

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
    if (Platform.OS === "android" && NativeReclaim?.isDeviceAdminActive) {
      try {
        return await NativeReclaim.isDeviceAdminActive();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  async requestDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.requestDeviceAdmin) {
      try {
        return await NativeReclaim.requestDeviceAdmin();
      } catch {
        return false;
      }
    }
    return true;
  },

  async checkUsageStatsPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.hasUsageStatsPermission) {
      try {
        return await NativeReclaim.hasUsageStatsPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openUsageStatsSettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openUsageStatsSettings) {
        NativeReclaim.openUsageStatsSettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.USAGE_ACCESS_SETTINGS").catch(() => {});
      }
    }
  },

  async checkOverlayPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.hasOverlayPermission) {
      try {
        return await NativeReclaim.hasOverlayPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openOverlaySettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openOverlaySettings) {
        NativeReclaim.openOverlaySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.action.MANAGE_OVERLAY_PERMISSION").catch(() => {});
      }
    }
  },

  async checkAccessibilityPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.hasAccessibilityPermission) {
      try {
        return await NativeReclaim.hasAccessibilityPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openAccessibilitySettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openAccessibilitySettings) {
        NativeReclaim.openAccessibilitySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.ACCESSIBILITY_SETTINGS").catch(() => {});
      }
    }
  },

  syncLockedPackages(packageNames: string[]): void {
    if (Platform.OS === "android" && NativeReclaim?.setLockedPackages) {
      NativeReclaim.setLockedPackages(packageNames);
    }
  },

  syncLockedAppsToNative(lockedAppsJson: string): void {
    if (Platform.OS === "android" && NativeReclaim?.syncLockedAppsToNative) {
      NativeReclaim.syncLockedAppsToNative(lockedAppsJson);
    }
  },

  async getLockedApps(): Promise<TrackedApp[]> {
    if (Platform.OS === "android" && NativeReclaim?.getLockedApps) {
      try {
        const value = await NativeReclaim.getLockedApps();
        const apps = JSON.parse(value);
        return Array.isArray(apps) ? apps : [];
      } catch (e) {
        console.warn("NativeBridge.getLockedApps failed", e);
        return [];
      }
    }
    return [];
  },

  async getTodayUsageStats(packageName: string): Promise<number> {
    if (Platform.OS !== "android") return 0;
    if (!NativeReclaim?.getTodayUsage) throw new Error("Android usage tracking is unavailable.");
    return await NativeReclaim.getTodayUsage(packageName);
  },

  async getWeeklyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number }>> {
    if (Platform.OS !== "android") return [];
    if (!NativeReclaim?.getWeeklyUsageStats) throw new Error("Android usage tracking is unavailable.");
    const stats = await NativeReclaim.getWeeklyUsageStats();
    if (!Array.isArray(stats)) throw new Error("Weekly activity could not be loaded.");
    return stats;
  },

  async getDayUsageStats(dayOffset: number): Promise<Array<{ packageName: string; appName: string; usedMs: number; openCount?: number; iconBase64?: string; iconUri?: string }>> {
    if (Platform.OS !== "android") return [];
    if (!NativeReclaim?.getDayUsageStats) throw new Error("Android usage tracking is unavailable.");
    const stats = await NativeReclaim.getDayUsageStats(dayOffset);
    if (!Array.isArray(stats)) throw new Error("Daily activity could not be loaded.");
    return stats;
  },

  async uninstallPackage(packageName: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.uninstallPackage) {
      try {
        return await NativeReclaim.uninstallPackage(packageName);
      } catch {
        return false;
      }
    }
    return false;
  },

  async unlockPackage(packageName: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.unlockPackage) {
      try {
        return await NativeReclaim.unlockPackage(packageName);
      } catch (error) {
        console.error("NativeBridge.unlockPackage error:", error);
        return false;
      }
    }
    return true;
  },

  async getInstalledAppsResult(): Promise<InstalledAppsResult> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.getInstalledApps) {
        return { status: "failure", apps: [], errorMessage: "NativeReclaim.getInstalledApps unavailable" };
      }
      try {
        const apps = await NativeReclaim.getInstalledApps();
        if (Array.isArray(apps)) {
          const sorted = sortCopy(apps, (a, b) => a.appName.localeCompare(b.appName));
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
    if (Platform.OS === "android" && NativeReclaim?.syncBankingExclusions) {
      try {
        NativeReclaim.syncBankingExclusions(JSON.stringify(packageNames));
        return true;
      } catch (e) {
        console.error("NativeBridge.syncBankingExclusions error:", e);
        return false;
      }
    }
    return true;
  },

  async pauseEnforcement(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.pauseEnforcement) {
      try {
        return await NativeReclaim.pauseEnforcement();
      } catch (e) {
        console.error("NativeBridge.pauseEnforcement error:", e);
        return false;
      }
    }
    return true;
  },

  async resumeEnforcement(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.resumeEnforcement) {
      try {
        // Startup, settings saves and foreground refreshes call this method.
        // Permission settings must only open following an explicit user action.
        return await NativeReclaim.resumeEnforcement();
      } catch (e) {
        console.error("NativeBridge.resumeEnforcement error:", e);
        return false;
      }
    }
    return true;
  },

  async isEnforcementPaused(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.isEnforcementPaused) {
      try {
        return await NativeReclaim.isEnforcementPaused();
      } catch {
        return false;
      }
    }
    return false;
  },

  async removeDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.removeDeviceAdmin) {
      try {
        return await NativeReclaim.removeDeviceAdmin();
      } catch (e) {
        console.error("NativeBridge.removeDeviceAdmin error:", e);
        return false;
      }
    }
    return true;
  },

  async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.hasNotificationPermission) {
      try {
        return await NativeReclaim.hasNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.requestNotificationPermission) {
      try {
        return await NativeReclaim.requestNotificationPermission();
      } catch {
        return false;
      }
    }
    return true;
  },

  async isBatteryOptimizationIgnored(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.isBatteryOptimizationIgnored) {
      try {
        return await NativeReclaim.isBatteryOptimizationIgnored();
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestIgnoreBatteryOptimization(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.requestIgnoreBatteryOptimization) {
      try {
        return await NativeReclaim.requestIgnoreBatteryOptimization();
      } catch {
        return false;
      }
    }
    return true;
  },

  syncNotificationSettings(warningsEnabled: boolean, locksEnabled: boolean, resetEnabled: boolean, statusEnabled: boolean = true): void {
    if (Platform.OS === "android" && NativeReclaim?.syncNotificationSettings) {
      try {
        NativeReclaim.syncNotificationSettings(warningsEnabled, locksEnabled, resetEnabled, statusEnabled);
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
    if (Platform.OS === "android" && NativeReclaim?.syncDowntimeSettings) {
      try {
        if (!downtime) {
          NativeReclaim.syncDowntimeSettings(false, 22, 0, 6, 0, "everyday");
        } else {
          NativeReclaim.syncDowntimeSettings(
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
    if (Platform.OS === "android" && NativeReclaim?.syncHapticSetting) {
      try {
        NativeReclaim.syncHapticSetting(enabled);
      } catch (e) {
        console.warn("Failed to syncHapticSetting", e);
      }
    }
  },

  triggerHaptic(type: "tick" | "pulse" | "stamp" | "strike" | "heavy" | "success" | "test" | "selection"): void {
    if (Platform.OS === "android" && NativeReclaim?.triggerHaptic) {
      try {
        NativeReclaim.triggerHaptic(type);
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
    if (Platform.OS === "android" && NativeReclaim?.rearmDiagnostics) {
      try {
        return await NativeReclaim.rearmDiagnostics();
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
    if (Platform.OS === "android" && NativeReclaim?.getDiagnostics) {
      try {
        return await NativeReclaim.getDiagnostics();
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

  async setAppIcon(iconKey: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.setAppIcon) {
      try {
        return await NativeReclaim.setAppIcon(iconKey);
      } catch (e) {
        console.warn("setAppIcon failed", e);
        return false;
      }
    }
    return true;
  },

  syncTheme(colorTheme: string, appearanceMode: string, isDark: boolean): void {
    if (Platform.OS === "android" && NativeReclaim?.syncTheme) {
      try {
        NativeReclaim.syncTheme(colorTheme, appearanceMode, isDark);
      } catch (e) {
        console.warn("Failed syncTheme", e);
      }
    }
  },

  syncCategoryLimits(categoryLimits: Record<string, number>): void {
    if (Platform.OS === "android" && NativeReclaim?.syncCategoryLimits) {
      try {
        NativeReclaim.syncCategoryLimits(JSON.stringify(categoryLimits));
      } catch (e) {
        console.warn("Failed syncCategoryLimits", e);
      }
    }
  },

  async startFocusSession(durationMinutes: number): Promise<number> {
    if (Platform.OS === "android" && NativeReclaim?.startFocusSession) {
      return await NativeReclaim.startFocusSession(durationMinutes);
    }
    return Date.now() + durationMinutes * 60 * 1000;
  },

  async stopFocusSession(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.stopFocusSession) {
      try {
        return await NativeReclaim.stopFocusSession();
      } catch (e) {
        console.warn("Failed stopFocusSession", e);
        return false;
      }
    }
    return true;
  },

  async getFocusSessionStatus(): Promise<{ active: boolean; endTimestamp: number; durationMinutes: number }> {
    if (Platform.OS === "android" && NativeReclaim?.getFocusSessionStatus) {
      try {
        return await NativeReclaim.getFocusSessionStatus();
      } catch (e) {
        console.warn("Failed getFocusSessionStatus", e);
      }
    }
    return { active: false, endTimestamp: 0, durationMinutes: 25 };
  },

  async getMonthlyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number; month?: number; year?: number; timestamp?: number }>> {
    if (Platform.OS !== "android") return [];
    if (!NativeReclaim?.getMonthlyUsageStats) throw new Error("Android usage tracking is unavailable.");
    const stats = await NativeReclaim.getMonthlyUsageStats();
    if (!Array.isArray(stats)) throw new Error("Monthly activity could not be loaded.");
    return stats;
  },

  async exportLogs(): Promise<string> {
    if (Platform.OS === "android" && NativeReclaim?.exportLogs) {
      try {
        return await NativeReclaim.exportLogs();
      } catch (e) {
        return `Error reading logs: ${e}`;
      }
    }
    return "Diagnostic logging is only available on Android devices.";
  },

  async clearLogs(): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.clearLogs) {
      try {
        return await NativeReclaim.clearLogs();
      } catch {
        return false;
      }
    }
    return true;
  },

  logMessage(level: "DEBUG" | "INFO" | "WARN" | "ERROR", tag: string, message: string): void {
    if (Platform.OS === "android" && NativeReclaim?.logMessage) {
      try {
        NativeReclaim.logMessage(level, tag, message);
      } catch {}
    }
  },

  async getNativePrefsSnapshot(): Promise<string> {
    if (Platform.OS === "android" && NativeReclaim?.getNativePrefsSnapshot) {
      try {
        return await NativeReclaim.getNativePrefsSnapshot();
      } catch (e) {
        console.warn("getNativePrefsSnapshot failed", e);
      }
    }
    return "{}";
  },

  async restoreNativePrefsSnapshot(snapshotJson: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.restoreNativePrefsSnapshot) {
      try {
        return await NativeReclaim.restoreNativePrefsSnapshot(snapshotJson);
      } catch (e) {
        console.warn("restoreNativePrefsSnapshot failed", e);
        return false;
      }
    }
    return true;
  },

  async shareFile(fileUri: string, mimeType: string, dialogTitle: string): Promise<boolean> {
    if (Platform.OS === "android" && NativeReclaim?.shareFile) {
      return Boolean(await NativeReclaim.shareFile(fileUri, mimeType, dialogTitle));
    }
    return false;
  },

  async readRawResourceBase64(resourceName: string): Promise<string | null> {
    if (Platform.OS === "android" && NativeReclaim?.readRawResourceBase64) {
      try {
        return await NativeReclaim.readRawResourceBase64(resourceName);
      } catch {
        return null;
      }
    }
    return null;
  },

  async savePdfToDownloads(fileUri: string, filename: string): Promise<string | null> {
    if (Platform.OS === "android" && NativeReclaim?.savePdfToDownloads) {
      return await NativeReclaim.savePdfToDownloads(fileUri, filename);
    }
    return null;
  },
};
