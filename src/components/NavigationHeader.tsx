import React from "react";
import { View, Text, TouchableOpacity, StatusBar, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { ChevronLeft } from "lucide-react-native";

interface NavigationHeaderProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  rightAction?: React.ReactNode;
}

export const NavigationHeader: React.FC<NavigationHeaderProps> = ({
  title = "Blackout",
  subtitle,
  showBack = false,
  onBackPress,
  rightAction,
}) => {
  const { setCurrentScreen, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDF2F8" : "#17212F";

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 8
      : Math.max(insets.top, 12);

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
      className="bg-[#F5F7FA] dark:bg-[#11151B] border-b border-[#DFE5ED] dark:border-[#303C4D] z-40"
    >
      <View className="px-5 pb-3 pt-1 flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 pr-3">
          {showBack && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="w-12 h-12 -ml-2 mr-2 items-center justify-center rounded-[12px] active:bg-[#EAF0F6] dark:active:bg-[#202936]"
            >
              <ChevronLeft size={24} color={iconColor} strokeWidth={2} />
            </TouchableOpacity>
          )}

          <View className="flex-1">
            <Text
              numberOfLines={1}
              className="font-body-semibold text-[24px] leading-[30px] text-[#17212F] dark:text-[#EDF2F8] tracking-tight"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                numberOfLines={1}
                className="font-body text-[14px] leading-[20px] text-[#526174] dark:text-[#B3BECE] mt-0.5"
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {rightAction ? (
          <View className="items-center justify-center min-w-[48px] min-h-[48px]">
            {rightAction}
          </View>
        ) : null}
      </View>
    </View>
  );
};
