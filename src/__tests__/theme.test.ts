import {
  COLOR_THEMES,
  resolveColorTheme,
  getThemeTokens,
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

  test("resolveColorTheme safely falls back to 'coral' for undefined or invalid values", () => {
    expect(resolveColorTheme(undefined)).toBe("coral");
    expect(resolveColorTheme(null as any)).toBe("coral");
    expect(resolveColorTheme("" as any)).toBe("coral");
    expect(resolveColorTheme("invalid_theme" as any)).toBe("coral");
    expect(resolveColorTheme("lavender" as any)).toBe("coral");

    THEME_KEYS.forEach((theme) => {
      expect(resolveColorTheme(theme)).toBe(theme);
    });
  });

  test("appearance mode and color theme are independent", () => {
    THEME_KEYS.forEach((theme) => {
      const lightTokens = getThemeTokens(theme, false);
      const darkTokens = getThemeTokens(theme, true);

      // Light mode neutrals (Claude-style warm cream)
      expect(lightTokens.background).toBe("#FAF9F5");
      expect(lightTokens.surface).toBe("#FFFFFF");
      expect(lightTokens.surfaceRaised).toBe("#FFFFFF");
      expect(lightTokens.surfaceMuted).toBe("#F2F0E9");
      expect(lightTokens.textPrimary).toBe("#181715");
      expect(lightTokens.textSecondary).toBe("#5F5D57");
      expect(lightTokens.textTertiary).toBe("#838079");
      expect(lightTokens.borderSubtle).toBe("#E6E3DA");

      // Dark mode neutrals (Pure black minimalism)
      expect(darkTokens.background).toBe("#000000");
      expect(darkTokens.surface).toBe("#0A0A0A");
      expect(darkTokens.surfaceRaised).toBe("#141413");
      expect(darkTokens.surfaceMuted).toBe("#1B1B19");
      expect(darkTokens.textPrimary).toBe("#F5F4F0");
      expect(darkTokens.textSecondary).toBe("#A6A49E");
      expect(darkTokens.textTertiary).toBe("#787670");
      expect(darkTokens.borderSubtle).toBe("#232320");

      // Shared chart secondary is strictly neutral stone-gray (no purple/lavender)
      expect(lightTokens.chartSecondary).toBe("#8F8D88");
      expect(darkTokens.chartSecondary).toBe("#9F9D98");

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

  test("legacy settings migration defaults absent colorTheme to 'coral'", async () => {
    const legacySettings = {
      themeMode: "dark",
      hapticFeedback: true,
      dailyGoalMinutes: 120,
    };

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(legacySettings));

    const loadedSettings = await StorageService.getSettings();
    expect(loadedSettings.colorTheme).toBe("coral");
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
});
