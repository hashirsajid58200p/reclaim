import React, { useState } from "react";
import { View, Text, TouchableOpacity, StatusBar, Platform, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { Button } from "../components/ui/Button";
import { Clock, Shield, Sparkles } from "lucide-react-native";

export const OnboardingScreen: React.FC = () => {
  const { setCurrentScreen, refreshPermissions, effectiveTheme, appLogo, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const [slideIndex, setSlideIndex] = useState(0);

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
      : Math.max(insets.top, 16);

  const slides = [
    {
      icon: Clock,
      subtitle: "Screen time awareness",
      title: "Understand your usage",
      description:
        "Understand exactly how much time you spend on distracting apps each day with clean, accurate metrics.",
    },
    {
      icon: Sparkles,
      subtitle: "Intentional boundaries",
      title: "Protect your attention",
      description:
        "Set thoughtful daily allowances. Once your time is used, apps lock until midnight so you can focus on what matters.",
    },
    {
      icon: Shield,
      subtitle: "Privacy by design",
      title: "Completely offline",
      description:
        "Blackout operates 100% on your device with zero tracking, zero telemetry, and complete data ownership.",
    },
  ];

  const handleNext = async () => {
    if (slideIndex < slides.length - 1) {
      setSlideIndex(slideIndex + 1);
    } else {
      await StorageService.setOnboardingCompleted(true);
      const allPerms = await refreshPermissions();
      if (!allPerms) {
        setCurrentScreen("permissions");
      } else {
        setCurrentScreen("home");
      }
    }
  };

  const IconComponent = slides[slideIndex].icon;

  return (
    <View
      style={{
        paddingTop: topPadding,
        backgroundColor: tokens.background,
      }}
      className="flex-1 justify-between p-5"
    >
      {/* Header with Logo and Skip */}
      <View className="flex-row justify-between items-center pt-2">
        <View className="flex-row items-center gap-2.5">
          <Image
            source={appLogo}
            style={{ width: 26, height: 26 }}
            resizeMode="contain"
          />
          <Text
            className="font-body-semibold text-[18px] tracking-tight"
            style={{ color: tokens.textPrimary }}
          >
            Blackout
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={async () => {
            await StorageService.setOnboardingCompleted(true);
            setCurrentScreen("permissions");
          }}
          className="min-h-[48px] justify-center px-2"
        >
          <Text
            className="font-body text-[13px]"
            style={{ color: tokens.textSecondary }}
          >
            Skip
          </Text>
        </TouchableOpacity>
      </View>

      {/* Slide Content */}
      <View className="flex-col gap-6 my-auto">
        <View
          className="w-16 h-16 justify-center items-center rounded-[16px]"
          style={{ backgroundColor: tokens.accentContainer }}
        >
          <IconComponent size={28} color={tokens.accentInk} strokeWidth={2} />
        </View>

        <View className="flex-col gap-2">
          <Text
            className="text-[13px] font-body"
            style={{ color: tokens.textSecondary }}
          >
            {slides[slideIndex].subtitle}
          </Text>
          <Text
            className="text-[28px] font-body-semibold tracking-tight leading-tight"
            style={{ color: tokens.textPrimary }}
          >
            {slides[slideIndex].title}
          </Text>
          <Text
            className="text-[15px] font-body leading-relaxed pt-1"
            style={{ color: tokens.textSecondary }}
          >
            {slides[slideIndex].description}
          </Text>
        </View>
      </View>

      {/* Footer with Indicators and Action */}
      <View
        className="flex-col gap-5"
        style={{ paddingBottom: Math.max(insets.bottom, 16) }}
      >
        {/* Step Indicator Pills */}
        <View className="flex-row gap-2 justify-center items-center">
          {slides.map((_, idx) => (
            <View
              key={idx}
              className="h-2 rounded-full"
              style={{
                width: idx === slideIndex ? 32 : 8,
                backgroundColor: idx === slideIndex ? tokens.accent : tokens.chartTrack,
              }}
            />
          ))}
        </View>

        <Button
          label={slideIndex === slides.length - 1 ? "Get started" : "Continue"}
          variant="primary"
          onPress={handleNext}
        />
      </View>
    </View>
  );
};
