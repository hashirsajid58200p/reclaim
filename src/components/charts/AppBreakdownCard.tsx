import React, { useMemo } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { CaretDownIcon, CaretUpIcon, StackIcon } from "phosphor-react-native";
import { ThemeColors } from "../../theme/tokens";
import { MIN_DISPLAYED_APP_USAGE_MS } from "../../services/storage";
import { sortCopy } from "../../utils/sort";
import { AppIcon } from "../ui/AppIcon";
import { SpringPressable } from "../ui/AnimatedPrimitives";
import { InlineNotice } from "../ui/InlineNotice";

export interface AppBreakdownItem {
  packageName: string;
  appName: string;
  usedMs: number;
  iconUri?: string;
  iconBase64?: string;
}

export interface AppBreakdownCardProps {
  apps: AppBreakdownItem[];
  totalMs: number;
  isLoading: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  tokens: ThemeColors;
  formatDuration: (ms: number) => string;
  colors?: string[];
  collapsedCount?: number;
}

export const AppBreakdownCard: React.FC<AppBreakdownCardProps> = React.memo(({
  apps,
  totalMs,
  isLoading,
  errorMessage,
  onRetry,
  expanded,
  onToggleExpanded,
  tokens,
  formatDuration,
  colors,
  collapsedCount = 6,
}) => {
  const qualifyingApps = useMemo(
    () =>
      sortCopy(
        apps.filter((a) => a.usedMs > MIN_DISPLAYED_APP_USAGE_MS),
        (a, b) => b.usedMs - a.usedMs
      ),
    [apps]
  );

  const visibleApps = useMemo(
    () => (expanded ? qualifyingApps : qualifyingApps.slice(0, collapsedCount)),
    [qualifyingApps, expanded, collapsedCount]
  );

  const qualifyingSumMs = useMemo(
    () => qualifyingApps.reduce((acc, a) => acc + a.usedMs, 0),
    [qualifyingApps]
  );

  const otherMs = Math.max(0, totalMs - qualifyingSumMs);
  const showOtherRow =
    otherMs >= 1000 && (expanded || qualifyingApps.length <= collapsedCount);

  const maxAppMs = useMemo(
    () =>
      Math.max(
        1,
        ...qualifyingApps.map((a) => a.usedMs),
        showOtherRow ? otherMs : 0
      ),
    [qualifyingApps, showOtherRow, otherMs]
  );

  if (isLoading) {
    return (
      <View
        style={{
          backgroundColor: tokens.surface,
          borderColor: tokens.borderSubtle,
          borderWidth: 1,
          borderRadius: 16,
          padding: 16,
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="small" color={tokens.accentInk} />
      </View>
    );
  }

  if (errorMessage && qualifyingApps.length === 0 && !showOtherRow) {
    return <InlineNotice message={errorMessage} onRetry={onRetry} />;
  }

  if (qualifyingApps.length === 0 && !showOtherRow) {
    return (
      <View
        style={{
          backgroundColor: tokens.surface,
          borderColor: tokens.borderSubtle,
          borderWidth: 1,
          borderRadius: 16,
          padding: 16,
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: "Inter-Regular",
            fontSize: 12,
            lineHeight: 17,
            color: tokens.textSecondary,
          }}
        >
          No app activity recorded for this day.
        </Text>
      </View>
    );
  }

  return (
    <View>
      {errorMessage ? <InlineNotice message={errorMessage} onRetry={onRetry} /> : null}
      <View
        style={{
          backgroundColor: tokens.surface,
          borderColor: tokens.borderSubtle,
          borderWidth: 1,
          borderRadius: 16,
          overflow: "hidden",
        }}
      >
        {visibleApps.map((app, index) => {
          const isLast = index === visibleApps.length - 1 && !showOtherRow;
          const barWidthPct = Math.min(
            100,
            Math.max(4, Math.round((app.usedMs / maxAppMs) * 100))
          );
          const barColor =
            colors && colors.length > 0
              ? colors[index % colors.length]
              : tokens.accent;

          return (
            <View key={app.packageName}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                }}
              >
                <AppIcon
                  iconUri={app.iconUri}
                  iconBase64={app.iconBase64}
                  size={32}
                  style={{ marginRight: 12 }}
                />

                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    {app.appName}
                  </Text>

                  <View
                    style={{
                      width: "100%",
                      height: 4,
                      backgroundColor: tokens.chartTrack,
                      borderRadius: 999,
                      marginTop: 6,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: `${barWidthPct}%`,
                        height: "100%",
                        backgroundColor: barColor,
                        borderRadius: 999,
                      }}
                    />
                  </View>
                </View>

                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: tokens.textPrimary,
                  }}
                >
                  {formatDuration(app.usedMs)}
                </Text>
              </View>

              {!isLast ? (
                <View
                  style={{
                    height: 1,
                    backgroundColor: tokens.borderSubtle,
                    marginLeft: 58,
                  }}
                />
              ) : null}
            </View>
          );
        })}

        {showOtherRow ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 12,
              paddingHorizontal: 14,
            }}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                backgroundColor: tokens.background,
                borderWidth: 1,
                borderColor: tokens.borderSubtle,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 12,
              }}
            >
              <StackIcon size={16} color={tokens.textSecondary} weight="fill" />
            </View>

            <View style={{ flex: 1, marginRight: 12 }}>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13.5,
                  lineHeight: 18,
                  color: tokens.textPrimary,
                }}
              >
                Other
              </Text>

              <View
                style={{
                  width: "100%",
                  height: 4,
                  backgroundColor: tokens.chartTrack,
                  borderRadius: 999,
                  marginTop: 6,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    width: `${Math.min(100, Math.max(4, Math.round((otherMs / maxAppMs) * 100)))}%`,
                    height: "100%",
                    backgroundColor: tokens.shades[2],
                    borderRadius: 999,
                  }}
                />
              </View>
            </View>

            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 12.5,
                lineHeight: 16,
                fontVariant: ["tabular-nums"],
                color: tokens.textPrimary,
              }}
            >
              {formatDuration(otherMs)}
            </Text>
          </View>
        ) : null}

        {qualifyingApps.length > collapsedCount ? (
          <SpringPressable
            haptic="tick"
            scaleTo={0.98}
            onPress={onToggleExpanded}
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Show fewer apps" : "Show all apps"}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 44,
              borderTopWidth: 1,
              borderTopColor: tokens.borderSubtle,
              gap: 5,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 12,
                lineHeight: 16,
                color: tokens.accentInk,
              }}
            >
              {expanded ? "Show fewer apps" : "Show all apps"}
            </Text>
            {expanded ? (
              <CaretUpIcon size={14} color={tokens.accentInk} weight="bold" />
            ) : (
              <CaretDownIcon size={14} color={tokens.accentInk} weight="bold" />
            )}
          </SpringPressable>
        ) : null}
      </View>
    </View>
  );
});
