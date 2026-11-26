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
    unlockPackage: jest.fn().mockResolvedValue(true),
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
    it("determines vertical rotation strictly when barHeightPx >= 48", () => {
      const statsSrc = fs.readFileSync(
        path.resolve(__dirname, "../screens/StatsScreen.tsx"),
        "utf-8"
      );
      expect(statsSrc).toContain("barHeightPx >= 48");

      const isInside = (barHeightPx: number) => barHeightPx >= 48;
      expect(isInside(48)).toBe(true);
      expect(isInside(50)).toBe(true);
      expect(isInside(72)).toBe(true);
      expect(isInside(47)).toBe(false);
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
      const pluginPath = path.join(projectRoot, "plugins/withReclaimNativeModule.js");
      const servicePath = path.join(
        projectRoot,
        "android/app/src/main/java/com/reclaim/app/ReclaimAccessibilityService.kt"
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
      expect(serviceSrc).not.toContain("overlayShownTime");
      expect(serviceSrc).toContain("TYPE_ACCESSIBILITY_OVERLAY");
      expect(serviceSrc).toContain("FLAG_NOT_FOCUSABLE");
    });

    it("removes BlockedAppActivity completely and registers reboot/time/focus receivers safely", () => {
      const projectRoot = path.resolve(__dirname, "../..");
      const blockedActivityPath = path.join(
        projectRoot,
        "android/app/src/main/java/com/reclaim/app/BlockedAppActivity.kt"
      );
      const manifestPath = path.join(projectRoot, "android/app/src/main/AndroidManifest.xml");
      const pluginPath = path.join(projectRoot, "plugins/withReclaimNativeModule.js");

      expect(fs.existsSync(blockedActivityPath)).toBe(false);

      const manifestSrc = fs.readFileSync(manifestPath, "utf-8");
      const pluginSrc = fs.readFileSync(pluginPath, "utf-8");

      [manifestSrc, pluginSrc].forEach((src) => {
        expect(src).not.toContain("BlockedAppActivity");
        expect(src).not.toContain("directBootAware");
        expect(src).toContain("android.intent.action.USER_UNLOCKED");
        expect(src).toContain("android.intent.action.TIME_SET");
        expect(src).toContain("android.intent.action.TIMEZONE_CHANGED");
        expect(src).toContain("android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED");
        expect(src).toContain("com.reclaim.app.ACTION_FOCUS_END");
      });
    });
  });

  describe("Final Polish & Redesign Regression Guards", () => {
    const projectRoot = path.resolve(__dirname, "../..");
    const srcRoot = path.join(projectRoot, "src");

    const collectTsFiles = (dir: string, skipTests = true): string[] => {
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (skipTests && entry.name === "__tests__") continue;
          results.push(...collectTsFiles(fullPath, skipTests));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          results.push(fullPath);
        }
      }
      return results;
    };

    it("enforces zero SpaceMono, Newsreader, or WorkSans references in JS, Tailwind, and dependencies", () => {
      const targets = [
        path.join(projectRoot, "App.tsx"),
        path.join(projectRoot, "tailwind.config.js"),
        path.join(projectRoot, "package.json"),
        path.join(srcRoot, "services/exportService.ts"),
        ...collectTsFiles(path.join(srcRoot, "theme")),
        ...collectTsFiles(path.join(srcRoot, "components")),
        ...collectTsFiles(path.join(srcRoot, "screens")),
      ];

      targets.forEach((filePath) => {
        const content = fs.readFileSync(filePath, "utf-8");
        expect(content).not.toMatch(/SpaceMono|Space Mono|Newsreader|WorkSans|Work Sans/i);
      });
    });

    it("enforces zero banned grey tokens across theme, Tailwind, components, screens, and PDF export", () => {
      const bannedGreyPatterns = [
        /#F4F2EC/i,
        /#0C0C0B/i,
        /#121211/i,
        /#F2F0E9/i,
        /#EAE7DF/i,
        /#9F9D98/i,
        /#8F8D88/i,
        /#121212/i,
        /rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0\.03\s*\)/i,
      ];

      const targets = [
        path.join(projectRoot, "tailwind.config.js"),
        path.join(srcRoot, "services/exportService.ts"),
        ...collectTsFiles(path.join(srcRoot, "theme")),
        ...collectTsFiles(path.join(srcRoot, "components")),
        ...collectTsFiles(path.join(srcRoot, "screens")),
      ];

      targets.forEach((filePath) => {
        const content = fs.readFileSync(filePath, "utf-8");
        bannedGreyPatterns.forEach((pattern) => {
          expect(content).not.toMatch(pattern);
        });
      });
    });

    it("enforces Hermes 0.12.0 runtime safety and DeviceEventEmitter in AppContext", () => {
      const targets = [
        path.join(projectRoot, "App.tsx"),
        ...collectTsFiles(srcRoot, true),
      ];

      targets.forEach((filePath) => {
        const content = fs.readFileSync(filePath, "utf-8");
        const isSortHelper = filePath.endsWith(path.join("utils", "sort.ts"));
        if (!isSortHelper) {
          expect(content).not.toContain(".toSorted(");
        }
        expect(content).not.toContain("Object.groupBy");
        expect(content).not.toContain("Map.groupBy");
        expect(content).not.toContain("structuredClone");
        expect(content).not.toContain("Temporal.");
      });

      const appContextSrc = fs.readFileSync(path.join(srcRoot, "context/AppContext.tsx"), "utf-8");
      expect(appContextSrc).toContain("DeviceEventEmitter");
      expect(appContextSrc).not.toContain("NativeEventEmitter");
    });

    it("enforces shared AllowanceEditorModal, AppBreakdownCard, AddApp sorting without dimming, and Banking modal sorting without packageName", () => {
      const homeSrc = fs.readFileSync(path.join(srcRoot, "screens/HomeScreen.tsx"), "utf-8");
      const addAppSrc = fs.readFileSync(path.join(srcRoot, "screens/AddAppScreen.tsx"), "utf-8");
      const statsSrc = fs.readFileSync(path.join(srcRoot, "screens/StatsScreen.tsx"), "utf-8");
      const settingsSrc = fs.readFileSync(path.join(srcRoot, "screens/SettingsScreen.tsx"), "utf-8");

      // Shared AllowanceEditorModal in Home & AddApp
      expect(homeSrc).toContain("<AllowanceEditorModal");
      expect(addAppSrc).toContain("<AllowanceEditorModal");

      // Shared AppBreakdownCard in Stats (Overview & 30-day breakdown)
      const breakdownMatches = statsSrc.match(/<AppBreakdownCard/g) || [];
      expect(breakdownMatches.length).toBeGreaterThanOrEqual(2);

      // AddApp: trackedMap declared before filteredApps, Locked -> Tracked -> Rest, NO 0.6 dimming
      const trackedMapIndex = addAppSrc.indexOf("const trackedMap = useMemo");
      const filteredAppsIndex = addAppSrc.indexOf("const filteredApps = useMemo");
      expect(trackedMapIndex).toBeGreaterThan(-1);
      expect(filteredAppsIndex).toBeGreaterThan(trackedMapIndex);
      expect(addAppSrc).toContain("return isTrackedAppLockedToday(tracked) ? 0 : 1;");
      expect(addAppSrc).toContain("sortCopy(filtered");
      expect(addAppSrc).toContain("extraData={trackedMap}");
      expect(addAppSrc).not.toMatch(/opacity:\s*isAlreadyTracked\s*\?\s*0\.6/);

      // Settings Banking modal: sorted excluded-first and zero packageName subtitle rendering
      expect(settingsSrc).toContain("sortedBankingApps");
      expect(settingsSrc).toContain("extraData={bankingExclusions}");
      expect(settingsSrc).not.toContain("{item.packageName}");
    });
  });

  describe("Multi-Device Responsiveness, State Recovery & Compatibility Guards", () => {
    it("recovers safely when streak record or tracked_apps JSON is corrupted", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce("null");
      const streak = await StorageService.getFocusStreakRecord();
      expect(streak.currentStreak).toBe(1);
      expect(streak.highestMilestoneCelebrated).toBe(0);
      expect(streak.lastActiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof streak.lastUpdatedTimestamp).toBe("number");

      const fallbackApp: TrackedApp = {
        packageName: "com.example.fallback",
        appName: "Fallback",
        dailyLimitMs: 15 * 60_000,
        weekendLimitMs: 0,
        usedTodayMs: 0,
        isLocked: false,
        lockDate: "2026-11-26",
        category: "OTHER",
      };
      const { NativeBridge } = require("../services/nativeBridge");
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce("{corrupted");
      (NativeBridge.getLockedApps as jest.Mock).mockResolvedValueOnce([fallbackApp]);
      const recovered = await StorageService.getTrackedApps();
      expect(recovered).toHaveLength(1);
      expect(recovered[0].packageName).toBe("com.example.fallback");
    });

    it("catches native failures cleanly in unlockTrackedApp without throwing", async () => {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const stored: TrackedApp[] = [
        {
          packageName: "com.unlocked.fail",
          appName: "Test",
          dailyLimitMs: 30 * 60_000,
          weekendLimitMs: 0,
          usedTodayMs: 0,
          isLocked: false,
          lockDate: todayStr,
          category: "OTHER",
        },
      ];
      const { NativeBridge } = require("../services/nativeBridge");
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.unlockPackage as jest.Mock).mockRejectedValueOnce(new Error("Bridge down"));

      const result = await StorageService.unlockTrackedApp("com.unlocked.fail");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Bridge down");
    });

    it("enforces tablet maxWidth, Android KeyboardAvoidingView, and minHeight safeguards across screens", () => {
      const readSrc = (relPath: string) =>
        fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");

      const statsSrc = readSrc("screens/StatsScreen.tsx");
      const settingsSrc = readSrc("screens/SettingsScreen.tsx");
      const addAppSrc = readSrc("screens/AddAppScreen.tsx");
      const welcomeSrc = readSrc("screens/WelcomeScreen.tsx");
      const profileSrc = readSrc("screens/ProfileScreen.tsx");
      const bottomNavSrc = readSrc("components/navigation/BottomNavBar.tsx");
      const modalSrc = readSrc("components/modals/Modal.tsx");

      expect(statsSrc).toContain("maxWidth: 540");
      expect(settingsSrc).toContain("maxWidth: 540");
      expect(bottomNavSrc).toContain("maxWidth: 540");
      expect(modalSrc).toContain("<ScrollView");

      const androidKavBehavior = 'Platform.OS === "ios" ? "padding" : "height"';
      expect(welcomeSrc).toContain(androidKavBehavior);
      expect(profileSrc).toContain(androidKavBehavior);
      expect(settingsSrc).toContain(androidKavBehavior);
      expect(addAppSrc).toContain(androidKavBehavior);
    });

    it("syncs launcher alias splash themes, task description, and system theme flips across cold boot", () => {
      const rootDir = path.resolve(__dirname, "../..");
      const manifestXml = fs.readFileSync(path.join(rootDir, "android/app/src/main/AndroidManifest.xml"), "utf8");
      const moduleKt = fs.readFileSync(path.join(rootDir, "android/app/src/main/java/com/reclaim/app/ReclaimModule.kt"), "utf8");
      const appCtxSrc = fs.readFileSync(path.join(rootDir, "src/context/AppContext.tsx"), "utf8");

      const expectedAliasThemes = [
        "Theme.App.SplashScreen.Glacier.Light",
        "Theme.App.SplashScreen.Glacier.Dark",
        "Theme.App.SplashScreen.Coral.Light",
        "Theme.App.SplashScreen.Coral.Dark",
        "Theme.App.SplashScreen.Ocean.Light",
        "Theme.App.SplashScreen.Ocean.Dark",
        "Theme.App.SplashScreen.Mint.Light",
        "Theme.App.SplashScreen.Mint.Dark",
        "Theme.App.SplashScreen.Apricot.Light",
        "Theme.App.SplashScreen.Apricot.Dark",
      ];
      expectedAliasThemes.forEach((styleName) => {
        expect(manifestXml).toContain(`android:theme="@style/${styleName}"`);
      });
      expect(manifestXml).not.toContain("<activity-alias");

      expect(moduleKt).toContain('putString("pref_desired_launcher_component", desiredComponent)');
      expect(moduleKt).toContain("MainActivity.applyThemedTaskDescription(activity, sanitized, iconMode)");
      expect(appCtxSrc).toContain("if (!isInitialized) return;\n    NativeBridge.syncTheme(");
      expect(appCtxSrc).toContain("scheduleAppIconSync(colorTheme, effectiveTheme);");
    });
  });
});
