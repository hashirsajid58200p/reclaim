import React, { useRef } from "react";
import { TouchableWithoutFeedback, Animated, Text, View } from "react-native";
import { HapticsService } from "../../services/haptics";
import { SoundService } from "../../services/audio";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  icon,
  fullWidth = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled) return;
    Animated.timing(scaleAnim, {
      toValue: 0.96,
      duration: 80,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  };

  let containerStyles = "h-touch-target flex-row items-center justify-center px-6 rounded-none border ";
  let textStyles = "font-body-bold text-xs uppercase tracking-[0.1em] ";

  if (variant === "primary") {
    containerStyles += "bg-ink dark:bg-bone border-ink dark:border-bone";
    textStyles += "text-paper dark:text-espresso";
  } else if (variant === "secondary") {
    containerStyles += "bg-transparent border-hairline dark:border-hairline-dark";
    textStyles += "text-ink dark:text-bone font-body-semibold";
  } else if (variant === "danger") {
    containerStyles += "bg-transparent dark:bg-espresso-surface border-stamp-red dark:border-stamp-red-dark";
    textStyles += "text-stamp-red dark:text-stamp-red-dark";
  }

  if (disabled) {
    containerStyles += " opacity-40";
  }

  return (
    <TouchableWithoutFeedback
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={() => {
        if (disabled) return;
        if (variant === "danger" || label.toUpperCase().includes("LOCK") || label.toUpperCase().includes("CONFIRM")) {
          HapticsService.stamp();
          SoundService.stamp();
        } else {
          HapticsService.tick();
          SoundService.click();
        }
        onPress();
      }}
      disabled={disabled}
    >
      <Animated.View
        style={[{ transform: [{ scale: scaleAnim }] }, fullWidth ? { width: "100%" } : undefined]}
        className={`${containerStyles} ${fullWidth ? "w-full" : ""}`}
      >
        {icon && <View className="mr-2">{icon}</View>}
        <Text className={textStyles}>{label}</Text>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};
