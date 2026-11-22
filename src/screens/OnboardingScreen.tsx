import React, { useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StatusBar,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Timer, Target, BellOff, LucideIcon } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { HapticsService } from "../services/haptics";
import { ColorTheme } from "../types";

const ONBOARDING_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/redesign/onboarding-hero-coral.png"),
  ocean: require("../../assets/redesign/onboarding-hero-ocean.png"),
  glacier: require("../../assets/redesign/onboarding-hero-glacier.png"),
  mint: require("../../assets/redesign/onboarding-hero-mint.png"),
  apricot: require("../../assets/redesign/onboarding-hero-apricot.png"),
};

interface FeatureHighlight {
  key: string;
  label: string;
  Icon: LucideIcon;
}

const FEATURE_HIGHLIGHTS: FeatureHighlight[] = [
  { key: "limits", label: "Daily\nApp Limits", Icon: Timer },
  { key: "focus", label: "Instant\nFocus Lock", Icon: Target },
  { key: "distractions", label: "Zero\nDistractions", Icon: BellOff },
];

/**
 * Second step of first-launch setup (Screen 02) highlighting Blackout's core boundaries.
 */
export const OnboardingScreen: React.FC = () => {
  const { setCurrentScreen, refreshPermissions, effectiveTheme, colorTheme, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const completing = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 720;

  // Match the warm matte canvas and typography hierarchy from Screen 01 & Screen 02 redesigns.
  const screenBg = isDark ? "#1C1B1B" : "#FAF1EC";
  const titleColor = isDark ? "#F7F5F2" : "#181715";
  const subtitleColor = isDark ? "#C0BAB5" : "#4E4946";
  const cardBg = isDark ? "#272525" : tokens.accentContainer;
  const cardBorder = isDark ? "#343130" : tokens.borderSubtle;
  const cardTextColor = isDark ? "#F0EDE9" : "#181715";
  const inactiveDotColor = isDark ? "#3D3A38" : "#DED5CE";

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + (isCompactHeight ? 14 : 22);
  const bottomPadding = Math.max(insets.bottom, 18) + (isCompactHeight ? 10 : 16);

  const maxContentWidth = Math.min(width, 480);
  const heroWidth = Math.min(maxContentWidth - 124, isCompactHeight ? 196 : 224);
  const heroHeight = Math.round(heroWidth * (836 / 960));

  const completeOnboarding = async () => {
    if (completing.current) return;
    HapticsService.tick();
    completing.current = true;
    setSaving(true);
    setError(null);
    try {
      await StorageService.setOnboardingCompleted(true);
      const allPermissions = await refreshPermissions();
      setCurrentScreen(allPermissions ? "home" : "permissions");
    } catch {
      setError("Couldn't finish setup. Please try again.");
      completing.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingBottom: bottomPadding,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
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
            source={ONBOARDING_HERO_ASSETS[colorTheme] || ONBOARDING_HERO_ASSETS.coral}
            resizeMode="contain"
            accessible
            accessibilityLabel="Awake cat holding a padlock shield beside a screen time bar chart phone"
            style={{
              width: heroWidth,
              height: heroHeight,
              marginBottom: isCompactHeight ? 16 : 22,
            }}
          />

          <Text
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={{
              width: "100%",
              textAlign: "center",
              fontFamily: "Inter-Bold",
              fontSize: isCompactHeight ? 21 : 23,
              lineHeight: isCompactHeight ? 27 : 29,
              letterSpacing: -0.45,
              includeFontPadding: false,
              color: titleColor,
            }}
          >
            {"Set boundaries, "}
            <Text style={{ color: tokens.accent }}>stay focused.</Text>
          </Text>

          <Text
            style={{
              textAlign: "center",
              maxWidth: 306,
              paddingHorizontal: 6,
              marginTop: 12,
              fontFamily: "Inter-Regular",
              fontSize: 13,
              lineHeight: 19,
              includeFontPadding: false,
              color: subtitleColor,
            }}
          >
            Limit distracting apps, lock in deep focus, and get more time for what truly matters.
          </Text>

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
                <Icon size={22} strokeWidth={1.85} color={tokens.accent} accessible={false} />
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
            accessibilityLabel="Onboarding, step 2 of 3"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: isCompactHeight ? 14 : 20,
            }}
          >
            {[0, 1, 2].map((dotIndex) => (
              <View
                key={dotIndex}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: dotIndex === 1 ? tokens.accent : inactiveDotColor,
                }}
              />
            ))}
          </View>

          <SpringPressable
            haptic="none"
            scaleTo={0.97}
            disabled={saving}
            onPress={completeOnboarding}
            accessibilityRole="button"
            accessibilityLabel="Continue"
            accessibilityState={{ disabled: saving, busy: saving }}
            style={{
              height: 50,
              borderRadius: 25,
              alignSelf: "center",
              paddingHorizontal: 46,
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
                Continue
              </Text>
            )}
          </SpringPressable>

          <SpringPressable
            haptic="none"
            scaleTo={0.96}
            disabled={saving}
            onPress={completeOnboarding}
            accessibilityRole="button"
            accessibilityLabel="Skip"
            accessibilityState={{ disabled: saving }}
            style={{
              marginTop: 8,
              paddingVertical: 6,
              paddingHorizontal: 18,
              alignSelf: "center",
              opacity: saving ? 0.5 : 1,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-Medium",
                fontSize: 13.5,
                lineHeight: 18,
                includeFontPadding: false,
                color: subtitleColor,
              }}
            >
              Skip
            </Text>
          </SpringPressable>
        </View>
      </ScrollView>
    </View>
  );
};
