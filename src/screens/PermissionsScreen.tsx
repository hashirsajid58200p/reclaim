import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, StatusBar, Platform, AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { StorageService } from "../services/storage";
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
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 14
      : Math.max(insets.top, 14);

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
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
        className="flex-1 px-5 pt-2"
      >
        {/* Header */}
        <View className="mb-5">
          <View className="flex-row items-center">
            {canGoBack && (
              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                onPress={() => setCurrentScreen("settings")}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="w-8 h-8 -ml-1.5 mr-1.5 items-center justify-center rounded-[8px]"
              >
                <ChevronLeft size={18} color={tokens.textPrimary} strokeWidth={1.65} />
              </SpringPressable>
            )}
            <Text
              style={{
                color: tokens.textPrimary,
                fontFamily: "Inter-SemiBold",
                fontSize: 20,
                lineHeight: 24,
                letterSpacing: -0.3,
              }}
            >
              Permissions
            </Text>
          </View>
          <Text
            className="mt-1"
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-Regular",
              fontSize: 12,
              lineHeight: 17,
            }}
          >
            Blackout runs on your device with zero telemetry
          </Text>
        </View>

        {/* Section 1: Required for tracking and blocking */}
        <View className="mb-5">
          <Text
            className="mb-2 px-0.5"
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-Medium",
              fontSize: 13,
            }}
          >
            Required for tracking and blocking ({requiredGrantedCount} of 3 enabled)
          </Text>

          <View className="flex-col gap-2">
            {requiredItems.map((item) => {
              const IconComponent = item.icon;
              return (
                <Card
                  key={item.id}
                  className="flex-col"
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2.5">
                      <View
                        className="w-8 h-8 rounded-[8px] items-center justify-center shrink-0"
                        style={{
                          backgroundColor: item.isGranted ? tokens.accentContainer : tokens.background,
                          borderColor: item.isGranted ? `${tokens.accent}44` : tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <IconComponent
                          size={16}
                          color={item.isGranted ? accentColor : iconColor}
                          strokeWidth={1.65}
                        />
                      </View>
                      <View className="flex-1">
                        <Text
                          style={{
                            color: tokens.textPrimary,
                            fontFamily: "Inter-Medium",
                            fontSize: 13.5,
                            lineHeight: 18,
                          }}
                        >
                          {item.title}
                        </Text>
                        <Text
                          className="mt-0.5"
                          style={{
                            color: tokens.textSecondary,
                            fontFamily: "Inter-Regular",
                            fontSize: 11.5,
                            lineHeight: 15,
                          }}
                        >
                          {item.description}
                        </Text>
                      </View>
                    </View>

                    {item.isGranted ? (
                      <View
                        className="px-2.5 py-1 rounded-[6px] flex-row items-center gap-1"
                        style={{
                          backgroundColor: tokens.accentContainer,
                        }}
                      >
                        <Check size={12} color={accentColor} strokeWidth={2.2} />
                        <Text
                          style={{
                            color: tokens.onAccentContainer,
                            fontFamily: "Inter-SemiBold",
                            fontSize: 11.5,
                          }}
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
                        className="px-3 py-1 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.accent,
                          minHeight: 30,
                        }}
                      >
                        <Text
                          style={{
                            color: tokens.onAccent,
                            fontFamily: "Inter-SemiBold",
                            fontSize: 12,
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
        <View className="mb-5">
          <Text
            className="mb-2 px-0.5"
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-Medium",
              fontSize: 13,
            }}
          >
            Optional access
          </Text>

          <View className="flex-col gap-2">
            {optionalItems.map((item) => {
              const IconComponent = item.icon;
              return (
                <Card
                  key={item.id}
                  className="flex-col"
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2.5">
                      <View
                        className="w-8 h-8 rounded-[8px] items-center justify-center shrink-0"
                        style={{
                          backgroundColor: item.isGranted ? tokens.accentContainer : tokens.background,
                          borderColor: item.isGranted ? `${tokens.accent}44` : tokens.borderSubtle,
                          borderWidth: 1,
                        }}
                      >
                        <IconComponent
                          size={16}
                          color={item.isGranted ? accentColor : iconColor}
                          strokeWidth={1.65}
                        />
                      </View>
                      <View className="flex-1">
                        <Text
                          style={{
                            color: tokens.textPrimary,
                            fontFamily: "Inter-Medium",
                            fontSize: 13.5,
                            lineHeight: 18,
                          }}
                        >
                          {item.title}
                        </Text>
                        <Text
                          className="mt-0.5"
                          style={{
                            color: tokens.textSecondary,
                            fontFamily: "Inter-Regular",
                            fontSize: 11.5,
                            lineHeight: 15,
                          }}
                        >
                          {item.description}
                        </Text>
                      </View>
                    </View>

                    {item.isGranted ? (
                      <View
                        className="px-2.5 py-1 rounded-[6px] flex-row items-center gap-1"
                        style={{
                          backgroundColor: tokens.accentContainer,
                        }}
                      >
                        <Check size={12} color={accentColor} strokeWidth={2.2} />
                        <Text
                          style={{
                            color: tokens.onAccentContainer,
                            fontFamily: "Inter-SemiBold",
                            fontSize: 11.5,
                          }}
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
                        className="px-3 py-1 rounded-[8px] items-center justify-center"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderSubtle,
                          borderWidth: 1,
                          minHeight: 30,
                        }}
                      >
                        <Text
                          style={{
                            color: tokens.textPrimary,
                            fontFamily: "Inter-SemiBold",
                            fontSize: 12,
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
          <SpringPressable
            haptic="tick"
            scaleTo={0.97}
            onPress={buttonAction}
            accessibilityRole="button"
            accessibilityLabel={buttonLabel}
            style={{
              height: 40,
              borderRadius: 8,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: tokens.onAccent, fontFamily: "Inter-SemiBold", fontSize: 13.5 }}>
              {buttonLabel}
            </Text>
          </SpringPressable>

          <Text
            className="text-center pt-2"
            style={{
              color: tokens.textTertiary,
              fontFamily: "Inter-Regular",
              fontSize: 11.5,
            }}
          >
            Notifications and battery exemption are optional
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};
