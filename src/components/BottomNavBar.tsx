import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarChart2, LayoutGrid, LucideIcon, Settings as SettingsIcon } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { HapticsService } from "../services/haptics";
import { useReducedMotion } from "../utils/useReducedMotion";

interface NavItem {
  id: "home" | "stats" | "settings";
  icon: LucideIcon;
  label: string;
}

interface NavButtonProps {
  item: NavItem;
  isActive: boolean;
  onPress: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, onPress }) => {
  const { tokens } = useApp();
  const reduceMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const IconComponent = item.icon;

  const color = isActive ? tokens.accentInk : tokens.textTertiary;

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
      className="flex-1 items-center justify-center min-h-[40px]"
    >
      <Animated.View
        style={{
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: scaleAnim }],
        }}
      >
        <View className="px-3 py-1 rounded-[8px] items-center justify-center">
          <IconComponent size={16} color={color} strokeWidth={1.65} />
        </View>
        <Text
          numberOfLines={1}
          style={{
            color,
            fontFamily: isActive ? "Inter-SemiBold" : "Inter-Medium",
            fontSize: 10.5,
            lineHeight: 14,
            marginTop: 2,
            includeFontPadding: false,
          }}
        >
          {item.label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
};

const NAV_ITEMS: NavItem[] = [
  { id: "home", icon: LayoutGrid, label: "Home" },
  { id: "stats", icon: BarChart2, label: "Stats" },
  { id: "settings", icon: SettingsIcon, label: "Settings" },
];

export const BottomNavBar: React.FC = () => {
  const { currentScreen, setCurrentScreen, tokens, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const isDark = effectiveTheme === "dark";
  const isRedesignedHome = currentScreen === "home";
  const barBackground = isRedesignedHome
    ? isDark
      ? "#1C1B1B"
      : "#FAF1EC"
    : tokens.background;
  const barBorderTop = isRedesignedHome
    ? isDark
      ? "#2E2B2A"
      : "#E8DCD5"
    : tokens.borderSubtle;

  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === currentScreen)
  );
  const tabWidth = barWidth > 0 ? barWidth / NAV_ITEMS.length : 0;
  const pillWidth = tabWidth > 0 ? Math.min(48, Math.max(40, tabWidth - 36)) : 0;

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
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        className="flex-row justify-around items-center relative"
      >
        {pillWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: pillWidth,
              height: 25,
              borderRadius: 10,
              backgroundColor: tokens.accentContainer,
              transform: [{ translateX }],
            }}
          />
        )}

        {NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={currentScreen === item.id}
            onPress={() => {
              if (currentScreen !== item.id) {
                HapticsService.tick();
                setCurrentScreen(item.id);
              }
            }}
          />
        ))}
      </View>
    </View>
  );
};
