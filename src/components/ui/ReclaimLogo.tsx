import React from "react";
import { View, StyleProp, ViewStyle } from "react-native";
import Svg, { Path, Rect, G } from "react-native-svg";
import { useThemeTokens } from "../../context/AppContext";
import { getReclaimLogoColors, getThemeSurfaces, RECLAIM_HOURGLASS_PATHS, resolveColorTheme } from "../../theme/tokens";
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
  accessibilityLabel?: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Renders the approved -12deg tilted Flip Hourglass Reclaim brand mark synced to the active theme.
 */
export const ReclaimLogo: React.FC<ReclaimLogoProps> = React.memo(({
  size = 28,
  color,
  colorTheme: colorThemeOverride,
  framed = false,
  framedBorder = true,
  accessibilityLabel = "Reclaim",
  accessible = true,
  style,
}) => {
  const { effectiveTheme, colorTheme } = useThemeTokens();
  const isDark = effectiveTheme === "dark";
  const resolved = resolveColorTheme(colorThemeOverride ?? colorTheme);
  const logoColors = getReclaimLogoColors(resolved, isDark);
  const themeSurfaces = getThemeSurfaces(resolved, isDark);

  const cardBg = logoColors.cardBg;
  const glassFill = logoColors.glassFill;
  const strokeColor = logoColors.strokeColor;
  const accentFill = color ?? logoColors.accentFill;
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
            stroke={framedBorder ? themeSurfaces.border : "none"}
            strokeWidth={framedBorder ? 6 : 0}
          />
        )}
        <G transform={framed ? "translate(23 23) scale(0.82)" : undefined}>
          <Path
            d={RECLAIM_HOURGLASS_PATHS.glassBulb}
            fill={glassFill}
            stroke={strokeColor}
            strokeWidth={8}
            strokeLinejoin="round"
          />
          <Path d={RECLAIM_HOURGLASS_PATHS.sandFill} fill={accentFill} />
          <Path
            d={RECLAIM_HOURGLASS_PATHS.glassShine}
            fill="none"
            stroke={logoColors.highlight}
            strokeWidth={4.16}
            strokeLinecap="round"
          />
          <Path
            d={RECLAIM_HOURGLASS_PATHS.caps}
            fill={accentFill}
            stroke={strokeColor}
            strokeWidth={8}
            strokeLinejoin="round"
          />
          <Path
            d={RECLAIM_HOURGLASS_PATHS.sparks}
            fill="none"
            stroke={accentFill}
            strokeWidth={7.52}
            strokeLinecap="round"
          />
        </G>
      </Svg>
    </View>
  );
});
