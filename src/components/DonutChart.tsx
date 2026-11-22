import React from "react";
import { View, Text, GestureResponderEvent } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { ThemeColors } from "../theme/tokens";
import { HapticsService } from "../services/haptics";

export interface DonutChartSlice {
  key: string;
  name: string;
  value: number;
  color: string;
}

export interface DonutChartProps {
  totalMs: number;
  slices: DonutChartSlice[];
  tokens: ThemeColors;
  size?: number;
  strokeWidth?: number;
  showCenterText?: boolean;
  showLegend?: boolean;
  selectedSliceKey?: string | null;
  onSelectSlice?: (slice: DonutChartSlice | null) => void;
  interactive?: boolean;
}

const formatMs = (ms: number): string => {
  const totalMinutes = Math.round(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
};

export const DonutChart: React.FC<DonutChartProps> = ({
  totalMs,
  slices,
  tokens,
  size = 116,
  strokeWidth = 14,
  showCenterText = true,
  showLegend = true,
  selectedSliceKey = null,
  onSelectSlice,
  interactive = true,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const [tooltipSize, setTooltipSize] = React.useState({ width: 92, height: 40 });
  const tooltipWidth = tooltipSize.width;
  const tooltipHeight = tooltipSize.height;

  const totalSliceValue = slices.reduce((acc, curr) => acc + curr.value, 0);
  const hasData = totalMs > 0 && totalSliceValue > 0 && slices.length > 0;

  const accessibleSummary = hasData
    ? `Today's screen time: ${formatMs(totalMs)}. Top apps: ${slices
        .map((s) => `${s.name} ${formatMs(s.value)}${s.key === selectedSliceKey ? " (selected)" : ""}`)
        .join(", ")}`
    : `Today's screen time: 0 minutes. No app usage recorded.`;

  let cumulativeOffset = 0;
  const gap = slices.length > 1 ? 3.5 : 0;

  // Track slice angles to position tooltip accurately
  let selectedMidAngle: number | null = null;
  let selectedSlice: DonutChartSlice | null = null;

  const sliceCalculations = slices.map((slice) => {
    const fraction = slice.value / totalSliceValue;
    const segmentLength = fraction * circumference;
    const dashLength = Math.max(1, segmentLength - gap);
    const offset = cumulativeOffset;

    const startAngle = (offset / circumference) * 2 * Math.PI;
    const endAngle = ((offset + segmentLength) / circumference) * 2 * Math.PI;
    const midAngle = (startAngle + endAngle) / 2;

    if (slice.key === selectedSliceKey) {
      selectedMidAngle = midAngle;
      selectedSlice = slice;
    }

    cumulativeOffset += segmentLength;

    return {
      slice,
      dashLength,
      offset,
      startAngle,
      endAngle,
      midAngle,
    };
  });

  const handleTouchEnd = (event: GestureResponderEvent) => {
    if (!interactive || !hasData) return;
    const { locationX, locationY } = event.nativeEvent;
    const dx = locationX - center;
    const dy = locationY - center;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Hit-testing ring boundaries:
    // Inner hole radius: radius - strokeWidth / 2
    // Outer edge radius: radius + strokeWidth / 2
    const innerBound = radius - strokeWidth / 2 - 5;
    const outerBound = radius + strokeWidth / 2 + 10;

    if (dist < innerBound || dist > outerBound) {
      // Tap in the central hole or outside the donut ring -> dismiss tooltip
      if (selectedSliceKey) {
        HapticsService.tick();
        onSelectSlice?.(null);
      }
      return;
    }

    // Angle clockwise from 12 o'clock in radians [0, 2*PI)
    let angle = Math.atan2(dy, dx) + Math.PI / 2;
    if (angle < 0) angle += 2 * Math.PI;

    // Match slice by angle
    const match = sliceCalculations.find(
      (calc) => angle >= calc.startAngle && angle < calc.endAngle
    );

    HapticsService.tick();
    if (match) {
      if (match.slice.key === selectedSliceKey) {
        // Toggle dismissal on re-tapping selected segment
        onSelectSlice?.(null);
      } else {
        onSelectSlice?.(match.slice);
      }
    } else {
      onSelectSlice?.(null);
    }
  };

  // Tooltip coordinates calculation
  let tooltipTop = 4;
  let tooltipLeft = center - tooltipWidth / 2;
  let caretOffset = 0;
  let caretAtBottom = true;

  if (selectedMidAngle !== null) {
    const xMid = center + radius * Math.sin(selectedMidAngle);
    const yMid = center - radius * Math.cos(selectedMidAngle);
    // Vertical direction in screen coordinates (-1 at 12 o'clock, +1 at 6 o'clock)
    const verticalDir = -Math.cos(selectedMidAngle);
    const rInner = radius - strokeWidth / 2;
    const py = center + rInner * verticalDir;

    let rawTop: number;
    if (verticalDir < -0.35) {
      // Top half -> position below inner arc point, moving inward toward center hole
      rawTop = py + 8;
      caretAtBottom = false;
    } else if (verticalDir > 0.35) {
      // Bottom half -> position above inner arc point, moving inward toward center hole
      rawTop = py - tooltipHeight - 8;
      caretAtBottom = true;
    } else {
      // Horizontal band -> float just above slice midpoint
      rawTop = yMid - tooltipHeight - 6;
      caretAtBottom = true;
    }

    const maxTop = Math.max(4, size - 44);
    tooltipTop = Math.max(4, Math.min(maxTop, rawTop));

    // Keep tooltip horizontally aligned and clamped within container bounds
    const maxLeft = size - tooltipWidth + 4;
    const minLeft = Math.min(-24, maxLeft);
    tooltipLeft = Math.max(minLeft, Math.min(maxLeft, xMid - tooltipWidth / 2));
    caretOffset = Math.max(
      -tooltipWidth / 2 + 10,
      Math.min(tooltipWidth / 2 - 10, xMid - (tooltipLeft + tooltipWidth / 2))
    );
  }

  return (
    <View
      accessible={true}
      accessibilityRole="image"
      accessibilityLabel={accessibleSummary}
      style={{ alignItems: "center", justifyContent: "center" }}
    >
      <View
        onStartShouldSetResponder={() => interactive && hasData}
        onResponderRelease={handleTouchEnd}
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
          overflow: "visible",
        }}
      >
        <Svg width={size} height={size} style={{ overflow: "visible" }}>
          <G rotation="-90" origin={`${center}, ${center}`}>
            {/* Background Base Track (Zero-Grey Surface + 1px Hairlines) */}
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke={tokens.surface}
              strokeWidth={strokeWidth}
              fill="none"
            />
            <Circle
              cx={center}
              cy={center}
              r={Math.max(1, radius - strokeWidth / 2)}
              stroke={tokens.borderSubtle}
              strokeWidth={1}
              fill="none"
            />
            <Circle
              cx={center}
              cy={center}
              r={radius + strokeWidth / 2}
              stroke={tokens.borderSubtle}
              strokeWidth={1}
              fill="none"
            />

            {/* Slices */}
            {hasData &&
              sliceCalculations.map(({ slice, dashLength, offset }) => {
                const isSelected = slice.key === selectedSliceKey;

                return (
                  <React.Fragment key={slice.key}>
                    {/* Outline separation for selected slice */}
                    {isSelected && (
                      <Circle
                        cx={center}
                        cy={center}
                        r={radius}
                        stroke={tokens.background}
                        strokeWidth={strokeWidth + 4}
                        strokeDasharray={`${dashLength + 1} ${circumference}`}
                        strokeDashoffset={-(offset - 0.5)}
                        strokeLinecap="butt"
                        fill="none"
                      />
                    )}

                    {/* Segment Arc */}
                    <Circle
                      cx={center}
                      cy={center}
                      r={radius}
                      stroke={slice.color}
                      strokeWidth={isSelected ? strokeWidth + 2 : strokeWidth}
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={-offset}
                      strokeLinecap="butt"
                      fill="none"
                    />
                  </React.Fragment>
                );
              })}
          </G>
        </Svg>

        {/* Central Total Metric (Optional, omitted on redesigned Home) */}
        {showCenterText && (
          <View
            pointerEvents="none"
            style={{ position: "absolute", alignItems: "center", justifyContent: "center" }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: tokens.textPrimary,
                fontSize: 28,
                lineHeight: 34,
                fontFamily: "Inter-SemiBold",
                fontVariant: ["tabular-nums"],
                textAlign: "center",
              }}
            >
              {formatMs(totalMs)}
            </Text>
            <Text
              style={{
                color: tokens.textSecondary,
                fontSize: 13,
                lineHeight: 18,
                fontFamily: "Inter-Regular",
                textAlign: "center",
                marginTop: 1,
              }}
            >
              Today
            </Text>
          </View>
        )}

        {/* Anchored Tooltip */}
        {selectedSlice && (
          <View
            pointerEvents="none"
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              if (
                Math.abs(width - tooltipSize.width) > 0.5 ||
                Math.abs(height - tooltipSize.height) > 0.5
              ) {
                setTooltipSize({ width, height });
              }
            }}
            style={{
              position: "absolute",
              top: tooltipTop,
              left: tooltipLeft,
              zIndex: 80,
              elevation: 12,
              alignItems: "center",
            }}
          >
            {!caretAtBottom && (
              <View
                style={{
                  width: 0,
                  height: 0,
                  borderLeftWidth: 5,
                  borderRightWidth: 5,
                  borderBottomWidth: 5,
                  borderLeftColor: "transparent",
                  borderRightColor: "transparent",
                  borderBottomColor: tokens.surface,
                  alignSelf: "center",
                  transform: [{ translateX: caretOffset }],
                }}
              />
            )}
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 4,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.18,
                shadowRadius: 4,
                elevation: 12,
                minWidth: 64,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: tokens.textPrimary,
                  fontSize: 11.5,
                  lineHeight: 15,
                  fontFamily: "Inter-Medium",
                  textAlign: "center",
                  includeFontPadding: false,
                }}
              >
                {(selectedSlice as DonutChartSlice).name}
              </Text>
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontSize: 11,
                  lineHeight: 14,
                  fontFamily: "Inter-Medium",
                  fontVariant: ["tabular-nums"],
                  textAlign: "center",
                  marginTop: 1,
                  includeFontPadding: false,
                }}
              >
                {formatMs((selectedSlice as DonutChartSlice).value)}
              </Text>
            </View>
            {caretAtBottom && (
              <View
                style={{
                  width: 0,
                  height: 0,
                  borderLeftWidth: 5,
                  borderRightWidth: 5,
                  borderTopWidth: 5,
                  borderLeftColor: "transparent",
                  borderRightColor: "transparent",
                  borderTopColor: tokens.surface,
                  alignSelf: "center",
                  transform: [{ translateX: caretOffset }],
                }}
              />
            )}
          </View>
        )}
      </View>

      {/* Compact Legend (Optional, omitted on redesigned Home) */}
      {showLegend && hasData && (
        <View className="flex-row flex-wrap items-center justify-center gap-x-4 gap-y-2 mt-4 px-2">
          {slices.map((slice) => (
            <View key={slice.key} className="flex-row items-center gap-1.5">
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: slice.color,
                }}
              />
              <Text
                numberOfLines={1}
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                }}
              >
                {slice.name}{" "}
                <Text
                  style={{
                    color: tokens.textPrimary,
                    fontFamily: "Inter-Medium",
                    fontSize: 11.5,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatMs(slice.value)}
                </Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};
