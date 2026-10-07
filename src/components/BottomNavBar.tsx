import React from "react";
import { View, TouchableOpacity, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { LayoutGrid, BarChart2, Settings as SettingsIcon } from "lucide-react-native";
import { HapticsService } from "../services/haptics";

interface NavButtonProps {
  item: { id: string; icon: any; label: string };
  isActive: boolean;
  isDark: boolean;
  onPress: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, isDark, onPress }) => {
  const IconComponent = item.icon;

  const activeColor = isDark ? "#91C8BE" : "#2F6F68";
  const inactiveColor = isDark ? "#B1BDC6" : "#53616C";
  const color = isActive ? activeColor : inactiveColor;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={item.label}
      className="flex-1 items-center justify-center py-2 min-h-[52px]"
    >
      <View
        className={`px-3 py-1 rounded-full items-center justify-center ${
          isActive
            ? isDark
              ? "bg-[#213C37]"
              : "bg-[#E3EFEC]"
            : "bg-transparent"
        }`}
      >
        <IconComponent size={20} color={color} strokeWidth={isActive ? 2.2 : 1.75} />
      </View>
      <Text
        className={`text-[12px] mt-1 ${
          isActive
            ? "font-body-semibold"
            : "font-body"
        }`}
        style={{ color }}
      >
        {item.label}
      </Text>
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
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
      className="absolute bottom-0 left-0 right-0 bg-white dark:bg-[#1B2126] border-t border-[#DCE2E7] dark:border-[#35424B] flex-row justify-around items-center pt-1 z-50 shadow-sm"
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
              setCurrentScreen(item.id as any);
            }
          }}
        />
      ))}
    </View>
  );
};
