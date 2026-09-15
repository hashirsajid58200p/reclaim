import React, { useEffect, useRef } from "react";
import { View, Animated } from "react-native";

interface ProgressBarProps {
  progressPercent: number; // 0 to 100
  isLocked?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progressPercent,
  isLocked = false,
}) => {
  const clamped = Math.min(100, Math.max(0, progressPercent));
  const animatedWidth = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(animatedWidth, {
      toValue: clamped,
      duration: 350,
      useNativeDriver: false,
    }).start();
  }, [clamped]);

  const widthInterpolated = animatedWidth.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  return (
    <View className="w-full h-1.5 bg-paper dark:bg-espresso rounded-none overflow-hidden border border-hairline dark:border-hairline-dark">
      <Animated.View
        className={`h-full ${isLocked ? "bg-stamp-red dark:bg-stamp-red-dark" : "bg-brass dark:bg-brass-dark"}`}
        style={{ width: widthInterpolated }}
      />
    </View>
  );
};
