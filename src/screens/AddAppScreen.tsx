import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  ActivityIndicator,
  FlatList,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../components/ui/AppIcon";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { InlineNotice } from "../components/ui/InlineNotice";
import { Modal } from "../components/ui/Modal";
import { StatusPill } from "../components/ui/StatusPill";
import { AllowanceEditorModal, AllowanceScheduleType } from "../components/ui/AllowanceEditorModal";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { NativeBridge } from "../services/nativeBridge";
import { inferAppCategory, getEffectiveDailyLimitMs } from "../services/storage";
import { Search, Plus, X, ChevronDown, Check } from "lucide-react-native";
import { InstalledAppInfo, TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import { suggestDailyLimit } from "../utils/limitSuggestion";
import { sortCopy } from "../utils/sort";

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

const CATEGORIES = ["All", "Social", "Games", "Media", "Browsers", "Tools"];

type SortMode = "alpha" | "usage";

export const AddAppScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { trackedApps, addTrackedApp, setCurrentScreen, tokens, todayDeviceUsage } = useApp();
  const iconColor = tokens.textSecondary;

  const [appsList, setAppsList] = useState<InstalledAppInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [sortMode, setSortMode] = useState<SortMode>("alpha");
  const [showSortDropdown, setShowSortDropdown] = useState(false);

  // Limit configuration modal state
  const [selectedApp, setSelectedApp] = useState<InstalledAppInfo | null>(null);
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
          setLoadError(res.errorMessage || "Installed apps could not be loaded");
        }
        setAppsList(res.apps);
        setLoading(false);
      })
      .catch(() => {
        if (!isMountedRef.current || reqId !== loadReqIdRef.current) return;
        setLoadError("Installed apps could not be loaded");
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadInstalledApps();
  }, [loadInstalledApps]);

  const enrichedApps = useMemo(() => {
    const usageMap = new Map(todayDeviceUsage.map((u) => [u.packageName, u.usedMs]));
    return appsList.map((app) => ({
      ...app,
      usedTodayMs: Math.max(app.usedTodayMs || 0, usageMap.get(app.packageName) || 0),
      category: inferAppCategory(app.packageName, app.category),
    }));
  }, [appsList, todayDeviceUsage]);

  const openLimitModal = useCallback((app: InstalledAppInfo) => {
    HapticsService.tick();
    setSelectedApp(app);
    const suggested = suggestDailyLimit(app.usedTodayMs);
    setHours(suggested.hours);
    setMinutes(suggested.minutes);
    setScheduleType("everyday");
    setShowConfigModal(true);
  }, []);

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
        title: "Invalid limit",
        description: "Daily limit must be at least 1 minute",
        variant: "warning",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
      return;
    }

    HapticsService.stamp();
    setShowConfigModal(false);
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

    if (res.success) {
      setCurrentScreen("home");
    } else {
      setDialogConfig({
        visible: true,
        title: "Error",
        description: res.error || "Could not set limit",
        variant: "danger",
        singleButton: true,
        confirmLabel: "OK",
        onCancel: closeDialog,
      });
    }
  };

  const trackedMap = useMemo(() => {
    const map = new Map<string, TrackedApp>();
    trackedApps.forEach((ta) => map.set(ta.packageName, ta));
    return map;
  }, [trackedApps]);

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
      return tracked.isLocked ? 0 : 1;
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
      const isLocked = tracked?.isLocked || false;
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
          disabled={isAlreadyTracked}
          onPress={() => openLimitModal(item)}
          className="flex-row items-center justify-between py-2.5 border-b"
          style={{
            borderBottomColor: tokens.borderSubtle,
          }}
        >
          {/* Left: 28dp Icon + Names */}
          <View className="flex-row items-center gap-2.5 flex-1 pr-3">
            <AppIcon iconUri={item.iconUri} iconBase64={item.iconBase64} size={28} />
            <View className="flex-1">
              <Text
                numberOfLines={1}
                style={{
                  color: tokens.textPrimary,
                  fontFamily: "Inter-Medium",
                  fontSize: 13.5,
                  lineHeight: 18,
                }}
              >
                {item.appName}
              </Text>
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 11.5,
                  lineHeight: 16,
                  marginTop: 2,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatUsage()}
              </Text>
            </View>
          </View>

          {/* Right: Action Indicator or Allowance + Status Pill */}
          {isAlreadyTracked ? (
            <View className="flex-row items-center gap-2">
              {configuredLimitMs > 0 && (
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatAllowance(configuredLimitMs)}
                </Text>
              )}
              <StatusPill isLocked={isLocked} />
            </View>
          ) : (
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: "transparent",
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={14} color={tokens.accent} strokeWidth={2.2} />
            </View>
          )}
        </SpringPressable>
      );
    },
    [openLimitModal, tokens, trackedMap]
  );

  const listHeader = useMemo(() => {
    return (
      <View className="flex-col gap-3 pt-2 pb-2">
        {/* Search Bar */}
        <View
          className="flex-row items-center px-3"
          style={{
            height: 38,
            borderRadius: 8,
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderWidth: 1,
          }}
        >
          <Search size={16} color={iconColor} strokeWidth={1.65} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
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
          {searchQuery.length > 0 && (
            <SpringPressable
              haptic="tick"
              scaleTo={0.9}
              onPress={() => setSearchQuery("")}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Clear search"
            >
              <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
            </SpringPressable>
          )}
        </View>

        {/* Category Chips */}
        <View className="flex-row flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <SpringPressable
                key={cat}
                haptic="tick"
                scaleTo={0.95}
                onPress={() => setSelectedCategory(cat)}
                className="px-2.5 py-1.5 rounded-[8px] items-center justify-center"
                style={{
                  backgroundColor: isSelected ? tokens.accent : tokens.surface,
                  borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 16,
                    color: isSelected ? tokens.onAccent : tokens.textSecondary,
                  }}
                >
                  {cat}
                </Text>
              </SpringPressable>
            );
          })}
        </View>

        {/* Section Header: Installed apps + A – Z sort toggle */}
        <View className="flex-row items-center justify-between mt-1 pt-0.5">
          <Text
            style={{ color: tokens.textSecondary, fontFamily: "Inter-Medium", fontSize: 13, lineHeight: 18 }}
          >
            Installed apps
          </Text>

          <SpringPressable
            haptic="tick"
            scaleTo={0.95}
            onPress={() => setShowSortDropdown(!showSortDropdown)}
            className="flex-row items-center gap-1 py-1 px-2 rounded-[8px]"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            <Text
              style={{
                color: tokens.textSecondary,
                fontFamily: "Inter-Medium",
                fontSize: 12,
                lineHeight: 16,
              }}
            >
              {sortMode === "alpha" ? "A – Z" : "Most used"}
            </Text>
            <ChevronDown size={14} color={tokens.textSecondary} strokeWidth={1.65} />
          </SpringPressable>
        </View>

        {/* Sort Dropdown Menu */}
        {showSortDropdown && (
          <View
            className="rounded-[12px] p-1 flex-col gap-0.5 self-end"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
              width: 130,
            }}
          >
            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={() => {
                setSortMode("alpha");
                setShowSortDropdown(false);
              }}
              className="py-1.5 px-2 rounded-[8px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "alpha" ? tokens.accentContainer : "transparent",
              }}
            >
              <Text
                style={{
                  color: sortMode === "alpha" ? tokens.onAccentContainer : tokens.textPrimary,
                  fontFamily: sortMode === "alpha" ? "Inter-Medium" : "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                }}
              >
                A – Z
              </Text>
              {sortMode === "alpha" && <Check size={14} color={tokens.accentInk} strokeWidth={1.65} />}
            </SpringPressable>
            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={() => {
                setSortMode("usage");
                setShowSortDropdown(false);
              }}
              className="py-1.5 px-2 rounded-[8px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "usage" ? tokens.accentContainer : "transparent",
              }}
            >
              <Text
                style={{
                  color: sortMode === "usage" ? tokens.onAccentContainer : tokens.textPrimary,
                  fontFamily: sortMode === "usage" ? "Inter-Medium" : "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 16,
                }}
              >
                Most used
              </Text>
              {sortMode === "usage" && <Check size={14} color={tokens.accentInk} strokeWidth={1.65} />}
            </SpringPressable>
          </View>
        )}
      </View>
    );
  }, [
    tokens,
    searchQuery,
    iconColor,
    selectedCategory,
    sortMode,
    showSortDropdown,
  ]);

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      <NavigationHeader
        title="Add app limit"
        showBack
      />

      {loadError && !loading && (
        <View className="px-5 pt-2">
          <InlineNotice message={loadError} onRetry={loadInstalledApps} />
        </View>
      )}

      {loading ? (
        <View className="py-14 items-center justify-center flex-col gap-3 flex-1">
          <ActivityIndicator size="small" color={tokens.accentInk} />
          <Text
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-Regular",
              fontSize: 12,
              lineHeight: 16,
            }}
          >
            Loading apps
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredApps}
          extraData={trackedMap}
          keyExtractor={(item) => item.packageName}
          renderItem={renderAppItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 + Math.max(insets.bottom, 16) }}
          initialNumToRender={15}
          maxToRenderPerBatch={12}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View
              className="p-6 rounded-[12px] items-center justify-center mt-4"
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 12,
                  lineHeight: 17,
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
        mode="add"
        app={selectedApp}
        initialHours={hours}
        initialMinutes={minutes}
        initialScheduleType={scheduleType}
        onSave={handleSaveLimit}
        onClose={() => setShowConfigModal(false)}
      />

      {/* Confirmation/Alert Dialog */}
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
