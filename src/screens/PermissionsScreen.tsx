import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, StatusBar, Platform, AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { StorageService } from "../services/storage";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { Check, AppWindow, Eye, Bell, Zap, CircleAlert, ChevronLeft } from "lucide-react-native";
import { HapticsService } from "../services/haptics";

export const PermissionsScreen: React.FC = () => {
  const { permissions, refreshPermissions, setCurrentScreen, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const [canGoBack, setCanGoBack] = useState(false);
  const iconColor = tokens.textSecondary;
  const accentColor = tokens.accentInk;

  useEffect(() => {
    StorageService.isOnboardingCompleted()
      .then(setCanGoBack)
      .catch(() => setCanGoBack(false));
  }, []);

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
      : Math.max(insets.top, 20);

  useEffect(() => {
    refreshPermissions();

    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState === "active") {
        refreshPermissions();
      }
    });

    const interval = setInterval(() => {
      if (AppState.currentState === "active") {
        refreshPermissions();
      }
    }, 2500);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [refreshPermissions]);

  const isUsageStatsGranted = permissions.usageStats;
  const isOverlayGranted = permissions.overlay;
  const isAccessibilityGranted = permissions.accessibility;
  const isNotificationsGranted = permissions.notifications;
  const isBatteryOptimizationGranted = permissions.batteryOptimization;

  const requiredGrantedCount = [isUsageStatsGranted, isOverlayGranted, isAccessibilityGranted].filter(Boolean).length;
  const allRequiredGranted = requiredGrantedCount === 3;

  const handleGrantUsageStats = () => {
    HapticsService.tick();
    NativeBridge.openUsageStatsSettings();
  };

  const handleGrantOverlay = () => {
    HapticsService.tick();
    NativeBridge.openOverlaySettings();
  };

  const handleGrantAccessibility = () => {
    HapticsService.tick();
    NativeBridge.openAccessibilitySettings();
  };

  const handleGrantNotifications = () => {
    HapticsService.tick();
    NativeBridge.requestNotificationPermission();
  };

  const handleGrantBatteryOptimization = () => {
    HapticsService.tick();
    NativeBridge.requestIgnoreBatteryOptimization();
  };

  // Contextual primary button configuration (Screenshot 3)
  let buttonLabel = "Continue";
  let buttonAction = () => {
    HapticsService.tick();
    setCurrentScreen("home");
  };

  if (!isUsageStatsGranted) {
    buttonLabel = "Enable usage access";
    buttonAction = handleGrantUsageStats;
  } else if (!isOverlayGranted) {
    buttonLabel = "Enable display over apps";
    buttonAction = handleGrantOverlay;
  } else if (!isAccessibilityGranted) {
    buttonLabel = "Enable accessibility";
    buttonAction = handleGrantAccessibility;
  }

  const requiredItems = [
    {
      id: "usageStats",
      title: "Usage access",
      description: "Measures your daily screen time across apps",
      icon: Eye,
      isGranted: isUsageStatsGranted,
      onGrant: handleGrantUsageStats,
    },
    {
      id: "overlay",
      title: "Display over other apps",
      description: "Shows the lock screen when a limit is reached",
      icon: AppWindow,
      isGranted: isOverlayGranted,
      onGrant: handleGrantOverlay,
    },
    {
      id: "accessibility",
      title: "Accessibility service",
      description: "Detects active apps in real time to enforce limits",
      icon: CircleAlert,
      isGranted: isAccessibilityGranted,
      onGrant: handleGrantAccessibility,
    },
  ];

  const optionalItems = [
    {
      id: "notifications",
      title: "Notifications",
      description: "Sends 5-minute warnings before a limit ends",
      icon: Bell,
      isGranted: isNotificationsGranted,
      onGrant: handleGrantNotifications,
    },
    {
      id: "batteryOptimization",
      title: "Battery settings",
      description: "Keeps midnight resets and tracking reliable",
      icon: Zap,
      isGranted: isBatteryOptimizationGranted,
      onGrant: handleGrantBatteryOptimization,
    },
  ];

  return (
    <View
      style={{ paddingTop: topPadding, backgroundColor: tokens.background }}
      className="flex-1"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 40 }}
        className="flex-1 px-5 pt-3"
      >
        {/* Header */}
        <View className="mb-6">
          <View className="flex-row items-center">
            {canGoBack && (
              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                onPress={() => setCurrentScreen("settings")}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="w-10 h-10 -ml-2 mr-1 items-center justify-center rounded-[12px]"
              >
                <ChevronLeft size={24} color={tokens.textPrimary} strokeWidth={2} />
              </SpringPressable>
            )}
            <Text
              className="font-body-semibold text-[26px]"
              style={{ color: tokens.textPrimary, letterSpacing: -0.5 }}
            >
              Permissions
            </Text>
          </View>
          <Text
            className="font-body text-[14px] mt-1 leading-relaxed"
            style={{ color: tokens.textSecondary }}
          >
            Blackout runs on your device with zero telemetry
          </Text>
        </View>

        {/* Section 1: Required for tracking and blocking */}
        <View className="mb-6">
          <Text
            className="font-body-semibold text-[14px] mb-3"
            style={{ color: tokens.textPrimary }}
          >
            Required for tracking and blocking ({requiredGrantedCount} of 3 enabled)
          </Text>

          <View className="flex-col gap-3">
            {requiredItems.map((item) => {
              const IconComponent = item.icon;
              return (
                <Card
                  key={item.id}
                  className="p-4 rounded-[16px] flex-col"
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 pr-3">
                      <View
                        className="w-9 h-9 rounded-[10px] items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.surfaceMuted }}
                      >
                        <IconComponent
                          size={18}
                          color={item.isGranted ? accentColor : iconColor}
                          strokeWidth={2}
                        />
                      </View>
                      <View className="flex-1">
                        <Text
                          className="font-body-semibold text-[15px]"
                          style={{ color: tokens.textPrimary }}
                        >
                          {item.title}
                        </Text>
                        <Text
                          className="font-body text-[12px] mt-0.5 leading-relaxed"
                          style={{ color: tokens.textSecondary }}
                        >
                          {item.description}
                        </Text>
                      </View>
                    </View>

                    {item.isGranted ? (
                      <View
                        className="px-3 py-1.5 rounded-[8px] flex-row items-center gap-1.5"
                        style={{
                          backgroundColor: tokens.accentContainer,
                        }}
                      >
                        <Check size={13} color={accentColor} strokeWidth={2.5} />
                        <Text
                          className="text-[12px] font-body-semibold"
                          style={{ color: tokens.onAccentContainer }}
                        >
                          Enabled
                        </Text>
                      </View>
                    ) : (
                      <SpringPressable
                        haptic="none"
                        scaleTo={0.94}
                        onPress={item.onGrant}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        className="px-3.5 py-1.5 rounded-[10px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.accent,
                          minHeight: 36,
                        }}
                      >
                        <Text
                          className="text-[13px]"
                          style={{
                            color: tokens.onAccent,
                            fontFamily: "Inter-SemiBold",
                          }}
                        >
                          Enable
                        </Text>
                      </SpringPressable>
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        </View>

        {/* Section 2: Optional access */}
        <View className="mb-6">
          <Text
            className="font-body-semibold text-[14px] mb-3"
            style={{ color: tokens.textSecondary }}
          >
            Optional access
          </Text>

          <View className="flex-col gap-3">
            {optionalItems.map((item) => {
              const IconComponent = item.icon;
              return (
                <Card
                  key={item.id}
                  className="p-4 rounded-[16px] flex-col"
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 pr-3">
                      <View
                        className="w-9 h-9 rounded-[10px] items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.surfaceMuted }}
                      >
                        <IconComponent
                          size={18}
                          color={item.isGranted ? accentColor : iconColor}
                          strokeWidth={2}
                        />
                      </View>
                      <View className="flex-1">
                        <Text
                          className="font-body-semibold text-[15px]"
                          style={{ color: tokens.textPrimary }}
                        >
                          {item.title}
                        </Text>
                        <Text
                          className="font-body text-[12px] mt-0.5 leading-relaxed"
                          style={{ color: tokens.textSecondary }}
                        >
                          {item.description}
                        </Text>
                      </View>
                    </View>

                    {item.isGranted ? (
                      <View
                        className="px-3 py-1.5 rounded-[8px] flex-row items-center gap-1.5"
                        style={{
                          backgroundColor: tokens.accentContainer,
                        }}
                      >
                        <Check size={13} color={accentColor} strokeWidth={2.5} />
                        <Text
                          className="text-[12px] font-body-semibold"
                          style={{ color: tokens.onAccentContainer }}
                        >
                          Enabled
                        </Text>
                      </View>
                    ) : (
                      <SpringPressable
                        haptic="none"
                        scaleTo={0.94}
                        onPress={item.onGrant}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        className="px-3.5 py-1.5 rounded-[10px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surfaceMuted,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                          minHeight: 36,
                        }}
                      >
                        <Text
                          className="text-[13px]"
                          style={{
                            color: tokens.textPrimary,
                            fontFamily: "Inter-SemiBold",
                          }}
                        >
                          Enable
                        </Text>
                      </SpringPressable>
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        </View>

        {/* Bottom Button & Note */}
        <View className="mt-auto pt-2">
          <Button
            label={buttonLabel}
            variant="primary"
            onPress={buttonAction}
          />

          <Text
            className="font-body text-[12px] text-center pt-2.5"
            style={{ color: tokens.textTertiary }}
          >
            Notifications and battery exemption are optional
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};
