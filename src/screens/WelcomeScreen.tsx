import React from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StatusBar,
  Platform,
  useWindowDimensions,
  ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { ColorTheme } from "../types";

const WELCOME_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/redesign/welcome-hero-coral.png"),
  ocean: require("../../assets/redesign/welcome-hero-ocean.png"),
  glacier: require("../../assets/redesign/welcome-hero-glacier.png"),
  mint: require("../../assets/redesign/welcome-hero-mint.png"),
  apricot: require("../../assets/redesign/welcome-hero-apricot.png"),
};

/**
 * First-launch Welcome screen (Screen 01) introducing Blackout before walkthrough steps.
 */
export const WelcomeScreen: React.FC = () => {
  const { setCurrentScreen, effectiveTheme, colorTheme, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 720;

  // Match the warm matte canvas and soft ink hierarchy from the Screen 01 redesign.
  const screenBg = isDark ? "#1C1B1B" : "#FAF1EC";
  const titleColor = isDark ? "#F7F5F2" : "#181715";
  const subtitleColor = isDark ? "#C0BAB5" : "#4E4946";
  const inactiveDotColor = isDark ? "#3D3A38" : "#DED5CE";

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + (isCompactHeight ? 16 : 24);
  const bottomPadding = Math.max(insets.bottom, 20) + (isCompactHeight ? 12 : 20);

  const maxContentWidth = Math.min(width, 480);
  const heroWidth = Math.min(maxContentWidth - 124, isCompactHeight ? 196 : 228);
  const heroHeight = Math.round(heroWidth * (708 / 960));

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingBottom: bottomPadding,
          paddingHorizontal: 22,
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
            paddingVertical: isCompactHeight ? 12 : 20,
          }}
        >
          <Image
            source={WELCOME_HERO_ASSETS[colorTheme] || WELCOME_HERO_ASSETS.coral}
            resizeMode="contain"
            accessible
            accessibilityLabel="Awake cat holding an hourglass beside a locked smartphone"
            style={{
              width: heroWidth,
              height: heroHeight,
              marginBottom: isCompactHeight ? 18 : 24,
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
              fontSize: isCompactHeight ? 22 : 24,
              lineHeight: isCompactHeight ? 28 : 30,
              letterSpacing: -0.45,
              includeFontPadding: false,
              color: titleColor,
            }}
          >
            {"Take back "}
            <Text style={{ color: tokens.accent }}>your time.</Text>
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
            Reclaim your focus, build healthier phone habits, and break free from phone addiction.
          </Text>
        </View>

        <View
          style={{
            width: "100%",
            maxWidth: 360,
            alignItems: "center",
          }}
        >
          <View
            accessible
            accessibilityLabel="Welcome, step 1 of 3"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: isCompactHeight ? 16 : 22,
            }}
          >
            {[0, 1, 2].map((dotIndex) => (
              <View
                key={dotIndex}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: dotIndex === 0 ? tokens.accent : inactiveDotColor,
                }}
              />
            ))}
          </View>

          <SpringPressable
            haptic="tick"
            scaleTo={0.97}
            onPress={() => setCurrentScreen("onboarding")}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            style={{
              height: 50,
              borderRadius: 25,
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
              Get Started
            </Text>
          </SpringPressable>
        </View>
      </ScrollView>
    </View>
  );
};
