import React, { useRef } from "react";
import { TouchableWithoutFeedback, Animated, Text, View, ActivityIndicator } from "react-native";
import { HapticsService } from "../../services/haptics";
import { useApp } from "../../context/AppContext";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  hapticFeedback?: "light" | "heavy" | "none";
  testID?: string;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  fullWidth = true,
  hapticFeedback,
  testID,
}) => {
  const { effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isDisabled = disabled || loading;

  const handlePressIn = () => {
    if (isDisabled) return;
    Animated.timing(scaleAnim, {
      toValue: 0.98,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (isDisabled) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 6,
      tension: 140,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (isDisabled) return;
    // Semantic haptic feedback based on explicit prop or variant (never string heuristic)
    if (hapticFeedback === "heavy" || variant === "danger") {
      HapticsService.stamp();
    } else if (hapticFeedback !== "none") {
      HapticsService.tick();
    }
    onPress();
  };

  let containerStyles = "min-h-[48px] flex-row items-center justify-center px-5 rounded-[10px] ";
  let textStyles = "font-body-semibold text-[15px] ";

  switch (variant) {
    case "primary":
      containerStyles += isDark
        ? "bg-[#91C8BE] active:bg-[#7FB8AE]"
        : "bg-[#2F6F68] active:bg-[#265B55]";
      textStyles += isDark ? "text-[#102A26]" : "text-white";
      break;

    case "secondary":
      containerStyles += isDark
        ? "bg-[#1B2126] border border-[#35424B] active:bg-[#242C32]"
        : "bg-white border border-[#DCE2E7] active:bg-[#EEF1F4]";
      textStyles += isDark ? "text-[#EDF1F4]" : "text-[#172027]";
      break;

    case "danger":
      containerStyles += isDark
        ? "bg-[#3D2024] border border-[#F0ADB3]/40 active:bg-[#4D282D]"
        : "bg-[#FCECEE] border border-[#A33D45]/30 active:bg-[#F7D8DC]";
      textStyles += isDark ? "text-[#F0ADB3]" : "text-[#A33D45]";
      break;

    case "ghost":
      containerStyles += isDark
        ? "bg-transparent active:bg-[#20282E]"
        : "bg-transparent active:bg-[#EEF1F4]";
      textStyles += isDark ? "text-[#B1BDC6]" : "text-[#53616C]";
      break;
  }

  if (isDisabled) {
    containerStyles += " opacity-45";
  }

  const spinnerColor =
    variant === "primary"
      ? isDark
        ? "#102A26"
        : "#FFFFFF"
      : variant === "danger"
      ? isDark
        ? "#F0ADB3"
        : "#A33D45"
      : isDark
      ? "#EDF1F4"
      : "#172027";

  return (
    <TouchableWithoutFeedback
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      testID={testID}
    >
      <Animated.View
        style={[{ transform: [{ scale: scaleAnim }] }, fullWidth ? { width: "100%" } : undefined]}
        className={`${containerStyles} ${fullWidth ? "w-full" : ""}`}
      >
        {loading ? (
          <ActivityIndicator size="small" color={spinnerColor} />
        ) : (
          <>
            {icon && <View className="mr-2">{icon}</View>}
            <Text numberOfLines={1} className={textStyles}>
              {label}
            </Text>
          </>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};
