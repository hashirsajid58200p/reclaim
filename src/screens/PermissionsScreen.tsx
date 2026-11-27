import React, { useEffect, useRef, useState } from "react";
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
  CaretDownIcon,
  CaretLeftIcon,
  CaretUpIcon,
  ChartBarIcon,
  LockIcon,
  ShieldCheckIcon,
  StackIcon,
  type Icon,
} from "phosphor-react-native";
import { useApp } from "../context/AppContext";
import { NativeBridge } from "../services/nativeBridge";
import { StorageService } from "../services/storage";
import { Switch } from "../components/ui/Switch";
import { FlushSegmentedGroup, SpringPressable } from "../components/ui/AnimatedPrimitives";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AccessibilityServiceStatus, ColorTheme } from "../types";
import { getThemeSurfaces, resolveColorTheme } from "../theme/tokens";

const PERMISSIONS_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/permissions/permissions-hero-coral.webp"),
  ocean: require("../../assets/illustrations/permissions/permissions-hero-ocean.webp"),
  glacier: require("../../assets/illustrations/permissions/permissions-hero-glacier.webp"),
  mint: require("../../assets/illustrations/permissions/permissions-hero-mint.webp"),
  apricot: require("../../assets/illustrations/permissions/permissions-hero-apricot.webp"),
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
  deviceAdmin: LockIcon,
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
  const [showOptional, setShowOptional] = useState<boolean>(openedFromApp);
  const notifPromptDeniedRef = useRef(false);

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
    StorageService.hasSetupCompleted()
      .then((setupDone) => {
        if (!active) return;
        const instant = enforcementMode === "instant_accessibility";
        const missingRequired = !permissions.usageStats || !permissions.overlay || (instant && !permissions.accessibility);
        const canNavBack = openedFromApp || (setupDone && !missingRequired);
        setCanGoBack(canNavBack);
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
  }, [openedFromApp, permissions.usageStats, permissions.overlay, permissions.accessibility, enforcementMode]);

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
      notifPromptDeniedRef.current = false;
      NativeBridge.openNotificationSettings();
      return;
    }
    if (notifPromptDeniedRef.current) {
      NativeBridge.openNotificationSettings();
      return;
    }
    const granted = await NativeBridge.requestNotificationPermission();
    await refreshPermissions();
    if (!granted) {
      notifPromptDeniedRef.current = true;
      setStatusNotice("Notifications denied. Tap Notifications again to open system settings.");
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
    if (removed) {
      setTimeout(() => {
        void refreshPermissions();
      }, 180);
    } else {
      setStatusNotice(
        "App limits are currently active. Uninstall protection can be turned off after 12:00 AM."
      );
    }
  };

  const showOnboardingDots = setupCompleted === false;
  const needsMissingCorePermission =
    !isUsageStatsGranted || !isOverlayGranted || (isInstantMode && !isAccessibilityGranted);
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
    buttonLabel = "Allow Usage access";
    buttonAction = handleGrantUsageStats;
  } else if (!isOverlayGranted) {
    buttonLabel = "Allow Display over other apps";
    buttonAction = handleGrantOverlay;
  } else if (isInstantMode && !isAccessibilityGranted) {
    buttonLabel = "Enable Accessibility Service";
    buttonAction = handleGrantAccessibility;
  }

  const accessibilityDescription = (() => {
    if (accessibilityStatus?.state === "NEEDS_REBIND") {
      return "Needs refresh — turn Reclaim off and back on in Accessibility";
    }
    if (!isAccessibilityGranted && accessibilityStatus?.restrictedSettingsLikely) {
      return "If blocked, allow Restricted settings in App info";
    }
    return "Optional instant blocking (turn off if a banking app warns)";
  })();

  const accessibilityItem: PermissionItem = {
    id: "accessibility",
    title: "Accessibility",
    description: accessibilityDescription,
    isGranted: isAccessibilityGranted,
    onGrant: handleGrantAccessibility,
  };

  const requiredItems: PermissionItem[] = [
    {
      id: "usageStats",
      title: "Usage access",
      description: "See daily time spent in each app",
      isGranted: isUsageStatsGranted,
      onGrant: handleGrantUsageStats,
    },
    {
      id: "overlay",
      title: "Display over other apps",
      description: "Show a block screen when a limit is reached",
      isGranted: isOverlayGranted,
      onGrant: handleGrantOverlay,
    },
    ...(isInstantMode ? [accessibilityItem] : []),
  ];

  const recommendedItems: PermissionItem[] = [
    {
      id: "batteryOptimization",
      title: "Allow background usage",
      description: isBatteryOptimizationGranted
        ? "Unrestricted — tap for battery settings"
        : "Keeps app limits active in the background",
      isGranted: isBatteryOptimizationGranted,
      onGrant: handleGrantBatteryOptimization,
    },
    {
      id: "notifications",
      title: "Notifications",
      description: "Remind 5 min before a limit is reached",
      isGranted: isNotificationsGranted,
      onGrant: handleGrantNotifications,
    },
    {
      id: "exactAlarms",
      title: "Alarms & reminders",
      description: "Reset daily limits at 12:00 AM",
      isGranted: isExactAlarmsGranted,
      onGrant: handleGrantExactAlarms,
    },
    {
      id: "deviceAdmin",
      title: "Uninstall protection",
      description: "Prevent uninstalling Reclaim while a limit is active",
      isGranted: isDeviceAdminGranted,
      onGrant: handleToggleDeviceAdmin,
    },
    ...(!isInstantMode ? [accessibilityItem] : []),
  ];

  const optionalGrantedCount = recommendedItems.filter((item) => item.isGranted).length;

  const renderPermissionGroup = (
    groupTitle: string,
    items: PermissionItem[],
    marginTop = 0
  ) => (
    <View style={{ width: "100%", marginTop }}>
      {groupTitle ? (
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
      ) : null}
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
            numberOfLines={2}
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
            {"App "}
            <Text style={{ color: tokens.accentInk }}>Permissions</Text>
          </Text>

          <Text
            style={{
              textAlign: "center",
              maxWidth: 300,
              marginTop: 4,
              marginBottom: isCompactHeight ? 12 : 14,
              fontFamily: "Inter-Regular",
              fontSize: 12.5,
              lineHeight: 17,
              includeFontPadding: false,
              color: subtitleColor,
            }}
          >
            Everything stays private on your phone.
          </Text>

          <View style={{ width: "100%", marginBottom: isCompactHeight ? 12 : 14 }}>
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
              Blocking mode
            </Text>
            <FlushSegmentedGroup
              options={[
                { label: "Standard (Banking-safe)", value: "banking_safe" as const },
                { label: "Instant (Accessibility)", value: "instant_accessibility" as const },
              ]}
              value={enforcementMode}
              onChange={(nextMode) => {
                void updateEnforcementMode(nextMode);
              }}
              height={42}
              borderRadius={12}
              borderColor={cardBorder}
              activeBackgroundColor={tokens.accent}
              inactiveBackgroundColor={cardBg}
              activeTextColor={tokens.onAccent}
              inactiveTextColor={subtitleColor}
              fontSize={12}
            />
          </View>

          {renderPermissionGroup("Required", requiredItems)}

          <View style={{ width: "100%", marginTop: isCompactHeight ? 12 : 14 }}>
            <SpringPressable
              haptic="tick"
              scaleTo={0.99}
              onPress={() => setShowOptional((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={`Optional settings, ${optionalGrantedCount} of ${recommendedItems.length} enabled`}
              accessibilityState={{ expanded: showOptional }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 2,
                paddingVertical: 6,
                minHeight: 36,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  flexShrink: 1,
                  paddingRight: 8,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13.5,
                  lineHeight: 18,
                  includeFontPadding: false,
                  color: subtitleColor,
                }}
              >
                {`Optional permissions (${optionalGrantedCount}/${recommendedItems.length})`}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                    color: tokens.accentInk,
                  }}
                >
                  {showOptional ? "Hide" : "Show"}
                </Text>
                {showOptional ? (
                  <CaretUpIcon size={13} color={tokens.accentInk} weight="bold" />
                ) : (
                  <CaretDownIcon size={13} color={tokens.accentInk} weight="bold" />
                )}
              </View>
            </SpringPressable>

            {showOptional && renderPermissionGroup("", recommendedItems, 4)}
          </View>

          {!isAccessibilityGranted &&
            accessibilityStatus?.restrictedSettingsLikely &&
            (isInstantMode || showOptional) && (
              <View style={{ width: "100%", marginTop: 10 }}>
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.985}
                  onPress={() => NativeBridge.openAppInfoSettings()}
                  accessibilityRole="button"
                  accessibilityLabel="Open App info to allow Restricted settings"
                  style={{
                    width: "100%",
                    paddingHorizontal: 13,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: "Inter-Medium",
                      fontSize: 12.5,
                      lineHeight: 17,
                      includeFontPadding: false,
                      color: subtitleColor,
                    }}
                  >
                    Accessibility blocked? Allow Restricted settings in App info
                  </Text>
                  <Text
                    style={{
                      marginLeft: 8,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 12.5,
                      lineHeight: 17,
                      includeFontPadding: false,
                      color: tokens.accentInk,
                    }}
                  >
                    Open App info
                  </Text>
                </SpringPressable>
              </View>
            )}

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
                  minHeight: 50,
                  borderRadius: 14,
                  alignSelf: "center",
                  paddingHorizontal: 28,
                  paddingVertical: 12,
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
