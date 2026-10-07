import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Animated,
} from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { StatusPill } from "../components/ui/StatusPill";
import { NativeBridge } from "../services/nativeBridge";
import { Search, Check } from "lucide-react-native";
import { InstalledAppInfo } from "../types";
import { HapticsService } from "../services/haptics";
import { suggestDailyLimit, getFrequentlyUsedUntrackedApps } from "../utils/limitSuggestion";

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

export const AddAppScreen: React.FC = () => {
  const { trackedApps, addTrackedApp, setCurrentScreen, effectiveTheme, tokens } = useApp();
  const isDark = effectiveTheme === "dark";
  const iconColor = tokens.textSecondary;

  const [appsList, setAppsList] = useState<InstalledAppInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedApp, setSelectedApp] = useState<InstalledAppInfo | null>(null);
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(30);
  const [scheduleType, setScheduleType] = useState<"everyday" | "weekdays" | "weekends">("everyday");

  const selectApp = (app: InstalledAppInfo) => {
    HapticsService.tick();
    setSelectedApp(app);
    const suggested = suggestDailyLimit(app.usedTodayMs);
    setHours(suggested.hours);
    setMinutes(suggested.minutes);
    setScheduleType("everyday");
    bumpHours();
    bumpMinutes();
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

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [dialogConfig, setDialogConfig] = useState<DialogConfig>({
    visible: false,
    title: "",
    description: "",
    onCancel: () => {},
  });

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, visible: false }));
  };

  useEffect(() => {
    let isMounted = true;
    NativeBridge.getInstalledApps()
      .then((apps) => {
        if (isMounted) {
          setAppsList(apps);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const frequentlyUsed = getFrequentlyUsedUntrackedApps(appsList, trackedApps, 3);

  const filteredApps = appsList.filter((app) => {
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
  });

  const handleSetTimer = () => {
    HapticsService.tick();
    if (!selectedApp) {
      setDialogConfig({
        visible: true,
        title: "Select an app",
        description: "Please select an installed application to set a daily limit.",
        variant: "warning",
        singleButton: true,
        confirmLabel: "Acknowledge",
        onCancel: closeDialog,
      });
      return;
    }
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
    setShowConfirmModal(true);
  };

  const confirmLock = async () => {
    if (!selectedApp) return;
    HapticsService.stamp();
    const totalMs = (hours * 3600 + minutes * 60) * 1000;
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

    setShowConfirmModal(false);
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

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      <NavigationHeader
        title="Add app"
        subtitle="Choose an app and set its daily allowance."
        showBack
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 60 }}
        className="px-5 pt-4 flex-1"
      >
        {/* Full-width Search Input with Persistent Label */}
        <View className="flex-col gap-1.5 mb-4">
          <Text
            className="font-body text-[13px]"
            style={{ color: tokens.textSecondary }}
          >
            Search installed apps
          </Text>
          <View
            className="flex-row items-center rounded-[12px] px-3.5 h-12"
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
              placeholder="App name or package..."
              placeholderTextColor={tokens.textSecondary}
              className="flex-1 font-body text-[15px] py-2 px-2.5"
              style={{ color: tokens.textPrimary }}
            />
          </View>
        </View>

        {/* Frequently Used Recommendations */}
        {searchQuery.trim() === "" && frequentlyUsed.length > 0 && (
          <View className="flex-col gap-2 mb-4">
            <Text
              className="font-body-semibold text-[14px]"
              style={{ color: tokens.textPrimary }}
            >
              Frequently used
            </Text>
            <View className="flex-row gap-2.5">
              {frequentlyUsed.map((app) => {
                const sugg = suggestDailyLimit(app.usedTodayMs);
                const isSelected = selectedApp?.packageName === app.packageName;
                return (
                  <TouchableOpacity
                    key={`freq-${app.packageName}`}
                    activeOpacity={0.7}
                    onPress={() => selectApp(app)}
                    className="flex-1 p-3 rounded-[12px] flex-col justify-between"
                    style={{
                      backgroundColor: isSelected ? tokens.accentContainer : tokens.surface,
                      borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                      borderWidth: 1,
                    }}
                  >
                    <View className="flex-row items-center gap-2 mb-2">
                      {app.iconUri ? (
                        <Image source={{ uri: app.iconUri }} className="w-6 h-6 rounded-[6px]" resizeMode="contain" />
                      ) : app.iconBase64 ? (
                        <Image source={{ uri: `data:image/png;base64,${app.iconBase64}` }} className="w-6 h-6 rounded-[6px]" resizeMode="contain" />
                      ) : (
                        <View
                          className="w-6 h-6 rounded-[6px] items-center justify-center"
                          style={{ backgroundColor: tokens.surfaceMuted }}
                        >
                          <Text
                            className="font-body-semibold text-[11px]"
                            style={{ color: tokens.textPrimary }}
                          >
                            {app.appName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <Text
                        numberOfLines={1}
                        className="font-body-semibold text-[13px] flex-1"
                        style={{ color: tokens.textPrimary }}
                      >
                        {app.appName}
                      </Text>
                    </View>
                    <View>
                      <Text
                        className="font-body text-[11px]"
                        style={{ color: tokens.textSecondary }}
                      >
                        Used: {Math.round((app.usedTodayMs || 0) / 60000)}m
                      </Text>
                      <Text
                        className="font-body-semibold text-[12px] mt-0.5"
                        style={{ color: tokens.accentInk }}
                      >
                        Suggested: {sugg.hours > 0 ? `${sugg.hours}h ` : ""}{sugg.minutes}m
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Category Filter Chips */}
        <View className="flex-row flex-wrap gap-2 mb-4">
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
                  minHeight: 36,
                }}
              >
                <Text
                  className="text-[13px]"
                  style={{
                    fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                    color: isSelected ? tokens.onAccent : tokens.textSecondary,
                  }}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Loading Indicator */}
        {loading ? (
          <View className="py-14 items-center justify-center flex-col gap-3">
            <ActivityIndicator size="large" color={tokens.accentInk} />
            <Text
              className="font-body text-[13px]"
              style={{ color: tokens.textSecondary }}
            >
              Loading installed apps...
            </Text>
          </View>
        ) : (
          <View className="flex-col gap-2.5 mb-8">
            {filteredApps.map((app) => {
              const trackedApp = trackedApps.find(
                (ta) => ta.packageName === app.packageName
              );
              const isAlreadyTracked = !trackedApp ? false : true;
              const isSelected = selectedApp?.packageName === app.packageName;

              return (
                <View key={app.packageName} className="flex-col">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    disabled={isAlreadyTracked}
                    onPress={() => selectApp(app)}
                    className="p-3.5 rounded-[14px] flex-col"
                    style={{
                      backgroundColor: isAlreadyTracked
                        ? tokens.surfaceMuted
                        : isSelected
                        ? tokens.surface
                        : tokens.surface,
                      borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                      borderWidth: isSelected ? 2 : 1,
                      opacity: isAlreadyTracked ? 0.6 : 1,
                    }}
                  >
                    {/* App Row */}
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-3 flex-1 pr-2">
                        <View className="w-10 h-10 items-center justify-center">
                          {app.iconUri ? (
                            <Image
                              source={{ uri: app.iconUri }}
                              className="w-10 h-10 rounded-[10px]"
                              resizeMode="contain"
                            />
                          ) : app.iconBase64 ? (
                            <Image
                              source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                              className="w-10 h-10 rounded-[10px]"
                              resizeMode="contain"
                            />
                          ) : (
                            <View
                              className="w-10 h-10 rounded-[10px] items-center justify-center"
                              style={{ backgroundColor: tokens.surfaceMuted }}
                            >
                              <Text
                                className="font-body-semibold text-[16px]"
                                style={{ color: tokens.textPrimary }}
                              >
                                {app.appName.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                          )}
                        </View>
                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className="font-body-medium text-[16px]"
                            style={{ color: tokens.textPrimary }}
                          >
                            {app.appName}
                          </Text>
                          <Text
                            className="font-body text-[13px] mt-0.5"
                            style={{ color: tokens.textSecondary }}
                          >
                            {(() => {
                              if (!app.usedTodayMs || app.usedTodayMs <= 0) return "No usage today";
                              const totalMinutes = Math.round(app.usedTodayMs / (1000 * 60));
                              const h = Math.floor(totalMinutes / 60);
                              const m = totalMinutes % 60;
                              if (h > 0) {
                                return `${h}h ${m}m used today`;
                              }
                              return `${m}m used today`;
                            })()}
                          </Text>
                        </View>
                      </View>

                      {isAlreadyTracked && trackedApp ? (
                        <StatusPill isLocked={trackedApp.isLocked} />
                      ) : isSelected ? (
                        <View
                          className="w-7 h-7 rounded-[8px] items-center justify-center"
                          style={{ backgroundColor: tokens.accent }}
                        >
                          <Check size={16} color={tokens.onAccent} strokeWidth={2.5} />
                        </View>
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  {/* Inline Allowance Configuration Panel for Selected App */}
                  {isSelected && (
                    <View
                      className="flex-col gap-4 mt-2.5 mb-2 p-4 rounded-[16px]"
                      style={{
                        backgroundColor: tokens.surfaceMuted,
                        borderColor: tokens.borderSubtle,
                        borderWidth: 1,
                      }}
                    >
                      <View className="flex-row items-center justify-between">
                        <Text
                          className="font-body-semibold text-[14px]"
                          style={{ color: tokens.textPrimary }}
                        >
                          Set allowance for {app.appName}
                        </Text>
                        <Text
                          className="font-mono-bold text-[18px]"
                          style={{ color: tokens.accentInk }}
                        >
                          {hours > 0 ? `${hours}h ` : ""}{minutes}m
                        </Text>
                      </View>

                      {/* Quick Presets */}
                      <View className="flex-col gap-1.5">
                        <Text
                          className="text-[12px] font-body"
                          style={{ color: tokens.textSecondary }}
                        >
                          Presets
                        </Text>
                        <View className="flex-row gap-2 justify-between">
                          {[
                            { label: "15m", h: 0, m: 15 },
                            { label: "30m", h: 0, m: 30 },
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
                                  backgroundColor: isCurrent ? tokens.accent : tokens.surface,
                                  borderColor: isCurrent ? tokens.accent : tokens.borderSubtle,
                                  borderWidth: 1,
                                }}
                              >
                                <Text
                                  className="text-[13px]"
                                  style={{
                                    fontFamily: isCurrent ? "WorkSans-SemiBold" : "WorkSans-Regular",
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

                      {/* Schedule Selector */}
                      <View className="flex-col gap-1.5">
                        <Text
                          className="text-[12px] font-body"
                          style={{ color: tokens.textSecondary }}
                        >
                          Schedule
                        </Text>
                        <View
                          className="flex-row rounded-[12px] overflow-hidden p-1 gap-1"
                          style={{
                            backgroundColor: tokens.surface,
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
                                    fontFamily: isSchedSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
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

                      {/* Time Steppers */}
                      <View
                        className="flex-row items-center justify-center gap-4 py-3 px-3 rounded-[12px]"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        {/* Hours */}
                        <View className="flex-col items-center flex-1">
                          <Text
                            className="text-[11px] font-body mb-1.5"
                            style={{ color: tokens.textSecondary }}
                          >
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
                              className="w-10 h-10 rounded-[10px] items-center justify-center"
                              style={{
                                backgroundColor: tokens.surfaceMuted,
                                borderColor: tokens.borderSubtle,
                                borderWidth: 1,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 18,
                                  color: tokens.textPrimary,
                                }}
                              >
                                −
                              </Text>
                            </TouchableOpacity>
                            <Animated.View
                              style={{ transform: [{ scale: hoursBumpAnim }] }}
                              className="w-10 h-10 items-center justify-center"
                            >
                              <Text
                                className="font-mono-bold text-[18px] text-center"
                                style={{ color: tokens.textPrimary }}
                              >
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
                              className="w-10 h-10 rounded-[10px] items-center justify-center"
                              style={{
                                backgroundColor: tokens.surfaceMuted,
                                borderColor: tokens.borderSubtle,
                                borderWidth: 1,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 18,
                                  color: tokens.textPrimary,
                                }}
                              >
                                +
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>

                        <Text
                          className="font-mono text-[18px] self-center"
                          style={{ color: tokens.textSecondary }}
                        >
                          :
                        </Text>

                        {/* Minutes */}
                        <View className="flex-col items-center flex-1">
                          <Text
                            className="text-[11px] font-body mb-1.5"
                            style={{ color: tokens.textSecondary }}
                          >
                            Minutes
                          </Text>
                          <View className="flex-row items-center justify-center gap-2 w-full">
                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => {
                                HapticsService.tick();
                                bumpMinutes();
                                setMinutes(Math.max(0, minutes - 1));
                              }}
                              className="w-10 h-10 rounded-[10px] items-center justify-center"
                              style={{
                                backgroundColor: tokens.surfaceMuted,
                                borderColor: tokens.borderSubtle,
                                borderWidth: 1,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 18,
                                  color: tokens.textPrimary,
                                }}
                              >
                                −
                              </Text>
                            </TouchableOpacity>
                            <Animated.View
                              style={{ transform: [{ scale: minutesBumpAnim }] }}
                              className="w-10 h-10 items-center justify-center"
                            >
                              <Text
                                className="font-mono-bold text-[18px] text-center"
                                style={{ color: tokens.textPrimary }}
                              >
                                {String(minutes).padStart(2, "0")}
                              </Text>
                            </Animated.View>
                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => {
                                HapticsService.tick();
                                bumpMinutes();
                                setMinutes(Math.min(59, minutes + 1));
                              }}
                              className="w-10 h-10 rounded-[10px] items-center justify-center"
                              style={{
                                backgroundColor: tokens.surfaceMuted,
                                borderColor: tokens.borderSubtle,
                                borderWidth: 1,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 18,
                                  color: tokens.textPrimary,
                                }}
                              >
                                +
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>

                      {/* Action Button: Save limit */}
                      <Button
                        label="Save limit"
                        variant="primary"
                        onPress={handleSetTimer}
                      />
                    </View>
                  )}
                </View>
              );
            })}

            {/* Empty search */}
            {filteredApps.length === 0 && searchQuery.trim().length > 0 && (
              <View
                className="p-8 rounded-[16px] items-center justify-center mt-3"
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
                  No installed apps match "{searchQuery.trim()}"
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={showConfirmModal}
        title="Confirm daily limit"
        description={`Set a daily allowance of ${hours}h ${minutes}m (${scheduleType}) for ${selectedApp?.appName}?`}
        variant="warning"
        calloutText="This application will lock automatically once your allowance is reached."
        calloutVariant="info"
        confirmLabel="Save limit"
        cancelLabel="Cancel"
        onConfirm={confirmLock}
        onCancel={() => setShowConfirmModal(false)}
      />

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
