import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Modal as RNModal,
  Platform,
  StatusBar,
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
        description: "Daily limits must be set to at least 1 minute.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "Understood",
        onCancel: closeDialog,
      });
      return;
    }

    const res = await updateAppAllowance(editingApp.packageName, newLimitMs, editScheduleType);
    if (!res.success) {
      setEditingApp(null);
      setDialogConfig({
        visible: true,
        title: "Limit is locked today",
        description:
          res.error ||
          "For discipline consistency, allowances cannot be extended on the same day once configured.",
        variant: "warning",
        calloutText: "Resets automatically at midnight",
        calloutVariant: "warning",
        singleButton: true,
        confirmLabel: "Understood",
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
      description: `Stop tracking daily screen time for ${app.appName}? Usage records for today will remain in your history.`,
      variant: "danger",
      confirmLabel: "Remove limit",
      cancelLabel: "Cancel",
      onConfirm: async () => {
        closeDialog();
        const res = await removeTrackedApp(app.packageName);
        if (!res.success) {
          setDialogConfig({
            visible: true,
            title: "Cannot remove locked app",
            description: res.error || "Locked apps cannot be removed until midnight reset.",
            variant: "danger",
            singleButton: true,
            confirmLabel: "Dismiss",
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
        title: "App is locked today",
        description: `${app.appName} reached its limit and is locked for the remainder of today. For genuine digital wellbeing, daily allowances unlock automatically at midnight.`,
        variant: "warning",
        calloutText: "Unlocks at midnight 12:00 AM",
        calloutVariant: "info",
        singleButton: true,
        confirmLabel: "Understood",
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

  // Filter valid device usage apps (excluding Blackout itself and negligible < 1m usage)
  const validDeviceApps = useMemo(() => {
    return todayDeviceUsage
      .filter((u) => u.usedMs > 60000 && !u.packageName.startsWith("com.blackout.app"))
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
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 6
      : Math.max(insets.top, 12);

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
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setCurrentScreen("permissions")}
              style={{
                borderColor: `${tokens.danger}50`,
                backgroundColor: tokens.dangerContainer,
                padding: 12,
                marginBottom: 16,
                borderRadius: 12,
              }}
              className="flex-col"
            >
              <View className="flex-row items-center gap-2 mb-1">
                <ShieldAlert size={18} color={tokens.danger} strokeWidth={2} />
                <Text
                  style={{ color: tokens.danger }}
                  className="font-body-semibold text-[14px] flex-1"
                >
                  Permissions required
                </Text>
              </View>
              <Text
                style={{ color: tokens.danger, opacity: 0.9 }}
                className="font-body text-[13px] leading-relaxed"
              >
                Tap to grant necessary permissions so Blackout can track and enforce daily limits.
              </Text>
            </TouchableOpacity>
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
        <View className="mb-4">
          <View className="flex-row items-center justify-between mb-2 px-0.5">
            <Text
              style={{
                color: tokens.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 17,
                lineHeight: 22,
              }}
            >
              App activity
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
                setCurrentScreen("stats");
              }}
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
            </TouchableOpacity>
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
                No app activity recorded yet today.
              </Text>
            </View>
          ) : (
            <View className="flex-col gap-1.5">
              {top3Apps.map((app, idx) => {
                const isSelected = selectedSliceKey === app.packageName;
                const shadeColor = donutSlices.find((s) => s.key === app.packageName)?.color || tokens.shades[idx];
                const widthPercent = Math.max(6, Math.min(100, Math.round((app.usedMs / maxTop3Ms) * 100)));

                return (
                  <TouchableOpacity
                    key={app.packageName}
                    activeOpacity={0.75}
                    onPress={() => handleToggleAppRow(app.packageName)}
                    style={{
                      backgroundColor: isSelected ? tokens.surfaceMuted : "transparent",
                      borderRadius: 12,
                      paddingVertical: 6,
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
                        fontFamily: "Inter-Regular",
                        fontSize: 14,
                        textAlign: "right",
                      }}
                    >
                      {formatMs(app.usedMs)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* 4. Focus Session Section */}
        <View className="mb-4">
          <Text
            style={{
              color: tokens.textPrimary,
              fontFamily: "Inter-SemiBold",
              fontSize: 17,
              lineHeight: 22,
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
              padding: 14,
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

                <View className="flex-row items-baseline gap-2 py-1">
                  <Text
                    style={{
                      color: tokens.accent,
                      fontFamily: "Inter-SemiBold",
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
                  Apps become available when this session ends. Daily locks stay in place until 12:00 AM.
                </Text>
              </View>
            ) : (
              <View>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    marginBottom: 8,
                  }}
                >
                  Choose a duration
                </Text>

                <View className="flex-row items-center gap-2.5">
                  {/* Segmented Duration Selector */}
                  <View
                    style={{
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                      borderRadius: 12,
                      padding: 2.5,
                    }}
                    className="flex-row flex-1"
                  >
                    {[
                      { label: "15m", value: 15 },
                      { label: "25m", value: 25 },
                      { label: "45m", value: 45 },
                      { label: "60m", value: 60 },
                    ].map((choice) => {
                      const isSelected = selectedFocusDuration === choice.value;
                      return (
                        <TouchableOpacity
                          key={choice.value}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          onPress={() => {
                            HapticsService.tick();
                            setSelectedFocusDuration(choice.value);
                          }}
                          style={{
                            backgroundColor: isSelected ? tokens.accent : "transparent",
                            borderRadius: 9,
                            paddingVertical: 7,
                            minHeight: 44,
                          }}
                          className="flex-1 items-center justify-center"
                        >
                          <Text
                            style={{
                              color: isSelected ? tokens.onAccent : tokens.textSecondary,
                              fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                              fontSize: 13,
                            }}
                          >
                            {choice.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Start Button */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    onPress={() => {
                      HapticsService.stamp();
                      startFocusSession(selectedFocusDuration);
                    }}
                    style={{
                      backgroundColor: tokens.accent,
                      borderRadius: 12,
                      paddingHorizontal: 15,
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
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* 5. App Limits Section */}
        <View className="mb-4">
          <View className="flex-row items-center justify-between mb-2 px-0.5">
            <Text
              style={{
                color: tokens.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 17,
                lineHeight: 22,
              }}
            >
              App limits
            </Text>

            {/* When populated: single circular plus button in header */}
            {trackedApps.length > 0 && (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  HapticsService.tick();
                  setCurrentScreen("add_app");
                }}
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
              </TouchableOpacity>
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
                paddingVertical: 12,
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

              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() => {
                  HapticsService.tick();
                  setCurrentScreen("add_app");
                }}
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
              </TouchableOpacity>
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
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => openEditModal(app)}
                      className="py-3 px-4 flex-col"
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
                              style={{ color: tokens.textSecondary }}
                              className="font-body text-[12px] leading-[16px]"
                            >
                              {formatMs(used)} of {formatMs(limit)}
                              {app.scheduleType && app.scheduleType !== "everyday"
                                ? ` • ${app.scheduleType}`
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
                              style={{ color: tokens.textSecondary }}
                              className="font-body text-[13px]"
                            >
                              {formatRemaining(limit, used)}
                            </Text>
                          )}

                          <TouchableOpacity
                            onPress={() => handleUnlockPress(app)}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            className="p-1"
                            accessibilityRole="button"
                            accessibilityLabel={`Options for ${app.appName}`}
                          >
                            <Trash2 size={16} color={tokens.textTertiary} strokeWidth={1.8} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Thin Progress Track */}
                      <ProgressBar progressPercent={progressPct} isLocked={isOver} />
                    </TouchableOpacity>

                    {!isLast && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: tokens.borderSubtle,
                          marginLeft: 54,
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
                  className="w-full max-w-[360px] p-6 flex-col gap-4 shadow-md"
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
                      Preset limits
                    </Text>
                    <View className="flex-row gap-2 justify-between">
                      {[
                        { label: "15m", h: 0, m: 15 },
                        { label: "30m", h: 0, m: 30 },
                        { label: "45m", h: 0, m: 45 },
                        { label: "1h", h: 1, m: 0 },
                        { label: "2h", h: 2, m: 0 },
                      ].map((preset) => {
                        const isCurrent = editHours === preset.h && editMinutes === preset.m;
                        return (
                          <TouchableOpacity
                            key={preset.label}
                            activeOpacity={0.7}
                            onPress={() => {
                              HapticsService.tick();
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
                          </TouchableOpacity>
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
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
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
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: hoursBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary, fontVariant: ["tabular-nums"] }} className="font-mono-bold text-[18px] text-center">
                            {editHours}
                          </Text>
                        </Animated.View>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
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
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text style={{ color: tokens.textSecondary }} className="font-mono text-[18px] self-center">:</Text>

                    {/* Minutes */}
                    <View className="flex-col items-center flex-1">
                      <Text style={{ color: tokens.textSecondary }} className="text-[11px] font-body mb-1.5">
                        Minutes
                      </Text>
                      <View className="flex-row items-center justify-center gap-2 w-full">
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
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
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: minutesBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text style={{ color: tokens.textPrimary, fontVariant: ["tabular-nums"] }} className="font-mono-bold text-[18px] text-center">
                            {String(editMinutes).padStart(2, "0")}
                          </Text>
                        </Animated.View>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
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
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>

                  {/* Schedule Selector */}
                  <View className="flex-col gap-1.5">
                    <Text className="text-[12px] font-body" style={{ color: tokens.textSecondary }}>
                      Active days
                    </Text>
                    <View
                      className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
                      style={{
                        backgroundColor: tokens.surfaceMuted,
                        borderColor: tokens.borderSubtle,
                        borderWidth: 1,
                      }}
                    >
                      {[
                        { type: "everyday" as const, label: "Everyday" },
                        { type: "weekdays" as const, label: "Weekdays" },
                        { type: "weekends" as const, label: "Weekends" },
                      ].map((sched) => {
                        const isSchedSelected = editScheduleType === sched.type;
                        return (
                          <TouchableOpacity
                            key={sched.type}
                            activeOpacity={0.7}
                            onPress={() => {
                              HapticsService.tick();
                              setEditScheduleType(sched.type);
                            }}
                            className="flex-1 py-2 rounded-[10px] items-center justify-center"
                            style={{
                              backgroundColor: isSchedSelected ? tokens.accent : "transparent",
                            }}
                          >
                            <Text
                              className="text-[12px]"
                              style={{
                                fontFamily: isSchedSelected ? "Inter-SemiBold" : "Inter-Regular",
                                color: isSchedSelected ? tokens.onAccent : tokens.textSecondary,
                              }}
                            >
                              {sched.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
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
