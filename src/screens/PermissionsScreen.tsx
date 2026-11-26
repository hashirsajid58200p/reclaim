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
import {
  AlarmIcon,
  BatteryChargingIcon,
  BellIcon,
  CaretLeftIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  ShieldIcon,
  StackIcon,
  type Icon,
} from "phosphor-react-native";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { StorageService } from "../services/storage";
import { Switch } from "../components/ui/Switch";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AccessibilityServiceStatus, ColorTheme } from "../types";
import { getThemeSurfaces, resolveColorTheme } from "../theme/tokens";

const PERMISSIONS_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/permissions/permissions-hero-coral.png"),
  ocean: require("../../assets/illustrations/permissions/permissions-hero-ocean.png"),
  glacier: require("../../assets/illustrations/permissions/permissions-hero-glacier.png"),
  mint: require("../../assets/illustrations/permissions/permissions-hero-mint.png"),
  apricot: require("../../assets/illustrations/permissions/permissions-hero-apricot.png"),
};

type PermissionGlyphName =
  | "usageStats"
  | "overlay"
  | "accessibility"
  | "batteryOptimization"
  | "exactAlarms"
  | "notifications"
  | "deviceAdmin";

const PERMISSION_ICONS: Record<PermissionGlyphName, Icon> = {
  usageStats: ChartBarIcon,
  overlay: StackIcon,
  accessibility: ShieldCheckIcon,
  batteryOptimization: BatteryChargingIcon,
  exactAlarms: AlarmIcon,
  notifications: BellIcon,
  deviceAdmin: ShieldIcon,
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

  const resolvedTheme = resolveColorTheme(colorTheme);
  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 740;
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);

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
    setStatusNotice(null);
    NativeBridge.openUsageStatsSettings();
  };

  const handleGrantOverlay = () => {
    setStatusNotice(null);
    NativeBridge.openOverlaySettings();
  };

  const handleGrantAccessibility = () => {
    setStatusNotice(null);
    NativeBridge.openAccessibilitySettings();
  };

  const handleGrantNotifications = async () => {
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
    setStatusNotice(null);
    if (!isBatteryOptimizationGranted) {
      await NativeBridge.requestIgnoreBatteryOptimization();
      await refreshPermissions();
    } else {
      NativeBridge.openOemBackgroundSettings();
    }
  };

  const handleGrantExactAlarms = () => {
    setStatusNotice(null);
    NativeBridge.openExactAlarmSettings();
  };

  const handleToggleDeviceAdmin = async () => {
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

  const requiredItems: PermissionItem[] = [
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
    ...(isInstantMode
      ? [
          {
            id: "accessibility" as const,
            title: "Accessibility Service",
            description: accessibilityDescription,
            isGranted: isAccessibilityGranted,
            onGrant: handleGrantAccessibility,
          },
        ]
      : []),
  ];

  const recommendedItems: PermissionItem[] = [
    ...(!isInstantMode
      ? [
          {
            id: "accessibility" as const,
            title: "Instant Shield (Optional)",
            description: accessibilityDescription,
            isGranted: isAccessibilityGranted,
            onGrant: handleGrantAccessibility,
          },
        ]
      : []),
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

  const renderPermissionGroup = (
    groupTitle: string,
    items: PermissionItem[],
    marginTop = 0
  ) => (
    <View style={{ width: "100%", marginTop }}>
      <Text
        style={{
          fontFamily: "Inter-SemiBold",
          fontSize: 13.5,
          lineHeight: 18,
          includeFontPadding: false,
          color: subtitleColor,
          marginBottom: 8,
          paddingHorizontal: 2,
        }}
      >
        {groupTitle}
      </Text>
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
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const IconComponent = PERMISSION_ICONS[item.id];
          return (
            <SpringPressable
              key={item.id}
              haptic="tick"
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
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    backgroundColor: tokens.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <IconComponent size={17} color={tokens.onAccent} weight="fill" />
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
    </View>
  );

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
          paddingHorizontal: 20,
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
              <CaretLeftIcon size={19} color={tokens.onAccent} weight="bold" />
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
            source={PERMISSIONS_HERO_ASSETS[resolvedTheme] || PERMISSIONS_HERO_ASSETS.glacier}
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
            <Text style={{ color: tokens.accentInk }}>Permissions</Text>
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

          {renderPermissionGroup("Required", requiredItems)}
          {renderPermissionGroup("Recommended", recommendedItems, isCompactHeight ? 12 : 14)}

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
                      backgroundColor: dotIndex === 3 ? tokens.accentInk : inactiveDotColor,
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
