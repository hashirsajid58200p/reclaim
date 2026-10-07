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
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { ProgressBar } from "../components/ui/ProgressBar";
import { StatusPill } from "../components/ui/StatusPill";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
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
  const iconColor = isDark ? "#EDF2F8" : "#17212F";
  const secondaryIconColor = isDark ? "#B3BECE" : "#526174";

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

  const handleRemovePress = (app: TrackedApp) => {
    promptRemoveApp(app);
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

  return (
    <View className="flex-1 bg-[#F5F7FA] dark:bg-[#11151B]">
      {/* Header with compact title & supporting text */}
      <NavigationHeader
        title="Blackout"
        subtitle="Make room for what matters."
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
              className="border border-[#A43C46]/30 dark:border-[#F0A6AF]/30 bg-[#FBECEE] dark:bg-[#3C252D] p-3.5 mb-5 rounded-[12px] flex-col"
            >
              <View className="flex-row items-center gap-2 mb-1">
                <ShieldAlert size={18} color={isDark ? "#F0A6AF" : "#A43C46"} strokeWidth={2} />
                <Text className="font-body-semibold text-[14px] text-[#A43C46] dark:text-[#F0A6AF] flex-1">
                  Permissions required
                </Text>
              </View>
              <Text className="font-body text-[13px] text-[#A43C46]/90 dark:text-[#F0A6AF]/90 leading-relaxed">
                Tap to grant necessary permissions so Blackout can track and enforce daily limits.
              </Text>
            </TouchableOpacity>
          )}

        {/* TODAY'S USAGE: Flat prominent summary without large decorative ring */}
        <View className="py-2 mb-6">
          <Text className="font-body text-[14px] text-[#526174] dark:text-[#B3BECE]">
            Today's screen time
          </Text>
          <Text className="font-body-medium text-[44px] leading-[52px] text-[#17212F] dark:text-[#EDF2F8] tracking-tight mt-1">
            {formatMs(totalUsedTodayMs)}
          </Text>

          {/* Subordinate delta/comparison sentence */}
          {dailyMotivation?.deltaText ? (
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-1.5">
              {dailyMotivation.deltaText} • {dailyMotivation.headline}
            </Text>
          ) : (
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-1.5">
              Across installed applications today
            </Text>
          )}
        </View>

        {/* FOCUS SESSION CARD */}
        <Card className="p-4 mb-6 border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px]">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <Zap size={18} color={isDark ? "#A3BFE1" : "#385D86"} strokeWidth={2} />
              <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8]">
                Focus session
              </Text>
            </View>
            {focusSession?.active && (
              <View className="px-2.5 py-0.5 rounded-[6px] bg-[#E5EDF7] dark:bg-[#243A54]">
                <Text className="font-body-semibold text-[12px] text-[#27496F] dark:text-[#D7E7FC]">
                  Active
                </Text>
              </View>
            )}
          </View>

          {focusSession?.active && focusRemainingSeconds > 0 ? (
            <View className="mt-1">
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mb-2 leading-relaxed">
                Quiet focus engaged. Non-essential apps remain locked until the timer ends.
              </Text>
              <View className="flex-row items-baseline gap-2 py-2">
                <Text className="font-mono-bold text-[32px] text-[#385D86] dark:text-[#A3BFE1]">
                  {formatSeconds(focusRemainingSeconds)}
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE]">
                  remaining
                </Text>
              </View>
            </View>
          ) : (
            <View className="mt-1">
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mb-3 leading-relaxed">
                Silence distractions and lock non-essential apps for a set period.
              </Text>

              {/* Segmented duration choices */}
              <View className="flex-row border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936] rounded-[12px] p-1 gap-1 mb-3.5">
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
                      className={`flex-1 py-2 items-center justify-center rounded-[10px] ${
                        isSelected
                          ? "bg-white dark:bg-[#1A2029] shadow-sm"
                          : "bg-transparent"
                      }`}
                    >
                      <Text
                        className={`text-[13px] ${
                          isSelected
                            ? "font-body-semibold text-[#17212F] dark:text-[#EDF2F8]"
                            : "font-body text-[#526174] dark:text-[#B3BECE]"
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
          <View className="mb-6 p-3.5 border border-[#385D86]/20 dark:border-[#A3BFE1]/20 bg-[#E5EDF7]/70 dark:bg-[#243A54]/50 rounded-[12px] flex-row items-center gap-3">
            <View className="w-9 h-9 rounded-[10px] bg-[#385D86] dark:bg-[#A3BFE1] items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#14283F" : "#FFFFFF"} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-[13px] text-[#27496F] dark:text-[#D7E7FC]">
                {milestone.milestone}-day milestone reached
              </Text>
              <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
                {milestone.label} • {milestone.subtext}
              </Text>
            </View>
          </View>
        )}

        {/* APP LIMITS SECTION */}
        <View className="mb-4">
          <View className="flex-row items-center justify-between mb-3 px-0.5">
            <Text className="font-body-semibold text-[18px] text-[#17212F] dark:text-[#EDF2F8]">
              App limits
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
                setCurrentScreen("add_app");
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="py-1 px-2.5 rounded-[8px] bg-[#E5EDF7] dark:bg-[#243A54]"
            >
              <Text className="font-body-semibold text-[13px] text-[#385D86] dark:text-[#A3BFE1]">
                Add app
              </Text>
            </TouchableOpacity>
          </View>

          {/* EMPTY STATE */}
          {trackedApps.length === 0 ? (
            <View className="py-10 px-4 items-center justify-center border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px] text-center">
              <View className="w-12 h-12 rounded-[12px] bg-[#E5EDF7] dark:bg-[#243A54] items-center justify-center mb-3">
                <Layers size={22} color={isDark ? "#A3BFE1" : "#385D86"} strokeWidth={1.8} />
              </View>
              <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] mb-1">
                Choose your first app limit
              </Text>
              <Text className="font-body text-[14px] text-[#526174] dark:text-[#B3BECE] text-center max-w-[260px] leading-relaxed mb-4">
                Select an app from your device and set a daily allowance to protect your attention.
              </Text>
              <Button
                label="Add app"
                variant="primary"
                onPress={() => setCurrentScreen("add_app")}
                fullWidth={false}
              />
            </View>
          ) : (
            /* Clean Flat App Rows (Not one raised card per app) */
            <View className="border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px] overflow-hidden">
              {trackedApps.map((app, index) => {
                const percent =
                  app.dailyLimitMs > 0
                    ? Math.min(100, Math.max(0, Math.round((app.usedTodayMs / app.dailyLimitMs) * 100)))
                    : 0;
                const isLast = index === trackedApps.length - 1;

                return (
                  <View
                    key={app.packageName}
                    className={`p-4 flex-col gap-2.5 ${
                      !isLast ? "border-b border-[#DFE5ED] dark:border-[#303C4D]" : ""
                    }`}
                  >
                    {/* Top Row: App Icon + Name + Used/Limit + Right Status */}
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-3 flex-1 pr-2">
                        {app.iconUri ? (
                          <Image
                            source={{ uri: app.iconUri }}
                            className="w-10 h-10 rounded-[10px]"
                            resizeMode="contain"
                          />
                        ) : app.iconBase64 ? (
                          <Image
                            source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                            className="w-10 h-10 rounded-[10px]"
                            resizeMode="contain"
                          />
                        ) : (
                          <View className="w-10 h-10 rounded-[10px] bg-[#EAF0F6] dark:bg-[#202936] items-center justify-center">
                            <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8]">
                              {app.appName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className="font-body-medium text-[16px] text-[#17212F] dark:text-[#EDF2F8]"
                          >
                            {app.appName}
                          </Text>
                          <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
                            {app.isLocked
                              ? "Daily limit reached"
                              : `${formatMs(app.usedTodayMs)} used · ${formatMs(app.dailyLimitMs)} daily limit`}
                          </Text>
                        </View>
                      </View>

                      {/* Right: Remaining time or Locked status */}
                      <View className="items-end shrink-0 pl-1">
                        {app.isLocked ? (
                          <StatusPill isLocked={true} label="Locked" />
                        ) : (
                          <Text className="font-body-semibold text-[13px] text-[#385D86] dark:text-[#A3BFE1]">
                            {formatRemaining(app.dailyLimitMs, app.usedTodayMs)}
                          </Text>
                        )}
                      </View>
                    </View>

                    {/* Progress track */}
                    <ProgressBar progressPercent={percent} isLocked={app.isLocked} />

                    {/* Row footer actions */}
                    <View className="flex-row items-center justify-end gap-2 pt-0.5">
                      {app.isLocked ? (
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => handleUnlockPress(app)}
                          className="py-1 px-2.5 rounded-[8px] bg-[#F5F7FA] dark:bg-[#202936] border border-[#DFE5ED] dark:border-[#303C4D] flex-row items-center gap-1.5"
                        >
                          <Lock size={12} color={secondaryIconColor} strokeWidth={1.8} />
                          <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                            Lock details
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => openEditAllowance(app)}
                            accessibilityLabel={`Adjust limit for ${app.appName}`}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="py-1 px-2.5 rounded-[8px] bg-[#F5F7FA] dark:bg-[#202936] border border-[#DFE5ED] dark:border-[#303C4D] flex-row items-center gap-1"
                          >
                            <Sliders size={13} color={secondaryIconColor} strokeWidth={1.8} />
                            <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                              Adjust
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => handleRemovePress(app)}
                            accessibilityLabel={`Remove ${app.appName}`}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="py-1 px-2.5 rounded-[8px] bg-[#F5F7FA] dark:bg-[#202936] border border-[#DFE5ED] dark:border-[#303C4D] flex-row items-center gap-1"
                          >
                            <Trash2 size={13} color={secondaryIconColor} strokeWidth={1.8} />
                            <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                              Remove
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* OPTIONAL INSIGHT: One quiet sentence or compact inline block */}
        {dailyMotivation?.message ? (
          <View className="mt-2 mb-6 p-3.5 bg-[#EAF0F6] dark:bg-[#202936] rounded-[12px] border border-[#DFE5ED] dark:border-[#303C4D]">
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
              {dailyMotivation.message}
            </Text>
          </View>
        ) : null}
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
                <View className="w-full max-w-[360px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] p-6 flex-col gap-4 rounded-[20px] shadow-lg">
                  <View className="flex-row justify-between items-start">
                    <View className="flex-1 pr-2">
                      <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE]">
                        Adjust daily allowance
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="font-body-semibold text-[18px] text-[#17212F] dark:text-[#EDF2F8] mt-0.5"
                      >
                        {editingApp.appName}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        setEditingApp(null);
                      }}
                      className="w-8 h-8 rounded-full border border-[#DFE5ED] dark:border-[#303C4D] items-center justify-center"
                    >
                      <Text className="font-body text-[14px] text-[#526174] dark:text-[#B3BECE]">✕</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Quick Presets */}
                  <View className="flex-col gap-1.5">
                    <Text className="text-[12px] font-body text-[#526174] dark:text-[#B3BECE]">
                      Presets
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
                            className={`flex-1 py-2 rounded-[10px] border items-center justify-center ${
                              isCurrent
                                ? "border-[#385D86] dark:border-[#A3BFE1] bg-[#E5EDF7] dark:bg-[#243A54]"
                                : "border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936]"
                            }`}
                          >
                            <Text
                              className={`font-body-semibold text-[13px] ${
                                isCurrent
                                  ? "text-[#27496F] dark:text-[#D7E7FC]"
                                  : "text-[#17212F] dark:text-[#EDF2F8]"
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
                    <Text className="text-[12px] font-body text-[#526174] dark:text-[#B3BECE]">
                      Schedule
                    </Text>
                    <View className="flex-row border border-[#DFE5ED] dark:border-[#303C4D] rounded-[12px] overflow-hidden bg-[#F5F7FA] dark:bg-[#202936] p-1 gap-1">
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
                            className={`flex-1 py-1.5 rounded-[10px] items-center justify-center ${
                              isSchedSelected
                                ? "bg-white dark:bg-[#1A2029] shadow-sm"
                                : "bg-transparent"
                            }`}
                          >
                            <Text
                              className={`text-[12px] ${
                                isSchedSelected
                                  ? "font-body-semibold text-[#17212F] dark:text-[#EDF2F8]"
                                  : "font-body text-[#526174] dark:text-[#B3BECE]"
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
                  <View className="flex-row items-center justify-center gap-4 py-3 px-3 border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936] rounded-[12px]">
                    {/* Hours */}
                    <View className="flex-col items-center flex-1">
                      <Text className="text-[11px] font-body text-[#526174] dark:text-[#B3BECE] mb-1.5">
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
                          className="w-10 h-10 border border-[#DFE5ED] dark:border-[#303C4D] rounded-[10px] items-center justify-center bg-white dark:bg-[#1A2029]"
                        >
                          <Text className="font-body text-[18px] text-[#17212F] dark:text-[#EDF2F8]">−</Text>
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: hoursBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text className="font-mono-bold text-[18px] text-[#17212F] dark:text-[#EDF2F8] text-center">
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
                          className="w-10 h-10 border border-[#DFE5ED] dark:border-[#303C4D] rounded-[10px] items-center justify-center bg-white dark:bg-[#1A2029]"
                        >
                          <Text className="font-body text-[18px] text-[#17212F] dark:text-[#EDF2F8]">+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text className="font-mono text-[18px] text-[#526174] dark:text-[#B3BECE] self-center">:</Text>

                    {/* Minutes */}
                    <View className="flex-col items-center flex-1">
                      <Text className="text-[11px] font-body text-[#526174] dark:text-[#B3BECE] mb-1.5">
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
                          className="w-10 h-10 border border-[#DFE5ED] dark:border-[#303C4D] rounded-[10px] items-center justify-center bg-white dark:bg-[#1A2029]"
                        >
                          <Text className="font-body text-[18px] text-[#17212F] dark:text-[#EDF2F8]">−</Text>
                        </TouchableOpacity>
                        <Animated.View
                          style={{ transform: [{ scale: minutesBumpAnim }] }}
                          className="w-10 h-10 items-center justify-center"
                        >
                          <Text className="font-mono-bold text-[18px] text-[#17212F] dark:text-[#EDF2F8] text-center">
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
                          className="w-10 h-10 border border-[#DFE5ED] dark:border-[#303C4D] rounded-[10px] items-center justify-center bg-white dark:bg-[#1A2029]"
                        >
                          <Text className="font-body text-[18px] text-[#17212F] dark:text-[#EDF2F8]">+</Text>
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
        style={{ elevation: 25, zIndex: 60 }}
        className="absolute bottom-[80px] right-5 w-14 h-14 bg-[#385D86] dark:bg-[#A3BFE1] rounded-[16px] items-center justify-center shadow-md"
      >
        <Plus size={24} color={isDark ? "#14283F" : "#FFFFFF"} strokeWidth={2.2} />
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
