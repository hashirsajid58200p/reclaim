import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  StorageService,
  inferAppCategory,
  getTodayDateString,
  MIN_DISPLAYED_APP_USAGE_MS,
} from "../services/storage";
import { NativeBridge } from "../services/nativeBridge";
import { TrackedApp } from "../types";

jest.mock("../services/nativeBridge", () => ({
  NativeBridge: {
    getLockedApps: jest.fn().mockResolvedValue([]),
    getTodayUsageStats: jest.fn().mockResolvedValue(0),
    syncLockedAppsToNative: jest.fn(),
    syncLockedPackages: jest.fn(),
    unlockPackage: jest.fn().mockResolvedValue(true),
    syncNotificationSettings: jest.fn(),
    syncDowntimeSettings: jest.fn(),
    syncHapticSetting: jest.fn(),
    syncBankingExclusions: jest.fn(),
    syncCategoryLimits: jest.fn(),
    getDetectedBankingPackages: jest.fn().mockResolvedValue([]),
  },
}));

describe("StorageService & Category Parity (Phase 2)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (NativeBridge.getLockedApps as jest.Mock).mockResolvedValue([]);
    (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValue(0);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it("exports MIN_DISPLAYED_APP_USAGE_MS === 60_000", () => {
    expect(MIN_DISPLAYED_APP_USAGE_MS).toBe(60_000);
  });

  describe("inferAppCategory Kotlin parity", () => {
    it("matches Kotlin exact packages and prefixes accurately", () => {
      expect(inferAppCategory("com.sec.android.app.sbrowser")).toBe("BROWSERS");
      expect(inferAppCategory("com.microsoft.emmx")).toBe("BROWSERS");
      expect(inferAppCategory("com.microsoft.edge")).toBe("BROWSERS");
      expect(inferAppCategory("com.example.edge.canary")).toBe("BROWSERS");
      expect(inferAppCategory("com.dts.freefire")).toBe("GAMES");
      expect(inferAppCategory("com.riotgames.league.wildrift")).toBe("GAMES");
      expect(inferAppCategory("com.mobile.legends")).toBe("GAMES");
      expect(inferAppCategory("com.tinder")).toBe("SOCIAL");
      expect(inferAppCategory("com.bumble.app")).toBe("SOCIAL");
      expect(inferAppCategory("com.jiocinema.app")).toBe("MEDIA");
      expect(inferAppCategory("com.amazon.kindle")).toBe("MEDIA");
    });

    it("does NOT false-positive on substrings containing 'edge'", () => {
      expect(inferAppCategory("com.example.knowledge")).toBe("TOOLS");
      expect(inferAppCategory("com.example.pledge")).toBe("TOOLS");
    });
  });

  describe("getTrackedApps", () => {
    it("merges native locks and higher native usage for today", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 10 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getLockedApps as jest.Mock).mockResolvedValueOnce([
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 30 * 60_000,
          isLocked: true,
          lockDate: today,
          lockExpirationTimestamp: Date.now() + 3600_000,
        },
      ]);

      const apps = await StorageService.getTrackedApps();
      expect(apps).toHaveLength(1);
      expect(apps[0].isLocked).toBe(true);
      expect(apps[0].usedTodayMs).toBe(30 * 60_000);
      expect(AsyncStorage.setItem).toHaveBeenCalled();
    });

    it("resets stale yesterday locks on midnight rollover", async () => {
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 30 * 60_000,
          isLocked: true,
          lockDate: "2020-01-01",
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));

      const apps = await StorageService.getTrackedApps();
      expect(apps[0].isLocked).toBe(false);
      expect(apps[0].usedTodayMs).toBe(0);
      expect(apps[0].lockDate).toBe(getTodayDateString());
    });
  });

  describe("addTrackedApp", () => {
    it("returns PERMISSION_DENIED and does not mutate AsyncStorage when getTodayUsageStats rejects", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockRejectedValueOnce(
        new Error("Usage access is not enabled")
      );

      const res = await StorageService.addTrackedApp(
        "com.instagram.android",
        "Instagram",
        30 * 60_000
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe("PERMISSION_DENIED");
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it("skips getTodayUsageStats for custom.* packages and returns success", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));

      const res = await StorageService.addTrackedApp("custom.focus", "Custom", 15 * 60_000);

      expect(res.success).toBe(true);
      expect(NativeBridge.getTodayUsageStats).not.toHaveBeenCalled();
      expect(NativeBridge.syncLockedAppsToNative).toHaveBeenCalledTimes(1);
      expect(NativeBridge.syncLockedPackages).not.toHaveBeenCalled();
    });

    it("immediately locks when initialUsage >= dailyLimitMs", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(30 * 60_000);

      const res = await StorageService.addTrackedApp(
        "com.instagram.android",
        "Instagram",
        30 * 60_000
      );

      expect(res.success).toBe(true);
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining('"isLocked":true')
      );
      expect(NativeBridge.syncLockedPackages).not.toHaveBeenCalled();
    });

    it("returns STORAGE_ERROR instead of rejecting when AsyncStorage.getItem rejects", async () => {
      (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error("Disk full"));

      const res = await StorageService.addTrackedApp(
        "com.instagram.android",
        "Instagram",
        30 * 60_000
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe("STORAGE_ERROR");
    });
  });

  describe("updateTrackedAppAllowance", () => {
    it("returns PERMISSION_DENIED when getTodayUsageStats rejects", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 5 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockRejectedValueOnce(
        new Error("Usage access is not enabled")
      );

      const res = await StorageService.updateTrackedAppAllowance(
        "com.instagram.android",
        45 * 60_000
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe("PERMISSION_DENIED");
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it("returns LOCKED when app is already exhausted natively", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 10 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(31 * 60_000);

      const res = await StorageService.updateTrackedAppAllowance(
        "com.instagram.android",
        60 * 60_000
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe("LOCKED");
    });

    it("returns NOT_FOUND when app is not tracked", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));

      const res = await StorageService.updateTrackedAppAllowance("com.missing.app", 30 * 60_000);

      expect(res.success).toBe(false);
      expect(res.code).toBe("NOT_FOUND");
    });

    it("resets weekendLimitMs to 0 when saving via single-limit editor", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          weekendLimitMs: 90 * 60_000,
          usedTodayMs: 5 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(5 * 60_000);

      const res = await StorageService.updateTrackedAppAllowance(
        "com.instagram.android",
        45 * 60_000,
        "everyday"
      );

      expect(res.success).toBe(true);
      const savedPayload = JSON.parse(
        (AsyncStorage.setItem as jest.Mock).mock.calls[0][1]
      ) as TrackedApp[];
      expect(savedPayload[0].dailyLimitMs).toBe(45 * 60_000);
      expect(savedPayload[0].weekendLimitMs).toBe(0);
    });
  });

  describe("removeTrackedApp", () => {
    it("returns PERMISSION_DENIED when getTodayUsageStats rejects", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 5 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockRejectedValueOnce(
        new Error("Usage access is not enabled")
      );

      const res = await StorageService.removeTrackedApp("com.instagram.android");

      expect(res.success).toBe(false);
      expect(res.code).toBe("PERMISSION_DENIED");
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it("returns LOCKED when app is locked or live usage reached limit", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 10 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(30 * 60_000);

      const res = await StorageService.removeTrackedApp("com.instagram.android");

      expect(res.success).toBe(false);
      expect(res.code).toBe("LOCKED");
    });

    it("returns NOT_FOUND when package is not tracked", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));

      const res = await StorageService.removeTrackedApp("com.missing.app");

      expect(res.success).toBe(false);
      expect(res.code).toBe("NOT_FOUND");
    });

    it("removes unlocked app cleanly without calling redundant syncLockedPackages", async () => {
      const today = getTodayDateString();
      const stored: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 30 * 60_000,
          usedTodayMs: 5 * 60_000,
          isLocked: false,
          lockDate: today,
          category: "SOCIAL",
        },
      ];
      (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(stored));
      (NativeBridge.getTodayUsageStats as jest.Mock).mockResolvedValueOnce(5 * 60_000);

      const res = await StorageService.removeTrackedApp("com.instagram.android");

      expect(res.success).toBe(true);
      expect(NativeBridge.syncLockedAppsToNative).toHaveBeenCalledWith("[]");
      expect(NativeBridge.syncLockedPackages).not.toHaveBeenCalled();
    });
  });
});
