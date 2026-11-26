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
  AppState,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../components/ui/AppIcon";
import { ReclaimLogo } from "../components/ui/ReclaimLogo";
import { useApp } from "../context/AppContext";
import { Switch } from "../components/ui/Switch";
import { Modal } from "../components/modals/Modal";
import { StatusPill } from "../components/ui/StatusPill";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { LIMIT_LOCKED_CAT_ASSETS } from "../constants/assets";
import { NativeBridge, RECLAIM_STATUS_CHANNEL_ID } from "../services/nativeBridge";
import { inferAppCategory } from "../services/storage";
import { sortCopy } from "../utils/sort";
import {
  AlarmIcon,
  BankIcon,
  BatteryChargingIcon,
  BellRingingIcon,
  CaretRightIcon,
  ChatCircleDotsIcon,
  ClockCountdownIcon,
  FilmStripIcon,
  GameControllerIcon,
  GlobeIcon,
  HeartbeatIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  SparkleIcon,
  TimerIcon,
  VibrateIcon,
  XIcon,
  type Icon,
} from "phosphor-react-native";
import {
  AccessibilityServiceStatus,
  ColorTheme,
  ExternalAccessibilityServiceInfo,
  InstalledAppInfo,
} from "../types";
import { COLOR_THEMES, getThemeShades, getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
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
  icon: Icon;
}

