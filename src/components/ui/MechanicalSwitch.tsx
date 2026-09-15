import React, { useEffect, useRef } from "react";
import { TouchableOpacity, Animated, Text, View } from "react-native";
import { HapticsService } from "../../services/haptics";
import { SoundService } from "../../services/audio";

interface MechanicalSwitchProps {
  value: boolean;
  onValueChange: (nextValue: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export const MechanicalSwitch: React.FC<MechanicalSwitchProps> = ({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
}) => {
  // 0 = OFF (left), 36 = ON (right)
  const slideAnim = useRef(new Animated.Value(value ? 36 : 0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: value ? 36 : 0,
      friction: 6,
      tension: 130,
      useNativeDriver: true,
    }).start();
  }, [value]);

  const handleToggle = () => {
    if (disabled) return;
    const next = !value;
    if (next) {
      HapticsService.stamp();
    } else {
      HapticsService.tick();
    }
    SoundService.toggle();
    onValueChange(next);
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handleToggle}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      className={`w-[72px] h-[30px] border border-hairline dark:border-hairline-dark rounded-none overflow-hidden relative flex-row items-center self-center shrink-0 ${
        disabled ? "opacity-40" : ""
      }`}
    >
      {/* Sliding Mechanical Pill Thumb */}
      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: 36,
          height: "100%",
          transform: [{ translateX: slideAnim }],
        }}
        className="bg-ink dark:bg-bone"
      />

      {/* OFF Half */}
      <View className="w-[36px] h-full items-center justify-center z-10 pointer-events-none">
        <Text
          className={`font-mono text-[10px] uppercase tracking-wider ${
            !value
              ? "text-paper dark:text-espresso font-mono-bold"
              : "text-ink-muted dark:text-bone-muted"
          }`}
        >
          OFF
        </Text>
      </View>

      {/* ON Half */}
      <View className="w-[36px] h-full items-center justify-center z-10 pointer-events-none">
        <Text
          className={`font-mono text-[10px] uppercase tracking-wider ${
            value
              ? "text-paper dark:text-espresso font-mono-bold"
              : "text-ink-muted dark:text-bone-muted"
          }`}
        >
          ON
        </Text>
      </View>
    </TouchableOpacity>
  );
};
