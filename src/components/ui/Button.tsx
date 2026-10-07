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
      toValue: 0.985,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (isDisabled) return;
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 120,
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

  let containerStyles = "min-h-[48px] flex-row items-center justify-center px-5 rounded-[12px] ";
  let textStyles = "font-body-semibold text-[15px] ";

  switch (variant) {
    case "primary":
      containerStyles += isDark
        ? "bg-[#A3BFE1]"
        : "bg-[#385D86]";
      textStyles += isDark ? "text-[#14283F]" : "text-white";
      break;

    case "secondary":
      containerStyles += isDark
        ? "bg-[#1A2029] border border-[#303C4D]"
        : "bg-white border border-[#DFE5ED]";
      textStyles += isDark ? "text-[#EDF2F8]" : "text-[#17212F]";
      break;

    case "danger":
      containerStyles += isDark
        ? "bg-[#3C252D] border border-[#F0A6AF]/40"
        : "bg-[#FBECEE] border border-[#A43C46]/30";
      textStyles += isDark ? "text-[#F0A6AF]" : "text-[#A43C46]";
      break;

    case "ghost":
      containerStyles += "bg-transparent";
      textStyles += isDark ? "text-[#B3BECE]" : "text-[#526174]";
      break;
  }

  if (isDisabled) {
    containerStyles += " opacity-45";
  }

  const spinnerColor =
    variant === "primary"
      ? isDark
        ? "#14283F"
        : "#FFFFFF"
      : variant === "danger"
      ? isDark
        ? "#F0A6AF"
        : "#A43C46"
      : isDark
      ? "#EDF2F8"
      : "#17212F";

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
