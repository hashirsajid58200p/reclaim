import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StorageService } from "./storage";
import { NativeBridge } from "./nativeBridge";
import { TimeCellLog } from "./logger";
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

      const payload: BackupPayload = {
        app: "Time Cell",
        version: 1,
        timestamp: Date.now(),
        date: new Date().toISOString(),
        data: {
          tracked_apps: trackedApps,
          settings,
          onboarding_completed: onboardingCompleted,
          native_prefs: nativePrefsSnapshot,
        },
      };

      const fileName = `timecell_backup_${Date.now()}.json`;
      const fileUri = `${FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: "application/json",
          dialogTitle: "Export Time Cell Backup",
          UTI: "public.json",
        });
      }

      TimeCellLog.info("BackupService", `Backup exported successfully: ${fileName}`);
      return { success: true, fileUri };
    } catch (e) {
      TimeCellLog.error("BackupService", "Export backup failed", e);
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  },

  /**
   * Imports a .json backup file, validating and restoring across both JS AsyncStorage
   * and native SharedPreferences.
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
      const parsed: BackupPayload = JSON.parse(content);

      // Validate schema
      if (!parsed.data || !Array.isArray(parsed.data.tracked_apps)) {
        return { success: false, error: "Invalid backup format: missing tracked_apps" };
      }

      const { tracked_apps, settings, onboarding_completed, native_prefs } = parsed.data;

      // 1. Write to AsyncStorage & sync native limits
      await StorageService.saveTrackedApps(tracked_apps);
      await StorageService.saveSettings(settings);

      if (onboarding_completed) {
        await AsyncStorage.setItem("onboarding_completed", onboarding_completed);
      }

      // 2. Restore native SharedPreferences
      if (native_prefs) {
        await NativeBridge.restoreNativePrefsSnapshot(native_prefs);
      }

      // 3. Ensure native locked apps sync
      NativeBridge.syncLockedAppsToNative(JSON.stringify(tracked_apps));
      if (settings?.categoryLimits) {
        NativeBridge.syncCategoryLimits(settings.categoryLimits);
      }

      TimeCellLog.info("BackupService", `Restored ${tracked_apps.length} tracked apps from backup`);
      return { success: true, appCount: tracked_apps.length };
    } catch (e) {
      TimeCellLog.error("BackupService", "Restore backup failed", e);
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
};
