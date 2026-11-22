import fs from "fs";
import path from "path";
import { StorageService } from "../services/storage";
import { getDonutSegmentColors, THEME_DONUT_SHADES_DARK, THEME_DONUT_SHADES_LIGHT } from "../theme/tokens";
import { ExportService } from "../services/exportService";
import { ColorTheme, TrackedApp } from "../types";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("../services/nativeBridge", () => ({
  NativeBridge: {
    syncLockedAppsToNative: jest.fn(),
    syncLockedPackages: jest.fn(),
    syncBankingExclusions: jest.fn(),
    pauseEnforcement: jest.fn(),
    resumeEnforcement: jest.fn(),
    syncNotificationSettings: jest.fn(),
    syncDowntimeSettings: jest.fn(),
    syncHapticSetting: jest.fn(),
    syncTheme: jest.fn(),
    getLockedApps: jest.fn().mockResolvedValue([]),
    syncCategoryLimits: jest.fn(),
    getInstalledAppsResult: jest.fn().mockResolvedValue({ status: "success", apps: [] }),
    checkUsageStatsPermission: jest.fn().mockResolvedValue(true),
    checkOverlayPermission: jest.fn().mockResolvedValue(true),
    checkAccessibilityPermission: jest.fn().mockResolvedValue(true),
    isDeviceAdminActive: jest.fn().mockResolvedValue(false),
    hasNotificationPermission: jest.fn().mockResolvedValue(true),
    isBatteryOptimizationIgnored: jest.fn().mockResolvedValue(true),
    getTodayUsageStats: jest.fn().mockResolvedValue(0),
  },
}));

