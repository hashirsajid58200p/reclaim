import { NativeModules, Platform } from "react-native";
import {
  AccessibilityServiceState,
  AccessibilityServiceStatus,
  EnforcementMode,
  ExternalAccessibilityServiceInfo,
  TrackedApp,
} from "../types";
import { sortCopy } from "../utils/sort";
import * as IntentLauncher from "expo-intent-launcher";

const { ReclaimModule } = NativeModules || {};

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
    if (Platform.OS === "android" && ReclaimModule?.isDeviceAdminActive) {
      try {
        return await ReclaimModule.isDeviceAdminActive();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  async requestDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.requestDeviceAdmin) return false;
      try {
        return Boolean(await ReclaimModule.requestDeviceAdmin());
      } catch {
        return false;
      }
    }
    return true;
  },

  async checkUsageStatsPermission(): Promise<boolean> {
    if (Platform.OS === "android" && ReclaimModule?.hasUsageStatsPermission) {
      try {
        return await ReclaimModule.hasUsageStatsPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openUsageStatsSettings(): void {
    if (Platform.OS === "android") {
      if (ReclaimModule?.openUsageStatsSettings) {
        ReclaimModule.openUsageStatsSettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.USAGE_ACCESS_SETTINGS").catch(() => {});
      }
    }
  },

  async checkOverlayPermission(): Promise<boolean> {
    if (Platform.OS === "android" && ReclaimModule?.hasOverlayPermission) {
      try {
        return await ReclaimModule.hasOverlayPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  openOverlaySettings(): void {
    if (Platform.OS === "android") {
      if (ReclaimModule?.openOverlaySettings) {
        ReclaimModule.openOverlaySettings();
      } else {
        IntentLauncher.startActivityAsync("android.settings.action.MANAGE_OVERLAY_PERMISSION").catch(() => {});
      }
    }
  },

  async checkAccessibilityPermission(): Promise<boolean> {
    if (Platform.OS === "android" && ReclaimModule?.hasAccessibilityPermission) {
      try {
        return await ReclaimModule.hasAccessibilityPermission();
      } catch {
        return false;
      }
    }
    return Platform.OS !== "android";
  },

  async getAccessibilityServiceStatus(): Promise<AccessibilityServiceStatus> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.getAccessibilityServiceStatus) {
        return {
          state: "DISABLED",
          enabledInSettings: false,
          boundInAm: false,
          instanceAlive: false,
          restrictedSettingsLikely: false,
        };
      }
      try {
        const res = await ReclaimModule.getAccessibilityServiceStatus();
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
      if (ReclaimModule?.openAccessibilitySettings) {
        try {
          ReclaimModule.openAccessibilitySettings();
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
      if (!ReclaimModule?.getEnforcementMode) return "banking_safe";
      try {
        return normalizeEnforcementMode(await ReclaimModule.getEnforcementMode());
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
      if (!ReclaimModule?.setEnforcementMode) return "banking_safe";
      try {
        return normalizeEnforcementMode(await ReclaimModule.setEnforcementMode(safeMode));
      } catch (e) {
        console.warn("NativeBridge.setEnforcementMode error:", e);
        return await this.getEnforcementMode();
      }
    }
    return safeMode;
  },

  async canScheduleExactAlarms(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.canScheduleExactAlarms) return false;
      try {
        return Boolean(await ReclaimModule.canScheduleExactAlarms());
      } catch (e) {
        console.warn("NativeBridge.canScheduleExactAlarms error:", e);
        return false;
      }
    }
    return true;
  },

  openAppInfoSettings(): void {
    if (Platform.OS === "android") {
      if (ReclaimModule?.openAppInfoSettings) {
        try {
          ReclaimModule.openAppInfoSettings();
        } catch (e) {
          console.warn("NativeBridge.openAppInfoSettings error:", e);
        }
      } else {
        IntentLauncher.startActivityAsync("android.settings.APPLICATION_DETAILS_SETTINGS", {
          data: "package:com.reclaim.app",
        }).catch(() => {});
      }
    }
  },

  openExactAlarmSettings(): void {
    if (Platform.OS === "android") {
      if (ReclaimModule?.openExactAlarmSettings) {
        try {
          ReclaimModule.openExactAlarmSettings();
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
      if (ReclaimModule?.openOemBackgroundSettings) {
        try {
          ReclaimModule.openOemBackgroundSettings();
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
      if (!ReclaimModule?.getDetectedBankingPackages) return [];
      try {
        const res = await ReclaimModule.getDetectedBankingPackages();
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
      if (!ReclaimModule?.getOtherEnabledAccessibilityServices) return [];
      try {
        return normalizeExternalServices(await ReclaimModule.getOtherEnabledAccessibilityServices());
      } catch (e) {
        console.warn("NativeBridge.getOtherEnabledAccessibilityServices error:", e);
        return [];
      }
    }
    return [];
  },

  syncLockedAppsToNative(lockedAppsJson: string): void {
    if (Platform.OS === "android" && ReclaimModule?.syncLockedAppsToNative) {
      ReclaimModule.syncLockedAppsToNative(lockedAppsJson);
    }
  },

  async getLockedApps(): Promise<TrackedApp[]> {
    if (Platform.OS === "android" && ReclaimModule?.getLockedApps) {
      try {
        const value = await ReclaimModule.getLockedApps();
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
    if (!ReclaimModule?.getTodayUsage) throw new Error("Usage access is unavailable.");
    return await ReclaimModule.getTodayUsage(packageName);
  },

  async getWeeklyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number }>> {
    if (Platform.OS !== "android") return [];
    if (!ReclaimModule?.getWeeklyUsageStats) throw new Error("Usage access is unavailable.");
    const stats = await ReclaimModule.getWeeklyUsageStats();
    if (!Array.isArray(stats)) throw new Error("Could not load weekly activity.");
    return stats;
  },

  async getDayUsageStats(dayOffset: number): Promise<Array<{ packageName: string; appName: string; usedMs: number; openCount?: number; category?: string; iconBase64?: string; iconUri?: string }>> {
    if (Platform.OS !== "android") return [];
    if (!ReclaimModule?.getDayUsageStats) throw new Error("Usage access is unavailable.");
    const stats = await ReclaimModule.getDayUsageStats(dayOffset);
    if (!Array.isArray(stats)) throw new Error("Could not load daily activity.");
    return stats;
  },

  async getInstalledAppsResult(): Promise<InstalledAppsResult> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.getInstalledApps) {
        return { status: "failure", apps: [], errorMessage: "Could not access installed apps." };
      }
      try {
        const apps = await ReclaimModule.getInstalledApps();
        if (Array.isArray(apps)) {
          const sorted = sortCopy(apps, (a, b) => a.appName.localeCompare(b.appName));
          return { status: "success", apps: sorted };
        }
        return { status: "failure", apps: [], errorMessage: "Could not load installed apps." };
      } catch (error: any) {
        console.error("NativeBridge.getInstalledAppsResult error:", error);
        return { status: "failure", apps: [], errorMessage: error?.message || "Could not load installed apps." };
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

  async syncBankingExclusions(packageNames: string[]): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.syncBankingExclusions) return false;
      try {
        ReclaimModule.syncBankingExclusions(JSON.stringify(packageNames));
        return true;
      } catch (e) {
        console.error("NativeBridge.syncBankingExclusions error:", e);
        return false;
      }
    }
    return true;
  },

  async removeDeviceAdmin(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.removeDeviceAdmin) return false;
      try {
        return Boolean(await ReclaimModule.removeDeviceAdmin());
      } catch (e) {
        console.warn("NativeBridge.removeDeviceAdmin error:", e);
        return false;
      }
    }
    return true;
  },

  async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.hasNotificationPermission) return false;
      try {
        return Boolean(await ReclaimModule.hasNotificationPermission());
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.requestNotificationPermission) return false;
      try {
        return Boolean(await ReclaimModule.requestNotificationPermission());
      } catch {
        return false;
      }
    }
    return true;
  },

  openNotificationSettings(): void {
    if (Platform.OS === "android") {
      if (ReclaimModule?.openNotificationSettings) {
        try {
          ReclaimModule.openNotificationSettings();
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
      if (ReclaimModule?.openChannelNotificationSettings) {
        try {
          ReclaimModule.openChannelNotificationSettings(channelId);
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
      if (!ReclaimModule?.isBatteryOptimizationIgnored) return false;
      try {
        return Boolean(await ReclaimModule.isBatteryOptimizationIgnored());
      } catch {
        return false;
      }
    }
    return true;
  },

  async requestIgnoreBatteryOptimization(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.requestIgnoreBatteryOptimization) return false;
      try {
        return Boolean(await ReclaimModule.requestIgnoreBatteryOptimization());
      } catch {
        return false;
      }
    }
    return true;
  },

  syncNotificationSettings(warningsEnabled: boolean, locksEnabled: boolean, resetEnabled: boolean): void {
    if (Platform.OS === "android" && ReclaimModule?.syncNotificationSettings) {
      try {
        ReclaimModule.syncNotificationSettings(warningsEnabled, locksEnabled, resetEnabled);
      } catch (e) {
        console.warn("Failed to syncNotificationSettings", e);
      }
    }
  },

  syncHapticSetting(enabled: boolean): void {
    if (Platform.OS === "android" && ReclaimModule?.syncHapticSetting) {
      try {
        ReclaimModule.syncHapticSetting(enabled);
      } catch (e) {
        console.warn("Failed to syncHapticSetting", e);
      }
    }
  },

  triggerHaptic(type: "tick" | "pulse" | "stamp" | "selection"): void {
    if (Platform.OS === "android" && ReclaimModule?.triggerHaptic) {
      try {
        ReclaimModule.triggerHaptic(type);
      } catch (e) {
        console.warn("Failed to triggerHaptic", e);
      }
    }
  },

  async setAppIcon(iconKey: string): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.setAppIcon) return false;
      try {
        return Boolean(await ReclaimModule.setAppIcon(iconKey));
      } catch (e) {
        console.warn("setAppIcon failed", e);
        return false;
      }
    }
    return true;
  },

  syncTheme(colorTheme: string, appearanceMode: string, isDark: boolean): void {
    if (Platform.OS === "android" && ReclaimModule?.syncTheme) {
      try {
        ReclaimModule.syncTheme(colorTheme, appearanceMode, isDark);
      } catch (e) {
        console.warn("Failed syncTheme", e);
      }
    }
  },

  syncCategoryLimits(categoryLimits: Record<string, number>): void {
    if (Platform.OS === "android" && ReclaimModule?.syncCategoryLimits) {
      try {
        ReclaimModule.syncCategoryLimits(JSON.stringify(categoryLimits));
      } catch (e) {
        console.warn("Failed syncCategoryLimits", e);
      }
    }
  },

  async getCanonicalCategoryLimits(): Promise<Record<string, number> | null> {
    if (Platform.OS === "android" && ReclaimModule?.getCategoryLimits) {
      try {
        const res = await ReclaimModule.getCategoryLimits();
        if (res && typeof res === "object") {
          const normalized: Record<string, number> = {};
          for (const [key, val] of Object.entries(res as Record<string, unknown>)) {
            if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
              normalized[key.trim().toUpperCase()] = val;
            }
          }
          return normalized;
        }
      } catch (e) {
        console.warn("Failed getCanonicalCategoryLimits", e);
      }
    }
    return null;
  },

  async startFocusSession(durationMinutes: number): Promise<number> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.startFocusSession) {
        throw new Error("Focus mode is currently unavailable.");
      }
      return await ReclaimModule.startFocusSession(durationMinutes);
    }
    return Date.now() + durationMinutes * 60 * 1000;
  },

  async stopFocusSession(): Promise<boolean> {
    if (Platform.OS === "android") {
      if (!ReclaimModule?.stopFocusSession) return false;
      try {
        return Boolean(await ReclaimModule.stopFocusSession());
      } catch (e) {
        console.warn("Failed stopFocusSession", e);
        return false;
      }
    }
    return true;
  },

  async getFocusSessionStatus(): Promise<{ active: boolean; endTimestamp: number; durationMinutes: number }> {
    if (Platform.OS === "android" && ReclaimModule?.getFocusSessionStatus) {
      try {
        return await ReclaimModule.getFocusSessionStatus();
      } catch (e) {
        console.warn("Failed getFocusSessionStatus", e);
      }
    }
    return { active: false, endTimestamp: 0, durationMinutes: 25 };
  },

  async getMonthlyUsageStats(): Promise<Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number; month?: number; year?: number; timestamp?: number }>> {
    if (Platform.OS !== "android") return [];
    if (!ReclaimModule?.getMonthlyUsageStats) throw new Error("Usage access is unavailable.");
    const stats = await ReclaimModule.getMonthlyUsageStats();
    if (!Array.isArray(stats)) throw new Error("Could not load monthly activity.");
    return stats;
  },

  async shareFile(fileUri: string, mimeType: string, dialogTitle: string): Promise<boolean> {
    if (Platform.OS === "android" && ReclaimModule?.shareFile) {
      return Boolean(await ReclaimModule.shareFile(fileUri, mimeType, dialogTitle));
    }
    return false;
  },

  async readRawResourceBase64(resourceName: string): Promise<string | null> {
    if (Platform.OS === "android" && ReclaimModule?.readRawResourceBase64) {
      try {
        return await ReclaimModule.readRawResourceBase64(resourceName);
      } catch {
        return null;
      }
    }
    return null;
  },

  async savePdfToDownloads(fileUri: string, filename: string): Promise<string | null> {
    if (Platform.OS === "android" && ReclaimModule?.savePdfToDownloads) {
      return await ReclaimModule.savePdfToDownloads(fileUri, filename);
    }
    return null;
  },
};
