import { ColorTheme } from "../types";

/**
 * Reclaim Semantic Design Tokens
 * 
 * Five-theme personalization system:
 * - Coral (Default)
 * - Ocean
 * - Glacier
 * - Mint
 * - Apricot
 * 
 * Paired with Shared Neutrals (Zero-Grey Surfaces):
 * - Light Mode: Warm cream canvas (#FAF9F5), clean white surfaces (#FFFFFF), hairline borders (#E6E3DA)
 * - Dark Mode: Pure black canvas (#000000), crisp dark surfaces (#080808), hairline borders (#222220)
 */

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  borderSubtle: string;
  borderControl: string;
  accent: string;
  accentInk: string;
  onAccent: string;
  accentContainer: string;
  onAccentContainer: string;
  danger: string;
  dangerContainer: string;
  warning: string;
  warningContainer: string;
  success: string;
  successContainer: string;
  chartNeutral: string;
  chartActive: string;
  chartSecondary: string;
  chartTertiary: string;
  chartTrack: string;
  chartLocked: string;
  shades: ThemeShadeRamp;
}

export type ThemeShadeRamp = [string, string, string, string];

export const THEME_SHADES_DARK: Record<ColorTheme, ThemeShadeRamp> = {
  coral: ["#E8A08F", "#EFAFA0", "#F5BFB3", "#FAD3CB"],
  ocean: ["#8ED3CC", "#A3DDD7", "#BBE7E2", "#D3F0ED"],
  glacier: ["#9CBFF0", "#B0CEF4", "#C5DCF7", "#DCE9FA"],
  mint: ["#A9D8B2", "#BCE2C3", "#CFEBD4", "#E2F4E6"],
  apricot: ["#EDB075", "#F2C397", "#F6D5B7", "#FAE7D4"],
};

export const THEME_SHADES_LIGHT: Record<ColorTheme, ThemeShadeRamp> = {
  coral: ["#DF8C78", "#E8A08F", "#F0B5A7", "#F7CCC3"],
  ocean: ["#71C5BD", "#8ED3CC", "#ADE1DB", "#CEEEEA"],
  glacier: ["#7EA9E8", "#9CBFF0", "#BDD5F6", "#DDEBFC"],
  mint: ["#8FC999", "#A9D8B2", "#C4E6CB", "#DFF3E4"],
  apricot: ["#E09B58", "#EDB075", "#F5C799", "#FADEC0"],
};

export const getThemeShades = (colorTheme: ColorTheme = "coral", isDark: boolean = true): ThemeShadeRamp => {
  const resolved = resolveColorTheme(colorTheme);
  return isDark ? THEME_SHADES_DARK[resolved] : THEME_SHADES_LIGHT[resolved];
};

export const THEME_DONUT_SHADES_DARK: Record<ColorTheme, string[]> = {
  coral: ["#FAD3CB", "#F1B9AC", "#E8A08F", "#D98876", "#C7725F", "#B45E4C", "#9F4C3B", "#8A3D2E", "#743023", "#5E251A"],
  ocean: ["#D3F0ED", "#B4E3DE", "#8ED3CC", "#71C0B8", "#58ABA3", "#43948C", "#327D76", "#256761", "#1B524D", "#143F3B"],
  glacier: ["#DCE9FA", "#BFD6F6", "#9CBFF0", "#82AAE3", "#6994D4", "#5480C5", "#436BB3", "#34579E", "#284688", "#1F3772"],
  mint: ["#E2F4E6", "#C6E7CD", "#A9D8B2", "#8EC498", "#75AE80", "#5E9869", "#4A8154", "#386B42", "#2A5533", "#1F4126"],
  apricot: ["#FAE7D4", "#F4CCA4", "#EDB075", "#DF9B5B", "#CD8644", "#B87231", "#A15E22", "#8A4D16", "#723D0E", "#5C2F08"],
};

