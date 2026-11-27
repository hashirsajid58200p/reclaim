import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  Image,
  ImageSourcePropType,
  ScrollView,
  Platform,
  StatusBar,
  AppState,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp, computeFocusRemainingSeconds } from "../context/AppContext";
import { getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AppIcon } from "../components/ui/AppIcon";
import { Modal } from "../components/modals/Modal";
import { StatusPill } from "../components/ui/StatusPill";
import { AllowanceEditorModal, AllowanceScheduleType } from "../components/modals/AllowanceEditorModal";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { UserAvatar } from "../components/ui/UserAvatar";
import { OrbitalUsageChart } from "../components/charts/OrbitalUsageChart";
import { sortCopy } from "../utils/sort";
import {
  BookOpenTextIcon,
  BriefcaseIcon,
  CaretDownIcon,
  CaretUpIcon,
  CoffeeIcon,
  LockIcon,
  PlusIcon,
  ShieldWarningIcon,
  type Icon,
} from "phosphor-react-native";
import { TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import {
  getEffectiveDailyLimitMs,
  getTodayDateString,
  isScheduleActiveToday,
  isTrackedAppLockedToday,
  MIN_DISPLAYED_APP_USAGE_MS,
} from "../services/storage";
import {
  ADD_LIMIT_HERO_ASSETS,
  GreetingPeriod,
  HOME_CAT_ASSETS,
  LIMIT_LOCKED_CAT_ASSETS,
  getGreetingMeta,
} from "../constants/assets";

interface FocusPreset {
  id: "work" | "study" | "me";
  label: string;
  durationMinutes: number;
  durationLabel: string;
  icon: Icon;
}

const FOCUS_PRESETS: FocusPreset[] = [
  { id: "me", label: "Me Time", durationMinutes: 30, durationLabel: "30 min", icon: CoffeeIcon },
  { id: "study", label: "Deep Study", durationMinutes: 60, durationLabel: "1 hr", icon: BookOpenTextIcon },
  { id: "work", label: "Work Time", durationMinutes: 120, durationLabel: "2 hr", icon: BriefcaseIcon },
];

const CAT_ASPECT_RATIOS: Record<GreetingPeriod, number> = {
  morning: 672 / 960,
  afternoon: 809 / 960,
  evening: 733 / 960,
  night: 765 / 960,
};

const MAX_COLLAPSED_LIMITS = 5;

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

const formatUsedMs = (usedMs: number, limitMs: number): string => {
  if (usedMs <= 0) return "0m";
  const totalMinutes =
    usedMs < limitMs
      ? Math.floor(usedMs / (1000 * 60))
      : Math.round(usedMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
};

const formatRemaining = (limitMs: number, usedMs: number): string => {
  const rem = Math.max(0, limitMs - usedMs);
  if (rem === 0) return "0m left";
  if (rem < 60_000) return "< 1m left";
  const totalMinutes = Math.ceil(rem / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  const label = hours > 0 ? `${hours}h ${minsRem}m` : `${minsRem}m`;
  return `${label} left`;
};

interface DialogConfig {
  visible: boolean;
  title: string;
  description: string;
  heroImage?: ImageSourcePropType;
  heroImageLabel?: string;
  variant?: "default" | "danger" | "warning" | "info" | "success";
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
const formatClockTime = (date: Date = new Date()): string => {
  try {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    const hours24 = date.getHours();
    const hours12 = hours24 % 12 || 12;
    const mins = String(date.getMinutes()).padStart(2, "0");
    return `${hours12}:${mins} ${hours24 >= 12 ? "PM" : "AM"}`;
  }
};

const formatSeconds = (secs: number): string => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const FocusCountdownText: React.FC<{
  endTimestamp: number;
  isActiveTab: boolean;
  onExpire: () => void;
  color: string;
}> = React.memo(({ endTimestamp, isActiveTab, onExpire, color }) => {
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    computeFocusRemainingSeconds(endTimestamp)
  );
  const expiredAtRef = useRef<number | null>(null);
  const [appActive, setAppActive] = useState(() => AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!isActiveTab || !appActive) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const scheduleTick = () => {
      if (cancelled) return;
      const now = Date.now();
      const remainingMs = Math.max(0, endTimestamp - now);
      const next = Math.ceil(remainingMs / 1000);
      setRemainingSeconds(next);

      if (next <= 0) {
        if (expiredAtRef.current !== endTimestamp || now - (expiredAtRef.current || 0) >= 3000) {
          expiredAtRef.current = now;
          onExpire();
        }
        timer = setTimeout(scheduleTick, 3000);
        return;
      }

      expiredAtRef.current = null;
      const delayToBoundary = ((remainingMs - 1) % 1000) + 1;
      timer = setTimeout(scheduleTick, Math.max(80, delayToBoundary + 12));
    };

    scheduleTick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [endTimestamp, isActiveTab, appActive, onExpire]);

  return (
    <Text
      style={{
        color,
        fontFamily: "Inter-Bold",
        fontSize: 24,
        lineHeight: 28,
        letterSpacing: -0.4,
        marginTop: 2,
        fontVariant: ["tabular-nums"],
        includeFontPadding: false,
      }}
    >
      {formatSeconds(remainingSeconds)}
    </Text>
  );
});

export const HomeScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const {
    currentScreen,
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
    enforcementMode,
  } = useApp();

  const [editingApp, setEditingApp] = useState<TrackedApp | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(30);
  const [editScheduleType, setEditScheduleType] = useState<AllowanceScheduleType>("everyday");
  const [isUpdatingFocus, setIsUpdatingFocus] = useState(false);
  const [focusError, setFocusError] = useState<string | null>(null);
  const [selectedSliceKey, setSelectedSliceKey] = useState<string | null>(null);
  const [showAllLimits, setShowAllLimits] = useState(false);
  const [greetingMeta, setGreetingMeta] = useState(() => getGreetingMeta());
  const [currentTimeLabel, setCurrentTimeLabel] = useState(() => formatClockTime());

  const isDark = effectiveTheme === "dark";
  const didMountRefreshRef = useRef(false);
  const isMountedRef = useRef(true);
  const isUpdatingFocusRef = useRef(false);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const syncClockAndGreeting = () => {
      const now = new Date();
      const next = getGreetingMeta(now);
      setGreetingMeta((prev) =>
        prev.period === next.period && prev.greeting === next.greeting ? prev : next
      );
      const nextTime = formatClockTime(now);
      setCurrentTimeLabel((prev) => (prev === nextTime ? prev : nextTime));
      const msUntilNextMinute = 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50;
      timeoutId = setTimeout(syncClockAndGreeting, msUntilNextMinute);
    };
    syncClockAndGreeting();
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        if (timeoutId) clearTimeout(timeoutId);
        syncClockAndGreeting();
      }
    });
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      subscription.remove();
    };
  }, []);

  const resolvedTheme = resolveColorTheme(colorTheme);
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const screenBg = surfaces.canvas;
  const surfaceBg = surfaces.surface;
  const dividerColor = surfaces.border;
  const trackBg = surfaces.track;
  const titleColor = surfaces.textPrimary;
  const subtitleColor = surfaces.textSecondary;

  const [localDay, setLocalDay] = useState(getTodayDateString);
  const prevUsagePermRef = useRef(permissions.usageStats);

  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === "active") {
        setLocalDay(getTodayDateString());
      }
    }, 30000);
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setLocalDay(getTodayDateString());
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    const gainedPerm = !prevUsagePermRef.current && permissions.usageStats;
    prevUsagePermRef.current = permissions.usageStats;
    if (permissions.usageStats && todayDeviceUsage.length === 0 && (!didMountRefreshRef.current || gainedPerm)) {
      didMountRefreshRef.current = true;
      refreshUsageStats();
    } else if (!didMountRefreshRef.current) {
      didMountRefreshRef.current = true;
    }
  }, [isInitialized, permissions.usageStats, todayDeviceUsage.length, refreshUsageStats]);

  useEffect(() => {
    if (permissions.usageStats && permissions.overlay && focusError) {
      setFocusError(null);
    }
  }, [permissions.usageStats, permissions.overlay, focusError]);

  const handleFocusExpire = useCallback(() => {
    refreshFocusSession().catch(() => {});
  }, [refreshFocusSession]);

  const handlePressViewStats = useCallback(() => {
    setCurrentScreen("stats");
  }, [setCurrentScreen]);

  const handleStartFocus = async (durationMinutes: number) => {
    if (isUpdatingFocusRef.current) return;
    if (!permissions.usageStats || !permissions.overlay) {
      HapticsService.stamp();
      setFocusError("Allow Usage access and Display over other apps to start Focus Mode.");
      return;
    }
    isUpdatingFocusRef.current = true;
    setIsUpdatingFocus(true);
    setFocusError(null);
    try {
      const res = await startFocusSession(durationMinutes);
      if (!isMountedRef.current) return;
      if (!res.success) {
        setFocusError(res.error || "Could not start focus session.");
      }
    } catch (e) {
      if (isMountedRef.current) {
        setFocusError(e instanceof Error ? e.message : "Could not start focus session.");
      }
    } finally {
      isUpdatingFocusRef.current = false;
      if (isMountedRef.current) {
        setIsUpdatingFocus(false);
      }
    }
  };

  const handleStopFocus = async () => {
    if (isUpdatingFocusRef.current) return;
    isUpdatingFocusRef.current = true;
    setIsUpdatingFocus(true);
    setFocusError(null);
    try {
      const res = await stopFocusSession();
      if (!isMountedRef.current) return;
      if (!res.success) {
        setFocusError(res.error || "Could not stop focus session.");
      }
    } catch (e) {
      if (isMountedRef.current) {
        setFocusError(e instanceof Error ? e.message : "Could not stop focus session.");
      }
    } finally {
      isUpdatingFocusRef.current = false;
      if (isMountedRef.current) {
        setIsUpdatingFocus(false);
      }
    }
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

  const showLimitLockedDialog = () => {
    HapticsService.stamp();
    setDialogConfig({
      visible: true,
      title: "Daily limit reached",
      description: "You can change it tomorrow at 12:00 AM.",
      heroImage: LIMIT_LOCKED_CAT_ASSETS[resolvedTheme] || LIMIT_LOCKED_CAT_ASSETS.glacier,
      heroImageLabel: "Cat guarding a padlock saying no",
      variant: "info",
      singleButton: true,
      confirmLabel: "Got it",
      onCancel: closeDialog,
    });
  };

  const openEditModal = (app: TrackedApp) => {
    if (isTrackedAppLockedToday(app)) {
      showLimitLockedDialog();
      return;
    }
    HapticsService.tick();
    const dayOfWeek = new Date().getDay();
    const isWeekendDay = dayOfWeek === 0 || dayOfWeek === 6;
    const activeLimitMs =
      isWeekendDay && app.weekendLimitMs && app.weekendLimitMs > 0
        ? app.weekendLimitMs
        : app.dailyLimitMs;
    const totalMinutes = Math.round(activeLimitMs / (1000 * 60));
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
      setTimeout(() => {
        if (!isMountedRef.current) return;
        setDialogConfig({
          visible: true,
          title: "Minimum limit required",
          description: "Daily limits must be at least 1 minute.",
          variant: "warning",
          singleButton: true,
          confirmLabel: "OK",
          onCancel: closeDialog,
        });
      }, 140);
      return;
    }

    const dayOfWeek = new Date().getDay();
    const isWeekendDay = dayOfWeek === 0 || dayOfWeek === 6;
    const editingWeekendOverride =
      isWeekendDay && Boolean(editingApp.weekendLimitMs && editingApp.weekendLimitMs > 0);
    const res = await updateAppAllowance(
      editingApp.packageName,
      editingWeekendOverride ? editingApp.dailyLimitMs : newLimitMs,
      scheduleType,
      editingWeekendOverride ? newLimitMs : editingApp.weekendLimitMs
    );
    if (!isMountedRef.current) return;
    if (!res.success) {
      setEditingApp(null);
      setTimeout(() => {
        if (!isMountedRef.current) return;
        if (res.code === "LOCKED") {
          showLimitLockedDialog();
        } else {
          setDialogConfig({
            visible: true,
            title: "Could not update limit",
            description: res.error || "Please check permissions and try again.",
            variant: "danger",
            singleButton: true,
            confirmLabel: "OK",
            onCancel: closeDialog,
          });
        }
      }, 140);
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
      description: `Remove the daily limit for ${app.appName}? Today's usage stays in your history.`,
      variant: "danger",
      confirmLabel: "Remove limit",
      cancelLabel: "Cancel",
      onConfirm: async () => {
        closeDialog();
        const res = await removeTrackedApp(app.packageName);
        if (!isMountedRef.current) return;
        if (!res.success) {
          if (res.code === "LOCKED") {
            setDialogConfig({
              visible: true,
              title: `${app.appName} is locked`,
              description: "Locked apps can't be removed until 12:00 AM.",
              heroImage: LIMIT_LOCKED_CAT_ASSETS[resolvedTheme] || LIMIT_LOCKED_CAT_ASSETS.glacier,
              heroImageLabel: "Cat guarding a padlock saying no",
              variant: "info",
              singleButton: true,
              confirmLabel: "Got it",
              onCancel: closeDialog,
            });
          } else {
            setDialogConfig({
              visible: true,
              title: "Could not remove limit",
              description: res.error || "Please check permissions and try again.",
              variant: "danger",
              singleButton: true,
              confirmLabel: "OK",
              onCancel: closeDialog,
            });
          }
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
      todayDeviceUsage.filter((u) => u.usedMs > MIN_DISPLAYED_APP_USAGE_MS),
      (a, b) => b.usedMs - a.usedMs
    );
  }, [todayDeviceUsage]);

  useEffect(() => {
    if (!selectedSliceKey) return;
    const topApps = validDeviceApps.slice(0, 7);
    if (selectedSliceKey === "__other__") {
      const topAppsSum = topApps.reduce((sum, app) => sum + app.usedMs, 0);
      const hasOther =
        totalUsedTodayMs - topAppsSum > MIN_DISPLAYED_APP_USAGE_MS ||
        (totalUsedTodayMs > 0 && topApps.length === 0);
      if (!hasOther) {
        setSelectedSliceKey(null);
      }
      return;
    }
    if (!topApps.some((app) => app.packageName === selectedSliceKey)) {
      setSelectedSliceKey(null);
    }
  }, [validDeviceApps, selectedSliceKey, totalUsedTodayMs]);

  // Prioritize Active Today & Locked / highest-ratio tracked apps so the Home view stays scannable.
  const prioritizedTrackedApps = useMemo(() => {
    return sortCopy(trackedApps, (a, b) => {
      const aLocked = isTrackedAppLockedToday(a);
      const bLocked = isTrackedAppLockedToday(b);
      if (aLocked !== bLocked) return aLocked ? -1 : 1;
      const aActiveToday = isScheduleActiveToday(a.scheduleType);
      const bActiveToday = isScheduleActiveToday(b.scheduleType);
      if (aActiveToday !== bActiveToday) return aActiveToday ? -1 : 1;
      const aLimit = getEffectiveDailyLimitMs(a.dailyLimitMs, a.weekendLimitMs) || 1;
      const bLimit = getEffectiveDailyLimitMs(b.dailyLimitMs, b.weekendLimitMs) || 1;
      const aRatio = (a.usedTodayMs || 0) / aLimit;
      const bRatio = (b.usedTodayMs || 0) / bLimit;
      if (Math.abs(bRatio - aRatio) > 0.01) return bRatio - aRatio;
      return a.appName.localeCompare(b.appName);
    });
  }, [trackedApps, localDay]);

  const visibleLimits = showAllLimits
    ? prioritizedTrackedApps
    : prioritizedTrackedApps.slice(0, MAX_COLLAPSED_LIMITS);
  const hiddenLimitsCount = Math.max(0, prioritizedTrackedApps.length - MAX_COLLAPSED_LIMITS);

  const missingRequiredPermissions =
    isInitialized &&
    (!permissions.usageStats ||
      !permissions.overlay ||
      (enforcementMode === "instant_accessibility" && !permissions.accessibility));

  const statusBarHeight =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top;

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
      <View style={{ height: statusBarHeight, backgroundColor: screenBg }} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: 6,
          paddingHorizontal: 20,
          paddingBottom: 92 + Math.max(insets.bottom, 12),
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxContentWidth }}>
          {/* Permission Setup Card */}
          {missingRequiredPermissions && (
            <SpringPressable
              haptic="tick"
              scaleTo={0.985}
              onPress={() => setCurrentScreen("permissions")}
              accessibilityRole="button"
              accessibilityLabel="Permissions needed. Tap to allow required access."
              style={{
                backgroundColor: surfaceBg,
                borderColor: dividerColor,
                borderWidth: 1,
                borderRadius: 16,
                paddingHorizontal: 13,
                paddingVertical: 12,
                marginBottom: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 11,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  backgroundColor: tokens.warningContainer,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ShieldWarningIcon size={17} color={tokens.warning} weight="fill" />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: titleColor,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                  }}
                >
                  Permissions needed
                </Text>
                <Text
                  numberOfLines={2}
                  style={{
                    marginTop: 2,
                    color: subtitleColor,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                  }}
                >
                  Allow Usage access and Display over other apps so limits work
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 10,
                  backgroundColor: tokens.accent,
                }}
              >
                <Text
                  style={{
                    color: tokens.onAccent,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                  }}
                >
                  Allow
                </Text>
              </View>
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

          {/* 1. Top-Left Profile Avatar + Time & Greeting Hero + Cat Hero */}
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
                marginBottom: 8,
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
                  minWidth: 0,
                  paddingRight: 4,
                  paddingBottom: 2,
                  justifyContent: "flex-end",
                }}
              >
                <Text
                  accessible
                  accessibilityLabel={`Current time ${currentTimeLabel}`}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    color: titleColor,
                    fontFamily: "Inter-Bold",
                    fontSize: 22,
                    lineHeight: 26,
                    letterSpacing: -0.4,
                    marginBottom: 4,
                    fontVariant: ["tabular-nums"],
                    includeFontPadding: false,
                  }}
                >
                  {currentTimeLabel}
                </Text>

                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  maxFontSizeMultiplier={1.3}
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
                  maxFontSizeMultiplier={1.3}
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
                  source={HOME_CAT_ASSETS[greetingMeta.period][colorTheme] || HOME_CAT_ASSETS[greetingMeta.period].glacier}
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
              onPressViewStats={handlePressViewStats}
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
                paddingHorizontal: 18,
                paddingVertical: 16,
              }}
            >
              {focusSession?.active && focusSession.endTimestamp > Date.now() ? (
                (() => {
                  const ActiveIcon = activeFocusPreset?.icon ?? CoffeeIcon;
                  return (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                        <View
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 14,
                            backgroundColor: tokens.accent,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <ActiveIcon size={20} color={tokens.onAccent} weight="fill" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: subtitleColor,
                              fontFamily: "Inter-Medium",
                              fontSize: 12.5,
                              lineHeight: 16,
                              includeFontPadding: false,
                            }}
                          >
                            {activeFocusPreset ? activeFocusPreset.label : "Focus Mode"}
                          </Text>
                          <FocusCountdownText
                            endTimestamp={focusSession.endTimestamp}
                            isActiveTab={currentScreen === "home"}
                            onExpire={handleFocusExpire}
                            color={titleColor}
                          />
                        </View>
                      </View>

                      <SpringPressable
                        haptic="none"
                        scaleTo={0.95}
                        disabled={isUpdatingFocus}
                        onPress={() => {
                          void handleStopFocus();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Stop focus mode"
                        accessibilityState={{ disabled: isUpdatingFocus }}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        style={{
                          backgroundColor: screenBg,
                          borderWidth: 1,
                          borderColor: dividerColor,
                          borderRadius: 12,
                          paddingHorizontal: 16,
                          paddingVertical: 8,
                          minHeight: 36,
                          alignItems: "center",
                          justifyContent: "center",
                          opacity: isUpdatingFocus ? 0.6 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: titleColor,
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
                  );
                })()
              ) : (
                <View>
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
                  <Text
                    style={{
                      color: subtitleColor,
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 17,
                      marginTop: 3,
                    }}
                  >
                    Reduce distractions and stay focused on what matters.
                  </Text>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "stretch",
                      marginTop: 10,
                      gap: 8,
                    }}
                  >
                    {FOCUS_PRESETS.map((preset) => {
                      const IconComponent = preset.icon;
                      return (
                          <SpringPressable
                            key={preset.id}
                            haptic="none"
                            scaleTo={0.95}
                            disabled={isUpdatingFocus}
                            onPress={() => {
                              void handleStartFocus(preset.durationMinutes);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Start ${preset.label}, ${preset.durationMinutes} minutes`}
                            accessibilityState={{ disabled: isUpdatingFocus }}
                            style={{
                              flex: 1,
                              alignItems: "center",
                              justifyContent: "center",
                              paddingVertical: 4,
                              paddingHorizontal: 6,
                              borderRadius: 12,
                              opacity: isUpdatingFocus ? 0.6 : 1,
                            }}
                          >
                            <View
                              style={{
                                width: 48,
                                height: 48,
                                borderRadius: 14,
                                backgroundColor: tokens.accent,
                                alignItems: "center",
                                justifyContent: "center",
                                marginBottom: 6,
                              }}
                            >
                              <IconComponent
                                size={22}
                                color={tokens.onAccent}
                                weight="fill"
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
                      );
                    })}
                  </View>
                </View>
              )}
              {focusError ? (
                <View style={{ marginTop: 10 }}>
                  <InlineNotice message={focusError} />
                </View>
              ) : null}
            </View>
          </View>

          {/* 4. Bounded Daily App Limits (Priority sorted, capped at 5 with expand toggle) */}
          <View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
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

              <SpringPressable
                haptic="tick"
                scaleTo={0.94}
                onPress={() => setCurrentScreen("add_app")}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Add an app limit"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  minHeight: 30,
                  borderRadius: 10,
                  backgroundColor: tokens.accent,
                }}
              >
                <PlusIcon size={13} color={tokens.onAccent} weight="bold" />
                <Text
                  style={{
                    color: tokens.onAccent,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12,
                    lineHeight: 15,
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
                accessibilityLabel="No daily limits set, tap to add an app limit"
                style={{
                  backgroundColor: surfaceBg,
                  borderColor: dividerColor,
                  borderWidth: 1,
                  borderRadius: 16,
                  paddingHorizontal: 18,
                  paddingVertical: 16,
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
                    Tap Add above to set a daily limit for distracting apps.
                  </Text>
                </View>

                <Image
                  source={ADD_LIMIT_HERO_ASSETS[resolvedTheme] || ADD_LIMIT_HERO_ASSETS.glacier}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel="Cat setting an app timer limit"
                  style={{ width: 96, height: 72 }}
                />
              </SpringPressable>
            ) : (
              <View style={{ gap: 8 }}>
                {visibleLimits.map((app) => {
                  const used = app.usedTodayMs || 0;
                  const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs) || 1;
                  const progressPct = Math.min(100, (used / limit) * 100);
                  const isOver = isTrackedAppLockedToday(app);
                  const isActiveToday = isScheduleActiveToday(app.scheduleType);

                  return (
                    <SpringPressable
                      key={app.packageName}
                      haptic="none"
                      scaleTo={0.988}
                      onPress={() => openEditModal(app)}
                      accessibilityRole="button"
                      accessibilityLabel={`${app.appName}, ${formatUsedMs(used, limit)} of ${formatMs(limit)}`}
                      style={{
                        backgroundColor: surfaceBg,
                        borderColor: dividerColor,
                        borderWidth: 1,
                        borderRadius: 16,
                        paddingHorizontal: 16,
                        paddingVertical: 14,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <AppIcon iconUri={app.iconUri} iconBase64={app.iconBase64} size={36} />

                        <View style={{ flex: 1 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginBottom: 3,
                            }}
                          >
                            <Text
                              numberOfLines={1}
                              style={{
                                flex: 1,
                                color: titleColor,
                                fontFamily: "Inter-SemiBold",
                                fontSize: 14.5,
                                lineHeight: 19,
                                includeFontPadding: false,
                              }}
                            >
                              {app.appName}
                            </Text>

                            {isOver ? (
                              <StatusPill
                                isLocked
                                icon={<LockIcon size={10} color={tokens.onAccent} weight="fill" />}
                              />
                            ) : !isActiveToday ? (
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 6,
                                  backgroundColor: screenBg,
                                  borderWidth: 1,
                                  borderColor: dividerColor,
                                }}
                              >
                                <Text
                                  style={{
                                    color: subtitleColor,
                                    fontFamily: "Inter-Medium",
                                    fontSize: 10.5,
                                    lineHeight: 14,
                                    includeFontPadding: false,
                                  }}
                                >
                                  Off today
                                </Text>
                              </View>
                            ) : (
                              <Text
                                style={{
                                  color: accentInk,
                                  fontFamily: "Inter-SemiBold",
                                  fontSize: 12,
                                  lineHeight: 16,
                                  fontVariant: ["tabular-nums"],
                                  includeFontPadding: false,
                                }}
                              >
                                {formatRemaining(limit, used)}
                              </Text>
                            )}
                          </View>

                          <Text
                            numberOfLines={1}
                            style={{
                              color: subtitleColor,
                              fontFamily: "Inter-Regular",
                              fontSize: 12,
                              lineHeight: 16,
                              fontVariant: ["tabular-nums"],
                              includeFontPadding: false,
                            }}
                          >
                            {formatUsedMs(used, limit)} / {formatMs(limit)}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={{
                          marginTop: 10,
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
                            backgroundColor: isOver ? tokens.chartLocked : tokens.accent,
                            width: `${isActiveToday && progressPct > 0 ? Math.max(4, progressPct) : 0}%`,
                          }}
                        />
                      </View>
                    </SpringPressable>
                  );
                })}

                {hiddenLimitsCount > 0 && (
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.98}
                    onPress={() => setShowAllLimits((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showAllLimits
                        ? "Show fewer"
                        : "Show more"
                    }
                    style={{
                      minHeight: 44,
                      paddingVertical: 10,
                      borderRadius: 12,
                      backgroundColor: surfaceBg,
                      borderColor: dividerColor,
                      borderWidth: 1,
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
                        ? "Show fewer"
                        : "Show more"}
                    </Text>
                    {showAllLimits ? (
                      <CaretUpIcon size={14} color={accentInk} weight="bold" />
                    ) : (
                      <CaretDownIcon size={14} color={accentInk} weight="bold" />
                    )}
                  </SpringPressable>
                )}
              </View>
            )}
          </View>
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
          editingApp && !isTrackedAppLockedToday(editingApp)
            ? () => {
                const target = editingApp;
                setEditingApp(null);
                setTimeout(() => {
                  if (isMountedRef.current) promptRemoveApp(target);
                }, 140);
              }
            : undefined
        }
      />

      {/* Confirmation & Alert Dialogs */}
      {dialogConfig.visible && (
        <Modal
          visible={dialogConfig.visible}
          title={dialogConfig.title}
          description={dialogConfig.description}
          heroImage={dialogConfig.heroImage}
          heroImageLabel={dialogConfig.heroImageLabel}
          variant={dialogConfig.variant}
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
