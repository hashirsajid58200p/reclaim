import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Image,
  Modal as RNModal,
} from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { ProgressBar } from "../components/ui/ProgressBar";
import { StatusPill } from "../components/ui/StatusPill";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { DonutChart, DonutChartSlice } from "../components/DonutChart";
import {
  Plus,
  ShieldAlert,
  Lock,
  Trash2,
  Sliders,
  Zap,
  Award,
  Layers,
} from "lucide-react-native";
import { TrackedApp } from "../types";
import { StorageService } from "../services/storage";
import { HapticsService } from "../services/haptics";
import { getAchievedMilestone } from "../utils/streak";

const formatMs = (ms: number): string => {
  const totalMinutes = Math.round(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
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
  const {
    trackedApps,
    setCurrentScreen,
    permissions,
    effectiveTheme,
    tokens,
    todayDeviceUsage,
    todayTotalUsageMs,
    refreshUsageStats,
    unlockTrackedApp,
    removeTrackedApp,
    updateAppAllowance,
    isInitialized,
    focusSession,
    startFocusSession,
    refreshFocusSession,
    dailyMotivation,
    activeStreak,
  } = useApp();

  const [editingApp, setEditingApp] = useState<TrackedApp | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(30);
  const [editScheduleType, setEditScheduleType] = useState<"everyday" | "weekdays" | "weekends">("everyday");
  const [selectedFocusDuration, setSelectedFocusDuration] = useState<number>(25);
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);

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
        description: `${app.appName} reached its limit and is locked for the remainder of today. For genuine digital wellbeing, limits cannot be bypassed.`,
        variant: "danger",
        calloutText: "Unlocks at midnight",
        calloutVariant: "danger",
        confirmLabel: "Emergency unlock",
        cancelLabel: "Respect limit",
        onConfirm: async () => {
          closeDialog();
          const res = await unlockTrackedApp(app.packageName);
          if (!res.success) {
            setDialogConfig({
              visible: true,
              title: "Cannot unlock",
              description: res.error || "This app cannot be unlocked.",
              variant: "danger",
              singleButton: true,
              confirmLabel: "Dismiss",
              onCancel: closeDialog,
            });
          }
        },
        onCancel: closeDialog,
      });
    } else {
      promptRemoveApp(app);
    }
  };

  useEffect(() => {
    refreshUsageStats();
    const interval = setInterval(refreshUsageStats, 4000);
    return () => clearInterval(interval);
  }, [refreshUsageStats]);

  // Aggregate total screen time
  const totalUsedTodayMs =
    todayTotalUsageMs > 0
      ? todayTotalUsageMs
      : todayDeviceUsage.reduce((acc, curr) => acc + curr.usedMs, 0);

  const milestone = getAchievedMilestone(activeStreak);

  // Donut chart slices from real device usage
  const donutSlices: DonutChartSlice[] = useMemo(() => {
    const valid = todayDeviceUsage
      .filter((u) => u.usedMs > 60000 && !u.packageName.startsWith("com.blackout.app"))
      .sort((a, b) => b.usedMs - a.usedMs);

    if (valid.length === 0) {
      if (totalUsedTodayMs > 0) {
        return [{ key: "all", name: "Screen time", value: totalUsedTodayMs, color: tokens.accent }];
      }
      return [];
    }

    const top3 = valid.slice(0, 3);
    const otherUsage = valid.slice(3).reduce((acc, curr) => acc + curr.usedMs, 0);

    const colors = [
      tokens.accent,
      tokens.chartSecondary,
      tokens.chartTertiary,
      isDark ? "#555555" : "#B5B3AE",
    ];

    const result: DonutChartSlice[] = top3.map((app, idx) => ({
      key: app.packageName,
      name: app.appName.length > 14 ? app.appName.substring(0, 13) + "…" : app.appName,
      value: app.usedMs,
      color: colors[idx],
    }));

    if (otherUsage > 60000) {
      result.push({
        key: "other",
        name: "Other",
        value: otherUsage,
        color: colors[3],
      });
    }

    return result;
  }, [todayDeviceUsage, totalUsedTodayMs, tokens, isDark]);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      {/* Header */}
      <NavigationHeader
        title="Blackout"
        subtitle="Your attention, your choice."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        className="px-5 pt-4 flex-1"
      >
        {/* Permission Required Banner */}
        {isInitialized &&
          (!permissions.usageStats ||
            !permissions.overlay ||
            !permissions.accessibility ||
            !permissions.deviceAdmin) && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setCurrentScreen("permissions")}
              style={{
                borderColor: `${tokens.danger}50`,
                backgroundColor: tokens.dangerContainer,
                padding: 14,
                marginBottom: 20,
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

        {/* TODAY'S USAGE: Donut Chart Section */}
        <View className="mb-6 items-center">
          <View className="w-full flex-row items-baseline justify-between px-0.5 mb-1">
            <Text style={{ color: tokens.textSecondary }} className="font-body text-[14px]">
              Today's screen time
            </Text>
            {dailyMotivation?.deltaText ? (
              <Text style={{ color: tokens.textTertiary }} className="font-body text-[12px]">
                {dailyMotivation.deltaText}
              </Text>
            ) : null}
          </View>

          <DonutChart
            totalMs={totalUsedTodayMs}
            slices={donutSlices}
            tokens={tokens}
          />
        </View>

        {/* FOCUS SESSION CARD */}
        <Card className="p-4 mb-6">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <Zap size={18} color={tokens.accentInk} strokeWidth={2} />
              <Text style={{ color: tokens.textPrimary }} className="font-body-semibold text-[16px]">
                Focus session
              </Text>
            </View>
            {focusSession?.active && (
              <View
                style={{ backgroundColor: tokens.accentContainer }}
                className="px-2.5 py-0.5 rounded-[6px]"
              >
                <Text style={{ color: tokens.onAccentContainer }} className="font-body-semibold text-[12px]">
                  Active
                </Text>
              </View>
            )}
          </View>

          {focusSession?.active && focusRemainingSeconds > 0 ? (
            <View className="mt-1">
              <Text style={{ color: tokens.textSecondary }} className="font-body text-[13px] mb-2 leading-relaxed">
                Quiet focus engaged. Non-essential apps remain locked until the timer ends.
              </Text>
              <View className="flex-row items-baseline gap-2 py-2">
                <Text
                  style={{ color: tokens.accent }}
                  className="font-mono-bold text-[32px]"
                >
                  {formatSeconds(focusRemainingSeconds)}
                </Text>
                <Text style={{ color: tokens.textSecondary }} className="font-body text-[13px]">
                  remaining
                </Text>
              </View>
            </View>
          ) : (
            <View className="mt-1">
              <Text style={{ color: tokens.textSecondary }} className="font-body text-[13px] mb-3 leading-relaxed">
                Silence distractions and lock non-essential apps for a set period.
              </Text>

              {/* Segmented duration choices */}
              <View
                style={{
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.borderSubtle,
                  borderWidth: 1,
                  borderRadius: 12,
                }}
                className="flex-row p-1 gap-1 mb-3.5"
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
                      onPress={() => {
                        HapticsService.tick();
                        setSelectedFocusDuration(choice.value);
                      }}
                      style={{
                        backgroundColor: isSelected ? tokens.surface : "transparent",
                      }}
                      className={`flex-1 py-2 items-center justify-center rounded-[10px] ${
                        isSelected ? "shadow-sm" : ""
                      }`}
                    >
                      <Text
                        style={{
                          color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                        }}
                        className={`text-[13px] ${
                          isSelected ? "font-body-semibold" : "font-body"
                        }`}
                      >
                        {choice.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                label="Start focus"
                variant="primary"
                onPress={() => {
                  HapticsService.stamp();
                  startFocusSession(selectedFocusDuration);
                }}
              />
            </View>
          )}
        </Card>

        {/* Streak Milestone Badge if achieved */}
        {milestone && (
          <View
            style={{
              backgroundColor: tokens.accentContainer,
              borderColor: tokens.accent,
              borderWidth: 1,
            }}
            className="mb-6 p-3.5 rounded-[12px] flex-row items-center gap-3"
          >
            <View
              style={{ backgroundColor: tokens.accent }}
              className="w-9 h-9 rounded-[10px] items-center justify-center shrink-0"
            >
              <Award size={18} color={tokens.onAccent} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text style={{ color: tokens.onAccentContainer }} className="font-body-semibold text-[13px]">
                {milestone.milestone}-day milestone reached
              </Text>
              <Text style={{ color: tokens.textSecondary }} className="font-body text-[12px] mt-0.5">
                {milestone.label} • {milestone.subtext}
              </Text>
            </View>
          </View>
        )}

        {/* APP LIMITS SECTION */}
        <View className="mb-4">
          <View className="flex-row items-center justify-between mb-3 px-0.5">
            <Text style={{ color: tokens.textPrimary }} className="font-body-semibold text-[18px]">
              App limits
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
                setCurrentScreen("add_app");
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ backgroundColor: tokens.accentContainer }}
              className="py-1 px-2.5 rounded-[8px]"
            >
              <Text style={{ color: tokens.accentInk }} className="font-body-semibold text-[13px]">
                Add app
              </Text>
            </TouchableOpacity>
          </View>

          {/* EMPTY STATE */}
          {trackedApps.length === 0 ? (
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
              }}
              className="py-10 px-4 items-center justify-center text-center"
            >
              <View
                style={{ backgroundColor: tokens.accentContainer }}
                className="w-12 h-12 rounded-[12px] items-center justify-center mb-3"
              >
                <Layers size={22} color={tokens.accentInk} strokeWidth={1.8} />
              </View>
              <Text style={{ color: tokens.textPrimary }} className="font-body-semibold text-[16px] mb-1">
                Choose your first app limit
              </Text>
              <Text
                style={{ color: tokens.textSecondary }}
                className="font-body text-[14px] text-center max-w-[260px] leading-relaxed mb-4"
              >
                Protect focus by giving distracting apps a firm daily allowance.
              </Text>
              <Button
                label="Select an app"
                variant="primary"
                fullWidth={false}
                onPress={() => setCurrentScreen("add_app")}
              />
            </View>
          ) : (
            /* APP LIMITS LIST: Clean list rows on canvas */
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
                const limit = app.dailyLimitMs || 1;
                const progressPct = Math.min(100, (used / limit) * 100);
                const isOver = app.isLocked || used >= limit;
                const isLast = index === trackedApps.length - 1;

                return (
                  <View key={app.packageName}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => openEditModal(app)}
                      className="py-3.5 px-4 flex-col"
                    >
                      {/* Top Row: Icon + Name + Lock/Time Status */}
                      <View className="flex-row items-center justify-between mb-2">
                        <View className="flex-row items-center flex-1 pr-2 gap-3">
                          {app.iconBase64 ? (
                            <Image
                              source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                              className="w-8 h-8 rounded-[8px]"
                              resizeMode="contain"
                            />
                          ) : app.iconUri ? (
                            <Image
                              source={{ uri: app.iconUri }}
                              className="w-8 h-8 rounded-[8px]"
                              resizeMode="contain"
                            />
                          ) : (
                            <View
                              style={{ backgroundColor: tokens.surfaceMuted }}
                              className="w-8 h-8 rounded-[8px] items-center justify-center"
                            >
                              <Lock size={16} color={tokens.textSecondary} />
                            </View>
                          )}

                          <View className="flex-1">
                            <Text
                              numberOfLines={1}
                              style={{ color: tokens.textPrimary }}
                              className="font-body-medium text-[16px] leading-[22px]"
                            >
                              {app.appName}
                            </Text>
                            <Text
                              style={{ color: tokens.textSecondary }}
                              className="font-body text-[13px] leading-[18px]"
                            >
                              {formatMs(used)} of {formatMs(limit)}
                              {app.scheduleType && app.scheduleType !== "everyday"
                                ? ` • ${app.scheduleType}`
                                : ""}
                            </Text>
                          </View>
                        </View>

                        {/* Status / Remaining Pill */}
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
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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

        {/* DISCIPLINE INSIGHT CARD */}
        {dailyMotivation && (
          <View
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
              borderRadius: 16,
            }}
            className="p-4 mb-6"
          >
            <View className="flex-row items-center gap-2 mb-2">
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: tokens.accent,
                }}
              />
              <Text
                style={{ color: tokens.textSecondary }}
                className="font-body-semibold text-[13px]"
              >
                {dailyMotivation.headline}
              </Text>
            </View>
            <Text
              style={{ color: tokens.textPrimary }}
              className="font-body text-[14px] leading-relaxed"
            >
              {dailyMotivation.message}
            </Text>
          </View>
        )}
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
                      {editingApp.iconBase64 ? (
                        <Image
                          source={{ uri: `data:image/png;base64,${editingApp.iconBase64}` }}
                          className="w-7 h-7 rounded-[6px]"
                        />
                      ) : null}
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
                            className="flex-1 py-2 rounded-[10px] border items-center justify-center"
                          >
                            <Text
                              style={{
                                color: isCurrent ? tokens.onAccentContainer : tokens.textPrimary,
                              }}
                              className="font-body-semibold text-[13px]"
                            >
                              {preset.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Schedule Selector */}
                  <View className="flex-col gap-1.5">
                    <Text style={{ color: tokens.textSecondary }} className="text-[12px] font-body">
                      Schedule
                    </Text>
                    <View
                      style={{
                        borderColor: tokens.borderSubtle,
                        backgroundColor: tokens.surfaceMuted,
                      }}
                      className="flex-row border rounded-[12px] p-1 gap-1"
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
                            style={{
                              backgroundColor: isSchedSelected ? tokens.surface : "transparent",
                            }}
                            className={`flex-1 py-1.5 rounded-[10px] items-center justify-center ${
                              isSchedSelected ? "shadow-sm" : ""
                            }`}
                          >
                            <Text
                              style={{
                                color: isSchedSelected ? tokens.textPrimary : tokens.textSecondary,
                              }}
                              className={`text-[12px] ${
                                isSchedSelected ? "font-body-semibold" : "font-body"
                              }`}
                            >
                              {sched.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Steppers */}
                  <View
                    style={{
                      borderColor: tokens.borderSubtle,
                      backgroundColor: tokens.surfaceMuted,
                    }}
                    className="flex-row items-center justify-center gap-4 py-3 px-3 border rounded-[12px]"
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
                          <Text style={{ color: tokens.textPrimary }} className="font-mono-bold text-[18px] text-center">
                            {editHours}
                          </Text>
                        </Animated.View>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
                            bumpHours();
                            setEditHours(Math.min(12, editHours + 1));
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
                          <Text style={{ color: tokens.textPrimary }} className="font-mono-bold text-[18px] text-center">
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

      {/* Floating Action Button */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          HapticsService.tick();
          setCurrentScreen("add_app");
        }}
        accessibilityRole="button"
        accessibilityLabel="Add new app limit"
        style={{
          elevation: 25,
          zIndex: 60,
          backgroundColor: tokens.accent,
        }}
        className="absolute bottom-[80px] right-5 w-14 h-14 rounded-[16px] items-center justify-center shadow-md"
      >
        <Plus size={24} color={tokens.onAccent} strokeWidth={2.2} />
      </TouchableOpacity>

      <BottomNavBar />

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
