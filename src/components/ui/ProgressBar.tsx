import React, { useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { useApp } from "../../context/AppContext";
import { useReducedMotion } from "../../utils/useReducedMotion";

interface ProgressBarProps {
  progressPercent: number;
  isLocked?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progressPercent,
  isLocked = false,
}) => {
  const { tokens } = useApp();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const clamped =
    Math.min(100, Math.max(0, Number.isFinite(progressPercent) ? progressPercent : 0)) /
    100;
  const progress = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(clamped);
      return;
    }
    const animation = Animated.spring(progress, {
      toValue: clamped,
      tension: 180,
      friction: 22,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [clamped, progress, reduceMotion]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-trackWidth / 2, 0],
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={{
        width: "100%",
        height: 4,
        backgroundColor: tokens.background,
        borderWidth: 1,
        borderColor: tokens.borderSubtle,
        borderRadius: 2,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: isLocked ? tokens.accentInk : tokens.accent,
          borderRadius: 1,
          opacity: trackWidth > 0 ? 1 : 0,
          transform: [{ translateX }, { scaleX: progress }],
        }}
      />
    </View>
  );
};
