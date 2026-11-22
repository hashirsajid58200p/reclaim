import React from "react";
import { View, Text, StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useApp } from "../../context/AppContext";

export interface BlackoutLogoProps {
  size?: number;
  /** Optional accent override for the central singularity core. */
  color?: string;
  variant?: "symbol" | "horizontal";
  accessibilityLabel?: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
}

const HORIZON_PATH =
  "M23.68 155.95Q38.74 142.60 48.02 129.76A80 80 0 0 1 198.15 89.53Q212.60 96.01 232.32 100.05Q217.26 113.40 207.98 126.24A80 80 0 0 1 57.85 166.47Q43.40 159.99 23.68 155.95Z M180.60 103.55A58 58 0 0 0 70.23 133.13L92.01 127.29A36 36 0 0 1 158.82 109.39Z M75.40 152.45A58 58 0 0 0 185.77 122.87L163.99 128.71A36 36 0 0 1 97.18 146.61Z";
const CORE_PATH = "M164.2 128A36.2 36.2 0 1 1 91.8 128A36.2 36.2 0 1 1 164.2 128Z";

export const BlackoutLogo: React.FC<BlackoutLogoProps> = ({
  size = 24, color, variant = "symbol", accessibilityLabel = "Blackout", accessible = true, style,
}) => {
  const { tokens } = useApp();
  return (
    <View
      style={[{ flexDirection: "row", alignItems: "center", ...(variant === "symbol" ? { width: size, height: size } : {}) }, style]}
      accessible={accessible}
      accessibilityRole={accessible ? "image" : "none"}
      accessibilityLabel={accessible ? accessibilityLabel : undefined}
      importantForAccessibility={accessible ? "yes" : "no-hide-descendants"}
    >
      <Svg width={size} height={size} viewBox="0 0 256 256">
        <Path d={HORIZON_PATH} fill={tokens.textPrimary} fillRule="evenodd" />
        <Path d={CORE_PATH} fill={color ?? tokens.accent} />
      </Svg>
      {variant === "horizontal" && (
        <Text style={{ marginLeft: size * 0.35, fontFamily: "Inter-SemiBold", fontSize: size * 0.78, color: tokens.textPrimary, includeFontPadding: false }}>
          Blackout
        </Text>
      )}
    </View>
  );
};
