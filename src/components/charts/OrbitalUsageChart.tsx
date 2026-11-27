import React, { useMemo, useState } from "react";
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { CaretRightIcon, SquaresFourIcon } from "phosphor-react-native";
import { DeviceAppUsage } from "../../context/AppContext";
import { HapticsService } from "../../services/haptics";
import { MIN_DISPLAYED_APP_USAGE_MS } from "../../services/storage";
import { getDonutSegmentColors, getThemeSurfaces, resolveColorTheme, ThemeColors } from "../../theme/tokens";
import { ColorTheme } from "../../types";
import { sortCopy } from "../../utils/sort";
import { AppIcon } from "../ui/AppIcon";

export interface OrbitalUsageChartProps {
  totalMs: number;
  apps: DeviceAppUsage[];
  tokens: ThemeColors;
  colorTheme: ColorTheme;
  isDark: boolean;
  selectedKey?: string | null;
  onSelectApp?: (packageName: string | null) => void;
  onPressViewStats?: () => void;
}

const BASE_STAGE_WIDTH = 312;
const BASE_STAGE_HEIGHT = 316;
const BASE_RING_SIZE = 196;
const BASE_STROKE_WIDTH = 12;
const MAX_FLOATING_APPS = 7;
const MIN_BADGE_SIZE = 20;
const MAX_BADGE_SIZE = 44;
const MAX_OTHER_BADGE_SIZE = 30;
const STAGE_EDGE_PADDING = 6;

interface SegmentDatum {
  key: string;
  label: string;
  valueMs: number;
  app: DeviceAppUsage | null;
}

interface ComputedSegment extends SegmentDatum {
  color: string;
  dashLength: number;
  dashOffset: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
}

interface FloatingBadge extends ComputedSegment {
  app: DeviceAppUsage | null;
  badgeSize: number;
  angle: number;
  cx: number;
  cy: number;
  left: number;
  top: number;
}

const formatUsage = (ms: number): string => {
  if (ms <= 0) return "0m";
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes <= 0) return "0m";
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
};

const normalizeAngle = (rad: number): number => {
  const twoPi = 2 * Math.PI;
  return ((rad % twoPi) + twoPi) % twoPi;
};

/**
 * Allocate segment fractions so every slice keeps at least `minFractions[i]` of the ring
 * (fitting each badge centered over its own arc without neighbor overlap) while summing to 1.
 */
const allocateRingFractions = (values: number[], minFractions: number[]): number[] => {
  const count = values.length;
  if (count === 0) return [];
  if (count === 1) return [1];

  const minSum = minFractions.reduce((sum, f) => sum + f, 0);
  const floors = minSum > 0.88 ? minFractions.map((f) => (f / minSum) * 0.88) : minFractions;

  const total = values.reduce((sum, v) => sum + v, 0);
  if (total <= 0) return values.map(() => 1 / count);

  const raw = values.map((v) => v / total);
  const locked = new Array<boolean>(count).fill(false);

  let changed = true;
  while (changed) {
    changed = false;
    let lockedSum = 0;
    let unlockedRawSum = 0;
    for (let i = 0; i < count; i++) {
      if (locked[i]) {
        lockedSum += floors[i];
      } else {
        unlockedRawSum += raw[i];
      }
    }
    const remainingBudget = Math.max(0, 1 - lockedSum);
    if (unlockedRawSum <= 0) break;

    for (let i = 0; i < count; i++) {
      if (!locked[i] && (raw[i] / unlockedRawSum) * remainingBudget < floors[i]) {
        locked[i] = true;
        changed = true;
      }
    }
  }

  let lockedSum = 0;
  let unlockedRawSum = 0;
  for (let i = 0; i < count; i++) {
    if (locked[i]) lockedSum += floors[i];
    else unlockedRawSum += raw[i];
  }
  const remainingBudget = Math.max(0, 1 - lockedSum);

  return raw.map((r, i) =>
    locked[i] ? floors[i] : unlockedRawSum > 0 ? (r / unlockedRawSum) * remainingBudget : remainingBudget / Math.max(1, count - locked.filter(Boolean).length)
  );
};