export const THEME_DONUT_SHADES_LIGHT: Record<ColorTheme, string[]> = {
  coral: ["#8D3B2B", "#9E4736", "#AF5442", "#C06451", "#D07561", "#DE8874", "#E89B89", "#EEAEA0", "#F3C0B4", "#F7D1C8"],
  ocean: ["#15544E", "#1D6760", "#267A72", "#328E85", "#40A198", "#52B0A7", "#68BEB6", "#80CBC4", "#98D7D1", "#B1E2DD"],
  glacier: ["#1E447D", "#285392", "#3463A6", "#4275BA", "#5287CA", "#6497D8", "#79A8E2", "#90B9EC", "#A8C9F3", "#C1DAF8"],
  mint: ["#1E5431", "#28673E", "#337A4C", "#408D5B", "#4FA06B", "#60AE7B", "#73BD8C", "#88CB9E", "#9FD8B2", "#B6E4C5"],
  apricot: ["#7D3E12", "#8F4A19", "#A25721", "#B5662B", "#C77738", "#D78949", "#E39B5E", "#ECAD76", "#F2BF90", "#F7D0AC"],
};

export const getDonutSegmentColors = (colorTheme: ColorTheme = "coral", count: number = 10, isDark: boolean = true): string[] => {
  const resolved = resolveColorTheme(colorTheme);
  const ramp = isDark ? THEME_DONUT_SHADES_DARK[resolved] : THEME_DONUT_SHADES_LIGHT[resolved];
  return ramp.slice(0, count);
};

export interface AccentDefinition {
  id: ColorTheme;
  displayName: string;
  accentFill: string;
  lightModeAccentInk: string;
  onAccentText: string;
  darkModeAccentInk: string;
  containerLight: string;
  containerDark: string;
  onContainerLight: string;
  onContainerDark: string;
}

export const COLOR_THEMES: Record<ColorTheme, AccentDefinition> = {
  coral: {
    id: "coral",
    displayName: "Coral",
    accentFill: "#E8A08F",
    lightModeAccentInk: "#965043",
    onAccentText: "#2A1714",
    darkModeAccentInk: "#E8A08F",
    containerLight: "#F9EBE7",
    containerDark: "#3B231E",
    onContainerLight: "#965043",
    onContainerDark: "#F5CBC1",
  },
  ocean: {
    id: "ocean",
    displayName: "Ocean",
    accentFill: "#8ED3CC",
    lightModeAccentInk: "#276862",
    onAccentText: "#102D2A",
    darkModeAccentInk: "#8ED3CC",
    containerLight: "#E5F4F2",
    containerDark: "#1A3B37",
    onContainerLight: "#276862",
    onContainerDark: "#BBE8E3",
  },
  glacier: {
    id: "glacier",
    displayName: "Glacier",
    accentFill: "#9CBFF0",
    lightModeAccentInk: "#315D94",
    onAccentText: "#142438",
    darkModeAccentInk: "#9CBFF0",
    containerLight: "#E8F0FA",
    containerDark: "#1F3147",
    onContainerLight: "#315D94",
    onContainerDark: "#C7DCF8",
  },
  mint: {
    id: "mint",
    displayName: "Mint",
    accentFill: "#A9D8B2",
    lightModeAccentInk: "#326343",
    onAccentText: "#193322",
    darkModeAccentInk: "#A9D8B2",
    containerLight: "#E9F5EC",
    containerDark: "#1F3826",
    onContainerLight: "#326343",
    onContainerDark: "#CEECD4",
  },
  apricot: {
    id: "apricot",
    displayName: "Apricot",
    accentFill: "#EDB075",
    lightModeAccentInk: "#8B4C1F",
    onAccentText: "#302113",
    darkModeAccentInk: "#EDB075",
    containerLight: "#FAF0E4",
    containerDark: "#402816",
    onContainerLight: "#8B4C1F",
    onContainerDark: "#F5D2AD",
  },
};

export const VALID_COLOR_THEMES: ColorTheme[] = ["coral", "ocean", "glacier", "mint", "apricot"];

export const resolveColorTheme = (theme?: string | null): ColorTheme => {
  if (theme && VALID_COLOR_THEMES.includes(theme as ColorTheme)) {
    return theme as ColorTheme;
  }
  return "coral";
};

