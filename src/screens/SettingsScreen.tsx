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
import { UserAvatar } from "../components/ui/UserAvatar";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { Switch } from "../components/ui/MechanicalSwitch";
import { StatusPill } from "../components/ui/StatusPill";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { NativeBridge } from "../services/nativeBridge";
import { inferAppCategory } from "../services/storage";
import { sortCopy } from "../utils/sort";
import {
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
import { COLOR_THEMES, getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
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
  { label: "15m", ms: 15 * 60 * 1000 },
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
    effectiveTheme,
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
  const isDark = effectiveTheme === "dark";
  const resolvedTheme = resolveColorTheme(colorTheme);
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const accentInk = isDark ? tokens.accent : tokens.accentInk;
  const iconBadgeBg = isDark ? surfaces.elevated : tokens.accentContainer;
  const iconBadgeColor = accentInk;

  const renderIconBadge = (IconComp: LucideIcon) => (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: iconBadgeBg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <IconComp size={16} color={iconBadgeColor} strokeWidth={1.8} />
    </View>
  );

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

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string }> = [
    { mode: "system", label: "System" },
    { mode: "light", label: "Light" },
    { mode: "dark", label: "Dark" },
  ];

  const requiredGrantedCount = [
    permissions.usageStats,
    permissions.overlay,
    permissions.accessibility,
  ].filter(Boolean).length;
  const allRequiredGranted = requiredGrantedCount === 3;

  return (
    <View className="flex-1" style={{ backgroundColor: surfaces.canvas }}>
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <View
        className="px-5 pb-2"
        style={{
          backgroundColor: surfaces.canvas,
          paddingTop:
            Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0) + 18
              : Math.max(insets.top, 18),
        }}
      >
        <Text
          style={{
            fontFamily: "Inter-Bold",
            fontSize: 22,
            lineHeight: 28,
            color: surfaces.textPrimary,
            letterSpacing: -0.35,
          }}
        >
          Settings
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 82 + Math.max(insets.bottom, 12) }}
        className="px-5 pt-2 flex-1"
      >
        {/* ── 0. Profile Card ──────────────────────────────────────────────────── */}
        <SpringPressable
          haptic={isHapticEnabled ? "tick" : "none"}
          scaleTo={0.985}
          onPress={() => setCurrentScreen("profile")}
          accessibilityRole="button"
          accessibilityLabel="Edit profile and avatar"
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            marginBottom: 20,
          }}
        >
          <View className="flex-row items-center gap-3 flex-1 pr-2">
            <UserAvatar
              size={46}
              avatarId={settings.avatarId}
              userGender={settings.userGender}
              customAvatarUri={settings.customAvatarUri}
              colorTheme={resolvedTheme}
              isDark={isDark}
              tokens={tokens}
              showBorder
            />
            <View className="flex-1">
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 15.5,
                  lineHeight: 20,
                  color: surfaces.textPrimary,
                }}
              >
                {settings.userName?.trim() || "Your Profile"}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                  marginTop: 2,
                  color: surfaces.textSecondary,
                }}
              >
                Name, avatar & quick preferences
              </Text>
            </View>
          </View>
          <ChevronRight size={16} color={surfaces.textTertiary} strokeWidth={1.8} />
        </SpringPressable>

        {/* ── 1. Appearance ────────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
              fontSize: 13.5,
              lineHeight: 18,
              color: surfaces.textSecondary,
            }}
          >
            Appearance
          </Text>

          <View
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderWidth: 1,
              borderRadius: 16,
              padding: 14,
              gap: 14,
            }}
          >
            {/* Segmented Mode: System | Light | Dark */}
            <SlidingSegmentedControl
              options={themeOptions.map((item) => ({
                label: item.label,
                value: item.mode,
              }))}
              value={settings.themeMode}
              onChange={(mode) => updateThemeMode(mode)}
              containerStyle={{
                backgroundColor: surfaces.canvas,
                borderColor: surfaces.border,
              }}
              activeColor={tokens.accent}
              activeTextColor={tokens.onAccent}
              inactiveTextColor={surfaces.textSecondary}
              height={40}
              borderRadius={10}
              fontSize={13}
            />

            {/* Color Theme Swatches */}
            <View className="flex-col gap-2">
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  color: surfaces.textSecondary,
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
                        className="items-center justify-center mb-1.5"
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: themeDef.accentFill,
                          borderWidth: isSelected ? 2 : 1,
                          borderColor: isSelected ? surfaces.outline : surfaces.border,
                        }}
                      >
                        {isSelected && (
                          <Check
                            size={15}
                            color={themeDef.onAccentText}
                            strokeWidth={2.4}
                          />
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: isSelected ? surfaces.textPrimary : surfaces.textSecondary,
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
          </View>
        </View>

        {/* ── 2. Category Limits ───────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-5">
          <View className="flex-col px-0.5">
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 13.5,
                lineHeight: 18,
                color: surfaces.textSecondary,
              }}
            >
              Category limits
            </Text>
            <Text
              className="mt-0.5"
              style={{
                fontFamily: "Inter-Regular",
                fontSize: 12,
                lineHeight: 16,
                color: surfaces.textTertiary,
              }}
            >
              One daily limit for each app category
            </Text>
          </View>

          <View
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderWidth: 1,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            {CATEGORIES.map((cat, idx) => {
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
                  className="flex-row items-center justify-between py-3 px-3.5"
                  style={
                    !isLast
                      ? {
                          borderBottomWidth: 1,
                          borderBottomColor: surfaces.border,
                        }
                      : undefined
                  }
                >
                  <View className="flex-row items-center gap-3 flex-1 pr-2">
                    {renderIconBadge(cat.icon)}
                    <View className="flex-1">
                      <Text
                        style={{
                          fontFamily: "Inter-Medium",
                          fontSize: 14,
                          lineHeight: 19,
                          color: surfaces.textPrimary,
                        }}
                      >
                        {cat.label}
                      </Text>
                      {currentMs > 0 && (
                        <Text
                          className="mt-0.5"
                          style={{
                            fontFamily: "Inter-Regular",
                            fontSize: 12,
                            lineHeight: 16,
                            fontVariant: ["tabular-nums"],
                            color: surfaces.textSecondary,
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
                          fontFamily: currentMs > 0 ? "Inter-SemiBold" : "Inter-Regular",
                          fontSize: 12.5,
                          lineHeight: 16,
                          fontVariant: ["tabular-nums"],
                          color: currentMs > 0 ? accentInk : surfaces.textTertiary,
                        }}
                      >
                        {formatCategoryQuota(currentMs)}
                      </Text>
                    )}
                    <ChevronRight size={15} color={surfaces.textTertiary} strokeWidth={1.8} />
                  </View>
                </SpringPressable>
              );
            })}
          </View>
        </View>

        {/* ── 3. Notifications ─────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
              fontSize: 13.5,
              lineHeight: 18,
              color: surfaces.textSecondary,
            }}
          >
            Notifications
          </Text>

          <View
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderWidth: 1,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            {/* 5-minute warning */}
            <View
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(Bell)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    5-minute warning
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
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
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(VolumeX)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    App blocked alert
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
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
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(Calendar)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Daily reset notice
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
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
            <View className="flex-row items-center justify-between py-3 px-3.5 gap-3">
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(BarChart2)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Protection status
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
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
          </View>

          {notificationNotice && (
            <InlineNotice
              message={notificationNotice}
              onRetry={() => NativeBridge.requestNotificationPermission().then(() => refreshPermissions())}
            />
          )}
        </View>

        {/* ── 4. Preferences ───────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
              fontSize: 13.5,
              lineHeight: 18,
              color: surfaces.textSecondary,
            }}
          >
            Preferences
          </Text>

          <View
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderWidth: 1,
              borderRadius: 16,
              paddingVertical: 12,
              paddingHorizontal: 14,
            }}
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(Smartphone)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Vibration feedback
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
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
          </View>
        </View>

        {/* ── 5. App protection ────────────────────────────────────────────────── */}
        <View className="flex-col gap-2 mb-5">
          <Text
            className="px-0.5"
            style={{
              fontFamily: "Inter-SemiBold",
              fontSize: 13.5,
              lineHeight: 18,
              color: surfaces.textSecondary,
            }}
          >
            App protection
          </Text>

          <View
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderWidth: 1,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            {/* App Permissions */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => setCurrentScreen("permissions")}
              className="flex-row items-center justify-between py-3 px-3.5"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(Lock)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    App permissions
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
                    }}
                  >
                    Tracking, overlay, accessibility, battery
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: allRequiredGranted ? accentInk : tokens.warning,
                  }}
                >
                  {requiredGrantedCount} of 3 active
                </Text>
                <ChevronRight size={15} color={surfaces.textTertiary} strokeWidth={1.8} />
              </View>
            </SpringPressable>

            {/* Banking & Sensitive Apps Exclusions */}
            <SpringPressable
              haptic="none"
              scaleTo={0.985}
              onPress={handleOpenBankingModal}
              className="flex-row items-center justify-between py-3 px-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(CreditCard)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Banking & sensitive apps
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      color: surfaces.textSecondary,
                    }}
                  >
                    Focus exclusions; daily limits still apply
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: bankingExclusions.length > 0 ? "Inter-SemiBold" : "Inter-Regular",
                    fontSize: 12.5,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: bankingExclusions.length > 0 ? accentInk : surfaces.textTertiary,
                  }}
                >
                  {bankingExclusions.length > 0 ? `${bankingExclusions.length} excluded` : "None"}
                </Text>
                <ChevronRight size={15} color={surfaces.textTertiary} strokeWidth={1.8} />
              </View>
            </SpringPressable>
          </View>
        </View>

        {/* ── 6. About ─────────────────────────────────────────────────────────── */}
        <View
          style={{
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            marginBottom: 24,
            gap: 4,
          }}
        >
          <View className="flex-row items-center justify-between">
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 14.5,
                lineHeight: 19,
                color: surfaces.textPrimary,
              }}
            >
              Reclaim
            </Text>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: surfaces.canvas,
                borderWidth: 1,
                borderColor: surfaces.border,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 11.5,
                  lineHeight: 15,
                  fontVariant: ["tabular-nums"],
                  color: surfaces.textSecondary,
                }}
              >
                v{appVersion}
              </Text>
            </View>
          </View>

          <Text
            style={{
              fontFamily: "Inter-Regular",
              fontSize: 12,
              lineHeight: 16,
              color: surfaces.textSecondary,
            }}
          >
            100% on-device screen-time tracking and daily app limits
          </Text>
        </View>
      </ScrollView>

      {/* Category Limit Bottom Sheet Editor */}
      <RNModal
        transparent
        visible={editingCategory !== null}
        animationType="slide"
        onRequestClose={() => setEditingCategory(null)}
      >
        <TouchableWithoutFeedback onPress={() => setEditingCategory(null)}>
          <View className="flex-1 bg-black/55 justify-end">
            <TouchableWithoutFeedback>
              <View
                style={{
                  width: "100%",
                  backgroundColor: surfaces.surface,
                  borderColor: surfaces.border,
                  borderTopWidth: 1,
                  borderLeftWidth: 1,
                  borderRightWidth: 1,
                  borderTopLeftRadius: 22,
                  borderTopRightRadius: 22,
                  paddingHorizontal: 20,
                  paddingTop: 10,
                  paddingBottom: Math.max(insets.bottom, 20),
                  gap: 14,
                }}
              >
                {/* Grabber */}
                <View className="items-center">
                  <View
                    style={{
                      width: 36,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: surfaces.border,
                    }}
                  />
                </View>

                {/* Header */}
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-3 flex-1 pr-2">
                    {editingCategory ? renderIconBadge(editingCategory.icon) : null}
                    <View className="flex-1">
                      <Text
                        style={{
                          fontFamily: "Inter-Bold",
                          fontSize: 17,
                          lineHeight: 22,
                          color: surfaces.textPrimary,
                        }}
                      >
                        {editingCategory?.label}
                      </Text>
                      {(() => {
                        if (!editingCategory) return null;
                        const savedCap = settings.categoryLimits?.[editingCategory.key] || 0;
                        const usedToday = categoryUsageMap[editingCategory.key] || 0;
                        const isLockedNow = savedCap > 0 && usedToday >= savedCap;
                        const statusCopy =
                          savedCap > 0
                            ? isLockedNow
                              ? `${formatCategoryUsage(usedToday)} of ${formatCategoryQuota(savedCap)} · Locked today`
                              : `${formatCategoryUsage(usedToday)} of ${formatCategoryQuota(savedCap)} today`
                            : `${formatCategoryUsage(usedToday)} used today`;
                        return (
                          <Text
                            style={{
                              fontFamily: "Inter-Medium",
                              fontSize: 12,
                              lineHeight: 16,
                              fontVariant: ["tabular-nums"],
                              marginTop: 1,
                              color: isLockedNow ? accentInk : surfaces.textSecondary,
                            }}
                          >
                            {statusCopy}
                          </Text>
                        );
                      })()}
                    </View>
                  </View>

                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => setEditingCategory(null)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close category limit editor"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: surfaces.canvas,
                    }}
                  >
                    <X size={16} color={surfaces.textSecondary} strokeWidth={2} />
                  </SpringPressable>
                </View>

                {/* Presets Surface */}
                <View
                  style={{
                    backgroundColor: surfaces.canvas,
                    borderColor: surfaces.border,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 10,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {PRESET_DURATIONS.map((preset) => {
                    const isSelected = selectedCategoryMs === preset.ms;

                    return (
                      <SpringPressable
                        key={preset.label}
                        haptic={isHapticEnabled ? "tick" : "none"}
                        scaleTo={0.94}
                        onPress={() => setSelectedCategoryMs(preset.ms)}
                        style={{
                          minHeight: 38,
                          paddingHorizontal: 14,
                          borderRadius: 10,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: isSelected ? tokens.accent : surfaces.surface,
                          borderColor: isSelected ? tokens.accent : surfaces.border,
                          borderWidth: 1,
                          minWidth: "22%",
                          flexGrow: 1,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                            fontSize: 13,
                            lineHeight: 17,
                            fontVariant: ["tabular-nums"],
                            color: isSelected ? tokens.onAccent : surfaces.textSecondary,
                          }}
                        >
                          {preset.label}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </View>

                {/* Primary Save CTA */}
                <SpringPressable
                  haptic="none"
                  scaleTo={0.98}
                  onPress={handleSaveCategoryLimit}
                  style={{
                    backgroundColor: tokens.accent,
                    height: 48,
                    borderRadius: 14,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 15,
                      lineHeight: 20,
                      color: tokens.onAccent,
                    }}
                  >
                    Save limit
                  </Text>
                </SpringPressable>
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
        <View className="flex-1 justify-end bg-black/55">
          <TouchableWithoutFeedback onPress={closeBankingModal}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </TouchableWithoutFeedback>
          <View
            className="flex-col gap-3 max-h-[85%]"
            style={{
              backgroundColor: surfaces.surface,
              borderColor: surfaces.border,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
          >
            {/* Grabber */}
            <View className="items-center">
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: surfaces.border,
                }}
              />
            </View>

            {/* Header */}
            <View className="flex-row items-start justify-between">
              <View className="flex-1 pr-3">
                <Text
                  style={{
                    color: surfaces.textPrimary,
                    fontFamily: "Inter-Bold",
                    fontSize: 17,
                    lineHeight: 22,
                  }}
                >
                  Banking & sensitive apps
                </Text>
                <Text
                  style={{
                    color: surfaces.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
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
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: surfaces.canvas,
                }}
              >
                <X size={16} color={surfaces.textSecondary} strokeWidth={2} />
              </SpringPressable>
            </View>

            {/* Search */}
            <View
              className="flex-row items-center px-3"
              style={{
                height: 42,
                borderRadius: 12,
                backgroundColor: surfaces.canvas,
                borderColor: surfaces.border,
                borderWidth: 1,
              }}
            >
              <Search size={16} color={surfaces.textSecondary} strokeWidth={1.75} />
              <TextInput
                value={bankingSearch}
                onChangeText={setBankingSearch}
                placeholder="Search apps"
                placeholderTextColor={surfaces.textSecondary}
                className="flex-1 px-2"
                style={{
                  color: surfaces.textPrimary,
                  fontFamily: "Inter-Regular",
                  fontSize: 13.5,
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
                  <X size={16} color={surfaces.textSecondary} strokeWidth={1.75} />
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
                    color: surfaces.textSecondary,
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
                        color: surfaces.textSecondary,
                        fontFamily: "Inter-Regular",
                        fontSize: 12.5,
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
                      style={{ borderBottomColor: surfaces.border }}
                    >
                      <View className="flex-row items-center gap-3 flex-1 pr-3">
                        <AppIcon iconUri={item.iconUri} iconBase64={item.iconBase64} size={32} />
                        <Text
                          numberOfLines={1}
                          style={{
                            flex: 1,
                            color: surfaces.textPrimary,
                            fontFamily: "Inter-Medium",
                            fontSize: 14,
                            lineHeight: 19,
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
              scaleTo={0.98}
              onPress={closeBankingModal}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={{
                height: 48,
                borderRadius: 14,
                backgroundColor: tokens.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: tokens.onAccent, fontFamily: "Inter-SemiBold", fontSize: 15, lineHeight: 20 }}>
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
