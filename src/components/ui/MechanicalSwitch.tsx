import React, { useEffect, useRef } from "react";
import { Animated, TouchableOpacity, View } from "react-native";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../utils/useReducedMotion";
import { useApp } from "../../context/AppContext";

interface SwitchProps {
  value: boolean;
  onValueChange: (nextValue: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  testID,
}) => {
  const { tokens, effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";
  const reduceMotion = useReducedMotion();

  // Track: 48px width, 28px height. Thumb: 24px diameter. Travel distance: 48 - 24 - 4 = 20px
  const translateX = useRef(new Animated.Value(value ? 20 : 0)).current;
  const thumbScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    translateX.stopAnimation();
    if (reduceMotion) {
      translateX.setValue(value ? 20 : 0);
      return;
    }
    const animation = Animated.spring(translateX, {
      toValue: value ? 20 : 0,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [value, reduceMotion, translateX]);

  const handlePressIn = () => {
    if (disabled || reduceMotion) return;
    Animated.spring(thumbScale, {
      toValue: 0.92,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || reduceMotion) return;
    Animated.spring(thumbScale, {
      toValue: 1,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    }).start();
  };

  const handleToggle = () => {
    if (disabled) return;
    const next = !value;
    HapticsService.tick();
    onValueChange(next);
  };

  const trackBgActive = tokens.accent;
  const trackBgInactive = tokens.borderSubtle;
  const thumbBg = value ? tokens.onAccent : isDark ? tokens.textPrimary : "#FFFFFF";

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={handleToggle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      className={`min-h-[48px] justify-center items-center shrink-0 ${disabled ? "opacity-40" : ""}`}
    >
      <View
        style={{
          width: 48,
          height: 28,
          borderRadius: 14,
          backgroundColor: value ? trackBgActive : trackBgInactive,
          padding: 2,
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: thumbBg,
            transform: [{ translateX }, { scale: thumbScale }],
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: isDark ? 0.25 : 0.12,
            shadowRadius: 1.5,
            elevation: 1,
          }}
        />
      </View>
    </TouchableOpacity>
  );
};

// Backward-compatible alias for existing imports
export const MechanicalSwitch = Switch;
