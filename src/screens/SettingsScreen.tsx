import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal as RNModal,
  TouchableWithoutFeedback,
  TextInput,
  Image,
  FlatList,
} from "react-native";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { Switch } from "../components/ui/MechanicalSwitch";
import { Button } from "../components/ui/Button";
import { NativeBridge } from "../services/nativeBridge";
import {
  Monitor,
  Sun,
  Moon,
  Check,
  ChevronRight,
  X,
  MessageCircle,
  Gamepad2,
  Play,
  Globe,
  Bell,
  VolumeX,
  Calendar,
  BarChart2,
  Smartphone,
  Lock,
  Battery,
  CreditCard,
  Search,
  ShieldAlert,
} from "lucide-react-native";
import { ColorTheme, InstalledAppInfo } from "../types";
import { COLOR_THEMES } from "../theme/tokens";
import { HapticsService } from "../services/haptics";

let appVersion = "1.0.0";
try {
  const appJson = require("../../app.json");
  if (appJson?.expo?.version) {
    appVersion = appJson.expo.version;
  }
} catch {
  // Fallback to 1.0.0 if app.json unavailable
}

import { LucideIcon } from "lucide-react-native";

interface CategoryDef {
  key: string;
  label: string;
  icon: LucideIcon;
  desc: string;
}

const CATEGORIES: CategoryDef[] = [
  {
    key: "SOCIAL",
    label: "Social media",
    icon: MessageCircle,
    desc: "Instagram, WhatsApp, TikTok, X, Reddit",
  },
  {
    key: "GAMES",
    label: "Gaming",
    icon: Gamepad2,
    desc: "All installed gaming applications",
  },
  {
    key: "MEDIA",
    label: "Entertainment",
    icon: Play,
    desc: "YouTube, Netflix, Spotify, media apps",
  },
  {
    key: "BROWSERS",
    label: "Web browsers",
    icon: Globe,
    desc: "Chrome, Firefox, system web browsers",
  },
];

const PRESET_DURATIONS = [
  { label: "Off", ms: 0 },
  { label: "30m", ms: 30 * 60 * 1000 },
  { label: "1h", ms: 60 * 60 * 1000 },
  { label: "1h 30m", ms: 90 * 60 * 1000 },
  { label: "2h", ms: 120 * 60 * 1000 },
  { label: "3h", ms: 180 * 60 * 1000 },
  { label: "4h", ms: 240 * 60 * 1000 },
];

