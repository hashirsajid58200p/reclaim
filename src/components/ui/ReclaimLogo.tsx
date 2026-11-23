import React from "react";
import { View, StyleProp, ViewStyle } from "react-native";
import Svg, { Path, Circle, Rect, G } from "react-native-svg";
import { useApp } from "../../context/AppContext";

export interface ReclaimLogoProps {
  size?: number;
  /** Optional accent override for the Cat Mug mark. */
  color?: string;
  variant?: "symbol" | "horizontal";
  accessibilityLabel?: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
}

const CAT_MUG_PATH =
  "M 44 44 C 52 44 65 56 76 70 H 136 C 147 56 160 44 168 44 C 174 44 176 56 176 74 V 88 A 42 42 0 0 1 176 172 A 48 48 0 0 1 128 208 H 84 A 48 48 0 0 1 36 160 V 74 C 36 56 38 44 44 44 Z M 176 108 A 22 22 0 0 1 176 152 Z M 80 112 A 8 12 0 1 0 80 136 A 8 12 0 1 0 80 112 Z M 132 112 A 8 12 0 1 0 132 136 A 8 12 0 1 0 132 112 Z M 106 140 C 113 140 116 142.5 116 146 C 116 149 113 151 109.5 151.5 V 155 C 109.5 159 117 160 120 155 A 4.5 4.5 0 0 1 128 159 C 123 167 111 169 106 162 C 101 169 89 167 84 159 A 4.5 4.5 0 0 1 92 155 C 95 160 102.5 159 102.5 155 V 151.5 C 99 151 96 149 96 146 C 96 142.5 99 140 106 140 Z";

export const ReclaimLogo: React.FC<ReclaimLogoProps> = ({
  size = 24,
  color,
  variant = "symbol",
  accessibilityLabel = "Reclaim",
  accessible = true,
  style,
}) => {
  const { tokens, effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";
  const symbolColor = color ?? (isDark ? tokens.accent : tokens.accentInk);
  const wordmarkColor = tokens.textPrimary;

  if (variant === "horizontal") {
    const lockupWidth = Math.round(size * (826 / 256));
    return (
      <View
        style={[{ width: lockupWidth, height: size, justifyContent: "center" }, style]}
        accessible={accessible}
        accessibilityRole={accessible ? "image" : "none"}
        accessibilityLabel={accessible ? accessibilityLabel : undefined}
        importantForAccessibility={accessible ? "yes" : "no-hide-descendants"}
      >
        <Svg width={lockupWidth} height={size} viewBox="0 0 826 256">
          <G transform="translate(8 15) scale(0.88)">
            <Path d={CAT_MUG_PATH} fill={symbolColor} fillRule="evenodd" />
          </G>
          <G fill={wordmarkColor}>
            <Path
              fillRule="evenodd"
              d="M 276 74 H 314 A 29 29 0 0 1 324 130 L 347 182 H 328 L 307 134 H 293 V 182 H 276 Z M 293 90 V 118 H 313 A 14 14 0 0 0 313 90 Z"
            />
            <Path
              fillRule="evenodd"
              d="M 393 104 C 415 104 429 119 429 142 V 149 H 375 C 376 162 384 169 395 169 C 403 169 409 166 413 160 L 426 169 C 419 179 408 184 394 184 C 372 184 358 168 358 144 C 358 120 372 104 393 104 Z M 375 136 H 412 C 411 124 404 118 393 118 C 383 118 376 125 375 136 Z"
            />
            <Path d="M 477 104 C 492 104 504 111 509 123 L 495 130 C 491 122 485 119 477 119 C 465 119 458 128 458 144 C 458 160 465 169 477 169 C 485 169 492 165 496 157 L 510 164 C 504 177 492 184 477 184 C 455 184 441 168 441 144 C 441 120 455 104 477 104 Z" />
            <Rect x="524" y="72" width="16.5" height="110" rx="2" />
            <Path
              fillRule="evenodd"
              d="M 586 104 C 596 104 604 108 609 115 V 106 H 625 V 182 H 609 V 173 C 604 180 596 184 586 184 C 566 184 553 168 553 144 C 553 120 566 104 586 104 Z M 589 119 C 577 119 570 129 570 144 C 570 159 577 169 589 169 C 601 169 609 159 609 144 C 609 129 601 119 589 119 Z"
            />
            <Rect x="642" y="106" width="16.5" height="76" rx="2" />
            <Circle cx="650.25" cy="83" r="9.5" />
            <Path d="M 675 106 H 691 V 115 C 696 108 703 104 713 104 C 723 104 731 109 735 117 C 740 109 748 104 759 104 C 775 104 785 115 785 133 V 182 H 768.5 V 135 C 768.5 124 763 119 754 119 C 745 119 738.5 125 738.5 136 V 182 H 722 V 135 C 722 124 716.5 119 707.5 119 C 698.5 119 691.5 125 691.5 136 V 182 H 675 Z" />
          </G>
        </Svg>
      </View>
    );
  }

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible={accessible}
      accessibilityRole={accessible ? "image" : "none"}
      accessibilityLabel={accessible ? accessibilityLabel : undefined}
      importantForAccessibility={accessible ? "yes" : "no-hide-descendants"}
    >
      <Svg width={size} height={size} viewBox="0 0 256 256">
        <Path d={CAT_MUG_PATH} fill={symbolColor} fillRule="evenodd" />
      </Svg>
    </View>
  );
};
