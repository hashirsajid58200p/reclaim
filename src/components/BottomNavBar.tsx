import React, { useEffect, useRef } from "react";
import { View, TouchableOpacity, Text, Animated } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { LayoutGrid, BarChart2, Settings as SettingsIcon } from "lucide-react-native";

import { HapticsService } from "../services/haptics";
import { SoundService } from "../services/audio";

interface NavButtonProps {
  item: { id: string; icon: any; label: string };
  isActive: boolean;
  isDark: boolean;
  onPress: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, isDark, onPress }) => {
  const IconComponent = item.icon;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isActive) {
      scaleAnim.setValue(0.88);
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 140,
        useNativeDriver: true,
      }).start();
    }
  }, [isActive]);

  const iconColor = isActive
    ? isDark
      ? "#EDEAE2"
      : "#1B1A17"
    : isDark
    ? "#948D80"
    : "#726C60";

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      className="flex-1 items-center justify-center py-1 relative"
    >
      {isActive && (
        <View className="absolute -top-2 w-8 h-[2px] bg-ink dark:bg-bone" />
      )}
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <IconComponent size={19} color={iconColor} strokeWidth={isActive ? 1.75 : 1.25} />
      </Animated.View>
      <View className="mt-1">
        <Text
          className={`text-[11px] uppercase tracking-[0.12em] ${
            isActive
              ? "font-body-semibold text-ink dark:text-bone"
              : "font-body text-ink-muted dark:text-bone-muted"
          }`}
        >
          {item.label}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export const BottomNavBar: React.FC = () => {
  const { currentScreen, setCurrentScreen, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";

  const navItems = [
    { id: "home", icon: LayoutGrid, label: "Home" },
    { id: "stats", icon: BarChart2, label: "Stats" },
    { id: "settings", icon: SettingsIcon, label: "Settings" },
  ];

  return (
    <View
      style={{ paddingBottom: Math.max(insets.bottom, 10) }}
      className="absolute bottom-0 left-0 right-0 bg-paper dark:bg-espresso border-t border-hairline dark:border-hairline-dark flex-row justify-around items-center pt-2 z-50"
    >
      {navItems.map((item) => (
        <NavButton
          key={item.id}
          item={item}
          isActive={currentScreen === item.id}
          isDark={isDark}
          onPress={() => {
            if (currentScreen !== item.id) {
              HapticsService.tick();
              SoundService.click();
              setCurrentScreen(item.id as any);
            }
          }}
        />
      ))}
    </View>
  );
};
