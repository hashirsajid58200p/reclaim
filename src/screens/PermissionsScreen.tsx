import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StatusBar,
  Platform,
  AppState,
  useWindowDimensions,
  ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import Svg, { Path } from "react-native-svg";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { StorageService } from "../services/storage";
import { Switch } from "../components/ui/MechanicalSwitch";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { InlineNotice } from "../components/ui/InlineNotice";
import { HapticsService } from "../services/haptics";
import { AccessibilityServiceStatus, ColorTheme } from "../types";
import { getThemeSurfaces } from "../theme/tokens";

const PERMISSIONS_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/redesign/permissions-hero-coral.png"),
  ocean: require("../../assets/redesign/permissions-hero-ocean.png"),
  glacier: require("../../assets/redesign/permissions-hero-glacier.png"),
  mint: require("../../assets/redesign/permissions-hero-mint.png"),
  apricot: require("../../assets/redesign/permissions-hero-apricot.png"),
};

type PermissionGlyphName =
  | "usageStats"
  | "overlay"
  | "accessibility"
  | "batteryOptimization"
  | "exactAlarms"
  | "notifications"
  | "deviceAdmin";

// Standard Android Material Symbols icon paths for system permission rows.
const PERMISSION_ICON_PATHS: Record<PermissionGlyphName, string> = {
  usageStats:
    "M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z",
  overlay:
    "M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z",
  accessibility:
    "M12 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm9 7h-6v13h-2v-6h-2v6H9V9H3V7h18v2z",
  batteryOptimization:
    "M15.67 4H14V2h-4v2H8.33C7.6 4 7 4.6 7 5.33v15.33C7 21.4 7.6 22 8.33 22h7.33c.74 0 1.34-.6 1.34-1.33V5.33C17 4.6 16.4 4 15.67 4zM11 20v-5.5H9L13 7v5.5h2L11 20z",
  exactAlarms:
    "M12 22c4.97 0 9-4.03 9-9s-4.03-9-9-9-9 4.03-9 9 4.03 9 9 9zm0-16c3.86 0 7 3.14 7 7s-3.14 7-7 7-7-3.14-7-7 3.14-7 7-7zm.5 3H11v5l4.25 2.52.75-1.23-3.5-2.07V9zM7.88 3.39L6.6 1.86 2 5.71l1.29 1.53 4.59-3.85zm14.12 2.32l-4.6-3.86-1.29 1.53 4.6 3.86L22 5.71z",
  notifications:
    "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
  deviceAdmin:
    "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z",
};

interface PermissionItem {
  id: PermissionGlyphName;
  title: string;
  description: string;
  isGranted: boolean;
  onGrant: () => void;
}

/**
 * System permissions setup screen (Screen 03) for usage access, overlay,
 * accessibility enforcement, battery exemption, and limit warnings.
 */
