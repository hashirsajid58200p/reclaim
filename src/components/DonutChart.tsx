import React from "react";
import { View, Text } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { ThemeColors } from "../theme/tokens";

export interface DonutChartSlice {
  key: string;
  name: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  totalMs: number;
  slices: DonutChartSlice[];
  tokens: ThemeColors;
  size?: number;
  strokeWidth?: number;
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
  size = 200,
  strokeWidth = 22,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const totalSliceValue = slices.reduce((acc, curr) => acc + curr.value, 0);
  const hasData = totalMs > 0 && totalSliceValue > 0 && slices.length > 0;

  const accessibleSummary = hasData
    ? `Today's screen time: ${formatMs(totalMs)}. Top apps: ${slices
        .map((s) => `${s.name} ${formatMs(s.value)}`)
        .join(", ")}`
    : `Today's screen time: 0 minutes. No app usage recorded.`;

  let cumulativeOffset = 0;
  const gap = slices.length > 1 ? 3 : 0;

  return (
    <View
      accessible={true}
      accessibilityRole="image"
      accessibilityLabel={accessibleSummary}
      className="items-center justify-center my-3"
    >
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Svg width={size} height={size}>
          <G rotation="-90" origin={`${center}, ${center}`}>
            {/* Background Base Track */}
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke={tokens.chartTrack}
              strokeWidth={strokeWidth}
              fill="none"
            />

            {/* Slices */}
            {hasData &&
              slices.map((slice) => {
                const fraction = slice.value / totalSliceValue;
                const segmentLength = fraction * circumference;
                const dashLength = Math.max(1, segmentLength - gap);
                const offset = cumulativeOffset;
                cumulativeOffset += segmentLength;

                return (
                  <Circle
                    key={slice.key}
                    cx={center}
                    cy={center}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                    fill="none"
                  />
                );
              })}
          </G>
        </Svg>

        {/* Central Total Metric */}
        <View
          pointerEvents="none"
          style={{ position: "absolute", alignItems: "center", justifyContent: "center" }}
        >
          <Text
            numberOfLines={1}
            style={{
              color: tokens.textPrimary,
              fontSize: 30,
              lineHeight: 36,
              fontFamily: "WorkSans_600SemiBold",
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
              fontFamily: "WorkSans_400Regular",
              textAlign: "center",
              marginTop: 1,
            }}
          >
            Today
          </Text>
        </View>
      </View>

      {/* Compact Legend */}
      {hasData && (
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
                style={{ color: tokens.textSecondary }}
                className="font-body text-[12px]"
              >
                {slice.name}{" "}
                <Text
                  style={{ color: tokens.textPrimary }}
                  className="font-body-semibold"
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