const CATEGORIES: CategoryDef[] = [
  {
    key: "SOCIAL",
    label: "Social media",
    icon: ChatCircleDotsIcon,
  },
  {
    key: "GAMES",
    label: "Gaming",
    icon: GameControllerIcon,
  },
  {
    key: "MEDIA",
    label: "Entertainment",
    icon: FilmStripIcon,
  },
  {
    key: "BROWSERS",
    label: "Web browsers",
    icon: GlobeIcon,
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
    setBankingExclusion,
    todayDeviceUsage,
    trackedApps,
    enforcementMode,
    updateEnforcementMode,
    dynamicIconEnabled,
    updateDynamicIconEnabled,
  } = useApp();

  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const resolvedTheme = resolveColorTheme(colorTheme);
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const accentInk = isDark ? tokens.accent : tokens.accentInk;

  const renderIconBadge = (IconComp: Icon) => (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 11,
        backgroundColor: tokens.accent,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <IconComp size={17} color={tokens.onAccent} weight="fill" />
    </View>
  );

  const isWarningNotifEnabled = settings.warningNotifications !== false;
  const isLockoutNotifEnabled = settings.lockoutNotifications !== false;
  const isMidnightNotifEnabled = settings.midnightResetNotifications !== false;
  const isHapticEnabled = settings.hapticFeedback !== false;

  // Category Limit Bottom Sheet Editor State
  const [editingCategory, setEditingCategory] = useState<CategoryDef | null>(null);
  const [selectedCategoryMs, setSelectedCategoryMs] = useState<number>(0);
  const [lockedCategoryDialog, setLockedCategoryDialog] = useState<{
    title: string;
    description: string;
    isLocked: boolean;
  } | null>(null);

  // Notification permission feedback
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);

  // Banking & Sensitive Apps Exclusions State
  const [showBankingModal, setShowBankingModal] = useState<boolean>(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [bankingLoading, setBankingLoading] = useState<boolean>(false);
  const [bankingError, setBankingError] = useState<string | null>(null);
  const [bankingSearch, setBankingSearch] = useState<string>("");
  const [isBankingSearchFocused, setIsBankingSearchFocused] = useState<boolean>(false);
  const [otherAccessibilityServices, setOtherAccessibilityServices] = useState<ExternalAccessibilityServiceInfo[]>([]);
  const [accessibilityStatus, setAccessibilityStatus] = useState<AccessibilityServiceStatus | null>(null);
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
      const cat = inferAppCategory(
        app.packageName,
        trackedCategoryByPkg.get(app.packageName) || app.category
      );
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
    NativeBridge.getOtherEnabledAccessibilityServices()
      .then((services) => {
        if (isMountedRef.current) setOtherAccessibilityServices(services);
      })
      .catch(() => {});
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
    key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications",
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

  // Refresh permissions & protection diagnostics when returning from settings
  useEffect(() => {
    const syncDiagnostics = () => {
      refreshPermissions();
      NativeBridge.getOtherEnabledAccessibilityServices()
        .then((services) => {
          if (isMountedRef.current) setOtherAccessibilityServices(services);
        })
        .catch(() => {});
      NativeBridge.getAccessibilityServiceStatus()
        .then((status) => {
          if (isMountedRef.current) setAccessibilityStatus(status);
        })
        .catch(() => {});
    };

    syncDiagnostics();
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        syncDiagnostics();
      }
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  const handleOpenCategoryEditor = (cat: CategoryDef) => {
    const currentMs = settings.categoryLimits?.[cat.key] || 0;
    const usedMs = categoryUsageMap[cat.key] || 0;
    if (currentMs > 0 && usedMs >= currentMs) {
      if (isHapticEnabled) HapticsService.stamp();
      setLockedCategoryDialog({
        title: `${cat.label} is locked`,
        description: "Daily category limit reached. Editable again tomorrow at 12:00 AM.",
        isLocked: true,
      });
      return;
    }
    if (isHapticEnabled) HapticsService.tick();
    setSelectedCategoryMs(currentMs);
    setEditingCategory(cat);
  };

  const handleSaveCategoryLimit = async () => {
    if (!editingCategory) return;
    if (isHapticEnabled) HapticsService.pulse();
    const targetCat = editingCategory;
    const res = await updateCategoryLimit(targetCat.key, selectedCategoryMs);
    if (!isMountedRef.current) return;
    setEditingCategory(null);
    if (!res.success) {
      setLockedCategoryDialog({
        title: res.code === "LOCKED" ? `${targetCat.label} is locked` : "Could not update limit",
        description:
          res.error ||
          (res.code === "LOCKED"
            ? "Daily category limit reached. Editable again tomorrow at 12:00 AM."
            : "Please try again."),
        isLocked: res.code === "LOCKED",
      });
    }
  };

  const themeOptions: Array<{ mode: "system" | "light" | "dark"; label: string }> = [
    { mode: "system", label: "System" },
    { mode: "light", label: "Light" },
    { mode: "dark", label: "Dark" },
  ];

  const isInstantMode = enforcementMode === "instant_accessibility";
  const requiredPermsList = isInstantMode
    ? [permissions.usageStats, permissions.overlay, permissions.accessibility]
    : [permissions.usageStats, permissions.overlay];
  const requiredTotalCount = requiredPermsList.length;
  const requiredGrantedCount = requiredPermsList.filter(Boolean).length;
  const allRequiredGranted = requiredGrantedCount === requiredTotalCount;
  const externalA11yNames = otherAccessibilityServices.map((s) => s.label || s.packageName).join(", ");

  return (
    <View className="flex-1" style={{ backgroundColor: surfaces.canvas }}>
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <View
        className="px-5 pb-2"
        style={{
          backgroundColor: surfaces.canvas,
          paddingTop:
            (Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0)
              : insets.top) + 16,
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
        contentContainerStyle={{ paddingBottom: 108 + Math.max(insets.bottom, 12) }}
        className="px-5 pt-2 flex-1"
      >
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

            {/* Color Theme Picker (Icon + Shades Preview, Glacier first) */}
            <View className="flex-col gap-2">
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  color: surfaces.textSecondary,
                }}
              >
                Color theme & app icon
              </Text>

              <View className="flex-row items-stretch justify-between" style={{ gap: 6 }}>
                {(Object.keys(COLOR_THEMES) as ColorTheme[]).map((key) => {
                  const themeDef = COLOR_THEMES[key];
                  const isSelected = resolvedTheme === key;
                  const shades = getThemeShades(key, isDark);

                  return (
                    <SpringPressable
                      key={key}
                      haptic={isHapticEnabled ? "tick" : "none"}
                      scaleTo={0.94}
                      onPress={() => updateColorTheme(key)}
                      accessibilityRole="button"
                      accessibilityLabel={`${themeDef.displayName} color theme`}
                      accessibilityState={{ selected: isSelected }}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingVertical: 8,
                        paddingHorizontal: 4,
                        borderRadius: 12,
                        backgroundColor: isSelected ? themeDef.accentFill : surfaces.canvas,
                        borderWidth: isSelected ? 0 : 1,
                        borderColor: isSelected ? "transparent" : surfaces.border,
                        gap: 6,
                      }}
                    >
                      <ReclaimLogo
                        size={30}
                        colorTheme={key}
                        framed
                        framedBorder={!isSelected}
                        accessible={false}
                      />

                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        style={{
                          color: isSelected ? themeDef.onAccentText : surfaces.textSecondary,
                          fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                          fontSize: 10.5,
                          lineHeight: 14,
                          includeFontPadding: false,
                        }}
                      >
                        {themeDef.displayName}
                      </Text>

                      <View
                        style={{
                          width: "84%",
                          maxWidth: 44,
                          height: 5,
                          borderRadius: 3,
                          flexDirection: "row",
                          overflow: "hidden",
                          borderWidth: 1,
                          borderColor: isSelected ? `${themeDef.onAccentText}33` : surfaces.border,
                        }}
                      >
                        {shades.map((hex, i) => (
                          <View key={i} style={{ flex: 1, backgroundColor: hex }} />
                        ))}
                      </View>
                    </SpringPressable>
                  );
                })}
              </View>
            </View>

            {/* Opt-in Dynamic App Icon */}
            <View
              className="flex-row items-center justify-between pt-3 gap-3"
              style={{
                borderTopWidth: 1,
                borderTopColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(SparkleIcon)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Dynamic app icon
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
                    Match launcher icon to theme (may restart launcher on some phones)
                  </Text>
                </View>
              </View>

              <Switch
                value={dynamicIconEnabled}
                onValueChange={updateDynamicIconEnabled}
                accessibilityLabel="Toggle dynamic app icon"
              />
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
              Set one shared daily cap for all apps in a category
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
                  accessibilityRole="button"
                  accessibilityLabel={`${cat.label}, ${isCategoryLocked ? "Locked" : formatCategoryQuota(currentMs)}`}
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
                    <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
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
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.99}
              onPress={() => void handleToggleNotification("warningNotifications", !(permissions.notifications && isWarningNotifEnabled))}
              accessibilityRole="switch"
              accessibilityLabel="5-minute warning notifications"
              accessibilityState={{ checked: permissions.notifications && isWarningNotifEnabled }}
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(TimerIcon)}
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
                    Alert 5 minutes before a limit runs out
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isWarningNotifEnabled}
                onValueChange={(val) => handleToggleNotification("warningNotifications", val)}
                accessibilityLabel="Toggle 5-minute warning notifications"
              />
            </SpringPressable>

            {/* App blocked alert */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.99}
              onPress={() => void handleToggleNotification("lockoutNotifications", !(permissions.notifications && isLockoutNotifEnabled))}
              accessibilityRole="switch"
              accessibilityLabel="App blocked alert notifications"
              accessibilityState={{ checked: permissions.notifications && isLockoutNotifEnabled }}
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(BellRingingIcon)}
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
                    Notify when an app reaches its daily limit
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isLockoutNotifEnabled}
                onValueChange={(val) => handleToggleNotification("lockoutNotifications", val)}
                accessibilityLabel="Toggle app blocked notifications"
              />
            </SpringPressable>

            {/* Daily reset notice */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.99}
              onPress={() => void handleToggleNotification("midnightResetNotifications", !(permissions.notifications && isMidnightNotifEnabled))}
              accessibilityRole="switch"
              accessibilityLabel="Daily reset notice notifications"
              accessibilityState={{ checked: permissions.notifications && isMidnightNotifEnabled }}
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(ClockCountdownIcon)}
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
                    Notify when daily app limits unlock again
                  </Text>
                </View>
              </View>

              <Switch
                value={permissions.notifications && isMidnightNotifEnabled}
                onValueChange={(val) => handleToggleNotification("midnightResetNotifications", val)}
                accessibilityLabel="Toggle daily reset notifications"
              />
            </SpringPressable>

            {/* Foreground Shield notification */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => NativeBridge.openChannelNotificationSettings(RECLAIM_STATUS_CHANNEL_ID)}
              accessibilityRole="button"
              accessibilityLabel="Configure Foreground Shield notification channel"
              className="flex-row items-center justify-between py-3 px-3.5 gap-3"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-1">
                {renderIconBadge(HeartbeatIcon)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Foreground Shield notification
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
                    Keeps protection alive against OEM battery killers. Tap to adjust channel visibility.
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    color: accentInk,
                  }}
                >
                  Channel
                </Text>
                <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
              </View>
            </SpringPressable>
          </View>

          {notificationNotice && (
            <InlineNotice
              message={notificationNotice}
              onRetry={() => NativeBridge.openNotificationSettings()}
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

          <SpringPressable
            haptic={isHapticEnabled ? "tick" : "none"}
            scaleTo={0.99}
            onPress={() => void updateHapticSetting(!isHapticEnabled)}
            accessibilityRole="switch"
            accessibilityLabel="Vibration feedback"
            accessibilityState={{ checked: isHapticEnabled }}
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
                {renderIconBadge(VibrateIcon)}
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
                    Feel gentle haptic taps on focus and limit actions
                  </Text>
                </View>
              </View>

              <Switch
                value={isHapticEnabled}
                onValueChange={updateHapticSetting}
                accessibilityLabel="Toggle vibration feedback"
              />
            </View>
          </SpringPressable>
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
            {/* Protection Mode (Dual-Engine) */}
            <View
              className="py-3 px-3.5"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
                gap: 10,
              }}
            >
              <View className="flex-row items-center gap-3">
                {renderIconBadge(ShieldCheckIcon)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Protection mode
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
                    {isInstantMode
                      ? "Instant Accessibility — sub-100ms blocking (some banking apps may flag Accessibility)"
                      : "Banking Safe — blocks apps via Usage Access without enabling Accessibility"}
                  </Text>
                </View>
              </View>

              <SlidingSegmentedControl
                options={[
                  { label: "Banking Safe", value: "banking_safe" as const },
                  { label: "Instant Shield", value: "instant_accessibility" as const },
                ]}
                value={enforcementMode}
                onChange={(mode) => updateEnforcementMode(mode)}
                containerStyle={{
                  backgroundColor: surfaces.canvas,
                  borderColor: surfaces.border,
                }}
                activeColor={tokens.accent}
                activeTextColor={tokens.onAccent}
                inactiveTextColor={surfaces.textSecondary}
                height={38}
                borderRadius={10}
                fontSize={12.5}
              />
            </View>

            {/* App Permissions */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => setCurrentScreen("permissions")}
              accessibilityRole="button"
              accessibilityLabel={`App permissions, ${requiredGrantedCount} of ${requiredTotalCount} active`}
              className="flex-row items-center justify-between py-3 px-3.5"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(KeyIcon)}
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
                    {isInstantMode
                      ? "Usage access, overlay, accessibility & uninstall protection"
                      : "Usage access, overlay, optional shield & uninstall protection"}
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
                  {requiredGrantedCount} of {requiredTotalCount} active
                </Text>
                <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
              </View>
            </SpringPressable>

            {/* Battery & OEM Background Access */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => NativeBridge.openOemBackgroundSettings()}
              accessibilityRole="button"
              accessibilityLabel={`Battery and OEM background access, ${permissions.batteryOptimization ? "Unrestricted" : "Action needed"}`}
              className="flex-row items-center justify-between py-3 px-3.5"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(BatteryChargingIcon)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Battery & OEM background access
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
                    {permissions.batteryOptimization
                      ? "Battery unrestricted — tap for OEM auto-start & background settings"
                      : "Allow unrestricted background access so OEM killers don't stop Reclaim"}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    color: permissions.batteryOptimization ? accentInk : tokens.warning,
                  }}
                >
                  {permissions.batteryOptimization ? "Unrestricted" : "Action needed"}
                </Text>
                <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
              </View>
            </SpringPressable>

            {/* Exact Midnight Alarms */}
            <SpringPressable
              haptic={isHapticEnabled ? "tick" : "none"}
              scaleTo={0.985}
              onPress={() => NativeBridge.openExactAlarmSettings()}
              accessibilityRole="button"
              accessibilityLabel={`Exact midnight alarms, ${permissions.exactAlarms ? "Active" : "Enable"}`}
              className="flex-row items-center justify-between py-3 px-3.5"
              style={{
                borderBottomWidth: 1,
                borderBottomColor: surfaces.border,
              }}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(AlarmIcon)}
                <View className="flex-1">
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 14,
                      lineHeight: 19,
                      color: surfaces.textPrimary,
                    }}
                  >
                    Exact midnight alarms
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
                    {permissions.exactAlarms
                      ? "Daily limits reset at 12:00 AM sharp"
                      : "Grant exact alarms so daily limits reset at 12:00 AM sharp"}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    color: permissions.exactAlarms ? accentInk : tokens.warning,
                  }}
                >
                  {permissions.exactAlarms ? "Active" : "Enable"}
                </Text>
                <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
              </View>
            </SpringPressable>

            {/* Banking & Sensitive Apps Exclusions */}
            <SpringPressable
              haptic="none"
              scaleTo={0.985}
              onPress={handleOpenBankingModal}
              accessibilityRole="button"
              accessibilityLabel={`Banking and sensitive apps, ${bankingExclusions.length > 0 ? `${bankingExclusions.length} excluded` : "None"}`}
              className="flex-row items-center justify-between py-3 px-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                {renderIconBadge(BankIcon)}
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
                    {bankingExclusions.length > 0
                      ? "Auto-excluded banking, wallet & 2FA apps stay open"
                      : "Keep selected apps open during Focus sessions"}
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
                <CaretRightIcon size={15} color={surfaces.textTertiary} weight="bold" />
              </View>
            </SpringPressable>
          </View>

          {isInstantMode && accessibilityStatus?.state === "NEEDS_REBIND" && (
            <InlineNotice
              message="Accessibility service needs a refresh — toggle Reclaim off and back on in Android settings."
              onRetry={() => NativeBridge.openAccessibilitySettings()}
            />
          )}

          {otherAccessibilityServices.length > 0 && (
            <InlineNotice
              message={`Other enabled Accessibility service detected (${externalA11yNames}). Strict banking apps may still flag Accessibility even when Reclaim is in Banking Safe mode.`}
            />
          )}
        </View>

        {/* ── 6. About ─────────────────────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            marginBottom: 24,
            gap: 12,
          }}
        >
          <View className="flex-row items-center gap-3 flex-1 pr-2">
            <ReclaimLogo size={40} framed />
            <View className="flex-1">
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
              <Text
                className="mt-0.5"
                style={{
                  fontFamily: "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                  color: surfaces.textSecondary,
                }}
              >
                Completely offline. No data leaves your device.
              </Text>
            </View>
          </View>

          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 6,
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
      </ScrollView>

      {/* Category Limit Bottom Sheet Editor */}
      <RNModal
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        visible={editingCategory !== null}
        animationType="slide"
        onRequestClose={() => setEditingCategory(null)}
      >
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}>
          <TouchableWithoutFeedback onPress={() => setEditingCategory(null)} accessible={false}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </TouchableWithoutFeedback>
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
                    <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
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
                        accessibilityRole="button"
                        accessibilityLabel={preset.label}
                        accessibilityState={{ selected: isSelected }}
                        style={{
                          minHeight: 44,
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
                  accessibilityRole="button"
                  accessibilityLabel="Save limit"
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
        </View>
      </RNModal>

      {/* Banking & Sensitive Apps Exclusions Modal */}
      <RNModal
        visible={showBankingModal}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={closeBankingModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}
        >
          <TouchableWithoutFeedback onPress={closeBankingModal} accessible={false}>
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
                  {isInstantMode
                    ? "Auto-excluded banking, wallet, and 2FA apps stay open during Focus sessions and are skipped by Reclaim's Accessibility listener. Switch to Banking Safe mode if a bank restricts Accessibility."
                    : "Auto-excluded banking, wallet, and 2FA apps stay open during Focus sessions. Banking Safe mode keeps Reclaim's Accessibility service off."}
                </Text>
                {otherAccessibilityServices.length > 0 && (
                  <Text
                    style={{
                      color: tokens.warning,
                      fontFamily: "Inter-Medium",
                      fontSize: 11.5,
                      lineHeight: 16,
                      marginTop: 6,
                    }}
                  >
                    Warning: External Accessibility service enabled ({externalA11yNames}). Banking apps may still flag Accessibility until it is turned off in Android settings.
                  </Text>
                )}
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
                <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
              </SpringPressable>
            </View>

            {/* Search */}
            <View
              className="flex-row items-center px-3"
              style={{
                height: 42,
                borderRadius: 12,
                backgroundColor: surfaces.canvas,
                borderColor: isBankingSearchFocused ? accentInk : surfaces.border,
                borderWidth: 1,
              }}
            >
              <MagnifyingGlassIcon size={16} color={surfaces.textSecondary} weight="bold" />
              <TextInput
                value={bankingSearch}
                onChangeText={setBankingSearch}
                onFocus={() => setIsBankingSearchFocused(true)}
                onBlur={() => setIsBankingSearchFocused(false)}
                placeholder="Search apps"
                placeholderTextColor={surfaces.placeholder}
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
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
                </SpringPressable>
              )}
            </View>

            {bankingError && (
              <InlineNotice message={bankingError} onRetry={handleOpenBankingModal} />
            )}

            {/* Apps List */}
            {bankingLoading ? (
              <View className="py-10 items-center justify-center">
                <ActivityIndicator size="small" color={accentInk} />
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
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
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
                renderItem={({ item, index }) => {
                  const isExcluded = bankingExclusions.includes(item.packageName);
                  const isLastItem = index === sortedBankingApps.length - 1;
                  return (
                    <SpringPressable
                      haptic={isHapticEnabled ? "tick" : "none"}
                      scaleTo={0.985}
                      onPress={() => void setBankingExclusion(item.packageName, !isExcluded)}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.appName}, ${isExcluded ? "excluded" : "not excluded"}`}
                      accessibilityState={{ checked: isExcluded }}
                      className="flex-row items-center justify-between py-2.5"
                      style={
                        isLastItem
                          ? undefined
                          : { borderBottomWidth: 1, borderBottomColor: surfaces.border }
                      }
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
                        onValueChange={(next) => {
                          void setBankingExclusion(item.packageName, next);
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
        </KeyboardAvoidingView>
      </RNModal>

      {lockedCategoryDialog !== null && (
        <Modal
          visible={lockedCategoryDialog !== null}
          title={lockedCategoryDialog.title}
          description={lockedCategoryDialog.description}
          heroImage={
            lockedCategoryDialog.isLocked
              ? LIMIT_LOCKED_CAT_ASSETS[resolvedTheme] || LIMIT_LOCKED_CAT_ASSETS.glacier
              : undefined
          }
          heroImageLabel={
            lockedCategoryDialog.isLocked ? "Cat guarding a padlock saying no" : undefined
          }
          variant={lockedCategoryDialog.isLocked ? "info" : "danger"}
          singleButton
          confirmLabel={lockedCategoryDialog.isLocked ? "Got it" : "OK"}
          onCancel={() => setLockedCategoryDialog(null)}
        />
      )}
    </View>
  );
};
