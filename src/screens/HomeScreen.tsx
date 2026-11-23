import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  Platform,
  StatusBar,
  AppState,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AppIcon } from "../components/ui/AppIcon";
import { Modal } from "../components/ui/Modal";
import { AllowanceEditorModal, AllowanceScheduleType } from "../components/ui/AllowanceEditorModal";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { UserAvatar } from "../components/ui/UserAvatar";
import { OrbitalUsageChart } from "../components/OrbitalUsageChart";
import { ADD_LIMIT_HERO_ASSETS } from "../constants/profileAssets";
import { sortCopy } from "../utils/sort";
import {
  BookOpen,
  Briefcase,
  Coffee,
  Plus,
  Lock,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Target,
  LucideIcon,
} from "lucide-react-native";
import { TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import { getEffectiveDailyLimitMs, isScheduleActiveToday } from "../services/storage";
import {
  GreetingPeriod,
  HOME_CAT_ASSETS,
  getGreetingMeta,
} from "../constants/profileAssets";

interface FocusPreset {
  id: "work" | "study" | "me";
  label: string;
  durationMinutes: number;
  durationLabel: string;
  icon: LucideIcon;
}

const FOCUS_PRESETS: FocusPreset[] = [
  { id: "work", label: "Work Time", durationMinutes: 60, durationLabel: "1 hr", icon: Briefcase },
  { id: "study", label: "Deep Study", durationMinutes: 30, durationLabel: "30 min", icon: BookOpen },
  { id: "me", label: "Me Time", durationMinutes: 15, durationLabel: "15 min", icon: Coffee },
];

const CAT_ASPECT_RATIOS: Record<GreetingPeriod, number> = {
  morning: 672 / 960,
  afternoon: 809 / 960,
  evening: 733 / 960,
  night: 765 / 960,
};

const MAX_COLLAPSED_LIMITS = 3;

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

/**
 * Main Home Hub featuring a personalized greeting + lounging cat hero,
 * centered OrbitalUsageChart, bounded Daily App Limits, Focus Session launcher, and floating + FAB.
 */
export const HomeScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const {
    trackedApps,
    settings,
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
    stopFocusSession,
    refreshFocusSession,
  } = useApp();

  const [editingApp, setEditingApp] = useState<TrackedApp | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(30);
  const [editScheduleType, setEditScheduleType] = useState<AllowanceScheduleType>("everyday");
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);
  const [selectedSliceKey, setSelectedSliceKey] = useState<string | null>(null);
  const [showAllLimits, setShowAllLimits] = useState(false);
  const [greetingMeta, setGreetingMeta] = useState(() => getGreetingMeta());

  const isDark = effectiveTheme === "dark";
  const didMountRefreshRef = useRef(false);

  useEffect(() => {
    const updateGreeting = () => {
      const next = getGreetingMeta();
      setGreetingMeta((prev) =>
        prev.period === next.period && prev.greeting === next.greeting ? prev : next
      );
    };
    updateGreeting();
    const interval = setInterval(updateGreeting, 60_000);
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        updateGreeting();
      }
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  // Open matte canvas with crisp hairline dividers matching the Screen 01–04 visual language.
  const screenBg = isDark ? "#1C1B1B" : "#FAF1EC";
  const surfaceBg = isDark ? "#252323" : "#FFFFFF";
  const dividerColor = isDark ? "#2E2B2A" : "#E8DDD6";
  const trackBg = isDark ? "#312E2D" : "#EAE0D9";
  const titleColor = isDark ? "#F5F3F0" : "#181715";
  const subtitleColor = isDark ? "#ACA6A0" : "#5F5955";
  const tertiaryColor = isDark ? "#7F7A74" : "#8A827C";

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

  const totalUsedTodayMs =
    todayTotalUsageMs > 0
      ? todayTotalUsageMs
      : todayDeviceUsage.reduce((acc, curr) => acc + curr.usedMs, 0);

  const validDeviceApps = useMemo(() => {
    return sortCopy(
      todayDeviceUsage.filter((u) => u.usedMs >= 60_000),
      (a, b) => b.usedMs - a.usedMs
    );
  }, [todayDeviceUsage]);

  useEffect(() => {
    if (!selectedSliceKey) return;
    const topApps = validDeviceApps.slice(0, 10);
    if (selectedSliceKey === "__other__") {
      const topAppsSum = topApps.reduce((sum, app) => sum + app.usedMs, 0);
      if (totalUsedTodayMs - topAppsSum < 60_000) {
        setSelectedSliceKey(null);
      }
      return;
    }
    if (!topApps.some((app) => app.packageName === selectedSliceKey)) {
      setSelectedSliceKey(null);
    }
  }, [validDeviceApps, selectedSliceKey, totalUsedTodayMs]);

  // Prioritize Locked / highest-ratio tracked apps so the Home view stays scannable.
  const prioritizedTrackedApps = useMemo(() => {
    return sortCopy(trackedApps, (a, b) => {
      const aLimit = getEffectiveDailyLimitMs(a.dailyLimitMs, a.weekendLimitMs) || 1;
      const bLimit = getEffectiveDailyLimitMs(b.dailyLimitMs, b.weekendLimitMs) || 1;
      const aLocked = a.isLocked || (isScheduleActiveToday(a.scheduleType) && (a.usedTodayMs || 0) >= aLimit);
      const bLocked = b.isLocked || (isScheduleActiveToday(b.scheduleType) && (b.usedTodayMs || 0) >= bLimit);
      if (aLocked !== bLocked) return aLocked ? -1 : 1;
      const aRatio = (a.usedTodayMs || 0) / aLimit;
      const bRatio = (b.usedTodayMs || 0) / bLimit;
      if (Math.abs(bRatio - aRatio) > 0.01) return bRatio - aRatio;
      return a.appName.localeCompare(b.appName);
    });
  }, [trackedApps]);

  const visibleLimits = showAllLimits
    ? prioritizedTrackedApps
    : prioritizedTrackedApps.slice(0, MAX_COLLAPSED_LIMITS);
  const hiddenLimitsCount = Math.max(0, prioritizedTrackedApps.length - MAX_COLLAPSED_LIMITS);

  const missingRequiredPermissions =
    isInitialized &&
    (!permissions.usageStats || !permissions.overlay || !permissions.accessibility);

  const topSafeAreaPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + 6;

  const maxContentWidth = Math.min(width, 520);
  const heroImgWidth = Math.min(Math.round((maxContentWidth - 40) * 0.46), 156);
  const heroImgHeight = Math.round(heroImgWidth * CAT_ASPECT_RATIOS[greetingMeta.period]);

  const trimmedUserName = settings.userName?.trim() || "";
  const accentInk = isDark ? tokens.accent : tokens.accentInk;
  const activeFocusPreset = FOCUS_PRESETS.find(
    (preset) => preset.durationMinutes === focusSession?.durationMinutes
  );

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: topSafeAreaPadding,
          paddingHorizontal: 20,
          paddingBottom: 144 + Math.max(insets.bottom, 12),
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxContentWidth }}>
          {/* Permission Required Banner */}
          {missingRequiredPermissions && (
            <SpringPressable
              haptic="tick"
              scaleTo={0.985}
              onPress={() => setCurrentScreen("permissions")}
              style={{
                borderColor: `${tokens.warning}44`,
                backgroundColor: tokens.warningContainer,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 14,
                borderRadius: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 }}>
                <ShieldAlert size={15} color={tokens.warning} strokeWidth={1.8} />
                <Text
                  style={{
                    flex: 1,
                    color: tokens.warning,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13,
                    lineHeight: 18,
                  }}
                >
                  Permissions required
                </Text>
              </View>
              <Text
                style={{
                  color: tokens.warning,
                  opacity: 0.9,
                  fontFamily: "Inter-Regular",
                  fontSize: 11.5,
                  lineHeight: 16,
                }}
              >
                Tap to grant permissions so Reclaim can track and enforce daily limits
              </Text>
            </SpringPressable>
          )}

          {usageError && (
            <InlineNotice
              message={usageError}
              onRetry={() => {
                refreshUsageStats();
              }}
            />
          )}

          {/* 1. Top-Left Profile Avatar + Time-of-Day Greeting + Cat Hero */}
          <View style={{ paddingTop: 0, paddingBottom: 6 }}>
            <SpringPressable
              haptic="tick"
              scaleTo={0.93}
              onPress={() => setCurrentScreen("profile")}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={{
                alignSelf: "flex-start",
                borderRadius: 22,
                marginBottom: 10,
              }}
            >
              <UserAvatar
                size={44}
                avatarId={settings.avatarId}
                userGender={settings.userGender}
                customAvatarUri={settings.customAvatarUri}
                colorTheme={colorTheme}
                isDark={isDark}
                tokens={tokens}
              />
            </SpringPressable>

            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              <View
                style={{
                  flex: 1,
                  paddingRight: 4,
                  paddingBottom: 2,
                  justifyContent: "flex-end",
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    color: accentInk,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                  }}
                >
                  {`${greetingMeta.greeting},`}
                </Text>

                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={{
                    color: titleColor,
                    fontFamily: "Inter-Bold",
                    fontSize: 28,
                    lineHeight: 34,
                    letterSpacing: -0.6,
                    marginTop: 2,
                    includeFontPadding: false,
                  }}
                >
                  {trimmedUserName || "Friend"}
                </Text>
              </View>

              <View style={{ alignItems: "flex-end", justifyContent: "flex-end" }}>
                <Image
                  source={HOME_CAT_ASSETS[greetingMeta.period][colorTheme]}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel={`${greetingMeta.accessibilityLabel} cat illustration`}
                  style={{
                    width: heroImgWidth,
                    height: heroImgHeight,
                  }}
                />
              </View>
            </View>
          </View>

          {/* 2. Centered Large Orbital Usage Chart (View Full Stats inside donut center) */}
          <View style={{ alignItems: "center", marginTop: 6, marginBottom: 12 }}>
            <OrbitalUsageChart
              totalMs={totalUsedTodayMs}
              apps={validDeviceApps}
              tokens={tokens}
              colorTheme={colorTheme}
              isDark={isDark}
              selectedKey={selectedSliceKey}
              onSelectApp={setSelectedSliceKey}
              onPressViewStats={() => setCurrentScreen("stats")}
            />
          </View>

          {/* 3. Focus Mode Card (3 Icon Presets + Active Stop Control) */}
          <View style={{ marginBottom: 16 }}>
            <View
              style={{
                backgroundColor: surfaceBg,
                borderColor: dividerColor,
                borderWidth: 1,
                borderRadius: 16,
                padding: 12,
              }}
            >
              {focusSession?.active && focusRemainingSeconds > 0 ? (
                <View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Target size={16} color={tokens.accent} strokeWidth={2} />
                    <Text
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        flexShrink: 1,
                        color: accentInk,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13.5,
                        lineHeight: 18,
                        includeFontPadding: false,
                      }}
                    >
                      {activeFocusPreset ? `${activeFocusPreset.label} · Active` : "Focus Mode · Active"}
                    </Text>
                  </View>

                  <Text
                    numberOfLines={1}
                    style={{
                      color: subtitleColor,
                      fontFamily: "Inter-Medium",
                      fontSize: 12,
                      lineHeight: 16,
                      marginTop: 2,
                      includeFontPadding: false,
                    }}
                  >
                    Non-essential apps locked
                  </Text>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 10,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7 }}>
                      <Text
                        style={{
                          color: tokens.accent,
                          fontFamily: "Inter-Bold",
                          fontSize: 28,
                          lineHeight: 32,
                          letterSpacing: -0.5,
                          fontVariant: ["tabular-nums"],
                          includeFontPadding: false,
                        }}
                      >
                        {formatSeconds(focusRemainingSeconds)}
                      </Text>
                      <Text
                        style={{
                          color: subtitleColor,
                          fontFamily: "Inter-Regular",
                          fontSize: 12,
                          lineHeight: 16,
                          includeFontPadding: false,
                        }}
                      >
                        remaining
                      </Text>
                    </View>

                    <SpringPressable
                      haptic="tick"
                      scaleTo={0.95}
                      onPress={() => {
                        void stopFocusSession();
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Stop focus mode"
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      style={{
                        backgroundColor: tokens.accentContainer,
                        borderWidth: 1,
                        borderColor: tokens.accent,
                        borderRadius: 12,
                        paddingHorizontal: 16,
                        height: 36,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: accentInk,
                          fontFamily: "Inter-SemiBold",
                          fontSize: 13,
                          lineHeight: 17,
                          includeFontPadding: false,
                        }}
                      >
                        Stop
                      </Text>
                    </SpringPressable>
                  </View>

                  <Text
                    style={{
                      color: tertiaryColor,
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
                      marginTop: 8,
                    }}
                  >
                    Apps unlock when focus ends · Daily limits stay locked until 12:00 AM
                  </Text>
                </View>
              ) : (
                <View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                    <Target size={17} color={tokens.accent} strokeWidth={2} />
                    <Text
                      style={{
                        color: titleColor,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 14.5,
                        lineHeight: 19,
                        includeFontPadding: false,
                      }}
                    >
                      Focus Mode
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: subtitleColor,
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 17,
                      marginTop: 3,
                    }}
                  >
                    Avoid distractions from your phone and keep your life in focus.
                  </Text>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "stretch",
                      marginTop: 10,
                    }}
                  >
                    {FOCUS_PRESETS.map((preset, index) => {
                      const IconComponent = preset.icon;
                      return (
                        <React.Fragment key={preset.id}>
                          {index > 0 && (
                            <View
                              style={{
                                width: 1,
                                backgroundColor: dividerColor,
                                marginVertical: 4,
                              }}
                            />
                          )}
                          <SpringPressable
                            haptic="stamp"
                            scaleTo={0.95}
                            onPress={() => {
                              void startFocusSession(preset.durationMinutes);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Start ${preset.label}, ${preset.durationMinutes} minutes`}
                            style={{
                              flex: 1,
                              alignItems: "center",
                              justifyContent: "center",
                              paddingVertical: 4,
                              paddingHorizontal: 6,
                              borderRadius: 12,
                            }}
                          >
                            <View
                              style={{
                                width: 48,
                                height: 48,
                                borderRadius: 14,
                                backgroundColor: accentInk,
                                alignItems: "center",
                                justifyContent: "center",
                                marginBottom: 6,
                              }}
                            >
                              <IconComponent
                                size={22}
                                color={tokens.accentContainer}
                                strokeWidth={1.9}
                              />
                            </View>
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.85}
                              style={{
                                color: titleColor,
                                fontFamily: "Inter-SemiBold",
                                fontSize: 12.5,
                                lineHeight: 16,
                                textAlign: "center",
                                includeFontPadding: false,
                              }}
                            >
                              {preset.label}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={{
                                color: subtitleColor,
                                fontFamily: "Inter-Medium",
                                fontSize: 11,
                                lineHeight: 14,
                                marginTop: 2,
                                fontVariant: ["tabular-nums"],
                                textAlign: "center",
                                includeFontPadding: false,
                              }}
                            >
                              {preset.durationLabel}
                            </Text>
                          </SpringPressable>
                        </React.Fragment>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* 4. Bounded Daily App Limits Card (Priority sorted, capped at 3 with expand toggle) */}
          <View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text
                  style={{
                    color: titleColor,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 14.5,
                    lineHeight: 19,
                  }}
                >
                  Daily App Limits
                </Text>
                {trackedApps.length > 0 && (
                  <Text
                    style={{
                      color: tertiaryColor,
                      fontFamily: "Inter-Medium",
                      fontSize: 12,
                      lineHeight: 16,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    ({trackedApps.length})
                  </Text>
                )}
              </View>

              <SpringPressable
                haptic="tick"
                scaleTo={0.95}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="Add daily app limit"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: surfaceBg,
                  borderWidth: 1,
                  borderColor: dividerColor,
                }}
              >
                <Plus size={13} color={accentInk} strokeWidth={2.2} />
                <Text
                  style={{
                    color: accentInk,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                  }}
                >
                  Add
                </Text>
              </SpringPressable>
            </View>

            {trackedApps.length === 0 ? (
              <SpringPressable
                haptic="tick"
                scaleTo={0.985}
                onPress={() => setCurrentScreen("add_app")}
                accessibilityRole="button"
                accessibilityLabel="No daily limits set, add an app limit"
                style={{
                  backgroundColor: surfaceBg,
                  borderColor: dividerColor,
                  borderWidth: 1,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: titleColor,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 14,
                      lineHeight: 19,
                    }}
                  >
                    No daily limits set
                  </Text>
                  <Text
                    style={{
                      color: subtitleColor,
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 17,
                      marginTop: 3,
                    }}
                  >
                    Set a daily time cap on distracting apps.
                  </Text>
                  <View
                    style={{
                      alignSelf: "flex-start",
                      marginTop: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 8,
                      backgroundColor: tokens.accent,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Plus size={13} color={tokens.onAccent} strokeWidth={2.4} />
                    <Text
                      style={{
                        color: tokens.onAccent,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12,
                        lineHeight: 16,
                        includeFontPadding: false,
                      }}
                    >
                      Set app limit
                    </Text>
                  </View>
                </View>

                <Image
                  source={ADD_LIMIT_HERO_ASSETS[colorTheme] || ADD_LIMIT_HERO_ASSETS.coral}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel="Cat setting an app timer limit"
                  style={{ width: 96, height: 72 }}
                />
              </SpringPressable>
            ) : (
              <View
                style={{
                  backgroundColor: surfaceBg,
                  borderColor: dividerColor,
                  borderWidth: 1,
                  borderRadius: 14,
                  overflow: "hidden",
                }}
              >
                {visibleLimits.map((app, index) => {
                  const used = app.usedTodayMs || 0;
                  const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs) || 1;
                  const scheduleActive = isScheduleActiveToday(app.scheduleType);
                  const progressPct = Math.min(100, (used / limit) * 100);
                  const isOver = app.isLocked || (scheduleActive && used >= limit);
                  const isLast = index === visibleLimits.length - 1 && hiddenLimitsCount === 0;

                  return (
                    <View key={app.packageName}>
                      <SpringPressable
                        haptic="none"
                        scaleTo={0.99}
                        onPress={() => openEditModal(app)}
                        accessibilityRole="button"
                        accessibilityLabel={`${app.appName}, ${formatMs(used)} of ${formatMs(limit)}`}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} size={34} />

                        <View style={{ flex: 1 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginBottom: 4,
                            }}
                          >
                            <Text
                              numberOfLines={1}
                              style={{
                                flex: 1,
                                color: titleColor,
                                fontFamily: "Inter-SemiBold",
                                fontSize: 14,
                                lineHeight: 19,
                                includeFontPadding: false,
                              }}
                            >
                              {app.appName}
                            </Text>

                            {isOver ? (
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 6,
                                  backgroundColor: tokens.dangerContainer,
                                  borderWidth: 1,
                                  borderColor: `${tokens.danger}44`,
                                }}
                              >
                                <Lock size={10} color={tokens.danger} strokeWidth={2.2} />
                                <Text
                                  style={{
                                    color: tokens.danger,
                                    fontFamily: "Inter-SemiBold",
                                    fontSize: 11,
                                    lineHeight: 14,
                                    includeFontPadding: false,
                                  }}
                                >
                                  Locked
                                </Text>
                              </View>
                            ) : (
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 6,
                                  backgroundColor: isDark ? "#1C1B1B" : tokens.accentContainer,
                                }}
                              >
                                <Text
                                  style={{
                                    color: accentInk,
                                    fontFamily: "Inter-SemiBold",
                                    fontSize: 11,
                                    lineHeight: 14,
                                    fontVariant: ["tabular-nums"],
                                    includeFontPadding: false,
                                  }}
                                >
                                  {formatRemaining(limit, used)}
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text
                            numberOfLines={1}
                            style={{
                              color: tertiaryColor,
                              fontFamily: "Inter-Regular",
                              fontSize: 11.5,
                              lineHeight: 15,
                              marginBottom: 7,
                              fontVariant: ["tabular-nums"],
                              includeFontPadding: false,
                            }}
                          >
                            {formatMs(used)} of {formatMs(limit)} used today
                          </Text>

                          <View
                            style={{
                              height: 6,
                              borderRadius: 3,
                              backgroundColor: trackBg,
                              width: "100%",
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                height: "100%",
                                borderRadius: 3,
                                backgroundColor: isOver ? tokens.danger : tokens.accent,
                                width: `${Math.max(progressPct > 0 ? 4 : 0, progressPct)}%`,
                              }}
                            />
                          </View>
                        </View>
                      </SpringPressable>

                      {!isLast && (
                        <View
                          style={{
                            height: 1,
                            backgroundColor: dividerColor,
                          }}
                        />
                      )}
                    </View>
                  );
                })}

                {hiddenLimitsCount > 0 && (
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.985}
                    onPress={() => setShowAllLimits((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showAllLimits
                        ? "Show fewer app limits"
                        : `Show all ${prioritizedTrackedApps.length} app limits`
                    }
                    style={{
                      paddingVertical: 11,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                    }}
                  >
                    <Text
                      style={{
                        color: accentInk,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12.5,
                        lineHeight: 16,
                      }}
                    >
                      {showAllLimits
                        ? "Show fewer limits"
                        : `Show all ${prioritizedTrackedApps.length} limits`}
                    </Text>
                    {showAllLimits ? (
                      <ChevronUp size={14} color={accentInk} strokeWidth={2} />
                    ) : (
                      <ChevronDown size={14} color={accentInk} strokeWidth={2} />
                    )}
                  </SpringPressable>
                )}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Floating + FAB Button Above Footer */}
      <SpringPressable
        haptic="tick"
        scaleTo={0.93}
        onPress={() => setCurrentScreen("add_app")}
        accessibilityRole="button"
        accessibilityLabel="Add an app limit"
        style={{
          position: "absolute",
          right: 20,
          bottom: 72 + Math.max(insets.bottom, 6),
          width: 52,
          height: 52,
          borderRadius: 16,
          backgroundColor: tokens.accent,
          alignItems: "center",
          justifyContent: "center",
          zIndex: 40,
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: isDark ? 0.36 : 0.16,
          shadowRadius: 8,
          elevation: 6,
        }}
      >
        <Plus size={24} color={tokens.onAccent} strokeWidth={2.4} />
      </SpringPressable>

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
