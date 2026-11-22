import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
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
import { StatusPill } from "../components/ui/StatusPill";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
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
          setLoadError(res.errorMessage || "Installed apps could not be loaded");
        }
        setAppsList(res.apps);
        setLoading(false);
      })
      .catch(() => {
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

  const handleSaveLimit = async () => {
    if (!selectedApp) return;
    const totalMs = (hours * 3600 + minutes * 60) * 1000;
    if (totalMs < 60000) {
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
      scheduleType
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
        <SpringPressable
          haptic="none"
          scaleTo={0.985}
          disabled={isAlreadyTracked}
          onPress={() => openLimitModal(item)}
          className="flex-row items-center justify-between py-2.5 border-b"
          style={{
            borderBottomColor: tokens.borderSubtle,
            opacity: isAlreadyTracked ? 0.6 : 1,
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
                  fontFamily: "SpaceMono_400Regular",
                  fontSize: 11.5,
                  lineHeight: 15,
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
                    fontFamily: "SpaceMono_400Regular",
                    fontSize: 11.5,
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
                borderRadius: 14,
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
          <Search size={15} color={iconColor} strokeWidth={1.65} />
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
            <SpringPressable haptic="tick" scaleTo={0.9} onPress={() => setSearchQuery("")}>
              <X size={14} color={tokens.textSecondary} strokeWidth={1.65} />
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
                className="px-2.5 py-1 rounded-[7px] items-center justify-center"
                style={{
                  backgroundColor: isSelected ? tokens.accent : tokens.surface,
                  borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                    fontSize: 11.5,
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
            style={{ color: tokens.textSecondary, fontFamily: "Inter-Medium", fontSize: 13 }}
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
                fontSize: 11.5,
              }}
            >
              {sortMode === "alpha" ? "A – Z" : "Most used"}
            </Text>
            <ChevronDown size={13} color={tokens.textSecondary} strokeWidth={1.65} />
          </SpringPressable>
        </View>

        {/* Sort Dropdown Menu */}
        {showSortDropdown && (
          <View
            className="rounded-[10px] p-1 flex-col gap-0.5 self-end"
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
              className="py-1.5 px-2 rounded-[7px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "alpha" ? tokens.accentContainer : "transparent",
              }}
            >
              <Text
                style={{
                  color: sortMode === "alpha" ? tokens.onAccentContainer : tokens.textPrimary,
                  fontFamily: sortMode === "alpha" ? "Inter-Medium" : "Inter-Regular",
                  fontSize: 12,
                }}
              >
                A – Z
              </Text>
              {sortMode === "alpha" && <Check size={13} color={tokens.accentInk} strokeWidth={1.8} />}
            </SpringPressable>
            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={() => {
                setSortMode("usage");
                setShowSortDropdown(false);
              }}
              className="py-1.5 px-2 rounded-[7px] flex-row items-center justify-between"
              style={{
                backgroundColor: sortMode === "usage" ? tokens.accentContainer : "transparent",
              }}
            >
              <Text
                style={{
                  color: sortMode === "usage" ? tokens.onAccentContainer : tokens.textPrimary,
                  fontFamily: sortMode === "usage" ? "Inter-Medium" : "Inter-Regular",
                  fontSize: 12,
                }}
              >
                Most used
              </Text>
              {sortMode === "usage" && <Check size={13} color={tokens.accentInk} strokeWidth={1.8} />}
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
            }}
          >
            Loading apps
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredApps}
          keyExtractor={(item) => item.packageName}
          renderItem={renderAppItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 56 }}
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
                  fontSize: 12.5,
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
      <RNModal
        visible={showConfigModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowConfigModal(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View
            className="rounded-t-[14px] p-4 flex-col gap-3"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 18),
            }}
          >
            {/* Header */}
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                <AppIcon iconUri={selectedApp?.iconUri} iconBase64={selectedApp?.iconBase64} size={32} />
                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    style={{
                      color: tokens.textPrimary,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 15,
                    }}
                  >
                    {selectedApp?.appName}
                  </Text>
                  <Text
                    style={{
                      color: tokens.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                    }}
                  >
                    Set daily allowance
                  </Text>
                </View>
              </View>

              <SpringPressable
                haptic="tick"
                scaleTo={0.9}
                onPress={() => setShowConfigModal(false)}
                className="w-7 h-7 rounded-[8px] items-center justify-center"
                style={{
                  backgroundColor: "transparent",
                  borderColor: tokens.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <X size={15} color={tokens.textSecondary} strokeWidth={1.65} />
              </SpringPressable>
            </View>

            {/* Total Duration Display */}
            <View
              className="py-2 px-3 rounded-[8px] items-center justify-center"
              style={{ backgroundColor: tokens.accentContainer }}
            >
              <Text
                style={{
                  color: tokens.accentInk,
                  fontFamily: "SpaceMono_400Regular",
                  fontSize: 20,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {hours > 0 ? `${hours}h ` : ""}{minutes}m / day
              </Text>
            </View>

            {/* Quick Presets */}
            <View className="flex-col gap-1">
              <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 11.5 }}>
                Presets
              </Text>
              <View className="flex-row gap-1.5 justify-between">
                {[
                  { label: "5m", h: 0, m: 5 },
                  { label: "15m", h: 0, m: 15 },
                  { label: "30m", h: 0, m: 30 },
                  { label: "1h", h: 1, m: 0 },
                  { label: "2h", h: 2, m: 0 },
                ].map((preset) => {
                  const isCurrent = hours === preset.h && minutes === preset.m;
                  return (
                    <SpringPressable
                      key={preset.label}
                      haptic="tick"
                      scaleTo={0.94}
                      onPress={() => {
                        bumpHours();
                        bumpMinutes();
                        setHours(preset.h);
                        setMinutes(preset.m);
                      }}
                      className="flex-1 py-1.5 rounded-[8px] items-center justify-center"
                      style={{
                        backgroundColor: isCurrent ? tokens.accent : tokens.background,
                        borderColor: isCurrent ? tokens.accent : tokens.borderSubtle,
                        borderWidth: 1,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: isCurrent ? "Inter-SemiBold" : "Inter-Regular",
                          fontSize: 11.5,
                          color: isCurrent ? tokens.onAccent : tokens.textPrimary,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </View>
            </View>

            {/* Time Steppers */}
            <View
              className="flex-row items-center justify-center gap-3 p-2.5 rounded-[10px]"
              style={{
                backgroundColor: tokens.background,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              {/* Hours */}
              <View className="flex-col items-center flex-1">
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 10.5,
                    marginBottom: 4,
                  }}
                >
                  Hours
                </Text>
                <View className="flex-row items-center justify-center gap-1.5 w-full">
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpHours();
                      setHours(Math.max(0, hours - 1));
                    }}
                    className="w-9 h-9 rounded-[8px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 16, color: tokens.textPrimary }}>−</Text>
                  </SpringPressable>
                  <Animated.View
                    style={{ transform: [{ scale: hoursBumpAnim }] }}
                    className="w-8 h-9 items-center justify-center"
                  >
                    <Text
                      className="text-center"
                      style={{
                        color: tokens.textPrimary,
                        fontFamily: "SpaceMono_400Regular",
                        fontSize: 16,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {hours}
                    </Text>
                  </Animated.View>
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpHours();
                      setHours(Math.min(12, hours + 1));
                    }}
                    className="w-9 h-9 rounded-[8px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 16, color: tokens.textPrimary }}>+</Text>
                  </SpringPressable>
                </View>
              </View>

              <Text style={{ fontSize: 16, color: tokens.textSecondary, fontFamily: "SpaceMono_400Regular" }} className="self-center mt-3">
                :
              </Text>

              {/* Minutes (1-minute steps) */}
              <View className="flex-col items-center flex-1">
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 10.5,
                    marginBottom: 4,
                  }}
                >
                  Minutes
                </Text>
                <View className="flex-row items-center justify-center gap-1.5 w-full">
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpMinutes();
                      setMinutes(Math.max(0, minutes - 1));
                    }}
                    className="w-9 h-9 rounded-[8px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 16, color: tokens.textPrimary }}>−</Text>
                  </SpringPressable>
                  <Animated.View
                    style={{ transform: [{ scale: minutesBumpAnim }] }}
                    className="w-8 h-9 items-center justify-center"
                  >
                    <Text
                      className="text-center"
                      style={{
                        color: tokens.textPrimary,
                        fontFamily: "SpaceMono_400Regular",
                        fontSize: 16,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {String(minutes).padStart(2, "0")}
                    </Text>
                  </Animated.View>
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpMinutes();
                      setMinutes(Math.min(59, minutes + 1));
                    }}
                    className="w-9 h-9 rounded-[8px] items-center justify-center"
                    style={{ backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.borderSubtle }}
                  >
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 16, color: tokens.textPrimary }}>+</Text>
                  </SpringPressable>
                </View>
              </View>
            </View>

            {/* Schedule Selector */}
            <View className="flex-col gap-1">
              <Text style={{ color: tokens.textSecondary, fontFamily: "Inter-Regular", fontSize: 11.5 }}>
                Active days
              </Text>
              <SlidingSegmentedControl
                options={[
                  { label: "Everyday", value: "everyday" as const },
                  { label: "Weekdays", value: "weekdays" as const },
                  { label: "Weekends", value: "weekends" as const },
                ]}
                value={scheduleType}
                onChange={setScheduleType}
                activeColor={tokens.accent}
                activeTextColor={tokens.onAccent}
                inactiveTextColor={tokens.textSecondary}
                height={34}
                borderRadius={8}
              />
            </View>

            {/* Save Button */}
            <SpringPressable
              haptic="tick"
              scaleTo={0.97}
              onPress={handleSaveLimit}
              accessibilityRole="button"
              accessibilityLabel="Set limit"
              style={{
                height: 40,
                borderRadius: 8,
                backgroundColor: tokens.accent,
                alignItems: "center",
                justifyContent: "center",
                marginTop: 4,
              }}
            >
              <Text style={{ color: tokens.onAccent, fontFamily: "Inter-SemiBold", fontSize: 13.5 }}>
                Set limit
              </Text>
            </SpringPressable>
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
