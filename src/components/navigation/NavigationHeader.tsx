import React from "react";
import { Platform, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CaretLeftIcon } from "phosphor-react-native";
import { useApp } from "../../context/AppContext";
import { getThemeSurfaces, resolveColorTheme } from "../../theme/tokens";
import { SpringPressable } from "../ui/AnimatedPrimitives";

interface NavigationHeaderProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  rightAction?: React.ReactNode;
  backgroundColor?: string;
  borderColor?: string;
}

export const NavigationHeader: React.FC<NavigationHeaderProps> = ({
  title = "Reclaim",
  subtitle,
  showBack = false,
  onBackPress,
  rightAction,
  backgroundColor,
  borderColor,
}) => {
  const { setCurrentScreen, tokens, colorTheme, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const surfaces = getThemeSurfaces(resolveColorTheme(colorTheme), effectiveTheme === "dark");

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + 16;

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
        backgroundColor: backgroundColor ?? surfaces.canvas,
        borderBottomColor: borderColor ?? surfaces.border,
        borderBottomWidth: 1,
      }}
      className="z-40"
    >
      <View className="px-5 pb-2.5 pt-1 min-h-[40px] flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 min-w-0 pr-2">
          {showBack && (
            <SpringPressable
              onPress={handleBack}
              scaleTo={0.92}
              haptic="tick"
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: tokens.accent,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 10,
              }}
            >
              <CaretLeftIcon size={19} color={tokens.onAccent} weight="bold" />
            </SpringPressable>
          )}

          <View className="flex-1 min-w-0 justify-center">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              ellipsizeMode="tail"
              style={{
                color: surfaces.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 20,
                lineHeight: 26,
                letterSpacing: -0.3,
              }}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{
                  color: surfaces.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 11.5,
                  lineHeight: 16,
                  marginTop: 1,
                }}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {rightAction ? (
          <View className="items-center justify-center min-w-[32px] min-h-[32px] shrink-0">
            {rightAction}
          </View>
        ) : null}
      </View>
    </View>
  );
};
