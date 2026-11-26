import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  Image,
  ImageSourcePropType,
  TextInput,
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  AppState,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../components/ui/AppIcon";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/navigation/NavigationHeader";
import { InlineNotice } from "../components/ui/InlineNotice";
import { Modal } from "../components/modals/Modal";
import { StatusPill } from "../components/ui/StatusPill";
import { Switch } from "../components/ui/Switch";
import { AllowanceEditorModal, AllowanceScheduleType } from "../components/modals/AllowanceEditorModal";
import { SlidingSegmentedControl, SpringPressable } from "../components/ui/AnimatedPrimitives";
import { ADD_LIMIT_HERO_ASSETS, LIMIT_LOCKED_CAT_ASSETS } from "../constants/assets";
import { getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
import { NativeBridge } from "../services/nativeBridge";
import {
  inferAppCategory,
  getEffectiveDailyLimitMs,
  getTodayDateString,
  isTrackedAppLockedToday,
} from "../services/storage";
import { MagnifyingGlassIcon, XIcon } from "phosphor-react-native";
import { InstalledAppInfo, TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import { suggestDailyLimit } from "../utils/limitSuggestion";
import { sortCopy } from "../utils/sort";

interface DialogConfig {
  visible: boolean;
  title: string;
  description: string;
  heroImage?: ImageSourcePropType;
  heroImageLabel?: string;
  variant?: "default" | "danger" | "warning" | "info" | "success";
  calloutText?: string;
  calloutVariant?: "danger" | "warning" | "info";
  confirmLabel?: string;
  cancelLabel?: string;
  singleButton?: boolean;
  onConfirm?: () => void;
  onCancel: () => void;
}

const CATEGORIES = ["All", "Social", "Games", "Media", "Browsers", "Tools"];

type SortMode = "alpha" | "usage";

export const AddAppScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    trackedApps,
    addTrackedApp,
    updateAppAllowance,
    removeTrackedApp,
    tokens,
    effectiveTheme,
    colorTheme,
    todayDeviceUsage,
  } = useApp();
  const resolvedTheme = resolveColorTheme(colorTheme);
  const isDark = effectiveTheme === "dark";
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const screenBg = surfaces.canvas;
  const surfaceBg = surfaces.surface;
  const borderColor = surfaces.border;
  const titleColor = surfaces.textPrimary;
  const subtitleColor = surfaces.textSecondary;
  const accentInk = isDark ? tokens.accent : tokens.accentInk;
  const iconColor = subtitleColor;

  const [appsList, setAppsList] = useState<InstalledAppInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [sortMode, setSortMode] = useState<SortMode>("alpha");

  // Limit configuration modal state
  const [selectedApp, setSelectedApp] = useState<InstalledAppInfo | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit">("add");
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(30);
  const [scheduleType, setScheduleType] = useState<AllowanceScheduleType>("everyday");
  const [showConfigModal, setShowConfigModal] = useState(false);

  // Dialog feedback modal
  const [dialogConfig, setDialogConfig] = useState<DialogConfig>({
    visible: false,
    title: "",
    description: "",
    onCancel: () => {},
  });

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, visible: false }));
  };

  const isMountedRef = useRef(true);
  const loadReqIdRef = useRef(0);
  const [localDay, setLocalDay] = useState(getTodayDateString);

  useEffect(() => {
    const syncDay = () => {
      const next = getTodayDateString();
      setLocalDay((prev) => (prev === next ? prev : next));
    };
    const timer = setInterval(syncDay, 30000);
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") syncDay();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      loadReqIdRef.current += 1;
    };
  }, []);

  const loadInstalledApps = useCallback(() => {
    const reqId = ++loadReqIdRef.current;
    setLoading(true);
    setLoadError(null);
    NativeBridge.getInstalledAppsResult()
      .then((res) => {
        if (!isMountedRef.current || reqId !== loadReqIdRef.current) return;
        if (res.status !== "success") {
          setLoadError(res.errorMessage || "Could not load installed apps.");
        }
        setAppsList(res.apps);
        setLoading(false);
      })
      .catch(() => {
        if (!isMountedRef.current || reqId !== loadReqIdRef.current) return;
        setLoadError("Could not load installed apps.");
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadInstalledApps();
  }, [loadInstalledApps, localDay]);

  const enrichedApps = useMemo(() => {
    const usageMap = new Map(todayDeviceUsage.map((u) => [u.packageName, u.usedMs]));
    const hasLiveUsage = todayDeviceUsage.length > 0;
    return appsList.map((app) => ({
      ...app,
      usedTodayMs: hasLiveUsage ? (usageMap.get(app.packageName) ?? 0) : (app.usedTodayMs || 0),
      category: inferAppCategory(app.packageName, app.category),
    }));
  }, [appsList, todayDeviceUsage]);

  const openAddLimitModal = useCallback((app: InstalledAppInfo, fromSwitch = false) => {
    if (!fromSwitch) {
      HapticsService.tick();
    }
    setModalMode("add");
    setSelectedApp(app);
    const suggested = suggestDailyLimit(app.usedTodayMs);
    setHours(suggested.hours);
    setMinutes(suggested.minutes);
    setScheduleType("everyday");
    setShowConfigModal(true);
  }, []);

  const showLimitLockedDialog = useCallback(() => {
    HapticsService.stamp();
    setDialogConfig({
      visible: true,
      title: "Daily limit reached",
      description: "Editable again tomorrow at 12:00 AM.",
      heroImage: LIMIT_LOCKED_CAT_ASSETS[resolvedTheme] || LIMIT_LOCKED_CAT_ASSETS.glacier,
      heroImageLabel: "Cat guarding a padlock saying no",
      variant: "info",
      singleButton: true,
      confirmLabel: "Got it",
      onCancel: closeDialog,
    });
  }, [resolvedTheme]);

  const openEditLimitModal = useCallback(
    (app: InstalledAppInfo, tracked: TrackedApp) => {
      if (isTrackedAppLockedToday(tracked)) {
        showLimitLockedDialog();
        return;
      }
      HapticsService.tick();
      setModalMode("edit");
      setSelectedApp(app);
      const totalMinutes = Math.round(tracked.dailyLimitMs / (1000 * 60));
      setHours(Math.floor(totalMinutes / 60));
      setMinutes(totalMinutes % 60);
      setScheduleType(tracked.scheduleType || "everyday");
      setShowConfigModal(true);
    },
    [showLimitLockedDialog]
  );

  const handleRemoveLimit = useCallback(
    async (packageName: string, appName: string) => {
      const res = await removeTrackedApp(packageName);
      if (!isMountedRef.current) return;
      if (!res.success) {
        HapticsService.stamp();
        if (res.code === "LOCKED") {
          setDialogConfig({
            visible: true,
            title: `${appName} is locked`,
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
        return;
      }
      HapticsService.stamp();
    },
    [removeTrackedApp, resolvedTheme]
  );

  const trackedMap = useMemo(() => {
    const map = new Map<string, TrackedApp>();
    trackedApps.forEach((ta) => map.set(ta.packageName, ta));
    return map;
  }, [trackedApps]);

  const promptRemoveLimit = useCallback(
    (app: InstalledAppInfo, tracked?: TrackedApp, fromSwitch = false) => {
      if (tracked && isTrackedAppLockedToday(tracked)) {
        if (!fromSwitch) {
          HapticsService.stamp();
        }
        setDialogConfig({
          visible: true,
          title: `${app.appName} is locked`,
          description: "Locked apps can't be removed until 12:00 AM",
          heroImage: LIMIT_LOCKED_CAT_ASSETS[resolvedTheme] || LIMIT_LOCKED_CAT_ASSETS.glacier,
          heroImageLabel: "Cat guarding a padlock saying no",
          variant: "info",
          singleButton: true,
          confirmLabel: "Got it",
          onCancel: closeDialog,
        });
        return;
      }
      if (!fromSwitch) {
        HapticsService.stamp();
      }
      setDialogConfig({
        visible: true,
        title: "Remove app limit?",
        description: `Remove the daily limit for ${app.appName}? Today's usage stays in your history.`,
        variant: "danger",
        confirmLabel: "Remove limit",
        cancelLabel: "Cancel",
        onConfirm: () => {
          closeDialog();
          void handleRemoveLimit(app.packageName, app.appName);
        },
        onCancel: closeDialog,
      });
    },
    [handleRemoveLimit, resolvedTheme]
  );

  const handleToggleApp = useCallback(
    (app: InstalledAppInfo, nextValue: boolean) => {
      if (nextValue) {
        openAddLimitModal(app, true);
      } else {
        promptRemoveLimit(app, trackedMap.get(app.packageName), true);
      }
    },
    [openAddLimitModal, promptRemoveLimit, trackedMap]
  );

  const handleSaveLimit = async (
    savedHours: number,
    savedMinutes: number,
    savedScheduleType: AllowanceScheduleType
  ) => {
    if (!selectedApp) return;
    const totalMs = (savedHours * 3600 + savedMinutes * 60) * 1000;
    if (totalMs < 60000) {
      setShowConfigModal(false);
      setDialogConfig({
        visible: true,
        title: "Minimum limit required",
        description: "Daily limits must be at least 1 minute.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
      return;
    }

    setShowConfigModal(false);

    if (modalMode === "edit") {
      const res = await updateAppAllowance(selectedApp.packageName, totalMs, savedScheduleType);
      if (!isMountedRef.current) return;
      if (!res.success) {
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
        return;
      }
      HapticsService.tick();
      return;
    }

    HapticsService.stamp();
    const res = await addTrackedApp(
      selectedApp.packageName,
      selectedApp.appName,
      totalMs,
      selectedApp.category,
      undefined,
      selectedApp.iconBase64,
      selectedApp.iconUri,
      savedScheduleType
    );

    if (!isMountedRef.current) return;
    if (!res.success) {
      setDialogConfig({
        visible: true,
        title: "Could not set limit",
        description: res.error || "Please check permissions and try again.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
    }
  };

  // Filter & sort logic (Locked -> Tracked -> Remaining)
  const filteredApps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = enrichedApps.filter((app) => {
      const matchesSearch =
        !query ||
        app.appName.toLowerCase().includes(query) ||
        app.packageName.toLowerCase().includes(query);
      if (!matchesSearch) return false;
      if (selectedCategory === "All") return true;
      return (app.category || "").toUpperCase() === selectedCategory.toUpperCase();
    });

    const getTier = (pkg: string): number => {
      const tracked = trackedMap.get(pkg);
      if (!tracked) return 2;
      return isTrackedAppLockedToday(tracked) ? 0 : 1;
    };

    return sortCopy(filtered, (a, b) => {
      const tierDiff = getTier(a.packageName) - getTier(b.packageName);
      if (tierDiff !== 0) return tierDiff;
      if (sortMode === "usage") {
        const usageDiff = (b.usedTodayMs || 0) - (a.usedTodayMs || 0);
        if (usageDiff !== 0) return usageDiff;
      }
      return a.appName.localeCompare(b.appName);
    });
  }, [enrichedApps, trackedMap, searchQuery, selectedCategory, sortMode]);

  const formatAllowance = (limitMs: number) => {
    const totalMinutes = Math.round(limitMs / 60000);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m / day`;
    if (h > 0) return `${h}h / day`;
    return `${m}m / day`;
  };

  const renderAppItem = useCallback(
    ({ item }: { item: InstalledAppInfo }) => {
      const tracked = trackedMap.get(item.packageName);
      const isAlreadyTracked = Boolean(tracked);
      const isLocked = tracked ? isTrackedAppLockedToday(tracked) : false;
      const configuredLimitMs = tracked
        ? getEffectiveDailyLimitMs(tracked.dailyLimitMs, tracked.weekendLimitMs)
        : 0;

      const formatUsage = () => {
        if (!item.usedTodayMs || item.usedTodayMs <= 0) return "0m today";
        const totalMinutes = Math.round(item.usedTodayMs / 60000);
        const h = Math.floor(totalMinutes / 60);
        const m = totalMinutes % 60;
        if (h > 0 && m > 0) return `${h}h ${m}m today`;
        if (h > 0) return `${h}h today`;
        return `${m}m today`;
      };

      return (
        <SpringPressable
          haptic="none"
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityLabel={`${item.appName}, ${formatUsage()}${isAlreadyTracked && configuredLimitMs > 0 ? `, limit ${formatAllowance(configuredLimitMs)}` : ""}${isLocked ? ", locked" : ""}`}
          onPress={() =>
            tracked ? openEditLimitModal(item, tracked) : openAddLimitModal(item)
          }
          style={{
            width: "100%",
            maxWidth: 520,
            alignSelf: "center",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: surfaceBg,
            borderColor,
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 16,
            paddingVertical: 13,
            marginBottom: 8,
          }}
        >
          {/* Left: 34dp Icon + Names */}
          <View className="flex-row items-center gap-3 flex-1 pr-2" style={{ minWidth: 110 }}>
            <AppIcon iconUri={item.iconUri} iconBase64={item.iconBase64} size={34} />
            <View className="flex-1">
              <Text
                numberOfLines={1}
                style={{
                  color: titleColor,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 14,
                  lineHeight: 19,
                  includeFontPadding: false,
                }}
              >
                {item.appName}
              </Text>
              <Text
                style={{
                  color: subtitleColor,
                  fontFamily: "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                  marginTop: 2,
                  fontVariant: ["tabular-nums"],
                  includeFontPadding: false,
                }}
              >
                {formatUsage()}
              </Text>
            </View>
          </View>

          {/* Right: Allowance + Toggle */}
          <View className="flex-row items-center gap-2" style={{ flexShrink: 0 }}>
            {isAlreadyTracked && isLocked && <StatusPill isLocked={true} />}
            {isAlreadyTracked && configuredLimitMs > 0 && (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{
                  color: subtitleColor,
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatAllowance(configuredLimitMs)}
              </Text>
            )}
            <Switch
              value={isAlreadyTracked}
              onValueChange={(next) => handleToggleApp(item, next)}
              accessibilityLabel={`Toggle daily limit for ${item.appName}`}
            />
          </View>
        </SpringPressable>
      );
    },
    [
      openAddLimitModal,
      openEditLimitModal,
      handleToggleApp,
      trackedMap,
      surfaceBg,
      borderColor,
      titleColor,
      subtitleColor,
    ]
  );

  const listHeader = useMemo(() => {
    return (
      <View
        className="flex-col gap-3 pt-3 pb-2"
        style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}
      >
        {/* Cat Hero Banner */}
        <View
          style={{
            backgroundColor: surfaceBg,
            borderColor,
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 18,
            paddingVertical: 14,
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
                fontFamily: "Inter-Bold",
                fontSize: 16,
                lineHeight: 21,
                letterSpacing: -0.25,
                includeFontPadding: false,
              }}
            >
              {"Set daily "}
              <Text style={{ color: tokens.accentInk }}>app limits</Text>
            </Text>
            <Text
              style={{
                color: subtitleColor,
                fontFamily: "Inter-Regular",
                fontSize: 12,
                lineHeight: 17,
                marginTop: 4,
              }}
            >
              Choose an app below to stay in control of your screen time.
            </Text>
          </View>

          <Image
            source={ADD_LIMIT_HERO_ASSETS[resolvedTheme] || ADD_LIMIT_HERO_ASSETS.glacier}
            resizeMode="contain"
            accessible
            accessibilityLabel="Cat setting an app timer limit"
            style={{ width: 102, height: 76 }}
          />
        </View>

        {/* Search Bar */}
        <View
          className="flex-row items-center px-3"
          style={{
            minHeight: 42,
            borderRadius: 12,
            backgroundColor: surfaceBg,
            borderColor: isSearchFocused ? tokens.accentInk : borderColor,
            borderWidth: 1,
          }}
        >
          <MagnifyingGlassIcon size={16} color={iconColor} weight="bold" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            placeholder="Search apps"
            placeholderTextColor={surfaces.placeholder}
            accessibilityLabel="Search apps"
            className="flex-1 px-2"
            style={{
              color: titleColor,
              fontFamily: "Inter-Regular",
              fontSize: 13.5,
              paddingVertical: 6,
            }}
          />
          {searchQuery.length > 0 && (
            <SpringPressable
              haptic="tick"
              scaleTo={0.9}
              onPress={() => setSearchQuery("")}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <XIcon size={16} color={subtitleColor} weight="bold" />
            </SpringPressable>
          )}
        </View>

        {/* Horizontal Category Chips (Single Clean Row) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8, paddingRight: 4 }}
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <SpringPressable
                key={cat}
                haptic="tick"
                scaleTo={0.95}
                onPress={() => setSelectedCategory(cat)}
                accessibilityRole="button"
                accessibilityLabel={`${cat} category`}
                accessibilityState={{ selected: isSelected }}
                hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
                style={{
                  minHeight: 34,
                  paddingVertical: 6,
                  paddingHorizontal: 13,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: isSelected ? tokens.accent : surfaceBg,
                  borderColor: isSelected ? tokens.accent : borderColor,
                  borderWidth: 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                    fontSize: 12.5,
                    lineHeight: 16,
                    includeFontPadding: false,
                    color: isSelected ? tokens.onAccent : subtitleColor,
                  }}
                >
                  {cat}
                </Text>
              </SpringPressable>
            );
          })}
        </ScrollView>

        {/* Section Header: Installed apps + inline A–Z | Most used sort */}
        <View className="flex-row items-center justify-between gap-2 mt-1 pt-0.5 pb-0.5">
          <Text
            style={{
              flex: 1,
              flexShrink: 1,
              color: subtitleColor,
              fontFamily: "Inter-SemiBold",
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            Installed apps
          </Text>

          <View style={{ minWidth: 146, maxWidth: 176 }}>
            <SlidingSegmentedControl<SortMode>
              value={sortMode}
              onChange={setSortMode}
              options={[
                { label: "A–Z", value: "alpha" },
                { label: "Most used", value: "usage" },
              ]}
              height={36}
              borderRadius={10}
              fontSize={12}
              activeColor={tokens.accent}
              activeTextColor={tokens.onAccent}
              inactiveTextColor={subtitleColor}
              containerStyle={{
                backgroundColor: surfaceBg,
                borderColor,
              }}
            />
          </View>
        </View>
      </View>
    );
  }, [
    tokens,
    resolvedTheme,
    surfaces.placeholder,
    surfaceBg,
    borderColor,
    titleColor,
    subtitleColor,
    searchQuery,
    isSearchFocused,
    iconColor,
    selectedCategory,
    sortMode,
  ]);

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: screenBg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <NavigationHeader
        title="Add app limit"
        showBack
        backgroundColor={screenBg}
        borderColor={borderColor}
      />

      {loadError && !loading && (
        <View
          className="px-5 pt-2"
          style={{ width: "100%", maxWidth: 560, alignSelf: "center" }}
        >
          <InlineNotice message={loadError} onRetry={loadInstalledApps} />
        </View>
      )}

      {loading ? (
        <View className="py-14 items-center justify-center flex-col gap-3 flex-1">
          <ActivityIndicator size="small" color={accentInk} />
          <Text
            style={{
              color: subtitleColor,
              fontFamily: "Inter-Regular",
              fontSize: 12,
              lineHeight: 16,
            }}
          >
            Loading apps...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredApps}
          extraData={trackedMap}
          keyExtractor={(item) => item.packageName}
          renderItem={renderAppItem}
          ListHeaderComponent={listHeader}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 + Math.max(insets.bottom, 16) }}
          initialNumToRender={15}
          maxToRenderPerBatch={12}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View
              className="p-6 items-center justify-center mt-2"
              style={{
                width: "100%",
                maxWidth: 520,
                alignSelf: "center",
                borderRadius: 16,
                backgroundColor: surfaceBg,
                borderColor,
                borderWidth: 1,
              }}
            >
              <Text
                style={{
                  color: subtitleColor,
                  fontFamily: "Inter-Regular",
                  fontSize: 12.5,
                  lineHeight: 18,
                  textAlign: "center",
                }}
              >
                {searchQuery.trim().length > 0
                  ? `No installed apps match "${searchQuery.trim()}"`
                  : "No apps found in this category"}
              </Text>
            </View>
          }
        />
      )}

      {/* Modal: Limit Configuration Sheet */}
      <AllowanceEditorModal
        visible={showConfigModal}
        mode={modalMode}
        app={selectedApp}
        initialHours={hours}
        initialMinutes={minutes}
        initialScheduleType={scheduleType}
        onSave={handleSaveLimit}
        onClose={() => setShowConfigModal(false)}
        onRemove={
          modalMode === "edit" &&
          selectedApp &&
          !(() => {
            const tracked = trackedMap.get(selectedApp.packageName);
            return tracked ? isTrackedAppLockedToday(tracked) : false;
          })()
            ? () => {
                const target = selectedApp;
                setShowConfigModal(false);
                promptRemoveLimit(target, trackedMap.get(target.packageName));
              }
            : undefined
        }
      />

      {/* Confirmation/Alert Dialog */}
      {dialogConfig.visible && (
        <Modal
          visible={dialogConfig.visible}
          title={dialogConfig.title}
          description={dialogConfig.description}
          heroImage={dialogConfig.heroImage}
          heroImageLabel={dialogConfig.heroImageLabel}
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
    </KeyboardAvoidingView>
  );
};
