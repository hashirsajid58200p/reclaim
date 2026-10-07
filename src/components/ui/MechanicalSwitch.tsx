import React, { useEffect, useRef } from "react";
import { TouchableOpacity, Animated, View } from "react-native";
import { HapticsService } from "../../services/haptics";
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
  const { effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";

  // Track: 48px width, 28px height. Thumb: 24px diameter. Travel distance: 48 - 24 - 4 = 20px
  const translateX = useRef(new Animated.Value(value ? 20 : 0)).current;

  useEffect(() => {
    Animated.spring(translateX, {
      toValue: value ? 20 : 0,
      friction: 7,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [value]);

  const handleToggle = () => {
    if (disabled) return;
    const next = !value;
    HapticsService.tick();
    onValueChange(next);
  };

  const trackBgActive = isDark ? "#91C8BE" : "#2F6F68";
  const trackBgInactive = isDark ? "#35424B" : "#DCE2E7";
  const thumbBg = isDark ? (value ? "#102A26" : "#EDF1F4") : "#FFFFFF";

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handleToggle}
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
            transform: [{ translateX }],
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.15,
            shadowRadius: 2,
            elevation: 2,
          }}
        />
      </View>
    </TouchableOpacity>
  );
};

// Backward-compatible alias for existing imports
export const MechanicalSwitch = Switch;
