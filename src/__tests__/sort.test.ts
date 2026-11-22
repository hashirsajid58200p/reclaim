import { sortCopy } from "../utils/sort";
import { InstalledAppInfo, TrackedApp } from "../types";

describe("Hermes-Safe sortCopy & Screen Sorting Rules", () => {
  test("returns a sorted copy without mutating the source array", () => {
    const input = [30, 10, 20];
    const sorted = sortCopy(input, (a, b) => a - b);

    expect(sorted).toEqual([10, 20, 30]);
    expect(sorted).not.toBe(input);
    expect(input).toEqual([30, 10, 20]);
  });

  test("falls back safely when Array.prototype.toSorted is unavailable (Hermes 0.12.0)", () => {
    const proto = Array.prototype as unknown as { toSorted?: unknown };
    const originalToSorted = proto.toSorted;
    proto.toSorted = undefined;

    try {
      const input = ["YouTube", "Alpha", "Instagram"];
      const sorted = sortCopy(input, (a, b) => a.localeCompare(b));

      expect(sorted).toEqual(["Alpha", "Instagram", "YouTube"]);
      expect(input).toEqual(["YouTube", "Alpha", "Instagram"]);
    } finally {
      proto.toSorted = originalToSorted;
    }
  });

  test("orders AddApp list as Locked (0) -> Tracked (1) -> Remaining (2) with usage/alpha tiebreakers", () => {
    const installed: InstalledAppInfo[] = [
      { packageName: "com.beta.rest", appName: "Beta", usedTodayMs: 90 * 60000 },
      { packageName: "com.alpha.tracked", appName: "Alpha", usedTodayMs: 15 * 60000 },
      { packageName: "com.gamma.locked", appName: "Gamma", usedTodayMs: 30 * 60000 },
      { packageName: "com.delta.rest", appName: "Delta", usedTodayMs: 10 * 60000 },
      { packageName: "com.aardvark.locked", appName: "Aardvark", usedTodayMs: 5 * 60000 },
    ];

    const trackedMap = new Map<string, Pick<TrackedApp, "packageName" | "isLocked">>([
      ["com.alpha.tracked", { packageName: "com.alpha.tracked", isLocked: false }],
      ["com.gamma.locked", { packageName: "com.gamma.locked", isLocked: true }],
      ["com.aardvark.locked", { packageName: "com.aardvark.locked", isLocked: true }],
    ]);

    const getTier = (pkg: string): number => {
      const tracked = trackedMap.get(pkg);
      if (!tracked) return 2;
      return tracked.isLocked ? 0 : 1;
    };

    const byUsage = sortCopy(installed, (a, b) => {
      const tierDiff = getTier(a.packageName) - getTier(b.packageName);
      if (tierDiff !== 0) return tierDiff;
      const usageDiff = (b.usedTodayMs || 0) - (a.usedTodayMs || 0);
      if (usageDiff !== 0) return usageDiff;
      return a.appName.localeCompare(b.appName);
    });

    expect(byUsage.map((a) => a.packageName)).toEqual([
      "com.gamma.locked",     // Tier 0 (Locked), 30m
      "com.aardvark.locked",  // Tier 0 (Locked), 5m
      "com.alpha.tracked",    // Tier 1 (Tracked), 15m
      "com.beta.rest",        // Tier 2 (Remaining), 90m
      "com.delta.rest",       // Tier 2 (Remaining), 10m
    ]);

    const byAlpha = sortCopy(installed, (a, b) => {
      const tierDiff = getTier(a.packageName) - getTier(b.packageName);
      if (tierDiff !== 0) return tierDiff;
      return a.appName.localeCompare(b.appName);
    });

    expect(byAlpha.map((a) => a.packageName)).toEqual([
      "com.aardvark.locked",
      "com.gamma.locked",
      "com.alpha.tracked",
      "com.beta.rest",
      "com.delta.rest",
    ]);
  });
});
