import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator } from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { Switch } from "../components/ui/MechanicalSwitch";
import { Button } from "../components/ui/Button";
import { NativeBridge } from "../services/nativeBridge";
import {
  Moon,
  Sun,
  Monitor,
  ShieldCheck,
  ChevronRight,
  Bell,
  RefreshCw,
  MoonStar,
  Vibrate,
  Layers,
  Download,
  Upload,
  FileText,
  Trash2,
  Check,
} from "lucide-react-native";
import { SystemDiagnostics, ColorTheme } from "../types";
import { COLOR_THEMES } from "../theme/tokens";
import { HapticsService } from "../services/haptics";
import { BackupService } from "../services/backupService";
import { BlackoutLog } from "../services/logger";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateThemeMode,
    colorTheme,
    updateColorTheme,
    tokens,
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
  const iconColor = tokens.textPrimary;
  const mutedIconColor = tokens.textSecondary;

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
    HapticsService.tick();
    setIsRefreshingDiag(true);
    try {
      const res = await NativeBridge.rearmDiagnostics();
      setDiagnostics(res);
      setRearmedNotice("All background services synchronized and running");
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
    HapticsService.tick();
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
    HapticsService.tick();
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
    HapticsService.tick();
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
    { mode: "system", label: "System", icon: Monitor },
    { mode: "light", label: "Light", icon: Sun },
    { mode: "dark", label: "Dark", icon: Moon },
  ];

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      <NavigationHeader title="Settings" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        className="px-5 pt-4 flex-1"
      >
        {/* ── 1. Appearance ──────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Appearance
          </Text>

          <View
            className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            {themeOptions.map((item) => {
              const isSelected = settings.themeMode === item.mode;
              const IconComp = item.icon;

              return (
                <TouchableOpacity
                  key={item.mode}
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.selection();
                    updateThemeMode(item.mode);
                  }}
                  className="flex-1 py-2 px-2 rounded-[10px] flex-row items-center justify-center gap-1.5"
                  style={{
                    backgroundColor: isSelected ? tokens.accent : "transparent",
                    minHeight: 48,
                  }}
                >
                  <IconComp
                    size={16}
                    color={isSelected ? tokens.onAccent : tokens.textSecondary}
                    strokeWidth={2}
                  />
                  <Text
                    numberOfLines={1}
                    className="text-[13px]"
                    style={{
                      fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                      color: isSelected ? tokens.onAccent : tokens.textSecondary,
                    }}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── 2. Color Theme ──────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Color theme
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-3.5 rounded-[16px]"
          >
            <View className="flex-row items-center justify-between gap-1">
              {(Object.keys(COLOR_THEMES) as ColorTheme[]).map((key) => {
                const themeDef = COLOR_THEMES[key];
                const isSelected = colorTheme === key;

                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.8}
                    onPress={() => {
                      HapticsService.selection();
                      updateColorTheme(key);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${themeDef.displayName} color theme`}
                    accessibilityState={{ selected: isSelected }}
                    className="flex-1 items-center justify-center py-1"
                    style={{ minHeight: 48, minWidth: 48 }}
                  >
                    <View
                      className="items-center justify-center mb-1.5"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: themeDef.accentFill,
                        borderWidth: isSelected ? 3 : 1,
                        borderColor: isSelected
                          ? isDark
                            ? "#FFFFFF"
                            : tokens.textPrimary
                          : tokens.borderControl,
                        elevation: isSelected ? 3 : 0,
                      }}
                    >
                      {isSelected && (
                        <Check
                          size={18}
                          color={themeDef.onAccentText}
                          strokeWidth={3}
                        />
                      )}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                        fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                        fontSize: 12,
                      }}
                    >
                      {themeDef.displayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>
        </View>

        {/* ── 3. Focus and Limits ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Focus and limits
          </Text>

          {/* Grouped card for focus settings */}
          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col"
          >
            {/* Night Watch / Curfew */}
            <View
              className="flex-row items-center justify-between pb-3 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Night Watch curfew
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Restrict tracked apps during designated evening and sleep hours.
                </Text>
              </View>

              <Switch
                value={downtime.enabled}
                onValueChange={(val) => updateDowntimeSetting({ ...downtime, enabled: val })}
                accessibilityLabel="Toggle scheduled downtime"
              />
            </View>

            {downtime.enabled && (
              <View
                className="pt-3 pb-3 flex-col gap-3"
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: tokens.borderSubtle,
                }}
              >
                {/* Active Days */}
                <View className="flex-col gap-1.5">
                  <Text
                    className="text-[12px] font-body"
                    style={{ color: tokens.textSecondary }}
                  >
                    Active schedule
                  </Text>
                  <View
                    className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
                    style={{
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    {(["everyday", "weekdays", "weekends"] as const).map((days) => {
                      const isSelected = downtime.activeDays === days;
                      return (
                        <TouchableOpacity
                          key={days}
                          activeOpacity={0.7}
                          onPress={() => {
                            HapticsService.tick();
                            updateDowntimeSetting({ ...downtime, activeDays: days });
                          }}
                          className="flex-1 py-1.5 rounded-[10px] items-center justify-center"
                          style={{
                            backgroundColor: isSelected ? tokens.surface : "transparent",
                          }}
                        >
                          <Text
                            className="text-[12px] capitalize"
                            style={{
                              fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                              color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                            }}
                          >
                            {days}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Start & End Times */}
                <View className="flex-row gap-3">
                  <View
                    className="flex-1 p-3 rounded-[12px] items-center"
                    style={{
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    <Text
                      className="text-[11px] font-body mb-1.5"
                      style={{ color: tokens.textSecondary }}
                    >
                      Curfew start
                    </Text>
                    <View className="flex-row items-center justify-center gap-2 w-full">
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.startHour + 23) % 24;
                          updateDowntimeSetting({ ...downtime, startHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <Text style={{ color: tokens.textPrimary, fontSize: 16 }}>{"−"}</Text>
                      </TouchableOpacity>
                      <Text
                        className="font-mono-bold text-[15px] min-w-[44px] text-center"
                        style={{ color: tokens.textPrimary }}
                      >
                        {String(downtime.startHour).padStart(2, "0")}:{String(downtime.startMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.startHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, startHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <Text style={{ color: tokens.textPrimary, fontSize: 16 }}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View
                    className="flex-1 p-3 rounded-[12px] items-center"
                    style={{
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    <Text
                      className="text-[11px] font-body mb-1.5"
                      style={{ color: tokens.textSecondary }}
                    >
                      Curfew end
                    </Text>
                    <View className="flex-row items-center justify-center gap-2 w-full">
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.endHour + 23) % 24;
                          updateDowntimeSetting({ ...downtime, endHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <Text style={{ color: tokens.textPrimary, fontSize: 16 }}>{"−"}</Text>
                      </TouchableOpacity>
                      <Text
                        className="font-mono-bold text-[15px] min-w-[44px] text-center"
                        style={{ color: tokens.textPrimary }}
                      >
                        {String(downtime.endHour).padStart(2, "0")}:{String(downtime.endMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.endHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, endHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <Text style={{ color: tokens.textPrimary, fontSize: 16 }}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* Category Limits Section */}
            <View className="pt-3 flex-col gap-3">
              <Text
                className="font-body-medium text-[15px]"
                style={{ color: tokens.textPrimary }}
              >
                Category bundle limits
              </Text>

              {[
                { key: "SOCIAL", label: "Social Media", desc: "Instagram, WhatsApp, TikTok, Twitter" },
                { key: "GAMES", label: "Gaming", desc: "All gaming applications" },
                { key: "MEDIA", label: "Entertainment", desc: "YouTube, Netflix, Spotify" },
                { key: "BROWSERS", label: "Web Browsers", desc: "Chrome, Firefox, system browsers" },
              ].map((cat, idx) => {
                const currentLimitMs = settings.categoryLimits?.[cat.key] || 0;
                const currentHours = currentLimitMs / (3600 * 1000);

                return (
                  <View
                    key={cat.key}
                    className="flex-col gap-1.5"
                    style={
                      idx > 0
                        ? {
                            paddingTop: 10,
                            borderTopWidth: 1,
                            borderTopColor: tokens.borderSubtle,
                          }
                        : undefined
                    }
                  >
                    <View className="flex-row justify-between items-center">
                      <Text
                        className="font-body text-[14px]"
                        style={{ color: tokens.textPrimary }}
                      >
                        {cat.label}
                      </Text>
                      <Text
                        className="font-body-semibold text-[12px]"
                        style={{ color: tokens.accentInk }}
                      >
                        {currentLimitMs > 0 ? `${currentHours}h quota` : "No limit"}
                      </Text>
                    </View>

                    <View
                      className="flex-row rounded-[10px] overflow-hidden p-0.5 gap-0.5 mt-0.5"
                      style={{
                        backgroundColor: tokens.surfaceMuted,
                        borderColor: tokens.borderSubtle,
                        borderWidth: 1,
                      }}
                    >
                      {[
                        { label: "Off", ms: 0 },
                        { label: "1h", ms: 3600000 },
                        { label: "2h", ms: 7200000 },
                        { label: "3h", ms: 10800000 },
                      ].map((preset) => {
                        const isSelected = currentLimitMs === preset.ms;
                        return (
                          <TouchableOpacity
                            key={preset.label}
                            activeOpacity={0.7}
                            onPress={() => {
                              HapticsService.tick();
                              updateCategoryLimit(cat.key, preset.ms);
                            }}
                            className="flex-1 py-1 rounded-[8px] items-center justify-center"
                            style={{
                              backgroundColor: isSelected ? tokens.accent : "transparent",
                            }}
                          >
                            <Text
                              className="text-[12px]"
                              style={{
                                fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                                color: isSelected ? tokens.onAccent : tokens.textSecondary,
                              }}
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
          </Card>
        </View>

        {/* ── 4. Notifications ───────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Notifications
          </Text>

          {!hasNotifPermission && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleRequestNotificationPermission}
              className="p-3.5 rounded-[16px] flex-row items-center justify-between"
              style={{
                backgroundColor: tokens.dangerContainer,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <View className="flex-1 mr-3">
                <Text
                  className="font-body-semibold text-[13px]"
                  style={{ color: tokens.danger }}
                >
                  Notification permission needed
                </Text>
                <Text
                  className="font-body text-[12px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.danger }}
                >
                  Enable alerts to receive warning notifications before an app locks.
                </Text>
              </View>
              <View
                className="px-3 py-1.5 rounded-[10px]"
                style={{ backgroundColor: tokens.danger }}
              >
                <Text
                  className="font-body-semibold text-[12px]"
                  style={{ color: "#FFFFFF" }}
                >
                  Grant
                </Text>
              </View>
            </TouchableOpacity>
          )}

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col gap-3.5"
          >
            {/* 5-Minute Warning */}
            <View
              className="flex-row items-center justify-between gap-3 pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  5-minute warning alert
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Heads-up alert 5 minutes before daily allowance expires.
                </Text>
              </View>

              <Switch
                value={isWarningNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("warningNotifications", val)}
                accessibilityLabel="Toggle warning notifications"
              />
            </View>

            {/* Lockout Alert */}
            <View
              className="flex-row items-center justify-between gap-3 pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Lockout alert
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Notice when an app consumes its daily limit and locks until midnight.
                </Text>
              </View>

              <Switch
                value={isLockoutNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("lockoutNotifications", val)}
                accessibilityLabel="Toggle lockout notifications"
              />
            </View>

            {/* Midnight Reset */}
            <View
              className="flex-row items-center justify-between gap-3 pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Midnight reset notice
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Notification at 12:00 AM as quotas reset for the new day.
                </Text>
              </View>

              <Switch
                value={isMidnightNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("midnightResetNotifications", val)}
                accessibilityLabel="Toggle midnight reset notifications"
              />
            </View>

            {/* Status Bar */}
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Status bar indicator
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Low-priority indicator showing active tracked apps and screen time.
                </Text>
              </View>

              <Switch
                value={isStatusBarNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("statusBarNotification", val)}
                accessibilityLabel="Toggle status bar indicator"
              />
            </View>
          </Card>
        </View>

        {/* ── 5. Feedback ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Feedback
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px]"
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Tactile haptic feedback
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Tactile vibrations on toggles, steppers, and limit enforcement.
                </Text>
              </View>

              <Switch
                value={isHapticEnabled}
                onValueChange={updateHapticSetting}
                accessibilityLabel="Toggle tactile haptic feedback"
              />
            </View>
          </Card>
        </View>

        {/* ── 6. Permissions and Diagnostics ─────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Permissions and diagnostics
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col gap-3.5"
          >
            {/* Prevent Uninstalling */}
            <View
              className="flex-col pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center justify-between gap-3 mb-1">
                <Text
                  className="font-body-medium text-[15px] flex-1"
                  style={{ color: tokens.textPrimary }}
                >
                  Prevent uninstalling
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestDeviceAdmin}
                  className="px-3 py-1.5 rounded-[10px]"
                  style={{
                    backgroundColor: isAdminActive ? tokens.accentContainer : tokens.surfaceMuted,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Text
                    className="font-body-semibold text-[12px]"
                    style={{
                      color: isAdminActive ? tokens.onAccentContainer : tokens.textPrimary,
                    }}
                  >
                    {isAdminActive ? "Active" : "Activate"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text
                className="font-body text-[13px] leading-relaxed"
                style={{ color: tokens.textSecondary }}
              >
                Device Administrator status prevents bypassing active limits by deleting the app.
              </Text>
            </View>

            {/* Battery Optimization */}
            <View
              className="flex-col pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center justify-between gap-3 mb-1">
                <Text
                  className="font-body-medium text-[15px] flex-1"
                  style={{ color: tokens.textPrimary }}
                >
                  Battery optimization exemption
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestBatteryExemption}
                  disabled={isBatteryIgnored}
                  className="px-3 py-1.5 rounded-[10px]"
                  style={{
                    backgroundColor: isBatteryIgnored ? tokens.accentContainer : tokens.surfaceMuted,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Text
                    className="font-body-semibold text-[12px]"
                    style={{
                      color: isBatteryIgnored ? tokens.onAccentContainer : tokens.textPrimary,
                    }}
                  >
                    {isBatteryIgnored ? "Exempted" : "Request"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text
                className="font-body text-[13px] leading-relaxed"
                style={{ color: tokens.textSecondary }}
              >
                Exempt Blackout from Android Doze to ensure steady background tracking and reliable resets.
              </Text>
            </View>

            {/* System Permissions Link */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                HapticsService.tick();
                setCurrentScreen("permissions");
              }}
              className="flex-row items-center justify-between pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-2">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  System permissions
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5"
                  style={{ color: tokens.textSecondary }}
                >
                  {permissions.usageStats &&
                  permissions.overlay &&
                  permissions.accessibility &&
                  permissions.deviceAdmin
                    ? "All required Android permissions granted"
                    : "Tap to review missing permissions"}
                </Text>
              </View>
              <ChevronRight size={18} strokeWidth={2} color={mutedIconColor} />
            </TouchableOpacity>

            {/* Diagnostics List */}
            <View className="flex-col gap-2 pt-1">
              <View className="flex-row items-center justify-between mb-1">
                <Text
                  className="font-body-medium text-[14px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Service status
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRefreshDiagnostics}
                  className="flex-row items-center gap-1.5"
                >
                  {isRefreshingDiag ? (
                    <ActivityIndicator size="small" color={mutedIconColor} />
                  ) : (
                    <RefreshCw size={12} strokeWidth={2} color={mutedIconColor} />
                  )}
                  <Text
                    className="font-body text-[12px]"
                    style={{ color: tokens.textSecondary }}
                  >
                    Refresh
                  </Text>
                </TouchableOpacity>
              </View>

              {[
                {
                  label: "Accessibility Service",
                  status: diagnostics?.isAccessibilityActive ? "Active" : "Offline",
                  active: diagnostics?.isAccessibilityActive,
                },
                {
                  label: "Midnight Reset Engine",
                  status: diagnostics?.nextMidnightTimestamp ? "Scheduled" : "Unscheduled",
                  active: !!diagnostics?.nextMidnightTimestamp,
                },
                {
                  label: "Night Watch Curfew",
                  status: diagnostics?.downtimeActive
                    ? "Active"
                    : settings.downtime?.enabled
                    ? "Armed"
                    : "Disabled",
                  active: settings.downtime?.enabled,
                },
                {
                  label: "Battery Optimization",
                  status: diagnostics?.isBatteryIgnored ? "Exempt" : "Restricted",
                  active: diagnostics?.isBatteryIgnored,
                },
              ].map((diagRow) => (
                <View
                  key={diagRow.label}
                  className="flex-row justify-between items-center py-1.5 gap-2"
                  style={{
                    borderBottomWidth: 1,
                    borderBottomColor: tokens.borderSubtle,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    className="font-body text-[13px] flex-1"
                    style={{ color: tokens.textPrimary }}
                  >
                    {diagRow.label}
                  </Text>
                  <View className="flex-row items-center gap-2 shrink-0">
                    <View
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: diagRow.active ? tokens.accent : tokens.danger,
                      }}
                    />
                    <Text
                      className="font-body-semibold text-[12px]"
                      style={{
                        color: diagRow.active ? tokens.accentInk : tokens.danger,
                      }}
                    >
                      {diagRow.status}
                    </Text>
                  </View>
                </View>
              ))}

              <View className="pt-2">
                <Button
                  label={isRefreshingDiag ? "Checking services..." : "Re-arm & verify services"}
                  variant="secondary"
                  loading={isRefreshingDiag}
                  onPress={handleRearmDiagnostics}
                />
              </View>

              {rearmedNotice && (
                <View
                  className="p-2.5 rounded-[10px] items-center mt-1"
                  style={{
                    backgroundColor: tokens.accentContainer,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Text
                    className="text-[12px] font-body-semibold"
                    style={{ color: tokens.onAccentContainer }}
                  >
                    ✓ {rearmedNotice}
                  </Text>
                </View>
              )}
            </View>
          </Card>
        </View>

        {/* ── 7. Backup and Maintenance ──────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            Backup and maintenance
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col gap-3.5"
          >
            {maintenanceNotice && (
              <View
                className="p-2.5 rounded-[10px] items-center"
                style={{
                  backgroundColor: tokens.accentContainer,
                  borderColor: tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  className="text-[12px] font-body-semibold"
                  style={{ color: tokens.onAccentContainer }}
                >
                  ✓ {maintenanceNotice}
                </Text>
              </View>
            )}

            {/* Auto-clean */}
            <View
              className="flex-row items-center justify-between gap-3 pb-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-1 pr-1">
                <Text
                  className="font-body-medium text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Auto-clean uninstalled apps
                </Text>
                <Text
                  className="font-body text-[13px] mt-0.5 leading-relaxed"
                  style={{ color: tokens.textSecondary }}
                >
                  Automatically remove uninstalled apps from your limits list.
                </Text>
              </View>

              <Switch
                value={isAutoCleanEnabled}
                onValueChange={updateAutoCleanSetting}
                accessibilityLabel="Toggle auto-clean uninstalled apps"
              />
            </View>

            {/* Backup & Restore */}
            <View
              className="flex-col pb-3 gap-2"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <Text
                className="font-body-medium text-[15px]"
                style={{ color: tokens.textPrimary }}
              >
                Backup and restore
              </Text>
              <Text
                className="font-body text-[13px] leading-relaxed"
                style={{ color: tokens.textSecondary }}
              >
                Save an offline JSON backup of your tracked limits and settings.
              </Text>
              <View className="flex-row gap-2.5 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingBackup}
                  onPress={handleExportBackup}
                  className="flex-1 py-2.5 px-3 rounded-[10px] flex-row items-center justify-center gap-2"
                  style={{
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Download size={15} color={iconColor} strokeWidth={2} />
                  <Text
                    className="font-body-semibold text-[13px]"
                    style={{ color: tokens.textPrimary }}
                  >
                    {isExportingBackup ? "Exporting..." : "Export backup"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isRestoringBackup}
                  onPress={handleRestoreBackup}
                  className="flex-1 py-2.5 px-3 rounded-[10px] flex-row items-center justify-center gap-2"
                  style={{
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Upload size={15} color={iconColor} strokeWidth={2} />
                  <Text
                    className="font-body-semibold text-[13px]"
                    style={{ color: tokens.textPrimary }}
                  >
                    {isRestoringBackup ? "Restoring..." : "Restore"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Diagnostic Logs Export & Clear (destructive action placed last) */}
            <View className="flex-col gap-2">
              <Text
                className="font-body-medium text-[15px]"
                style={{ color: tokens.textPrimary }}
              >
                Diagnostic logs
              </Text>
              <Text
                className="font-body text-[13px] leading-relaxed"
                style={{ color: tokens.textSecondary }}
              >
                Inspect local watchdog activity and troubleshoot background services.
              </Text>
              <View className="flex-row gap-2.5 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingLogs}
                  onPress={handleExportLogs}
                  className="flex-1 py-2.5 px-3 rounded-[10px] flex-row items-center justify-center gap-2"
                  style={{
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <FileText size={15} color={iconColor} strokeWidth={2} />
                  <Text
                    className="font-body-semibold text-[13px]"
                    style={{ color: tokens.textPrimary }}
                  >
                    {isExportingLogs ? "Preparing..." : "Share logs"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleClearLogs}
                  className="py-2.5 px-4 rounded-[10px] items-center justify-center"
                  style={{
                    backgroundColor: tokens.dangerContainer,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Trash2 size={15} color={tokens.danger} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
          </Card>
        </View>

        {/* ── 8. About ───────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-8">
          <Text
            className="font-body-semibold text-[16px] px-0.5"
            style={{ color: tokens.textPrimary }}
          >
            About
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="flex-col p-4 rounded-[16px]"
          >
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center gap-2.5">
                <Image
                  source={foregroundLogo}
                  style={{ width: 24, height: 24 }}
                  resizeMode="contain"
                />
                <Text
                  className="font-body-semibold text-[15px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Blackout
                </Text>
              </View>
              <Text
                className="font-body text-[12px]"
                style={{ color: tokens.textSecondary }}
              >
                v1.0.0
              </Text>
            </View>
            <Text
              className="font-body text-[13px] leading-relaxed"
              style={{ color: tokens.textSecondary }}
            >
              Offline-first digital wellbeing and screen-time management with zero telemetry.
            </Text>
          </Card>
        </View>
      </ScrollView>

      <BottomNavBar />
    </View>
  );
};
