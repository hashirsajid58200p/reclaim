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
      className="flex-1 items-center justify-center py-1.5 min-h-[52px]"
    >
      <Animated.View
        style={{
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: scaleAnim }],
        }}
      >
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 4,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <IconComponent size={21} color={color} strokeWidth={isActive ? 2.2 : 1.75} />
        </View>
        <Text
          numberOfLines={1}
          className={`text-[11px] mt-0.5 ${
            isActive ? "font-body-semibold" : "font-body-medium"
          }`}
          style={{ color }}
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
  const { currentScreen, setCurrentScreen, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === currentScreen)
  );
  const tabWidth = barWidth > 0 ? barWidth / NAV_ITEMS.length : 0;
  const pillWidth = tabWidth > 0 ? Math.min(60, Math.max(44, tabWidth - 28)) : 0;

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
        paddingBottom: Math.max(insets.bottom, 8),
        backgroundColor: tokens.surface,
        borderTopColor: tokens.borderSubtle,
        borderTopWidth: 1,
        elevation: 8,
      }}
      className="absolute bottom-0 left-0 right-0 pt-1 z-50"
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
              top: 6,
              left: 0,
              width: pillWidth,
              height: 30,
              borderRadius: 11,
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
