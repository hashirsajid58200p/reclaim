import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StatusBar,
  Platform,
  BackHandler,
  useWindowDimensions,
  ActivityIndicator,
  ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BellSlashIcon, CaretLeftIcon, TargetIcon, TimerIcon, type Icon } from "phosphor-react-native";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { HapticsService } from "../services/haptics";
import { getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
import { ColorTheme } from "../types";

const WELCOME_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/onboarding/welcome-hero-coral.webp"),
  ocean: require("../../assets/illustrations/onboarding/welcome-hero-ocean.webp"),
  glacier: require("../../assets/illustrations/onboarding/welcome-hero-glacier.webp"),
  mint: require("../../assets/illustrations/onboarding/welcome-hero-mint.webp"),
  apricot: require("../../assets/illustrations/onboarding/welcome-hero-apricot.webp"),
};

const ONBOARDING_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/onboarding/onboarding-hero-coral.webp"),
  ocean: require("../../assets/illustrations/onboarding/onboarding-hero-ocean.webp"),
  glacier: require("../../assets/illustrations/onboarding/onboarding-hero-glacier.webp"),
  mint: require("../../assets/illustrations/onboarding/onboarding-hero-mint.webp"),
  apricot: require("../../assets/illustrations/onboarding/onboarding-hero-apricot.webp"),
};

interface FeatureHighlight {
  key: string;
  label: string;
  Icon: Icon;
}

const FEATURE_HIGHLIGHTS: FeatureHighlight[] = [
  { key: "limits", label: "Daily\nApp Limits", Icon: TimerIcon },
  { key: "focus", label: "Instant\nFocus Lock", Icon: TargetIcon },
  { key: "distractions", label: "Zero\nDistractions", Icon: BellSlashIcon },
];

/**
 * Steps 2 & 3 of 4 in first-launch setup:
 * Slide 0 (Step 2 of 4): "Take back your time."
 * Slide 1 (Step 3 of 4): "Set boundaries, stay focused." + 3 core feature cards.
 */
