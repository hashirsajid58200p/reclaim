import React from "react";
import { View, Text, TouchableOpacity, StatusBar, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { ChevronLeft } from "lucide-react-native";

interface NavigationHeaderProps {
  title?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  rightAction?: React.ReactNode;
}

export const NavigationHeader: React.FC<NavigationHeaderProps> = ({
  title = "Today",
  showBack = false,
  onBackPress,
  rightAction,
}) => {
  const { setCurrentScreen, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDF1F4" : "#172027";

  // Calculate safe top padding for all Android notches/camera punch-holes and iOS status bars
  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 10
      : Math.max(insets.top, 14);

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else {
      setCurrentScreen("home");
    }
  };

  return (
    <View
      style={{ paddingTop: topPadding }}
      className="bg-[#F7F8FA] dark:bg-[#121619] border-b border-[#DCE2E7] dark:border-[#35424B] z-40"
    >
      <View className="py-2 flex-row justify-between items-center px-4 min-h-[52px]">
        {showBack ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="w-11 h-11 items-center justify-center rounded-[10px] border border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] active:bg-[#EEF1F4] dark:active:bg-[#242C32]"
          >
            <ChevronLeft size={20} color={iconColor} strokeWidth={2} />
          </TouchableOpacity>
        ) : (
          <View className="w-11 h-11" />
        )}

        <Text
          numberOfLines={1}
          className="font-body-semibold text-[17px] text-[#172027] dark:text-[#EDF1F4] tracking-tight"
        >
          {title}
        </Text>

        {rightAction ? (
          <View className="min-w-[44px] items-center justify-center">
            {rightAction}
          </View>
        ) : (
          <View className="w-11 h-11" />
        )}
      </View>
    </View>
  );
};