export const getThemeTokens = (colorTheme: ColorTheme = "coral", isDark: boolean = false): ThemeColors => {
  const resolved = resolveColorTheme(colorTheme);
  const accentDef = COLOR_THEMES[resolved];

  if (isDark) {
    return {
      background: "#000000",
      surface: "#080808",
      surfaceRaised: "#080808",
      surfaceMuted: "#000000",
      textPrimary: "#F5F4F0",
      textSecondary: "#A6A49E",
      textTertiary: "#787670",
      borderSubtle: "#222220",
      borderControl: "#6E6C66",
      accent: accentDef.accentFill,
      accentInk: accentDef.darkModeAccentInk,
      onAccent: accentDef.onAccentText,
      accentContainer: accentDef.containerDark,
      onAccentContainer: accentDef.onContainerDark,
      danger: "#F0A6AF",
      dangerContainer: "#3C252D",
      warning: "#DBC48E",
      warningContainer: "#3D321A",
      success: "#A2CFB3",
      successContainer: "#1E3827",
      chartNeutral: "#222220",
      chartActive: accentDef.accentFill,
      chartSecondary: accentDef.containerDark,
      chartTertiary: "#A6A49E",
      chartTrack: "#000000",
      chartLocked: accentDef.accentFill,
      shades: THEME_SHADES_DARK[resolved],
    };
  }

  return {
    background: "#FAF9F5",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
    surfaceMuted: "#FAF9F5",
    textPrimary: "#181715",
    textSecondary: "#5F5D57",
    textTertiary: "#838079",
    borderSubtle: "#E6E3DA",
    borderControl: "#838079",
    accent: accentDef.accentFill,
    accentInk: accentDef.lightModeAccentInk,
    onAccent: accentDef.onAccentText,
    accentContainer: accentDef.containerLight,
    onAccentContainer: accentDef.onContainerLight,
    danger: "#A43C46",
    dangerContainer: "#FBECEE",
    warning: "#785A21",
    warningContainer: "#FAF2DC",
    success: "#35694F",
    successContainer: "#E5F5EB",
    chartNeutral: "#E6E3DA",
    chartActive: accentDef.accentFill,
    chartSecondary: accentDef.containerLight,
    chartTertiary: "#5F5D57",
    chartTrack: "#FAF9F5",
    chartLocked: accentDef.lightModeAccentInk,
    shades: THEME_SHADES_LIGHT[resolved],
  };
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 24,
  huge: 32,
  pageMargin: 20,
  touchTarget: 40,
  rowVertical: 10,
};

export const radii = {
  xs: 4,
  sm: 6,
  md: 8,
  input: 8,
  button: 8,
  segmented: 8,
  card: 12,
  dialog: 14,
  full: 9999,
};

export const motion = {
  pressResponseMs: 90,
  selectionTransitionMs: 160,
  dialogTransitionMs: 180,
  screenTransitionMs: 160,
  chartUpdateMs: 260,
};

export const typography = {
  heroUsage: {
    fontSize: 32,
    lineHeight: 36,
    fontFamily: "Inter-SemiBold",
  },
  majorMetric: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: "Inter-SemiBold",
  },
  summaryMetric: {
    fontSize: 24,
    lineHeight: 28,
    fontFamily: "Inter-SemiBold",
  },
  screenTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontFamily: "Inter-SemiBold",
  },
  brandTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: "Inter-SemiBold",
  },
  modalTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: "Inter-SemiBold",
  },
  rowTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: "Inter-Medium",
  },
  appName: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: "Inter-Medium",
  },
  sectionHeading: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Inter-Medium",
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Inter-Regular",
  },
  button: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Inter-SemiBold",
  },
  compactButton: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "Inter-SemiBold",
  },
  rowValue: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "Inter-Medium",
  },
  supportingText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: "Inter-Regular",
  },
  subtext: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: "Inter-Regular",
  },
  caption: {
    fontSize: 11,
    lineHeight: 15,
    fontFamily: "Inter-Regular",
  },
  axisLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: "Inter-Medium",
  },
};