const formatCategoryQuota = (ms?: number): string => {
  if (!ms || ms <= 0) return "Off";
  const totalMin = Math.round(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
};

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateThemeMode,
    colorTheme,
    updateColorTheme,
    tokens,
    updateNotificationSetting,
    updateHapticSetting,
    updateCategoryLimit,
    permissions,
    refreshPermissions,
    setCurrentScreen,
    effectiveTheme,
    bankingExclusions,
    toggleBankingExclusion,
    isEnforcementPaused,
    pauseEnforcement,
    resumeEnforcement,
  } = useApp();

  const isDark = effectiveTheme === "dark";
  const iconColor = tokens.textPrimary;
  const mutedIconColor = tokens.textSecondary;

  const isWarningNotifEnabled = settings.warningNotifications !== false;
  const isLockoutNotifEnabled = settings.lockoutNotifications !== false;
  const isMidnightNotifEnabled = settings.midnightResetNotifications !== false;
  const isStatusBarNotifEnabled = settings.statusBarNotification !== false;
  const isHapticEnabled = settings.hapticFeedback !== false;

  // Category Limit Bottom Sheet Editor State
  const [editingCategory, setEditingCategory] = useState<CategoryDef | null>(null);
  const [selectedCategoryMs, setSelectedCategoryMs] = useState<number>(0);

  // Vibration Test State
  const [vibrationNotice, setVibrationNotice] = useState<string | null>(null);

  // Banking & Sensitive Apps Exclusions State
  const [showBankingModal, setShowBankingModal] = useState<boolean>(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [bankingSearch, setBankingSearch] = useState<string>("");
  const [deviceAdminNotice, setDeviceAdminNotice] = useState<string | null>(null);

  const handleOpenBankingModal = () => {
    if (isHapticEnabled) HapticsService.tick();
    NativeBridge.getInstalledAppsResult().then((res) => {
      setInstalledApps(res.apps);
    });
    setShowBankingModal(true);
  };

  const handleDeactivateDeviceAdmin = async () => {
    if (isHapticEnabled) HapticsService.stamp();
    await NativeBridge.removeDeviceAdmin();
    await refreshPermissions();
    setDeviceAdminNotice("Device administrator deactivated ✓");
    setTimeout(() => setDeviceAdminNotice(null), 3000);
  };

  // Safe migration check: permanently deactivate legacy Night Watch if ever set
  useEffect(() => {
    if (settings.downtime?.enabled) {
      NativeBridge.syncDowntimeSettings({
        enabled: false,
        startHour: 22,
        startMinute: 0,
        endHour: 6,
        endMinute: 0,
        activeDays: "everyday",
      });
    }
  }, [settings.downtime]);

  // Refresh permissions when returning from settings
  useEffect(() => {
    refreshPermissions();
  }, [refreshPermissions]);

  const handleOpenCategoryEditor = (cat: CategoryDef) => {
    if (isHapticEnabled) HapticsService.tick();
    const currentMs = settings.categoryLimits?.[cat.key] || 0;
    setSelectedCategoryMs(currentMs);
    setEditingCategory(cat);
  };

  const handleSaveCategoryLimit = async () => {
    if (!editingCategory) return;
    if (isHapticEnabled) HapticsService.pulse();
    await updateCategoryLimit(editingCategory.key, selectedCategoryMs);
    setEditingCategory(null);
  };

  const handleTestVibration = () => {
    if (!isHapticEnabled) {
      setVibrationNotice("Enable vibration feedback above to test.");
      setTimeout(() => setVibrationNotice(null), 3000);
      return;
    }
    HapticsService.test();
    setVibrationNotice("Vibration triggered ✓");
    setTimeout(() => setVibrationNotice(null), 2500);
  };

  const handleBatterySettings = async () => {
    if (isHapticEnabled) HapticsService.tick();
    await NativeBridge.requestIgnoreBatteryOptimization();
    setTimeout(refreshPermissions, 1000);
  };

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string; icon: any }> = [
    { mode: "system", label: "System", icon: Monitor },
    { mode: "light", label: "Light", icon: Sun },
    { mode: "dark", label: "Dark", icon: Moon },
  ];

  const currentThemeDef = COLOR_THEMES[colorTheme] || COLOR_THEMES.coral;
  const allPermissionsGranted =
    permissions.usageStats && permissions.overlay && permissions.accessibility;

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <View
        className="px-5 pt-12 pb-3"
        style={{
          backgroundColor: tokens.background,
        }}
      >
        <Text
          className="text-[28px]"
          style={{
            fontFamily: "WorkSans-Bold",
            color: tokens.textPrimary,
            letterSpacing: -0.5,
          }}
        >
          Settings
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        className="px-5 pt-2 flex-1"
      >
        {/* ── 1. Appearance ────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "WorkSans-SemiBold",
              color: tokens.textPrimary,
            }}
          >
            Appearance
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-3.5 rounded-[16px] flex-col gap-4"
          >
            {/* Segmented Mode: System | Light | Dark */}
            <View
              className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
              style={{
                backgroundColor: tokens.surfaceMuted,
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
                      if (isHapticEnabled) HapticsService.selection();
                      updateThemeMode(item.mode);
                    }}
                    className="flex-1 py-2 px-2 rounded-[10px] flex-row items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: isSelected
                        ? isDark
                          ? "rgba(255, 255, 255, 0.12)"
                          : tokens.surface
                        : "transparent",
                      minHeight: 44,
                    }}
                  >
                    <IconComp
                      size={15}
                      color={isSelected ? tokens.textPrimary : tokens.textSecondary}
                      strokeWidth={2}
                    />
                    <Text
                      numberOfLines={1}
                      className="text-[13px]"
                      style={{
                        fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                        color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                      }}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Color Theme Swatches */}
            <View className="flex-col gap-2">
              <Text
                className="text-[13px]"
                style={{
                  fontFamily: "WorkSans-Medium",
                  color: tokens.textSecondary,
                }}
              >
                Color theme
              </Text>

              <View className="flex-row items-center justify-between gap-1">
                {(Object.keys(COLOR_THEMES) as ColorTheme[]).map((key) => {
                  const themeDef = COLOR_THEMES[key];
                  const isSelected = colorTheme === key;

                  return (
                    <TouchableOpacity
                      key={key}
                      activeOpacity={0.8}
                      onPress={() => {
                        if (isHapticEnabled) HapticsService.selection();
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
                          elevation: isSelected ? 2 : 0,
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
            </View>

            {/* Theme Shades Preview Ramp */}
            <View
              className="flex-row items-center justify-between pt-3 px-1"
              style={{
                borderTopWidth: 1,
                borderTopColor: tokens.borderSubtle,
              }}
            >
              <Text
                className="text-[13px]"
                style={{
                  fontFamily: "WorkSans-Medium",
                  color: tokens.textSecondary,
                }}
              >
                {currentThemeDef.displayName} shades
              </Text>

              <View className="flex-row items-center gap-2">
                {tokens.shades.map((shadeHex, sIdx) => (
                  <View
                    key={`shade-${sIdx}`}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: shadeHex,
                      borderWidth: 1,
                      borderColor: tokens.borderSubtle,
                    }}
                  />
                ))}
              </View>
            </View>
          </Card>
        </View>

        {/* ── 2. Category Limits ───────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <View className="flex-col px-0.5">
            <Text
              className="text-[16px]"
              style={{
                fontFamily: "WorkSans-SemiBold",
                color: tokens.textPrimary,
              }}
            >
              Category limits
            </Text>
            <Text
              className="text-[13px] mt-0.5"
              style={{
                fontFamily: "WorkSans-Regular",
                color: tokens.textSecondary,
              }}
            >
              One daily limit for each app category.
            </Text>
          </View>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="rounded-[16px] overflow-hidden"
          >
            {CATEGORIES.map((cat, idx) => {
              const IconComp = cat.icon;
              const currentMs = settings.categoryLimits?.[cat.key] || 0;
              const isLast = idx === CATEGORIES.length - 1;

              return (
                <TouchableOpacity
                  key={cat.key}
                  activeOpacity={0.7}
                  onPress={() => handleOpenCategoryEditor(cat)}
                  className="flex-row items-center justify-between p-4"
                  style={
                    !isLast
                      ? {
                          borderBottomWidth: 1,
                          borderBottomColor: tokens.borderSubtle,
                        }
                      : undefined
                  }
                >
                  <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                    <IconComp size={20} color={tokens.textPrimary} strokeWidth={2} />
                    <Text
                      className="text-[15px] flex-1"
                      style={{
                        fontFamily: "WorkSans-Medium",
                        color: tokens.textPrimary,
                      }}
                    >
                      {cat.label}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-2">
                    <Text
                      className="text-[14px]"
                      style={{
                        fontFamily: currentMs > 0 ? "WorkSans-SemiBold" : "WorkSans-Regular",
                        color: currentMs > 0 ? tokens.accentInk : tokens.textSecondary,
                      }}
                    >
                      {formatCategoryQuota(currentMs)}
                    </Text>
                    <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </Card>
        </View>

        {/* ── 3. Notifications ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "WorkSans-SemiBold",
              color: tokens.textPrimary,
            }}
          >
            Notifications
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="rounded-[16px] overflow-hidden"
          >
            {/* 5-minute warning */}
            <View
              className="flex-row items-center justify-between p-4 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <Bell size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    5-minute warning
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Before your daily limit ends
                  </Text>
                </View>
              </View>

              <Switch
                value={isWarningNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("warningNotifications", val)}
                accessibilityLabel="Toggle 5-minute warning notifications"
              />
            </View>

            {/* App blocked alert */}
            <View
              className="flex-row items-center justify-between p-4 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <VolumeX size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    App blocked alert
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    When an app reaches its limit
                  </Text>
                </View>
              </View>

              <Switch
                value={isLockoutNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("lockoutNotifications", val)}
                accessibilityLabel="Toggle app blocked notifications"
              />
            </View>

            {/* Daily reset notice */}
            <View
              className="flex-row items-center justify-between p-4 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <Calendar size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Daily reset notice
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    When daily allowances reset
                  </Text>
                </View>
              </View>

              <Switch
                value={isMidnightNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("midnightResetNotifications", val)}
                accessibilityLabel="Toggle daily reset notifications"
              />
            </View>

            {/* Screen-time indicator */}
            <View className="flex-row items-center justify-between p-4 gap-3">
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <BarChart2 size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Screen-time indicator
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Show tracking status in notifications
                  </Text>
                </View>
              </View>

              <Switch
                value={isStatusBarNotifEnabled}
                onValueChange={(val) => updateNotificationSetting("statusBarNotification", val)}
                accessibilityLabel="Toggle status bar indicator"
              />
            </View>
          </Card>
        </View>

        {/* ── 4. Vibration ─────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "WorkSans-SemiBold",
              color: tokens.textPrimary,
            }}
          >
            Vibration
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col gap-3.5"
          >
            {/* Toggle Row */}
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <Smartphone size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Vibration feedback
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    For focus and limit actions.
                  </Text>
                </View>
              </View>

              <Switch
                value={isHapticEnabled}
                onValueChange={updateHapticSetting}
                accessibilityLabel="Toggle vibration feedback"
              />
            </View>

            {/* Test Vibration Button */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleTestVibration}
              className="w-full py-3 px-4 rounded-[12px] flex-row items-center justify-center gap-2 mt-1"
              style={{
                borderColor: isHapticEnabled ? tokens.accent : tokens.borderSubtle,
                borderWidth: 1.5,
                backgroundColor: "transparent",
                opacity: isHapticEnabled ? 1 : 0.45,
              }}
            >
              <Smartphone
                size={16}
                color={isHapticEnabled ? tokens.accentInk : tokens.textSecondary}
                strokeWidth={2}
              />
              <Text
                className="text-[14px]"
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  color: isHapticEnabled ? tokens.accentInk : tokens.textSecondary,
                }}
              >
                Test vibration
              </Text>
            </TouchableOpacity>

            {vibrationNotice && (
              <Text
                className="text-[12px] text-center"
                style={{
                  fontFamily: "WorkSans-Medium",
                  color: isHapticEnabled ? tokens.accentInk : tokens.textSecondary,
                }}
              >
                {vibrationNotice}
              </Text>
            )}
          </Card>
        </View>

        {/* ── 5. App Access ────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "WorkSans-SemiBold",
              color: tokens.textPrimary,
            }}
          >
            App access
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="rounded-[16px] overflow-hidden"
          >
            {/* App Permissions */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                if (isHapticEnabled) HapticsService.tick();
                setCurrentScreen("permissions");
              }}
              className="flex-row items-center justify-between p-4"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                <Lock size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    App permissions
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Tracking and app blocking
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2">
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: "WorkSans-Regular",
                    color: allPermissionsGranted ? tokens.accentInk : tokens.textSecondary,
                  }}
                >
                  {allPermissionsGranted ? "All granted" : "Review"}
                </Text>
                <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
              </View>
            </TouchableOpacity>

            {/* Battery Settings */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleBatterySettings}
              className="flex-row items-center justify-between p-4"
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                <Battery size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Battery settings
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Keep app blocking reliable
                  </Text>
                </View>
              </View>

              <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
            </TouchableOpacity>

            {/* Banking & Sensitive Apps Exclusions */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleOpenBankingModal}
              className="flex-row items-center justify-between p-4"
              style={{
                borderTopWidth: 1,
                borderTopColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                <CreditCard size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Banking & sensitive apps
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Exclude apps from enforcement & overlays
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2">
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: "WorkSans-Regular",
                    color: tokens.textSecondary,
                  }}
                >
                  {bankingExclusions.length > 0 ? `${bankingExclusions.length} excluded` : "None"}
                </Text>
                <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
              </View>
            </TouchableOpacity>

            {/* Pause Enforcement Switch */}
            <View
              className="flex-row items-center justify-between p-4"
              style={{
                borderTopWidth: 1,
                borderTopColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                <ShieldAlert size={20} color={isEnforcementPaused ? tokens.warning : tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Pause enforcement
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: isEnforcementPaused ? tokens.warning : tokens.textSecondary,
                    }}
                  >
                    {isEnforcementPaused ? "Blocking paused for banking" : "Temporarily suspend lockouts"}
                  </Text>
                </View>
              </View>

              <Switch
                value={isEnforcementPaused}
                onValueChange={(val) => {
                  if (isHapticEnabled) HapticsService.tick();
                  if (val) pauseEnforcement();
                  else resumeEnforcement();
                }}
                accessibilityLabel="Toggle pause enforcement"
              />
            </View>

            {/* Legacy Device Administrator (Finding 11) */}
            {permissions.deviceAdmin && (
              <View
                className="flex-row items-center justify-between p-4"
                style={{
                  borderTopWidth: 1,
                  borderTopColor: tokens.borderSubtle,
                  backgroundColor: tokens.surfaceMuted,
                }}
              >
                <View className="flex-1 pr-2">
                  <Text
                    className="text-[14px]"
                    style={{
                      fontFamily: "WorkSans-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Device administrator
                  </Text>
                  <Text
                    className="text-[11px] mt-0.5 leading-relaxed"
                    style={{
                      fontFamily: "WorkSans-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    No longer required by Blackout. Safe to deactivate.
                  </Text>
                  {deviceAdminNotice && (
                    <Text
                      className="text-[11px] mt-1 font-body-medium"
                      style={{ color: tokens.accentInk }}
                    >
                      {deviceAdminNotice}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleDeactivateDeviceAdmin}
                  className="px-3 py-1.5 rounded-[8px]"
                  style={{
                    backgroundColor: tokens.dangerContainer,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                  }}
                >
                  <Text
                    className="text-[12px]"
                    style={{
                      fontFamily: "WorkSans-SemiBold",
                      color: tokens.danger,
                    }}
                  >
                    Deactivate
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </Card>
        </View>

        {/* ── 6. About ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-8">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "WorkSans-SemiBold",
              color: tokens.textPrimary,
            }}
          >
            About
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
            }}
            className="p-4 rounded-[16px] flex-col gap-1.5"
          >
            <View className="flex-row items-center justify-between">
              <Text
                className="text-[16px]"
                style={{
                  fontFamily: "WorkSans-Bold",
                  color: tokens.textPrimary,
                }}
              >
                Blackout
              </Text>
              <Text
                className="text-[13px]"
                style={{
                  fontFamily: "WorkSans-Regular",
                  color: tokens.textSecondary,
                }}
              >
                {appVersion}
              </Text>
            </View>

            <Text
              className="text-[13px] mt-1"
              style={{
                fontFamily: "WorkSans-Regular",
                color: tokens.textSecondary,
              }}
            >
              Your attention, your choice.
            </Text>
            <Text
              className="text-[13px]"
              style={{
                fontFamily: "WorkSans-Regular",
                color: tokens.textSecondary,
              }}
            >
              Screen-time tracking and app limits.
            </Text>
          </Card>
        </View>
      </ScrollView>

      {/* Category Limit Bottom Sheet Editor */}
      <RNModal
        transparent
        visible={editingCategory !== null}
        animationType="fade"
        onRequestClose={() => setEditingCategory(null)}
      >
        <TouchableWithoutFeedback onPress={() => setEditingCategory(null)}>
          <View className="flex-1 bg-black/60 justify-end">
            <TouchableWithoutFeedback>
              <View
                className="w-full p-6 rounded-t-[24px]"
                style={{
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderTopWidth: 1,
                }}
              >
                {/* Drag Handle */}
                <View className="items-center mb-4">
                  <View
                    className="w-10 h-1.5 rounded-full"
                    style={{ backgroundColor: tokens.borderSubtle }}
                  />
                </View>

                {/* Header */}
                <View className="flex-row items-center justify-between mb-2">
                  <Text
                    className="text-[20px]"
                    style={{
                      fontFamily: "WorkSans-Bold",
                      color: tokens.textPrimary,
                    }}
                  >
                    {editingCategory?.label}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setEditingCategory(null)}
                    className="w-8 h-8 rounded-full items-center justify-center"
                    style={{
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    <X size={16} color={iconColor} />
                  </TouchableOpacity>
                </View>

                <Text
                  className="text-[13px] mb-4 leading-relaxed"
                  style={{
                    fontFamily: "WorkSans-Regular",
                    color: tokens.textSecondary,
                  }}
                >
                  One daily limit for {editingCategory?.label?.toLowerCase()}. Shared across apps in this category.
                </Text>

                {/* Presets Grid */}
                <View className="flex-row flex-wrap gap-2 mb-6">
                  {PRESET_DURATIONS.map((preset) => {
                    const isSelected = selectedCategoryMs === preset.ms;

                    return (
                      <TouchableOpacity
                        key={preset.label}
                        activeOpacity={0.7}
                        onPress={() => {
                          if (isHapticEnabled) HapticsService.tick();
                          setSelectedCategoryMs(preset.ms);
                        }}
                        className="py-2.5 px-4 rounded-[12px] items-center justify-center"
                        style={{
                          backgroundColor: isSelected ? tokens.accent : tokens.surfaceMuted,
                          borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                          borderWidth: 1,
                          minWidth: "22%",
                        }}
                      >
                        <Text
                          className="text-[14px]"
                          style={{
                            fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                            color: isSelected ? tokens.onAccent : tokens.textPrimary,
                          }}
                        >
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Actions: Save / Cancel */}
                <View className="flex-row gap-3">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setEditingCategory(null)}
                    className="flex-1 py-3 rounded-[12px] items-center justify-center"
                    style={{
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                      minHeight: 48,
                    }}
                  >
                    <Text
                      className="text-[15px]"
                      style={{
                        fontFamily: "WorkSans-SemiBold",
                        color: tokens.textSecondary,
                      }}
                    >
                      Cancel
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={handleSaveCategoryLimit}
                    className="flex-1 py-3 rounded-[12px] items-center justify-center"
                    style={{
                      backgroundColor: tokens.accent,
                      minHeight: 48,
                    }}
                  >
                    <Text
                      className="text-[15px]"
                      style={{
                        fontFamily: "WorkSans-SemiBold",
                        color: tokens.onAccent,
                      }}
                    >
                      Save
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </RNModal>

      {/* Banking & Sensitive Apps Exclusions Modal */}
      <RNModal
        visible={showBankingModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBankingModal(false)}
      >
        <View className="flex-1 justify-end bg-black/60">
          <View
            className="rounded-t-[28px] p-6 flex-col gap-4 max-h-[85%]"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopWidth: 1,
            }}
          >
            {/* Header */}
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-2">
                <Text
                  className="font-body-bold text-[18px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Banking & sensitive apps
                </Text>
                <Text
                  className="font-body text-[12px] mt-0.5"
                  style={{ color: tokens.textSecondary }}
                >
                  Excluded apps are never locked or intercepted.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowBankingModal(false)}
                className="w-8 h-8 rounded-full items-center justify-center"
                style={{ backgroundColor: tokens.surfaceMuted }}
              >
                <X size={18} color={tokens.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Search */}
            <View
              className="flex-row items-center rounded-[12px] px-3.5 h-11"
              style={{
                backgroundColor: tokens.background,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <Search size={18} color={tokens.textSecondary} />
              <TextInput
                value={bankingSearch}
                onChangeText={setBankingSearch}
                placeholder="Search banking or 2FA apps..."
                placeholderTextColor={tokens.textSecondary}
                className="flex-1 font-body text-[14px] py-2 px-2.5"
                style={{ color: tokens.textPrimary }}
              />
            </View>

            {/* Apps List */}
            <FlatList
              data={installedApps.filter(
                (a) =>
                  a.appName.toLowerCase().includes(bankingSearch.toLowerCase()) ||
                  a.packageName.toLowerCase().includes(bankingSearch.toLowerCase())
              )}
              keyExtractor={(item) => item.packageName}
              initialNumToRender={15}
              maxToRenderPerBatch={10}
              windowSize={5}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isExcluded = bankingExclusions.includes(item.packageName);
                return (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      if (isHapticEnabled) HapticsService.tick();
                      toggleBankingExclusion(item.packageName);
                    }}
                    className="flex-row items-center justify-between py-3 border-b"
                    style={{ borderBottomColor: tokens.borderSubtle }}
                  >
                    <View className="flex-row items-center gap-3 flex-1 pr-3">
                      {item.iconUri ? (
                        <Image
                          source={{ uri: item.iconUri }}
                          className="w-9 h-9 rounded-[10px]"
                          resizeMode="contain"
                        />
                      ) : item.iconBase64 ? (
                        <Image
                          source={{ uri: `data:image/png;base64,${item.iconBase64}` }}
                          className="w-9 h-9 rounded-[10px]"
                          resizeMode="contain"
                        />
                      ) : (
                        <View
                          className="w-9 h-9 rounded-[10px] items-center justify-center"
                          style={{ backgroundColor: tokens.surfaceMuted }}
                        >
                          <Text
                            className="font-body-semibold text-[14px]"
                            style={{ color: tokens.textPrimary }}
                          >
                            {item.appName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View className="flex-1">
                        <Text
                          numberOfLines={1}
                          className="font-body-medium text-[15px]"
                          style={{ color: tokens.textPrimary }}
                        >
                          {item.appName}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="font-body text-[11px]"
                          style={{ color: tokens.textSecondary }}
                        >
                          {item.packageName}
                        </Text>
                      </View>
                    </View>

                    <Switch
                      value={isExcluded}
                      onValueChange={() => {
                        if (isHapticEnabled) HapticsService.tick();
                        toggleBankingExclusion(item.packageName);
                      }}
                      accessibilityLabel={`Exclude ${item.appName}`}
                    />
                  </TouchableOpacity>
                );
              }}
            />

            <Button
              label="Done"
              variant="primary"
              onPress={() => setShowBankingModal(false)}
            />
          </View>
        </View>
      </RNModal>

      <BottomNavBar />
    </View>
  );
};
