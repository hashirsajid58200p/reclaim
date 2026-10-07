/**
 * Blackout Semantic Design Tokens
 * 
 * "Quiet focus utility"
 * Restrained neutral slate surfaces, clear typography, and a single muted teal accent.
 */

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  borderSubtle: string;
  accent: string;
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
  chartLocked: string;
}

export const lightTokens: ThemeColors = {
  background: "#F7F8FA",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceMuted: "#EEF1F4",
  textPrimary: "#172027",
  textSecondary: "#53616C",
  borderSubtle: "#DCE2E7",
  accent: "#2F6F68",
  onAccent: "#FFFFFF",
  accentContainer: "#E3EFEC",
  onAccentContainer: "#244F49",
  danger: "#A33D45",
  dangerContainer: "#FCECEE",
  warning: "#8A5B20",
  warningContainer: "#FAF0E3",
  success: "#28704D",
  successContainer: "#E6F4ED",
  chartNeutral: "#DCE2E7",
  chartActive: "#2F6F68",
  chartLocked: "#A33D45",
};

export const darkTokens: ThemeColors = {
  background: "#121619",
  surface: "#1B2126",
  surfaceRaised: "#242C32",
  surfaceMuted: "#20282E",
  textPrimary: "#EDF1F4",
  textSecondary: "#B1BDC6",
  borderSubtle: "#35424B",
  accent: "#91C8BE",
  onAccent: "#102A26",
  accentContainer: "#213C37",
  onAccentContainer: "#C4E8DF",
  danger: "#F0ADB3",
  dangerContainer: "#3D2024",
  warning: "#F3C078",
  warningContainer: "#3D2E1A",
  success: "#86D2A3",
  successContainer: "#1C3627",
  chartNeutral: "#35424B",
  chartActive: "#91C8BE",
  chartLocked: "#F0ADB3",
};

export const getThemeTokens = (isDark: boolean): ThemeColors => {
  return isDark ? darkTokens : lightTokens;
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  pageMargin: 20,
  touchTarget: 48,
};

export const radii = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 12,
  xl: 16,
  full: 9999,
};

export const motion = {
  pressFeedbackMs: 90,
  stateChangeMs: 180,
  dialogTransitionMs: 200,
  progressEasingMs: 250,
};

export const typography = {
  screenTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: "WorkSans_600SemiBold",
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontFamily: "WorkSans_600SemiBold",
  },
  metricLarge: {
    fontSize: 36,
    lineHeight: 44,
    fontFamily: "SpaceMono_400Regular",
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: "WorkSans_400Regular",
  },
  bodyMedium: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: "WorkSans_400Regular",
  },
  buttonLabel: {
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
