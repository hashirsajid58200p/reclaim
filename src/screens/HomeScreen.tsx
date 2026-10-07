import React, { useState, useEffect, useRef } from "react";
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
import Svg, { Circle } from "react-native-svg";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { ProgressBar } from "../components/ui/ProgressBar";
import { StatusPill } from "../components/ui/StatusPill";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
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
    Animated.timing(ringAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, []);

  const bumpHours = () => {
    hoursBumpAnim.setValue(1.1);
    Animated.spring(hoursBumpAnim, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const bumpMinutes = () => {
    minutesBumpAnim.setValue(1.1);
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
        title: "Lock active",
        description: "Locked applications cannot be modified until midnight in accordance with Blackout rules.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "Acknowledge",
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
        title: "Invalid limit",
        description: "Daily allowance must be at least 1 minute.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "Acknowledge",
        onCancel: closeDialog,
      });
      return;
    }
    HapticsService.tick();
    const res = await updateAppAllowance(editingApp.packageName, newLimitMs, editScheduleType);
    if (res.success) {
      setEditingApp(null);
    } else {
      setDialogConfig({
        visible: true,
        title: "Update error",
        description: res.error || "Could not update allowance.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "Dismiss",
        onCancel: closeDialog,
      });
    }
  };

  const promptRemoveApp = (app: TrackedApp) => {
    if (app.isLocked) {
      setDialogConfig({
        visible: true,
        title: "Cannot remove",
        description: "Locked applications cannot be removed until midnight in accordance with Blackout rules.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "Acknowledge",
        calloutText: "Active lock enforced until midnight.",
        calloutVariant: "danger",
        onCancel: closeDialog,
      });
      return;
    }

    setDialogConfig({
      visible: true,
      title: "Remove app limit",
      description: `Stop tracking and remove daily limit for ${app.appName}? Normal usage will no longer be restricted.`,
      variant: "danger",
      confirmLabel: "Remove limit",
      cancelLabel: "Keep tracking",
      calloutText: "Daily allowance and tracking history will be reset.",
      calloutVariant: "warning",
      onConfirm: async () => {
        const res = await removeTrackedApp(app.packageName);
        if (!res.success) {
          setDialogConfig({
            visible: true,
            title: "Remove error",
            description: res.error || "Could not remove app.",
            variant: "danger",
            singleButton: true,
            confirmLabel: "Dismiss",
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
          title: "Lock active",
          description: `${app.appName} is locked and cannot be unlocked until midnight in accordance with Blackout rules.`,
          variant: "danger",
          calloutText: "This lock cannot be edited, paused, or undone today.",
          calloutVariant: "danger",
          singleButton: true,
          confirmLabel: "Acknowledge",
          onCancel: closeDialog,
        });
        return;
      }
      setDialogConfig({
        visible: true,
        title: "Unlock application",
        description: `The daily lock period has completed. Restore normal access to ${app.appName}?`,
        variant: "info",
        confirmLabel: "Unlock",
        cancelLabel: "Cancel",
        onConfirm: async () => {
          const res = await unlockTrackedApp(app.packageName);
          if (res.success) {
            setDialogConfig({
              visible: true,
              title: "Unlocked",
              description: `${app.appName} has been unlocked. Normal access restored.`,
              variant: "success",
              singleButton: true,
              confirmLabel: "Dismiss",
              onCancel: closeDialog,
            });
          } else {
            setDialogConfig({
              visible: true,
              title: "Unlock error",
              description: res.error || "Could not unlock app.",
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

  const handleRemovePress = (app: TrackedApp) => {
    promptRemoveApp(app);
  };

  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDF1F4" : "#172027";
  const secondaryIconColor = isDark ? "#B1BDC6" : "#53616C";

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
    return new Date().toLocaleDateString("en-US", options);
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

  const getDynamicTonalShade = (index: number, isLockedApp: boolean, isDarkTheme: boolean): string => {
    if (isLockedApp) {
      return isDarkTheme ? "#F0ADB3" : "#A33D45";
    }
    // Restrained quiet teal and neutral slate progression
    const rampLight = [
      "#2F6F68", // Rank 1: Primary Teal Accent
      "#3E7D76", // Rank 2
      "#518E87", // Rank 3
      "#6BA39C", // Rank 4
      "#8DBFB7", // Rank 5
      "#ADCBC5", // Rank 6
      "#DCE2E7", // Rank 7: Remainder Neutral Slate
    ];
    const rampDark = [
      "#91C8BE", // Rank 1: Soft Luminous Teal
      "#7BB8AD", // Rank 2
      "#67A89D", // Rank 3
      "#53988D", // Rank 4
      "#42857B", // Rank 5
      "#356F66", // Rank 6
      "#35424B", // Rank 7: Remainder Dark Slate
    ];
    const ramp = isDarkTheme ? rampDark : rampLight;
    return ramp[index] ?? ramp[6];
  };

  const sortedApps = [...chartApps].filter((a) => a.usedTodayMs > 0).sort((a, b) => b.usedTodayMs - a.usedTodayMs);

  const rawSegments = sortedApps.map((app) => {
    const fraction = totalUsedTodayMs > 0 ? app.usedTodayMs / totalUsedTodayMs : 0;
    return {
      app,
      fraction,
      targetDash: Math.max(4, fraction * circleCircumference),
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
    const shadeColor = getDynamicTonalShade(index, item.app.isLocked, isDark);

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
    <View className="flex-1 bg-[#F7F8FA] dark:bg-[#121619]">
      <NavigationHeader title="Blackout" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        className="px-5 pt-4 flex-1"
      >
        {/* Date & Subtitle Header */}
        <View className="flex-row items-baseline justify-between mb-4">
          <View>
            <Text className="font-body-semibold text-[26px] text-[#172027] dark:text-[#EDF1F4] tracking-tight">
              Today
            </Text>
            <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
              {getTodayFormatted()}
            </Text>
          </View>
        </View>

        {/* Permission Notice if missing */}
        {isInitialized &&
          (!permissions.usageStats ||
            !permissions.overlay ||
            !permissions.accessibility ||
            !permissions.deviceAdmin) && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setCurrentScreen("permissions")}
              className="border border-[#A33D45]/30 dark:border-[#F0ADB3]/30 bg-[#FCECEE] dark:bg-[#3D2024] p-3.5 mb-5 rounded-[12px] flex-col"
            >
              <View className="flex-row items-center gap-2 mb-1">
                <ShieldAlert size={18} color={isDark ? "#F0ADB3" : "#A33D45"} strokeWidth={2} />
                <Text className="font-body-semibold text-[14px] text-[#A33D45] dark:text-[#F0ADB3] flex-1">
                  Permissions required
                </Text>
              </View>
              <Text className="font-body text-[13px] text-[#A33D45]/90 dark:text-[#F0ADB3]/90 leading-relaxed">
                Tap to grant necessary permissions so Blackout can track and enforce daily limits.
              </Text>
            </TouchableOpacity>
          )}

        {/* Focus Session Trigger / Active Banner */}
        {focusSession?.active && focusRemainingSeconds > 0 ? (
          <Card className="p-4 mb-5 border-[#91C8BE]/40 dark:border-[#91C8BE]/30 bg-[#E3EFEC]/60 dark:bg-[#213C37]/50 rounded-[12px]">
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center gap-2">
                <View className="w-2.5 h-2.5 rounded-full bg-[#2F6F68] dark:bg-[#91C8BE]" />
                <Text className="font-body-semibold text-[13px] text-[#244F49] dark:text-[#C4E8DF]">
                  Focus session active
                </Text>
              </View>
              <Text className="font-mono-bold text-[16px] text-[#244F49] dark:text-[#C4E8DF]">
                {formatSeconds(focusRemainingSeconds)}
              </Text>
            </View>
            <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6] leading-relaxed">
              Quiet focus engaged. Non-essential apps remain locked until the timer ends.
            </Text>
          </Card>
        ) : (
          <Card className="p-4 mb-5 border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2">
                <Zap size={16} color={isDark ? "#91C8BE" : "#2F6F68"} strokeWidth={2} />
                <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
                  Quick focus session
                </Text>
              </View>
              <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
                Lock non-essentials
              </Text>
            </View>
            <View className="flex-row gap-2.5">
              {[
                { label: "25 min", mins: 25 },
                { label: "45 min", mins: 45 },
                { label: "60 min", mins: 60 },
              ].map((preset) => (
                <TouchableOpacity
                  key={preset.label}
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.tick();
                    startFocusSession(preset.mins);
                  }}
                  className="flex-1 py-2.5 border border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#20282E] rounded-[10px] items-center justify-center active:bg-[#EEF1F4] dark:active:bg-[#242C32]"
                >
                  <Text className="font-body-semibold text-[13px] text-[#172027] dark:text-[#EDF1F4]">
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </Card>
        )}

        {/* Circular Usage Metric & Chart */}
        <Card className="p-5 mb-5 items-center justify-center flex-col bg-white dark:bg-[#1B2126] border-[#DCE2E7] dark:border-[#35424B] rounded-[12px]">
          <View className="w-full flex-row items-center justify-between mb-4">
            <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
              Screen time
            </Text>
            {activeFocusApp ? (
              <TouchableOpacity
                onPress={() => setSelectedAppPackage(null)}
                className="px-2 py-0.5 rounded-[6px] bg-[#EEF1F4] dark:bg-[#20282E]"
              >
                <Text className="font-body text-[11px] text-[#53616C] dark:text-[#B1BDC6]">
                  Show total
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Circular SVG Chart */}
          <Animated.View
            style={{
              opacity: ringAnim,
              transform: [{ scale: ringAnim }],
            }}
            className="relative w-48 h-48 items-center justify-center mb-3"
          >
            <Svg width={192} height={192} viewBox="0 0 160 160">
              <Circle
                cx="80"
                cy="80"
                r="65"
                stroke={isDark ? "#242C32" : "#EEF1F4"}
                strokeWidth="11"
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
                      strokeWidth={isSelected ? "14" : "11"}
                      fill="none"
                      strokeDasharray={`${seg.strokeDash} ${Math.max(0, circleCircumference - seg.strokeDash)}`}
                      strokeLinecap="round"
                      transform={`rotate(${seg.startAngle} 80 80)`}
                    />
                  );
                })
              ) : (
                <Circle
                  cx="80"
                  cy="80"
                  r="65"
                  stroke={isDark ? "#91C8BE" : "#2F6F68"}
                  strokeWidth="11"
                  fill="none"
                  strokeDasharray="408.4"
                  strokeLinecap="round"
                  transform="rotate(-90 80 80)"
                />
              )}
            </Svg>

            <View className="absolute items-center justify-center pointer-events-none px-3 text-center">
              <Text numberOfLines={1} className="font-mono-bold text-[28px] text-[#172027] dark:text-[#EDF1F4] tracking-tight">
                {activeFocusApp ? formatMs(activeFocusApp.usedTodayMs) : formatMs(totalUsedTodayMs)}
              </Text>
              <Text numberOfLines={1} className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5 max-w-[120px] text-center">
                {activeFocusApp ? activeFocusApp.appName : "Total today"}
              </Text>
            </View>
          </Animated.View>

          {/* App Usage Segment Breakdown */}
          {appSegments.length > 0 && (
            <View className="w-full flex-col gap-1 pt-3 border-t border-[#DCE2E7] dark:border-[#35424B]">
              <Text className="text-[12px] font-body text-[#53616C] dark:text-[#B1BDC6] mb-1.5">
                Top apps today
              </Text>
              {appSegments.slice(0, 6).map((seg) => {
                const percentOfTotal = totalUsedTodayMs > 0
                  ? Math.round((seg.usedTodayMs / totalUsedTodayMs) * 100)
                  : 0;
                const isSelected = selectedAppPackage === seg.packageName;

                return (
                  <TouchableOpacity
                    key={seg.packageName}
                    activeOpacity={0.7}
                    onPress={() => setSelectedAppPackage(isSelected ? null : seg.packageName)}
                    className={`flex-row justify-between items-center py-2 px-2.5 rounded-[8px] ${
                      isSelected
                        ? "bg-[#E3EFEC] dark:bg-[#213C37]"
                        : "bg-transparent active:bg-[#EEF1F4] dark:active:bg-[#20282E]"
                    }`}
                  >
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                      <View style={{ backgroundColor: seg.shadeColor }} className="w-2.5 h-2.5 rounded-full shrink-0" />
                      <Text numberOfLines={1} className="font-body text-[13px] text-[#172027] dark:text-[#EDF1F4] flex-1">
                        {seg.appName}
                      </Text>
                    </View>

                    <Text numberOfLines={1} className="font-mono text-[12px] text-[#53616C] dark:text-[#B1BDC6] shrink-0">
                      {formatMs(seg.usedTodayMs)} ({percentOfTotal}%)
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </Card>

        {/* Streak Milestone Badge */}
        {milestone && (
          <View className="mb-5 p-3.5 border border-[#91C8BE]/30 dark:border-[#91C8BE]/20 bg-[#E3EFEC] dark:bg-[#213C37] rounded-[12px] flex-row items-center gap-3">
            <View className="w-9 h-9 rounded-full bg-[#2F6F68] dark:bg-[#91C8BE] items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#102A26" : "#FFFFFF"} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-[13px] text-[#244F49] dark:text-[#C4E8DF]">
                {milestone.milestone}-day milestone achieved
              </Text>
              <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
                {milestone.label} • {milestone.subtext}
              </Text>
            </View>
          </View>
        )}

        {/* Discipline Insight Card */}
        {dailyMotivation && (
          <Card className="p-4 mb-5 border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
            <View className="flex-row items-center justify-between mb-1.5">
              <Text className="font-body-semibold text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
                Insight • {dailyMotivation.category}
              </Text>
              {dailyMotivation.deltaText ? (
                <View className="px-2 py-0.5 rounded-[6px] bg-[#E3EFEC] dark:bg-[#213C37]">
                  <Text className="font-body-semibold text-[11px] text-[#244F49] dark:text-[#C4E8DF]">
                    {dailyMotivation.deltaText}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4] mb-1">
              {dailyMotivation.headline}
            </Text>
            <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6] leading-relaxed">
              {dailyMotivation.message}
            </Text>
          </Card>
        )}

        {/* Tracked Apps List Section */}
        <View className="mb-2">
          <View className="flex-row items-center justify-between mb-3 px-0.5">
            <Text className="font-body-semibold text-[15px] text-[#172027] dark:text-[#EDF1F4]">
              Monitored apps
            </Text>
            <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
              {trackedApps.length} {trackedApps.length === 1 ? "app" : "apps"}
            </Text>
          </View>

          {trackedApps.length === 0 ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setCurrentScreen("add_app")}
              className="w-full"
            >
              <Card className="py-10 items-center justify-center text-center border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
                <View className="w-12 h-12 rounded-full border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center mb-3 bg-[#EEF1F4] dark:bg-[#20282E]">
                  <Plus size={20} color={iconColor} strokeWidth={2} />
                </View>
                <Text className="font-body-semibold text-[16px] text-[#172027] dark:text-[#EDF1F4] mb-1">
                  No app limits active
                </Text>
                <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6] text-center max-w-[260px] leading-relaxed">
                  Choose apps from your device and set daily allowances to protect your focus.
                </Text>
              </Card>
            </TouchableOpacity>
          ) : (
            <View className="flex-col gap-3">
              {trackedApps.map((app) => {
                const percent = app.dailyLimitMs > 0
                  ? Math.min(100, Math.max(0, Math.round((app.usedTodayMs / app.dailyLimitMs) * 100)))
                  : 0;

                return (
                  <Card
                    key={app.packageName}
                    variant={app.isLocked ? "locked" : "default"}
                    className="flex-col gap-3 p-4 rounded-[12px]"
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-3 flex-1 pr-2">
                        <View className="relative">
                          {app.iconUri ? (
                            <Image
                              source={{ uri: app.iconUri }}
                              className="w-10 h-10 rounded-[8px]"
                              resizeMode="contain"
                            />
                          ) : app.iconBase64 ? (
                            <Image
                              source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                              className="w-10 h-10 rounded-[8px]"
                              resizeMode="contain"
                            />
                          ) : (
                            <View className="w-10 h-10 rounded-[8px] bg-[#EEF1F4] dark:bg-[#20282E] border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center">
                              <Text className="font-body-semibold text-[16px] text-[#172027] dark:text-[#EDF1F4]">
                                {app.appName.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                          )}
                        </View>
                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className="font-body-semibold text-[15px] text-[#172027] dark:text-[#EDF1F4]"
                          >
                            {app.appName}
                          </Text>
                          <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
                            {formatMs(app.usedTodayMs)} of {formatMs(app.dailyLimitMs)}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-2 shrink-0">
                        <StatusPill isLocked={app.isLocked} />
                        {!app.isLocked && (
                          <View className="flex-row items-center gap-1">
                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => openEditAllowance(app)}
                              accessibilityLabel={`Adjust limit for ${app.appName}`}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              className="w-9 h-9 rounded-[8px] border border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#20282E] active:bg-[#EEF1F4] dark:active:bg-[#242C32] items-center justify-center"
                            >
                              <Sliders size={15} color={secondaryIconColor} strokeWidth={1.75} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => handleRemovePress(app)}
                              accessibilityLabel={`Remove ${app.appName}`}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              className="w-9 h-9 rounded-[8px] border border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#20282E] active:bg-[#EEF1F4] dark:active:bg-[#242C32] items-center justify-center"
                            >
                              <Trash2 size={15} color={secondaryIconColor} strokeWidth={1.75} />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>

                    <View className="flex-col gap-1.5 w-full">
                      <ProgressBar progressPercent={percent} isLocked={app.isLocked} />

                      {app.isLocked ? (
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => handleUnlockPress(app)}
                          className="mt-1 py-2 px-3 border border-[#A33D45]/30 dark:border-[#F0ADB3]/30 bg-[#FCECEE] dark:bg-[#3D2024] rounded-[8px] flex-row items-center justify-center gap-2"
                        >
                          <Lock size={14} color={isDark ? "#F0ADB3" : "#A33D45"} strokeWidth={1.75} />
                          <Text className="font-body-semibold text-[12px] text-[#A33D45] dark:text-[#F0ADB3]">
                            {Date.now() < (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp())
                              ? "Locked until midnight"
                              : "Unlock application"}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Edit Allowance Modal */}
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
                <View className="w-full max-w-[360px] border border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] p-6 flex-col gap-4 rounded-[16px] shadow-lg">
                  <View className="flex-row justify-between items-start">
                    <View className="flex-1 pr-2">
                      <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6]">
                        Adjust daily allowance
                      </Text>
                      <Text numberOfLines={1} className="font-body-semibold text-[18px] text-[#172027] dark:text-[#EDF1F4] mt-0.5">
                        {editingApp.appName}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        setEditingApp(null);
                      }}
                      className="w-8 h-8 rounded-full border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center"
                    >
                      <Text className="font-body text-[14px] text-[#53616C] dark:text-[#B1BDC6]">✕</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Quick Presets */}
                  <View className="flex-col gap-1.5">
                    <Text className="text-[12px] font-body text-[#53616C] dark:text-[#B1BDC6]">
                      Quick presets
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
                            className={`flex-1 py-2 rounded-[8px] border items-center justify-center ${
                              isCurrent
                                ? "border-[#2F6F68] dark:border-[#91C8BE] bg-[#E3EFEC] dark:bg-[#213C37]"
                                : "border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#20282E]"
                            }`}
                          >
                            <Text
                              className={`font-body-semibold text-[13px] ${
                                isCurrent
                                  ? "text-[#244F49] dark:text-[#C4E8DF]"
                                  : "text-[#172027] dark:text-[#EDF1F4]"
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
                    <Text className="text-[12px] font-body text-[#53616C] dark:text-[#B1BDC6]">
                      Schedule
                    </Text>
                    <View className="flex-row border border-[#DCE2E7] dark:border-[#35424B] rounded-[10px] overflow-hidden bg-[#F7F8FA] dark:bg-[#20282E] p-1 gap-1">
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
                            className={`flex-1 py-1.5 rounded-[8px] items-center justify-center ${
                              isSchedSelected
                                ? "bg-white dark:bg-[#1B2126] shadow-sm"
                                : "bg-transparent"
                            }`}
                          >
                            <Text
                              className={`text-[12px] ${
                                isSchedSelected
                                  ? "font-body-semibold text-[#172027] dark:text-[#EDF1F4]"
                                  : "font-body text-[#53616C] dark:text-[#B1BDC6]"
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
                  <View className="flex-row items-center justify-center gap-4 py-3 px-3 border border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#20282E] rounded-[10px]">
                    {/* Hours */}
                    <View className="flex-col items-center flex-1">
                      <Text className="text-[11px] font-body text-[#53616C] dark:text-[#B1BDC6] mb-1.5">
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
                          className="w-10 h-10 border border-[#DCE2E7] dark:border-[#35424B] rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126]"
                        >
                          <Text className="font-body text-[18px] text-[#172027] dark:text-[#EDF1F4]">−</Text>
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: hoursBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text className="font-mono-bold text-[18px] text-[#172027] dark:text-[#EDF1F4] text-center">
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
                          className="w-10 h-10 border border-[#DCE2E7] dark:border-[#35424B] rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126]"
                        >
                          <Text className="font-body text-[18px] text-[#172027] dark:text-[#EDF1F4]">+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text className="font-mono text-[18px] text-[#53616C] dark:text-[#B1BDC6] self-center">:</Text>

                    {/* Minutes */}
                    <View className="flex-col items-center flex-1">
                      <Text className="text-[11px] font-body text-[#53616C] dark:text-[#B1BDC6] mb-1.5">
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
                          className="w-10 h-10 border border-[#DCE2E7] dark:border-[#35424B] rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126]"
                        >
                          <Text className="font-body text-[18px] text-[#172027] dark:text-[#EDF1F4]">−</Text>
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: minutesBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text className="font-mono-bold text-[18px] text-[#172027] dark:text-[#EDF1F4] text-center">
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
                          className="w-10 h-10 border border-[#DCE2E7] dark:border-[#35424B] rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126]"
                        >
                          <Text className="font-body text-[18px] text-[#172027] dark:text-[#EDF1F4]">+</Text>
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

      {/* Floating Action Button (FAB) */}
      <TouchableWithoutFeedback
        onPressIn={() => {
          Animated.timing(fabScaleAnim, {
            toValue: 0.94,
            duration: 90,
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
          accessibilityRole="button"
          accessibilityLabel="Add new app limit"
          className="absolute bottom-[80px] right-5 w-14 h-14 bg-[#2F6F68] dark:bg-[#91C8BE] rounded-full items-center justify-center shadow-lg"
        >
          <Plus size={26} color={isDark ? "#102A26" : "#FFFFFF"} strokeWidth={2.2} />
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
