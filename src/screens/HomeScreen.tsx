import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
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
import { AllowanceEditorModal, AllowanceScheduleType } from "../components/ui/AllowanceEditorModal";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { DonutChart, DonutChartSlice } from "../components/DonutChart";
import { getDonutSegmentColors } from "../theme/tokens";
import { sortCopy } from "../utils/sort";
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
  const [editScheduleType, setEditScheduleType] = useState<AllowanceScheduleType>("everyday");
  const [selectedFocusDuration, setSelectedFocusDuration] = useState<number>(25);
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);
  const [selectedSliceKey, setSelectedSliceKey] = useState<string | null>(null);

  const isDark = effectiveTheme === "dark";
  const didMountRefreshRef = useRef(false);

  useEffect(() => {
    if (didMountRefreshRef.current) return;
    didMountRefreshRef.current = true;
    if (!isInitialized) {
      refreshFocusSession();
      refreshUsageStats();
    } else if (todayDeviceUsage.length === 0 && permissions.usageStats && !usageError) {
      refreshUsageStats();
    }
  }, [
    isInitialized,
    permissions.usageStats,
    todayDeviceUsage.length,
    usageError,
    refreshFocusSession,
    refreshUsageStats,
  ]);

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

  const handleSaveAllowance = async (
    hours: number,
    minutes: number,
    scheduleType: AllowanceScheduleType
  ) => {
    if (!editingApp) return;
    const newLimitMs = (hours * 60 + minutes) * 60 * 1000;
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

    const res = await updateAppAllowance(editingApp.packageName, newLimitMs, scheduleType);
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

  // Aggregate total screen time
  const totalUsedTodayMs =
    todayTotalUsageMs > 0
      ? todayTotalUsageMs
      : todayDeviceUsage.reduce((acc, curr) => acc + curr.usedMs, 0);

  // Filter valid device usage apps (excluding negligible <= 1m usage)
  const validDeviceApps = useMemo(() => {
    return sortCopy(
      todayDeviceUsage.filter((u) => u.usedMs > 60000),
      (a, b) => b.usedMs - a.usedMs
    );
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
        color: palette[topApps.length] || tokens.shades[topApps.length % tokens.shades.length],
      });
    }

    return result;
  }, [validDeviceApps, totalUsedTodayMs, colorTheme, isDark, tokens.shades]);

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
          backgroundColor: tokens.background,
        }}
        className="pb-1.5"
      >
        <View className="flex-row items-center">
          <BlackoutLogo size={18} accessible={false} />
          <Text
            style={{
              color: tokens.textPrimary,
              fontFamily: "Inter-SemiBold",
              fontSize: 17,
              lineHeight: 22,
              letterSpacing: -0.2,
              marginLeft: 8,
            }}
          >
            Blackout
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 76 + Math.max(insets.bottom, 12) }}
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
                padding: 12,
                marginBottom: 14,
                borderRadius: 12,
              }}
              className="flex-col"
            >
              <View className="flex-row items-center gap-2 mb-0.5">
                <ShieldAlert size={16} color={tokens.warning} strokeWidth={1.65} />
                <Text
                  style={{ color: tokens.warning, fontFamily: "Inter-SemiBold", fontSize: 13.5, lineHeight: 18 }}
                  className="flex-1"
                >
                  Permissions required
                </Text>
              </View>
              <Text
                style={{ color: tokens.warning, opacity: 0.9, fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16 }}
              >
                Tap to grant permissions so Blackout can track and enforce daily limits
              </Text>
            </SpringPressable>
          )}

        {usageError && <InlineNotice message={usageError} onRetry={() => { refreshUsageStats(); }} />}

        {/* 2. Screen-Time Hero (Horizontal layout: Metric Left, Donut Right) */}
        <View className="mt-1 mb-5" style={{ zIndex: 50, elevation: 10, overflow: "visible" }}>
          <View className="flex-row items-center justify-between" style={{ overflow: "visible" }}>
            {/* Metric Column (Left) */}
            <View className="flex-1 pr-2 justify-center">
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Medium",
                  fontSize: 11.5,
                  lineHeight: 15,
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
                  fontSize: 32,
                  lineHeight: 36,
                  letterSpacing: -0.6,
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
                  fontSize: 11.5,
                  lineHeight: 15,
                }}
              >
                Screen time
              </Text>
            </View>

            {/* Interactive Donut Chart (Right) */}
            <View
              style={{
                width: 116,
                height: 116,
                alignItems: "center",
                justifyContent: "center",
                overflow: "visible",
                zIndex: 50,
                elevation: 10,
              }}
            >
              <DonutChart
                size={116}
                strokeWidth={14}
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
        <View className="mb-4" style={{ zIndex: 1 }}>
          <View className="flex-row items-center justify-between mb-2 px-0.5">
            <Text
              style={{
                color: tokens.textSecondary,
                fontFamily: "Inter-Medium",
                fontSize: 13,
                lineHeight: 18,
              }}
            >
              App activity
            </Text>
            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={() => setCurrentScreen("stats")}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="flex-row items-center gap-0.5"
            >
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                }}
              >
                View more apps
              </Text>
              <ChevronRight size={14} color={tokens.textSecondary} strokeWidth={1.65} />
            </SpringPressable>
          </View>

          {/* Top 3 App Activity Rows */}
          {top3Apps.length === 0 ? (
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
              }}
              className="items-center justify-center"
            >
              <Text
                style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 12, lineHeight: 16 }}
                className="text-center"
              >
                No app activity recorded yet today
              </Text>
            </View>
          ) : (
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                overflow: "hidden",
              }}
            >
              {top3Apps.map((app, idx) => {
                const isSelected = selectedSliceKey === app.packageName;
                const isFirst = idx === 0;
                const isLast = idx === top3Apps.length - 1;
                const shadeColor = donutSlices.find((s) => s.key === app.packageName)?.color || tokens.shades[idx];
                const widthPercent = Math.max(6, Math.min(100, Math.round((app.usedMs / maxTop3Ms) * 100)));

                return (
                  <View key={app.packageName}>
                    <SpringPressable
                      haptic="none"
                      scaleTo={0.985}
                      onPress={() => handleToggleAppRow(app.packageName)}
                      style={{
                        backgroundColor: isSelected ? tokens.accentContainer : "transparent",
                        borderColor: isSelected ? tokens.accent : "transparent",
                        borderWidth: 1,
                        borderTopLeftRadius: isFirst ? 11 : 0,
                        borderTopRightRadius: isFirst ? 11 : 0,
                        borderBottomLeftRadius: isLast ? 11 : 0,
                        borderBottomRightRadius: isLast ? 11 : 0,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        flexDirection: "row",
                        alignItems: "center",
                      }}
                    >
                      <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} size={28} style={{ marginRight: 10 }} />

                      {/* App Name and Normalized Usage Bar */}
                      <View className="flex-1 mr-3 justify-center">
                        <Text
                          numberOfLines={1}
                          style={{
                            color: tokens.textPrimary,
                            fontFamily: "Inter-Medium",
                            fontSize: 13.5,
                            lineHeight: 18,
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
                            backgroundColor: tokens.background,
                            borderWidth: 1,
                            borderColor: tokens.borderSubtle,
                            width: "100%",
                            overflow: "hidden",
                          }}
                        >
                          <View
                            style={{
                              height: "100%",
                              borderRadius: 1,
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
                          fontFamily: "Inter-Medium",
                          fontSize: 12,
                          lineHeight: 16,
                          fontVariant: ["tabular-nums"],
                          textAlign: "right",
                        }}
                      >
                        {formatMs(app.usedMs)}
                      </Text>
                    </SpringPressable>

                    {!isLast && !isSelected && top3Apps[idx + 1]?.packageName !== selectedSliceKey && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: tokens.borderSubtle,
                          marginLeft: 50,
                        }}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 4. Focus Session Section */}
        <View className="mb-4" style={{ zIndex: 1 }}>
          <Text
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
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
              borderRadius: 12,
              padding: 12,
            }}
          >
            {focusSession?.active && focusRemainingSeconds > 0 ? (
              <View>
                <View className="flex-row items-center justify-between mb-1">
                  <View className="flex-row items-center gap-1.5">
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: tokens.accent,
                      }}
                    />
                    <Text
                      style={{ color: tokens.accentInk, fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16 }}
                    >
                      Focus active
                    </Text>
                  </View>
                  <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16 }}>
                    Non-essential apps locked
                  </Text>
                </View>

                <View className="flex-row items-baseline gap-2 py-1">
                  <Text
                    style={{
                      color: tokens.accent,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 24,
                      lineHeight: 28,
                      letterSpacing: -0.5,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {formatSeconds(focusRemainingSeconds)}
                  </Text>
                  <Text
                    style={{
                      color: tokens.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                    }}
                  >
                    remaining
                  </Text>
                </View>

                <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16 }}>
                  Apps unlock when focus ends · Daily limits stay locked until 12:00 AM
                </Text>
              </View>
            ) : (
              <View>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 16,
                    marginBottom: 8,
                  }}
                >
                  Choose a duration
                </Text>

                <View className="flex-row items-center gap-2">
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
                    height={32}
                    borderRadius={8}
                  />

                  {/* Start Button */}
                  <SpringPressable
                    haptic="stamp"
                    scaleTo={0.96}
                    onPress={() => startFocusSession(selectedFocusDuration)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={{
                      backgroundColor: tokens.accent,
                      borderRadius: 8,
                      paddingHorizontal: 12,
                      minHeight: 32,
                      height: 32,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                    }}
                  >
                    <Play size={14} color={tokens.onAccent} fill={tokens.onAccent} strokeWidth={1.65} />
                    <Text
                      style={{
                        color: tokens.onAccent,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12,
                        lineHeight: 16,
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
        <View className="mb-4" style={{ zIndex: 1 }}>
          <View className="flex-row items-center justify-between mb-2 px-0.5">
            <Text
              style={{
                color: tokens.textSecondary,
                fontFamily: "Inter-Medium",
                fontSize: 13,
                lineHeight: 18,
              }}
            >
              App limits
            </Text>

            {/* When populated: compact 26dp plus button in header */}
            {trackedApps.length > 0 && (
              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="Add an app limit"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Plus size={14} color={tokens.onAccent} strokeWidth={2.2} />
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
                borderRadius: 12,
                padding: 12,
              }}
              className="flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <Layers size={16} color={tokens.textSecondary} strokeWidth={1.65} />
                <View className="ml-2.5 flex-1">
                  <Text
                    style={{
                      color: tokens.textPrimary,
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                    }}
                  >
                    No limits set
                  </Text>
                  <Text
                    style={{
                      color: tokens.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
                      marginTop: 1,
                    }}
                  >
                    Add a daily allowance
                  </Text>
                </View>
              </View>

              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="Add an app limit"
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Plus size={14} color={tokens.onAccent} strokeWidth={2.2} />
              </SpringPressable>
            </View>
          ) : (
            /* POPULATED STATE: Compact list of configured limits */
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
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
                      style={{ paddingHorizontal: 12, paddingVertical: 10 }}
                      className="flex-col"
                    >
                      {/* Top Row: Icon + Name + Status */}
                      <View className="flex-row items-center justify-between mb-2">
                        <View className="flex-row items-center flex-1 pr-2 gap-2.5">
                          <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} size={28} />

                          <View className="flex-1">
                            <Text
                              numberOfLines={1}
                              style={{
                                color: tokens.textPrimary,
                                fontFamily: "Inter-Medium",
                                fontSize: 13.5,
                                lineHeight: 18,
                              }}
                            >
                              {app.appName}
                            </Text>
                            <Text
                              style={{
                                color: tokens.textSecondary,
                                fontFamily: "Inter-Regular",
                                fontSize: 11.5,
                                lineHeight: 16,
                                fontVariant: ["tabular-nums"],
                              }}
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
                                fontFamily: "Inter-Medium",
                                fontSize: 12,
                                lineHeight: 16,
                                fontVariant: ["tabular-nums"],
                              }}
                            >
                              {formatRemaining(limit, used)}
                            </Text>
                          )}

                          <SpringPressable
                            haptic="none"
                            scaleTo={0.88}
                            onPress={() => handleUnlockPress(app)}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            className="p-0.5"
                            accessibilityRole="button"
                            accessibilityLabel={`Options for ${app.appName}`}
                          >
                            <Trash2 size={16} color={tokens.textTertiary} strokeWidth={1.65} />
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
                          marginLeft: 50,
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
      <AllowanceEditorModal
        visible={Boolean(editingApp)}
        mode="edit"
        app={editingApp}
        initialHours={editHours}
        initialMinutes={editMinutes}
        initialScheduleType={editScheduleType}
        onSave={handleSaveAllowance}
        onClose={() => setEditingApp(null)}
        onRemove={
          editingApp && !editingApp.isLocked
            ? () => {
                const target = editingApp;
                setEditingApp(null);
                promptRemoveApp(target);
              }
            : undefined
        }
      />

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
