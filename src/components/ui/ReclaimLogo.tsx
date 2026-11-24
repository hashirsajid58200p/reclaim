import React from "react";
import { View, StyleProp, ViewStyle } from "react-native";
import Svg, { Path, Rect, G } from "react-native-svg";
import { useApp } from "../../context/AppContext";
import { resolveColorTheme } from "../../theme/tokens";
import { ColorTheme } from "../../types";

export interface ReclaimLogoProps {
  size?: number;
  /** Optional accent override for the Tilted Flip Hourglass sand & caps. */
  color?: string;
  /** Preview a specific color theme rather than reading the global active theme. */
  colorTheme?: ColorTheme;
  /** Render inside the app's rounded squircle icon frame matching the launcher icon. */
  framed?: boolean;
  /** Whether to draw the frame border stroke around the squircle when framed is true. */
  framedBorder?: boolean;
  variant?: "symbol" | "horizontal";
  accessibilityLabel?: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
}

interface HourglassPalette {
  cardLight: string;
  cardDark: string;
  glassOnLightCard: string;
  glassOnDarkCard: string;
  strokeOnLightCard: string;
  strokeOnDarkCard: string;
  accent: string;
  highlight: string;
}

const HOURGLASS_PALETTES: Record<ColorTheme, HourglassPalette> = {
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

const GLASS_BULB_PATH =
  "M 74.39 86.55 L 156.86 69.02 C 164.6 105.4 134.35 118.17 135.88 134.32 C 141.05 149.71 173.88 149.07 181.61 185.45 L 99.14 202.98 C 91.4 166.6 121.65 153.83 120.12 137.68 C 114.95 122.29 82.12 122.93 74.39 86.55 Z";
const SAND_FILL_PATH =
  "M 86.67 96.61 C 104.68 97.86 133.79 91.67 149.74 83.21 C 152.47 107.98 133.4 119.64 126.45 128.72 C 116.42 123.25 94.25 120.36 86.67 96.61 Z M 112.4 193.83 L 165.77 182.48 C 155.14 168.26 141.72 164.78 134.45 166.32 C 127.17 167.87 116.33 176.51 112.4 193.83 Z";
const GLASS_SHINE_PATH =
  "M 87.62 95.14 C 91.49 113.34 104.47 120.72 110.87 126.96 M 108.69 188.28 C 105.59 173.72 112.28 163.43 115.84 156.33";
const CAPS_PATH =
  "M 65.58 71.94 L 158.97 52.09 C 168.07 50.15 168.07 50.15 170 59.25 C 171.93 68.35 171.93 68.35 162.84 70.28 L 69.44 90.13 C 60.35 92.07 60.35 92.07 58.41 82.97 C 56.48 73.87 56.48 73.87 65.58 71.94 Z M 93.16 201.72 L 186.56 181.87 C 195.65 179.93 195.65 179.93 197.59 189.03 C 199.52 198.13 199.52 198.13 190.42 200.06 L 97.03 219.91 C 87.93 221.85 87.93 221.85 86 212.75 C 84.07 203.65 84.07 203.65 93.16 201.72 Z";
const SPARKS_PATH =
  "M 83.27 56.77 L 72.64 42.55 M 109.44 48.67 L 105.57 30.48 M 136.64 45.42 L 140.56 28.11";

/**
 * Renders the approved -12deg tilted Flip Hourglass Reclaim brand mark synced to the active theme.
 */
export const ReclaimLogo: React.FC<ReclaimLogoProps> = ({
  size = 28,
  color,
  colorTheme: colorThemeOverride,
  framed = false,
  framedBorder = true,
  accessibilityLabel = "Reclaim",
  accessible = true,
  style,
}) => {
  const { tokens, effectiveTheme, colorTheme } = useApp();
  const isDark = effectiveTheme === "dark";
  const resolved = resolveColorTheme(colorThemeOverride ?? colorTheme);
  const palette = HOURGLASS_PALETTES[resolved];

  // Contrast inversion mirrors launcher icon: dark app UI pairs with light icon card; light app UI pairs with dark icon card.
  const useLightCardStyle = isDark;
  const cardBg = useLightCardStyle ? palette.cardLight : palette.cardDark;
  const glassFill = useLightCardStyle ? palette.glassOnLightCard : palette.glassOnDarkCard;
  const strokeColor = useLightCardStyle ? palette.strokeOnLightCard : palette.strokeOnDarkCard;
  const accentFill = color ?? palette.accent;
  const cornerRadius = Math.round(256 * 0.24);

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible={accessible}
      accessibilityRole={accessible ? "image" : "none"}
      accessibilityLabel={accessible ? accessibilityLabel : undefined}
      importantForAccessibility={accessible ? "yes" : "no-hide-descendants"}
    >
      <Svg width={size} height={size} viewBox="0 0 256 256">
        {framed && (
          <Rect
            x={4}
            y={4}
            width={248}
            height={248}
            rx={cornerRadius}
            fill={cardBg}
            stroke={framedBorder ? tokens.borderSubtle : "none"}
            strokeWidth={framedBorder ? 6 : 0}
          />
        )}
        <G transform={framed ? "translate(23 23) scale(0.82)" : undefined}>
          <Path
            d={GLASS_BULB_PATH}
            fill={glassFill}
            stroke={strokeColor}
            strokeWidth={8}
            strokeLinejoin="round"
          />
          <Path d={SAND_FILL_PATH} fill={accentFill} />
          <Path
            d={GLASS_SHINE_PATH}
            fill="none"
            stroke={palette.highlight}
            strokeWidth={4.16}
            strokeLinecap="round"
          />
          <Path
            d={CAPS_PATH}
            fill={accentFill}
            stroke={strokeColor}
            strokeWidth={8}
            strokeLinejoin="round"
          />
          <Path
            d={SPARKS_PATH}
            fill="none"
            stroke={accentFill}
            strokeWidth={7.52}
            strokeLinecap="round"
          />
        </G>
      </Svg>
    </View>
  );
};
