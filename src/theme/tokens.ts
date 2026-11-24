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

export const getThemeShades = (colorTheme: ColorTheme = "glacier", isDark: boolean = true): ThemeShadeRamp => {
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
  coral: ["#D46F5A", "#DB7C68", "#E18976", "#E79785", "#EC9F8F", "#EFAB9D", "#F2B7AB", "#F5C3B9", "#F7CFC7", "#FADCD6"],
  ocean: ["#3FA99F", "#4DB4AA", "#5BBFB5", "#6BC8BF", "#7CD1C9", "#8EDAD3", "#A1E2DC", "#B5EAE5", "#C8F1ED", "#DCF7F4"],
  glacier: ["#5687D4", "#6493DC", "#729FE3", "#81ABE9", "#90B7EE", "#A0C3F3", "#B0CEF6", "#C0D9F8", "#D0E3FA", "#E0EDFC"],
  mint: ["#4DA666", "#5CB274", "#6CBD82", "#7CC890", "#8DD29F", "#9EDCAD", "#AFE5BC", "#C0EDCA", "#D0F4D8", "#E1FAEA"],
  apricot: ["#D18038", "#D98C47", "#E09756", "#E6A366", "#ECAF77", "#F0BA88", "#F4C699", "#F7D1AB", "#FADCBD", "#FCE6D0"],
};

export const getDonutSegmentColors = (colorTheme: ColorTheme = "glacier", count: number = 10, isDark: boolean = true): string[] => {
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

export const VALID_COLOR_THEMES: ColorTheme[] = ["glacier", "coral", "ocean", "mint", "apricot"];

export const resolveColorTheme = (theme?: string | null): ColorTheme => {
  if (theme && VALID_COLOR_THEMES.includes(theme as ColorTheme)) {
    return theme as ColorTheme;
  }
  return "glacier";
};

export const getThemeTokens = (colorTheme: ColorTheme = "glacier", isDark: boolean = false): ThemeColors => {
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

export interface ThemeSurfaces {
  canvas: string;
  surface: string;
  elevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  inactiveDot: string;
  track: string;
  placeholder: string;
  outline: string;
}

export const THEME_SURFACES_DARK: Record<ColorTheme, ThemeSurfaces> = {
  coral: {
    canvas: "#1D1817",
    surface: "#26201E",
    elevated: "#2E2624",
    border: "#382E2B",
    textPrimary: "#F7F2F0",
    textSecondary: "#B3A6A2",
    textTertiary: "#8A7D79",
    inactiveDot: "#3F3532",
    track: "#342B29",
    placeholder: "#8A7D79",
    outline: "#F7F2F0",
  },
  ocean: {
    canvas: "#151D1C",
    surface: "#1D2726",
    elevated: "#23302E",
    border: "#2D3C3A",
    textPrimary: "#F0F6F5",
    textSecondary: "#A0B0AE",
    textTertiary: "#768987",
    inactiveDot: "#314240",
    track: "#293836",
    placeholder: "#768987",
    outline: "#F0F6F5",
  },
  glacier: {
    canvas: "#161A22",
    surface: "#1F242F",
    elevated: "#262C3A",
    border: "#30384A",
    textPrimary: "#F0F4FA",
    textSecondary: "#A1AAB8",
    textTertiary: "#778191",
    inactiveDot: "#353E52",
    track: "#2C3445",
    placeholder: "#778191",
    outline: "#F0F4FA",
  },
  mint: {
    canvas: "#161D18",
    surface: "#1E2721",
    elevated: "#243028",
    border: "#2E3D33",
    textPrimary: "#F0F7F2",
    textSecondary: "#A1B0A6",
    textTertiary: "#77877D",
    inactiveDot: "#34443A",
    track: "#2A382F",
    placeholder: "#77877D",
    outline: "#F0F7F2",
  },
  apricot: {
    canvas: "#1E1A15",
    surface: "#27221B",
    elevated: "#2F2920",
    border: "#393127",
    textPrimary: "#F7F3EE",
    textSecondary: "#B3AAA0",
    textTertiary: "#8A8076",
    inactiveDot: "#40372C",
    track: "#342D23",
    placeholder: "#8A8076",
    outline: "#F7F3EE",
  },
};

export const THEME_SURFACES_LIGHT: Record<ColorTheme, ThemeSurfaces> = {
  coral: {
    canvas: "#FAF0EC",
    surface: "#FFFDFC",
    elevated: COLOR_THEMES.coral.containerLight,
    border: "#EADAD4",
    textPrimary: "#1C1716",
    textSecondary: "#635855",
    textTertiary: "#8C7F7B",
    inactiveDot: "#DFCEC8",
    track: "#EADAD4",
    placeholder: "#8C7F7B",
    outline: "#1C1716",
  },
  ocean: {
    canvas: "#EDF7F6",
    surface: "#FAFEFD",
    elevated: COLOR_THEMES.ocean.containerLight,
    border: "#CFE5E3",
    textPrimary: "#141C1B",
    textSecondary: "#4F6361",
    textTertiary: "#798E8C",
    inactiveDot: "#C2DCDA",
    track: "#D2E7E5",
    placeholder: "#798E8C",
    outline: "#141C1B",
  },
  glacier: {
    canvas: "#EEF4FB",
    surface: "#FBFDFF",
    elevated: COLOR_THEMES.glacier.containerLight,
    border: "#D2DFF0",
    textPrimary: "#151922",
    textSecondary: "#525D70",
    textTertiary: "#7C879B",
    inactiveDot: "#C4D3E8",
    track: "#D4E1F2",
    placeholder: "#7C879B",
    outline: "#151922",
  },
  mint: {
    canvas: "#EEF7F0",
    surface: "#FAFEFB",
    elevated: COLOR_THEMES.mint.containerLight,
    border: "#D0E5D5",
    textPrimary: "#141D17",
    textSecondary: "#506356",
    textTertiary: "#7A8E80",
    inactiveDot: "#C2DEC8",
    track: "#D2E8D7",
    placeholder: "#7A8E80",
    outline: "#141D17",
  },
  apricot: {
    canvas: "#FAF3E8",
    surface: "#FFFDF9",
    elevated: COLOR_THEMES.apricot.containerLight,
    border: "#EAE0D0",
    textPrimary: "#1C1915",
    textSecondary: "#635B52",
    textTertiary: "#8C8277",
    inactiveDot: "#DFD3C1",
    track: "#EAE0D0",
    placeholder: "#8C8277",
    outline: "#1C1915",
  },
};

export const getThemeSurfaces = (
  colorTheme: ColorTheme = "glacier",
  isDark: boolean = false
): ThemeSurfaces => {
  const resolved = resolveColorTheme(colorTheme);
  return isDark ? THEME_SURFACES_DARK[resolved] : THEME_SURFACES_LIGHT[resolved];
};

export const getAvatarOutlineColor = (
  colorTheme: ColorTheme = "glacier",
  isDark: boolean = false
): string => {
  const resolved = resolveColorTheme(colorTheme);
  return isDark ? THEME_SHADES_DARK[resolved][2] : COLOR_THEMES[resolved].containerDark;
};
