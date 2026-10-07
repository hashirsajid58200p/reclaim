import React, { useState, useEffect, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, TouchableWithoutFeedback, Animated, Image, Modal as RNModal } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { ProgressBar } from "../components/ui/ProgressBar";
import { StatusPill } from "../components/ui/StatusPill";
import { Modal } from "../components/ui/Modal";
import { Plus, ShieldAlert, Lock, Trash2, Sliders, Zap, Award } from "lucide-react-native";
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
  const [selectedAppPackage, setSelectedAppPackage] = useState<string | null>(null);
  const [editingApp, setEditingApp] = useState<TrackedApp | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(30);
  const [editScheduleType, setEditScheduleType] = useState<"everyday" | "weekdays" | "weekends">("everyday");
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);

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

  const ringAnim = useRef(new Animated.Value(0)).current;
  const fabScaleAnim = useRef(new Animated.Value(1)).current;
  const hoursBumpAnim = useRef(new Animated.Value(1)).current;
  const minutesBumpAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(ringAnim, {
      toValue: 1,
      friction: 6,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, []);

  const bumpHours = () => {
    hoursBumpAnim.setValue(1.15);
    Animated.spring(hoursBumpAnim, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const bumpMinutes = () => {
    minutesBumpAnim.setValue(1.15);
    Animated.spring(minutesBumpAnim, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    }).start();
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

  const openEditAllowance = (app: TrackedApp) => {
    HapticsService.tick();
    if (app.isLocked) {
      setDialogConfig({
        visible: true,
        title: "LOCK ACTIVE",
        description: "Locked applications cannot be modified until midnight in accordance with Blackout rules.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "ACKNOWLEDGE",
        onCancel: closeDialog,
      });
      return;
    }
    const totalMinutes = Math.floor(app.dailyLimitMs / (1000 * 60));
    setEditHours(Math.floor(totalMinutes / 60));
    setEditMinutes(totalMinutes % 60);
    setEditScheduleType(app.scheduleType || "everyday");
    setEditingApp(app);
  };

  const handleSaveAllowance = async () => {
    if (!editingApp) return;
    const newLimitMs = (editHours * 3600 + editMinutes * 60) * 1000;
    if (newLimitMs < 60000) {
      setDialogConfig({
        visible: true,
        title: "INVALID LIMIT",
        description: "Daily allowance must be at least 1 minute.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "ACKNOWLEDGE",
        onCancel: closeDialog,
      });
      return;
    }
    HapticsService.stamp();
    const res = await updateAppAllowance(editingApp.packageName, newLimitMs, editScheduleType);
    if (res.success) {
      setEditingApp(null);
    } else {
      setDialogConfig({
        visible: true,
        title: "UPDATE ERROR",
        description: res.error || "Could not update allowance.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "DISMISS",
        onCancel: closeDialog,
      });
    }
  };

  const promptRemoveApp = (app: TrackedApp) => {
    if (app.isLocked) {
      setDialogConfig({
        visible: true,
        title: "CANNOT REMOVE",
        description:
          "Locked applications cannot be removed until midnight in accordance with Blackout rules.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "ACKNOWLEDGE",
        calloutText: "Active lock enforced until midnight.",
        calloutVariant: "danger",
        onCancel: closeDialog,
      });
      return;
    }

    setDialogConfig({
      visible: true,
      title: "REMOVE APP LIMIT",
      description: `Stop tracking and remove daily limit for ${app.appName}? Normal usage will no longer be restricted.`,
      variant: "danger",
      confirmLabel: "REMOVE LIMIT",
      cancelLabel: "KEEP TRACKING",
      calloutText: "Daily allowance and tracking history will be reset.",
      calloutVariant: "warning",
      onConfirm: async () => {
        const res = await removeTrackedApp(app.packageName);
        if (!res.success) {
          setDialogConfig({
            visible: true,
            title: "REMOVE ERROR",
            description: res.error || "Could not remove app.",
            variant: "danger",
            singleButton: true,
            confirmLabel: "DISMISS",
            onCancel: closeDialog,
          });
        } else {
          closeDialog();
        }
      },
      onCancel: closeDialog,
    });
  };

  const handleUnlockPress = (app: TrackedApp) => {
    const now = Date.now();
    const expiration = app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp();
    if (app.isLocked) {
      if (now < expiration) {
        setDialogConfig({
          visible: true,
          title: "LOCK ACTIVE",
          description: `${app.appName} is locked and cannot be unlocked until midnight in accordance with Blackout rules.`,
          variant: "danger",
          calloutText: "This lock cannot be edited, paused, or undone today.",
          calloutVariant: "danger",
          singleButton: true,
          confirmLabel: "ACKNOWLEDGE",
          onCancel: closeDialog,
        });
        return;
      }
      setDialogConfig({
        visible: true,
        title: "UNLOCK APPLICATION",
        description: `The daily lock period has completed. Restore normal access to ${app.appName}?`,
        variant: "info",
        confirmLabel: "UNLOCK",
        cancelLabel: "CANCEL",
        onConfirm: async () => {
          const res = await unlockTrackedApp(app.packageName);
          if (res.success) {
            setDialogConfig({
              visible: true,
              title: "UNLOCKED",
              description: `${app.appName} has been unlocked. Normal access restored.`,
              variant: "success",
              singleButton: true,
              confirmLabel: "DISMISS",
              onCancel: closeDialog,
            });
          } else {
            setDialogConfig({
              visible: true,
              title: "UNLOCK ERROR",
              description: res.error || "Could not unlock app.",
              variant: "danger",
              singleButton: true,
              confirmLabel: "DISMISS",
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

  const handleRemovePress = (app: TrackedApp) => {
    promptRemoveApp(app);
  };

  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDEAE2" : "#1B1A17";
  const fabIconColor = isDark ? "#121110" : "#F6F4EF";

  useEffect(() => {
    refreshUsageStats();
    const interval = setInterval(refreshUsageStats, 4000);
    return () => clearInterval(interval);
  }, [refreshUsageStats]);

  const getTodayFormatted = () => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: "short",
      month: "short",
      day: "numeric",
    };
    return new Date().toLocaleDateString("en-US", options).toUpperCase();
  };

  // Build unified chart apps list merging device usage with tracked limits
  const chartApps = todayDeviceUsage.map((d) => {
    const tracked = trackedApps.find((ta) => ta.packageName === d.packageName);
    return {
      packageName: d.packageName,
      appName: d.appName,
      usedTodayMs: d.usedMs,
      openCount: d.openCount,
      dailyLimitMs: tracked?.dailyLimitMs || 0,
      isLocked: tracked?.isLocked || false,
    };
  });

  // Include any tracked apps not in device usage yet
  trackedApps.forEach((ta) => {
    if (!chartApps.some((ca) => ca.packageName === ta.packageName)) {
      chartApps.push({
        packageName: ta.packageName,
        appName: ta.appName,
        usedTodayMs: ta.usedTodayMs || 0,
        openCount: 0,
        dailyLimitMs: ta.dailyLimitMs,
        isLocked: ta.isLocked,
      });
    }
  });

  const totalUsedTodayMs = todayTotalUsageMs > 0
    ? todayTotalUsageMs
    : chartApps.reduce((acc, curr) => acc + curr.usedTodayMs, 0);

  const circleCircumference = 408.4;

  const getDynamicVintageShade = (index: number, isLockedApp: boolean, isDarkTheme: boolean): string => {
    if (isLockedApp) {
      return isDarkTheme ? "#B5453A" : "#93332B";
    }
    // DESIGN.md 7-step tonal Exposure Ramp ordered by rank
    const rampLight = [
      "#1B1A17", // Rank 1 (highest rank / primary ink)
      "#38352F", // Rank 2
      "#555148", // Rank 3
      "#726C60", // Rank 4 (= Secondary Ink)
      "#958F84", // Rank 5
      "#B7B3A8", // Rank 6
      "#DAD6CC", // Rank 7 (= Hairline / remainder bucket)
    ];
    const rampDark = [
      "#EDEAE2", // Rank 1 (highest rank / primary ink)
      "#CFCBC1", // Rank 2
      "#B2ACA1", // Rank 3
      "#948D80", // Rank 4 (= Secondary Ink)
      "#746D62", // Rank 5
      "#544E45", // Rank 6
      "#332E27", // Rank 7 (= Hairline / remainder bucket)
    ];
    const ramp = isDarkTheme ? rampDark : rampLight;
    return ramp[index] ?? ramp[6];
  };

  const sortedApps = [...chartApps].filter((a) => a.usedTodayMs > 0).sort((a, b) => b.usedTodayMs - a.usedTodayMs);

  // Normalize segment strokeDash to prevent geometric overlaps or negative dash arrays (ISSUE-05)
  const rawSegments = sortedApps.map((app) => {
    const fraction = totalUsedTodayMs > 0 ? app.usedTodayMs / totalUsedTodayMs : 0;
    return {
      app,
      fraction,
      targetDash: Math.max(3, fraction * circleCircumference),
    };
  });

  const totalTargetDash = rawSegments.reduce((sum, seg) => sum + seg.targetDash, 0);
  const scaleRatio = totalTargetDash > circleCircumference ? circleCircumference / totalTargetDash : 1;

  let currentAngle = -90;
  const appSegments = rawSegments.map((item, index) => {
    const normalizedDash = item.targetDash * scaleRatio;
    const segmentAngle = (normalizedDash / circleCircumference) * 360;
    const startAngle = currentAngle;
    currentAngle += segmentAngle;
    const shadeColor = getDynamicVintageShade(index, item.app.isLocked, isDark);

    return {
      packageName: item.app.packageName,
      appName: item.app.appName,
      usedTodayMs: item.app.usedTodayMs,
      dailyLimitMs: item.app.dailyLimitMs,
      openCount: item.app.openCount,
      usageFraction: item.fraction,
      strokeDash: normalizedDash,
      startAngle,
      shadeColor,
    };
  });

  const activeFocusApp = appSegments.find((a) => a.packageName === selectedAppPackage);
  const milestone = getAchievedMilestone(activeStreak);

  return (
    <View className="flex-1 bg-paper dark:bg-espresso">
      <NavigationHeader title="HOME" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 160 }}
        className="px-margin-page pt-4 flex-1"
      >
        {/* Date Header */}
        <View className="flex-col gap-1 mb-4">
          <Text className="font-display text-3xl text-ink dark:text-bone tracking-tight">
            Focus
          </Text>
          <Text className="font-mono text-xs text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
            {getTodayFormatted()}
          </Text>
        </View>

        {/* Permission Notice if missing (guarded by isInitialized to avoid cold-launch false error flash) */}
        {isInitialized && (!permissions.usageStats || !permissions.overlay || !permissions.accessibility || !permissions.deviceAdmin) && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setCurrentScreen("permissions")}
            className="border border-stamp-red/40 bg-stamp-red/10 p-3.5 mb-6 flex-col rounded-none"
          >
            <View className="flex-row items-center gap-2 mb-1">
              <ShieldAlert size={16} color={isDark ? "#B5453A" : "#93332B"} strokeWidth={1.25} />
              <Text className="font-body-bold text-xs uppercase tracking-[0.12em] text-stamp-red flex-1">
                Permissions Required
              </Text>
            </View>
            <Text className="font-body text-xs text-stamp-red/90 leading-4">
              Tap to grant Usage Access, Overlay, Accessibility & Device Admin privileges
            </Text>
          </TouchableOpacity>
        )}

        {/* Focus Session Trigger / Active Display */}
        {focusSession?.active && focusRemainingSeconds > 0 ? (
          <Card className="p-4 mb-6 border border-brass dark:border-brass-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center gap-2">
                <View className="w-2 h-2 rounded-none bg-brass dark:bg-brass-dark" />
                <Text className="font-body-bold text-[11px] text-brass dark:text-brass-dark uppercase tracking-[0.12em]">
                  FOCUS SESSION ACTIVE
                </Text>
              </View>
              <Text className="font-mono-bold text-sm text-brass dark:text-brass-dark">
                {formatSeconds(focusRemainingSeconds)}
              </Text>
            </View>
            <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
              Deep cognitive lock engaged. Non-essential applications are strictly restricted until timer expiry.
            </Text>
          </Card>
        ) : (
          <Card className="p-3.5 mb-6 border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
            <View className="flex-row items-center justify-between mb-2.5">
              <View className="flex-row items-center gap-2">
                <Zap size={14} color={isDark ? "#E0973F" : "#C1752F"} strokeWidth={1.5} />
                <Text className="font-body-bold text-[11px] text-ink dark:text-bone uppercase tracking-[0.12em]">
                  FOCUS SESSION
                </Text>
              </View>
              <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase">
                INSTANT LOCK-ALL
              </Text>
            </View>
            <View className="flex-row gap-2">
              {[
                { label: "25M", mins: 25 },
                { label: "45M", mins: 45 },
                { label: "60M", mins: 60 },
              ].map((preset) => (
                <TouchableOpacity
                  key={preset.label}
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.stamp();
                    startFocusSession(preset.mins);
                  }}
                  className="flex-1 py-2 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso items-center justify-center active:bg-ink/5 dark:active:bg-bone/5"
                >
                  <Text className="font-mono-bold text-xs text-ink dark:text-bone">
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </Card>
        )}

        {/* Multi-Segment Donut Chart */}
        <Card className="p-5 mb-6 items-center justify-center flex-col">
          <View className="w-full flex-row items-center mb-4 px-1">
            <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
              Today's Usage Overview
            </Text>
          </View>

          {/* Circular SVG Chart */}
          <Animated.View
            style={{
              opacity: ringAnim,
              transform: [{ scale: ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] }) }],
            }}
            className="relative w-48 h-48 items-center justify-center mb-4"
          >
            <Svg width={192} height={192} viewBox="0 0 160 160">
              <Circle
                cx="80"
                cy="80"
                r="65"
                stroke={isDark ? "#332E27" : "#DAD6CC"}
                strokeWidth="12"
                fill="none"
              />

              {totalUsedTodayMs > 0 ? (
                appSegments.map((seg, idx) => {
                  if (seg.usedTodayMs <= 0) return null;
                  const isSelected = selectedAppPackage === seg.packageName;
                  return (
                    <Circle
                      key={idx}
                      cx="80"
                      cy="80"
                      r="65"
                      stroke={seg.shadeColor}
                      strokeWidth={isSelected ? "16" : "12"}
                      fill="none"
                      strokeDasharray={`${seg.strokeDash} ${Math.max(0, circleCircumference - seg.strokeDash)}`}
                      strokeLinecap="butt"
                      transform={`rotate(${seg.startAngle} 80 80)`}
                    />
                  );
                })
              ) : (
                <Circle
                  cx="80"
                  cy="80"
                  r="65"
                  stroke={isDark ? "#EDEAE2" : "#1B1A17"}
                  strokeWidth="12"
                  fill="none"
                  strokeDasharray="408.4"
                  strokeLinecap="butt"
                  transform="rotate(-90 80 80)"
                />
              )}
            </Svg>

            <View className="absolute items-center justify-center pointer-events-none px-2 text-center">
              <Text numberOfLines={1} className="font-mono-bold text-2xl text-ink dark:text-bone">
                {activeFocusApp ? formatMs(activeFocusApp.usedTodayMs) : formatMs(totalUsedTodayMs)}
              </Text>
              <Text numberOfLines={1} className="font-display text-xs text-ink-muted dark:text-bone-muted tracking-[0.06em] mt-0.5 max-w-[110px] text-center uppercase">
                {activeFocusApp ? activeFocusApp.appName : "Total Usage"}
              </Text>
            </View>
          </Animated.View>

          {/* App Usage Segment Legend Breakdown */}
          {appSegments.length > 0 && (
            <View className="w-full flex-col gap-1.5 pt-3 border-t border-hairline/60 dark:border-hairline-dark/60">
              <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em] mb-1">
                App Usage Breakdown (Tap to Highlight)
              </Text>
              {appSegments.slice(0, 8).map((seg) => {
                const percentOfTotal = totalUsedTodayMs > 0
                  ? Math.round((seg.usedTodayMs / totalUsedTodayMs) * 100)
                  : 0;
                const isSelected = selectedAppPackage === seg.packageName;

                return (
                  <TouchableOpacity
                    key={seg.packageName}
                    activeOpacity={0.7}
                    onPress={() => setSelectedAppPackage(isSelected ? null : seg.packageName)}
                    className={`flex-row justify-between items-center py-1.5 px-2 rounded-none ${
                      isSelected
                        ? "border border-ink dark:border-bone bg-ink/5 dark:bg-bone/5"
                        : "border border-transparent"
                    }`}
                  >
                    <View className="flex-row items-center gap-2 flex-1 pr-2">
                      <View style={{ backgroundColor: seg.shadeColor }} className="w-2.5 h-2.5 rounded-none border border-hairline dark:border-hairline-dark shrink-0" />
                      <Text numberOfLines={1} className="font-body text-xs text-ink dark:text-bone flex-1">
                        {seg.appName}
                      </Text>
                    </View>

                    <Text numberOfLines={1} className="font-mono text-[11px] text-ink-muted dark:text-bone-muted shrink-0">
                      {formatMs(seg.usedTodayMs)} ({percentOfTotal}%){seg.openCount ? ` • ${seg.openCount} opens` : ""}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </Card>

        {/* Streak Milestone Stamp Badge */}
        {milestone && (
          <View className="mb-6 p-3.5 border border-brass/60 dark:border-brass-dark/60 bg-brass/10 dark:bg-brass-dark/10 rounded-none flex-row items-center gap-3">
            <View className="w-9 h-9 border border-brass dark:border-brass-dark items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#E0973F" : "#C1752F"} strokeWidth={1.5} />
            </View>
            <View className="flex-1">
              <Text className="font-mono-bold text-[10px] text-brass dark:text-brass-dark uppercase tracking-[0.1em]">
                ★ {milestone.milestone}-DAY DISCIPLINE STAMP ACHIEVED
              </Text>
              <Text className="font-body text-xs text-ink dark:text-bone font-bold mt-0.5">
                {milestone.label}
              </Text>
              <Text className="font-body text-[11px] text-ink-muted dark:text-bone-muted leading-tight mt-0.5">
                {milestone.subtext}
              </Text>
            </View>
          </View>
        )}

        {/* Discipline Insight Card */}
        {dailyMotivation && (
          <Card className="p-4 mb-6 border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
            <View className="flex-row items-center justify-between mb-1.5">
              <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.08em]">
                DISCIPLINE INSIGHT // {dailyMotivation.category}
              </Text>
              {dailyMotivation.deltaText ? (
                <View className="px-1.5 py-0.5 border border-hairline dark:border-hairline-dark">
                  <Text className="font-mono-bold text-[9px] text-brass dark:text-brass-dark uppercase">
                    {dailyMotivation.deltaText}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text className="font-display text-sm font-bold text-ink dark:text-bone mb-1">
              "{dailyMotivation.headline}"
            </Text>
            <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
              {dailyMotivation.message}
            </Text>
          </Card>
        )}

        {/* Tracked Apps List */}
        {trackedApps.length === 0 ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setCurrentScreen("add_app")}
            className="w-full"
          >
            <Card className="py-10 items-center justify-center text-center border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
              <View className="w-10 h-10 rounded-none border border-hairline dark:border-hairline-dark items-center justify-center mb-3 bg-paper dark:bg-espresso">
                <Plus size={18} color={iconColor} strokeWidth={1.25} />
              </View>
              <Text className="font-display text-lg text-ink dark:text-bone mb-1 uppercase tracking-[0.06em]">
                No App Locks Active
              </Text>
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted text-center max-w-[240px]">
                Tap here or the (+) button below to pick an installed app and set a daily limit.
              </Text>
            </Card>
          </TouchableOpacity>
        ) : (
          <View className="flex-col gap-3">
            <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
              {trackedApps.some((a) => a.isLocked) ? "ACTIVE & LOCKED LIMITS" : "ACTIVE LIMITS"}
            </Text>

            {trackedApps.map((app) => {
              const percent = app.dailyLimitMs > 0
                ? Math.min(100, Math.max(0, Math.round((app.usedTodayMs / app.dailyLimitMs) * 100)))
                : 0;

              return (
                <Card
                  key={app.packageName}
                  variant={app.isLocked ? "locked" : "default"}
                  className="flex-col gap-2.5 p-4 rounded-none"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                      <View className="relative">
                        {app.iconUri ? (
                          <Image
                            source={{ uri: app.iconUri }}
                            className="w-9 h-9 rounded-none"
                            resizeMode="contain"
                          />
                        ) : app.iconBase64 ? (
                          <Image
                            source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                            className="w-9 h-9 rounded-none"
                            resizeMode="contain"
                          />
                        ) : (
                          <View className="w-9 h-9 rounded-none bg-paper dark:bg-espresso border border-hairline dark:border-hairline-dark items-center justify-center">
                            <Text className="font-display text-sm font-bold text-ink dark:text-bone">
                              {app.appName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        className="font-body-bold text-sm text-ink dark:text-bone flex-1 leading-5"
                      >
                        {app.appName}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5 sm:gap-2 shrink-0">
                      {!app.isLocked && (
                        <>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => openEditAllowance(app)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="p-1.5 rounded-none border border-hairline dark:border-hairline-dark active:bg-ink/5 dark:active:bg-bone/5 items-center justify-center"
                          >
                            <Sliders size={13} color={iconColor} strokeWidth={1.25} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => handleRemovePress(app)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="p-1.5 rounded-none border border-hairline dark:border-hairline-dark active:bg-ink/5 dark:active:bg-bone/5 items-center justify-center"
                          >
                            <Trash2 size={13} color={iconColor} strokeWidth={1.25} />
                          </TouchableOpacity>
                        </>
                      )}
                      <StatusPill isLocked={app.isLocked} />
                    </View>
                  </View>

                  <View className="flex-col gap-1.5 w-full mt-1">
                    <View className="flex-row justify-between items-end">
                      <Text className="font-mono text-xs text-ink-muted dark:text-bone-muted">
                        {formatMs(app.usedTodayMs)} / {formatMs(app.dailyLimitMs)} limit
                      </Text>
                      <Text className={`font-mono-bold text-xs ${app.isLocked ? "text-stamp-red" : "text-ink dark:text-bone"}`}>
                        {percent}%
                      </Text>
                    </View>

                    <ProgressBar progressPercent={percent} isLocked={app.isLocked} />

                    {app.isLocked ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleUnlockPress(app)}
                        className="mt-1.5 py-1.5 px-3 border border-stamp-red/50 bg-stamp-red/10 rounded-none flex-row items-center justify-center gap-1.5"
                      >
                        <Lock size={12} color={isDark ? "#B5453A" : "#93332B"} strokeWidth={1.25} />
                        <Text className="font-mono-bold text-[10px] text-stamp-red uppercase tracking-[0.1em]">
                          {Date.now() < (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp())
                            ? "LOCKED UNTIL MIDNIGHT"
                            : "UNLOCK APPLICATION"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => openEditAllowance(app)}
                        className="mt-1.5 py-1.5 px-2.5 sm:px-3 border border-brass/50 bg-brass/10 rounded-none flex-row items-center justify-between gap-1.5"
                      >
                        <Text numberOfLines={1} className="font-mono-bold text-[9px] sm:text-[10px] text-brass dark:text-brass uppercase tracking-[0.06em] sm:tracking-[0.1em] flex-1 min-w-0 pr-1">
                          ALLOWANCE ACTIVE • {formatMs(Math.max(0, app.dailyLimitMs - app.usedTodayMs))} REMAINING
                        </Text>
                        <Text className="font-mono text-[9px] text-brass/80 uppercase shrink-0">
                          [ ADJUST ]
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Edit Allowance Modal - Centered React Native Modal */}
      <RNModal
        visible={Boolean(editingApp)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingApp(null)}
      >
        <View className="flex-1 bg-black/75 justify-center items-center px-margin-page">
          {editingApp && (
            <View className="w-full max-w-[360px] border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface p-5 flex-col gap-4 rounded-none">
              <View className="flex-row justify-between items-start">
                <View className="flex-1 pr-2">
                  <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
                    ADJUST DAILY ALLOWANCE
                  </Text>
                  <Text numberOfLines={1} className="font-display text-lg sm:text-xl text-ink dark:text-bone mt-0.5">
                    {editingApp.appName}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.tick();
                    setEditingApp(null);
                  }}
                  className="w-7 h-7 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0"
                >
                  <Text className="font-mono text-xs text-ink dark:text-bone">✕</Text>
                </TouchableOpacity>
              </View>

              {/* Quick Presets: 4 Options in a single equal row */}
              <View className="flex-col gap-1.5">
                <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
                  QUICK PRESETS
                </Text>
                <View className="flex-row gap-2 justify-between">
                  {[
                    { label: "15M", h: 0, m: 15 },
                    { label: "30M", h: 0, m: 30 },
                    { label: "1H", h: 1, m: 0 },
                    { label: "2H", h: 2, m: 0 },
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
                        className={`flex-1 py-2 border rounded-none items-center justify-center ${
                          isCurrent
                            ? "border-ink dark:border-bone bg-ink dark:bg-bone"
                            : "border-hairline dark:border-hairline-dark bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                        }`}
                      >
                        <Text
                          className={`font-mono text-xs uppercase ${
                            isCurrent
                              ? "text-paper dark:text-espresso font-mono-bold"
                              : "text-ink dark:text-bone"
                          }`}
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
                <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
                  ACTIVE SCHEDULE
                </Text>
                <View className="flex-row border border-hairline dark:border-hairline-dark rounded-none overflow-hidden">
                  {[
                    { type: "everyday" as const, label: "EVERYDAY" },
                    { type: "weekdays" as const, label: "WEEKDAYS" },
                    { type: "weekends" as const, label: "WEEKENDS" },
                  ].map((sched, idx) => {
                    const isSchedSelected = editScheduleType === sched.type;
                    return (
                      <TouchableOpacity
                        key={sched.type}
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          setEditScheduleType(sched.type);
                        }}
                        className={`flex-1 py-2 items-center justify-center ${
                          isSchedSelected
                            ? "bg-ink dark:bg-bone"
                            : "bg-paper-surface dark:bg-espresso-surface"
                        } ${idx > 0 ? "border-l border-hairline dark:border-hairline-dark" : ""}`}
                      >
                        <Text
                          className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                            isSchedSelected
                              ? "text-paper dark:text-espresso font-mono-bold"
                              : "text-ink dark:text-bone"
                          }`}
                        >
                          {sched.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Steppers: Equalized - / Number / + boxes */}
              <View className="flex-row items-center justify-center gap-3 sm:gap-4 py-3 px-2 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso">
                {/* Hours */}
                <View className="flex-col items-center flex-1 min-w-0">
                  <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase mb-2 tracking-[0.12em]">
                    HOURS
                  </Text>
                  <View className="flex-row items-center justify-center gap-1.5 w-full">
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.pulse();
                        bumpHours();
                        setEditHours(Math.max(0, editHours - 1));
                      }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center shrink-0 bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                    >
                      <Text className="font-mono text-lg text-ink dark:text-bone">−</Text>
                    </TouchableOpacity>
                    <Animated.View
                      style={{ transform: [{ scale: hoursBumpAnim }] }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center bg-paper-surface dark:bg-espresso-surface"
                    >
                      <Text className="font-mono-bold text-lg text-ink dark:text-bone text-center">
                        {editHours}
                      </Text>
                    </Animated.View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.pulse();
                        bumpHours();
                        setEditHours(Math.min(12, editHours + 1));
                      }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center shrink-0 bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                    >
                      <Text className="font-mono text-lg text-ink dark:text-bone">+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text className="font-mono text-lg text-ink dark:text-bone self-center shrink-0">:</Text>

                {/* Minutes */}
                <View className="flex-col items-center flex-1 min-w-0">
                  <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase mb-2 tracking-[0.12em]">
                    MINUTES
                  </Text>
                  <View className="flex-row items-center justify-center gap-1.5 w-full">
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.pulse();
                        bumpMinutes();
                        setEditMinutes(Math.max(0, editMinutes - 1));
                      }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center shrink-0 bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                    >
                      <Text className="font-mono text-lg text-ink dark:text-bone">−</Text>
                    </TouchableOpacity>
                    <Animated.View
                      style={{ transform: [{ scale: minutesBumpAnim }] }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center bg-paper-surface dark:bg-espresso-surface"
                    >
                      <Text className="font-mono-bold text-lg text-ink dark:text-bone text-center">
                        {String(editMinutes).padStart(2, "0")}
                      </Text>
                    </Animated.View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.pulse();
                        bumpMinutes();
                        setEditMinutes(Math.min(59, editMinutes + 1));
                      }}
                      className="w-10 h-10 border border-hairline dark:border-hairline-dark rounded-none items-center justify-center shrink-0 bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                    >
                      <Text className="font-mono text-lg text-ink dark:text-bone">+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* Actions */}
              <View className="flex-row gap-2 pt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.tick();
                    setEditingApp(null);
                  }}
                  className="flex-1 py-2.5 sm:py-3 border border-hairline dark:border-hairline-dark items-center justify-center"
                >
                  <Text className="font-body-bold text-xs text-ink dark:text-bone uppercase tracking-[0.1em]">
                    CANCEL
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handleSaveAllowance}
                  className="flex-1 py-2.5 sm:py-3 bg-ink dark:bg-bone border border-ink dark:border-bone items-center justify-center"
                >
                  <Text className="font-body-bold text-xs text-paper dark:text-espresso uppercase tracking-[0.1em]">
                    SAVE LIMIT
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </RNModal>

      {/* Floating Action Button (FAB) */}
      <TouchableWithoutFeedback
        onPressIn={() => {
          Animated.timing(fabScaleAnim, {
            toValue: 0.92,
            duration: 80,
            useNativeDriver: true,
          }).start();
        }}
        onPressOut={() => {
          Animated.spring(fabScaleAnim, {
            toValue: 1,
            friction: 5,
            tension: 140,
            useNativeDriver: true,
          }).start();
        }}
        onPress={() => {
          HapticsService.tick();
          setCurrentScreen("add_app");
        }}
      >
        <Animated.View
          style={{ zIndex: 60, transform: [{ scale: fabScaleAnim }] }}
          className="absolute bottom-[84px] right-5 w-14 h-14 bg-ink dark:bg-bone rounded-none items-center justify-center border border-ink dark:border-bone shadow-none"
        >
          <Plus size={24} color={fabIconColor} strokeWidth={1.5} />
        </Animated.View>
      </TouchableWithoutFeedback>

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