export const OnboardingScreen: React.FC = () => {
  const { setCurrentScreen, refreshPermissions, effectiveTheme, colorTheme, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const completing = useRef(false);
  const [step, setStep] = useState<0 | 1>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedTheme = resolveColorTheme(colorTheme);
  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 720;
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);

  const screenBg = surfaces.canvas;
  const titleColor = surfaces.textPrimary;
  const subtitleColor = surfaces.textSecondary;
  const cardBg = isDark ? surfaces.elevated : tokens.accentContainer;
  const cardBorder = surfaces.border;
  const cardTextColor = surfaces.textPrimary;
  const inactiveDotColor = surfaces.inactiveDot;

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + (isCompactHeight ? 14 : 22);
  const bottomPadding = Math.max(insets.bottom, 18) + (isCompactHeight ? 10 : 16);

  const maxContentWidth = Math.min(width, 480);
  const heroWidth =
    step === 0
      ? Math.min(maxContentWidth - 110, isCompactHeight ? 210 : 244)
      : Math.min(maxContentWidth - 124, isCompactHeight ? 196 : 224);
  const heroHeight =
    step === 0
      ? Math.round(heroWidth * (708 / 960))
      : Math.round(heroWidth * (836 / 960));

  const handleBack = useCallback(() => {
    if (completing.current) return;
    HapticsService.tick();
    if (step === 1) {
      setStep(0);
    } else {
      setCurrentScreen("welcome");
    }
  }, [step, setCurrentScreen]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };
    const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => subscription.remove();
  }, [handleBack]);

  const completeOnboarding = async () => {
    if (completing.current) return;
    HapticsService.tick();
    completing.current = true;
    setSaving(true);
    setError(null);
    try {
      await StorageService.setOnboardingCompleted(true);
      const allPermissions = await refreshPermissions();
      if (allPermissions) {
        await StorageService.setSetupCompleted(true);
      }
      setCurrentScreen(allPermissions ? "home" : "permissions");
    } catch {
      setError("Couldn't finish setup. Please try again.");
      completing.current = false;
      setSaving(false);
    }
  };

  const handlePrimaryPress = () => {
    if (step === 0) {
      HapticsService.tick();
      setStep(1);
    } else {
      void completeOnboarding();
    }
  };

  const activeDotIndex = step === 0 ? 1 : 2;

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingBottom: bottomPadding,
          paddingHorizontal: 20,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxContentWidth, alignItems: "flex-start" }}>
          <SpringPressable
            haptic="none"
            scaleTo={0.94}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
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

        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: maxContentWidth,
            alignItems: "center",
            justifyContent: "center",
            paddingVertical: isCompactHeight ? 10 : 16,
          }}
        >
          <Image
            source={
              step === 0
                ? WELCOME_HERO_ASSETS[resolvedTheme] || WELCOME_HERO_ASSETS.glacier
                : ONBOARDING_HERO_ASSETS[resolvedTheme] || ONBOARDING_HERO_ASSETS.glacier
            }
            fadeDuration={0}
            resizeMethod="resize"
            resizeMode="contain"
            accessible
            accessibilityLabel={
              step === 0
                ? "Awake cat holding an hourglass beside a locked smartphone"
                : "Awake cat holding a padlock shield beside a screen time bar chart phone"
            }
            style={{
              width: heroWidth,
              height: heroHeight,
              marginBottom: isCompactHeight ? 18 : 24,
            }}
          />

          <Text
            accessibilityRole="header"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={{
              width: "100%",
              textAlign: "center",
              fontFamily: "Inter-Bold",
              fontSize: step === 0 ? (isCompactHeight ? 23 : 26) : isCompactHeight ? 21 : 23,
              lineHeight: step === 0 ? (isCompactHeight ? 29 : 32) : isCompactHeight ? 27 : 29,
              letterSpacing: -0.45,
              includeFontPadding: false,
              color: titleColor,
            }}
          >
            {step === 0 ? "Take back " : "Set boundaries, "}
            <Text style={{ color: tokens.accentInk }}>
              {step === 0 ? "your time." : "stay focused."}
            </Text>
          </Text>

          <Text
            style={{
              textAlign: "center",
              maxWidth: 312,
              paddingHorizontal: 6,
              marginTop: 12,
              fontFamily: "Inter-Regular",
              fontSize: 13.5,
              lineHeight: 20,
              includeFontPadding: false,
              color: subtitleColor,
            }}
          >
            {step === 0
              ? "Reclaim your focus, build healthier habits, and spend less time on distractions."
              : "Limit distracting apps, lock in deep focus, and get more time for what truly matters."}
          </Text>

          {step === 1 && (
            <View
              style={{
                width: "100%",
                maxWidth: 344,
                flexDirection: "row",
                gap: 10,
                marginTop: isCompactHeight ? 18 : 24,
              }}
            >
              {FEATURE_HIGHLIGHTS.map(({ key, label, Icon }) => (
                <View
                  key={key}
                  style={{
                    flex: 1,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    borderRadius: 16,
                    paddingVertical: isCompactHeight ? 12 : 14,
                    paddingHorizontal: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  <Icon size={22} weight="fill" color={tokens.accentInk} />
                  <Text
                    style={{
                      textAlign: "center",
                      fontFamily: "Inter-Medium",
                      fontSize: 12,
                      lineHeight: 16,
                      includeFontPadding: false,
                      color: cardTextColor,
                    }}
                  >
                    {label}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View
          style={{
            width: "100%",
            maxWidth: 360,
            alignItems: "center",
          }}
        >
          {error && <InlineNotice message={error} />}

          <View
            accessible
            accessibilityLabel={`Onboarding, step ${activeDotIndex + 1} of 4`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: isCompactHeight ? 14 : 20,
            }}
          >
            {[0, 1, 2, 3].map((dotIndex) => (
              <View
                key={dotIndex}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: dotIndex === activeDotIndex ? tokens.accentInk : inactiveDotColor,
                }}
              />
            ))}
          </View>

          <SpringPressable
            haptic="none"
            scaleTo={0.97}
            disabled={saving}
            onPress={handlePrimaryPress}
            accessibilityRole="button"
            accessibilityLabel={step === 0 ? "Continue" : "Get Started"}
            accessibilityState={{ disabled: saving, busy: saving }}
            style={{
              minHeight: 50,
              borderRadius: 14,
              alignSelf: "center",
              paddingHorizontal: 36,
              paddingVertical: 12,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
              opacity: saving ? 0.55 : 1,
            }}
          >
            {saving ? (
              <ActivityIndicator size="small" color={tokens.onAccent} />
            ) : (
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 15.5,
                  lineHeight: 20,
                  includeFontPadding: false,
                  color: tokens.onAccent,
                }}
              >
                {step === 0 ? "Continue" : "Get Started"}
              </Text>
            )}
          </SpringPressable>
        </View>
      </ScrollView>
    </View>
  );
};
