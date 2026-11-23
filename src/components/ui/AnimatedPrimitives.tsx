import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  GestureResponderEvent,
  StyleProp,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
  View,
  ViewStyle,
} from "react-native";
import { useApp } from "../../context/AppContext";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../utils/useReducedMotion";

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

export type SpringHapticType = "none" | "tick" | "pulse" | "stamp";

export type SpringPressableProps = {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: SpringHapticType;
  children: React.ReactNode;
} & Omit<TouchableOpacityProps, "style">;

export const SpringPressable: React.FC<SpringPressableProps> = ({
  style,
  scaleTo = 0.97,
  haptic = "none",
  children,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  activeOpacity = 0.92,
  ...rest
}) => {
  const reduceMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled && !reduceMotion) {
      scaleAnim.stopAnimation();
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        tension: 280,
        friction: 20,
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    if (!reduceMotion) {
      scaleAnim.stopAnimation();
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 280,
        friction: 20,
        useNativeDriver: true,
      }).start();
    }
    onPressOut?.(e);
  };

  const handlePress = (e: GestureResponderEvent) => {
    if (disabled) return;
    if (haptic === "tick") {
      HapticsService.tick();
    } else if (haptic === "pulse") {
      HapticsService.pulse();
    } else if (haptic === "stamp") {
      HapticsService.stamp();
    }
    onPress?.(e);
  };

  return (
    <AnimatedTouchableOpacity
      activeOpacity={activeOpacity}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[style, { transform: [{ scale: scaleAnim }] }]}
      {...rest}
    >
      {children}
    </AnimatedTouchableOpacity>
  );
};

export interface SlidingSegmentedOption<T extends string | number> {
  label: string;
  value: T;
  icon?: React.ReactNode;
}

export interface SlidingSegmentedControlProps<T extends string | number> {
  options: Array<{ label: string; value: T; icon?: React.ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  containerStyle?: StyleProp<ViewStyle>;
  activeColor?: string;
  activeTextColor?: string;
  inactiveTextColor?: string;
  height?: number;
  borderRadius?: number;
  fontSize?: number;
}

export function SlidingSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  containerStyle,
  activeColor,
  activeTextColor,
  inactiveTextColor,
  height = 34,
  borderRadius = 8,
  fontSize = 12,
}: SlidingSegmentedControlProps<T>) {
  const { tokens, effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";
  const reduceMotion = useReducedMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const segmentCount = Math.max(1, options.length);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const prevActiveIndexRef = useRef(activeIndex);
  const segmentWidth = trackWidth > 0 ? trackWidth / segmentCount : 0;

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const targetX = activeIndex * segmentWidth;

    if (!hasInitializedRef.current || reduceMotion || prevActiveIndexRef.current === activeIndex) {
      hasInitializedRef.current = true;
      prevActiveIndexRef.current = activeIndex;
      translateX.stopAnimation();
      translateX.setValue(targetX);
      return;
    }

    prevActiveIndexRef.current = activeIndex;
    translateX.stopAnimation();
    const anim = Animated.spring(translateX, {
      toValue: targetX,
      tension: 260,
      friction: 26,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [activeIndex, segmentWidth, reduceMotion, translateX]);

  const resolvedActiveColor = activeColor ?? tokens.surface;
  const resolvedActiveTextColor = activeTextColor ?? tokens.textPrimary;
  const resolvedInactiveTextColor = inactiveTextColor ?? tokens.textSecondary;
  const pillRadius = Math.max(4, borderRadius - 2);
  const showPillBorder =
    resolvedActiveColor !== "transparent" &&
    (!activeColor || resolvedActiveColor === tokens.surface || resolvedActiveColor === tokens.background);

  return (
    <View
      accessibilityRole="tablist"
      style={[
        {
          width: "100%",
          height,
          borderRadius,
          backgroundColor: "transparent",
          borderWidth: 1,
          borderColor: tokens.borderSubtle,
          padding: 2,
          flexDirection: "row",
          alignItems: "center",
        },
        containerStyle,
      ]}
    >
      <View
        onLayout={(e) => {
          const nextWidth = e.nativeEvent.layout.width;
          if (nextWidth > 0 && Math.abs(nextWidth - trackWidth) > 0.5) {
            setTrackWidth(nextWidth);
          }
        }}
        style={{
          flex: 1,
          height: "100%",
          flexDirection: "row",
          position: "relative",
        }}
      >
        {(segmentWidth > 0 || activeIndex === 0) && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: `${100 / segmentCount}%`,
              borderRadius: pillRadius,
              backgroundColor: resolvedActiveColor,
              borderWidth: showPillBorder ? 1 : 0,
              borderColor: tokens.borderSubtle,
              zIndex: 0,
              transform: [{ translateX }],
            }}
          />
        )}

        {options.map((opt) => {
          const isActive = opt.value === value;
          return (
            <TouchableOpacity
              key={String(opt.value)}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={opt.label}
              onPress={() => {
                if (opt.value !== value) {
                  HapticsService.selection();
                  onChange(opt.value);
                }
              }}
              style={{
                flex: 1,
                height: "100%",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 6,
                gap: 4,
                zIndex: 1,
              }}
            >
              {opt.icon ? (
                <View>
                  {React.isValidElement<{ size?: number; strokeWidth?: number }>(opt.icon)
                    ? React.cloneElement(opt.icon, {
                        size: opt.icon.props.size ?? 13,
                        strokeWidth: opt.icon.props.strokeWidth ?? 1.65,
                      })
                    : opt.icon}
                </View>
              ) : null}
              <Text
                numberOfLines={1}
                style={{
                  color: isActive
                    ? resolvedActiveTextColor
                    : resolvedInactiveTextColor,
                  fontFamily: isActive ? "Inter-SemiBold" : "Inter-Medium",
                  fontSize,
                  lineHeight: Math.round(fontSize * 1.35),
                  includeFontPadding: false,
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
