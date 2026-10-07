import React from "react";
import { View, TouchableOpacity, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { LayoutGrid, BarChart2, Settings as SettingsIcon } from "lucide-react-native";
import { HapticsService } from "../services/haptics";

interface NavButtonProps {
  item: { id: string; icon: any; label: string };
  isActive: boolean;
  onPress: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, onPress }) => {
  const { tokens } = useApp();
  const IconComponent = item.icon;

  const color = isActive ? tokens.accentInk : tokens.textTertiary;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={item.label}
      className="flex-1 items-center justify-center py-1.5 min-h-[52px]"
    >
      <View
        style={{
          backgroundColor: isActive ? tokens.accentContainer : "transparent",
          paddingHorizontal: 12,
          paddingVertical: 4,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <IconComponent size={22} color={color} strokeWidth={isActive ? 2.2 : 1.75} />
      </View>
      <Text
        className={`text-[12px] mt-0.5 ${
          isActive ? "font-body-semibold" : "font-body"
        }`}
        style={{ color }}
      >
        {item.label}
      </Text>
    </TouchableOpacity>
  );
};

export const BottomNavBar: React.FC = () => {
  const { currentScreen, setCurrentScreen, tokens } = useApp();
  const insets = useSafeAreaInsets();

  const navItems = [
    { id: "home", icon: LayoutGrid, label: "Home" },
    { id: "stats", icon: BarChart2, label: "Stats" },
    { id: "settings", icon: SettingsIcon, label: "Settings" },
  ];

  return (
    <View
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        elevation: 20,
        backgroundColor: tokens.surface,
        borderTopColor: tokens.borderSubtle,
        borderTopWidth: 1,
      }}
      className="absolute bottom-0 left-0 right-0 flex-row justify-around items-center pt-1 z-50"
    >
      {navItems.map((item) => (
        <NavButton
          key={item.id}
          item={item}
          isActive={currentScreen === item.id}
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
