import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  Animated,
  Modal as RNModal,
  Platform,
  StatusBar,
  TouchableWithoutFeedback,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AppIcon } from "../components/ui/AppIcon";
import { BlackoutLogo } from "../components/ui/BlackoutLogo";
import { ProgressBar } from "../components/ui/ProgressBar";
import { StatusPill } from "../components/ui/StatusPill";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { DonutChart, DonutChartSlice } from "../components/DonutChart";
import { getDonutSegmentColors } from "../theme/tokens";
import {
  Play,
  Plus,
  ShieldAlert,
  Trash2,
  Layers,
  ChevronRight,
} from "lucide-react-native";
import { TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import { getEffectiveDailyLimitMs, isScheduleActiveToday } from "../services/storage";

const formatMs = (ms: number): string => {
  if (ms <= 0) return "0m";
  const totalMinutes = Math.round(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
};

const formatHeroUsage = (ms: number): string => {
  if (ms <= 0) return "0m";
  const totalMinutes = Math.round(ms / (1000 * 60));
  if (totalMinutes === 0) return "0m";
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
};

const formatRemaining = (limitMs: number, usedMs: number): string => {
  const rem = Math.max(0, limitMs - usedMs);
  return `${formatMs(rem)} left`;
};

interface DialogConfig {
  visible: boolean;
  title: string;
  description: string;
  variant?: "default" | "danger" | "warning" | "info" | "success";
  calloutText?: string;
  calloutVariant?: "danger" | "warning" | "info";
  confirmLabel?: string;
  cancelLabel?: string;
  singleButton?: boolean;
  onConfirm?: () => void;
  onCancel: () => void;
}

export const HomeScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    trackedApps,
    setCurrentScreen,
    permissions,
    effectiveTheme,
    colorTheme,
    tokens,
    todayDeviceUsage,
    todayTotalUsageMs,
    refreshUsageStats,
    usageError,
    unlockTrackedApp,
    removeTrackedApp,
    updateAppAllowance,
    isInitialized,
    focusSession,
    startFocusSession,
    refreshFocusSession,
  } = useApp();

  const [editingApp, setEditingApp] = useState<TrackedApp | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(30);
  const [editScheduleType, setEditScheduleType] = useState<"everyday" | "weekdays" | "weekends">("everyday");
  const [selectedFocusDuration, setSelectedFocusDuration] = useState<number>(25);
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);
  const [selectedSliceKey, setSelectedSliceKey] = useState<string | null>(null);

  const isDark = effectiveTheme === "dark";

  useEffect(() => {
    refreshFocusSession();
  }, [refreshFocusSession]);

  useEffect(() => {
    if (!focusSession?.active || !focusSession.endTimestamp) {
      setFocusRemainingSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.floor((focusSession.endTimestamp - Date.now()) / 1000));
      setFocusRemainingSeconds(remaining);
      if (remaining <= 0) {
        refreshFocusSession();
      }
    };
    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [focusSession?.active, focusSession?.endTimestamp, refreshFocusSession]);

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const hoursBumpAnim = useRef(new Animated.Value(1)).current;
  const minutesBumpAnim = useRef(new Animated.Value(1)).current;

  const bumpHours = () => {
    Animated.sequence([
      Animated.timing(hoursBumpAnim, { toValue: 1.15, duration: 60, useNativeDriver: true }),
      Animated.timing(hoursBumpAnim, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start();
  };

  const bumpMinutes = () => {
    Animated.sequence([
      Animated.timing(minutesBumpAnim, { toValue: 1.15, duration: 60, useNativeDriver: true }),
      Animated.timing(minutesBumpAnim, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start();
  };

  const [dialogConfig, setDialogConfig] = useState<DialogConfig>({
    visible: false,
    title: "",
    description: "",
    onCancel: () => {},
  });

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, visible: false }));
  };

  const openEditModal = (app: TrackedApp) => {
    HapticsService.tick();
    const totalMinutes = Math.round(app.dailyLimitMs / (1000 * 60));
    setEditHours(Math.floor(totalMinutes / 60));
    setEditMinutes(totalMinutes % 60);
    setEditScheduleType(app.scheduleType || "everyday");
    setEditingApp(app);
  };

  const handleSaveAllowance = async () => {
    if (!editingApp) return;
    const newLimitMs = (editHours * 60 + editMinutes) * 60 * 1000;
    if (newLimitMs < 60000) {
      setEditingApp(null);
      setDialogConfig({
        visible: true,
        title: "Minimum limit required",
        description: "Daily limits must be at least 1 minute",
        variant: "warning",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
      return;
    }

    const res = await updateAppAllowance(editingApp.packageName, newLimitMs, editScheduleType);
    if (!res.success) {
      setEditingApp(null);
      setDialogConfig({
        visible: true,
        title: "Limit locked today",
        description: "Limits can't be raised until 12:00 AM",
        variant: "info",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
      return;
    }

    HapticsService.tick();
    setEditingApp(null);
  };

  const promptRemoveApp = (app: TrackedApp) => {
    HapticsService.stamp();
    setDialogConfig({
      visible: true,
      title: "Remove app limit?",
      description: `Stop tracking ${app.appName}? Today's usage stays in your history.`,
      variant: "danger",
      confirmLabel: "Remove limit",
      cancelLabel: "Cancel",
      onConfirm: async () => {
        closeDialog();
        const res = await removeTrackedApp(app.packageName);
        if (!res.success) {
          setDialogConfig({
            visible: true,
            title: `${app.appName} is locked`,
            description: "Locked apps can't be removed until 12:00 AM",
            variant: "info",
            singleButton: true,
            confirmLabel: "OK",
            onCancel: closeDialog,
          });
        }
      },
      onCancel: closeDialog,
    });
  };

  const handleUnlockPress = async (app: TrackedApp) => {
    if (app.isLocked) {
      HapticsService.stamp();
      setDialogConfig({
        visible: true,
        title: `${app.appName} is locked`,
        description: "Locked apps can't be removed until 12:00 AM",
        variant: "info",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
    } else {
      promptRemoveApp(app);
    }
  };

  useEffect(() => {
    refreshUsageStats();
  }, [refreshUsageStats]);

  // Aggregate total screen time
  const totalUsedTodayMs =
    todayTotalUsageMs > 0
      ? todayTotalUsageMs
      : todayDeviceUsage.reduce((acc, curr) => acc + curr.usedMs, 0);

  // Filter valid device usage apps (excluding negligible <= 1m usage)
  const validDeviceApps = useMemo(() => {
    return todayDeviceUsage
      .filter((u) => u.usedMs > 60000)
      .sort((a, b) => b.usedMs - a.usedMs);
  }, [todayDeviceUsage]);

  // Exactly top 3 most-used apps for activity section
  const top3Apps = useMemo(() => {
    return validDeviceApps.slice(0, 3);
  }, [validDeviceApps]);

  const maxTop3Ms = useMemo(() => {
    if (top3Apps.length === 0) return 1;
    return Math.max(...top3Apps.map((a) => a.usedMs), 1);
  }, [top3Apps]);

  // Donut chart slices using theme shade family (up to 10 segments, Finding 30)
  const donutSlices: DonutChartSlice[] = useMemo(() => {
    if (validDeviceApps.length === 0) {
      if (totalUsedTodayMs >= 30000) {
        return [{ key: "all", name: "Screen time", value: totalUsedTodayMs, color: tokens.shades[0] }];
      }
      return [];
    }

    const topApps = validDeviceApps.slice(0, 9);
    const topSum = topApps.reduce((acc, curr) => acc + curr.usedMs, 0);
    const remainder = Math.max(0, totalUsedTodayMs - topSum);
    const hasRemainder = remainder > 0;
    const totalSlicesCount = hasRemainder ? topApps.length + 1 : topApps.length;
    const palette = getDonutSegmentColors(colorTheme, totalSlicesCount, isDark);

    const result: DonutChartSlice[] = topApps.map((app, idx) => ({
      key: app.packageName,
      name: app.appName.length > 14 ? app.appName.substring(0, 13) + "…" : app.appName,
      value: app.usedMs,
      color: palette[idx] || tokens.shades[idx % tokens.shades.length],
    }));

    if (hasRemainder) {
      result.push({
        key: "remaining",
        name: "Remaining apps",
        value: remainder,
        color: palette[topApps.length] || tokens.chartTrack,
      });
    }

    return result;
  }, [validDeviceApps, totalUsedTodayMs, colorTheme, isDark, tokens.shades, tokens.chartTrack]);

  // Clear slice selection if selected app disappears from data
  useEffect(() => {
    if (selectedSliceKey && !donutSlices.some((s) => s.key === selectedSliceKey)) {
      setSelectedSliceKey(null);
    }
  }, [donutSlices, selectedSliceKey]);

  const handleSelectSlice = (slice: DonutChartSlice | null) => {
    setSelectedSliceKey(slice ? slice.key : null);
  };

  const handleToggleAppRow = (packageName: string) => {
    HapticsService.tick();
    setSelectedSliceKey((prev) => (prev === packageName ? null : packageName));
  };

  const topSafeAreaPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
      : Math.max(insets.top, 20);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      {/* 1. Compact Brand Header */}
      <View
        style={{
          paddingTop: topSafeAreaPadding,
          paddingHorizontal: 20,
          paddingBottom: 8,
          backgroundColor: tokens.background,
        }}
      >
        <View className="flex-row items-center">
          <BlackoutLogo size={24} accessible={false} />
          <Text
            style={{
              color: tokens.textPrimary,
              fontFamily: "Inter-SemiBold",
              fontSize: 20,
              lineHeight: 24,
              marginLeft: 10,
            }}
          >
            Blackout
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 90 }}
        className="px-5 pt-1 flex-1"
      >
        {/* Permission Required Banner */}
        {isInitialized &&
          (!permissions.usageStats ||
            !permissions.overlay ||
            !permissions.accessibility) && (
            <SpringPressable
              haptic="tick"
              scaleTo={0.98}
              onPress={() => setCurrentScreen("permissions")}
              style={{
                borderColor: `${tokens.warning}50`,
                backgroundColor: tokens.warningContainer,
                borderWidth: 1,
                padding: 14,
                marginBottom: 18,
                borderRadius: 14,
              }}
              className="flex-col"
            >
              <View className="flex-row items-center gap-2 mb-1">
                <ShieldAlert size={18} color={tokens.warning} strokeWidth={2} />
                <Text
                  style={{ color: tokens.warning }}
                  className="font-body-semibold text-[14px] flex-1"
                >
                  Permissions required
                </Text>
              </View>
              <Text
                style={{ color: tokens.warning, opacity: 0.9 }}
                className="font-body text-[13px] leading-relaxed"
              >
                Tap to grant permissions so Blackout can track and enforce daily limits
              </Text>
            </SpringPressable>
          )}

        {usageError && <InlineNotice message={usageError} onRetry={() => { refreshUsageStats(); }} />}

        {/* 2. Screen-Time Hero (Horizontal layout: Metric Left, Donut Right) */}
        <View className="mt-1 mb-7">
          <View className="flex-row items-center justify-between">
            {/* Metric Column (Left) */}
            <View className="flex-1 pr-2 justify-center">
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 14,
                  lineHeight: 18,
                }}
              >
                Today
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  color: tokens.textPrimary,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 42,
                  lineHeight: 48,
                  letterSpacing: -0.5,
                  fontVariant: ["tabular-nums"],
                  marginVertical: 2,
                }}
              >
                {formatHeroUsage(totalUsedTodayMs)}
              </Text>
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 14,
                  lineHeight: 18,
                }}
              >
                Screen time
              </Text>
            </View>

            {/* Interactive Donut Chart (Right) */}
            <View
              style={{
                width: 136,
                height: 136,
                alignItems: "center",
                justifyContent: "center",
                overflow: "visible",
              }}
            >
              <DonutChart
                size={136}
                strokeWidth={22}
                totalMs={totalUsedTodayMs}
                slices={donutSlices}
                tokens={tokens}
                showCenterText={false}
                showLegend={false}
                selectedSliceKey={selectedSliceKey}
                onSelectSlice={handleSelectSlice}
              />
            </View>
          </View>
        </View>

        {/* 3. App Activity Section */}
        <View className="mb-5">
          <View className="flex-row items-center justify-between mb-2.5 px-0.5">
            <Text
              style={{
                color: tokens.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 17,
                lineHeight: 22,
                letterSpacing: -0.2,
              }}
            >
              App activity
            </Text>
            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={() => setCurrentScreen("stats")}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="flex-row items-center gap-1"
            >
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 13,
                }}
              >
                View more apps
              </Text>
              <ChevronRight size={15} color={tokens.textSecondary} strokeWidth={2} />
            </SpringPressable>
          </View>

          {/* Top 3 App Activity Rows */}
          {top3Apps.length === 0 ? (
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
              }}
              className="p-4 items-center justify-center"
            >
              <Text
                style={{ color: tokens.textSecondary }}
                className="font-body text-[13px] text-center"
              >
                No app activity recorded yet today
              </Text>
            </View>
          ) : (
            <View className="flex-col gap-1.5">
              {top3Apps.map((app, idx) => {
                const isSelected = selectedSliceKey === app.packageName;
                const shadeColor = donutSlices.find((s) => s.key === app.packageName)?.color || tokens.shades[idx];
                const widthPercent = Math.max(6, Math.min(100, Math.round((app.usedMs / maxTop3Ms) * 100)));

                return (
                  <SpringPressable
                    key={app.packageName}
                    haptic="none"
                    scaleTo={0.985}
                    onPress={() => handleToggleAppRow(app.packageName)}
                    style={{
                      backgroundColor: isSelected ? tokens.surfaceMuted : "transparent",
                      borderRadius: 12,
                      paddingVertical: 7,
                      paddingHorizontal: isSelected ? 8 : 0,
                    }}
                    className="flex-row items-center"
                  >
                    <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} style={{ marginRight: 12 }} />

                    {/* App Name and Normalized Usage Bar */}
                    <View className="flex-1 mr-3 justify-center">
                      <Text
                        numberOfLines={1}
                        style={{
                          color: tokens.textPrimary,
                          fontFamily: "Inter-Medium",
                          fontSize: 15,
                          lineHeight: 19,
                          marginBottom: 4,
                        }}
                      >
                        {app.appName}
                      </Text>

                      {/* Usage bar track */}
                      <View
                        style={{
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: tokens.chartTrack,
                          width: "100%",
                          overflow: "hidden",
                        }}
                      >
                        <View
                          style={{
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: shadeColor,
                            width: `${widthPercent}%`,
                          }}
                        />
                      </View>
                    </View>

                    {/* Formatted Usage Time */}
                    <Text
                      style={{
                        color: tokens.textPrimary,
                        fontFamily: "SpaceMono_400Regular",
                        fontSize: 13,
                        fontVariant: ["tabular-nums"],
                        textAlign: "right",
                      }}
                    >
                      {formatMs(app.usedMs)}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          )}
        </View>

        {/* 4. Focus Session Section */}
        <View className="mb-5">
          <Text
            style={{
              color: tokens.textPrimary,
              fontFamily: "Inter-SemiBold",
              fontSize: 17,
              lineHeight: 22,
              letterSpacing: -0.2,
              marginBottom: 8,
              paddingHorizontal: 2,
            }}
          >
            Focus session
          </Text>

          <View
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
              borderRadius: 16,
              padding: 16,
            }}
          >
            {focusSession?.active && focusRemainingSeconds > 0 ? (
              <View>
                <View className="flex-row items-center justify-between mb-1.5">
                  <View className="flex-row items-center gap-2">
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: tokens.accent,
                      }}
                    />
                    <Text
                      style={{ color: tokens.accentInk, fontFamily: "Inter-SemiBold", fontSize: 13 }}
                    >
                      Focus active
                    </Text>
                  </View>
                  <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 12 }}>
                    Non-essential apps locked
                  </Text>
                </View>

                <View className="flex-row items-baseline gap-2.5 py-1.5">
                  <Text
                    style={{
                      color: tokens.accent,
                      fontFamily: "SpaceMono_400Regular",
                      fontSize: 30,
                      lineHeight: 36,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {formatSeconds(focusRemainingSeconds)}
                  </Text>
                  <Text
                    style={{
                      color: tokens.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 13,
                    }}
                  >
                    remaining
                  </Text>
                </View>

                <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 12, lineHeight: 18 }}>
                  Apps unlock when focus ends · Daily limits stay locked until 12:00 AM
                </Text>
              </View>
            ) : (
              <View>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    marginBottom: 10,
                  }}
                >
                  Choose a duration
                </Text>

                <View className="flex-row items-center gap-2.5">
                  {/* Sliding Segmented Duration Selector */}
                  <SlidingSegmentedControl
                    options={[
                      { label: "15m", value: 15 },
                      { label: "25m", value: 25 },
                      { label: "45m", value: 45 },
                      { label: "60m", value: 60 },
                    ]}
                    value={selectedFocusDuration}
                    onChange={(v) => setSelectedFocusDuration(v)}
                    containerStyle={{ flex: 1 }}
                    activeColor={tokens.accent}
                    activeTextColor={tokens.onAccent}
                    inactiveTextColor={tokens.textSecondary}
                    height={44}
                    borderRadius={12}
                  />

                  {/* Start Button */}
                  <SpringPressable
                    haptic="stamp"
                    scaleTo={0.96}
                    onPress={() => startFocusSession(selectedFocusDuration)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    style={{
                      backgroundColor: tokens.accent,
                      borderRadius: 12,
                      paddingHorizontal: 16,
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <Play size={14} color={tokens.onAccent} fill={tokens.onAccent} strokeWidth={2} />
                    <Text
                      style={{
                        color: tokens.onAccent,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13.5,
                      }}
                    >
                      Start
                    </Text>
                  </SpringPressable>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* 5. App Limits Section */}
        <View className="mb-5">
          <View className="flex-row items-center justify-between mb-2.5 px-0.5">
            <Text
              style={{
                color: tokens.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 17,
                lineHeight: 22,
                letterSpacing: -0.2,
              }}
            >
              App limits
            </Text>

            {/* When populated: single circular plus button in header */}
            {trackedApps.length > 0 && (
              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="Add an app limit"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Plus size={18} color={tokens.onAccent} strokeWidth={2.4} />
              </SpringPressable>
            )}
          </View>

          {/* EMPTY STATE: Compact horizontal grouped row */}
          {trackedApps.length === 0 ? (
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
                paddingHorizontal: 16,
                paddingVertical: 14,
              }}
              className="flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <Layers size={22} color={tokens.textSecondary} strokeWidth={1.8} />
                <View className="ml-3 flex-1">
                  <Text
                    style={{
                      color: tokens.textPrimary,
                      fontFamily: "Inter-Medium",
                      fontSize: 15,
                    }}
                  >
                    No limits set
                  </Text>
                  <Text
                    style={{
                      color: tokens.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 13,
                      marginTop: 2,
                    }}
                  >
                    Add a daily allowance
                  </Text>
                </View>
              </View>

              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="Add an app limit"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Plus size={20} color={tokens.onAccent} strokeWidth={2.2} />
              </SpringPressable>
            </View>
          ) : (
            /* POPULATED STATE: Compact list of configured limits */
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
              }}
              className="overflow-hidden"
            >
              {trackedApps.map((app, index) => {
                const used = app.usedTodayMs || 0;
                const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs) || 1;
                const scheduleActive = isScheduleActiveToday(app.scheduleType);
                const progressPct = Math.min(100, (used / limit) * 100);
                const isOver = app.isLocked || (scheduleActive && used >= limit);
                const isLast = index === trackedApps.length - 1;

                return (
                  <View key={app.packageName}>
                    <SpringPressable
                      haptic="none"
                      scaleTo={0.985}
                      onPress={() => openEditModal(app)}
                      className="py-3.5 px-4 flex-col"
                    >
                      {/* Top Row: Icon + Name + Status */}
                      <View className="flex-row items-center justify-between mb-2">
                        <View className="flex-row items-center flex-1 pr-2 gap-3">
                          <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} size={32} />

                          <View className="flex-1">
                            <Text
                              numberOfLines={1}
                              style={{ color: tokens.textPrimary }}
                              className="font-body-medium text-[15px] leading-[20px]"
                            >
                              {app.appName}
                            </Text>
                            <Text
                              style={{ color: tokens.textSecondary, fontVariant: ["tabular-nums"] }}
                              className="font-body text-[12px] leading-[16px]"
                            >
                              {formatMs(used)} of {formatMs(limit)}
                              {app.scheduleType && app.scheduleType !== "everyday"
                                ? ` · ${app.scheduleType}`
                                : ""}
                            </Text>
                          </View>
                        </View>

                        {/* Status / Remaining */}
                        <View className="flex-row items-center gap-2">
                          {isOver ? (
                            <StatusPill isLocked={true} label="Locked" />
                          ) : (
                            <Text
                              style={{
                                color: tokens.textSecondary,
                                fontFamily: "SpaceMono_400Regular",
                                fontVariant: ["tabular-nums"],
                              }}
                              className="text-[12px]"
                            >
                              {formatRemaining(limit, used)}
                            </Text>
                          )}

                          <SpringPressable
                            haptic="none"
                            scaleTo={0.88}
                            onPress={() => handleUnlockPress(app)}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            className="p-1"
                            accessibilityRole="button"
                            accessibilityLabel={`Options for ${app.appName}`}
                          >
                            <Trash2 size={16} color={tokens.textTertiary} strokeWidth={1.8} />
                          </SpringPressable>
                        </View>
                      </View>

                      {/* Thin Progress Track */}
                      <ProgressBar progressPercent={progressPct} isLocked={isOver} />
                    </SpringPressable>

                    {!isLast && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: tokens.borderSubtle,
                          marginLeft: 56,
                        }}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* EDIT ALLOWANCE MODAL */}
      <RNModal
        visible={Boolean(editingApp)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingApp(null)}
      >
        <TouchableWithoutFeedback onPress={() => setEditingApp(null)}>
          <View className="flex-1 bg-black/60 justify-center items-center px-5">
            <TouchableWithoutFeedback>
              {editingApp ? (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 20,
                  }}
                  className="w-full max-w-[360px] p-6 flex-col gap-4"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                      <AppIcon iconUri={editingApp.iconUri} iconBase64={editingApp.iconBase64} size={28} />
                      <Text
                        numberOfLines={1}
                        style={{ color: tokens.textPrimary }}
                        className="font-body-semibold text-[18px] flex-1"
                      >
                        {editingApp.appName}
                      </Text>
                    </View>
                  </View>

                  {/* Preset chips */}
                  <View className="flex-col gap-1.5">
                    <Text style={{ color: tokens.textSecondary }} className="text-[12px] font-body">
                      Presets
                    </Text>
                    <View className="flex-row gap-2 justify-between">
                      {[
                        { label: "5m", h: 0, m: 5 },
                        { label: "15m", h: 0, m: 15 },
                        { label: "30m", h: 0, m: 30 },
                        { label: "1h", h: 1, m: 0 },
                        { label: "2h", h: 2, m: 0 },
                      ].map((preset) => {
                        const isCurrent = editHours === preset.h && editMinutes === preset.m;
                        return (
                          <SpringPressable
                            key={preset.label}
                            haptic="tick"
                            scaleTo={0.94}
                            onPress={() => {
                              setEditHours(preset.h);
                              setEditMinutes(preset.m);
                            }}
                            style={{
                              borderColor: isCurrent ? tokens.accent : tokens.borderSubtle,
                              backgroundColor: isCurrent ? tokens.accentContainer : tokens.surfaceMuted,
                            }}
                            className="flex-1 py-1.5 border rounded-[8px] items-center"
                          >
                            <Text
                              style={{
                                color: isCurrent ? tokens.accentInk : tokens.textSecondary,
                              }}
                              className="font-body-semibold text-[12px]"
                            >
                              {preset.label}
                            </Text>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Custom Stepper */}
                  <View
                    style={{
                      borderColor: tokens.borderSubtle,
                      backgroundColor: tokens.surfaceMuted,
                    }}
                    className="flex-row items-center justify-center p-3 border rounded-[12px] gap-4"
                  >
                    {/* Hours */}
                    <View className="flex-col items-center flex-1">
                      <Text style={{ color: tokens.textSecondary }} className="text-[11px] font-body mb-1.5">
                        Hours
                      </Text>
                      <View className="flex-row items-center justify-center gap-2 w-full">
                        <SpringPressable
                          haptic="tick"
                          scaleTo={0.9}
                          onPress={() => {
                            bumpHours();
                            setEditHours(Math.max(0, editHours - 1));
                          }}
                          style={{
                            borderColor: tokens.borderSubtle,
                            backgroundColor: tokens.surface,
                          }}
                          className="w-10 h-10 border rounded-[10px] items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary }} className="font-body text-[18px]">{"−"}</Text>
                        </SpringPressable>
                        <Animated.View
                          style={{ transform: [{ scale: hoursBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text
                            style={{
                              color: tokens.textPrimary,
                              fontFamily: "SpaceMono_400Regular",
                              fontVariant: ["tabular-nums"],
                            }}
                            className="text-[18px] text-center"
                          >
                            {editHours}
                          </Text>
                        </Animated.View>
                        <SpringPressable
                          haptic="tick"
                          scaleTo={0.9}
                          onPress={() => {
                            bumpHours();
                            setEditHours(Math.min(23, editHours + 1));
                          }}
                          style={{
                            borderColor: tokens.borderSubtle,
                            backgroundColor: tokens.surface,
                          }}
                          className="w-10 h-10 border rounded-[10px] items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary }} className="font-body text-[18px]">+</Text>
                        </SpringPressable>
                      </View>
                    </View>

                    <Text style={{ color: tokens.textSecondary, fontFamily: "SpaceMono_400Regular" }} className="text-[18px] self-center">:</Text>

                    {/* Minutes (1-minute steps) */}
                    <View className="flex-col items-center flex-1">
                      <Text style={{ color: tokens.textSecondary }} className="text-[11px] font-body mb-1.5">
                        Minutes
                      </Text>
                      <View className="flex-row items-center justify-center gap-2 w-full">
                        <SpringPressable
                          haptic="tick"
                          scaleTo={0.9}
                          onPress={() => {
                            bumpMinutes();
                            setEditMinutes(Math.max(0, editMinutes - 1));
                          }}
                          style={{
                            borderColor: tokens.borderSubtle,
                            backgroundColor: tokens.surface,
                          }}
                          className="w-10 h-10 border rounded-[10px] items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary }} className="font-body text-[18px]">{"−"}</Text>
                        </SpringPressable>
                        <Animated.View
                          style={{ transform: [{ scale: minutesBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text
                            style={{
                              color: tokens.textPrimary,
                              fontFamily: "SpaceMono_400Regular",
                              fontVariant: ["tabular-nums"],
                            }}
                            className="text-[18px] text-center"
                          >
                            {String(editMinutes).padStart(2, "0")}
                          </Text>
                        </Animated.View>
                        <SpringPressable
                          haptic="tick"
                          scaleTo={0.9}
                          onPress={() => {
                            bumpMinutes();
                            setEditMinutes(Math.min(59, editMinutes + 1));
                          }}
                          style={{
                            borderColor: tokens.borderSubtle,
                            backgroundColor: tokens.surface,
                          }}
                          className="w-10 h-10 border rounded-[10px] items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary }} className="font-body text-[18px]">+</Text>
                        </SpringPressable>
                      </View>
                    </View>
                  </View>

                  {/* Schedule Selector */}
                  <View className="flex-col gap-1.5">
                    <Text className="text-[12px] font-body" style={{ color: tokens.textSecondary }}>
                      Active days
                    </Text>
                    <SlidingSegmentedControl
                      options={[
                        { label: "Everyday", value: "everyday" as const },
                        { label: "Weekdays", value: "weekdays" as const },
                        { label: "Weekends", value: "weekends" as const },
                      ]}
                      value={editScheduleType}
                      onChange={setEditScheduleType}
                      activeColor={tokens.accent}
                      activeTextColor={tokens.onAccent}
                      inactiveTextColor={tokens.textSecondary}
                      height={38}
                      borderRadius={10}
                    />
                  </View>

                  {/* Actions */}
                  <View className="flex-row gap-2 pt-2">
                    <Button
                      label="Cancel"
                      variant="secondary"
                      onPress={() => setEditingApp(null)}
                      fullWidth={false}
                    />
                    <View className="flex-1">
                      <Button
                        label="Save limit"
                        variant="primary"
                        onPress={handleSaveAllowance}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </RNModal>

      {/* Fixed Bottom Navigation */}
      <BottomNavBar />

      {/* Confirmation & Alert Dialogs */}
      {dialogConfig.visible && (
        <Modal
          visible={dialogConfig.visible}
          title={dialogConfig.title}
          description={dialogConfig.description}
          variant={dialogConfig.variant}
          calloutText={dialogConfig.calloutText}
          calloutVariant={dialogConfig.calloutVariant}
          confirmLabel={dialogConfig.confirmLabel}
          cancelLabel={dialogConfig.cancelLabel}
          singleButton={dialogConfig.singleButton}
          onConfirm={dialogConfig.onConfirm}
          onCancel={dialogConfig.onCancel}
        />
      )}
    </View>
  );
};
