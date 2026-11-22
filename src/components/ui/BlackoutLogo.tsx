import React from "react";
import { View, Text, StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useApp } from "../../context/AppContext";

export interface BlackoutLogoProps {
  size?: number;
  /** Optional accent override for the inner eclipse disc. */
  color?: string;
  variant?: "symbol" | "horizontal";
  accessibilityLabel?: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
}

const CRESCENT_PATH = "M128 28C73 28 28 73 28 128C28 183 73 228 128 228C150 228 172 221 189 208C126 211 81 177 81 128C81 79 126 45 189 48C172 35 150 28 128 28Z";
const CORE_PATH = "M227 128A62 62 0 1 1 103 128A62 62 0 1 1 227 128Z";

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
        <Path d={CRESCENT_PATH} fill={tokens.textPrimary} />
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
