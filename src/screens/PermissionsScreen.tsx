import React, { useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, StatusBar, Platform, AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Shield, Check, AppWindow, Eye, Lock, Bell, Zap, CircleAlert } from "lucide-react-native";
import { HapticsService } from "../services/haptics";

export const PermissionsScreen: React.FC = () => {
  const { permissions, refreshPermissions, setCurrentScreen, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#8C9CAE" : "#5E6F84";
  const accentColor = isDark ? "#A3BFE1" : "#385D86";

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
      : Math.max(insets.top, 16);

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
    }, 3000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [refreshPermissions]);

  const isUsageStatsGranted = permissions.usageStats;
  const isOverlayGranted = permissions.overlay;
  const isAccessibilityGranted = permissions.accessibility;
  const isDeviceAdminGranted = permissions.deviceAdmin;
  const isNotificationsGranted = permissions.notifications;
  const isBatteryOptimizationGranted = permissions.batteryOptimization;

  const allGranted = isUsageStatsGranted && isOverlayGranted && isAccessibilityGranted && isDeviceAdminGranted;

  const handleGrantUsageStats = () => {
    NativeBridge.openUsageStatsSettings();
  };

  const handleGrantOverlay = () => {
    NativeBridge.openOverlaySettings();
  };

  const handleGrantAccessibility = () => {
    NativeBridge.openAccessibilitySettings();
  };

  const handleGrantDeviceAdmin = () => {
    NativeBridge.requestDeviceAdmin();
  };

  const handleGrantNotifications = () => {
    NativeBridge.requestNotificationPermission();
  };

  const handleGrantBatteryOptimization = () => {
    NativeBridge.requestIgnoreBatteryOptimization();
  };

  const permissionItems = [
    {
      id: "usageStats",
      title: "Usage access",
      description: "Allows Blackout to measure your daily screen time across applications.",
      icon: Eye,
      isGranted: isUsageStatsGranted,
      onGrant: handleGrantUsageStats,
      isRequired: true,
    },
    {
      id: "overlay",
      title: "Display over other apps",
      description: "Presents the calm lockout screen when an allowance is reached.",
      icon: AppWindow,
      isGranted: isOverlayGranted,
      onGrant: handleGrantOverlay,
      isRequired: true,
    },
    {
      id: "accessibility",
      title: "Accessibility service",
      description: "Detects active applications in real time to enforce daily limits.",
      icon: CircleAlert,
      isGranted: isAccessibilityGranted,
      onGrant: handleGrantAccessibility,
      isRequired: true,
    },
    {
      id: "deviceAdmin",
      title: "Device administrator",
      description: "Prevents accidental uninstallation while daily limits are active.",
      icon: Lock,
      isGranted: isDeviceAdminGranted,
      onGrant: handleGrantDeviceAdmin,
      isRequired: true,
    },
    {
      id: "notifications",
      title: "Notifications",
      description: "Sends 5-minute warnings before an app reaches its daily limit.",
      icon: Bell,
      isGranted: isNotificationsGranted,
      onGrant: handleGrantNotifications,
      isRequired: false,
    },
    {
      id: "batteryOptimization",
      title: "Background battery exemption",
      description: "Guarantees reliable midnight resets and continuous tracking.",
      icon: Zap,
      isGranted: isBatteryOptimizationGranted,
      onGrant: handleGrantBatteryOptimization,
      isRequired: false,
    },
  ];

  return (
    <View style={{ paddingTop: topPadding }} className="flex-1 bg-[#F5F7FA] dark:bg-[#11151B]">
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 36 }}
        className="flex-1 px-5 pt-4"
      >
        <View className="items-center justify-center my-auto py-2">
          {/* Top Icon */}
          <View className="mb-4 rounded-full w-14 h-14 bg-[#E6EDF5] dark:bg-[#233245] justify-center items-center">
            <Shield size={28} color={accentColor} strokeWidth={2} />
          </View>

          {/* Heading */}
          <Text className="font-body-semibold text-[24px] text-[#1A2029] dark:text-[#EDF2F7] text-center mb-1">
            System permissions
          </Text>

          {/* Description */}
          <Text className="font-body text-[13px] text-[#5E6F84] dark:text-[#8C9CAE] text-center mb-6 max-w-[320px] leading-relaxed">
            Blackout is local-first with zero telemetry. Permissions are required to measure usage and enforce active limits.
          </Text>

          {/* Permission Cards */}
          <View className="w-full flex-col gap-3 mb-6">
            {permissionItems.map((item) => {
              const IconComponent = item.icon;

              return (
                <Card
                  key={item.id}
                  className="p-4 rounded-[16px] flex-col bg-white dark:bg-[#1A2029] border-[#DFE5ED] dark:border-[#303C4D]"
                >
                  <View className="flex-row items-start gap-3">
                    <View className="w-9 h-9 rounded-[8px] bg-[#EEF2F6] dark:bg-[#222B37] items-center justify-center shrink-0 mt-0.5">
                      <IconComponent
                        size={18}
                        color={item.isGranted ? accentColor : iconColor}
                        strokeWidth={2}
                      />
                    </View>

                    <View className="flex-1 pr-1">
                      <View className="flex-row items-center justify-between">
                        <Text className="font-body-semibold text-[14px] text-[#1A2029] dark:text-[#EDF2F7]">
                          {item.title}
                        </Text>
                        {item.isRequired ? (
                          <Text className="text-[11px] font-body text-[#5E6F84] dark:text-[#8C9CAE]">
                            Required
                          </Text>
                        ) : null}
                      </View>

                      <Text className="font-body text-[12px] text-[#5E6F84] dark:text-[#8C9CAE] mt-0.5 leading-relaxed">
                        {item.description}
                      </Text>

                      <View className="flex-row justify-end mt-3">
                        {item.isGranted ? (
                          <View className="bg-[#E6EDF5] dark:bg-[#233245] border border-[#385D86]/20 dark:border-[#A3BFE1]/20 px-3 py-1.5 rounded-[6px] flex-row items-center gap-1.5">
                            <Check size={13} color={accentColor} strokeWidth={2.5} />
                            <Text className="text-[12px] font-body-semibold text-[#2B4A6F] dark:text-[#C7DBF0]">
                              Granted
                            </Text>
                          </View>
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={item.onGrant}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="bg-[#385D86] dark:bg-[#A3BFE1] px-4 py-2 rounded-[12px] items-center justify-center min-h-[36px]"
                          >
                            <Text className="text-[12px] font-body-semibold text-white dark:text-[#11151B]">
                              Grant
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>

          {/* Main Action Button */}
          <Button
            label={allGranted ? "Continue to Blackout" : "Grant required permissions"}
            variant="primary"
            onPress={() => {
              if (allGranted) {
                HapticsService.tick();
                setCurrentScreen("home");
              } else {
                HapticsService.tick();
                if (!isUsageStatsGranted) handleGrantUsageStats();
                else if (!isOverlayGranted) handleGrantOverlay();
                else if (!isAccessibilityGranted) handleGrantAccessibility();
                else if (!isDeviceAdminGranted) handleGrantDeviceAdmin();
                else if (!isNotificationsGranted) handleGrantNotifications();
                else if (!isBatteryOptimizationGranted) handleGrantBatteryOptimization();
              }
            }}
          />

          <Text className="font-body text-[12px] text-[#5E6F84] dark:text-[#8C9CAE] max-w-[280px] text-center pt-3 leading-relaxed">
            All usage metrics are stored privately on your device with zero cloud tracking.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};
