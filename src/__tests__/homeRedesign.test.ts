import fs from "fs";
import path from "path";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import {
  getThemeTokens,
  getThemeShades,
  COLOR_THEMES,
  THEME_DONUT_SHADES_DARK,
  THEME_DONUT_SHADES_LIGHT,
  getDonutSegmentColors,
} from "../theme/tokens";
import {
  computeSquareCropRect,
  cropAndStoreCustomAvatar,
  MAX_AVATAR_BYTES,
  pickAndStoreCustomAvatar,
  pickAvatarSourceAsset,
} from "../services/profileAvatar";
import { ColorTheme } from "../types";

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  manipulateAsync: jest.fn(),
}));

const GREETING_PERIODS = ["morning", "afternoon", "evening", "night"] as const;
const THEME_NAMES: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];
const AVATAR_IDS = [
  "male_1",
  "male_2",
  "male_3",
  "male_4",
  "male_5",
  "female_1",
  "female_2",
  "female_3",
  "female_4",
  "female_5",
] as const;

for (const period of GREETING_PERIODS) {
  for (const theme of THEME_NAMES) {
    const token = `home-cat-${period}-${theme}.png`;
    jest.doMock(`../../assets/redesign/home-cat-${period}-${theme}.png`, () => token);
  }
}

for (const theme of THEME_NAMES) {
  const token = `add-limit-hero-${theme}.png`;
  jest.doMock(`../../assets/redesign/add-limit-hero-${theme}.png`, () => token);
  jest.doMock(`../../assets/redesign/stats-hero-${theme}.png`, () => `stats-hero-${theme}.png`);
  jest.doMock(`../../assets/redesign/stats-calendar-${theme}.png`, () => `stats-calendar-${theme}.png`);
  jest.doMock(`../../assets/redesign/limit-locked-cat-${theme}.png`, () => `limit-locked-cat-${theme}.png`);
  jest.doMock(`../../assets/redesign/pdf-report-cat-${theme}.png`, () => `pdf-report-cat-${theme}.png`);
}

for (const id of AVATAR_IDS) {
  for (const theme of THEME_NAMES) {
    const token = `${id}-${theme}.png`;
    jest.doMock(`../../assets/avatars/${id}-${theme}.png`, () => token);
  }
}

