import { ColorTheme } from "../types";

/**
 * Blackout Semantic Design Tokens
 * 
 * Five-theme personalization system:
 * - Coral (Default)
 * - Ocean
 * - Glacier
 * - Mint
 * - Apricot
 * 
 * Paired with Shared Neutrals:
 * - Light Mode: Warm cream canvas (#FAF9F5), clean white surfaces (#FFFFFF), warm stone muted (#F2F0E9)
 * - Dark Mode: Pure black canvas (#000000), refined dark surfaces (#0A0A0A / #141413), warm stone neutrals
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
  coral: ["#E8A08F", "#D9826F", "#F2B8AC", "#C66854", "#F7CCC3", "#AD5240", "#FADBD3", "#943D2D", "#FDEBE7", "#7D3022"],
  ocean: ["#8ED3CC", "#6FBDB5", "#AEE3DE", "#55A69D", "#C8EFEA", "#3D8E85", "#DEF7F4", "#2A756C", "#EEFAF8", "#1A5C54"],
  glacier: ["#9CBFF0", "#7FA6E0", "#B9D4F6", "#648DCF", "#D2E4FA", "#4C75BE", "#E4EFFC", "#365EAC", "#F2F7FD", "#23499A"],
  mint: ["#A9D8B2", "#8FC299", "#C3E5CB", "#73AB7E", "#D8EFE0", "#599464", "#EAF7EF", "#427D4D", "#F4FBF6", "#2D6638"],
  apricot: ["#EDB075", "#D99757", "#F5C799", "#C27E3B", "#FADDBE", "#AA6624", "#FCEEE0", "#915012", "#FFF7F0", "#783D06"],
};

export const THEME_DONUT_SHADES_LIGHT: Record<ColorTheme, string[]> = {
  coral: ["#C66854", "#E8A08F", "#AD5240", "#F0B5A7", "#943D2D", "#F7CCC3", "#7D3022", "#FADBD3", "#632419", "#FDEBE7"],
  ocean: ["#489990", "#8ED3CC", "#358178", "#ADE1DB", "#246A61", "#CEEEEA", "#17524A", "#DEF7F4", "#0C3C35", "#EEFAF8"],
  glacier: ["#5883C6", "#9CBFF0", "#426DAE", "#BDD5F6", "#2F5796", "#DDEBFC", "#1E417D", "#E4EFFC", "#102D65", "#F2F7FD"],
  mint: ["#659F71", "#A9D8B2", "#4F875B", "#C4E6CB", "#3B6E45", "#DFF3E4", "#285631", "#EAF7EF", "#183F20", "#F4FBF6"],
  apricot: ["#C27E3B", "#EDB075", "#A86524", "#F5C799", "#8E4C10", "#FADEC0", "#743603", "#FCEEE0", "#5B2400", "#FFF7F0"],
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
      surface: "#0A0A0A",
      surfaceRaised: "#141413",
      surfaceMuted: "#1B1B19",
      textPrimary: "#F5F4F0",
      textSecondary: "#A6A49E",
      textTertiary: "#787670",
      borderSubtle: "#232320",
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
      chartNeutral: "#2A2A27",
      chartActive: accentDef.accentFill,
      chartSecondary: "#9F9D98",
      chartTertiary: "#A6A49E",
      chartTrack: "#232320",
      chartLocked: accentDef.accentFill,
      shades: THEME_SHADES_DARK[resolved],
    };
  }

  return {
    background: "#FAF9F5",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
    surfaceMuted: "#F2F0E9",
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
    chartSecondary: "#8F8D88",
    chartTertiary: "#C8C5BC",
    chartTrack: "#EAE7DF",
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
  section: 28,
  huge: 32,
  pageMargin: 20,
  touchTarget: 48,
  rowVertical: 14,
};

export const radii = {
  xs: 4,
  sm: 6,
  md: 8,
  input: 12,
  button: 12,
  segmented: 12,
  card: 16,
  dialog: 20,
  full: 9999,
};

export const motion = {
  pressResponseMs: 90,
  selectionTransitionMs: 160,
  dialogTransitionMs: 220,
  screenTransitionMs: 220,
  chartUpdateMs: 260,
};

export const typography = {
  screenTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: "Inter-SemiBold",
  },
  majorMetric: {
    fontSize: 36,
    lineHeight: 44,
    fontFamily: "Inter-SemiBold",
  },
  heroUsage: {
    fontSize: 40,
    lineHeight: 48,
    fontFamily: "Inter-SemiBold",
  },
  sectionHeading: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: "Inter-SemiBold",
  },
  appName: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: "Inter-Medium",
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: "Inter-Regular",
  },
  supportingText: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: "Inter-Regular",
  },
  button: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "Inter-SemiBold",
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "Inter-Regular",
  },
};
