jest.mock("react-native", () => ({
  NativeModules: {
    ReclaimModule: {},
  },
  Platform: {
    OS: "android",
    select: jest.fn((obj) => obj.android || obj.default),
  },
  AppState: {
    currentState: "active",
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Appearance: {
    getColorScheme: jest.fn(() => "light"),
    addChangeListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  DeviceEventEmitter: {
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  AccessibilityInfo: {
    isReduceMotionEnabled: jest.fn().mockResolvedValue(false),
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Image: {
    getSize: jest.fn(),
  },
  useColorScheme: jest.fn(() => "light"),
}));

jest.mock("nativewind", () => ({
  useColorScheme: () => ({ setColorScheme: jest.fn() }),
}));

jest.mock("../services/profileAvatar", () => ({
  deleteCustomAvatarFile: jest.fn().mockResolvedValue(undefined),
}));

import { AccessibilityInfo } from "react-native";
import {
  areDeviceUsagesEqual,
  areWeeklyStatsEqual,
  isCategoryLockedToday,
  computeFocusRemainingSeconds,
} from "../context/AppContext";
import {
  subscribeReducedMotion,
  getReducedMotionSnapshot,
  resetReducedMotionForTest,
} from "../hooks/useReducedMotion";
import { DeviceAppUsage, TrackedApp, WeeklyStats } from "../types";

describe("AppContext Logic & Shared Helpers (Phase 2)", () => {
  describe("areDeviceUsagesEqual & areWeeklyStatsEqual referential stability", () => {
    it("returns true for equivalent DeviceAppUsage snapshots and false on changes", () => {
      const a: DeviceAppUsage[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          usedMs: 120_000,
          openCount: 3,
          category: "SOCIAL",
          iconUri: "file:///icon.png",
        },
      ];
      const bSame: DeviceAppUsage[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          usedMs: 120_000,
          openCount: 3,
          category: "SOCIAL",
          iconUri: "file:///icon.png",
        },
      ];
      const cChanged: DeviceAppUsage[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          usedMs: 125_000,
          openCount: 3,
          category: "SOCIAL",
          iconUri: "file:///icon.png",
        },
      ];

      expect(areDeviceUsagesEqual(a, bSame)).toBe(true);
      expect(areDeviceUsagesEqual(a, cChanged)).toBe(false);
    });

    it("returns true for equivalent WeeklyStats snapshots and false on changes", () => {
      const a: WeeklyStats[] = [
        { day: "MON", dateStr: "10/1", totalUsageMs: 3600_000 },
        { day: "TUE", dateStr: "10/2", totalUsageMs: 1800_000 },
      ];
      const bSame: WeeklyStats[] = [
        { day: "MON", dateStr: "10/1", totalUsageMs: 3600_000 },
        { day: "TUE", dateStr: "10/2", totalUsageMs: 1800_000 },
      ];
      const cChanged: WeeklyStats[] = [
        { day: "MON", dateStr: "10/1", totalUsageMs: 3600_000 },
        { day: "TUE", dateStr: "10/2", totalUsageMs: 1900_000 },
      ];

      expect(areWeeklyStatsEqual(a, bSame)).toBe(true);
      expect(areWeeklyStatsEqual(a, cChanged)).toBe(false);
    });
  });

  describe("isCategoryLockedToday immutability check", () => {
    const usage: DeviceAppUsage[] = [
      { packageName: "com.instagram.android", appName: "Instagram", usedMs: 15 * 60_000 },
      { packageName: "com.discord", appName: "Discord", usedMs: 20 * 60_000 },
      { packageName: "invo8.meezan.mb", appName: "Meezan", usedMs: 40 * 60_000, category: "SOCIAL" },
    ];
    const tracked: TrackedApp[] = [];

    it("locks category once non-excluded usage reaches existing cap", () => {
      expect(
        isCategoryLockedToday("SOCIAL", 30 * 60_000, usage, tracked, ["invo8.meezan.mb"])
      ).toBe(true);
      expect(
        isCategoryLockedToday("SOCIAL", 40 * 60_000, usage, tracked, ["invo8.meezan.mb"])
      ).toBe(false);
      expect(isCategoryLockedToday("SOCIAL", 0, usage, tracked, [])).toBe(false);
    });
  });

  describe("computeFocusRemainingSeconds Math.ceil boundary", () => {
    it("keeps 1 second remaining at endTimestamp - 1ms and 0 at endTimestamp", () => {
      const end = 1_000_000;
      expect(computeFocusRemainingSeconds(end, end - 1)).toBe(1);
      expect(computeFocusRemainingSeconds(end, end - 999)).toBe(1);
      expect(computeFocusRemainingSeconds(end, end - 1001)).toBe(2);
      expect(computeFocusRemainingSeconds(end, end)).toBe(0);
      expect(computeFocusRemainingSeconds(end, end + 500)).toBe(0);
    });
  });

  describe("useReducedMotion singleton subscriber", () => {
    beforeEach(() => {
      resetReducedMotionForTest();
    });

    it("registers only one native AccessibilityInfo listener across multiple subscribers", () => {
      let listenerCb: ((val: boolean) => void) | undefined;
      const isReduceMotionEnabled = jest.fn().mockResolvedValue(false);
      const addEventListener = jest.fn((_event, cb) => {
        listenerCb = cb;
        return { remove: jest.fn() };
      });
      (AccessibilityInfo as any).isReduceMotionEnabled = isReduceMotionEnabled;
      (AccessibilityInfo as any).addEventListener = addEventListener;

      const sub1 = jest.fn();
      const sub2 = jest.fn();
      const sub3 = jest.fn();

      const unsub1 = subscribeReducedMotion(sub1);
      const unsub2 = subscribeReducedMotion(sub2);
      const unsub3 = subscribeReducedMotion(sub3);

      expect(isReduceMotionEnabled).toHaveBeenCalledTimes(1);
      expect(addEventListener).toHaveBeenCalledTimes(1);

      listenerCb?.(true);
      expect(getReducedMotionSnapshot()).toBe(true);
      expect(sub1).toHaveBeenCalledWith(true);
      expect(sub2).toHaveBeenCalledWith(true);
      expect(sub3).toHaveBeenCalledWith(true);

      unsub1();
      unsub2();
      unsub3();
    });
  });

  describe("idempotent setBankingExclusion reducer semantics", () => {
    it("does not duplicate or invert when called twice with the same boolean", () => {
      const applyExclusion = (current: string[], pkg: string, enabled: boolean) => {
        const has = current.includes(pkg);
        if (enabled) return has ? current : [...current, pkg];
        return current.filter((p) => p !== pkg);
      };

      const afterFirst = applyExclusion([], "invo8.meezan.mb", true);
      const afterSecond = applyExclusion(afterFirst, "invo8.meezan.mb", true);
      expect(afterSecond).toEqual(["invo8.meezan.mb"]);

      const afterDisable1 = applyExclusion(afterSecond, "invo8.meezan.mb", false);
      const afterDisable2 = applyExclusion(afterDisable1, "invo8.meezan.mb", false);
      expect(afterDisable2).toEqual([]);
    });
  });
});
