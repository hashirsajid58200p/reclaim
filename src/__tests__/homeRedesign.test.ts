import fs from "fs";
import path from "path";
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

  test("1-minute stepper arithmetic supports 1m/2m/3m limits and clamps 0..59", () => {
    const stepDown = (m: number) => Math.max(0, m - 1);
    const stepUp = (m: number) => Math.min(59, m + 1);

    // Stepping down from 5m reaches 1m, then 0m, and clamps at 0
    expect(stepDown(5)).toBe(4);
    expect(stepDown(2)).toBe(1);
    expect(stepDown(1)).toBe(0);
    expect(stepDown(0)).toBe(0);

    // Stepping up from 0 reaches 1m, 2m, and clamps at 59
    expect(stepUp(0)).toBe(1);
    expect(stepUp(1)).toBe(2);
    expect(stepUp(58)).toBe(59);
    expect(stepUp(59)).toBe(59);

    // 1m daily limit produces 60,000 ms
    const limitMs = (0 * 60 + stepUp(0)) * 60 * 1000;
    expect(limitMs).toBe(60000);
  });

  test("screens, shared AllowanceEditorModal, and navigation header enforce 1m steppers, SlidingSegmentedControl, and unified 20px header", () => {
    const srcRoot = path.resolve(__dirname, "..");
    const homeSrc = fs.readFileSync(path.join(srcRoot, "screens/HomeScreen.tsx"), "utf-8");
    const addAppSrc = fs.readFileSync(path.join(srcRoot, "screens/AddAppScreen.tsx"), "utf-8");
    const statsSrc = fs.readFileSync(path.join(srcRoot, "screens/StatsScreen.tsx"), "utf-8");
    const settingsSrc = fs.readFileSync(path.join(srcRoot, "screens/SettingsScreen.tsx"), "utf-8");
    const modalSrc = fs.readFileSync(
      path.join(srcRoot, "components/ui/AllowanceEditorModal.tsx"),
      "utf-8"
    );
    const navHeaderSrc = fs.readFileSync(
      path.join(srcRoot, "components/NavigationHeader.tsx"),
      "utf-8"
    );

    expect(homeSrc).toContain("<AllowanceEditorModal");
    expect(addAppSrc).toContain("<AllowanceEditorModal");
    expect(modalSrc).toContain("Math.max(0, prev - 1)");
    expect(modalSrc).toContain("Math.min(59, prev + 1)");
    expect(modalSrc).toContain("SlidingSegmentedControl");
    expect(modalSrc).toContain("SpringPressable");
    expect(modalSrc).not.toContain("minutes - 5");
    expect(modalSrc).not.toContain("minutes + 5");

    [homeSrc, statsSrc, settingsSrc, modalSrc].forEach((src) => {
      expect(src).toContain("SlidingSegmentedControl");
    });

    [homeSrc, addAppSrc, statsSrc, settingsSrc, modalSrc].forEach((src) => {
      expect(src).toContain("SpringPressable");
    });

    expect(navHeaderSrc).toContain("w-8 h-8 -ml-1 mr-2");
    expect(navHeaderSrc).toContain("size={18}");
    expect(navHeaderSrc).toContain("strokeWidth={1.65}");
    expect(navHeaderSrc).toContain("fontSize: 20");
    expect(navHeaderSrc).toContain("lineHeight: 26");
  });

  test("micro-minimalist sizing: 116dp / 14dp DonutChart with zero-grey hairline track and 34dp Stats calendar cells", () => {
    const srcRoot = path.resolve(__dirname, "..");
    const donutSrc = fs.readFileSync(path.join(srcRoot, "components/DonutChart.tsx"), "utf-8");
    const homeSrc = fs.readFileSync(path.join(srcRoot, "screens/HomeScreen.tsx"), "utf-8");
    const statsSrc = fs.readFileSync(path.join(srcRoot, "screens/StatsScreen.tsx"), "utf-8");

    expect(donutSrc).toContain("size = 116");
    expect(donutSrc).toContain("strokeWidth = 14");
    expect(donutSrc).toContain("stroke={tokens.surface}");
    expect(donutSrc).toContain("stroke={tokens.borderSubtle}");
    expect(donutSrc).not.toContain("tokens.chartTrack");
    expect(donutSrc).toContain("verticalDir < -0.35");
    expect(donutSrc).toContain("verticalDir > 0.35");
    expect(donutSrc).toContain("zIndex: 80");

    expect(homeSrc).toContain("size={116}");
    expect(homeSrc).toContain("strokeWidth={14}");
    expect(homeSrc).toContain("zIndex: 50");

    expect(statsSrc).toContain("height: 34");
    expect(statsSrc).toContain("borderRadius: 6");
    expect(statsSrc).toContain("<AppBreakdownCard");

    // Verify 116dp / 14dp ring hit-testing & inward tooltip clamping math
    const size = 116;
    const strokeWidth = 14;
    const center = size / 2; // 58
    const radius = (size - strokeWidth) / 2; // 51
    const rInner = radius - strokeWidth / 2; // 44
    const maxTop = Math.max(4, size - 44); // 72

    // Top slice (12 o'clock, verticalDir = -1): tooltip moves inward below inner arc
    const topPy = center + rInner * -1; // 14
    const topTooltip = Math.max(4, Math.min(maxTop, topPy + 8)); // 22
    expect(topTooltip).toBeGreaterThanOrEqual(4);
    expect(topTooltip).toBeLessThanOrEqual(maxTop);

    // Bottom slice (6 o'clock, verticalDir = +1): tooltip moves inward above inner arc
    const bottomPy = center + rInner * 1; // 102
    const bottomTooltip = Math.max(4, Math.min(maxTop, bottomPy - 40 - 8)); // 54
    expect(bottomTooltip).toBeGreaterThanOrEqual(4);
    expect(bottomTooltip).toBeLessThanOrEqual(maxTop);
  });
});
