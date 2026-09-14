import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator } from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { NativeBridge } from "../services/nativeBridge";
import {
  Moon,
  Sun,
  Monitor,
  ShieldCheck,
  Trash2,
  ChevronRight,
  Bell,
  RefreshCw,
  MoonStar,
  Vibrate,
  Volume2,
  BatteryCharging,
} from "lucide-react-native";
import { SystemDiagnostics } from "../types";
import { HapticsService } from "../services/haptics";
import { SoundService } from "../services/audio";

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

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateThemeMode,
    foregroundLogo,
    updateAutoCleanSetting,
    updateNotificationSetting,
    updateHapticSetting,
    updateSoundSetting,
    updateDowntimeSetting,
    permissions,
    setCurrentScreen,
    effectiveTheme,
  } = useApp();

  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDEAE2" : "#1B1A17";
  const isAutoCleanEnabled = settings.autoCleanUninstalled !== false;
  const isWarningNotifEnabled = settings.warningNotifications !== false;
  const isLockoutNotifEnabled = settings.lockoutNotifications !== false;
  const isMidnightNotifEnabled = settings.midnightResetNotifications !== false;
  const isStatusBarNotifEnabled = settings.statusBarNotification !== false;
  const isHapticEnabled = settings.hapticFeedback !== false;
  const isSoundEnabled = settings.soundEffects !== false;

  const downtime = settings.downtime || {
    enabled: false,
    startHour: 22,
    startMinute: 30,
    endHour: 6,
    endMinute: 30,
    activeDays: "everyday" as const,
  };

  const [isAdminActive, setIsAdminActive] = useState(false);
  const [isBatteryIgnored, setIsBatteryIgnored] = useState(false);
  const [hasNotifPermission, setHasNotifPermission] = useState(false);
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [isRefreshingDiag, setIsRefreshingDiag] = useState(false);
  const [rearmedNotice, setRearmedNotice] = useState<string | null>(null);

  const [dialogConfig, setDialogConfig] = useState<DialogConfig>({
    visible: false,
    title: "",
    description: "",
    onCancel: () => {},
  });

  const loadNativeStatus = async () => {
    try {
      const [admin, battery, notif, diag] = await Promise.all([
        NativeBridge.isDeviceAdminActive(),
        NativeBridge.isBatteryOptimizationIgnored(),
        NativeBridge.hasNotificationPermission(),
        NativeBridge.getDiagnostics(),
      ]);
      setIsAdminActive(admin);
      setIsBatteryIgnored(battery);
      setHasNotifPermission(notif);
      setDiagnostics(diag);
    } catch (err) {
      console.warn("Failed to load native diagnostics", err);
    }
  };

  useEffect(() => {
    loadNativeStatus();
  }, []);

  const handleRefreshDiagnostics = async () => {
    HapticsService.tick();
    SoundService.click();
    setIsRefreshingDiag(true);
    await loadNativeStatus();
    setTimeout(() => setIsRefreshingDiag(false), 400);
  };

  const handleRearmDiagnostics = async () => {
    HapticsService.stamp();
    SoundService.stamp();
    setIsRefreshingDiag(true);
    try {
      const res = await NativeBridge.rearmDiagnostics();
      setDiagnostics(res);
      setRearmedNotice("All services synchronized and active");
      setTimeout(() => setRearmedNotice(null), 3500);
    } catch (err) {
      console.warn("rearmDiagnostics error", err);
    } finally {
      setIsRefreshingDiag(false);
    }
  };

  const handleRequestBatteryExemption = async () => {
    HapticsService.tick();
    SoundService.click();
    await NativeBridge.requestIgnoreBatteryOptimization();
    setTimeout(loadNativeStatus, 1200);
  };

  const handleRequestNotificationPermission = async () => {
    HapticsService.tick();
    SoundService.click();
    const granted = await NativeBridge.requestNotificationPermission();
    setHasNotifPermission(granted);
    setTimeout(loadNativeStatus, 400);
  };

  const handleRequestDeviceAdmin = async () => {
    HapticsService.tick();
    SoundService.click();
    await NativeBridge.requestDeviceAdmin();
    const active = await NativeBridge.isDeviceAdminActive();
    setIsAdminActive(active);
  };

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string; icon: any }> = [
    { mode: "system", label: "SYSTEM", icon: Monitor },
    { mode: "light", label: "LIGHT", icon: Sun },
    { mode: "dark", label: "DARK", icon: Moon },
  ];

  return (
    <View className="flex-1 bg-paper dark:bg-espresso">
      <NavigationHeader title="SETTINGS" showBack />

      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} className="px-margin-page pt-4 flex-1">
        {/* Title */}
        <Text numberOfLines={1} className="font-display text-3xl text-ink dark:text-bone tracking-tight mb-4">
          Preferences
        </Text>

        {/* ── 1. Appearance ──────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em] px-1">
            APPEARANCE
          </Text>

          <View className="flex-row border border-hairline dark:border-hairline-dark rounded-none overflow-hidden">
            {themeOptions.map((item, idx) => {
              const isSelected = settings.themeMode === item.mode;

              return (
                <TouchableOpacity
                  key={item.mode}
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.tick();
                    SoundService.toggle();
                    updateThemeMode(item.mode);
                  }}
                  className={`flex-1 py-3 px-2 items-center justify-center ${
                    idx < themeOptions.length - 1 ? "border-r border-hairline dark:border-hairline-dark" : ""
                  } ${
                    isSelected
                      ? "bg-ink dark:bg-bone"
                      : "bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                  }`}
                >
                  <Text
                    numberOfLines={1}
                    className={`font-body-semibold text-[11px] uppercase tracking-[0.12em] ${
                      isSelected
                        ? "text-paper dark:text-espresso"
                        : "text-ink-muted dark:text-bone-muted"
                    }`}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── 2. Sound & Haptics ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              SOUND & HAPTICS
            </Text>
            <View className="flex-row items-center gap-2">
              <Vibrate size={14} strokeWidth={1.25} color={iconColor} />
              <Volume2 size={14} strokeWidth={1.25} color={iconColor} />
            </View>
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-4 rounded-none">
            {/* Haptic Feedback Toggle */}
            <View className="flex-row items-center justify-between gap-2.5 pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  TACTILE HAPTIC FEEDBACK
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Physical vibration feedback on steppers, dials, and lock enforcement.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  const next = !isHapticEnabled;
                  if (next) HapticsService.stamp();
                  SoundService.toggle();
                  updateHapticSetting(next);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isHapticEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isHapticEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isHapticEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isHapticEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Sound Effects Toggle */}
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  MECHANICAL SOUND EFFECTS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Subtle analog clicks, lever switches, and lock stamps. Muted automatically in silent mode.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  const next = !isSoundEnabled;
                  HapticsService.tick();
                  if (next) SoundService.stamp();
                  updateSoundSetting(next);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isSoundEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isSoundEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isSoundEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isSoundEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── 3. Notifications ───────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              NOTIFICATIONS
            </Text>
            <Bell size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          {/* Android 13+ Permission Alert if Denied */}
          {!hasNotifPermission && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleRequestNotificationPermission}
              className="p-3 border border-stamp-red/40 bg-stamp-red/10 rounded-none flex-row items-center justify-between"
            >
              <View className="flex-1 mr-2">
                <Text className="font-body-bold text-xs text-stamp-red uppercase tracking-[0.08em]">
                  NOTIFICATION PERMISSION REQUIRED
                </Text>
                <Text className="font-body text-[11px] text-stamp-red/80 mt-0.5 leading-4">
                  Android 13+ requires authorization to deliver allowance warnings and lockout alerts.
                </Text>
              </View>
              <View className="px-2.5 py-1.5 bg-stamp-red rounded-none">
                <Text className="font-mono-bold text-[10px] text-white uppercase">GRANT</Text>
              </View>
            </TouchableOpacity>
          )}

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-4 rounded-none">
            {/* 5-Minute Warning */}
            <View className="flex-row items-center justify-between gap-2.5 pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  5-MINUTE WARNING ALERTS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Heads-up alert 5 minutes before an active allowance expires.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateNotificationSetting("warningNotifications", !isWarningNotifEnabled);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isWarningNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isWarningNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isWarningNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isWarningNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Lockout Confirmations */}
            <View className="flex-row items-center justify-between gap-2.5 pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  LOCKOUT CONFIRMATIONS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Notification when an app reaches its daily limit and locks until midnight.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateNotificationSetting("lockoutNotifications", !isLockoutNotifEnabled);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isLockoutNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isLockoutNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isLockoutNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isLockoutNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Midnight Reset */}
            <View className="flex-row items-center justify-between gap-2.5 pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  DAILY MIDNIGHT RESET REPORT
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Summary notification at 12:00 AM as quotas reset for the new day.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateNotificationSetting("midnightResetNotifications", !isMidnightNotifEnabled);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isMidnightNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isMidnightNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isMidnightNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isMidnightNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Ongoing Status Bar Indicator */}
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  STATUS BAR INDICATOR
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Low-priority status indicator showing active tracked apps and screen time.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateNotificationSetting("statusBarNotification", !isStatusBarNotifEnabled);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isStatusBarNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isStatusBarNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isStatusBarNotifEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isStatusBarNotifEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── 4. Night Watch (Curfew) ────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              NIGHT WATCH
            </Text>
            <MoonStar size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col rounded-none">
            {/* Header + Toggle */}
            <View className="flex-row items-center justify-between pb-3 border-b border-hairline/40 dark:border-hairline-dark/40 gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  SCHEDULED DOWNTIME
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Lock tracked apps during designated quiet and sleep hours.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateDowntimeSetting({ ...downtime, enabled: !downtime.enabled });
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!downtime.enabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!downtime.enabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${downtime.enabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${downtime.enabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Time Window Steppers (when enabled) */}
            {downtime.enabled && (
              <View className="pt-4 flex-col gap-4">
                {/* Active Days Selector */}
                <View className="flex-col gap-1.5">
                  <Text className="text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
                    ACTIVE SCHEDULE
                  </Text>
                  <View className="flex-row border border-hairline dark:border-hairline-dark rounded-none overflow-hidden">
                    {(["everyday", "weekdays", "weekends"] as const).map((days, idx) => {
                      const isSelected = downtime.activeDays === days;
                      return (
                        <TouchableOpacity
                          key={days}
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
                            SoundService.click();
                            updateDowntimeSetting({ ...downtime, activeDays: days });
                          }}
                          className={`flex-1 py-2.5 px-1 items-center justify-center ${
                            idx < 2 ? "border-r border-hairline dark:border-hairline-dark" : ""
                          } ${
                            isSelected
                              ? "bg-ink dark:bg-bone"
                              : "bg-transparent active:bg-ink/5 dark:active:bg-bone/5"
                          }`}
                        >
                          <Text
                            numberOfLines={1}
                            className={`font-body-semibold text-[11px] uppercase tracking-[0.12em] ${
                              isSelected
                                ? "text-paper dark:text-espresso"
                                : "text-ink-muted dark:text-bone-muted"
                            }`}
                          >
                            {days}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Start & End Times */}
                <View className="flex-row gap-2 sm:gap-3">
                  {/* Bedtime Start */}
                  <View className="flex-1 min-w-0 border border-hairline dark:border-hairline-dark p-2 sm:p-2.5 items-center">
                    <Text numberOfLines={1} className="text-[9px] sm:text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.08em] sm:tracking-[0.12em] mb-1.5">
                      CURFEW START
                    </Text>
                    <View className="flex-row items-center justify-center gap-1 sm:gap-1.5 w-full">
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          SoundService.click();
                          const newH = (downtime.startHour + 23) % 24;
                          updateDowntimeSetting({ ...downtime, startHour: newH });
                        }}
                        className="w-7 h-7 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0"
                      >
                        <Text className="font-mono-bold text-xs sm:text-sm text-ink dark:text-bone">−</Text>
                      </TouchableOpacity>
                      <Text className="font-mono-bold text-sm sm:text-base text-ink dark:text-bone min-w-[42px] text-center">
                        {String(downtime.startHour).padStart(2, "0")}:{String(downtime.startMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          SoundService.click();
                          const newH = (downtime.startHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, startHour: newH });
                        }}
                        className="w-7 h-7 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0"
                      >
                        <Text className="font-mono-bold text-xs sm:text-sm text-ink dark:text-bone">+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Curfew End */}
                  <View className="flex-1 min-w-0 border border-hairline dark:border-hairline-dark p-2 sm:p-2.5 items-center">
                    <Text numberOfLines={1} className="text-[9px] sm:text-[10px] font-body-bold text-ink-muted dark:text-bone-muted uppercase tracking-[0.08em] sm:tracking-[0.12em] mb-1.5">
                      CURFEW END
                    </Text>
                    <View className="flex-row items-center justify-center gap-1 sm:gap-1.5 w-full">
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          SoundService.click();
                          const newH = (downtime.endHour + 23) % 24;
                          updateDowntimeSetting({ ...downtime, endHour: newH });
                        }}
                        className="w-7 h-7 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0"
                      >
                        <Text className="font-mono-bold text-xs sm:text-sm text-ink dark:text-bone">−</Text>
                      </TouchableOpacity>
                      <Text className="font-mono-bold text-sm sm:text-base text-ink dark:text-bone min-w-[42px] text-center">
                        {String(downtime.endHour).padStart(2, "0")}:{String(downtime.endMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          SoundService.click();
                          const newH = (downtime.endHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, endHour: newH });
                        }}
                        className="w-7 h-7 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0"
                      >
                        <Text className="font-mono-bold text-xs sm:text-sm text-ink dark:text-bone">+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* ── 5. Protection & Security ───────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              PROTECTION & SECURITY
            </Text>
            <ShieldCheck size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-4 rounded-none">
            {/* Prevent Uninstalling */}
            <View className="flex-col pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-row items-center justify-between gap-2.5 mb-1.5">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone flex-1">
                  PREVENT UNINSTALLING
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestDeviceAdmin}
                  className={`px-3 py-1.5 border rounded-none ${
                    isAdminActive
                      ? "bg-brass/15 border-brass/50 dark:border-brass/50"
                      : "border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso active:bg-ink/5 dark:active:bg-bone/5"
                  }`}
                >
                  <Text
                    className={`font-body-bold text-xs uppercase tracking-[0.1em] ${
                      isAdminActive
                        ? "text-brass dark:text-brass"
                        : "text-ink dark:text-bone"
                    }`}
                  >
                    {isAdminActive ? "ACTIVE" : "ACTIVATE"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
                Android Device Administrator protection prevents bypassing active app limits by uninstalling Time Cell.
              </Text>
            </View>

            {/* Battery Optimization */}
            <View className="flex-col pb-3 border-b border-hairline/40 dark:border-hairline-dark/40">
              <View className="flex-row items-center justify-between gap-2.5 mb-1.5">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone flex-1">
                  BATTERY OPTIMIZATION
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestBatteryExemption}
                  disabled={isBatteryIgnored}
                  className={`px-3 py-1.5 border rounded-none ${
                    isBatteryIgnored
                      ? "bg-brass/15 border-brass/50 dark:border-brass/50"
                      : "border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso active:bg-ink/5 dark:active:bg-bone/5"
                  }`}
                >
                  <Text
                    className={`font-body-bold text-xs uppercase tracking-[0.1em] ${
                      isBatteryIgnored
                        ? "text-brass dark:text-brass"
                        : "text-ink dark:text-bone"
                    }`}
                  >
                    {isBatteryIgnored ? "EXEMPTED" : "REQUEST"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
                Exempt Time Cell from Android Doze to guarantee seamless background tracking and on-time midnight resets.
              </Text>
            </View>

            {/* System Permissions Link */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
                SoundService.click();
                setCurrentScreen("permissions");
              }}
              className="flex-row items-center justify-between pt-1"
            >
              <View className="flex-1 pr-2">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  SYSTEM PERMISSIONS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-0.5">
                  {permissions.usageStats && permissions.overlay && permissions.accessibility && permissions.deviceAdmin
                    ? "All required Android permissions granted"
                    : "Action required — tap to review permissions"}
                </Text>
              </View>
              <ChevronRight size={16} strokeWidth={1.25} color={iconColor} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── 6. Maintenance ─────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              MAINTENANCE
            </Text>
            <Trash2 size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col rounded-none">
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  AUTO-CLEAN UNINSTALLED APPS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Automatically remove uninstalled applications from the tracked apps list.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  HapticsService.tick();
                  SoundService.toggle();
                  updateAutoCleanSetting(!isAutoCleanEnabled);
                }}
                className="flex-row items-center border border-hairline dark:border-hairline-dark rounded-none overflow-hidden self-center shrink-0"
              >
                <View className={`w-9 py-1 items-center justify-center ${!isAutoCleanEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${!isAutoCleanEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    OFF
                  </Text>
                </View>
                <View className="w-px h-full bg-hairline dark:bg-hairline-dark" />
                <View className={`w-9 py-1 items-center justify-center ${isAutoCleanEnabled ? "bg-ink dark:bg-bone" : "bg-transparent"}`}>
                  <Text className={`font-mono-bold text-[10px] uppercase ${isAutoCleanEnabled ? "text-paper dark:text-espresso" : "text-ink-muted dark:text-bone-muted"}`}>
                    ON
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── 7. System Status ───────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              SYSTEM STATUS
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleRefreshDiagnostics}
              className="flex-row items-center gap-1.5"
            >
              {isRefreshingDiag ? (
                <ActivityIndicator size="small" color={iconColor} />
              ) : (
                <RefreshCw size={13} strokeWidth={1.25} color={iconColor} />
              )}
              <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase">
                REFRESH
              </Text>
            </TouchableOpacity>
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-3 rounded-none">
            {[
              {
                label: "ACCESSIBILITY SERVICE",
                status: diagnostics?.isAccessibilityActive ? "ONLINE" : "OFFLINE",
                active: diagnostics?.isAccessibilityActive,
              },
              {
                label: "MIDNIGHT RESET ENGINE",
                status: diagnostics?.nextMidnightTimestamp ? "SCHEDULED (12:00 AM)" : "UNSCHEDULED",
                active: !!diagnostics?.nextMidnightTimestamp,
              },
              {
                label: "NIGHT WATCH CURFEW",
                status: diagnostics?.downtimeActive
                  ? "ACTIVE"
                  : settings.downtime?.enabled
                  ? "ARMED"
                  : "DISABLED",
                active: settings.downtime?.enabled,
              },
              {
                label: "BATTERY OPTIMIZATION",
                status: diagnostics?.isBatteryIgnored ? "EXEMPT" : "RESTRICTED",
                active: diagnostics?.isBatteryIgnored,
              },
              {
                label: "NOTIFICATION CHANNEL",
                status: diagnostics?.isNotificationGranted ? "ACTIVE" : "BLOCKED",
                active: diagnostics?.isNotificationGranted,
              },
              {
                label: "DEVICE ADMIN SHIELD",
                status: diagnostics?.isDeviceAdminActive ? "PROTECTED" : "UNPROTECTED",
                active: diagnostics?.isDeviceAdminActive,
              },
            ].map((diagRow) => (
              <View key={diagRow.label} className="flex-row justify-between items-center py-1.5 border-b border-hairline/40 dark:border-hairline-dark/40 last:border-b-0 gap-2">
                <Text numberOfLines={1} className="font-mono text-[10px] sm:text-xs text-ink dark:text-bone uppercase flex-1 min-w-0">
                  {diagRow.label}
                </Text>
                <View className="flex-row items-center gap-1.5 shrink-0">
                  <View
                    className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-none ${
                      diagRow.active ? "bg-brass dark:bg-brass" : "bg-stamp-red"
                    }`}
                  />
                  <Text
                    numberOfLines={1}
                    className={`font-mono-bold text-[10px] sm:text-[11px] uppercase ${
                      diagRow.active ? "text-brass dark:text-brass" : "text-stamp-red"
                    }`}
                  >
                    {diagRow.status}
                  </Text>
                </View>
              </View>
            ))}

            {/* Re-Arm / Self-Test Button */}
            <View className="pt-3 border-t border-hairline/40 dark:border-hairline-dark/40 flex-col gap-2">
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleRearmDiagnostics}
                className="border border-ink dark:border-bone bg-ink dark:bg-bone py-2.5 px-2 sm:px-3 rounded-none flex-row items-center justify-center gap-2"
              >
                {isRefreshingDiag ? (
                  <ActivityIndicator size="small" color={isDark ? "#121110" : "#F6F4EF"} />
                ) : (
                  <RefreshCw size={13} color={isDark ? "#121110" : "#F6F4EF"} strokeWidth={1.5} />
                )}
                <Text numberOfLines={1} className="font-body-bold text-[11px] sm:text-xs uppercase tracking-[0.06em] sm:tracking-[0.1em] text-paper dark:text-espresso">
                  RE-ARM & TEST SERVICES
                </Text>
              </TouchableOpacity>

              {rearmedNotice && (
                <View className="p-2 bg-brass/10 border border-brass/50 items-center">
                  <Text className="text-[10px] font-mono-bold text-brass uppercase tracking-[0.08em]">
                    ✓ {rearmedNotice}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* ── 8. About ───────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em] px-1">
            ABOUT
          </Text>

          <Card className="flex-col p-4 rounded-none border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface">
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center gap-2.5">
                <Image
                  source={foregroundLogo}
                  style={{ width: 22, height: 22 }}
                  resizeMode="contain"
                />
                <Text className="font-body-bold text-sm text-ink dark:text-bone tracking-[0.05em]">
                  Time Cell
                </Text>
              </View>
              <Text className="font-mono text-xs text-ink-muted dark:text-bone-muted">
                v1.0.0
              </Text>
            </View>
            <Text className="font-body text-xs text-ink-muted dark:text-bone-muted ml-7 leading-relaxed">
              An analog-inspired, offline digital wellbeing utility built for uncompromised cognitive focus.
            </Text>
          </Card>
        </View>
      </ScrollView>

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
