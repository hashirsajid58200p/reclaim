import { NativeModules, Platform } from "react-native";
import {
  AccessibilityServiceState,
  AccessibilityServiceStatus,
  EnforcementMode,
  ExternalAccessibilityServiceInfo,
  SystemDiagnostics,
  TrackedApp,
} from "../types";
import { sortCopy } from "../utils/sort";
import * as IntentLauncher from "expo-intent-launcher";

const { ReclaimModule, BlackoutModule, TimeCellModule } = NativeModules || {};
const NativeReclaim = ReclaimModule || BlackoutModule || TimeCellModule;

export const RECLAIM_STATUS_CHANNEL_ID = "reclaim_status_v3";

const normalizeEnforcementMode = (mode: unknown): EnforcementMode =>
  mode === "instant_accessibility" ? "instant_accessibility" : "banking_safe";

const normalizeAccessibilityState = (state: unknown): AccessibilityServiceState =>
  state === "ACTIVE" || state === "NEEDS_REBIND" ? state : "DISABLED";

const normalizeExternalServices = (raw: unknown): ExternalAccessibilityServiceInfo[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : "",
      packageName: typeof item.packageName === "string" ? item.packageName : "",
      label: typeof item.label === "string" ? item.label : typeof item.packageName === "string" ? item.packageName : "Unknown service",
      capabilities: typeof item.capabilities === "number" ? item.capabilities : 0,
    }))
    .filter((item) => item.packageName.length > 0 || item.id.length > 0);
};

