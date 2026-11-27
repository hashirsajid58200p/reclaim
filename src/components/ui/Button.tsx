import React, { useEffect, useRef } from "react";
import { ActivityIndicator, Animated, Text, TouchableWithoutFeedback, View } from "react-native";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useThemeTokens } from "../../context/AppContext";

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
  const { tokens, effectiveTheme } = useThemeTokens();
  const isDark = effectiveTheme === "dark";
  const reduceMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    return () => {
      scaleAnim.stopAnimation();
    };
  }, [scaleAnim]);

  const isDisabled = disabled || loading;

  const handlePressIn = () => {
    if (isDisabled || reduceMotion) return;
    scaleAnim.stopAnimation();
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (isDisabled || reduceMotion) return;
    scaleAnim.stopAnimation();
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 280,
      friction: 20,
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
      backgroundColor = isDark ? "#D94854" : tokens.danger;
      borderColor = "transparent";
      borderWidth = 0;
      textColor = "#FFFFFF";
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
      ? "#FFFFFF"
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
            minHeight: 44,
            borderRadius: 12,
            backgroundColor,
            borderColor,
            borderWidth,
            opacity: isDisabled ? 0.45 : 1,
            transform: [{ scale: scaleAnim }],
          },
          fullWidth ? { width: "100%" } : undefined,
        ]}
        className="flex-row items-center justify-center py-2 px-4"
      >
        {loading ? (
          <ActivityIndicator size="small" color={spinnerColor} />
        ) : (
          <>
            {icon && <View className="mr-1.5">{icon}</View>}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                flexShrink: 1,
                color: textColor,
                textAlign: "center",
                fontFamily: "Inter-SemiBold",
                fontSize: 13,
                lineHeight: 18,
                includeFontPadding: false,
              }}
            >
              {label}
            </Text>
          </>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};
