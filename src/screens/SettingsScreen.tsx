import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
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
import { StatusPill } from "../components/ui/StatusPill";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { NativeBridge } from "../services/nativeBridge";
import { inferAppCategory } from "../services/storage";
import { sortCopy } from "../utils/sort";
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
  LucideIcon,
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
    bankingExclusions,
    toggleBankingExclusion,
    todayDeviceUsage,
    trackedApps,
  } = useApp();

  const insets = useSafeAreaInsets();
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

  // Banking & Sensitive Apps Exclusions State
  const [showBankingModal, setShowBankingModal] = useState<boolean>(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [bankingLoading, setBankingLoading] = useState<boolean>(false);
  const [bankingError, setBankingError] = useState<string | null>(null);
  const [bankingSearch, setBankingSearch] = useState<string>("");
  const isMountedRef = useRef(true);
  const bankingReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      bankingReqIdRef.current += 1;
    };
  }, []);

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
    bankingReqIdRef.current += 1;
    setShowBankingModal(false);
    setBankingLoading(false);
    setBankingSearch("");
    setBankingError(null);
  };

  const handleOpenBankingModal = () => {
    if (isHapticEnabled) HapticsService.tick();
    const reqId = ++bankingReqIdRef.current;
    setShowBankingModal(true);
    setBankingLoading(true);
    setBankingError(null);
    NativeBridge.getInstalledAppsResult()
      .then((res) => {
        if (!isMountedRef.current || reqId !== bankingReqIdRef.current) return;
        if (res.status !== "success") {
          setBankingError(res.errorMessage || "Could not load installed apps");
        }
        setInstalledApps(res.apps);
      })
      .catch(() => {
        if (!isMountedRef.current || reqId !== bankingReqIdRef.current) return;
        setBankingError("Could not load installed apps");
      })
      .finally(() => {
        if (!isMountedRef.current || reqId !== bankingReqIdRef.current) return;
        setBankingLoading(false);
      });
  };

  const sortedBankingApps = useMemo(() => {
    const excludedSet = new Set(bankingExclusions);
    const query = bankingSearch.trim().toLowerCase();
    const filtered = query
      ? installedApps.filter(
          (a) =>
            a.appName.toLowerCase().includes(query) ||
            a.packageName.toLowerCase().includes(query)
        )
      : installedApps;
    return sortCopy(filtered, (a, b) => {
      const aExcluded = excludedSet.has(a.packageName) ? 0 : 1;
      const bExcluded = excludedSet.has(b.packageName) ? 0 : 1;
      if (aExcluded !== bExcluded) return aExcluded - bExcluded;
      return a.appName.localeCompare(b.appName);
    });
  }, [installedApps, bankingExclusions, bankingSearch]);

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

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string; icon: LucideIcon }> = [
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
        className="px-5 pb-2"
        style={{
          backgroundColor: tokens.background,
          paddingTop:
            Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
              : Math.max(insets.top, 20),
        }}
      >
        <Text
          style={{
            fontFamily: "Inter-SemiBold",
            fontSize: 20,
            lineHeight: 26,
            color: tokens.textPrimary,
            letterSpacing: -0.3,
          }}
        >
          Settings
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 76 + Math.max(insets.bottom, 12) }}
        className="px-5 pt-2 flex-1"
      >
        {/* ── 1. Appearance ────────────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
              color: tokens.textSecondary,
            }}
          >
            Appearance
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
              padding: 12,
            }}
            className="flex-col gap-3"
          >
            {/* Segmented Mode: System | Light | Dark */}
            <SlidingSegmentedControl
              options={themeOptions.map((item) => {
                const IconComp = item.icon;
                const isSelected = settings.themeMode === item.mode;
                return {
                  label: item.label,
                  value: item.mode,
                  icon: (
                    <IconComp
                      size={14}
                      color={isSelected ? tokens.onAccentContainer : tokens.textSecondary}
                      strokeWidth={1.65}
                    />
                  ),
                };
              })}
              value={settings.themeMode}
              onChange={(mode) => updateThemeMode(mode)}
              activeColor={tokens.accentContainer}
              activeTextColor={tokens.onAccentContainer}
              inactiveTextColor={tokens.textSecondary}
              height={34}
              borderRadius={8}
            />

            {/* Color Theme Swatches */}
            <View className="flex-col gap-1.5">
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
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
                    <SpringPressable
                      key={key}
                      haptic={isHapticEnabled ? "tick" : "none"}
                      scaleTo={0.93}
                      onPress={() => updateColorTheme(key)}
                      accessibilityRole="button"
                      accessibilityLabel={`${themeDef.displayName} color theme`}
                      accessibilityState={{ selected: isSelected }}
                      className="flex-1 items-center justify-center py-0.5"
                      style={{ minHeight: 40, minWidth: 40 }}
                    >
                      <View
                        className="items-center justify-center mb-1"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: themeDef.accentFill,
                          borderWidth: isSelected ? 2 : 1,
                          borderColor: isSelected ? tokens.textPrimary : tokens.borderControl,
                        }}
                      >
                        {isSelected && (
                          <Check
                            size={14}
                            color={themeDef.onAccentText}
                            strokeWidth={2.2}
                          />
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                          fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                          fontSize: 11,
                          lineHeight: 15,
                        }}
                      >
                        {themeDef.displayName}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </View>
            </View>
          </Card>
        </View>

        {/* ── 2. Category Limits ───────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-5">
          <View className="flex-col px-0.5">
            <Text
              style={{
                fontFamily: "Inter-Medium",
                fontSize: 13,
                lineHeight: 18,
                color: tokens.textSecondary,
              }}
            >
              Category limits
            </Text>
            <Text
              className="mt-0.5"
              style={{
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 16,
                color: tokens.textTertiary,
              }}
            >
              One daily limit for each app category
            </Text>
          </View>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
            }}
            className="overflow-hidden"
          >
            {CATEGORIES.map((cat, idx) => {
              const IconComp = cat.icon;
              const currentMs = settings.categoryLimits?.[cat.key] || 0;
              const usedMs = categoryUsageMap[cat.key] || 0;
              const isCategoryLocked = currentMs > 0 && usedMs >= currentMs;
              const isLast = idx === CATEGORIES.length - 1;

              return (
                <SpringPressable
                  key={cat.key}
                  haptic="none"
                  scaleTo={0.985}
                  onPress={() => handleOpenCategoryEditor(cat)}
                  className="flex-row items-center justify-between py-2.5 px-3"
                  style={
                    !isLast
                      ? {
                          borderBottomWidth: 1,
                          borderBottomColor: tokens.borderSubtle,
                        }
                      : undefined
                  }
                >
                  <View className="flex-row items-center gap-3 flex-1 pr-2">
                    <IconComp size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                    <View className="flex-1">
                      <Text
                        style={{
                          fontFamily: "Inter-Medium",
                          fontSize: 13.5,
                          lineHeight: 18,
                          color: tokens.textPrimary,
                        }}
                      >
                        {cat.label}
                      </Text>
                      {currentMs > 0 && (
                        <Text
                          className="mt-0.5"
                          style={{
                            fontFamily: "Inter-Regular",
                            fontSize: 11.5,
                            lineHeight: 16,
                            fontVariant: ["tabular-nums"],
                            color: tokens.textSecondary,
                          }}
                        >
                          {formatCategoryUsage(usedMs)} of {formatCategoryQuota(currentMs)} today
                        </Text>
                      )}
                    </View>
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    {isCategoryLocked ? (
                      <StatusPill isLocked={true} label="Locked" />
                    ) : (
                      <Text
                        style={{
                          fontFamily: currentMs > 0 ? "Inter-Medium" : "Inter-Regular",
                          fontSize: 12,
                          lineHeight: 16,
                          fontVariant: ["tabular-nums"],
                          color: currentMs > 0 ? tokens.accentInk : tokens.textSecondary,
                        }}
                      >
                        {formatCategoryQuota(currentMs)}
                      </Text>
                    )}
                    <ChevronRight size={14} color={mutedIconColor} strokeWidth={1.65} />
                  </View>
                </SpringPressable>
              );
            })}
          </Card>
        </View>

        {/* ── 3. Notifications ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
              color: tokens.textSecondary,
            }}
          >
            Notifications
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
            }}
            className="overflow-hidden"
          >
            {/* 5-minute warning */}
            <View
              className="flex-row items-center justify-between py-2.5 px-3 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                <Bell size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    5-minute warning
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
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
              className="flex-row items-center justify-between py-2.5 px-3 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                <VolumeX size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    App blocked alert
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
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
              className="flex-row items-center justify-between py-2.5 px-3 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                <Calendar size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    Daily reset notice
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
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
            <View className="flex-row items-center justify-between py-2.5 px-3 gap-3">
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                <BarChart2 size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    Protection status
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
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

        {/* ── 4. Feedback ──────────────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
              color: tokens.textSecondary,
            }}
          >
            Feedback
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
              padding: 12,
            }}
          >
            {/* Toggle Row */}
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                <Smartphone size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    Vibration feedback
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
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
          </Card>
        </View>

        {/* ── 5. App protection ────────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
              color: tokens.textSecondary,
            }}
          >
            App protection
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
            }}
            className="overflow-hidden"
          >
            {/* App Permissions */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => setCurrentScreen("permissions")}
              className="flex-row items-center justify-between py-2.5 px-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: tokens.borderSubtle,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <Lock size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    App permissions
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
                      color: tokens.textSecondary,
                    }}
                  >
                    Tracking, overlay, accessibility, battery
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: allRequiredGranted ? tokens.accentInk : tokens.warning,
                  }}
                >
                  {requiredGrantedCount} of 3 active
                </Text>
                <ChevronRight size={14} color={mutedIconColor} strokeWidth={1.65} />
              </View>
            </SpringPressable>

            {/* Banking & Sensitive Apps Exclusions */}
            <SpringPressable
              haptic="none"
              scaleTo={0.985}
              onPress={handleOpenBankingModal}
              className="flex-row items-center justify-between py-2.5 px-3"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <CreditCard size={16} color={tokens.textPrimary} strokeWidth={1.65} />
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 13.5,
                      lineHeight: 18,
                      color: tokens.textPrimary,
                    }}
                  >
                    Banking & sensitive apps
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
                      color: tokens.textSecondary,
                    }}
                  >
                    Focus exclusions; daily limits still apply
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: bankingExclusions.length > 0 ? "Inter-Medium" : "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: tokens.textSecondary,
                  }}
                >
                  {bankingExclusions.length > 0 ? `${bankingExclusions.length} excluded` : "None"}
                </Text>
                <ChevronRight size={14} color={mutedIconColor} strokeWidth={1.65} />
              </View>
            </SpringPressable>
          </Card>
        </View>

        {/* ── 6. About ─────────────────────────────────────────────────────────── */}
        <View className="flex-col gap-1.5 mb-6">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-Medium",
              fontSize: 13,
              lineHeight: 18,
              color: tokens.textSecondary,
            }}
          >
            About
          </Text>

          <Card
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: 12,
              padding: 12,
            }}
            className="flex-col gap-1"
          >
            <View className="flex-row items-center justify-between">
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 13.5,
                  lineHeight: 18,
                  color: tokens.textPrimary,
                }}
              >
                Blackout
              </Text>
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  fontVariant: ["tabular-nums"],
                  color: tokens.textSecondary,
                }}
              >
                {appVersion}
              </Text>
            </View>

            <Text
              className="mt-0.5"
              style={{
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 16,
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
                className="w-full rounded-t-[14px]"
                style={{
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderTopWidth: 1,
                  paddingHorizontal: 16,
                  paddingTop: 10,
                  paddingBottom: Math.max(insets.bottom, 18),
                }}
              >
                {/* Drag Handle */}
                <View className="items-center mb-3">
                  <View
                    style={{
                      width: 32,
                      height: 3.5,
                      borderRadius: 2,
                      backgroundColor: tokens.borderSubtle,
                    }}
                  />
                </View>

                {/* Header */}
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 16,
                      lineHeight: 22,
                      color: tokens.textPrimary,
                    }}
                  >
                    {editingCategory?.label}
                  </Text>
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => setEditingCategory(null)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close category limit editor"
                    className="w-8 h-8 rounded-[8px] items-center justify-center"
                    style={{
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    <X size={16} color={iconColor} strokeWidth={1.65} />
                  </SpringPressable>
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
                      className="mb-3"
                      style={{
                        fontFamily: isLockedNow ? "Inter-Medium" : "Inter-Regular",
                        fontSize: 12,
                        lineHeight: 16,
                        fontVariant: ["tabular-nums"],
                        color: isLockedNow ? tokens.accentInk : tokens.textSecondary,
                      }}
                    >
                      {statusCopy}
                    </Text>
                  );
                })()}

                {/* Presets Grid */}
                <View className="flex-row flex-wrap gap-1.5 mb-4">
                  {PRESET_DURATIONS.map((preset) => {
                    const isSelected = selectedCategoryMs === preset.ms;

                    return (
                      <SpringPressable
                        key={preset.label}
                        haptic={isHapticEnabled ? "tick" : "none"}
                        scaleTo={0.94}
                        onPress={() => setSelectedCategoryMs(preset.ms)}
                        className="py-2 px-3 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: isSelected ? tokens.accent : tokens.background,
                          borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                          borderWidth: 1,
                          minWidth: "22%",
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                            fontSize: 12,
                            lineHeight: 16,
                            fontVariant: ["tabular-nums"],
                            color: isSelected ? tokens.onAccent : tokens.textPrimary,
                          }}
                        >
                          {preset.label}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </View>

                {/* Actions: Save / Cancel */}
                <View className="flex-row justify-end gap-2">
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.96}
                    onPress={() => setEditingCategory(null)}
                    className="rounded-[8px] items-center justify-center"
                    style={{
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                      paddingHorizontal: 16,
                      height: 38,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13,
                        lineHeight: 18,
                        color: tokens.textSecondary,
                      }}
                    >
                      Cancel
                    </Text>
                  </SpringPressable>

                  <SpringPressable
                    haptic="none"
                    scaleTo={0.96}
                    onPress={handleSaveCategoryLimit}
                    className="rounded-[8px] items-center justify-center"
                    style={{
                      backgroundColor: tokens.accent,
                      paddingHorizontal: 18,
                      height: 38,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13,
                        lineHeight: 18,
                        color: tokens.onAccent,
                      }}
                    >
                      Save
                    </Text>
                  </SpringPressable>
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
          <TouchableWithoutFeedback onPress={closeBankingModal}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </TouchableWithoutFeedback>
          <View
            className="rounded-t-[14px] flex-col gap-3 max-h-[85%]"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopWidth: 1,
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 18),
            }}
          >
            {/* Drag Handle */}
            <View className="items-center">
              <View
                style={{
                  width: 32,
                  height: 3.5,
                  borderRadius: 2,
                  backgroundColor: tokens.borderSubtle,
                }}
              />
            </View>

            {/* Header */}
            <View className="flex-row items-start justify-between">
              <View className="flex-1 pr-3">
                <Text
                  style={{
                    color: tokens.textPrimary,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 16,
                    lineHeight: 22,
                  }}
                >
                  Banking & sensitive apps
                </Text>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 16,
                    marginTop: 4,
                  }}
                >
                  Excludes apps from Focus sessions; daily limits still apply. Note: banking apps with OS-level accessibility checks may require temporarily pausing Accessibility in Android settings.
                </Text>
              </View>

              <SpringPressable
                haptic="tick"
                scaleTo={0.9}
                onPress={closeBankingModal}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close banking exclusions"
                className="w-8 h-8 rounded-[8px] items-center justify-center"
                style={{
                  backgroundColor: "transparent",
                  borderColor: tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
              </SpringPressable>
            </View>

            {/* Search */}
            <View
              className="flex-row items-center px-3"
              style={{
                height: 38,
                borderRadius: 8,
                backgroundColor: tokens.background,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <Search size={16} color={tokens.textSecondary} strokeWidth={1.65} />
              <TextInput
                value={bankingSearch}
                onChangeText={setBankingSearch}
                placeholder="Search apps"
                placeholderTextColor={tokens.textSecondary}
                className="flex-1 px-2"
                style={{
                  color: tokens.textPrimary,
                  fontFamily: "Inter-Regular",
                  fontSize: 13,
                  paddingVertical: 6,
                }}
              />
              {bankingSearch.length > 0 && (
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  onPress={() => setBankingSearch("")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Clear search"
                >
                  <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
                </SpringPressable>
              )}
            </View>

            {bankingError && (
              <InlineNotice message={bankingError} onRetry={handleOpenBankingModal} />
            )}

            {/* Apps List */}
            {bankingLoading ? (
              <View className="py-10 items-center justify-center">
                <ActivityIndicator size="small" color={tokens.accent} />
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    marginTop: 10,
                  }}
                >
                  Loading apps
                </Text>
              </View>
            ) : (
              <FlatList
                data={sortedBankingApps}
                extraData={bankingExclusions}
                keyExtractor={(item) => item.packageName}
                initialNumToRender={15}
                maxToRenderPerBatch={10}
                windowSize={5}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <View className="py-8 items-center justify-center">
                    <Text
                      style={{
                        color: tokens.textSecondary,
                        fontFamily: "Inter-Regular",
                        fontSize: 12,
                        lineHeight: 17,
                        textAlign: "center",
                      }}
                    >
                      No matching apps
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const isExcluded = bankingExclusions.includes(item.packageName);
                  return (
                    <SpringPressable
                      haptic={isHapticEnabled ? "tick" : "none"}
                      scaleTo={0.985}
                      onPress={() => toggleBankingExclusion(item.packageName)}
                      className="flex-row items-center justify-between py-2.5 border-b"
                      style={{ borderBottomColor: tokens.borderSubtle }}
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-3">
                        <AppIcon iconUri={item.iconUri} iconBase64={item.iconBase64} size={28} />
                        <Text
                          numberOfLines={1}
                          style={{
                            flex: 1,
                            color: tokens.textPrimary,
                            fontFamily: "Inter-Medium",
                            fontSize: 13.5,
                            lineHeight: 18,
                          }}
                        >
                          {item.appName}
                        </Text>
                      </View>

                      <Switch
                        value={isExcluded}
                        onValueChange={() => {
                          toggleBankingExclusion(item.packageName);
                        }}
                        accessibilityLabel={`Exclude ${item.appName}`}
                      />
                    </SpringPressable>
                  );
                }}
              />
            )}

            <SpringPressable
              haptic="tick"
              scaleTo={0.97}
              onPress={closeBankingModal}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={{
                height: 38,
                alignSelf: "center",
                paddingHorizontal: 24,
                borderRadius: 8,
                backgroundColor: tokens.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: tokens.onAccent, fontFamily: "Inter-SemiBold", fontSize: 13, lineHeight: 18 }}>
                Done
              </Text>
            </SpringPressable>
          </View>
        </View>
      </RNModal>

      <BottomNavBar />
    </View>
  );
};