export interface NativePermissionsStatus {
  usageStats: boolean;
  overlay: boolean;
  accessibility: boolean;
  deviceAdmin: boolean;
  notifications: boolean;
  batteryOptimization: boolean;
  exactAlarms: boolean;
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
    if (Platform.OS === "android") {
      if (!NativeReclaim?.requestDeviceAdmin) return false;
      try {
        return Boolean(await NativeReclaim.requestDeviceAdmin());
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

  async getAccessibilityServiceStatus(): Promise<AccessibilityServiceStatus> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.getAccessibilityServiceStatus) {
        return {
          state: "DISABLED",
          enabledInSettings: false,
          boundInAm: false,
          instanceAlive: false,
          restrictedSettingsLikely: false,
        };
      }
      try {
        const res = await NativeReclaim.getAccessibilityServiceStatus();
        return {
          state: normalizeAccessibilityState(res?.state),
          enabledInSettings: Boolean(res?.enabledInSettings),
          boundInAm: Boolean(res?.boundInAm),
          instanceAlive: Boolean(res?.instanceAlive),
          restrictedSettingsLikely: Boolean(res?.restrictedSettingsLikely),
        };
      } catch (e) {
        console.warn("NativeBridge.getAccessibilityServiceStatus error:", e);
        return {
          state: "DISABLED",
          enabledInSettings: false,
          boundInAm: false,
          instanceAlive: false,
          restrictedSettingsLikely: false,
        };
      }
    }
    return {
      state: "ACTIVE",
      enabledInSettings: true,
      boundInAm: true,
      instanceAlive: true,
      restrictedSettingsLikely: false,
    };
  },

  openAccessibilitySettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openAccessibilitySettings) {
        try {
          NativeReclaim.openAccessibilitySettings();
        } catch (e) {
          console.warn("NativeBridge.openAccessibilitySettings error:", e);
        }
      } else {
        IntentLauncher.startActivityAsync("android.settings.ACCESSIBILITY_SETTINGS").catch(() => {});
      }
    }
  },

  async getEnforcementMode(): Promise<EnforcementMode> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.getEnforcementMode) return "banking_safe";
      try {
        return normalizeEnforcementMode(await NativeReclaim.getEnforcementMode());
      } catch (e) {
        console.warn("NativeBridge.getEnforcementMode error:", e);
        return "banking_safe";
      }
    }
    return "banking_safe";
  },

  async setEnforcementMode(mode: EnforcementMode): Promise<EnforcementMode> {
    const safeMode = normalizeEnforcementMode(mode);
    if (Platform.OS === "android") {
      if (!NativeReclaim?.setEnforcementMode) return "banking_safe";
      try {
        return normalizeEnforcementMode(await NativeReclaim.setEnforcementMode(safeMode));
      } catch (e) {
        console.warn("NativeBridge.setEnforcementMode error:", e);
        return await this.getEnforcementMode();
      }
    }
    return safeMode;
  },

  async canScheduleExactAlarms(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.canScheduleExactAlarms) return false;
      try {
        return Boolean(await NativeReclaim.canScheduleExactAlarms());
      } catch (e) {
        console.warn("NativeBridge.canScheduleExactAlarms error:", e);
        return false;
      }
    }
    return true;
  },

  openExactAlarmSettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openExactAlarmSettings) {
        try {
          NativeReclaim.openExactAlarmSettings();
        } catch (e) {
          console.warn("NativeBridge.openExactAlarmSettings error:", e);
        }
      } else {
        IntentLauncher.startActivityAsync("android.settings.REQUEST_SCHEDULE_EXACT_ALARM").catch(() => {});
      }
    }
  },

  openOemBackgroundSettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openOemBackgroundSettings) {
        try {
          NativeReclaim.openOemBackgroundSettings();
        } catch (e) {
          console.warn("NativeBridge.openOemBackgroundSettings error:", e);
        }
      } else {
        this.requestIgnoreBatteryOptimization().catch(() => {});
      }
    }
  },

  async getDetectedBankingPackages(): Promise<string[]> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.getDetectedBankingPackages) return [];
      try {
        const res = await NativeReclaim.getDetectedBankingPackages();
        return Array.isArray(res) ? res.filter((pkg): pkg is string => typeof pkg === "string" && pkg.length > 0) : [];
      } catch (e) {
        console.warn("NativeBridge.getDetectedBankingPackages error:", e);
        return [];
      }
    }
    return [];
  },

  async getOtherEnabledAccessibilityServices(): Promise<ExternalAccessibilityServiceInfo[]> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.getOtherEnabledAccessibilityServices) return [];
      try {
        return normalizeExternalServices(await NativeReclaim.getOtherEnabledAccessibilityServices());
      } catch (e) {
        console.warn("NativeBridge.getOtherEnabledAccessibilityServices error:", e);
        return [];
      }
    }
    return [];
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
    if (Platform.OS === "android") {
      if (!NativeReclaim?.unlockPackage) return false;
      try {
        return Boolean(await NativeReclaim.unlockPackage(packageName));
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
    if (Platform.OS === "android") {
      if (!NativeReclaim?.syncBankingExclusions) return false;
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
    if (Platform.OS === "android") {
      if (!NativeReclaim?.pauseEnforcement) return false;
      try {
        return Boolean(await NativeReclaim.pauseEnforcement());
      } catch (e) {
        console.error("NativeBridge.pauseEnforcement error:", e);
        return false;
      }
    }
    return true;
  },

  async resumeEnforcement(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.resumeEnforcement) return false;
      try {
        // Startup, settings saves and foreground refreshes call this method.
        // Permission settings must only open following an explicit user action.
        return Boolean(await NativeReclaim.resumeEnforcement());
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
        return Boolean(await NativeReclaim.isEnforcementPaused());
      } catch {
        return false;
      }
    }
    return false;
  },

  async removeDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.removeDeviceAdmin) return false;
      try {
        return Boolean(await NativeReclaim.removeDeviceAdmin());
      } catch (e) {
        console.warn("NativeBridge.removeDeviceAdmin error:", e);
        return false;
      }
    }
    return true;
  },

  async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.hasNotificationPermission) return false;
      try {
        return Boolean(await NativeReclaim.hasNotificationPermission());
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.requestNotificationPermission) return false;
      try {
        return Boolean(await NativeReclaim.requestNotificationPermission());
      } catch {
        return false;
      }
    }
    return true;
  },

  openNotificationSettings(): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openNotificationSettings) {
        try {
          NativeReclaim.openNotificationSettings();
        } catch (e) {
          console.warn("NativeBridge.openNotificationSettings error:", e);
        }
      } else {
        IntentLauncher.startActivityAsync("android.settings.APP_NOTIFICATION_SETTINGS").catch(() => {});
      }
    }
  },

  openChannelNotificationSettings(channelId: string = RECLAIM_STATUS_CHANNEL_ID): void {
    if (Platform.OS === "android") {
      if (NativeReclaim?.openChannelNotificationSettings) {
        try {
          NativeReclaim.openChannelNotificationSettings(channelId);
          return;
        } catch (e) {
          console.warn("NativeBridge.openChannelNotificationSettings error:", e);
        }
      }
      this.openNotificationSettings();
    }
  },

  async isBatteryOptimizationIgnored(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.isBatteryOptimizationIgnored) return false;
      try {
        return Boolean(await NativeReclaim.isBatteryOptimizationIgnored());
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestIgnoreBatteryOptimization(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.requestIgnoreBatteryOptimization) return false;
      try {
        return Boolean(await NativeReclaim.requestIgnoreBatteryOptimization());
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

  async rearmDiagnostics(): Promise<SystemDiagnostics> {
    if (Platform.OS === "android" && NativeReclaim?.rearmDiagnostics) {
      try {
        const res = await NativeReclaim.rearmDiagnostics();
        if (res && typeof res === "object") {
          return {
            isAccessibilityActive: Boolean(res.isAccessibilityActive),
            accessibilityState: normalizeAccessibilityState(res.accessibilityState),
            isMonitorServiceRunning: Boolean(res.isMonitorServiceRunning),
            enforcementMode: normalizeEnforcementMode(res.enforcementMode),
            canScheduleExactAlarms: Boolean(res.canScheduleExactAlarms),
            isBatteryIgnored: Boolean(res.isBatteryIgnored),
            isNotificationGranted: Boolean(res.isNotificationGranted),
            isDeviceAdminActive: Boolean(res.isDeviceAdminActive),
            nextMidnightTimestamp:
              typeof res.nextMidnightTimestamp === "number" ? res.nextMidnightTimestamp : Date.now() + 3600000,
            otherEnabledAccessibilityServices: normalizeExternalServices(res.otherEnabledAccessibilityServices),
          };
        }
      } catch (e) {
        console.warn("rearmDiagnostics failed", e);
      }
    }
    return this.getDiagnostics();
  },

  async getDiagnostics(): Promise<SystemDiagnostics> {
    if (Platform.OS === "android") {
      if (NativeReclaim?.getDiagnostics) {
        try {
          const res = await NativeReclaim.getDiagnostics();
          if (res && typeof res === "object") {
            return {
              isAccessibilityActive: Boolean(res.isAccessibilityActive),
              accessibilityState: normalizeAccessibilityState(res.accessibilityState),
              isMonitorServiceRunning: Boolean(res.isMonitorServiceRunning),
              enforcementMode: normalizeEnforcementMode(res.enforcementMode),
              canScheduleExactAlarms: Boolean(res.canScheduleExactAlarms),
              isBatteryIgnored: Boolean(res.isBatteryIgnored),
              isNotificationGranted: Boolean(res.isNotificationGranted),
              isDeviceAdminActive: Boolean(res.isDeviceAdminActive),
              nextMidnightTimestamp:
                typeof res.nextMidnightTimestamp === "number" ? res.nextMidnightTimestamp : Date.now() + 3600000,
              otherEnabledAccessibilityServices: normalizeExternalServices(res.otherEnabledAccessibilityServices),
            };
          }
        } catch (e) {
          console.warn("getDiagnostics failed", e);
        }
      }
      return {
        isAccessibilityActive: false,
        accessibilityState: "DISABLED",
        isMonitorServiceRunning: false,
        enforcementMode: "banking_safe",
        canScheduleExactAlarms: false,
        isBatteryIgnored: false,
        isNotificationGranted: false,
        isDeviceAdminActive: false,
        nextMidnightTimestamp: Date.now() + 3600000,
        otherEnabledAccessibilityServices: [],
      };
    }
    return {
      isAccessibilityActive: true,
      accessibilityState: "ACTIVE",
      isMonitorServiceRunning: true,
      enforcementMode: "banking_safe",
      canScheduleExactAlarms: true,
      isBatteryIgnored: true,
      isNotificationGranted: true,
      isDeviceAdminActive: true,
      nextMidnightTimestamp: Date.now() + 3600000,
      otherEnabledAccessibilityServices: [],
    };
  },

  async isDynamicIconEnabled(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.isDynamicIconEnabled) return false;
      try {
        return Boolean(await NativeReclaim.isDynamicIconEnabled());
      } catch (e) {
        console.warn("isDynamicIconEnabled failed", e);
        return false;
      }
    }
    return false;
  },

  async setDynamicIconEnabled(enabled: boolean): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.setDynamicIconEnabled) return false;
      try {
        return Boolean(await NativeReclaim.setDynamicIconEnabled(enabled));
      } catch (e) {
        console.warn("setDynamicIconEnabled failed", e);
        return false;
      }
    }
    return enabled;
  },

  async setAppIcon(iconKey: string): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!NativeReclaim?.setAppIcon) return false;
      try {
        return Boolean(await NativeReclaim.setAppIcon(iconKey));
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
    if (Platform.OS === "android") {
      if (!NativeReclaim?.stopFocusSession) return false;
      try {
        return Boolean(await NativeReclaim.stopFocusSession());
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
