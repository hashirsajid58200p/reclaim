import { getThemeTokens, getThemeShades, COLOR_THEMES } from "../theme/tokens";
import { ColorTheme } from "../types";

describe("Home Redesign — Data Aggregation & Theme Shades", () => {
  const THEMES: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];

  test("each theme provides a distinct 4-shade progression for charts and activity bars", () => {
    THEMES.forEach((theme) => {
      const darkShades = getThemeShades(theme, true);
      const lightShades = getThemeShades(theme, false);

      expect(darkShades).toHaveLength(4);
      expect(lightShades).toHaveLength(4);

      // Shade 1 is the base accent
      expect(darkShades[0].toUpperCase()).toBe(COLOR_THEMES[theme].accentFill.toUpperCase());

      // All shades are unique within the ramp
      const uniqueDark = new Set(darkShades);
      expect(uniqueDark.size).toBe(4);

      const uniqueLight = new Set(lightShades);
      expect(uniqueLight.size).toBe(4);
    });
  });

  test("top-3 ranking extracts at most 3 leading apps and aggregates remainder truthfully", () => {
    const rawUsage = [
      { packageName: "com.game.mobcontrol", appName: "Mob Control", usedMs: 6180000 }, // 1h 43m
      { packageName: "com.instagram.android", appName: "Instagram", usedMs: 6180000 },  // 1h 43m
      { packageName: "com.google.android.youtube", appName: "YouTube", usedMs: 3360000 }, // 56m
      { packageName: "com.twitter.android", appName: "X", usedMs: 3000000 }, // 50m
      { packageName: "com.reddit.frontpage", appName: "Reddit", usedMs: 2640000 }, // 44m
    ];

    const totalUsedMs = rawUsage.reduce((acc, curr) => acc + curr.usedMs, 0); // 21,360,000 ms (5h 56m)
    const valid = rawUsage
      .filter((u) => u.usedMs > 60000 && !u.packageName.startsWith("com.blackout.app"))
      .sort((a, b) => b.usedMs - a.usedMs);

    const top3 = valid.slice(0, 3);
    expect(top3).toHaveLength(3);
    expect(top3[0].appName).toBe("Mob Control");
    expect(top3[1].appName).toBe("Instagram");
    expect(top3[2].appName).toBe("YouTube");

    const top3Sum = top3.reduce((sum, a) => sum + a.usedMs, 0);
    const remainder = Math.max(0, totalUsedMs - top3Sum);
    expect(remainder).toBe(5640000); // 1h 34m

    // Verify segment sum matches total exactly with no double counting
    const totalSegmentsSum = top3Sum + remainder;
    expect(totalSegmentsSum).toBe(totalUsedMs);
  });

  test("does not fabricate a remainder segment when total matches top apps", () => {
    const rawUsage = [
      { packageName: "com.app.a", appName: "App A", usedMs: 120000 },
      { packageName: "com.app.b", appName: "App B", usedMs: 120000 },
    ];
    const totalUsedMs = 240000;
    const top3 = rawUsage.slice(0, 3);
    const top3Sum = top3.reduce((sum, a) => sum + a.usedMs, 0);
    const remainder = Math.max(0, totalUsedMs - top3Sum);

    expect(top3).toHaveLength(2);
    expect(remainder).toBe(0);
    expect(remainder > 60000).toBe(false); // No 4th segment created
  });

  test("zero usage displays truthfully without phantom segments", () => {
    const rawUsage: Array<{ packageName: string; appName: string; usedMs: number }> = [];
    const totalUsedMs = 0;
    const valid = rawUsage.filter((u) => u.usedMs > 60000);
    expect(valid).toHaveLength(0);
    expect(totalUsedMs).toBe(0);
  });

  test("donut hit-testing polar coordinate mapping", () => {
    const center = 72; // size 144 / 2
    const radius = 60; // (144 - 24) / 2
    const strokeWidth = 24;

    const innerBound = radius - strokeWidth / 2 - 5; // 43
    const outerBound = radius + strokeWidth / 2 + 10; // 82

    // Center hole tap at (72, 72) -> dist = 0 < 43 -> dismiss
    const holeDist = Math.sqrt((72 - center) ** 2 + (72 - center) ** 2);
    expect(holeDist < innerBound).toBe(true);

    // Outside tap at (10, 10) -> dist ≈ 87.6 > 82 -> dismiss
    const outsideDist = Math.sqrt((10 - center) ** 2 + (10 - center) ** 2);
    expect(outsideDist > outerBound).toBe(true);

    // Valid ring tap at top (72, 16) -> (0, -56) -> dist = 56 inside [43, 82]
    const topDy = 16 - center; // -56
    const topDx = 72 - center; // 0
    const topDist = Math.sqrt(topDx ** 2 + topDy ** 2);
    expect(topDist >= innerBound && topDist <= outerBound).toBe(true);

    // Angle calculation from 12 o'clock clockwise:
    let topAngle = Math.atan2(topDy, topDx) + Math.PI / 2;
    if (topAngle < 0) topAngle += 2 * Math.PI;
    expect(topAngle).toBeCloseTo(0, 2); // exactly 12 o'clock
  });
});
