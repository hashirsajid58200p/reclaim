import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityRole,
  Animated,
  GestureResponderEvent,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
  View,
  ViewStyle,
} from "react-native";
import { useThemeTokens } from "../../context/AppContext";
import { HapticsService } from "../../services/haptics";
import { useReducedMotion } from "../../hooks/useReducedMotion";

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

  useEffect(() => {
    return () => {
      scaleAnim.stopAnimation();
    };
  }, [scaleAnim]);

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

export interface SlidingSegmentedControlProps<T extends string | number> {
  options: Array<{ label: string; value: T; icon?: React.ReactNode }>;
  value: T | null;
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
  const { tokens } = useThemeTokens();
  const reduceMotion = useReducedMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const segmentCount = Math.max(1, options.length);
  const rawIndex = value === null ? -1 : options.findIndex((opt) => opt.value === value);
  const hasSelection = rawIndex >= 0;
  const activeIndex = Math.max(0, rawIndex);
  const prevActiveIndexRef = useRef(activeIndex);
  const segmentWidth = trackWidth > 0 ? trackWidth / segmentCount : 0;

  useEffect(() => {
    if (!hasSelection) {
      hasInitializedRef.current = false;
      return;
    }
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
  }, [hasSelection, activeIndex, segmentWidth, reduceMotion, translateX]);

  const resolvedActiveColor = activeColor ?? tokens.accent;
  const resolvedActiveTextColor = activeTextColor ?? tokens.onAccent;
  const resolvedInactiveTextColor = inactiveTextColor ?? tokens.textSecondary;
  const flattenedContainer = StyleSheet.flatten(containerStyle) || {};
  const resolvedBorderColor = flattenedContainer.borderColor ?? tokens.borderSubtle;
  const innerRadius = Math.max(0, borderRadius - 1);

  return (
    <View
      accessibilityRole="tablist"
      style={[
        containerStyle,
        {
          width: "100%",
          minHeight: height,
          borderRadius,
          backgroundColor: flattenedContainer.backgroundColor ?? "transparent",
          borderWidth: 1,
          borderColor: resolvedBorderColor,
          padding: 0,
          paddingHorizontal: 0,
          paddingVertical: 0,
          gap: 0,
          overflow: "hidden",
          flexDirection: "row",
          alignItems: "stretch",
        },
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
          minHeight: Math.max(0, height - 2),
          flexDirection: "row",
          alignItems: "stretch",
          position: "relative",
          borderRadius: innerRadius,
          overflow: "hidden",
        }}
      >
        {hasSelection && (segmentWidth > 0 || activeIndex === 0) && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: `${100 / segmentCount}%`,
              borderRadius: 0,
              borderTopLeftRadius: activeIndex === 0 ? innerRadius : 0,
              borderBottomLeftRadius: activeIndex === 0 ? innerRadius : 0,
              borderTopRightRadius: activeIndex === segmentCount - 1 ? innerRadius : 0,
              borderBottomRightRadius: activeIndex === segmentCount - 1 ? innerRadius : 0,
              backgroundColor: resolvedActiveColor,
              zIndex: 0,
              transform: [{ translateX }],
            }}
          />
        )}

        {options.map((opt, idx) => {
          const isActive = opt.value === value;
          return (
            <React.Fragment key={String(opt.value)}>
              {idx > 0 && (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: `${(idx * 100) / segmentCount}%`,
                    width: 1,
                    backgroundColor: resolvedBorderColor,
                    zIndex: 2,
                  }}
                />
              )}
              <TouchableOpacity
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
                  borderRadius: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 6,
                  paddingVertical: 6,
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
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={{
                    flexShrink: 1,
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
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

export interface FlushSegmentedOption<T extends string | number> {
  label: string;
  value: T;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}

export interface FlushSegmentedGroupProps<T extends string | number> {
  options: Array<FlushSegmentedOption<T>>;
  value: T | null | undefined;
  onChange: (value: T) => void;
  accessibilityRole?: AccessibilityRole;
  itemAccessibilityRole?: AccessibilityRole;
  height?: number;
  borderRadius?: number;
  borderColor?: string;
  activeBackgroundColor: string;
  inactiveBackgroundColor: string;
  activeTextColor: string;
  inactiveTextColor: string;
  fontSize?: number;
  haptic?: SpringHapticType;
  gapBetweenIconAndText?: number;
}

/**
 * Flush segmented group with 0px inner seams, 1px vertical dividers, and nullable selection support.
 */
export function FlushSegmentedGroup<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityRole = "tablist",
  itemAccessibilityRole = "tab",
  height = 38,
  borderRadius = 8,
  borderColor,
  activeBackgroundColor,
  inactiveBackgroundColor,
  activeTextColor,
  inactiveTextColor,
  fontSize = 13,
  haptic = "none",
  gapBetweenIconAndText = 8,
}: FlushSegmentedGroupProps<T>) {
  const { tokens } = useThemeTokens();
  const resolvedBorderColor = borderColor ?? tokens.borderSubtle;
  const innerRadius = Math.max(0, borderRadius - 1);

  return (
    <View
      accessibilityRole={accessibilityRole}
      style={{
        width: "100%",
        minHeight: height,
        borderRadius,
        borderWidth: 1,
        borderColor: resolvedBorderColor,
        backgroundColor: inactiveBackgroundColor,
        overflow: "hidden",
        flexDirection: "row",
        alignItems: "stretch",
        padding: 0,
        gap: 0,
      }}
    >
      {options.map((opt, idx) => {
        const isSelected = opt.value === value;
        const isFirst = idx === 0;
        const isLast = idx === options.length - 1;

        return (
          <React.Fragment key={String(opt.value)}>
            {idx > 0 && (
              <View
                pointerEvents="none"
                style={{
                  width: 1,
                  alignSelf: "stretch",
                  backgroundColor: resolvedBorderColor,
                }}
              />
            )}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                if (isSelected) return;
                if (haptic === "tick") HapticsService.tick();
                else if (haptic === "pulse") HapticsService.pulse();
                else if (haptic === "stamp") HapticsService.stamp();
                onChange(opt.value);
              }}
              accessibilityRole={itemAccessibilityRole}
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={opt.accessibilityLabel ?? opt.label}
              style={{
                flex: 1,
                borderRadius: 0,
                borderTopLeftRadius: isFirst ? innerRadius : 0,
                borderBottomLeftRadius: isFirst ? innerRadius : 0,
                borderTopRightRadius: isLast ? innerRadius : 0,
                borderBottomRightRadius: isLast ? innerRadius : 0,
                backgroundColor: isSelected ? activeBackgroundColor : inactiveBackgroundColor,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 8,
                paddingVertical: 6,
                gap: gapBetweenIconAndText,
              }}
            >
              {opt.icon ?? null}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={{
                  flexShrink: 1,
                  fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                  fontSize,
                  lineHeight: Math.round(fontSize * 1.3),
                  includeFontPadding: false,
                  fontVariant: ["tabular-nums"],
                  color: isSelected ? activeTextColor : inactiveTextColor,
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          </React.Fragment>
        );
      })}
    </View>
  );
}
