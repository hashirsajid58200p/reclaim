import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StorageService, FocusStreakRecord } from "./storage";
import { NativeBridge } from "./nativeBridge";
import { ReclaimLog } from "./logger";
import { Settings, TrackedApp } from "../types";

export interface BackupPayload {
  app: string;
  version: number;
  timestamp: number;
  date: string;
  data: {
    tracked_apps: TrackedApp[];
    settings: Settings;
    onboarding_completed: string | null;
    native_prefs: string;
    focus_streak?: FocusStreakRecord;
  };
}

export const BackupService = {
  /**
   * Serializes full multi-system application state and shares a .json backup file.
   */
  async exportBackup(): Promise<{ success: boolean; fileUri?: string; error?: string }> {
    try {
      const trackedApps = await StorageService.getTrackedApps();
      const settings = await StorageService.getSettings();
      const onboardingCompleted = await AsyncStorage.getItem("onboarding_completed");
      const nativePrefsSnapshot = await NativeBridge.getNativePrefsSnapshot();
      const focusStreak = await StorageService.getFocusStreakRecord();

      const payload: BackupPayload = {
        app: "Reclaim",
        version: 1,
        timestamp: Date.now(),
        date: new Date().toISOString(),
        data: {
          tracked_apps: trackedApps,
          settings,
          onboarding_completed: onboardingCompleted,
          native_prefs: nativePrefsSnapshot,
          focus_streak: focusStreak,
        },
      };

      const fileName = `reclaim_backup_${Date.now()}.json`;
      const fileUri = `${FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: "application/json",
          dialogTitle: "Export Reclaim Backup",
          UTI: "public.json",
        });
      }

      ReclaimLog.info("BackupService", `Backup exported successfully: ${fileName}`);
      return { success: true, fileUri };
    } catch (e) {
      ReclaimLog.error("BackupService", "Export backup failed", e);
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  },

  /**
   * Imports a .json backup file, validating and restoring across both JS AsyncStorage
   * and native SharedPreferences. Supports current "Reclaim" format as well as legacy "Blackout" and "Time Cell".
   */
  async restoreBackup(): Promise<{ success: boolean; appCount?: number; error?: string }> {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/json", "*/*"],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { success: false, error: "canceled" };
      }

      const fileUri = result.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(fileUri);
      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch (jsonErr) {
        return { success: false, error: "Invalid JSON format in selected backup file." };
      }

      // Validate app branding & schema container
      if (!parsed || typeof parsed !== "object") {
        return { success: false, error: "Invalid backup format: root must be an object." };
      }

      const validAppNames = ["Reclaim", "Blackout", "Time Cell", "TimeCell"];
      if (parsed.app && !validAppNames.includes(parsed.app)) {
        return {
          success: false,
          error: `Unrecognized backup application '${parsed.app}'. Expected 'Reclaim'.`,
        };
      }

      if (!parsed.data || typeof parsed.data !== "object") {
        return { success: false, error: "Invalid backup format: missing 'data' object." };
      }

      if (!Array.isArray(parsed.data.tracked_apps)) {
        return { success: false, error: "Invalid backup format: 'tracked_apps' must be an array." };
      }

      // Validate each tracked app in the backup
      const validTrackedApps: TrackedApp[] = [];
      for (const item of parsed.data.tracked_apps) {
        if (
          item &&
          typeof item.packageName === "string" &&
          item.packageName.trim().length > 0 &&
          typeof item.appName === "string" &&
          typeof item.dailyLimitMs === "number" &&
          Number.isFinite(item.dailyLimitMs) &&
          item.dailyLimitMs >= 0
        ) {
          const scheduleType = ["everyday", "weekdays", "weekends"].includes(item.scheduleType)
            ? item.scheduleType
            : "everyday";
          const weekendLimitMs =
            typeof item.weekendLimitMs === "number" && Number.isFinite(item.weekendLimitMs) && item.weekendLimitMs >= 0
              ? item.weekendLimitMs
              : 0;

          validTrackedApps.push({
            ...item,
            scheduleType,
            weekendLimitMs,
          });
        }
      }

      const { settings, onboarding_completed, native_prefs, focus_streak } = parsed.data;

      const activeApps = await StorageService.getTrackedApps();
      if (activeApps.some((app) => app.isLocked && (!app.lockExpirationTimestamp || app.lockExpirationTimestamp > Date.now()))) {
        return { success: false, error: "A daily lock is active. Restore your backup after 12:00 AM to preserve today's limits." };
      }

      // 1. Normalize through midnight reset, write to AsyncStorage & sync native limits
      const normalizedApps = await StorageService.applyMidnightResetIfNeeded(validTrackedApps);
      await StorageService.saveTrackedApps(normalizedApps);

      if (settings && typeof settings === "object") {
        await StorageService.saveSettings(settings);
      }

      if (onboarding_completed) {
        await AsyncStorage.setItem("onboarding_completed", String(onboarding_completed));
      }

      // 2. Restore durable focus streak if present
      if (
        focus_streak &&
        typeof focus_streak === "object" &&
        typeof focus_streak.currentStreak === "number" &&
        typeof focus_streak.lastActiveDate === "string"
      ) {
        await StorageService.saveFocusStreakRecord(focus_streak);
      }

      // 3. Restore native SharedPreferences
      if (native_prefs && typeof native_prefs === "string") {
        await NativeBridge.restoreNativePrefsSnapshot(native_prefs);
      }

      await NativeBridge.resumeEnforcement();

      // 4. Re-sync normalized apps after restoreNativePrefsSnapshot so stale snapshot locks are overwritten
      NativeBridge.syncLockedAppsToNative(JSON.stringify(normalizedApps));
      NativeBridge.syncLockedPackages(normalizedApps.filter((a) => a.isLocked).map((a) => a.packageName));
      if (settings?.categoryLimits) {
        NativeBridge.syncCategoryLimits(settings.categoryLimits);
      }

      ReclaimLog.info("BackupService", `Restored ${normalizedApps.length} tracked apps from backup`);
      return { success: true, appCount: normalizedApps.length };
    } catch (e) {
      ReclaimLog.error("BackupService", "Restore backup failed", e);
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
};