export const PermissionsScreen: React.FC = () => {
  const {
    permissions,
    refreshPermissions,
    enforcementMode,
    updateEnforcementMode,
    setCurrentScreen,
    previousScreen,
    effectiveTheme,
    colorTheme,
    tokens,
  } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const openedFromApp = previousScreen === "settings" || previousScreen === "home";
  const [setupCompleted, setSetupCompleted] = useState<boolean | null>(openedFromApp ? true : null);
  const [canGoBack, setCanGoBack] = useState(openedFromApp);
  const [accessibilityStatus, setAccessibilityStatus] = useState<AccessibilityServiceStatus | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 740;
  const surfaces = getThemeSurfaces(colorTheme, isDark);

  const screenBg = surfaces.canvas;
  const titleColor = surfaces.textPrimary;
  const subtitleColor = surfaces.textSecondary;
  const cardBg = surfaces.surface;
  const cardBorder = surfaces.border;
  const inactiveDotColor = surfaces.inactiveDot;

  useEffect(() => {
    let active = true;
    Promise.all([
      StorageService.isOnboardingCompleted(),
      StorageService.hasSetupCompleted(),
    ])
      .then(([_onboardingDone, setupDone]) => {
        if (!active) return;
        setCanGoBack(openedFromApp || setupDone);
        setSetupCompleted(openedFromApp || setupDone);
      })
      .catch(() => {
        if (!active) return;
        setCanGoBack(openedFromApp);
        setSetupCompleted(openedFromApp);
      });
    return () => {
      active = false;
    };
  }, [openedFromApp]);

  useEffect(() => {
    let active = true;
    const syncState = () => {
      refreshPermissions();
      NativeBridge.getAccessibilityServiceStatus()
        .then((status) => {
          if (active) setAccessibilityStatus(status);
        })
        .catch(() => {});
    };

    syncState();

    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState === "active") {
        syncState();
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [refreshPermissions]);

  const isUsageStatsGranted = permissions.usageStats;
  const isOverlayGranted = permissions.overlay;
  const isAccessibilityGranted = permissions.accessibility;
  const isNotificationsGranted = permissions.notifications;
  const isBatteryOptimizationGranted = permissions.batteryOptimization;
  const isExactAlarmsGranted = permissions.exactAlarms;
  const isDeviceAdminGranted = permissions.deviceAdmin;
  const isInstantMode = enforcementMode === "instant_accessibility";

  const handleGrantUsageStats = () => {
    HapticsService.tick();
    setStatusNotice(null);
    NativeBridge.openUsageStatsSettings();
  };

  const handleGrantOverlay = () => {
    HapticsService.tick();
    setStatusNotice(null);
    NativeBridge.openOverlaySettings();
  };

  const handleGrantAccessibility = () => {
    HapticsService.tick();
    setStatusNotice(null);
    NativeBridge.openAccessibilitySettings();
  };

  const handleGrantNotifications = async () => {
    HapticsService.tick();
    setStatusNotice(null);
    if (isNotificationsGranted) {
      NativeBridge.openNotificationSettings();
      return;
    }
    const granted = await NativeBridge.requestNotificationPermission();
    await refreshPermissions();
    if (!granted) {
      NativeBridge.openNotificationSettings();
    }
  };

  const handleGrantBatteryOptimization = async () => {
    HapticsService.tick();
    setStatusNotice(null);
    if (!isBatteryOptimizationGranted) {
      await NativeBridge.requestIgnoreBatteryOptimization();
      await refreshPermissions();
    } else {
      NativeBridge.openOemBackgroundSettings();
    }
  };

  const handleGrantExactAlarms = () => {
    HapticsService.tick();
    setStatusNotice(null);
    NativeBridge.openExactAlarmSettings();
  };

  const handleToggleDeviceAdmin = async () => {
    HapticsService.tick();
    setStatusNotice(null);
    if (!isDeviceAdminGranted) {
      await NativeBridge.requestDeviceAdmin();
      await refreshPermissions();
      return;
    }
    const removed = await NativeBridge.removeDeviceAdmin();
    await refreshPermissions();
    if (!removed) {
      setStatusNotice(
        "Active app limits are currently enforced. Uninstall protection cannot be disabled until 12:00 AM."
      );
    }
  };

  const showOnboardingDots = setupCompleted === false;
  const needsMissingCorePermission =
    !isUsageStatsGranted ||
    !isOverlayGranted ||
    (isInstantMode && !isAccessibilityGranted);
  const showFinishSetupButton = setupCompleted === false && !needsMissingCorePermission;
  const showPrimaryAction = needsMissingCorePermission || showFinishSetupButton;

  let buttonLabel = "Finish Setup";
  let buttonAction: () => void | Promise<void> = async () => {
    HapticsService.tick();
    try {
      await StorageService.setSetupCompleted(true);
    } catch {
      // Proceed even if persistence fails transiently
    }
    setCurrentScreen("home");
  };

  if (!isUsageStatsGranted) {
    buttonLabel = "Enable Usage Access";
    buttonAction = handleGrantUsageStats;
  } else if (!isOverlayGranted) {
    buttonLabel = "Enable Overlay Access";
    buttonAction = handleGrantOverlay;
  } else if (isInstantMode && !isAccessibilityGranted) {
    buttonLabel =
      accessibilityStatus?.state === "NEEDS_REBIND"
        ? "Refresh Accessibility"
        : "Enable Accessibility";
    buttonAction = handleGrantAccessibility;
  }

  const accessibilityDescription = (() => {
    if (accessibilityStatus?.state === "NEEDS_REBIND") {
      return "Needs refresh — toggle Accessibility off and back on";
    }
    if (!isAccessibilityGranted && accessibilityStatus?.restrictedSettingsLikely) {
      return "If toggle is greyed out, allow Restricted Settings in App Info";
    }
    if (isInstantMode) {
      return "Detect and block limited apps instantly";
    }
    return "Optional sub-100ms blocking; keep off for strict banking apps";
  })();

  const permissionItems: PermissionItem[] = [
    {
      id: "usageStats",
      title: "Usage Access",
      description: "See daily screen time per app",
      isGranted: isUsageStatsGranted,
      onGrant: handleGrantUsageStats,
    },
    {
      id: "overlay",
      title: "Appear on Top",
      description: "Show lock screens over blocked apps",
      isGranted: isOverlayGranted,
      onGrant: handleGrantOverlay,
    },
    {
      id: "accessibility",
      title: isInstantMode ? "Accessibility Service" : "Instant Shield (Optional)",
      description: accessibilityDescription,
      isGranted: isAccessibilityGranted,
      onGrant: handleGrantAccessibility,
    },
    {
      id: "batteryOptimization",
      title: "Background & OEM Access",
      description: isBatteryOptimizationGranted
        ? "Battery unrestricted — tap for OEM auto-start settings"
        : "Keep limits active without system stops",
      isGranted: isBatteryOptimizationGranted,
      onGrant: handleGrantBatteryOptimization,
    },
    {
      id: "exactAlarms",
      title: "Exact Midnight Alarms",
      description: "Reset daily limits at 12:00 AM sharp",
      isGranted: isExactAlarmsGranted,
      onGrant: handleGrantExactAlarms,
    },
    {
      id: "notifications",
      title: "Notifications",
      description: "Alert you 5 minutes before a limit",
      isGranted: isNotificationsGranted,
      onGrant: handleGrantNotifications,
    },
    {
      id: "deviceAdmin",
      title: "Uninstall Protection",
      description: "Stop uninstall while any app is locked",
      isGranted: isDeviceAdminGranted,
      onGrant: handleToggleDeviceAdmin,
    },
  ];

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + (isCompactHeight ? 8 : 12);
  const bottomPadding = Math.max(insets.bottom, 14) + (isCompactHeight ? 8 : 12);

  const hasBottomFooter = showOnboardingDots || showPrimaryAction;
  const maxContentWidth = Math.min(width, 480);
  const heroWidth = Math.min(
    maxContentWidth - 170,
    hasBottomFooter ? (isCompactHeight ? 132 : 152) : (isCompactHeight ? 140 : 162)
  );
  const heroHeight = Math.round(heroWidth * (715 / 960));

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingBottom: bottomPadding,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: hasBottomFooter ? "space-between" : "flex-start",
        }}
      >
        {canGoBack && (
          <View
            style={{
              width: "100%",
              maxWidth: maxContentWidth,
              alignItems: "flex-start",
              marginBottom: 4,
            }}
          >
            <SpringPressable
              haptic="tick"
              scaleTo={0.92}
              onPress={() => setCurrentScreen(previousScreen === "home" ? "home" : "settings")}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: tokens.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronLeft size={19} color={tokens.onAccent} strokeWidth={2.2} />
            </SpringPressable>
          </View>
        )}

        <View
          style={{
            width: "100%",
            maxWidth: maxContentWidth,
            alignItems: "center",
            flex: hasBottomFooter ? undefined : 1,
            justifyContent: hasBottomFooter ? "flex-start" : "center",
          }}
        >
          <Image
            source={PERMISSIONS_HERO_ASSETS[colorTheme] || PERMISSIONS_HERO_ASSETS.coral}
            resizeMode="contain"
            accessible
            accessibilityLabel="Cat checking off a privacy verification checklist"
            style={{
              width: heroWidth,
              height: heroHeight,
              marginBottom: isCompactHeight ? 8 : 10,
            }}
          />

          <Text
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={{
              width: "100%",
              textAlign: "center",
              fontFamily: "Inter-Bold",
              fontSize: isCompactHeight ? 20 : 22,
              lineHeight: isCompactHeight ? 25 : 27,
              letterSpacing: -0.45,
              includeFontPadding: false,
              color: titleColor,
            }}
          >
            {"Required "}
            <Text style={{ color: tokens.accent }}>Permissions</Text>
          </Text>

          <Text
            style={{
              textAlign: "center",
              maxWidth: 300,
              marginTop: 4,
              marginBottom: isCompactHeight ? 10 : 12,
              fontFamily: "Inter-Regular",
              fontSize: 12,
              lineHeight: 17,
              includeFontPadding: false,
              color: subtitleColor,
            }}
          >
            Completely offline. No data leaves your device.
          </Text>

          <View style={{ width: "100%", marginBottom: isCompactHeight ? 10 : 12 }}>
            <SlidingSegmentedControl
              options={[
                { label: "Banking Safe", value: "banking_safe" as const },
                { label: "Instant Shield", value: "instant_accessibility" as const },
              ]}
              value={enforcementMode}
              onChange={(mode) => {
                setStatusNotice(null);
                updateEnforcementMode(mode);
              }}
              containerStyle={{
                backgroundColor: cardBg,
                borderColor: cardBorder,
              }}
              activeColor={tokens.accent}
              activeTextColor={tokens.onAccent}
              inactiveTextColor={subtitleColor}
              height={36}
              borderRadius={10}
              fontSize={12.5}
            />
            <Text
              style={{
                textAlign: "center",
                marginTop: 5,
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 15,
                includeFontPadding: false,
                color: subtitleColor,
              }}
            >
              {isInstantMode
                ? "Instant Accessibility blocks apps immediately (some banking apps may flag Accessibility)."
                : "Banking Safe works without Accessibility enabled so banking apps run undisturbed."}
            </Text>
          </View>

          <View
            style={{
              width: "100%",
              backgroundColor: cardBg,
              borderWidth: 1,
              borderColor: cardBorder,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            {permissionItems.map((item, idx) => {
              const isLast = idx === permissionItems.length - 1;
              return (
                <SpringPressable
                  key={item.id}
                  haptic="none"
                  scaleTo={0.985}
                  onPress={item.onGrant}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}, ${item.isGranted ? "Enabled" : "Disabled"}`}
                  style={{
                    width: "100%",
                    paddingHorizontal: 13,
                    paddingVertical: isCompactHeight ? 9 : 10.5,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    borderBottomWidth: isLast ? 0 : 1,
                    borderBottomColor: cardBorder,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 11, flex: 1 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: tokens.accent,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Svg width={18} height={18} viewBox="0 0 24 24">
                        <Path
                          d={PERMISSION_ICON_PATHS[item.id]}
                          fill={tokens.onAccent}
                          fillRule="evenodd"
                        />
                      </Svg>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: "Inter-SemiBold",
                          fontSize: 13.5,
                          lineHeight: 18,
                          includeFontPadding: false,
                          color: titleColor,
                        }}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={{
                          marginTop: 2,
                          fontFamily: "Inter-Regular",
                          fontSize: 12,
                          lineHeight: 16,
                          includeFontPadding: false,
                          color: subtitleColor,
                        }}
                      >
                        {item.description}
                      </Text>
                    </View>
                  </View>

                  <Switch
                    value={item.isGranted}
                    onValueChange={item.onGrant}
                    accessibilityLabel={`Toggle ${item.title}`}
                  />
                </SpringPressable>
              );
            })}
          </View>

          {statusNotice && (
            <View style={{ width: "100%", marginTop: 10 }}>
              <InlineNotice message={statusNotice} />
            </View>
          )}
        </View>

        {(showOnboardingDots || showPrimaryAction) && (
          <View
            style={{
              width: "100%",
              maxWidth: 360,
              alignItems: "center",
              paddingTop: 18,
            }}
          >
            {showOnboardingDots && (
              <View
                accessible
                accessibilityLabel="Permissions setup, step 4 of 4"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  marginBottom: isCompactHeight ? 12 : 16,
                }}
              >
                {[0, 1, 2, 3].map((dotIndex) => (
                  <View
                    key={dotIndex}
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: dotIndex === 3 ? tokens.accent : inactiveDotColor,
                    }}
                  />
                ))}
              </View>
            )}

            {showPrimaryAction && (
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                onPress={() => {
                  void buttonAction();
                }}
                accessibilityRole="button"
                accessibilityLabel={buttonLabel}
                style={{
                  height: 50,
                  borderRadius: 14,
                  alignSelf: "center",
                  paddingHorizontal: 40,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 15.5,
                    lineHeight: 20,
                    includeFontPadding: false,
                    color: tokens.onAccent,
                  }}
                >
                  {buttonLabel}
                </Text>
              </SpringPressable>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};
