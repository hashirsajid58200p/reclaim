/**
 * Blackout Semantic Design Tokens
 * 
 * Design Idea: "Space for Attention"
 * Restrained charcoal surfaces, balanced negative space, clear alignment,
 * and a single desaturated blue accent (#385D86 / #A3BFE1).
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
  accent: string;
  onAccent: string;
  accentContainer: string;
  onAccentContainer: string;
  danger: string;
  dangerContainer: string;
  warning: string;
  success: string;
  chartNeutral: string;
  chartActive: string;
  chartLocked: string;
}

export const lightTokens: ThemeColors = {
  background: "#F5F7FA",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceMuted: "#EAF0F6",
  textPrimary: "#17212F",
  textSecondary: "#526174",
  textTertiary: "#66758A",
  borderSubtle: "#DFE5ED",
  accent: "#385D86",
  onAccent: "#FFFFFF",
  accentContainer: "#E5EDF7",
  onAccentContainer: "#27496F",
  danger: "#A43C46",
  dangerContainer: "#FBECEE",
  warning: "#785A21",
  success: "#35694F",
  chartNeutral: "#DFE5ED",
  chartActive: "#385D86",
  chartLocked: "#A43C46",
};

export const darkTokens: ThemeColors = {
  background: "#11151B",
  surface: "#1A2029",
  surfaceRaised: "#232C38",
  surfaceMuted: "#202936",
  textPrimary: "#EDF2F8",
  textSecondary: "#B3BECE",
  textTertiary: "#8F9DB0",
  borderSubtle: "#303C4D",
  accent: "#A3BFE1",
  onAccent: "#14283F",
  accentContainer: "#243A54",
  onAccentContainer: "#D7E7FC",
  danger: "#F0A6AF",
  dangerContainer: "#3C252D",
  warning: "#DBC48E",
  success: "#A2CFB3",
  chartNeutral: "#303C4D",
  chartActive: "#A3BFE1",
  chartLocked: "#F0A6AF",
};

export const getThemeTokens = (isDark: boolean): ThemeColors => {
  return isDark ? darkTokens : lightTokens;
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  huge: 40,
  pageMargin: 20,
  touchTarget: 48,
  rowVertical: 16,
};

export const radii = {
  xs: 4,
  sm: 6,
  md: 8,
  input: 12,
  button: 12,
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
    fontFamily: "WorkSans_600SemiBold",
  },
  heroUsage: {
    fontSize: 44,
    lineHeight: 52,
    fontFamily: "WorkSans_500Medium",
  },
  sectionHeading: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: "WorkSans_600SemiBold",
  },
  appName: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: "WorkSans_500Medium",
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: "WorkSans_400Regular",
  },
  supportingText: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: "WorkSans_400Regular",
  },
  button: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "WorkSans_600SemiBold",
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "WorkSans_400Regular",
  },
};
