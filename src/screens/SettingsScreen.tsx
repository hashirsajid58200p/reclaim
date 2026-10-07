import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator } from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { MechanicalSwitch } from "../components/ui/MechanicalSwitch";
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
  Layers,
  Download,
  Upload,
  FileText,
  CheckCircle2,
} from "lucide-react-native";
import { SystemDiagnostics } from "../types";
import { HapticsService } from "../services/haptics";
import { BackupService } from "../services/backupService";
import { BlackoutLog } from "../services/logger";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateThemeMode,
    foregroundLogo,
    updateAutoCleanSetting,
    updateNotificationSetting,
    updateHapticSetting,
    updateDowntimeSetting,
    updateCategoryLimit,
    refreshData,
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
    setIsRefreshingDiag(true);
    await loadNativeStatus();
    setTimeout(() => setIsRefreshingDiag(false), 400);
  };

  const handleRearmDiagnostics = async () => {
    HapticsService.stamp();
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
    await NativeBridge.requestIgnoreBatteryOptimization();
    setTimeout(loadNativeStatus, 1200);
  };

  const handleRequestNotificationPermission = async () => {
    HapticsService.tick();
    const granted = await NativeBridge.requestNotificationPermission();
    setHasNotifPermission(granted);
    setTimeout(loadNativeStatus, 400);
  };

  const handleRequestDeviceAdmin = async () => {
    HapticsService.tick();
    await NativeBridge.requestDeviceAdmin();
    const active = await NativeBridge.isDeviceAdminActive();
    setIsAdminActive(active);
  };

  const [maintenanceNotice, setMaintenanceNotice] = useState<string | null>(null);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [isExportingLogs, setIsExportingLogs] = useState(false);

  const handleExportBackup = async () => {
    HapticsService.stamp();
    setIsExportingBackup(true);
    try {
      const res = await BackupService.exportBackup();
      if (res.success) {
        setMaintenanceNotice("Backup exported successfully");
      } else {
        setMaintenanceNotice(res.error || "Export failed");
      }
    } catch (e: any) {
      setMaintenanceNotice(`Export failed: ${e.message || e}`);
    } finally {
      setIsExportingBackup(false);
      setTimeout(() => setMaintenanceNotice(null), 4000);
    }
  };

  const handleRestoreBackup = async () => {
    HapticsService.stamp();
    setIsRestoringBackup(true);
    try {
      const res = await BackupService.restoreBackup();
      if (res.success) {
        await refreshData();
        setMaintenanceNotice("Backup restored successfully");
      } else if (res.error !== "canceled") {
        setMaintenanceNotice(res.error || "Restore failed");
      }
    } catch (e: any) {
      setMaintenanceNotice(`Restore failed: ${e.message || e}`);
    } finally {
      setIsRestoringBackup(false);
      setTimeout(() => setMaintenanceNotice(null), 4000);
    }
  };

  const handleExportLogs = async () => {
    HapticsService.tick();
    setIsExportingLogs(true);
    try {
      const logs = await BlackoutLog.getLogs();
      const fileName = `blackout_logs_${Date.now()}.txt`;
      const fileUri = `${FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, logs);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: "text/plain",
          dialogTitle: "Export Blackout Diagnostic Logs",
        });
      }
      setMaintenanceNotice("Diagnostic logs exported");
    } catch (e: any) {
      setMaintenanceNotice(`Log export failed: ${e.message || e}`);
    } finally {
      setIsExportingLogs(false);
      setTimeout(() => setMaintenanceNotice(null), 4000);
    }
  };

  const handleClearLogs = async () => {
    HapticsService.stamp();
    try {
      await BlackoutLog.clearLogs();
      setMaintenanceNotice("Diagnostic logs cleared");
    } catch (e: any) {
      setMaintenanceNotice(`Failed clearing logs: ${e.message || e}`);
    } finally {
      setTimeout(() => setMaintenanceNotice(null), 3500);
    }
  };

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string; icon: any }> = [
    { mode: "system", label: "SYSTEM", icon: Monitor },
    { mode: "light", label: "LIGHT", icon: Sun },
    { mode: "dark", label: "DARK", icon: Moon },
  ];

  return (
    <View className="flex-1 bg-paper dark:bg-espresso">
      <NavigationHeader title="SETTINGS" showBack />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        className="px-margin-page pt-4 flex-1"
      >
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

        {/* ── 2. Haptics ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              HAPTICS
            </Text>
            <Vibrate size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col rounded-none">
            {/* Haptic Feedback Toggle */}
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  TACTILE HAPTIC FEEDBACK
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Physical vibration feedback on steppers, switches, and lock enforcement.
                </Text>
              </View>

              <MechanicalSwitch
                value={isHapticEnabled}
                onValueChange={updateHapticSetting}
                accessibilityLabel="Toggle tactile haptic feedback"
              />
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

              <MechanicalSwitch
                value={isWarningNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("warningNotifications", val)}
                accessibilityLabel="Toggle warning notifications"
              />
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

              <MechanicalSwitch
                value={isLockoutNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("lockoutNotifications", val)}
                accessibilityLabel="Toggle lockout confirmations"
              />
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

              <MechanicalSwitch
                value={isMidnightNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("midnightResetNotifications", val)}
                accessibilityLabel="Toggle daily midnight reset report"
              />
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

              <MechanicalSwitch
                value={isStatusBarNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("statusBarNotification", val)}
                accessibilityLabel="Toggle status bar indicator"
              />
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

              <MechanicalSwitch
                value={downtime.enabled}
                onValueChange={(val) => updateDowntimeSetting({ ...downtime, enabled: val })}
                accessibilityLabel="Toggle scheduled downtime"
              />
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
                          HapticsService.pulse();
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
                          HapticsService.pulse();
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
                          HapticsService.pulse();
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
                          HapticsService.pulse();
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

        {/* ── 5. Category Bundle Limits ─────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              CATEGORY BUNDLE LIMITS
            </Text>
            <Layers size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-4 rounded-none">
            <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
              Enforce aggregate group allowances across all applications within a category.
            </Text>

            {[
              { key: "SOCIAL", label: "SOCIAL MEDIA", desc: "WhatsApp, Instagram, Twitter, Facebook, TikTok" },
              { key: "GAMES", label: "GAMING", desc: "All gaming and arcade applications" },
              { key: "MEDIA", label: "ENTERTAINMENT", desc: "YouTube, Netflix, Spotify, media players" },
              { key: "BROWSERS", label: "WEB BROWSERS", desc: "Chrome, Firefox, system browsers" },
            ].map((cat, idx) => {
              const currentLimitMs = settings.categoryLimits?.[cat.key] || 0;
              const currentHours = currentLimitMs / (3600 * 1000);

              return (
                <View
                  key={cat.key}
                  className={`flex-col gap-2 ${
                    idx > 0 ? "pt-3 border-t border-hairline/40 dark:border-hairline-dark/40" : ""
                  }`}
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="font-body-bold text-xs uppercase tracking-[0.08em] text-ink dark:text-bone">
                      {cat.label}
                    </Text>
                    <Text className="font-mono text-[10px] text-brass dark:text-brass-dark uppercase">
                      {currentLimitMs > 0 ? `${currentHours}h DAILY QUOTA` : "NO LIMIT"}
                    </Text>
                  </View>
                  <Text className="font-body text-[11px] text-ink-muted dark:text-bone-muted leading-tight">
                    {cat.desc}
                  </Text>

                  {/* Preset Quotas Dial */}
                  <View className="flex-row border border-hairline dark:border-hairline-dark rounded-none overflow-hidden mt-1">
                    {[
                      { label: "OFF", ms: 0 },
                      { label: "1H", ms: 3600000 },
                      { label: "2H", ms: 7200000 },
                      { label: "3H", ms: 10800000 },
                    ].map((preset, pIdx) => {
                      const isSelected = currentLimitMs === preset.ms;
                      return (
                        <TouchableOpacity
                          key={preset.label}
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
                            updateCategoryLimit(cat.key, preset.ms);
                          }}
                          className={`flex-1 py-1.5 items-center justify-center ${
                            isSelected
                              ? "bg-ink dark:bg-bone"
                              : "bg-paper dark:bg-espresso"
                          } ${pIdx > 0 ? "border-l border-hairline dark:border-hairline-dark" : ""}`}
                        >
                          <Text
                            className={`font-mono text-[10px] uppercase ${
                              isSelected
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
              );
            })}
          </View>
        </View>

        {/* ── 6. Protection & Security ───────────────────────────────────────────── */}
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
                Android Device Administrator protection prevents bypassing active app limits by uninstalling Blackout.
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
                Exempt Blackout from Android Doze to guarantee seamless background tracking and on-time midnight resets.
              </Text>
            </View>

            {/* System Permissions Link */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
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

        {/* ── 7. Maintenance ─────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2.5 mb-6">
          <View className="flex-row justify-between items-center px-1">
            <Text className="font-mono text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.05em]">
              MAINTENANCE
            </Text>
            <Trash2 size={14} strokeWidth={1.25} color={iconColor} />
          </View>

          <View className="border border-hairline dark:border-hairline-dark p-3.5 sm:p-4 bg-paper-surface dark:bg-espresso-surface flex-col gap-4 rounded-none">
            {/* Feedback alert if present */}
            {maintenanceNotice && (
              <View className="p-2 bg-brass/10 border border-brass/50 items-center">
                <Text className="text-[10px] font-mono-bold text-brass uppercase tracking-[0.08em]">
                  ✓ {maintenanceNotice}
                </Text>
              </View>
            )}

            {/* Auto-clean */}
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-1 min-w-0 pr-1">
                <Text numberOfLines={1} className="font-body-bold text-xs sm:text-sm uppercase tracking-[0.06em] sm:tracking-[0.1em] text-ink dark:text-bone">
                  AUTO-CLEAN UNINSTALLED APPS
                </Text>
                <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mt-1 leading-relaxed">
                  Automatically remove uninstalled applications from the tracked apps list.
                </Text>
              </View>

              <MechanicalSwitch
                value={isAutoCleanEnabled}
                onValueChange={updateAutoCleanSetting}
                accessibilityLabel="Toggle auto-clean uninstalled apps"
              />
            </View>

            {/* Backup & Restore */}
            <View className="flex-col pt-3 border-t border-hairline/40 dark:border-hairline-dark/40 gap-2">
              <Text className="font-body-bold text-xs uppercase tracking-[0.08em] text-ink dark:text-bone">
                DATA BACKUP & RESTORATION
              </Text>
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
                Export an offline encrypted JSON snapshot of your tracked rules and settings, or restore from a prior backup.
              </Text>
              <View className="flex-row gap-2 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingBackup}
                  onPress={handleExportBackup}
                  className="flex-1 py-2 px-2 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso flex-row items-center justify-center gap-1.5 active:bg-ink/5 dark:active:bg-bone/5"
                >
                  <Download size={13} color={iconColor} strokeWidth={1.5} />
                  <Text className="font-mono text-[10px] uppercase text-ink dark:text-bone">
                    {isExportingBackup ? "EXPORTING..." : "EXPORT BACKUP"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isRestoringBackup}
                  onPress={handleRestoreBackup}
                  className="flex-1 py-2 px-2 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso flex-row items-center justify-center gap-1.5 active:bg-ink/5 dark:active:bg-bone/5"
                >
                  <Upload size={13} color={iconColor} strokeWidth={1.5} />
                  <Text className="font-mono text-[10px] uppercase text-ink dark:text-bone">
                    {isRestoringBackup ? "RESTORING..." : "RESTORE BACKUP"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Diagnostic Logs Export */}
            <View className="flex-col pt-3 border-t border-hairline/40 dark:border-hairline-dark/40 gap-2">
              <Text className="font-body-bold text-xs uppercase tracking-[0.08em] text-ink dark:text-bone">
                DIAGNOSTIC LOGGING
              </Text>
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted leading-relaxed">
                Review size-capped rotating local logs for watchdog and accessibility troubleshooting.
              </Text>
              <View className="flex-row gap-2 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingLogs}
                  onPress={handleExportLogs}
                  className="flex-1 py-2 px-2 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso flex-row items-center justify-center gap-1.5 active:bg-ink/5 dark:active:bg-bone/5"
                >
                  <FileText size={13} color={iconColor} strokeWidth={1.5} />
                  <Text className="font-mono text-[10px] uppercase text-ink dark:text-bone">
                    {isExportingLogs ? "READING..." : "EXPORT LOGS"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleClearLogs}
                  className="py-2 px-3 border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso items-center justify-center active:bg-ink/5 dark:active:bg-bone/5"
                >
                  <Text className="font-mono text-[10px] uppercase text-stamp-red">
                    CLEAR
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* ── 8. System Status ───────────────────────────────────────────────────── */}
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

        {/* ── 9. About ───────────────────────────────────────────────────────────── */}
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
                  Blackout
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
    </View>
  );
};
