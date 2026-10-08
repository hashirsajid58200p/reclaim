import React, { useState } from "react";
import { View, Text, TouchableOpacity, StatusBar, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { Button } from "../components/ui/Button";
import { BlackoutLogo } from "../components/ui/BlackoutLogo";
import { HapticsService } from "../services/haptics";
import { ShieldCheck, HardDrive, Lock, Calendar } from "lucide-react-native";

export const OnboardingScreen: React.FC = () => {
  const { setCurrentScreen, refreshPermissions, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const [slideIndex, setSlideIndex] = useState(0);

  const topPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
      : Math.max(insets.top, 16);

  const handleNext = async () => {
    HapticsService.tick();
    if (slideIndex < 2) {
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

  const handleSkip = async () => {
    HapticsService.tick();
    await StorageService.setOnboardingCompleted(true);
    setCurrentScreen("permissions");
  };

  return (
    <View
      style={{
        paddingTop: topPadding,
        backgroundColor: tokens.background,
      }}
      className="flex-1 justify-between p-5"
    >
      {/* Top Header: Logo + Skip */}
      <View className="flex-row justify-between items-center pt-2">
        <View className="flex-row items-center gap-2.5">
          <BlackoutLogo size={28} accessible={false} />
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
          onPress={handleSkip}
          className="min-h-[44px] justify-center px-2"
        >
          <Text
            className="font-body-medium text-[14px]"
            style={{ color: tokens.textSecondary }}
          >
            Skip
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Slide Card Content */}
      <View className="flex-col gap-6 my-auto">
        {/* Slide Visual Card Preview */}
        {slideIndex === 0 && (
          <View
            className="p-5 rounded-[24px] flex-col gap-4 shadow-sm"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            {/* Donut representation */}
            <View className="items-center justify-center py-4">
              <View
                className="w-32 h-32 rounded-full items-center justify-center border-8"
                style={{
                  borderColor: tokens.accent,
                  backgroundColor: tokens.surfaceMuted,
                }}
              >
                <Text
                  className="font-mono-bold text-[20px]"
                  style={{ color: tokens.textPrimary }}
                >
                  2h 18m
                </Text>
                <Text
                  className="font-body text-[12px]"
                  style={{ color: tokens.textSecondary }}
                >
                  Today
                </Text>
              </View>
            </View>

            {/* Top 3 apps breakdown */}
            <View className="flex-col gap-2 pt-1">
              {[
                { name: "YouTube", time: "54m", pct: "40%" },
                { name: "Instagram", time: "42m", pct: "30%" },
                { name: "Chrome", time: "28m", pct: "20%" },
              ].map((app) => (
                <View key={app.name} className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <View
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: tokens.accent }}
                    />
                    <Text
                      className="font-body-medium text-[13px]"
                      style={{ color: tokens.textPrimary }}
                    >
                      {app.name}
                    </Text>
                  </View>
                  <Text
                    className="font-mono text-[13px]"
                    style={{ color: tokens.textSecondary }}
                  >
                    {app.time}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {slideIndex === 1 && (
          <View
            className="p-5 rounded-[24px] flex-col gap-4 shadow-sm"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            {/* Limit reached card preview */}
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5">
                <View
                  className="w-10 h-10 rounded-[12px] items-center justify-center"
                  style={{ backgroundColor: tokens.accentContainer }}
                >
                  <Calendar size={20} color={tokens.accentInk} />
                </View>
                <View>
                  <Text
                    className="font-body-bold text-[16px]"
                    style={{ color: tokens.textPrimary }}
                  >
                    Instagram
                  </Text>
                  <Text
                    className="font-body text-[12px]"
                    style={{ color: tokens.textSecondary }}
                  >
                    Daily limit reached
                  </Text>
                </View>
              </View>

              <View
                className="px-2.5 py-1 rounded-[8px]"
                style={{ backgroundColor: tokens.accentContainer }}
              >
                <Text
                  className="font-mono-bold text-[12px]"
                  style={{ color: tokens.accentInk }}
                >
                  30m / 30m
                </Text>
              </View>
            </View>

            {/* Progress bar (100% full) */}
            <View
              className="w-full h-3 rounded-full overflow-hidden"
              style={{ backgroundColor: tokens.chartTrack }}
            >
              <View
                className="h-full rounded-full w-full"
                style={{ backgroundColor: tokens.accent }}
              />
            </View>

            <View
              className="p-3 rounded-[12px] items-center justify-center"
              style={{ backgroundColor: tokens.surfaceMuted }}
            >
              <Text
                className="font-body-medium text-[12px]"
                style={{ color: tokens.textSecondary }}
              >
                Unlocks at midnight 12:00 AM
              </Text>
            </View>
          </View>
        )}

        {slideIndex === 2 && (
          <View
            className="p-6 rounded-[24px] flex-col gap-4 shadow-sm"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            {/* Privacy / Device illustration card */}
            <View className="items-center justify-center py-2">
              <View
                className="w-16 h-16 rounded-[20px] items-center justify-center mb-2"
                style={{ backgroundColor: tokens.accentContainer }}
              >
                <HardDrive size={32} color={tokens.accentInk} />
              </View>
            </View>

            <View className="flex-col gap-3">
              <View className="flex-row items-center gap-3">
                <ShieldCheck size={18} color={tokens.accent} />
                <Text
                  className="font-body text-[13px] flex-1"
                  style={{ color: tokens.textPrimary }}
                >
                  Zero analytics, ads, or tracking
                </Text>
              </View>

              <View className="flex-row items-center gap-3">
                <Lock size={18} color={tokens.accent} />
                <Text
                  className="font-body text-[13px] flex-1"
                  style={{ color: tokens.textPrimary }}
                >
                  All metrics stay strictly on your phone
                </Text>
              </View>

              <View className="flex-row items-center gap-3">
                <HardDrive size={18} color={tokens.accent} />
                <Text
                  className="font-body text-[13px] flex-1"
                  style={{ color: tokens.textPrimary }}
                >
                  No accounts or internet connection required
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Slide Titles & Copy */}
        <View className="flex-col gap-1.5 px-1">
          <Text
            className="text-[26px] font-body-bold tracking-tight leading-tight"
            style={{ color: tokens.textPrimary }}
          >
            {slideIndex === 0 && "Know where your time goes."}
            {slideIndex === 1 && "Make room for what matters."}
            {slideIndex === 2 && "Your time. Your data."}
          </Text>
          <Text
            className="text-[14px] font-body leading-relaxed pt-1"
            style={{ color: tokens.textSecondary }}
          >
            {slideIndex === 0 &&
              "See clear, honest breakdowns of your daily screen time. No guilt, just awareness."}
            {slideIndex === 1 &&
              "Set daily allowances for distracting apps. When your time is up, Blackout pauses them until tomorrow."}
            {slideIndex === 2 &&
              "Blackout is private by design. Your screen time metrics stay strictly on your device with zero cloud tracking."}
          </Text>
        </View>
      </View>

      {/* Footer with Step Pills and Button */}
      <View
        className="flex-col gap-5"
        style={{ paddingBottom: Math.max(insets.bottom, 16) }}
      >
        {/* Step Indicator Pills */}
        <View className="flex-row gap-2 justify-center items-center">
          {[0, 1, 2].map((idx) => (
            <View
              key={idx}
              className="h-2 rounded-full"
              style={{
                width: idx === slideIndex ? 28 : 8,
                backgroundColor: idx === slideIndex ? tokens.accent : tokens.chartTrack,
              }}
            />
          ))}
        </View>

        <Button
          label={slideIndex === 2 ? "Get started" : "Continue"}
          variant="primary"
          onPress={handleNext}
        />
      </View>
    </View>
  );
};