export const OrbitalUsageChart: React.FC<OrbitalUsageChartProps> = React.memo(({
  totalMs,
  apps,
  tokens,
  colorTheme,
  isDark,
  selectedKey = null,
  onSelectApp,
  onPressViewStats,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && Math.abs(nextWidth - (measuredWidth ?? 0)) > 1) {
      setMeasuredWidth(nextWidth);
    }
  };

  const fallbackWidth = Math.max(240, windowWidth - 40);
  const availableWidth = measuredWidth ?? fallbackWidth;
  const stageWidth = Math.max(240, Math.min(BASE_STAGE_WIDTH, availableWidth));
  const scale = stageWidth / BASE_STAGE_WIDTH;
  const stageHeight = Math.round(BASE_STAGE_HEIGHT * scale);

  const ringSize = scale < 1 ? Math.round(BASE_RING_SIZE * scale) : BASE_RING_SIZE;
  const strokeWidth = scale < 0.85 ? Math.max(10, Math.round(BASE_STROKE_WIDTH * scale)) : BASE_STROKE_WIDTH;
  const ringRadius = (ringSize - strokeWidth) / 2;
  const svgPadding = Math.ceil(strokeWidth * 1.9);
  const svgSize = ringSize + svgPadding * 2;
  const svgCenter = svgSize / 2;
  const circumference = 2 * Math.PI * ringRadius;
  const stageCenterX = stageWidth / 2;
  const stageCenterY = stageHeight / 2;

  const surfaces = getThemeSurfaces(resolveColorTheme(colorTheme), isDark);
  const badgeSurfaceBg = surfaces.elevated;
  const accentInk = isDark ? tokens.accent : tokens.accentInk;

  const {
    hasUsage,
    segments,
    floatingBadges,
    selectedSegment,
    effectiveTotalMs,
  } = useMemo(() => {
    const sortedApps = sortCopy(
      apps.filter((app) => app.usedMs > MIN_DISPLAYED_APP_USAGE_MS),
      (a, b) => b.usedMs - a.usedMs
    );
    const topApps = sortedApps.slice(0, MAX_FLOATING_APPS);

    const topAppsSum = topApps.reduce((sum, app) => sum + app.usedMs, 0);
    const resolvedTotalMs = totalMs > 0 ? Math.max(totalMs, topAppsSum) : topAppsSum;
    const rawRemainingMs = resolvedTotalMs > 0 ? Math.max(0, resolvedTotalMs - topAppsSum) : 0;
    const hasOtherSegment = rawRemainingMs > MIN_DISPLAYED_APP_USAGE_MS;
    const includeOtherSlice = hasOtherSegment || (totalMs > 0 && topApps.length === 0);
    const remainingMs = includeOtherSlice ? rawRemainingMs : 0;
    const effectiveTotal = hasOtherSegment ? resolvedTotalMs : topAppsSum;
    const displayTotal = includeOtherSlice ? resolvedTotalMs : effectiveTotal;

    if (totalMs <= 0 || displayTotal <= 0) {
      return {
        hasUsage: false,
        segments: [] as ComputedSegment[],
        floatingBadges: [] as FloatingBadge[],
        selectedSegment: null as ComputedSegment | null,
        effectiveTotalMs: 0,
      };
    }

    const rawSegments: SegmentDatum[] = topApps.map((app) => ({
      key: app.packageName,
      label: app.appName,
      valueMs: app.usedMs,
      app,
    }));

    if (includeOtherSlice) {
      rawSegments.push({
        key: "__other__",
        label: "Other apps",
        valueMs: remainingMs,
        app: null,
      });
    }

    const maxAppMs = topApps[0]?.usedMs ?? remainingMs;
    const badgeScaleFactor = scale < 1 ? Math.max(0.85, scale) : 1;

    // Precompute proportional badge sizes + orbits so each slice gets exact angular room for its icon.
    const segmentMetrics = rawSegments.map((seg) => {
      const ratio = maxAppMs > 0 ? Math.max(0, Math.min(1, seg.valueMs / maxAppMs)) : 0;
      const maxForBadge = seg.app ? MAX_BADGE_SIZE : MAX_OTHER_BADGE_SIZE;
      const rawSize = MIN_BADGE_SIZE + (maxForBadge - MIN_BADGE_SIZE) * Math.pow(ratio, 0.85);
      const clampedSize = Math.max(MIN_BADGE_SIZE, Math.min(maxForBadge, Math.round(rawSize)));
      const badgeSize = Math.round(clampedSize * badgeScaleFactor);
      const orbitRadius = ringRadius + strokeWidth / 2 + 16 * scale + (badgeSize / 2) * 0.45;
      return { badgeSize, orbitRadius };
    });

    const segmentColorCount = rawSegments.length > 0 ? rawSegments.length : 1;
    const segmentColors = getDonutSegmentColors(colorTheme, segmentColorCount, isDark);
    const visualGap = 5 * scale;
    const capAllowance = 0;
    const minFractions = segmentMetrics.map(({ badgeSize, orbitRadius }) => {
      const minArcLen = Math.max(visualGap + 12, (badgeSize + 8 * scale) * (ringRadius / orbitRadius));
      return minArcLen / circumference;
    });
    const fractions = allocateRingFractions(
      rawSegments.map((s) => s.valueMs),
      minFractions
    );

    let cumulativeArc = 0;
    const computedSegments: ComputedSegment[] = rawSegments.map((seg, idx) => {
      const arcLen = fractions[idx] * circumference;
      const startAngle = (cumulativeArc / circumference) * 2 * Math.PI;
      const endAngle = ((cumulativeArc + arcLen) / circumference) * 2 * Math.PI;
      const midArc = cumulativeArc + arcLen / 2;
      const dashLength =
        rawSegments.length === 1
          ? circumference
          : Math.max(3, arcLen - capAllowance - visualGap);
      const dashOffset = rawSegments.length === 1 ? 0 : -(midArc - dashLength / 2);
      const midAngle = normalizeAngle((midArc / circumference) * 2 * Math.PI);
      cumulativeArc += arcLen;

      return {
        ...seg,
        color: idx < segmentColors.length ? segmentColors[idx] : surfaces.inactiveDot,
        dashLength,
        dashOffset,
        startAngle,
        endAngle,
        midAngle,
      };
    });

    const positionedBadges: FloatingBadge[] = computedSegments.map((seg, idx) => {
      const { badgeSize, orbitRadius } = segmentMetrics[idx];
      const angle = seg.midAngle;
      const rawCx = stageCenterX + orbitRadius * Math.sin(angle);
      const rawCy = stageCenterY - orbitRadius * Math.cos(angle);
      const left = Math.max(
        STAGE_EDGE_PADDING,
        Math.min(stageWidth - badgeSize - STAGE_EDGE_PADDING, rawCx - badgeSize / 2)
      );
      const top = Math.max(
        STAGE_EDGE_PADDING,
        Math.min(stageHeight - badgeSize - STAGE_EDGE_PADDING, rawCy - badgeSize / 2)
      );
      return {
        ...seg,
        badgeSize,
        angle,
        cx: left + badgeSize / 2,
        cy: top + badgeSize / 2,
        left,
        top,
      };
    });

    const matchedSelectedSegment =
      selectedKey
        ? computedSegments.find((seg) => seg.key === selectedKey) ?? null
        : null;

    return {
      hasUsage: true,
      segments: computedSegments,
      floatingBadges: positionedBadges,
      selectedSegment: matchedSelectedSegment,
      effectiveTotalMs: displayTotal,
    };
  }, [
    apps,
    totalMs,
    colorTheme,
    isDark,
    selectedKey,
    scale,
    strokeWidth,
    ringRadius,
    circumference,
    stageWidth,
    stageHeight,
    stageCenterX,
    stageCenterY,
    surfaces.inactiveDot,
  ]);

  const innerDiameter = Math.max(108, ringSize - strokeWidth * 2 - 24);
  const selectedPercent =
    selectedSegment && effectiveTotalMs > 0
      ? Math.max(1, Math.round((selectedSegment.valueMs / effectiveTotalMs) * 100))
      : 0;

  const accessibleSummary = selectedSegment
    ? `${selectedSegment.label}: ${formatUsage(selectedSegment.valueMs)}, ${selectedPercent} percent of today's ${formatUsage(effectiveTotalMs)} screen time.`
    : hasUsage
      ? `Today's screen time: ${formatUsage(effectiveTotalMs)}.`
      : "Today's screen time: 0 minutes. No usage recorded yet.";

  const handleRingPress = (event: GestureResponderEvent) => {
    if (!hasUsage || segments.length === 0 || !onSelectApp) return;

    const dx = event.nativeEvent.locationX - svgCenter;
    const dy = event.nativeEvent.locationY - svgCenter;
    const r = Math.sqrt(dx * dx + dy * dy);
    const innerHitRadius = ringRadius - strokeWidth * 1.6;
    const outerHitRadius = ringRadius + strokeWidth * 1.8;

    if (r < innerHitRadius) {
      if (selectedSegment) {
        HapticsService.tick();
        onSelectApp(null);
      }
      return;
    }

    if (r > outerHitRadius) {
      return;
    }

    const angle = normalizeAngle(Math.atan2(dy, dx) + Math.PI / 2);

    const matchedSegment =
      segments.length === 1
        ? segments[0]
        : segments.find((seg) => angle >= seg.startAngle && angle < seg.endAngle) ??
          segments[segments.length - 1];

    if (!matchedSegment) return;

    const isAlreadySelected = selectedSegment?.key === matchedSegment.key;
    HapticsService.tick();
    onSelectApp(isAlreadySelected ? null : matchedSegment.key);
  };

  // Render non-selected arcs first so the thicker selected arc caps draw cleanly on top.
  const orderedSegments = useMemo(() => {
    if (!selectedSegment) return segments;
    return [
      ...segments.filter((seg) => seg.key !== selectedSegment.key),
      ...segments.filter((seg) => seg.key === selectedSegment.key),
    ];
  }, [segments, selectedSegment]);

  return (
    <View
      onLayout={handleContainerLayout}
      style={{ width: "100%", alignItems: "center", justifyContent: "center" }}
    >
      <View
        accessibilityLabel={accessibleSummary}
        style={{
          width: stageWidth,
          height: stageHeight,
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        {/* Centered Sharp-Cut Segmented Donut Ring */}
        <View
          style={{
            width: svgSize,
            height: svgSize,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Pressable
            onPress={handleRingPress}
            disabled={!hasUsage || !onSelectApp}
            accessibilityRole="button"
            accessibilityLabel={accessibleSummary}
            style={{
              width: svgSize,
              height: svgSize,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View pointerEvents="none" collapsable={false}>
              <Svg pointerEvents="none" width={svgSize} height={svgSize}>
                <G rotation="-90" origin={`${svgCenter}, ${svgCenter}`}>
                  {/* Subtle Base Track */}
                  <Circle
                    cx={svgCenter}
                    cy={svgCenter}
                    r={ringRadius}
                    stroke={surfaces.border}
                    strokeWidth={hasUsage ? Math.max(2, strokeWidth - 6) : strokeWidth}
                    strokeOpacity={hasUsage ? (isDark ? 0.45 : 0.55) : 0.85}
                    fill="none"
                  />

                  {/* Usage Segments */}
                  {hasUsage &&
                    orderedSegments.map((segment) => {
                      const isSelected = Boolean(selectedSegment && segment.key === selectedSegment.key);
                      const isDimmed = Boolean(selectedSegment && !isSelected);

                      return (
                        <Circle
                          key={segment.key}
                          cx={svgCenter}
                          cy={svgCenter}
                          r={ringRadius}
                          stroke={segment.color}
                          strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                          strokeDasharray={
                            segments.length === 1
                              ? undefined
                              : `${segment.dashLength} ${circumference}`
                          }
                          strokeDashoffset={segments.length === 1 ? undefined : segment.dashOffset}
                          strokeLinecap="butt"
                          strokeOpacity={isDimmed ? 0.28 : 1}
                          fill="none"
                        />
                      );
                    })}
                </G>
              </Svg>
            </View>
          </Pressable>

          {/* Center Readout + View Full Stats Action */}
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              width: innerDiameter,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 6,
            }}
          >
            <Pressable
              disabled={!selectedSegment || !onSelectApp}
              onPress={() => {
                if (!selectedSegment || !onSelectApp) return;
                HapticsService.tick();
                onSelectApp(null);
              }}
              accessibilityRole={selectedSegment ? "button" : undefined}
              accessibilityLabel={
                selectedSegment
                  ? `${selectedSegment.label}, ${formatUsage(selectedSegment.valueMs)}. Tap to show total usage.`
                  : accessibleSummary
              }
              style={({ pressed }) => ({
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
                opacity: selectedSegment && pressed ? 0.72 : 1,
              })}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.25}
                style={{
                  fontSize: 10.5,
                  lineHeight: 13,
                  fontFamily: "Inter-SemiBold",
                  textTransform: "uppercase",
                  letterSpacing: 1.1,
                  color: surfaces.textSecondary,
                  textAlign: "center",
                  includeFontPadding: false,
                }}
              >
                TODAY
              </Text>

              {selectedSegment ? (
                <>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    maxFontSizeMultiplier={1.25}
                    ellipsizeMode="tail"
                    style={{
                      fontSize: 12,
                      lineHeight: 15,
                      fontFamily: "Inter-SemiBold",
                      color: accentInk,
                      textAlign: "center",
                      marginTop: 2,
                      includeFontPadding: false,
                    }}
                  >
                    {selectedSegment.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                    maxFontSizeMultiplier={1.25}
                    style={{
                      fontSize: 24,
                      lineHeight: 28,
                      fontFamily: "Inter-Bold",
                      fontVariant: ["tabular-nums"],
                      color: surfaces.textPrimary,
                      textAlign: "center",
                      marginTop: 1,
                      includeFontPadding: false,
                    }}
                  >
                    {formatUsage(selectedSegment.valueMs)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    maxFontSizeMultiplier={1.25}
                    style={{
                      fontSize: 11,
                      lineHeight: 14,
                      fontFamily: "Inter-Medium",
                      fontVariant: ["tabular-nums"],
                      color: surfaces.textSecondary,
                      textAlign: "center",
                      marginTop: 2,
                      includeFontPadding: false,
                    }}
                  >
                    {`${selectedPercent}% of today`}
                  </Text>
                </>
              ) : (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                  maxFontSizeMultiplier={1.25}
                  style={{
                    fontSize: 28,
                    lineHeight: 32,
                    fontFamily: "Inter-Bold",
                    fontVariant: ["tabular-nums"],
                    color: surfaces.textPrimary,
                    textAlign: "center",
                    marginTop: 4,
                    includeFontPadding: false,
                  }}
                >
                  {formatUsage(effectiveTotalMs)}
                </Text>
              )}
            </Pressable>

            {onPressViewStats && (
              <Pressable
                onPress={() => {
                  HapticsService.tick();
                  onPressViewStats();
                }}
                hitSlop={{ top: 4, bottom: 10, left: 14, right: 14 }}
                accessibilityRole="button"
                accessibilityLabel="View full stats"
                style={({ pressed }) => ({
                  marginTop: selectedSegment ? 4 : 6,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    maxFontSizeMultiplier={1.25}
                    style={{
                      flexShrink: 1,
                      fontSize: 11.5,
                      lineHeight: 15,
                      fontFamily: "Inter-Medium",
                      color: accentInk,
                      includeFontPadding: false,
                    }}
                  >
                    View full stats
                  </Text>
                  <CaretRightIcon size={12.5} color={accentInk} weight="bold" />
                </View>
              </Pressable>
            )}
          </View>
        </View>

        {/* Floating Proportional App Icons Around Outer Orbit */}
        {floatingBadges.map((badge) => {
          const isSelected = Boolean(selectedSegment && badge.key === selectedSegment.key);
          const isDimmed = Boolean(selectedSegment && !isSelected);
          const iconSize = Math.max(16, badge.badgeSize - 6);
          const hitPad = badge.badgeSize < 44 ? Math.ceil((44 - badge.badgeSize) / 2) : 0;
          const badgeBorderColor = badge.color;

          return (
            <View
              key={badge.key}
              style={{
                position: "absolute",
                left: badge.left,
                top: badge.top,
                width: badge.badgeSize,
                height: badge.badgeSize,
                zIndex: isSelected ? 20 : 10,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isSelected && (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    width: badge.badgeSize + 8,
                    height: badge.badgeSize + 8,
                    borderRadius: (badge.badgeSize + 8) / 2,
                    backgroundColor: `${badge.color}28`,
                  }}
                />
              )}
              <Pressable
                onPress={() => {
                  HapticsService.tick();
                  onSelectApp?.(isSelected ? null : badge.key);
                }}
                hitSlop={hitPad > 0 ? hitPad : undefined}
                accessibilityRole="button"
                accessibilityLabel={`${badge.label}, ${formatUsage(badge.valueMs)}${isSelected ? ", selected" : ""}`}
                accessibilityState={{ selected: isSelected }}
                style={{
                  width: badge.badgeSize,
                  height: badge.badgeSize,
                  borderRadius: badge.badgeSize / 2,
                  backgroundColor: badgeSurfaceBg,
                  borderWidth: isSelected ? 2.25 : 1.5,
                  borderColor: badgeBorderColor,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isDimmed ? 0.45 : 1,
                  transform: [{ scale: isSelected ? 1.08 : 1 }],
                  shadowColor: isSelected ? badge.color : "#000000",
                  shadowOffset: { width: 0, height: isDark ? 4 : 3 },
                  shadowOpacity: isSelected ? (isDark ? 0.5 : 0.35) : isDark ? 0.3 : 0.09,
                  shadowRadius: isSelected ? 9 : 5,
                  elevation: isSelected ? 7 : 3,
                }}
              >
                <View
                  style={{
                    width: iconSize,
                    height: iconSize,
                    borderRadius: iconSize / 2,
                    backgroundColor: badge.app ? undefined : tokens.accent,
                    overflow: "hidden",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {badge.app ? (
                    <AppIcon
                      iconUri={badge.app.iconUri}
                      iconBase64={badge.app.iconBase64}
                      size={iconSize}
                    />
                  ) : (
                    <SquaresFourIcon
                      size={Math.round(iconSize * 0.72)}
                      color={tokens.onAccent}
                      weight="fill"
                    />
                  )}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
});
