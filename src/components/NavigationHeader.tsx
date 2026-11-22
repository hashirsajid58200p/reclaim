import React from "react";
import { Platform, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { SpringPressable } from "./ui/AnimatedPrimitives";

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
      <View className="px-5 pb-3 pt-1 min-h-[48px] flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 min-w-0 pr-2">
          {showBack && (
            <SpringPressable
              onPress={handleBack}
              scaleTo={0.92}
              haptic="tick"
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="w-10 h-10 -ml-1.5 mr-2 items-center justify-center rounded-[10px]"
            >
              <ChevronLeft size={22} color={tokens.textPrimary} strokeWidth={2.1} />
            </SpringPressable>
          )}

          <View className="flex-1 min-w-0 justify-center">
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{ color: tokens.textPrimary }}
              className="font-body-semibold text-[22px] leading-[28px] tracking-tight"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ color: tokens.textSecondary }}
                className="font-body text-[13px] leading-[18px] mt-0.5"
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {rightAction ? (
          <View className="items-center justify-center min-w-[40px] min-h-[40px] shrink-0">
            {rightAction}
          </View>
        ) : null}
      </View>
    </View>
  );
};
