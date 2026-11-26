import { ColorTheme } from "../types";

/**
 * Reclaim Semantic Design Tokens
 * 
 * Five-theme personalization system:
 * - Glacier (Default)
 * - Coral
 * - Ocean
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
  coral: ["#F8DAD3", "#F4C7BD", "#F0B4A7", "#EBA292", "#E5907D", "#DF7F69", "#D96E56", "#D25D42", "#C84E32", "#B1472F"],
  ocean: ["#D3F3F0", "#BDECE8", "#A7E6E0", "#91DFD8", "#7CD9D0", "#66D2C8", "#50CCBF", "#3BC5B7", "#34AFA3", "#2E998E"],
  glacier: ["#D2E2F9", "#BCD4F6", "#A7C6F3", "#92B8EF", "#7DABEA", "#699DE6", "#548FE1", "#4181DC", "#2D74D6", "#2868C3"],
  mint: ["#D5F1DB", "#C0EAC9", "#ACE3B7", "#97DCA5", "#82D493", "#6ECD81", "#59C66F", "#45BE5D", "#3CAC52", "#359749"],
  apricot: ["#F9E5D2", "#F6D7BB", "#F2CAA5", "#EEBD8F", "#EAAF79", "#E5A264", "#E0954F", "#DA883A", "#D27A29", "#BA6E26"],
};

export const THEME_DONUT_SHADES_LIGHT: Record<ColorTheme, string[]> = {
  coral: ["#A94832", "#BC4E35", "#CA563C", "#D1634B", "#D7715A", "#DD7F6A", "#E28D7A", "#E89C8B", "#ECAA9B", "#F0B9AD"],
  ocean: ["#2C8C82", "#319F94", "#37B2A5", "#3DC4B6", "#4FCABE", "#61D0C5", "#74D6CC", "#86DCD3", "#99E2DA", "#ABE7E1"],
  glacier: ["#2A62B2", "#2C6CC5", "#3476D3", "#4582D9", "#568EDE", "#679BE3", "#79A7E7", "#8AB3EC", "#9DBFEF", "#AFCBF3"],
  mint: ["#348945", "#3A9B4D", "#3FAD55", "#47BD5F", "#58C46D", "#68CB7C", "#79D28B", "#8BD99A", "#9CDFA9", "#AEE5B9"],
  apricot: ["#B06927", "#C37429", "#D57E2D", "#DA8A3E", "#DF954F", "#E4A061", "#E8AB73", "#ECB785", "#F0C297", "#F3CDAA"],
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
  touchTarget: 44,
  rowVertical: 10,
};

export const radii = {
  xs: 4,
  sm: 6,
  md: 10,
  input: 12,
  button: 14,
  segmented: 10,
  card: 16,
  heroCard: 18,
  dialog: 20,
  sheet: 22,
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
    textTertiary: "#9C8F8B",
    inactiveDot: "#3F3532",
    track: "#342B29",
    placeholder: "#9C8F8B",
    outline: "#F7F2F0",
  },
  ocean: {
    canvas: "#151D1C",
    surface: "#1D2726",
    elevated: "#23302E",
    border: "#2D3C3A",
    textPrimary: "#F0F6F5",
    textSecondary: "#A0B0AE",
    textTertiary: "#879A98",
    inactiveDot: "#314240",
    track: "#293836",
    placeholder: "#879A98",
    outline: "#F0F6F5",
  },
  glacier: {
    canvas: "#161A22",
    surface: "#1F242F",
    elevated: "#262C3A",
    border: "#30384A",
    textPrimary: "#F0F4FA",
    textSecondary: "#A1AAB8",
    textTertiary: "#8A94A6",
    inactiveDot: "#353E52",
    track: "#2C3445",
    placeholder: "#8A94A6",
    outline: "#F0F4FA",
  },
  mint: {
    canvas: "#161D18",
    surface: "#1E2721",
    elevated: "#243028",
    border: "#2E3D33",
    textPrimary: "#F0F7F2",
    textSecondary: "#A1B0A6",
    textTertiary: "#88998E",
    inactiveDot: "#34443A",
    track: "#2A382F",
    placeholder: "#88998E",
    outline: "#F0F7F2",
  },
  apricot: {
    canvas: "#1E1A15",
    surface: "#27221B",
    elevated: "#2F2920",
    border: "#393127",
    textPrimary: "#F7F3EE",
    textSecondary: "#B3AAA0",
    textTertiary: "#9C9288",
    inactiveDot: "#40372C",
    track: "#342D23",
    placeholder: "#9C9288",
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
    textTertiary: "#70635F",
    inactiveDot: "#DFCEC8",
    track: "#EADAD4",
    placeholder: "#70635F",
    outline: "#1C1716",
  },
  ocean: {
    canvas: "#EDF7F6",
    surface: "#FAFEFD",
    elevated: COLOR_THEMES.ocean.containerLight,
    border: "#CFE5E3",
    textPrimary: "#141C1B",
    textSecondary: "#4F6361",
    textTertiary: "#5B716F",
    inactiveDot: "#C2DCDA",
    track: "#D2E7E5",
    placeholder: "#5B716F",
    outline: "#141C1B",
  },
  glacier: {
    canvas: "#EEF4FB",
    surface: "#FBFDFF",
    elevated: COLOR_THEMES.glacier.containerLight,
    border: "#D2DFF0",
    textPrimary: "#151922",
    textSecondary: "#525D70",
    textTertiary: "#606B7E",
    inactiveDot: "#C4D3E8",
    track: "#D4E1F2",
    placeholder: "#606B7E",
    outline: "#151922",
  },
  mint: {
    canvas: "#EEF7F0",
    surface: "#FAFEFB",
    elevated: COLOR_THEMES.mint.containerLight,
    border: "#D0E5D5",
    textPrimary: "#141D17",
    textSecondary: "#506356",
    textTertiary: "#5C7162",
    inactiveDot: "#C2DEC8",
    track: "#D2E8D7",
    placeholder: "#5C7162",
    outline: "#141D17",
  },
  apricot: {
    canvas: "#FAF3E8",
    surface: "#FFFDF9",
    elevated: COLOR_THEMES.apricot.containerLight,
    border: "#EAE0D0",
    textPrimary: "#1C1915",
    textSecondary: "#635B52",
    textTertiary: "#6F655B",
    inactiveDot: "#DFD3C1",
    track: "#EAE0D0",
    placeholder: "#6F655B",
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

export interface HourglassLogoPalette {
  cardLight: string;
  cardDark: string;
  glassOnLightCard: string;
  glassOnDarkCard: string;
  strokeOnLightCard: string;
  strokeOnDarkCard: string;
  accent: string;
  highlight: string;
}

export const HOURGLASS_LOGO_PALETTES: Record<ColorTheme, HourglassLogoPalette> = {
  glacier: {
    cardLight: "#EEF4FB",
    cardDark: "#1F3147",
    glassOnLightCard: "#FBFDFF",
    glassOnDarkCard: "#263B54",
    strokeOnLightCard: "#151922",
    strokeOnDarkCard: "#F0F4FA",
    accent: "#5B9BF0",
    highlight: "#DCEBFF",
  },
  coral: {
    cardLight: "#FAF0EC",
    cardDark: "#3B231E",
    glassOnLightCard: "#FFFDFC",
    glassOnDarkCard: "#472C26",
    strokeOnLightCard: "#1C1716",
    strokeOnDarkCard: "#F7F2F0",
    accent: "#F16647",
    highlight: "#FFD6CE",
  },
  ocean: {
    cardLight: "#EDF7F6",
    cardDark: "#1A3B37",
    glassOnLightCard: "#FAFEFD",
    glassOnDarkCard: "#224A45",
    strokeOnLightCard: "#141C1B",
    strokeOnDarkCard: "#F0F6F5",
    accent: "#3DB5A9",
    highlight: "#CCF0EC",
  },
  mint: {
    cardLight: "#EEF7F0",
    cardDark: "#1F3826",
    glassOnLightCard: "#FAFEFB",
    glassOnDarkCard: "#274730",
    strokeOnLightCard: "#141D17",
    strokeOnDarkCard: "#F0F7F2",
    accent: "#54B86B",
    highlight: "#D4F2DB",
  },
  apricot: {
    cardLight: "#FAF3E8",
    cardDark: "#402816",
    glassOnLightCard: "#FFFDF9",
    glassOnDarkCard: "#4D321D",
    strokeOnLightCard: "#1C1915",
    strokeOnDarkCard: "#F7F3EE",
    accent: "#EB9440",
    highlight: "#FCE6CE",
  },
};

export const RECLAIM_HOURGLASS_PATHS = {
  glassBulb:
    "M 74.39 86.55 L 156.86 69.02 C 164.6 105.4 134.35 118.17 135.88 134.32 C 141.05 149.71 173.88 149.07 181.61 185.45 L 99.14 202.98 C 91.4 166.6 121.65 153.83 120.12 137.68 C 114.95 122.29 82.12 122.93 74.39 86.55 Z",
  sandFill:
    "M 86.67 96.61 C 104.68 97.86 133.79 91.67 149.74 83.21 C 152.47 107.98 133.4 119.64 126.45 128.72 C 116.42 123.25 94.25 120.36 86.67 96.61 Z M 112.4 193.83 L 165.77 182.48 C 155.14 168.26 141.72 164.78 134.45 166.32 C 127.17 167.87 116.33 176.51 112.4 193.83 Z",
  glassShine:
    "M 87.62 95.14 C 91.49 113.34 104.47 120.72 110.87 126.96 M 108.69 188.28 C 105.59 173.72 112.28 163.43 115.84 156.33",
  caps:
    "M 65.58 71.94 L 158.97 52.09 C 168.07 50.15 168.07 50.15 170 59.25 C 171.93 68.35 171.93 68.35 162.84 70.28 L 69.44 90.13 C 60.35 92.07 60.35 92.07 58.41 82.97 C 56.48 73.87 56.48 73.87 65.58 71.94 Z M 93.16 201.72 L 186.56 181.87 C 195.65 179.93 195.65 179.93 197.59 189.03 C 199.52 198.13 199.52 198.13 190.42 200.06 L 97.03 219.91 C 87.93 221.85 87.93 221.85 86 212.75 C 84.07 203.65 84.07 203.65 93.16 201.72 Z",
  sparks:
    "M 83.27 56.77 L 72.64 42.55 M 109.44 48.67 L 105.57 30.48 M 136.64 45.42 L 140.56 28.11",
};

/** Contrast inversion mirrors launcher icon: dark UI pairs with light icon card; light UI pairs with dark icon card. */
export const getReclaimLogoColors = (colorTheme: ColorTheme = "glacier", isDark: boolean = false) => {
  const palette = HOURGLASS_LOGO_PALETTES[resolveColorTheme(colorTheme)];
  return {
    cardBg: isDark ? palette.cardLight : palette.cardDark,
    glassFill: isDark ? palette.glassOnLightCard : palette.glassOnDarkCard,
    strokeColor: isDark ? palette.strokeOnLightCard : palette.strokeOnDarkCard,
    accentFill: palette.accent,
    highlight: palette.highlight,
  };
};
