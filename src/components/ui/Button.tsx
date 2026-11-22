import React, { useRef } from "react";
import { TouchableWithoutFeedback, Animated, Text, View, ActivityIndicator } from "react-native";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../utils/useReducedMotion";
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
  const { tokens } = useApp();
  const reduceMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isDisabled = disabled || loading;

  const handlePressIn = () => {
    if (isDisabled || reduceMotion) return;
    Animated.timing(scaleAnim, {
      toValue: 0.985,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (isDisabled || reduceMotion) return;
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 120,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (isDisabled) return;
    if (hapticFeedback === "heavy") {
      HapticsService.stamp();
    } else if (hapticFeedback === "light") {
      HapticsService.tick();
    }
    onPress();
  };

  let backgroundColor = "transparent";
  let borderColor = "transparent";
  let borderWidth = 0;
  let textColor = tokens.textPrimary;

  switch (variant) {
    case "primary":
      backgroundColor = tokens.accent;
      textColor = tokens.onAccent;
      break;

    case "secondary":
      backgroundColor = tokens.surface;
      borderColor = tokens.borderSubtle;
      borderWidth = 1;
      textColor = tokens.textPrimary;
      break;

    case "danger":
      backgroundColor = tokens.dangerContainer;
      borderColor = tokens.danger;
      borderWidth = 1;
      textColor = tokens.danger;
      break;

    case "ghost":
      backgroundColor = "transparent";
      textColor = tokens.textSecondary;
      break;
  }

  const spinnerColor =
    variant === "primary"
      ? tokens.onAccent
      : variant === "danger"
      ? tokens.danger
      : tokens.textPrimary;

  return (
    <TouchableWithoutFeedback
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      testID={testID}
    >
      <Animated.View
        style={[
          {
            minHeight: 48,
            borderRadius: 12,
            backgroundColor,
            borderColor,
            borderWidth,
            opacity: isDisabled ? 0.45 : 1,
            transform: [{ scale: scaleAnim }],
          },
          fullWidth ? { width: "100%" } : undefined,
        ]}
        className="flex-row items-center justify-center px-5"
      >
        {loading ? (
          <ActivityIndicator size="small" color={spinnerColor} />
        ) : (
          <>
            {icon && <View className="mr-2">{icon}</View>}
            <Text
              style={{ color: textColor, textAlign: "center", paddingVertical: 12 }}
              className="font-body-semibold text-[15px]"
            >
              {label}
            </Text>
          </>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};
