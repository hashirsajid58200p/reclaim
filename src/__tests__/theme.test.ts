import fs from "fs";
import path from "path";
import {
  COLOR_THEMES,
  resolveColorTheme,
  getThemeSurfaces,
  getThemeTokens,
  radii,
  typography,
} from "../theme/tokens";
import { ColorTheme, Settings } from "../types";
import { StorageService } from "../services/storage";
import AsyncStorage from "@react-native-async-storage/async-storage";

describe("Theme System & Tokens", () => {
  const THEME_KEYS: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];

  test("contains all five approved color themes", () => {
    THEME_KEYS.forEach((theme) => {
      expect(COLOR_THEMES[theme]).toBeDefined();
      expect(COLOR_THEMES[theme].id).toBe(theme);
      expect(COLOR_THEMES[theme].displayName).toBeTruthy();
      expect(COLOR_THEMES[theme].accentFill).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(COLOR_THEMES[theme].onAccentText).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(COLOR_THEMES[theme].lightModeAccentInk).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(COLOR_THEMES[theme].darkModeAccentInk).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });
  });

  test("resolveColorTheme safely falls back to 'glacier' for undefined or invalid values", () => {
    expect(resolveColorTheme(undefined)).toBe("glacier");
    expect(resolveColorTheme(null as any)).toBe("glacier");
    expect(resolveColorTheme("" as any)).toBe("glacier");
    expect(resolveColorTheme("invalid_theme" as any)).toBe("glacier");
    expect(resolveColorTheme("lavender" as any)).toBe("glacier");

    THEME_KEYS.forEach((theme) => {
      expect(resolveColorTheme(theme)).toBe(theme);
    });
  });

  test("appearance mode and color theme are independent", () => {
    THEME_KEYS.forEach((theme) => {
      const lightTokens = getThemeTokens(theme, false);
      const darkTokens = getThemeTokens(theme, true);

      // Light mode neutrals (Warm cream + pure white, zero grey surfaces)
      expect(lightTokens.background).toBe("#FAF9F5");
      expect(lightTokens.surface).toBe("#FFFFFF");
      expect(lightTokens.surfaceRaised).toBe("#FFFFFF");
      expect(lightTokens.surfaceMuted).toBe("#FAF9F5");
      expect(lightTokens.chartTrack).toBe("#FAF9F5");
      expect(lightTokens.chartNeutral).toBe("#E6E3DA");
      expect(lightTokens.textPrimary).toBe("#181715");
      expect(lightTokens.textSecondary).toBe("#5F5D57");
      expect(lightTokens.textTertiary).toBe("#838079");
      expect(lightTokens.borderSubtle).toBe("#E6E3DA");

      // Dark mode neutrals (Pure black minimalism, zero grey surfaces)
      expect(darkTokens.background).toBe("#000000");
      expect(darkTokens.surface).toBe("#080808");
      expect(darkTokens.surfaceRaised).toBe("#080808");
      expect(darkTokens.surfaceMuted).toBe("#000000");
      expect(darkTokens.chartTrack).toBe("#000000");
      expect(darkTokens.chartNeutral).toBe("#222220");
      expect(darkTokens.textPrimary).toBe("#F5F4F0");
      expect(darkTokens.textSecondary).toBe("#A6A49E");
      expect(darkTokens.textTertiary).toBe("#787670");
      expect(darkTokens.borderSubtle).toBe("#222220");

      // Chart secondary uses active theme container instead of neutral grey
      expect(lightTokens.chartSecondary).toBe(COLOR_THEMES[theme].containerLight);
      expect(darkTokens.chartSecondary).toBe(COLOR_THEMES[theme].containerDark);

      // Selected accent is preserved according to theme
      expect(lightTokens.accent).toBe(COLOR_THEMES[theme].accentFill);
      expect(darkTokens.accent).toBe(COLOR_THEMES[theme].accentFill);
      expect(lightTokens.onAccent).toBe(COLOR_THEMES[theme].onAccentText);
      expect(darkTokens.onAccent).toBe(COLOR_THEMES[theme].onAccentText);
      expect(lightTokens.accentContainer).toBe(COLOR_THEMES[theme].containerLight);
      expect(darkTokens.accentContainer).toBe(COLOR_THEMES[theme].containerDark);
      expect(lightTokens.onAccentContainer).toBe(COLOR_THEMES[theme].onContainerLight);
      expect(darkTokens.onAccentContainer).toBe(COLOR_THEMES[theme].onContainerDark);
      expect(lightTokens.accentInk).toBe(COLOR_THEMES[theme].lightModeAccentInk);
      expect(darkTokens.accentInk).toBe(COLOR_THEMES[theme].darkModeAccentInk);
      expect(darkTokens.chartLocked).toBe(COLOR_THEMES[theme].accentFill);
      expect(lightTokens.chartLocked).toBe(COLOR_THEMES[theme].lightModeAccentInk);
    });
  });

  test("legacy settings migration defaults absent colorTheme to 'glacier'", async () => {
    const legacySettings = {
      themeMode: "dark",
      hapticFeedback: true,
      dailyGoalMinutes: 120,
    };

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(legacySettings));

    const loadedSettings = await StorageService.getSettings();
    expect(loadedSettings.colorTheme).toBe("glacier");
    expect(loadedSettings.themeMode).toBe("dark");
  });

  test("persisting settings preserves chosen colorTheme", async () => {
    const testSettings: Settings = {
      themeMode: "light",
      colorTheme: "mint",
      hapticFeedback: true,
    };

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(testSettings));
    await StorageService.saveSettings(testSettings);

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('"colorTheme":"mint"')
    );
  });

  test("contains coherent 4-shade ramps for all five themes", () => {
    THEME_KEYS.forEach((theme) => {
      const darkShades = getThemeTokens(theme, true).shades;
      const lightShades = getThemeTokens(theme, false).shades;

      expect(darkShades).toHaveLength(4);
      expect(lightShades).toHaveLength(4);

      darkShades.forEach((shade) => {
        expect(shade).toMatch(/^#[0-9A-Fa-f]{6}$/);
      });
      lightShades.forEach((shade) => {
        expect(shade).toMatch(/^#[0-9A-Fa-f]{6}$/);
      });

      // Apricot matches approved shade family
      if (theme === "apricot") {
        expect(darkShades[0]).toBe("#EDB075");
        expect(darkShades[1]).toBe("#F2C397");
        expect(darkShades[2]).toBe("#F6D5B7");
        expect(darkShades[3]).toBe("#FAE7D4");
      }
    });
  });

  test("enforces zero disallowed grey tokens across theme tokens and Tailwind config", () => {
    const bannedGreys = [
      "#F4F2EC",
      "#0C0C0B",
      "#121211",
      "#EAE7DF",
      "#9F9D98",
      "#8F8D88",
      "#121212",
    ];

    THEME_KEYS.forEach((theme) => {
      [getThemeTokens(theme, false), getThemeTokens(theme, true)].forEach((tokens) => {
        const serialized = JSON.stringify(tokens).toUpperCase();
        bannedGreys.forEach((hex) => {
          expect(serialized).not.toContain(hex);
        });
      });
    });

    const projectRoot = path.resolve(__dirname, "../..");
    const tokensSrc = fs.readFileSync(path.join(projectRoot, "src/theme/tokens.ts"), "utf-8");
    const tailwindSrc = fs.readFileSync(path.join(projectRoot, "tailwind.config.js"), "utf-8");

    [tokensSrc, tailwindSrc].forEach((src) => {
      bannedGreys.forEach((hex) => {
        expect(src.toUpperCase()).not.toContain(hex);
      });
      expect(src).not.toMatch(/SpaceMono|Newsreader|WorkSans/);
    });
  });

  test("enforces unified radii scale (22/20/18/16/14/12/10/6) and Inter-only typography hierarchy", () => {
    expect(radii.sheet).toBe(22);
    expect(radii.dialog).toBe(20);
    expect(radii.heroCard).toBe(18);
    expect(radii.card).toBe(16);
    expect(radii.button).toBe(14);
    expect(radii.input).toBe(12);
    expect(radii.md).toBe(10);
    expect(radii.segmented).toBe(10);
    expect(radii.sm).toBe(6);

    const allowedFonts = new Set([
      "Inter-Regular",
      "Inter-Medium",
      "Inter-SemiBold",
      "Inter-Bold",
    ]);

    Object.values(typography).forEach((style) => {
      expect(allowedFonts.has(style.fontFamily)).toBe(true);
      expect(style.fontSize).toBeGreaterThan(0);
      expect(style.lineHeight).toBeGreaterThan(style.fontSize);
    });

    // Strict subtext < heading hierarchy
    expect(typography.subtext.fontSize).toBeLessThan(typography.sectionHeading.fontSize);
    expect(typography.subtext.fontSize).toBeLessThan(typography.rowTitle.fontSize);
    expect(typography.rowValue.fontSize).toBeLessThan(typography.rowTitle.fontSize);
    expect(typography.sectionHeading.fontSize).toBeLessThan(typography.modalTitle.fontSize);
    expect(typography.modalTitle.fontSize).toBeLessThan(typography.screenTitle.fontSize);
    expect(typography.screenTitle.fontSize).toBeLessThan(typography.heroUsage.fontSize);
  });

  test("getThemeSurfaces provides distinct color-blended surfaces per theme for Dark and Light without banned greys", () => {
    const bannedGreys = new Set([
      "#F4F2EC",
      "#0C0C0B",
      "#121211",
      "#EAE7DF",
      "#9F9D98",
      "#8F8D88",
      "#121212",
    ]);

    const darkCanvases = new Set<string>();
    const lightCanvases = new Set<string>();
    const darkSurfaces = new Set<string>();
    const lightSurfaces = new Set<string>();

    (Object.keys(COLOR_THEMES) as ColorTheme[]).forEach((theme) => {
      const dark = getThemeSurfaces(theme, true);
      const light = getThemeSurfaces(theme, false);

      darkCanvases.add(dark.canvas);
      lightCanvases.add(light.canvas);
      darkSurfaces.add(dark.surface);
      lightSurfaces.add(light.surface);

      [dark, light].forEach((s) => {
        Object.values(s).forEach((hex) => {
          expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
          expect(bannedGreys.has(hex.toUpperCase())).toBe(false);
        });
        expect(s.canvas).not.toBe(s.surface);
      });
    });

    expect(darkCanvases.size).toBe(5);
    expect(lightCanvases.size).toBe(5);
    expect(darkSurfaces.size).toBe(5);
    expect(lightSurfaces.size).toBe(5);
  });
});
