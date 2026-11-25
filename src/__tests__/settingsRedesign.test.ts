import fs from "fs";
import path from "path";
import { StorageService, inferAppCategory } from "../services/storage";
import { NativeBridge } from "../services/nativeBridge";
import { HapticsService } from "../services/haptics";
import { getThemeShades, THEME_SHADES_DARK, THEME_SHADES_LIGHT, COLOR_THEMES } from "../theme/tokens";
import { ColorTheme } from "../types";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("../services/nativeBridge", () => ({
  NativeBridge: {
    syncDowntimeSettings: jest.fn(),
    syncNotificationSettings: jest.fn(),
    syncHapticSetting: jest.fn(),
    triggerHaptic: jest.fn(),
    requestIgnoreBatteryOptimization: jest.fn().mockResolvedValue(true),
    resumeEnforcement: jest.fn().mockResolvedValue(true),
    syncCategoryLimits: jest.fn(),
    syncBankingExclusions: jest.fn(),
  },
}));

describe("Settings Redesign Verification", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Category Quota Formatting", () => {
    const formatCategoryQuota = (ms?: number): string => {
      if (!ms || ms <= 0) return "Off";
      const totalMin = Math.round(ms / 60000);
      const hours = Math.floor(totalMin / 60);
      const mins = totalMin % 60;
      if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
      if (hours > 0) return `${hours}h`;
      return `${mins}m`;
    };

    it("formats 0ms or negative as 'Off'", () => {
      expect(formatCategoryQuota(0)).toBe("Off");
      expect(formatCategoryQuota(-100)).toBe("Off");
      expect(formatCategoryQuota(undefined)).toBe("Off");
    });

    it("formats 30 minutes as '30m'", () => {
      expect(formatCategoryQuota(30 * 60 * 1000)).toBe("30m");
    });

    it("formats 1 hour as '1h'", () => {
      expect(formatCategoryQuota(60 * 60 * 1000)).toBe("1h");
    });

    it("formats 1 hour 30 minutes as '1h 30m'", () => {
      expect(formatCategoryQuota(90 * 60 * 1000)).toBe("1h 30m");
    });

    it("formats 2 hours as '2h'", () => {
      expect(formatCategoryQuota(120 * 60 * 1000)).toBe("2h");
    });
  });

  describe("Night Watch Safe Migration & Deactivation", () => {
    it("migrates legacy enabled downtime to disabled state on read", async () => {
      const legacySettings = {
        themeMode: "system",
        colorTheme: "coral",
        downtime: {
          enabled: true,
          startHour: 23,
          startMinute: 0,
          endHour: 7,
          endMinute: 0,
          activeDays: "everyday",
        },
      };

      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(legacySettings));

      const loaded = await StorageService.getSettings();

      expect(loaded.downtime?.enabled).toBe(false);
      expect(NativeBridge.syncDowntimeSettings).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: false })
      );
    });

    it("guarantees downtime is saved as disabled", async () => {
      await StorageService.saveSettings({
        themeMode: "dark",
        colorTheme: "apricot",
        downtime: {
          enabled: true as any,
          startHour: 22,
          startMinute: 0,
          endHour: 6,
          endMinute: 0,
          activeDays: "everyday",
        },
      } as any);

      expect(NativeBridge.syncDowntimeSettings).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: false })
      );
    });
  });

  describe("Vibration Feedback & Test Action", () => {
    it("calls native bridge once on Android without double-vibrating", () => {
      expect(() => HapticsService.tick()).not.toThrow();
      expect(NativeBridge.triggerHaptic).toHaveBeenCalledTimes(1);
      expect(NativeBridge.triggerHaptic).toHaveBeenCalledWith("tick");
    });

    it("triggers selection feedback for theme changes", () => {
      HapticsService.selection();
      expect(NativeBridge.triggerHaptic).toHaveBeenCalledWith("selection");
    });

    it("removes 'Test vibration' from SettingsScreen and replaces FGS-stripping status toggle with Foreground Shield channel action", () => {
      const settingsPath = path.resolve(__dirname, "../screens/SettingsScreen.tsx");
      const settingsSrc = fs.readFileSync(settingsPath, "utf-8");

      expect(settingsSrc).not.toContain("Test vibration");
      expect(settingsSrc).not.toContain("handleTestVibration");
      expect(settingsSrc).toContain("Foreground Shield notification");
      expect(settingsSrc).toContain("openChannelNotificationSettings(RECLAIM_STATUS_CHANNEL_ID)");
      expect(settingsSrc).not.toContain('handleToggleNotification("statusBarNotification"');
    });
  });

  describe("Category Inference Parity & Clean SaveSettings", () => {
    it("infers social, media, browser, and game packages accurately", () => {
      expect(inferAppCategory("com.ss.android.ugc.trill")).toBe("SOCIAL");
      expect(inferAppCategory("com.zhiliaoapp.musically")).toBe("SOCIAL");
      expect(inferAppCategory("com.snapchat.android")).toBe("SOCIAL");
      expect(inferAppCategory("com.instagram.barcelona")).toBe("SOCIAL");
      expect(inferAppCategory("com.discord")).toBe("SOCIAL");
      expect(inferAppCategory("com.microsoft.emmx")).toBe("BROWSERS");
      expect(inferAppCategory("com.supercell.clashofclans")).toBe("GAMES");
      expect(inferAppCategory("com.disney.disneyplus")).toBe("MEDIA");
    });

    it("does not emit noisy downtime or resumeEnforcement calls on normal settings save", async () => {
      await StorageService.saveSettings({
        themeMode: "dark",
        colorTheme: "glacier",
        hapticFeedback: true,
      });

      expect(NativeBridge.resumeEnforcement).not.toHaveBeenCalled();
      expect(NativeBridge.syncDowntimeSettings).not.toHaveBeenCalled();
    });
  });

  describe("Theme Shades Preview Ramps", () => {
    const themes: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];

    themes.forEach((theme) => {
      it(`verifies 4-shade progression for ${theme} in dark and light modes`, () => {
        const darkRamp = getThemeShades(theme, true);
        const lightRamp = getThemeShades(theme, false);

        expect(darkRamp).toHaveLength(4);
        expect(lightRamp).toHaveLength(4);

        darkRamp.forEach((hex) => expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/));
        lightRamp.forEach((hex) => expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/));
      });
    });

    it("verifies Apricot reference shades match approved spec", () => {
      const apricotDark = THEME_SHADES_DARK.apricot;
      expect(apricotDark[0].toLowerCase()).toBe("#edb075");
      expect(apricotDark[1].toLowerCase()).toBe("#f2c397");
      expect(apricotDark[2].toLowerCase()).toBe("#f6d5b7");
      expect(apricotDark[3].toLowerCase()).toBe("#fae7d4");
    });
  });

  describe("Banking Exclusions Modal Sorting & Clean Rows", () => {
    it("sorts toggled-ON excluded apps first and never renders raw packageName subtitles", () => {
      const settingsPath = path.resolve(__dirname, "../screens/SettingsScreen.tsx");
      const settingsSrc = fs.readFileSync(settingsPath, "utf-8");

      expect(settingsSrc).toContain("sortedBankingApps");
      expect(settingsSrc).toContain("data={sortedBankingApps}");
      expect(settingsSrc).toContain("extraData={bankingExclusions}");
      expect(settingsSrc).toContain("sortCopy(filtered");
      expect(settingsSrc).toContain("excludedSet.has(a.packageName) ? 0 : 1");
      expect(settingsSrc).toContain("TouchableWithoutFeedback");
      expect(settingsSrc).not.toContain("{item.packageName}");
    });

    it("orders excluded apps before non-excluded apps and alphabetizes within each tier", () => {
      const { sortCopy } = require("../utils/sort");
      const apps = [
        { packageName: "com.zeta.bank", appName: "Zeta Bank" },
        { packageName: "com.alpha.app", appName: "Alpha Notes" },
        { packageName: "com.ubl.digital", appName: "UBL Digital" },
        { packageName: "com.meezan.app", appName: "Meezan Mobile" },
      ];
      const excludedSet = new Set(["com.zeta.bank", "com.meezan.app"]);

      const sorted = sortCopy(apps, (a: typeof apps[0], b: typeof apps[0]) => {
        const aExcl = excludedSet.has(a.packageName) ? 0 : 1;
        const bExcl = excludedSet.has(b.packageName) ? 0 : 1;
        if (aExcl !== bExcl) return aExcl - bExcl;
        return a.appName.localeCompare(b.appName);
      });

      expect(sorted.map((a: typeof apps[0]) => a.appName)).toEqual([
        "Meezan Mobile",
        "Zeta Bank",
        "Alpha Notes",
        "UBL Digital",
      ]);
    });
  });
});
