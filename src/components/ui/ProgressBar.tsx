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
      duration: 240,
      useNativeDriver: false,
    }).start();
  }, [clamped]);

  const widthInterpolated = animatedWidth.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  const fillColor = isLocked
    ? isDark
      ? "#F0A6AF"
      : "#A43C46"
    : isDark
    ? "#A3BFE1"
    : "#385D86";

  return (
    <View className="w-full h-[4px] bg-[#EAF0F6] dark:bg-[#202936] rounded-full overflow-hidden">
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
