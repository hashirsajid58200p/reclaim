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
  const iconColor = isDark ? "#EDF2F8" : "#17212F";
  const mutedIconColor = isDark ? "#B3BECE" : "#526174";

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
    <View className="flex-1 bg-[#F5F7FA] dark:bg-[#11151B]">
      <NavigationHeader title="Settings" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        className="px-5 pt-4 flex-1"
      >
        {/* ── 1. Appearance ──────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Appearance
          </Text>

          <View className="flex-row border border-[#DFE5ED] dark:border-[#303C4D] rounded-[12px] overflow-hidden bg-white dark:bg-[#1A2029] p-1 gap-1">
            {themeOptions.map((item) => {
              const isSelected = settings.themeMode === item.mode;
              const IconComp = item.icon;

              return (
                <TouchableOpacity
                  key={item.mode}
                  activeOpacity={0.7}
                  onPress={() => {
                    HapticsService.tick();
                    updateThemeMode(item.mode);
                  }}
                  className={`flex-1 py-2 px-2 rounded-[10px] flex-row items-center justify-center gap-1.5 ${
                    isSelected
                      ? "bg-[#385D86] dark:bg-[#A3BFE1]"
                      : "bg-transparent active:bg-[#EAF0F6] dark:active:bg-[#202936]"
                  }`}
                >
                  <IconComp
                    size={16}
                    color={isSelected ? (isDark ? "#14283F" : "#FFFFFF") : mutedIconColor}
                    strokeWidth={2}
                  />
                  <Text
                    numberOfLines={1}
                    className={`text-[13px] ${
                      isSelected
                        ? "font-body-semibold text-white dark:text-[#14283F]"
                        : "font-body text-[#526174] dark:text-[#B3BECE]"
                    }`}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── 2. Focus and Limits ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Focus and limits
          </Text>

          {/* Grouped card for focus settings */}
          <Card className="p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px] flex-col">
            {/* Night Watch / Curfew */}
            <View className="flex-row items-center justify-between pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D] gap-3">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Night Watch curfew
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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
              <View className="pt-3 pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D] flex-col gap-3">
                {/* Active Days */}
                <View className="flex-col gap-1.5">
                  <Text className="text-[12px] font-body text-[#526174] dark:text-[#B3BECE]">
                    Active schedule
                  </Text>
                  <View className="flex-row border border-[#DFE5ED] dark:border-[#303C4D] rounded-[12px] overflow-hidden bg-[#F5F7FA] dark:bg-[#202936] p-1 gap-1">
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
                          className={`flex-1 py-1.5 rounded-[10px] items-center justify-center ${
                            isSelected
                              ? "bg-white dark:bg-[#1A2029] shadow-sm"
                              : "bg-transparent"
                          }`}
                        >
                          <Text
                            className={`text-[12px] capitalize ${
                              isSelected
                                ? "font-body-semibold text-[#17212F] dark:text-[#EDF2F8]"
                                : "font-body text-[#526174] dark:text-[#B3BECE]"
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
                <View className="flex-row gap-3">
                  <View className="flex-1 border border-[#DFE5ED] dark:border-[#303C4D] p-3 rounded-[12px] items-center bg-[#F5F7FA] dark:bg-[#202936]">
                    <Text className="text-[11px] font-body text-[#526174] dark:text-[#B3BECE] mb-1.5">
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
                        className="w-8 h-8 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] items-center justify-center"
                      >
                        <Text className="font-body text-[16px] text-[#17212F] dark:text-[#EDF2F8]">−</Text>
                      </TouchableOpacity>
                      <Text className="font-mono-bold text-[15px] text-[#17212F] dark:text-[#EDF2F8] min-w-[44px] text-center">
                        {String(downtime.startHour).padStart(2, "0")}:{String(downtime.startMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.startHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, startHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] items-center justify-center"
                      >
                        <Text className="font-body text-[16px] text-[#17212F] dark:text-[#EDF2F8]">+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View className="flex-1 border border-[#DFE5ED] dark:border-[#303C4D] p-3 rounded-[12px] items-center bg-[#F5F7FA] dark:bg-[#202936]">
                    <Text className="text-[11px] font-body text-[#526174] dark:text-[#B3BECE] mb-1.5">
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
                        className="w-8 h-8 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] items-center justify-center"
                      >
                        <Text className="font-body text-[16px] text-[#17212F] dark:text-[#EDF2F8]">−</Text>
                      </TouchableOpacity>
                      <Text className="font-mono-bold text-[15px] text-[#17212F] dark:text-[#EDF2F8] min-w-[44px] text-center">
                        {String(downtime.endHour).padStart(2, "0")}:{String(downtime.endMinute).padStart(2, "0")}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          const newH = (downtime.endHour + 1) % 24;
                          updateDowntimeSetting({ ...downtime, endHour: newH });
                        }}
                        className="w-8 h-8 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] items-center justify-center"
                      >
                        <Text className="font-body text-[16px] text-[#17212F] dark:text-[#EDF2F8]">+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* Category Limits Section */}
            <View className="pt-3 flex-col gap-3">
              <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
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
                    className={`flex-col gap-1.5 ${
                      idx > 0 ? "pt-2.5 border-t border-[#DFE5ED] dark:border-[#303C4D]" : ""
                    }`}
                  >
                    <View className="flex-row justify-between items-center">
                      <Text className="font-body text-[14px] text-[#17212F] dark:text-[#EDF2F8]">
                        {cat.label}
                      </Text>
                      <Text className="font-body-semibold text-[12px] text-[#385D86] dark:text-[#A3BFE1]">
                        {currentLimitMs > 0 ? `${currentHours}h quota` : "No limit"}
                      </Text>
                    </View>

                    <View className="flex-row border border-[#DFE5ED] dark:border-[#303C4D] rounded-[10px] overflow-hidden bg-[#F5F7FA] dark:bg-[#202936] p-0.5 gap-0.5 mt-0.5">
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
                            className={`flex-1 py-1 rounded-[8px] items-center justify-center ${
                              isSelected
                                ? "bg-[#385D86] dark:bg-[#A3BFE1]"
                                : "bg-transparent"
                            }`}
                          >
                            <Text
                              className={`text-[12px] ${
                                isSelected
                                  ? "font-body-semibold text-white dark:text-[#14283F]"
                                  : "font-body text-[#526174] dark:text-[#B3BECE]"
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
          </Card>
        </View>

        {/* ── 3. Notifications ───────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Notifications
          </Text>

          {!hasNotifPermission && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleRequestNotificationPermission}
              className="p-3.5 border border-[#A43C46]/30 dark:border-[#F0A6AF]/30 bg-[#FBECEE] dark:bg-[#3C252D] rounded-[16px] flex-row items-center justify-between"
            >
              <View className="flex-1 mr-3">
                <Text className="font-body-semibold text-[13px] text-[#A43C46] dark:text-[#F0A6AF]">
                  Notification permission needed
                </Text>
                <Text className="font-body text-[12px] text-[#A43C46]/90 dark:text-[#F0A6AF]/90 mt-0.5 leading-relaxed">
                  Enable alerts to receive warning notifications before an app locks.
                </Text>
              </View>
              <View className="px-3 py-1.5 bg-[#A43C46] dark:bg-[#F0A6AF] rounded-[10px]">
                <Text className="font-body-semibold text-[12px] text-white dark:text-[#14283F]">Grant</Text>
              </View>
            </TouchableOpacity>
          )}

          <Card className="p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px] flex-col gap-3.5">
            {/* 5-Minute Warning */}
            <View className="flex-row items-center justify-between gap-3 pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  5-minute warning alert
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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
            <View className="flex-row items-center justify-between gap-3 pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Lockout alert
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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
            <View className="flex-row items-center justify-between gap-3 pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Midnight reset notice
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Status bar indicator
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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

        {/* ── 4. Feedback ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Feedback
          </Text>

          <Card className="p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px]">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Tactile haptic feedback
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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

        {/* ── 5. Permissions and Diagnostics ─────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Permissions and diagnostics
          </Text>

          <Card className="p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px] flex-col gap-3.5">
            {/* Prevent Uninstalling */}
            <View className="flex-col pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-row items-center justify-between gap-3 mb-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8] flex-1">
                  Prevent uninstalling
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestDeviceAdmin}
                  className={`px-3 py-1.5 rounded-[10px] border ${
                    isAdminActive
                      ? "bg-[#E5EDF7] dark:bg-[#243A54] border-[#385D86]/30 dark:border-[#A3BFE1]/30"
                      : "border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936]"
                  }`}
                >
                  <Text
                    className={`font-body-semibold text-[12px] ${
                      isAdminActive
                        ? "text-[#27496F] dark:text-[#D7E7FC]"
                        : "text-[#17212F] dark:text-[#EDF2F8]"
                    }`}
                  >
                    {isAdminActive ? "Active" : "Activate"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
                Device Administrator status prevents bypassing active limits by deleting the app.
              </Text>
            </View>

            {/* Battery Optimization */}
            <View className="flex-col pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-row items-center justify-between gap-3 mb-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8] flex-1">
                  Battery optimization exemption
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRequestBatteryExemption}
                  disabled={isBatteryIgnored}
                  className={`px-3 py-1.5 rounded-[10px] border ${
                    isBatteryIgnored
                      ? "bg-[#E5EDF7] dark:bg-[#243A54] border-[#385D86]/30 dark:border-[#A3BFE1]/30"
                      : "border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936]"
                  }`}
                >
                  <Text
                    className={`font-body-semibold text-[12px] ${
                      isBatteryIgnored
                        ? "text-[#27496F] dark:text-[#D7E7FC]"
                        : "text-[#17212F] dark:text-[#EDF2F8]"
                    }`}
                  >
                    {isBatteryIgnored ? "Exempted" : "Request"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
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
              className="flex-row items-center justify-between pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]"
            >
              <View className="flex-1 pr-2">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  System permissions
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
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
                <Text className="font-body-medium text-[14px] text-[#17212F] dark:text-[#EDF2F8]">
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
                  <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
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
                  className="flex-row justify-between items-center py-1.5 border-b border-[#DFE5ED] dark:border-[#303C4D] last:border-b-0 gap-2"
                >
                  <Text numberOfLines={1} className="font-body text-[13px] text-[#17212F] dark:text-[#EDF2F8] flex-1">
                    {diagRow.label}
                  </Text>
                  <View className="flex-row items-center gap-2 shrink-0">
                    <View
                      className={`w-2 h-2 rounded-full ${
                        diagRow.active ? "bg-[#385D86] dark:bg-[#A3BFE1]" : "bg-[#A43C46] dark:bg-[#F0A6AF]"
                      }`}
                    />
                    <Text
                      className={`font-body-semibold text-[12px] ${
                        diagRow.active
                          ? "text-[#27496F] dark:text-[#D7E7FC]"
                          : "text-[#A43C46] dark:text-[#F0A6AF]"
                      }`}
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
                <View className="p-2.5 bg-[#E5EDF7] dark:bg-[#243A54] rounded-[10px] items-center mt-1">
                  <Text className="text-[12px] font-body-semibold text-[#27496F] dark:text-[#D7E7FC]">
                    ✓ {rearmedNotice}
                  </Text>
                </View>
              )}
            </View>
          </Card>
        </View>

        {/* ── 6. Backup and Maintenance ──────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            Backup and maintenance
          </Text>

          <Card className="p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px] flex-col gap-3.5">
            {maintenanceNotice && (
              <View className="p-2.5 bg-[#E5EDF7] dark:bg-[#243A54] rounded-[10px] items-center">
                <Text className="text-[12px] font-body-semibold text-[#27496F] dark:text-[#D7E7FC]">
                  ✓ {maintenanceNotice}
                </Text>
              </View>
            )}

            {/* Auto-clean */}
            <View className="flex-row items-center justify-between gap-3 pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
              <View className="flex-1 pr-1">
                <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Auto-clean uninstalled apps
                </Text>
                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mt-0.5 leading-relaxed">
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
            <View className="flex-col pb-3 border-b border-[#DFE5ED] dark:border-[#303C4D] gap-2">
              <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                Backup and restore
              </Text>
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
                Save an encrypted offline JSON backup of your tracked limits and settings.
              </Text>
              <View className="flex-row gap-2.5 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingBackup}
                  onPress={handleExportBackup}
                  className="flex-1 py-2.5 px-3 rounded-[10px] border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936] flex-row items-center justify-center gap-2"
                >
                  <Download size={15} color={iconColor} strokeWidth={2} />
                  <Text className="font-body-semibold text-[13px] text-[#17212F] dark:text-[#EDF2F8]">
                    {isExportingBackup ? "Exporting..." : "Export backup"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isRestoringBackup}
                  onPress={handleRestoreBackup}
                  className="flex-1 py-2.5 px-3 rounded-[10px] border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936] flex-row items-center justify-center gap-2"
                >
                  <Upload size={15} color={iconColor} strokeWidth={2} />
                  <Text className="font-body-semibold text-[13px] text-[#17212F] dark:text-[#EDF2F8]">
                    {isRestoringBackup ? "Restoring..." : "Restore"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Diagnostic Logs Export & Clear (destructive action placed last) */}
            <View className="flex-col gap-2">
              <Text className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                Diagnostic logs
              </Text>
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
                Inspect local watchdog activity and troubleshoot background services.
              </Text>
              <View className="flex-row gap-2.5 mt-1">
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isExportingLogs}
                  onPress={handleExportLogs}
                  className="flex-1 py-2.5 px-3 rounded-[10px] border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#202936] flex-row items-center justify-center gap-2"
                >
                  <FileText size={15} color={iconColor} strokeWidth={2} />
                  <Text className="font-body-semibold text-[13px] text-[#17212F] dark:text-[#EDF2F8]">
                    {isExportingLogs ? "Preparing..." : "Share logs"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleClearLogs}
                  className="py-2.5 px-4 rounded-[10px] border border-[#A43C46]/30 dark:border-[#F0A6AF]/30 bg-[#FBECEE] dark:bg-[#3C252D] items-center justify-center"
                >
                  <Trash2 size={15} color={isDark ? "#F0A6AF" : "#A43C46"} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
          </Card>
        </View>

        {/* ── 7. About ───────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-8">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5">
            About
          </Text>

          <Card className="flex-col p-4 bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D] rounded-[16px]">
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center gap-2.5">
                <Image
                  source={foregroundLogo}
                  style={{ width: 24, height: 24 }}
                  resizeMode="contain"
                />
                <Text className="font-body-semibold text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  Blackout
                </Text>
              </View>
              <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                v1.0.0
              </Text>
            </View>
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
              Offline-first digital wellbeing and screen-time management with zero telemetry.
            </Text>
          </Card>
        </View>
      </ScrollView>

      <BottomNavBar />
    </View>
  );
};
