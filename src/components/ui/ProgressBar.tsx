import React, { useEffect, useRef } from "react";
import { View, Animated } from "react-native";
import { useApp } from "../../context/AppContext";

interface ProgressBarProps {
  progressPercent: number; // 0 to 100
  isLocked?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progressPercent,
  isLocked = false,
}) => {
  const { effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";

  const clamped = Math.min(100, Math.max(0, progressPercent));
  const animatedWidth = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(animatedWidth, {
      toValue: clamped,
      duration: 250,
      useNativeDriver: false,
    }).start();
  }, [clamped]);

  const widthInterpolated = animatedWidth.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  const fillColor = isLocked
    ? isDark
      ? "#F0ADB3"
      : "#A33D45"
    : isDark
    ? "#91C8BE"
    : "#2F6F68";

  return (
    <View className="w-full h-[6px] bg-[#EEF1F4] dark:bg-[#20282E] rounded-full overflow-hidden">
      <Animated.View
        style={{
          height: "100%",
          width: widthInterpolated,
          backgroundColor: fillColor,
          borderRadius: 9999,
        }}
      />
    </View>
  );
};
