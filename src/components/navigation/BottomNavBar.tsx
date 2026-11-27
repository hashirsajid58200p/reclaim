import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChartBarIcon, GearSixIcon, HouseIcon, type Icon } from "phosphor-react-native";
import { useNavigation, useThemeTokens } from "../../context/AppContext";
import { getThemeSurfaces } from "../../theme/tokens";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../hooks/useReducedMotion";

interface NavItem {
  id: "home" | "stats" | "settings";
  icon: Icon;
  label: string;
}

interface NavButtonProps {
  item: NavItem;
  isActive: boolean;
  onPress: () => void;
}

const NavButton: React.FC<NavButtonProps> = React.memo(({ item, isActive, onPress }) => {
  const { tokens, effectiveTheme, colorTheme } = useThemeTokens();
  const reduceMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const IconComponent = item.icon;
  const surfaces = getThemeSurfaces(colorTheme, effectiveTheme === "dark");

  useEffect(() => {
    return () => {
      scaleAnim.stopAnimation();
    };
  }, [scaleAnim]);

  const color = isActive ? tokens.onAccent : surfaces.textSecondary;

  const handlePressIn = () => {
    if (reduceMotion) return;
    scaleAnim.stopAnimation();
    Animated.spring(scaleAnim, {
      toValue: 0.92,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    scaleAnim.stopAnimation();
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 280,
      friction: 20,
      useNativeDriver: true,
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={item.label}
      className="flex-1 items-center justify-center min-h-[46px]"
      style={{ paddingVertical: 6 }}
    >
      <Animated.View
        style={{
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: scaleAnim }],
        }}
      >
        <IconComponent size={18} color={color} weight="fill" />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.35}
          style={{
            color,
            fontFamily: isActive ? "Inter-SemiBold" : "Inter-Medium",
            fontSize: 10.5,
            lineHeight: 14,
            marginTop: 3,
            includeFontPadding: false,
          }}
        >
          {item.label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
});

const NAV_ITEMS: NavItem[] = [
  { id: "home", icon: HouseIcon, label: "Home" },
  { id: "stats", icon: ChartBarIcon, label: "Stats" },
  { id: "settings", icon: GearSixIcon, label: "Settings" },
];

export const BottomNavBar: React.FC = React.memo(() => {
  const { currentScreen, setCurrentScreen } = useNavigation();
  const { tokens, effectiveTheme, colorTheme } = useThemeTokens();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const isDark = effectiveTheme === "dark";
  const surfaces = getThemeSurfaces(colorTheme, isDark);
  const barBackground = surfaces.canvas;
  const barBorderTop = surfaces.border;

  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === currentScreen)
  );
  const tabWidth = barWidth > 0 ? barWidth / NAV_ITEMS.length : 0;
  const pillWidth = tabWidth > 0 ? Math.min(116, Math.max(68, tabWidth - 12)) : 0;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetX = activeIndex * tabWidth + (tabWidth - pillWidth) / 2;

    if (!hasInitializedRef.current || reduceMotion) {
      hasInitializedRef.current = true;
      translateX.setValue(targetX);
      return;
    }

    translateX.stopAnimation();
    const anim = Animated.spring(translateX, {
      toValue: targetX,
      tension: 280,
      friction: 24,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [activeIndex, tabWidth, pillWidth, reduceMotion, translateX]);

  const handlePressHome = useCallback(() => {
    if (currentScreen !== "home") {
      HapticsService.tick();
      setCurrentScreen("home");
    }
  }, [currentScreen, setCurrentScreen]);

  const handlePressStats = useCallback(() => {
    if (currentScreen !== "stats") {
      HapticsService.tick();
      setCurrentScreen("stats");
    }
  }, [currentScreen, setCurrentScreen]);

  const handlePressSettings = useCallback(() => {
    if (currentScreen !== "settings") {
      HapticsService.tick();
      setCurrentScreen("settings");
    }
  }, [currentScreen, setCurrentScreen]);

  const tabHandlers = {
    home: handlePressHome,
    stats: handlePressStats,
    settings: handlePressSettings,
  } as const;

  return (
    <View
      style={{
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 6),
        backgroundColor: barBackground,
        borderTopColor: barBorderTop,
        borderTopWidth: 1,
        elevation: 0,
      }}
      className="absolute bottom-0 left-0 right-0 z-50"
    >
      <View
        onLayout={(e) => {
          const nextW = e.nativeEvent.layout.width;
          if (nextW > 0 && Math.abs(nextW - barWidth) > 0.5) {
            setBarWidth(nextW);
          }
        }}
        style={{ maxWidth: 540, width: "100%", alignSelf: "center" }}
        className="flex-row justify-around items-center relative"
      >
        {pillWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: pillWidth,
              borderRadius: 12,
              backgroundColor: tokens.accent,
              transform: [{ translateX }],
            }}
          />
        )}

        {NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={currentScreen === item.id}
            onPress={tabHandlers[item.id]}
          />
        ))}
      </View>
    </View>
  );
});
