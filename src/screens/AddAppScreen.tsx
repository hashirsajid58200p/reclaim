import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Animated,
  Modal as RNModal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../components/ui/AppIcon";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { InlineNotice } from "../components/ui/InlineNotice";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { StatusPill } from "../components/ui/StatusPill";
import { NativeBridge } from "../services/nativeBridge";
import { inferAppCategory, getEffectiveDailyLimitMs } from "../services/storage";
import { Search, Plus, X, ChevronDown, Check } from "lucide-react-native";
import { InstalledAppInfo, TrackedApp } from "../types";
import { HapticsService } from "../services/haptics";
import { suggestDailyLimit } from "../utils/limitSuggestion";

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
  const { trackedApps, addTrackedApp, setCurrentScreen, effectiveTheme, tokens, todayDeviceUsage } = useApp();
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
  const [scheduleType, setScheduleType] = useState<"everyday" | "weekdays" | "weekends">("everyday");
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

  const hoursBumpAnim = useRef(new Animated.Value(1)).current;
  const minutesBumpAnim = useRef(new Animated.Value(1)).current;

  const bumpHours = () => {
    hoursBumpAnim.setValue(1.1);
    Animated.spring(hoursBumpAnim, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const bumpMinutes = () => {
    minutesBumpAnim.setValue(1.1);
    Animated.spring(minutesBumpAnim, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const loadInstalledApps = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    NativeBridge.getInstalledAppsResult()
      .then((res) => {
        if (res.status !== "success") {
          setLoadError(res.errorMessage || "Installed apps could not be loaded.");
        }
        setAppsList(res.apps);
        setLoading(false);
      })
      .catch(() => {
        setLoadError("Installed apps could not be loaded.");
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

  const handleSaveLimit = async () => {
    if (!selectedApp) return;
    const totalMs = (hours * 3600 + minutes * 60) * 1000;
    if (totalMs < 60000) {
      setDialogConfig({
        visible: true,
        title: "Invalid limit",
        description: "Daily limit must be at least 1 minute.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "Acknowledge",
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
      scheduleType
    );

    if (res.success) {
      setCurrentScreen("home");
    } else {
      setDialogConfig({
        visible: true,
        title: "Error",
        description: res.error || "Could not set limit.",
        variant: "danger",
        singleButton: true,
        confirmLabel: "Dismiss",
        onCancel: closeDialog,
      });
    }
  };

  // Filter & sort logic
  const filteredApps = useMemo(() => {
    return enrichedApps
      .filter((app) => {
        const matchesSearch =
          app.appName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          app.packageName.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;
        if (selectedCategory === "All") return true;

        const cat = (app.category || "").toUpperCase();
        if (selectedCategory === "Social") {
          return (
            cat === "SOCIAL" ||
            app.packageName.includes("whatsapp") ||
            app.packageName.includes("instagram") ||
            app.packageName.includes("twitter") ||
            app.packageName.includes("facebook") ||
            app.packageName.includes("snapchat") ||
            app.packageName.includes("tiktok") ||
            app.packageName.includes("telegram")
          );
        }
        if (selectedCategory === "Games") {
          return cat === "GAMES" || app.packageName.includes("game");
        }
        if (selectedCategory === "Media") {
          return (
            cat === "MEDIA" ||
            app.packageName.includes("youtube") ||
            app.packageName.includes("netflix") ||
            app.packageName.includes("spotify")
          );
        }
        if (selectedCategory === "Browsers") {
          return (
            cat === "BROWSERS" ||
            app.packageName.includes("chrome") ||
            app.packageName.includes("firefox") ||
            app.packageName.includes("browser")
          );
        }
        if (selectedCategory === "Tools") {
          return (
            cat === "TOOLS" ||
            cat === "GENERAL" ||
            app.packageName.includes("calculator") ||
            app.packageName.includes("clock") ||
            app.packageName.includes("calendar") ||
            app.packageName.includes("camera") ||
            app.packageName.includes("maps") ||
            app.packageName.includes("notes") ||
            app.packageName.includes("mail") ||
            app.packageName.includes("gmail")
          );
        }
        return cat === selectedCategory.toUpperCase();
      })
      .sort((a, b) => {
        if (sortMode === "usage") {
          return (b.usedTodayMs || 0) - (a.usedTodayMs || 0);
        }
        return a.appName.localeCompare(b.appName);
      });
  }, [enrichedApps, searchQuery, selectedCategory, sortMode]);

  const trackedMap = useMemo(() => {
    const map = new Map<string, TrackedApp>();
    trackedApps.forEach((ta) => map.set(ta.packageName, ta));
    return map;
  }, [trackedApps]);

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
        if (h > 0) {
          return `${h}h ${m}m today`;
        }
        return `${m}m today`;
      };

      return (
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={isAlreadyTracked}
          onPress={() => openLimitModal(item)}
          className="flex-row items-center justify-between py-3 px-1 border-b"
          style={{
            borderBottomColor: tokens.borderSubtle,
            opacity: isAlreadyTracked ? 0.6 : 1,
          }}
        >
          {/* Left: 36dp Icon + Names */}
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
                className="font-body text-[13px] mt-0.5"
                style={{ color: tokens.textSecondary }}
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
                  className="font-body text-[12px]"
                  style={{ color: tokens.textSecondary, fontVariant: ["tabular-nums"] }}
                >
                  {formatAllowance(configuredLimitMs)}
                </Text>
              )}
              <StatusPill isLocked={isLocked} />
            </View>
          ) : (
            <View
              className="w-8 h-8 rounded-full items-center justify-center"
              style={{
                backgroundColor: tokens.surfaceMuted,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <Plus size={16} color={tokens.accent} strokeWidth={2.5} />
            </View>
          )}
        </TouchableOpacity>
      );
    },
    [openLimitModal, tokens, trackedMap]
  );

  const listHeader = useMemo(() => {
    return (
      <View className="flex-col gap-4 pt-2 pb-3">
        {/* Search Bar */}
        <View
          className="flex-row items-center rounded-[12px] px-3.5 h-11"
          style={{
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderWidth: 1,
          }}
        >
          <Search size={18} color={iconColor} strokeWidth={2} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search installed apps..."
            placeholderTextColor={tokens.textSecondary}
            className="flex-1 font-body text-[14px] py-2 px-2.5"
            style={{ color: tokens.textPrimary }}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={16} color={tokens.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Category Chips */}
        <View className="flex-row flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                activeOpacity={0.7}
                onPress={() => {
                  HapticsService.tick();
                  setSelectedCategory(cat);
                }}
                className="py-1.5 px-3.5 rounded-[10px] items-center justify-center"
                style={{
                  backgroundColor: isSelected ? tokens.accent : tokens.surface,
                  borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                  borderWidth: 1,
                  minHeight: 34,
                }}
              >
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                    color: isSelected ? tokens.onAccent : tokens.textSecondary,
                  }}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Section Header: Installed apps + A – Z sort toggle */}
        <View className="flex-row items-center justify-between mt-2 pt-1">
          <Text
            className="font-body-semibold text-[14px]"
            style={{ color: tokens.textPrimary }}
          >
            Installed apps
          </Text>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              HapticsService.tick();
              setShowSortDropdown(!showSortDropdown);
            }}
            className="flex-row items-center gap-1 py-1 px-2.5 rounded-[8px]"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            <Text
              className="font-body-medium text-[12px]"
              style={{ color: tokens.textSecondary }}
            >
              {sortMode === "alpha" ? "A – Z" : "Most used"}
            </Text>
            <ChevronDown size={14} color={tokens.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Sort Dropdown Menu */}
        {showSortDropdown && (
          <View
            className="rounded-[12px] p-1.5 flex-col gap-1 self-end shadow-sm"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
              width: 140,
            }}
          >
            <TouchableOpacity
              onPress={() => {
                setSortMode("alpha");
                setShowSortDropdown(false);
                HapticsService.tick();
              }}
              className="py-1.5 px-2 rounded-[8px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "alpha" ? tokens.surfaceMuted : "transparent",
              }}
            >
              <Text
                className="font-body text-[13px]"
                style={{ color: tokens.textPrimary }}
              >
                A – Z
              </Text>
              {sortMode === "alpha" && <Check size={14} color={tokens.accent} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setSortMode("usage");
                setShowSortDropdown(false);
                HapticsService.tick();
              }}
              className="py-1.5 px-2 rounded-[8px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "usage" ? tokens.surfaceMuted : "transparent",
              }}
            >
              <Text
                className="font-body text-[13px]"
                style={{ color: tokens.textPrimary }}
              >
                Most used
              </Text>
              {sortMode === "usage" && <Check size={14} color={tokens.accent} />}
            </TouchableOpacity>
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
        title="Add app"
        subtitle="Choose an app to set a daily limit."
        showBack
      />

      {loadError && !loading && (
        <View className="px-5 pt-2">
          <InlineNotice message={loadError} onRetry={loadInstalledApps} />
        </View>
      )}

      {loading ? (
        <View className="py-14 items-center justify-center flex-col gap-3 flex-1">
          <ActivityIndicator size="large" color={tokens.accentInk} />
          <Text
            className="font-body text-[13px]"
            style={{ color: tokens.textSecondary }}
          >
            Loading installed apps...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredApps}
          keyExtractor={(item) => item.packageName}
          renderItem={renderAppItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
          initialNumToRender={15}
          maxToRenderPerBatch={12}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View
              className="p-8 rounded-[16px] items-center justify-center mt-6"
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <Text
                className="font-body text-[14px] text-center"
                style={{ color: tokens.textSecondary }}
              >
                {searchQuery.trim().length > 0
                  ? `No installed apps match "${searchQuery.trim()}"`
                  : "No apps found in this category."}
              </Text>
            </View>
          }
        />
      )}

      {/* Modal: Limit Configuration Sheet */}
      <RNModal
        visible={showConfigModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowConfigModal(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View
            className="rounded-t-[28px] p-6 flex-col gap-4"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 24),
            }}
          >
            {/* Header */}
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-3">
                <AppIcon iconUri={selectedApp?.iconUri} iconBase64={selectedApp?.iconBase64} size={40} />
                <View>
                  <Text className="font-body-bold text-[17px]" style={{ color: tokens.textPrimary }}>
                    {selectedApp?.appName}
                  </Text>
                  <Text className="font-body text-[13px]" style={{ color: tokens.textSecondary }}>
                    Set daily allowance
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setShowConfigModal(false)}
                className="w-8 h-8 rounded-full items-center justify-center"
                style={{ backgroundColor: tokens.surfaceMuted }}
              >
                <X size={18} color={tokens.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Total Duration Display */}
            <View
              className="py-3 px-4 rounded-[14px] items-center justify-center"
              style={{ backgroundColor: tokens.accentContainer }}
            >
              <Text className="font-mono-bold text-[24px]" style={{ color: tokens.accentInk, fontVariant: ["tabular-nums"] }}>
                {hours > 0 ? `${hours}h ` : ""}{minutes}m / day
              </Text>
            </View>

            {/* Quick Presets */}
            <View className="flex-col gap-1.5">
              <Text className="text-[12px] font-body" style={{ color: tokens.textSecondary }}>
                Presets
              </Text>
              <View className="flex-row gap-2 justify-between">
                {[
                  { label: "15m", h: 0, m: 15 },
                  { label: "30m", h: 0, m: 30 },
                  { label: "45m", h: 0, m: 45 },
                  { label: "1h", h: 1, m: 0 },
                  { label: "2h", h: 2, m: 0 },
                ].map((preset) => {
                  const isCurrent = hours === preset.h && minutes === preset.m;
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        bumpHours();
                        bumpMinutes();
                        setHours(preset.h);
                        setMinutes(preset.m);
                      }}
                      className="flex-1 py-2 rounded-[10px] items-center justify-center"
                      style={{
                        backgroundColor: isCurrent ? tokens.accent : tokens.surfaceMuted,
                        borderColor: isCurrent ? tokens.accent : tokens.borderSubtle,
                        borderWidth: 1,
                      }}
                    >
                      <Text
                        className="text-[13px]"
                        style={{
                          fontFamily: isCurrent ? "Inter-SemiBold" : "Inter-Regular",
                          color: isCurrent ? tokens.onAccent : tokens.textPrimary,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Time Steppers */}
            <View
              className="flex-row items-center justify-center gap-4 py-3 px-3 rounded-[12px]"
              style={{
                backgroundColor: tokens.surfaceMuted,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              {/* Hours */}
              <View className="flex-col items-center flex-1">
                <Text className="text-[11px] font-body mb-1" style={{ color: tokens.textSecondary }}>
                  Hours
                </Text>
                <View className="flex-row items-center justify-center gap-2 w-full">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      bumpHours();
                      setHours(Math.max(0, hours - 1));
                    }}
                    className="w-9 h-9 rounded-[10px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontSize: 18, color: tokens.textPrimary }}>−</Text>
                  </TouchableOpacity>
                  <Animated.View
                    style={{ transform: [{ scale: hoursBumpAnim }] }}
                    className="w-9 h-9 items-center justify-center"
                  >
                    <Text className="font-mono-bold text-[18px] text-center" style={{ color: tokens.textPrimary, fontVariant: ["tabular-nums"] }}>
                      {hours}
                    </Text>
                  </Animated.View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      bumpHours();
                      setHours(Math.min(12, hours + 1));
                    }}
                    className="w-9 h-9 rounded-[10px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontSize: 18, color: tokens.textPrimary }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text className="font-mono text-[18px] self-center" style={{ color: tokens.textSecondary }}>
                :
              </Text>

              {/* Minutes */}
              <View className="flex-col items-center flex-1">
                <Text className="text-[11px] font-body mb-1" style={{ color: tokens.textSecondary }}>
                  Minutes
                </Text>
                <View className="flex-row items-center justify-center gap-2 w-full">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      bumpMinutes();
                      setMinutes(Math.max(0, minutes - 5));
                    }}
                    className="w-9 h-9 rounded-[10px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontSize: 18, color: tokens.textPrimary }}>−</Text>
                  </TouchableOpacity>
                  <Animated.View
                    style={{ transform: [{ scale: minutesBumpAnim }] }}
                    className="w-9 h-9 items-center justify-center"
                  >
                    <Text className="font-mono-bold text-[18px] text-center" style={{ color: tokens.textPrimary, fontVariant: ["tabular-nums"] }}>
                      {String(minutes).padStart(2, "0")}
                    </Text>
                  </Animated.View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      bumpMinutes();
                      setMinutes(Math.min(55, minutes + 5));
                    }}
                    className="w-9 h-9 rounded-[10px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontSize: 18, color: tokens.textPrimary }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Schedule Selector */}
            <View className="flex-col gap-1.5">
              <Text className="text-[12px] font-body" style={{ color: tokens.textSecondary }}>
                Active days
              </Text>
              <View
                className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
                style={{
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                {[
                  { type: "everyday" as const, label: "Everyday" },
                  { type: "weekdays" as const, label: "Weekdays" },
                  { type: "weekends" as const, label: "Weekends" },
                ].map((sched) => {
                  const isSchedSelected = scheduleType === sched.type;
                  return (
                    <TouchableOpacity
                      key={sched.type}
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        setScheduleType(sched.type);
                      }}
                      className="flex-1 py-2 rounded-[10px] items-center justify-center"
                      style={{
                        backgroundColor: isSchedSelected ? tokens.accent : "transparent",
                      }}
                    >
                      <Text
                        className="text-[12px]"
                        style={{
                          fontFamily: isSchedSelected ? "Inter-SemiBold" : "Inter-Regular",
                          color: isSchedSelected ? tokens.onAccent : tokens.textSecondary,
                        }}
                      >
                        {sched.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Save Button */}
            <View className="mt-2">
              <Button
                label="Set Limit"
                variant="primary"
                onPress={handleSaveLimit}
              />
            </View>
          </View>
        </View>
      </RNModal>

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
