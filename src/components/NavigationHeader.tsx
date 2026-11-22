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
  const { setCurrentScreen, tokens } = useApp();
  const insets = useSafeAreaInsets();

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
      : Math.max(insets.top, 20);

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else {
      setCurrentScreen("home");
    }
  };

  return (
    <View
      style={{
        paddingTop: topPadding,
        backgroundColor: tokens.background,
        borderBottomColor: tokens.borderSubtle,
        borderBottomWidth: 1,
      }}
      className="z-40"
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
              className="w-12 h-12 -ml-2 mr-2 items-center justify-center rounded-[12px]"
            >
              <ChevronLeft size={24} color={tokens.textPrimary} strokeWidth={2} />
            </TouchableOpacity>
          )}

          <View className="flex-1">
            <Text
              numberOfLines={1}
              style={{ color: tokens.textPrimary }}
              className="font-body-semibold text-[26px] leading-[32px] tracking-tight"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                numberOfLines={1}
                style={{ color: tokens.textSecondary }}
                className="font-body text-[14px] leading-[20px] mt-0.5"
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
