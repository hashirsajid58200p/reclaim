import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal as RNModal,
  TouchableWithoutFeedback,
  TextInput,
  FlatList,
  Platform,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../components/ui/AppIcon";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { Switch } from "../components/ui/MechanicalSwitch";
import { Button } from "../components/ui/Button";
import { StatusPill } from "../components/ui/StatusPill";
import { InlineNotice } from "../components/ui/InlineNotice";
import { NativeBridge } from "../services/nativeBridge";
import { inferAppCategory } from "../services/storage";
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
  CreditCard,
  Search,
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
}

const CATEGORIES: CategoryDef[] = [
  {
    key: "SOCIAL",
    label: "Social media",
    icon: MessageCircle,
  },
  {
    key: "GAMES",
    label: "Gaming",
    icon: Gamepad2,
  },
  {
    key: "MEDIA",
    label: "Entertainment",
    icon: Play,
  },
  {
    key: "BROWSERS",
    label: "Web browsers",
    icon: Globe,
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

const formatCategoryUsage = (ms: number): string => {
  if (ms <= 0) return "0m";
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
    todayDeviceUsage,
    trackedApps,
  } = useApp();

  const insets = useSafeAreaInsets();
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

  // Notification permission feedback
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);

  // Vibration Test State
  const [vibrationNotice, setVibrationNotice] = useState<string | null>(null);

  // Banking & Sensitive Apps Exclusions State
  const [showBankingModal, setShowBankingModal] = useState<boolean>(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [bankingLoading, setBankingLoading] = useState<boolean>(false);
  const [bankingError, setBankingError] = useState<string | null>(null);
  const [bankingSearch, setBankingSearch] = useState<string>("");

  const categoryUsageMap = useMemo(() => {
    const trackedCategoryByPkg = new Map<string, string | undefined>();
    trackedApps.forEach((app) => trackedCategoryByPkg.set(app.packageName, app.category));
    const totals: Record<string, number> = {
      SOCIAL: 0,
      GAMES: 0,
      MEDIA: 0,
      BROWSERS: 0,
    };
    todayDeviceUsage.forEach((app) => {
      const cat = inferAppCategory(app.packageName, trackedCategoryByPkg.get(app.packageName));
      if (cat in totals) {
        totals[cat] += app.usedMs;
      }
    });
    return totals;
  }, [todayDeviceUsage, trackedApps]);

  const closeBankingModal = () => {
    setShowBankingModal(false);
    setBankingSearch("");
    setBankingError(null);
  };

  const handleOpenBankingModal = () => {
    if (isHapticEnabled) HapticsService.tick();
    setShowBankingModal(true);
    setBankingLoading(true);
    setBankingError(null);
    NativeBridge.getInstalledAppsResult()
      .then((res) => {
        if (res.status !== "success") {
          setBankingError(res.errorMessage || "Could not load installed apps");
        }
        setInstalledApps(res.apps);
      })
      .catch(() => {
        setBankingError("Could not load installed apps");
      })
      .finally(() => {
        setBankingLoading(false);
      });
  };

  const handleToggleNotification = async (
    key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications" | "statusBarNotification",
    enabled: boolean
  ) => {
    if (enabled) {
      const hasPerm = permissions.notifications || (await NativeBridge.hasNotificationPermission());
      if (!hasPerm) {
        const granted = await NativeBridge.requestNotificationPermission();
        await refreshPermissions();
        if (!granted) {
          setNotificationNotice("Allow notifications in system settings to turn alerts on");
          return;
        }
      }
    }
    setNotificationNotice(null);
    await updateNotificationSetting(key, enabled);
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
    if (!isHapticEnabled) return;
    HapticsService.test();
    setVibrationNotice("Test sent");
    setTimeout(() => setVibrationNotice(null), 2500);
  };

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string; icon: any }> = [
    { mode: "system", label: "System", icon: Monitor },
    { mode: "light", label: "Light", icon: Sun },
    { mode: "dark", label: "Dark", icon: Moon },
  ];

  const requiredGrantedCount = [
    permissions.usageStats,
    permissions.overlay,
    permissions.accessibility,
  ].filter(Boolean).length;
  const allRequiredGranted = requiredGrantedCount === 3;

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <View
        className="px-5 pb-3"
        style={{
          backgroundColor: tokens.background,
          paddingTop:
            Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
              : Math.max(insets.top, 20),
        }}
      >
        <Text
          className="text-[28px]"
          style={{
            fontFamily: "Inter-SemiBold",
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
              fontFamily: "Inter-SemiBold",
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
                        fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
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
                  fontFamily: "Inter-Medium",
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
                          borderWidth: isSelected ? 2 : 1,
                          borderColor: isSelected ? tokens.textPrimary : tokens.borderControl,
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
                          fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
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
          </Card>
        </View>

        {/* ── 2. Category Limits ───────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <View className="flex-col px-0.5">
            <Text
              className="text-[16px]"
              style={{
                fontFamily: "Inter-SemiBold",
                color: tokens.textPrimary,
              }}
            >
              Category limits
            </Text>
            <Text
              className="text-[13px] mt-0.5"
              style={{
                fontFamily: "Inter-Regular",
                color: tokens.textSecondary,
              }}
            >
              One daily limit for each app category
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
              const usedMs = categoryUsageMap[cat.key] || 0;
              const isCategoryLocked = currentMs > 0 && usedMs >= currentMs;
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
                    <View className="flex-1">
                      <Text
                        className="text-[15px]"
                        style={{
                          fontFamily: "Inter-Medium",
                          color: tokens.textPrimary,
                        }}
                      >
                        {cat.label}
                      </Text>
                      {currentMs > 0 && (
                        <Text
                          className="text-[12px] mt-0.5"
                          style={{
                            fontFamily: "Inter-Regular",
                            fontVariant: ["tabular-nums"],
                            color: tokens.textSecondary,
                          }}
                        >
                          {formatCategoryUsage(usedMs)} of {formatCategoryQuota(currentMs)} today
                        </Text>
                      )}
                    </View>
                  </View>

                  <View className="flex-row items-center gap-2">
                    {isCategoryLocked ? (
                      <StatusPill isLocked={true} label="Locked" />
                    ) : (
                      <Text
                        className="text-[14px]"
                        style={{
                          fontFamily: currentMs > 0 ? "Inter-SemiBold" : "Inter-Regular",
                          fontVariant: ["tabular-nums"],
                          color: currentMs > 0 ? tokens.accentInk : tokens.textSecondary,
                        }}
                      >
                        {formatCategoryQuota(currentMs)}
                      </Text>
                    )}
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
              fontFamily: "Inter-SemiBold",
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
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    5-minute warning
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Before your daily limit ends
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isWarningNotifEnabled}
                onValueChange={(val) => handleToggleNotification("warningNotifications", val)}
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
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    App blocked alert
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    When an app reaches its limit
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isLockoutNotifEnabled}
                onValueChange={(val) => handleToggleNotification("lockoutNotifications", val)}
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
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Daily reset notice
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    When daily allowances reset
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isMidnightNotifEnabled}
                onValueChange={(val) => handleToggleNotification("midnightResetNotifications", val)}
                accessibilityLabel="Toggle daily reset notifications"
              />
            </View>

            {/* Protection status */}
            <View className="flex-row items-center justify-between p-4 gap-3">
              <View className="flex-row items-center gap-3.5 flex-1 pr-1">
                <BarChart2 size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Protection status
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Ongoing status in notification shade
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isStatusBarNotifEnabled}
                onValueChange={(val) => handleToggleNotification("statusBarNotification", val)}
                accessibilityLabel="Toggle protection status notification"
              />
            </View>
          </Card>

          {notificationNotice && (
            <InlineNotice
              message={notificationNotice}
              onRetry={() => NativeBridge.requestNotificationPermission().then(() => refreshPermissions())}
            />
          )}
        </View>

        {/* ── 4. Vibration ─────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-6">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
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
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Vibration feedback
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    For focus and limit actions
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
              disabled={!isHapticEnabled}
              onPress={handleTestVibration}
              accessibilityRole="button"
              accessibilityState={{ disabled: !isHapticEnabled }}
              className="w-full py-3 px-4 rounded-[12px] flex-row items-center justify-center gap-2 mt-1"
              style={{
                borderColor: isHapticEnabled ? tokens.accent : tokens.borderSubtle,
                borderWidth: 1.5,
                backgroundColor: "transparent",
                opacity: isHapticEnabled ? 1 : 0.4,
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
                  fontFamily: "Inter-SemiBold",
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
                  fontFamily: "Inter-Medium",
                  color: tokens.accentInk,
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
              fontFamily: "Inter-SemiBold",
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
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    App permissions
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Tracking, overlay, accessibility, battery
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2">
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: "Inter-Regular",
                    fontVariant: ["tabular-nums"],
                    color: allRequiredGranted ? tokens.accentInk : tokens.warning,
                  }}
                >
                  {requiredGrantedCount} of 3 active
                </Text>
                <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
              </View>
            </TouchableOpacity>

            {/* Banking & Sensitive Apps Exclusions */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleOpenBankingModal}
              className="flex-row items-center justify-between p-4"
            >
              <View className="flex-row items-center gap-3.5 flex-1 pr-2">
                <CreditCard size={20} color={tokens.textPrimary} strokeWidth={2} />
                <View className="flex-1">
                  <Text
                    className="text-[15px]"
                    style={{
                      fontFamily: "Inter-Medium",
                      color: tokens.textPrimary,
                    }}
                  >
                    Banking & sensitive apps
                  </Text>
                  <Text
                    className="text-[12px] mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      color: tokens.textSecondary,
                    }}
                  >
                    Focus exclusions; daily limits still apply
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2">
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: "Inter-Regular",
                    fontVariant: ["tabular-nums"],
                    color: tokens.textSecondary,
                  }}
                >
                  {bankingExclusions.length > 0 ? `${bankingExclusions.length} excluded` : "None"}
                </Text>
                <ChevronRight size={16} color={mutedIconColor} strokeWidth={2} />
              </View>
            </TouchableOpacity>
          </Card>
        </View>

        {/* ── 6. About ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-8">
          <Text
            className="text-[16px] px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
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
                  fontFamily: "Inter-SemiBold",
                  color: tokens.textPrimary,
                }}
              >
                Blackout
              </Text>
              <Text
                className="text-[13px]"
                style={{
                  fontFamily: "Inter-Regular",
                  fontVariant: ["tabular-nums"],
                  color: tokens.textSecondary,
                }}
              >
                {appVersion}
              </Text>
            </View>

            <Text
              className="text-[13px] mt-1"
              style={{
                fontFamily: "Inter-Regular",
                color: tokens.textSecondary,
              }}
            >
              On-device screen-time tracking and daily app limits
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
                className="w-full p-6 rounded-t-[20px]"
                style={{
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderTopWidth: 1,
                  paddingBottom: Math.max(insets.bottom, 24),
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
                      fontFamily: "Inter-SemiBold",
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

                {(() => {
                  if (!editingCategory) return null;
                  const savedCap = settings.categoryLimits?.[editingCategory.key] || 0;
                  const usedToday = categoryUsageMap[editingCategory.key] || 0;
                  const isLockedNow = savedCap > 0 && usedToday >= savedCap;
                  const statusCopy =
                    savedCap > 0
                      ? isLockedNow
                        ? `${formatCategoryUsage(usedToday)} of ${formatCategoryQuota(savedCap)} today · Locked until 12:00 AM`
                        : `${formatCategoryUsage(usedToday)} of ${formatCategoryQuota(savedCap)} used today`
                      : `${formatCategoryUsage(usedToday)} used today · Shared across ${editingCategory.label.toLowerCase()} apps`;
                  return (
                    <Text
                      className="text-[13px] mb-4 leading-relaxed"
                      style={{
                        fontFamily: isLockedNow ? "Inter-Medium" : "Inter-Regular",
                        fontVariant: ["tabular-nums"],
                        color: isLockedNow ? tokens.accentInk : tokens.textSecondary,
                      }}
                    >
                      {statusCopy}
                    </Text>
                  );
                })()}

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
                            fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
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
                        fontFamily: "Inter-SemiBold",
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
                        fontFamily: "Inter-SemiBold",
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
        onRequestClose={closeBankingModal}
      >
        <View className="flex-1 justify-end bg-black/60">
          <View
            className="rounded-t-[20px] p-6 flex-col gap-4 max-h-[85%]"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 24),
            }}
          >
            {/* Header */}
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-2">
                <Text
                  className="font-body-semibold text-[18px]"
                  style={{ color: tokens.textPrimary }}
                >
                  Banking & sensitive apps
                </Text>
                <Text
                  className="font-body text-[12px] mt-0.5"
                  style={{ color: tokens.textSecondary }}
                >
                  Excluded from focus sessions; daily limits still apply
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeBankingModal}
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
                placeholder="Search apps"
                placeholderTextColor={tokens.textSecondary}
                className="flex-1 font-body text-[14px] py-2 px-2.5"
                style={{ color: tokens.textPrimary }}
              />
              {bankingSearch.length > 0 && (
                <TouchableOpacity
                  onPress={() => setBankingSearch("")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Clear search"
                >
                  <X size={16} color={tokens.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            {bankingError && (
              <InlineNotice message={bankingError} onRetry={handleOpenBankingModal} />
            )}

            {/* Apps List */}
            {bankingLoading ? (
              <View className="py-12 items-center justify-center">
                <ActivityIndicator size="small" color={tokens.accent} />
                <Text
                  className="font-body text-[13px] mt-3"
                  style={{ color: tokens.textSecondary }}
                >
                  Loading apps
                </Text>
              </View>
            ) : (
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
                ListEmptyComponent={
                  <View className="py-10 items-center justify-center">
                    <Text
                      className="font-body text-[13px] text-center"
                      style={{ color: tokens.textSecondary }}
                    >
                      No matching apps
                    </Text>
                  </View>
                }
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
                        <AppIcon iconUri={item.iconUri} iconBase64={item.iconBase64} />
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
                          toggleBankingExclusion(item.packageName);
                        }}
                        accessibilityLabel={`Exclude ${item.appName}`}
                      />
                    </TouchableOpacity>
                  );
                }}
              />
            )}

            <Button
              label="Done"
              variant="primary"
              onPress={closeBankingModal}
            />
          </View>
        </View>
      </RNModal>

      <BottomNavBar />
    </View>
  );
};