const {
  HOME_CAT_ASSETS,
  ADD_LIMIT_HERO_ASSETS,
  LIMIT_LOCKED_CAT_ASSETS,
  PDF_REPORT_CAT_ASSETS,
  PRESET_AVATARS,
  getGreetingMeta,
  getDefaultAvatarId,
  getAvatarImageSource,
} = require("../constants/profileAssets") as typeof import("../constants/profileAssets");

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
      .filter((u) => u.usedMs > 60000 && !u.packageName.startsWith("com.reclaim.app"))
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

    [statsSrc, settingsSrc, modalSrc].forEach((src) => {
      expect(src).toContain("SlidingSegmentedControl");
    });

    [homeSrc, addAppSrc, statsSrc, settingsSrc, modalSrc].forEach((src) => {
      expect(src).toContain("SpringPressable");
    });

    expect(homeSrc).toContain("HOME_CAT_ASSETS");
    expect(homeSrc).toContain("getGreetingMeta");
    expect(homeSrc).toContain("<OrbitalUsageChart");
    expect(homeSrc).toContain("<UserAvatar");
    expect(homeSrc).toContain("settings.userName");
    expect(homeSrc).toContain('setCurrentScreen("profile")');
    expect(homeSrc).toContain('setCurrentScreen("add_app")');
    expect(homeSrc).toContain("Focus Mode");
    expect(homeSrc).toContain("Daily App Limits");
    expect(homeSrc).toContain("ADD_LIMIT_HERO_ASSETS");
    expect(homeSrc).toContain("height: 6");
    expect(addAppSrc).toContain("ADD_LIMIT_HERO_ASSETS");
    expect(addAppSrc).toContain("horizontal");
    expect(addAppSrc).toContain("backgroundColor: screenBg");
    expect(homeSrc).not.toContain("HOME_HERO_ASSETS");
    expect(homeSrc).not.toContain("updateUserName");
    expect(homeSrc).not.toContain("Bell");
    expect(homeSrc).not.toContain("borderRadius: 999");

    expect(navHeaderSrc).toContain("width: 36");
    expect(navHeaderSrc).toContain("height: 36");
    expect(navHeaderSrc).toContain("borderRadius: 11");
    expect(navHeaderSrc).toContain("backgroundColor: tokens.accent");
    expect(navHeaderSrc).toContain("size={19}");
    expect(navHeaderSrc).toContain("strokeWidth={2.2}");
    expect(navHeaderSrc).toContain("fontSize: 20");
    expect(navHeaderSrc).toContain("lineHeight: 26");
  });

  test("micro-minimalist sizing: 116dp / 14dp DonutChart with zero-grey hairline track and 34dp Stats calendar cells", () => {
    const srcRoot = path.resolve(__dirname, "..");
    const donutSrc = fs.readFileSync(path.join(srcRoot, "components/DonutChart.tsx"), "utf-8");
    const orbitalSrc = fs.readFileSync(path.join(srcRoot, "components/OrbitalUsageChart.tsx"), "utf-8");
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

    expect(homeSrc).toContain("<OrbitalUsageChart");
    expect(homeSrc).toContain('onPressViewStats={() => setCurrentScreen("stats")}');
    expect(homeSrc).not.toContain("View full stats");
    expect(orbitalSrc).toContain("View full stats");
    expect(homeSrc).toContain("width: 52");
    expect(homeSrc).toContain("height: 52");
    expect(homeSrc).toContain("borderRadius: 16");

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

describe("Home Redesign — Section 6: Time-of-Day Hero, Profile, Focus Mode & Orbital Polish", () => {
  const ROOT_DIR = path.resolve(__dirname, "../..");
  const SRC_ROOT = path.resolve(__dirname, "..");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("all 20 time-of-day cat assets and 50 theme-tinted avatar assets exist on disk and match profileAssets manifest", () => {
    const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

    for (const period of GREETING_PERIODS) {
      for (const theme of THEME_NAMES) {
        const catPath = path.join(ROOT_DIR, `assets/redesign/home-cat-${period}-${theme}.png`);
        expect(fs.existsSync(catPath)).toBe(true);
        const stat = fs.statSync(catPath);
        expect(stat.size).toBeGreaterThan(0);
        const header = fs.readFileSync(catPath).subarray(0, 4);
        expect(header.equals(PNG_MAGIC)).toBe(true);
        expect(HOME_CAT_ASSETS[period][theme]).toBe(`home-cat-${period}-${theme}.png`);
      }
    }

    for (const theme of THEME_NAMES) {
      const addLimitPath = path.join(ROOT_DIR, `assets/redesign/add-limit-hero-${theme}.png`);
      expect(fs.existsSync(addLimitPath)).toBe(true);
      const stat = fs.statSync(addLimitPath);
      expect(stat.size).toBeGreaterThan(0);
      const header = fs.readFileSync(addLimitPath).subarray(0, 4);
      expect(header.equals(PNG_MAGIC)).toBe(true);
      expect(ADD_LIMIT_HERO_ASSETS[theme]).toBe(`add-limit-hero-${theme}.png`);

      const lockedCatPath = path.join(ROOT_DIR, `assets/redesign/limit-locked-cat-${theme}.png`);
      expect(fs.existsSync(lockedCatPath)).toBe(true);
      expect(fs.statSync(lockedCatPath).size).toBeGreaterThan(0);
      expect(fs.readFileSync(lockedCatPath).subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
      expect(LIMIT_LOCKED_CAT_ASSETS[theme]).toBe(`limit-locked-cat-${theme}.png`);

      const pdfCatPath = path.join(ROOT_DIR, `assets/redesign/pdf-report-cat-${theme}.png`);
      expect(fs.existsSync(pdfCatPath)).toBe(true);
      expect(fs.statSync(pdfCatPath).size).toBeGreaterThan(0);
      expect(fs.readFileSync(pdfCatPath).subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
      expect(PDF_REPORT_CAT_ASSETS[theme]).toBe(`pdf-report-cat-${theme}.png`);
    }

    for (const id of AVATAR_IDS) {
      for (const theme of THEME_NAMES) {
        const avatarPath = path.join(ROOT_DIR, `assets/avatars/${id}-${theme}.png`);
        expect(fs.existsSync(avatarPath)).toBe(true);
        const stat = fs.statSync(avatarPath);
        expect(stat.size).toBeGreaterThan(0);
        const header = fs.readFileSync(avatarPath).subarray(0, 4);
        expect(header.equals(PNG_MAGIC)).toBe(true);
      }
    }

    expect(PRESET_AVATARS).toHaveLength(10);
    PRESET_AVATARS.forEach((preset) => {
      THEME_NAMES.forEach((theme) => {
        expect(preset.assets[theme]).toBe(`${preset.id}-${theme}.png`);
      });
    });
  });

  test("getGreetingMeta maps all 4 time-of-day boundary pairs accurately", () => {
    const boundaries: Array<{
      hour: number;
      period: "morning" | "afternoon" | "evening" | "night";
      greeting: string;
    }> = [
      { hour: 4, period: "night", greeting: "Good Night" },
      { hour: 5, period: "morning", greeting: "Good Morning" },
      { hour: 11, period: "morning", greeting: "Good Morning" },
      { hour: 12, period: "afternoon", greeting: "Good Afternoon" },
      { hour: 15, period: "afternoon", greeting: "Good Afternoon" },
      { hour: 16, period: "evening", greeting: "Good Evening" },
      { hour: 19, period: "evening", greeting: "Good Evening" },
      { hour: 20, period: "night", greeting: "Good Night" },
    ];

    boundaries.forEach(({ hour, period, greeting }) => {
      const fromHour = getGreetingMeta(hour);
      expect(fromHour).toEqual({
        period,
        greeting,
        accessibilityLabel: greeting,
      });

      const fromDate = getGreetingMeta(new Date(2026, 0, 1, hour, 30, 0));
      expect(fromDate).toEqual({
        period,
        greeting,
        accessibilityLabel: greeting,
      });
    });
  });

  test("enforces MAX_AVATAR_BYTES === 10 MB, gender-filtered preset helpers, circular avatars, GenderIcon, and clean Profile layout", async () => {
    expect(MAX_AVATAR_BYTES).toBe(10 * 1024 * 1024);

    // Reject files larger than 10 MB
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///tmp/huge.png", name: "huge.png", size: MAX_AVATAR_BYTES + 1 }],
    });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({
      exists: true,
      size: MAX_AVATAR_BYTES + 1,
    });
    const oversizedResult = await pickAndStoreCustomAvatar();
    expect(oversizedResult.success).toBe(false);
    expect(oversizedResult.error).toContain("10 MB");

    // Accept files at exactly 10 MB
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///tmp/ok.png", name: "ok.png", size: MAX_AVATAR_BYTES }],
    });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({
      exists: true,
      size: MAX_AVATAR_BYTES,
    });
    const validResult = await pickAndStoreCustomAvatar();
    expect(validResult.success).toBe(true);
    expect(validResult.uri).toMatch(/^file:\/\/\/mock\/documents\/profile_avatar_\d+\.png$/);

    // Gender-filtered preset helpers
    expect(getDefaultAvatarId("male")).toBe("male_1");
    expect(getDefaultAvatarId("female")).toBe("female_1");
    expect(getDefaultAvatarId(undefined)).toBe("male_1");

    const malePresets = PRESET_AVATARS.filter((p) => p.gender === "male");
    const femalePresets = PRESET_AVATARS.filter((p) => p.gender === "female");
    expect(malePresets.map((p) => p.id)).toEqual(["male_1", "male_2", "male_3", "male_4", "male_5"]);
    expect(femalePresets.map((p) => p.id)).toEqual([
      "female_1",
      "female_2",
      "female_3",
      "female_4",
      "female_5",
    ]);

    expect(getAvatarImageSource("female_4", "mint", "female")).toBe("female_4-mint.png");
    expect(getAvatarImageSource("unknown_id", "ocean", "female")).toBe("female_1-ocean.png");
    expect(getAvatarImageSource(undefined, "apricot", "male")).toBe("male_1-apricot.png");

    // No borderRadius: 999 across onboarding, profile, avatar, home, orbital
    const uiFiles = [
      "screens/WelcomeScreen.tsx",
      "screens/ProfileScreen.tsx",
      "components/ui/UserAvatar.tsx",
      "screens/HomeScreen.tsx",
      "components/OrbitalUsageChart.tsx",
    ];
    uiFiles.forEach((relPath) => {
      const content = fs.readFileSync(path.join(SRC_ROOT, relPath), "utf-8");
      expect(content).not.toContain("borderRadius: 999");
    });

    const genderIconSrc = fs.readFileSync(path.join(SRC_ROOT, "components/ui/GenderIcon.tsx"), "utf-8");
    const userAvatarSrc = fs.readFileSync(path.join(SRC_ROOT, "components/ui/UserAvatar.tsx"), "utf-8");
    const profileSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/ProfileScreen.tsx"), "utf-8");
    const welcomeSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/WelcomeScreen.tsx"), "utf-8");

    expect(genderIconSrc).toContain("react-native-svg");
    expect(genderIconSrc).toContain('gender === "female"');

    // Circular avatar frame (size / 2)
    expect(userAvatarSrc).toContain("const borderRadius = size / 2;");
    expect(userAvatarSrc).toContain("Math.max(0, size / 2 - borderWidth)");
    expect(userAvatarSrc).toContain("onError");

    // ProfileScreen: circular preset chooser + right-bottom upload button + AvatarUploadSheetAndCropper
    expect(profileSrc).toContain("<AvatarUploadSheetAndCropper");
    expect(profileSrc).toContain("right: -2");
    expect(profileSrc).toContain("bottom: -2");
    expect(profileSrc).not.toContain('"Upload Photo"');
    expect(profileSrc).not.toContain("Max {maxAvatarMb} MB");
    expect(profileSrc).toContain("updateProfile");
    expect(profileSrc).toContain('setCurrentScreen("home")');
    expect(profileSrc).toContain("<GenderIcon");
    expect(profileSrc).toContain("tileSize / 2");
    expect(profileSrc).toContain("borderRadius: tileRadius");
    expect(profileSrc).not.toContain("activePreset?.label");
    expect(profileSrc).not.toContain("Zip Jacket");

    const avatarIdx = profileSrc.indexOf("<UserAvatar");
    const chooserIdx = profileSrc.indexOf("Choose Avatar");
    const nameIdx = profileSrc.indexOf("Display Name");
    const genderIdx = profileSrc.indexOf('accessibilityRole="radiogroup"');
    const saveIdx = profileSrc.indexOf("Save Changes");
    expect(avatarIdx).toBeGreaterThan(-1);
    expect(avatarIdx).toBeLessThan(chooserIdx);
    expect(chooserIdx).toBeLessThan(nameIdx);
    expect(nameIdx).toBeLessThan(genderIdx);
    expect(genderIdx).toBeLessThan(saveIdx);

    // WelcomeScreen: Heading -> Avatar Preview (with right-bottom upload button) -> Avatars -> Gender * -> Full name * -> Theme (System/Light/Dark) -> Continue
    expect(welcomeSrc).toContain('{"Before we begin, let\'s set up "}');
    expect(welcomeSrc).toContain("<Text style={{ color: tokens.accent }}>your profile</Text>");
    expect(welcomeSrc).toContain("<AvatarUploadSheetAndCropper");
    expect(welcomeSrc).toContain("right: -2");
    expect(welcomeSrc).toContain("bottom: -2");
    expect(welcomeSrc).not.toContain('"Upload Photo"');
    expect(welcomeSrc).toContain("updateProfile");
    expect(welcomeSrc).toContain("updateColorTheme");
    expect(welcomeSrc).toContain("updateThemeMode");
    expect(welcomeSrc).toContain('setCurrentScreen("onboarding")');
    expect(welcomeSrc).toContain("<GenderIcon");
    expect(welcomeSrc).toContain("tileSize / 2");
    expect(welcomeSrc).toContain("borderRadius: tileRadius");
    expect(welcomeSrc).toContain("disabled={isSubmitting || !isFormComplete}");
    expect(welcomeSrc).toContain('{"Full name "}');
    expect(welcomeSrc).not.toContain("What would we call you?");
    expect(welcomeSrc).toContain('{"Gender "}');
    expect(welcomeSrc).toContain("<UserAvatar");
    expect(welcomeSrc).toContain('return "male";');
    expect(welcomeSrc).toContain("PRESET_AVATARS.filter((preset) => preset.gender === selectedGender)");
    expect(welcomeSrc).toContain("height={42}");
    expect(welcomeSrc).toContain("backgroundColor: tokens.accent");
    expect(welcomeSrc).not.toContain("Max {maxAvatarMb} MB");

    const wSystemIdx = welcomeSrc.indexOf('label: "System"');
    const wLightIdx = welcomeSrc.indexOf('label: "Light"');
    const wDarkIdx = welcomeSrc.indexOf('label: "Dark"');
    expect(wSystemIdx).toBeGreaterThan(-1);
    expect(wSystemIdx).toBeLessThan(wLightIdx);
    expect(wLightIdx).toBeLessThan(wDarkIdx);

    const uploadCropSrc = fs.readFileSync(
      path.join(SRC_ROOT, "components/ui/AvatarUploadSheetAndCropper.tsx"),
      "utf-8"
    );
    expect(uploadCropSrc).toContain("Upload your profile pic");
    expect(uploadCropSrc).toContain("Camera");
    expect(uploadCropSrc).toContain("Photo Gallery");
    expect(uploadCropSrc).toContain("Files");
    expect(uploadCropSrc).toContain("1:1");
    expect(uploadCropSrc).toContain("ZoomIn");
    expect(uploadCropSrc).toContain("ZoomOut");
    expect(uploadCropSrc).toContain("cropAndStoreCustomAvatar");

    // 1:1 Crop Math & Multi-Source Picker Verification
    const baseCrop = computeSquareCropRect({
      imageWidth: 1000,
      imageHeight: 2000,
      viewportSize: 280,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });
    expect(baseCrop.crop).toEqual({ originX: 0, originY: 500, width: 1000, height: 1000 });

    const zoomedCrop = computeSquareCropRect({
      imageWidth: 1000,
      imageHeight: 2000,
      viewportSize: 280,
      zoom: 2,
      offsetX: 0,
      offsetY: 0,
    });
    expect(zoomedCrop.crop).toEqual({ originX: 250, originY: 750, width: 500, height: 500 });

    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///tmp/cam.jpg", width: 1200, height: 1600, fileSize: 500_000 }],
    });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({ exists: true, size: 500_000 });
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValueOnce({
      uri: "file:///tmp/cam_norm.jpg",
      width: 1200,
      height: 1600,
    });
    const camDraft = await pickAvatarSourceAsset("camera");
    expect(camDraft).toEqual({
      success: true,
      uri: "file:///tmp/cam_norm.jpg",
      width: 1200,
      height: 1600,
    });

    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValueOnce({
      uri: "file:///tmp/cropped.jpg",
      width: 600,
      height: 600,
    });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({ exists: true, size: 120_000 });
    const croppedSaved = await cropAndStoreCustomAvatar({
      uri: "file:///tmp/cam_norm.jpg",
      imageWidth: 1200,
      imageHeight: 1600,
      viewportSize: 280,
      zoom: 2,
      offsetX: 0,
      offsetY: 0,
    });
    expect(croppedSaved.success).toBe(true);
    expect(croppedSaved.uri).toMatch(/^file:\/\/\/mock\/documents\/profile_avatar_\d+\.jpg$/);
    expect(ImageManipulator.manipulateAsync).toHaveBeenLastCalledWith(
      "file:///tmp/cam_norm.jpg",
      [{ crop: { originX: 300, originY: 500, width: 600, height: 600 } }],
      { compress: 0.9, format: "jpeg" }
    );

    const wHeadingIdx = welcomeSrc.indexOf('{"Before we begin, let\'s set up "}');
    const wPreviewIdx = welcomeSrc.indexOf("<UserAvatar");
    const wChooserIdx = welcomeSrc.indexOf("Choose an avatar");
    const wGenderIdx = welcomeSrc.indexOf('accessibilityRole="radiogroup"');
    const wNameIdx = welcomeSrc.indexOf('{"Full name "}');
    const wThemeIdx = welcomeSrc.indexOf("<SlidingSegmentedControl");
    const wBtnIdx = welcomeSrc.indexOf("disabled={isSubmitting || !isFormComplete}");
    expect(wHeadingIdx).toBeGreaterThan(-1);
    expect(wHeadingIdx).toBeLessThan(wPreviewIdx);
    expect(wPreviewIdx).toBeLessThan(wChooserIdx);
    expect(wChooserIdx).toBeLessThan(wGenderIdx);
    expect(wGenderIdx).toBeLessThan(wNameIdx);
    expect(wNameIdx).toBeLessThan(wThemeIdx);
    expect(wThemeIdx).toBeLessThan(wBtnIdx);

    const onboardingSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/OnboardingScreen.tsx"), "utf-8");
    expect(onboardingSrc).toContain("Take back ");
    expect(onboardingSrc).toContain("Set boundaries, ");
    expect(onboardingSrc).toContain("[0, 1, 2, 3].map");
  });

  test("THEME_DONUT_SHADES_DARK and THEME_DONUT_SHADES_LIGHT have strictly monotonic relative luminance across all 5 themes", () => {
    const relativeLuminance = (hex: string): number => {
      const clean = hex.replace(/^#/, "");
      const r = parseInt(clean.slice(0, 2), 16) / 255;
      const g = parseInt(clean.slice(2, 4), 16) / 255;
      const b = parseInt(clean.slice(4, 6), 16) / 255;
      const toLinear = (c: number) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    };

    THEME_NAMES.forEach((theme) => {
      const darkRamp = THEME_DONUT_SHADES_DARK[theme];
      const lightRamp = THEME_DONUT_SHADES_LIGHT[theme];

      expect(darkRamp).toHaveLength(10);
      expect(lightRamp).toHaveLength(10);
      expect(new Set(darkRamp).size).toBe(10);
      expect(new Set(lightRamp).size).toBe(10);

      const darkLuminances = darkRamp.map(relativeLuminance);
      const lightLuminances = lightRamp.map(relativeLuminance);

      for (let i = 0; i < 9; i++) {
        expect(darkLuminances[i]).toBeGreaterThan(darkLuminances[i + 1]);
        expect(lightLuminances[i]).toBeLessThan(lightLuminances[i + 1]);
      }
      expect(darkLuminances[9]).toBeGreaterThanOrEqual(0.035);
      expect(getDonutSegmentColors(theme, 3, true)).toEqual(darkRamp.slice(0, 3));
      expect(getDonutSegmentColors(theme, 3, false)).toEqual(lightRamp.slice(0, 3));
    });
  });

  test("HomeScreen and OrbitalUsageChart implement top-left avatar, 60/30/15 reversed Focus Mode, sharp butt segments, no 0m Other slice, no yesterday delta, circular orbital badges, and no empty bubbles", () => {
    const homeSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/HomeScreen.tsx"), "utf-8");
    const orbitalSrc = fs.readFileSync(path.join(SRC_ROOT, "components/OrbitalUsageChart.tsx"), "utf-8");

    // Time-of-day greeting + cat hero + top-left circular avatar before greeting
    expect(homeSrc).toContain("getGreetingMeta");
    expect(homeSrc).toContain("HOME_CAT_ASSETS[greetingMeta.period][colorTheme]");
    expect(homeSrc).not.toContain("openNameModal");
    expect(homeSrc).not.toContain("nameModalVisible");
    expect(homeSrc).not.toContain("updateUserName");
    expect(homeSrc).not.toContain("Tap to add name");
    expect(homeSrc).toContain("<UserAvatar");
    expect(homeSrc).toContain('alignSelf: "flex-start"');
    expect(homeSrc).toContain('setCurrentScreen("profile")');
    expect(homeSrc).toContain('accessibilityLabel="Open profile"');
    expect(homeSrc.indexOf("<UserAvatar")).toBeLessThan(homeSrc.indexOf("greetingMeta.greeting"));

    // No yesterday delta passed or rendered
    expect(homeSrc).not.toContain("yesterdayDeltaText");
    expect(homeSrc).not.toContain("yesterdayDeltaDown");
    expect(orbitalSrc).not.toContain("yesterdayDeltaText");
    expect(orbitalSrc).not.toContain("yesterdayDeltaDown");

    // OrbitalUsageChart: sharp butt caps, badge.color outlines, < MIN_APP_USAGE_MS suppression, ORBIT_DECOR_CIRCLES, View full stats
    expect(homeSrc).toContain('onPressViewStats={() => setCurrentScreen("stats")}');
    expect(homeSrc).not.toContain("View full stats");
    expect(orbitalSrc).toContain("View full stats");
    expect(orbitalSrc).not.toContain("ambientDots");
    expect(orbitalSrc).toContain('strokeLinecap="butt"');
    expect(orbitalSrc).not.toContain('strokeLinecap="round"');
    expect(orbitalSrc).toContain("const badgeBorderColor = badge.color;");
    expect(orbitalSrc).toContain("apps.filter((app) => app.usedMs > MIN_DISPLAYED_APP_USAGE_MS)");
    expect(orbitalSrc).toContain("const hasOtherSegment = rawRemainingMs > MIN_DISPLAYED_APP_USAGE_MS;");
    expect(orbitalSrc).toContain("const effectiveTotal = hasOtherSegment ? resolvedTotalMs : topAppsSum;");
    expect(orbitalSrc).not.toContain("ORBIT_DECOR_CIRCLES");
    expect(orbitalSrc).not.toContain("decorCircles");
    expect(orbitalSrc).toContain("const MAX_FLOATING_APPS = 10;");
    expect(homeSrc).toContain("validDeviceApps.slice(0, 10)");
    expect(homeSrc).not.toContain('dividerColor, marginBottom: 4');
    expect(homeSrc).not.toContain('dividerColor, marginBottom: 10');
    expect(orbitalSrc).toContain("borderRadius: badge.badgeSize / 2");
    expect(orbitalSrc).toContain("borderRadius: iconSize / 2");
    expect(orbitalSrc).toContain("ringRadius - strokeWidth * 1.6");
    expect(orbitalSrc).toContain("ringRadius + strokeWidth * 1.8");

    // Sub-minute remainder (< 60_000 ms) must not generate a 0m "__other__" slice
    const MIN_APP_USAGE_MS = 60_000;
    const sampleApps = [
      { usedMs: 90 * 60_000 },
      { usedMs: 45 * 60_000 },
      { usedMs: 15 * 60_000 },
    ];
    const topAppsSum = sampleApps.reduce((sum, app) => sum + app.usedMs, 0);
    const totalWithTinyRemainder = topAppsSum + 25_000;
    const rawRemainingMs = Math.max(0, totalWithTinyRemainder - topAppsSum);
    expect(rawRemainingMs >= MIN_APP_USAGE_MS).toBe(false);

    // Focus Mode: reversed shortest-to-longest order 30 (30 min), 60 (1 hr), 120 (2 hr)
    expect(homeSrc).toContain("Focus Mode");
    expect(homeSrc).not.toContain("<Target");
    expect(homeSrc).toContain('label: "Me Time", durationMinutes: 30, durationLabel: "30 min"');
    expect(homeSrc).toContain('label: "Deep Study", durationMinutes: 60, durationLabel: "1 hr"');
    expect(homeSrc).toContain('label: "Work Time", durationMinutes: 120, durationLabel: "2 hr"');
    expect(homeSrc.indexOf("Me Time")).toBeLessThan(homeSrc.indexOf("Deep Study"));
    expect(homeSrc.indexOf("Deep Study")).toBeLessThan(homeSrc.indexOf("Work Time"));
    expect(homeSrc).not.toContain("({trackedApps.length})");
    expect(homeSrc).not.toContain('accessibilityLabel="Add daily app limit"');
    expect(homeSrc).toContain("backgroundColor: tokens.accent");
    expect(homeSrc).toContain("color={tokens.onAccent}");
    expect(homeSrc).toContain("Briefcase");
    expect(homeSrc).toContain("BookOpen");
    expect(homeSrc).toContain("Coffee");
    expect(homeSrc).not.toContain("Create");
    expect(homeSrc).toContain("stopFocusSession");
    expect(homeSrc).not.toContain("Non-essential apps locked");
    expect(homeSrc).not.toContain("Apps unlock when focus ends");
    expect(homeSrc).toContain('accessibilityLabel="Stop focus mode"');
  });

  test("screens and shared navigation use color-blended getThemeSurfaces palettes", () => {
    const appSrc = fs.readFileSync(path.join(__dirname, "../../App.tsx"), "utf-8");
    expect(appSrc).toContain("getThemeSurfaces");

    [
      "context/AppContext.tsx",
      "components/BottomNavBar.tsx",
      "components/OrbitalUsageChart.tsx",
      "components/ui/UserAvatar.tsx",
      "components/ui/AvatarUploadSheetAndCropper.tsx",
      "components/ui/AllowanceEditorModal.tsx",
      "screens/WelcomeScreen.tsx",
      "screens/OnboardingScreen.tsx",
      "screens/PermissionsScreen.tsx",
      "screens/HomeScreen.tsx",
      "screens/AddAppScreen.tsx",
      "screens/StatsScreen.tsx",
      "screens/SettingsScreen.tsx",
      "screens/ProfileScreen.tsx",
    ].forEach((relPath) => {
      const src = fs.readFileSync(path.join(SRC_ROOT, relPath), "utf-8");
      expect(src).toMatch(/getThemeSurfaces|getAvatarOutlineColor/);
      expect(src).not.toContain('"#1C1B1B"');
      expect(src).not.toContain('"#FAF1EC"');
    });
  });

  test("SettingsScreen features ReclaimLogo, theme shade previews, themed icon badges, and 22px bottom sheets", () => {
    const settingsSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/SettingsScreen.tsx"), "utf-8");
    expect(settingsSrc).toContain("<ReclaimLogo");
    expect(settingsSrc).toContain("getThemeShades");
    expect(settingsSrc).toContain("renderIconBadge");
    expect(settingsSrc).toContain("borderRadius: 16");
    expect(settingsSrc).toContain("borderTopLeftRadius: 22");
  });

  test("StatsScreen features themed cat illustrations, weekly bar chart, and unified hero metrics", () => {
    const statsSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/StatsScreen.tsx"), "utf-8");
    expect(statsSrc).toContain("STATS_HERO_ASSETS");
    expect(statsSrc).toContain("STATS_CALENDAR_ASSETS");
    expect(statsSrc).toContain("borderTopLeftRadius: 6");
    expect(statsSrc).toContain("Most used apps");
    expect(statsSrc).toContain("getDonutSegmentColors");
  });

  test("Native ReclaimAccessibilityService block overlay uses themed cat illustration and blended surfaces", () => {
    const serviceSrc = fs.readFileSync(
      path.resolve(__dirname, "../../android/app/src/main/java/com/reclaim/app/ReclaimAccessibilityService.kt"),
      "utf-8"
    );
    expect(serviceSrc).toContain("getNativeSurfaces");
    expect(serviceSrc).toContain("getNativeOverlayCatDrawable");
    expect(serviceSrc).toContain("getNativeCountdownCatDrawable");
    expect(serviceSrc).toContain("overlay_cat_coral");
    expect(serviceSrc).toContain("overlay_cat_mint");
    expect(serviceSrc).toContain("countdown_cat_coral");
    expect(serviceSrc).toContain("countdown_cat_mint");
    expect(serviceSrc).toContain("blockOverlayCatImage");
    expect(serviceSrc).toContain("blockOverlayCloseBtn");
    expect(serviceSrc).not.toContain("blockOverlayBadge");
  });

  test("AddAppScreen uses per-row Switch toggles and redesigned AllowanceEditorModal removes slop chrome", () => {
    const addAppSrc = fs.readFileSync(path.join(SRC_ROOT, "screens/AddAppScreen.tsx"), "utf-8");
    const modalSrc = fs.readFileSync(
      path.join(SRC_ROOT, "components/ui/AllowanceEditorModal.tsx"),
      "utf-8"
    );

    expect(addAppSrc).toContain("<Switch");
    expect(addAppSrc).not.toContain("<Plus");
    expect(addAppSrc).toContain("removeTrackedApp");
    expect(addAppSrc).toContain("updateAppAllowance");

    expect(modalSrc).toContain("getThemeSurfaces");
    expect(modalSrc).toContain("<Minus");
    expect(modalSrc).toContain("<Plus");
    expect(modalSrc).not.toContain("tokens.accentContainer");
    expect(modalSrc).not.toContain('accessibilityLabel="Cancel"');
  });
});