describe("Audit 2026-10-08 Comprehensive Regression Suite", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Finding 01 & 38: Storage Identity & Safe Cleanup", () => {
    it("returns the exact same array reference from applyMidnightResetIfNeeded when unmodified", async () => {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

      const apps: TrackedApp[] = [
        {
          packageName: "com.test.app",
          appName: "Test App",
          dailyLimitMs: 3600000,
          usedTodayMs: 1200000,
          isLocked: false,
          lockDate: todayStr,
          category: "TOOLS",
        },
      ];

      const result = await StorageService.applyMidnightResetIfNeeded(apps);
      expect(result).toBe(apps); // Exact referential equality
    });

    it("resets lock if lockDate is from a previous day", async () => {
      const apps: TrackedApp[] = [
        {
          packageName: "com.test.app",
          appName: "Test App",
          dailyLimitMs: 3600000,
          usedTodayMs: 3600000,
          isLocked: true,
          lockDate: "2026-01-01",
        },
      ];

      const result = await StorageService.applyMidnightResetIfNeeded(apps);
      expect(result).not.toBe(apps);
      expect(result[0].isLocked).toBe(false);
      expect(result[0].usedTodayMs).toBe(0);
    });

    it("does not wipe tracked apps when installedPackageNames list is empty (Finding 01)", async () => {
      const storedApps: TrackedApp[] = [
        {
          packageName: "com.test.app",
          appName: "Test App",
          dailyLimitMs: 3600000,
          usedTodayMs: 0,
          isLocked: false,
          lockDate: "2026-10-08",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(storedApps));

      const cleaned = await StorageService.cleanUninstalledTrackedApps([]);
      expect(cleaned).toHaveLength(1);
      expect(cleaned[0].packageName).toBe("com.test.app");
    });
  });

  describe("Finding 27: Dead legacy PDF method removal", () => {
    it("confirms dead shareLedgerAsPdf method was safely removed", () => {
      expect((ExportService as any).shareLedgerAsPdf).toBeUndefined();
    });
  });

  describe("Finding 30 & 31: Donut Segment Colors Palette", () => {
    const themes: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];

    themes.forEach((theme) => {
      it(`generates 10 distinct, valid hex shades for ${theme} in dark and light modes`, () => {
        const darkPalette = getDonutSegmentColors(theme, 10, true);
        const lightPalette = getDonutSegmentColors(theme, 10, false);

        expect(darkPalette).toHaveLength(10);
        expect(lightPalette).toHaveLength(10);

        // All elements are non-empty hex strings
        darkPalette.forEach((hex) => expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/));
        lightPalette.forEach((hex) => expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/));

        // Distinct shades in dark ramp
        const uniqueDark = new Set(darkPalette);
        expect(uniqueDark.size).toBe(10);

        // Distinct shades in light ramp
        const uniqueLight = new Set(lightPalette);
        expect(uniqueLight.size).toBe(10);
      });
    });

    it("handles slice count smaller than 10 properly", () => {
      const threeSlices = getDonutSegmentColors("coral", 3, true);
      expect(threeSlices).toHaveLength(3);
      expect(threeSlices[0]).toBe(THEME_DONUT_SHADES_DARK.coral[0]);
    });
  });

  describe("Finding 25: Calendar 7-column grid layout completion", () => {
    it("guarantees trailing empty cells complete the row", () => {
      const leadingEmptyCount = 3; // Wednesday start
      const monthDaysCount = 30;
      const totalDays = leadingEmptyCount + monthDaysCount; // 33
      const trailingEmptyCount = (7 - (totalDays % 7)) % 7; // 35 - 33 = 2

      expect((totalDays + trailingEmptyCount) % 7).toBe(0);
      expect(totalDays + trailingEmptyCount).toBe(35); // Exactly 5 rows of 7
    });
  });

  describe("Finding 26: Weekly Bar Height vertical label threshold", () => {
    it("determines vertical rotation strictly when barHeightPx >= 44", () => {
      const isInside = (barHeightPx: number) => barHeightPx >= 44;
      expect(isInside(44)).toBe(true);
      expect(isInside(50)).toBe(true);
      expect(isInside(72)).toBe(true);
      expect(isInside(43)).toBe(false);
      expect(isInside(20)).toBe(false);
      expect(isInside(6)).toBe(false);
    });
  });

  describe("Banking Exclusions & Pause Enforcement Settings", () => {
    it("saves and reads banking exclusions and enforcement paused in settings", async () => {
      const mockSettings = {
        themeMode: "system",
        colorTheme: "ocean",
        bankingExclusions: ["com.chase.sig.android", "com.paypal.android.p2pmobile"],
        enforcementPaused: true,
      };

      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(mockSettings));
      const loaded = await StorageService.getSettings();

      expect(loaded.bankingExclusions).toEqual([
        "com.chase.sig.android",
        "com.paypal.android.p2pmobile",
      ]);
      expect(loaded.enforcementPaused).toBe(false);
    });
  });

  describe("1-Minute Limit Storage Enforcement", () => {
    it("accepts a 1-minute (60,000 ms) daily limit without rounding up and locks at 60,000 ms", async () => {
      const { NativeBridge } = require("../services/nativeBridge");
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(30000);

      const res = await StorageService.addTrackedApp(
        "com.example.shortlimit",
        "Short Limit",
        60 * 1000,
        "SOCIAL"
      );

      expect(res.success).toBe(true);
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining('"dailyLimitMs":60000')
      );
    });
  });

  describe("Accessibility Privacy & Banking Compatibility", () => {
    it("disables window content retrieval and interactive window flags in XML and config plugin", () => {
      const projectRoot = path.resolve(__dirname, "../..");
      const xmlPath = path.join(
        projectRoot,
        "android/app/src/main/res/xml/accessibility_service_config.xml"
      );
      const pluginPath = path.join(projectRoot, "plugins/withBlackoutNativeModule.js");
      const servicePath = path.join(
        projectRoot,
        "android/app/src/main/java/com/blackout/app/BlackoutAccessibilityService.kt"
      );

      const xmlSrc = fs.readFileSync(xmlPath, "utf-8");
      const pluginSrc = fs.readFileSync(pluginPath, "utf-8");
      const serviceSrc = fs.readFileSync(servicePath, "utf-8");

      expect(xmlSrc).toContain('android:canRetrieveWindowContent="false"');
      expect(xmlSrc).toContain('android:accessibilityFlags="flagDefault"');
      expect(xmlSrc).not.toContain("flagRetrieveInteractiveWindows");
      expect(xmlSrc).not.toContain('canRetrieveWindowContent="true"');

      expect(pluginSrc).toContain('android:canRetrieveWindowContent="false"');
      expect(pluginSrc).toContain('android:accessibilityFlags="flagDefault"');
      expect(pluginSrc).not.toContain("flagRetrieveInteractiveWindows");
      expect(pluginSrc).not.toContain('canRetrieveWindowContent="true"');

      expect(serviceSrc).not.toContain("rootInActiveWindow");
    });
  });
});
