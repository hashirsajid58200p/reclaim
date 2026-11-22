import React, { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, StatusBar, Platform, useWindowDimensions, NativeSyntheticEvent, NativeScrollEvent, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G } from "react-native-svg";
import { Camera, Globe, Video, ShieldCheck, HardDrive, Lock, Check, Sun, Moon, Smartphone } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { BlackoutLogo } from "../components/ui/BlackoutLogo";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { HapticsService } from "../services/haptics";
import { useReducedMotion } from "../utils/useReducedMotion";
import { COLOR_THEMES } from "../theme/tokens";
import { AppearanceMode, ColorTheme } from "../types";

const pages = [
  { title: "Know where\nyour time goes", copy: "A clear view of your screen time,\nso you can spend it with intention" },
  { title: "Make room for\nwhat matters", copy: "Set daily allowances for distracting apps. When your time is up, Blackout locks them until midnight." },
  { title: "Your time,\nyour data", copy: "Blackout is private by design. Your screen time stays on your device, with zero cloud tracking." },
  { title: "Make Blackout\nfeel like you", copy: "Choose your colors and appearance.\nYou can change them anytime in Settings." },
];
const exampleApps = [
  { name: "Video", minutes: 54, Icon: Video },
  { name: "Social", minutes: 42, Icon: Camera },
  { name: "Browsing", minutes: 28, Icon: Globe },
];

export const OnboardingScreen: React.FC = () => {
  const { setCurrentScreen, refreshPermissions, tokens, colorTheme, settings, updateColorTheme, updateThemeMode } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const pager = useRef<ScrollView>(null);
  const completing = useRef(false);
  const pageRef = useRef(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const preferenceBusy = useRef(false);
  const [updatingPreference, setUpdatingPreference] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topPadding = Platform.OS === "android"
    ? Math.max(insets.top, StatusBar.currentHeight || 0) + 12
    : Math.max(insets.top, 14);

  useEffect(() => {
    pager.current?.scrollTo({ x: pageRef.current * width, animated: false });
  }, [width]);

  const onPageScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.max(0, Math.min(pages.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
    pageRef.current = next;
    setSlideIndex(next);
  };

  const handleNext = async () => {
    if (completing.current || preferenceBusy.current) return;
    HapticsService.tick();
    if (pageRef.current < pages.length - 1) {
      const next = pageRef.current + 1;
      pageRef.current = next;
      setSlideIndex(next);
      pager.current?.scrollTo({ x: next * width, animated: !reduceMotion });
      return;
    }
    completing.current = true;
    setSaving(true);
    setError(null);
    try {
      await StorageService.setOnboardingCompleted(true);
      const allPermissions = await refreshPermissions();
      setCurrentScreen(allPermissions ? "home" : "permissions");
    } catch {
      setError("Couldn't finish setup. Tap Get started to try again.");
      completing.current = false;
      setSaving(false);
    }
  };

  const changePreference = async (kind: "color" | "mode", value: ColorTheme | AppearanceMode) => {
    if (preferenceBusy.current || completing.current) return;
    preferenceBusy.current = true;
    setUpdatingPreference(true);
    setError(null);
    try {
      HapticsService.selection();
      if (kind === "color") await updateColorTheme(value as ColorTheme);
      else await updateThemeMode(value as AppearanceMode);
    } catch {
      setError("Couldn't save your preference. Please try again.");
    } finally {
      preferenceBusy.current = false;
      setUpdatingPreference(false);
    }
  };

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segmentColors = tokens.shades;
  let offset = 0;
  // The final segment accounts for the remaining 14 minutes in this example day.
  const segments = [54, 42, 28, 14].map((minutes, index) => {
    const start = offset;
    const length = circumference * minutes / 138;
    offset += length;
    return { start, length, color: segmentColors[index] };
  });

  const ctaLabel = slideIndex === pages.length - 1 ? "Get started" : "Continue";

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background, paddingTop: topPadding }}>
      <View style={{ paddingHorizontal: 24, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <BlackoutLogo size={20} accessible={false} />
        <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, color: tokens.textPrimary }}>Blackout</Text>
      </View>

      <View style={{ paddingHorizontal: 24, paddingTop: height < 740 ? 18 : 24, flexShrink: 0 }}>
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: "Inter-SemiBold",
            fontSize: 20,
            lineHeight: 26,
            minHeight: 52,
            includeFontPadding: false,
            textAlignVertical: "top",
            letterSpacing: -0.4,
            color: tokens.textPrimary,
          }}
        >
          {pages[slideIndex].title}
        </Text>
        <Text
          style={{
            fontFamily: "Inter-Regular",
            fontSize: 13,
            lineHeight: 19,
            minHeight: 54,
            includeFontPadding: false,
            color: tokens.textSecondary,
            marginTop: 10,
          }}
        >
          {pages[slideIndex].copy}
        </Text>
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        bounces={false}
        scrollEnabled={!saving && !updatingPreference}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onPageScroll}
        onScrollEndDrag={onPageScroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ alignItems: "stretch" }}
      >
        {pages.map((_, index) => (
          <ScrollView key={index} style={{ width, flexGrow: 0, flexShrink: 0 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>

            {index === 0 && (
              <View style={{ marginTop: 22 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter-Medium", fontSize: 11.5, color: tokens.textSecondary }}>Example day</Text>
                    <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 28, lineHeight: 32, letterSpacing: -0.6, fontVariant: ["tabular-nums"], color: tokens.textPrimary, marginTop: 6 }}>2h 18m</Text>
                  </View>
                  <View accessible accessibilityLabel="Example screen time: 54 minutes video, 42 minutes social, 28 minutes browsing, and 14 minutes other apps.">
                    <Svg width={108} height={108} viewBox="0 0 108 108" accessible={false}>
                      <G rotation={-90} origin="54, 54">
                        {segments.map((segment, i) => <Circle key={i} cx={54} cy={54} r={radius} fill="none" stroke={segment.color} strokeWidth={14} strokeDasharray={`${Math.max(0, segment.length - 3)} ${circumference}`} strokeDashoffset={-segment.start} />)}
                      </G>
                    </Svg>
                  </View>
                </View>
                {exampleApps.map(({ name, minutes, Icon }, i) => (
                  <View key={name} style={{ paddingVertical: 12, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: tokens.borderSubtle }}>
                    <View>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                          <Icon size={16} strokeWidth={1.65} color={tokens.accent} accessible={false} />
                          <Text style={{ fontFamily: "Inter-Medium", fontSize: 13.5, lineHeight: 18, includeFontPadding: false, color: tokens.textPrimary }}>{name}</Text>
                        </View>
                        <Text style={{ fontFamily: "SpaceMono_400Regular", fontSize: 12, fontVariant: ["tabular-nums"], color: tokens.textSecondary }}>{minutes}m</Text>
                      </View>
                      <View style={{ height: 3, marginLeft: 28, borderRadius: 1.5, backgroundColor: tokens.chartTrack }}>
                        <View style={{ height: 3, width: `${minutes / 60 * 100}%`, borderRadius: 1.5, backgroundColor: segmentColors[i] }} />
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {index === 1 && (
              <View style={{ marginTop: 22, padding: 14, borderWidth: 1, borderColor: tokens.borderSubtle, borderRadius: 12, backgroundColor: tokens.surface }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Lock size={16} strokeWidth={1.65} color={tokens.accent} accessible={false} />
                  <Text style={{ fontFamily: "Inter-Medium", fontSize: 13.5, lineHeight: 18, includeFontPadding: false, color: tokens.textPrimary }}>Instagram</Text>
                </View>
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16, color: tokens.textSecondary, marginLeft: 26, marginTop: 3 }}>Daily limit reached</Text>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 18, marginBottom: 8 }}>
                  <Text style={{ fontFamily: "Inter-Regular", fontSize: 11.5, color: tokens.textSecondary }}>Daily allowance</Text>
                  <Text style={{ fontFamily: "SpaceMono_400Regular", fontSize: 11.5, fontVariant: ["tabular-nums"], color: tokens.textPrimary }}>30m / 30m</Text>
                </View>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: tokens.accent }} />
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16, color: tokens.textSecondary, marginTop: 16 }}>Unlocks at midnight · 12:00 AM</Text>
              </View>
            )}

            {index === 2 && (
              <View style={{ marginTop: 22 }}>
                {[
                  { Icon: ShieldCheck, title: "No tracking", copy: "Zero analytics, ads, or tracking" },
                  { Icon: Lock, title: "Stored on your phone", copy: "Your screen time metrics stay on your device" },
                  { Icon: HardDrive, title: "Works offline", copy: "No account or internet connection required" },
                ].map(({ Icon, title, copy }, i) => (
                  <View key={title} style={{ paddingVertical: 12, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: tokens.borderSubtle }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ width: 20, height: 20, alignItems: "center", justifyContent: "center" }}>
                        <Icon size={16} strokeWidth={1.65} color={tokens.accent} accessible={false} />
                      </View>
                      <Text style={{ flex: 1, fontFamily: "Inter-Medium", fontSize: 13.5, lineHeight: 18, includeFontPadding: false, textAlignVertical: "center", color: tokens.textPrimary }}>{title}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 11.5, lineHeight: 16, color: tokens.textSecondary, marginLeft: 30, marginTop: 4 }}>{copy}</Text>
                  </View>
                ))}
              </View>
            )}

            {index === 3 && (
              <View style={{ marginTop: 22, gap: 16 }}>
                <View>
                  <Text style={{ fontFamily: "Inter-Medium", fontSize: 13, lineHeight: 18, includeFontPadding: false, color: tokens.textSecondary, marginBottom: 8 }}>Appearance</Text>
                  <SlidingSegmentedControl
                    options={[
                      {
                        label: "System",
                        value: "system" as const,
                        icon: <Smartphone size={14} strokeWidth={1.65} color={settings.themeMode === "system" ? tokens.onAccentContainer : tokens.textSecondary} />,
                      },
                      {
                        label: "Light",
                        value: "light" as const,
                        icon: <Sun size={14} strokeWidth={1.65} color={settings.themeMode === "light" ? tokens.onAccentContainer : tokens.textSecondary} />,
                      },
                      {
                        label: "Dark",
                        value: "dark" as const,
                        icon: <Moon size={14} strokeWidth={1.65} color={settings.themeMode === "dark" ? tokens.onAccentContainer : tokens.textSecondary} />,
                      },
                    ]}
                    value={settings.themeMode}
                    onChange={(mode) => {
                      if (!updatingPreference && !saving) {
                        changePreference("mode", mode);
                      }
                    }}
                    containerStyle={{ opacity: updatingPreference || saving ? 0.6 : 1 }}
                    activeColor={tokens.accentContainer}
                    activeTextColor={tokens.onAccentContainer}
                    inactiveTextColor={tokens.textSecondary}
                    height={34}
                    borderRadius={8}
                  />
                </View>

                <View>
                  <Text style={{ fontFamily: "Inter-Medium", fontSize: 13, lineHeight: 18, includeFontPadding: false, color: tokens.textSecondary, marginBottom: 8 }}>Color theme</Text>
                  <View
                    style={{
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderWidth: 1,
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                      {(Object.keys(COLOR_THEMES) as ColorTheme[]).map((theme) => {
                        const themeDef = COLOR_THEMES[theme];
                        const selected = theme === colorTheme;
                        return (
                          <SpringPressable
                            key={theme}
                            haptic="none"
                            scaleTo={0.93}
                            disabled={updatingPreference || saving}
                            onPress={() => changePreference("color", theme)}
                            accessibilityRole="button"
                            accessibilityLabel={`${themeDef.displayName} color theme`}
                            accessibilityState={{ selected, disabled: updatingPreference || saving }}
                            style={{
                              flex: 1,
                              alignItems: "center",
                              justifyContent: "center",
                              paddingVertical: 4,
                              opacity: updatingPreference || saving ? 0.6 : 1,
                            }}
                          >
                            <View
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                backgroundColor: themeDef.accentFill,
                                borderWidth: selected ? 2 : 1,
                                borderColor: selected ? tokens.textPrimary : tokens.borderControl,
                                alignItems: "center",
                                justifyContent: "center",
                                marginBottom: 5,
                              }}
                            >
                              {selected && (
                                <Check size={14} strokeWidth={2.6} color={themeDef.onAccentText} accessible={false} />
                              )}
                            </View>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontFamily: selected ? "Inter-SemiBold" : "Inter-Regular",
                                fontSize: 11,
                                color: selected ? tokens.textPrimary : tokens.textSecondary,
                              }}
                            >
                              {themeDef.displayName}
                            </Text>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 18) }}>
        {error && <InlineNotice message={error} />}
        <View accessible accessibilityLabel={`Introduction, page ${slideIndex + 1} of ${pages.length}`} style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginBottom: 16 }}>
          {pages.map((_, index) => <View key={index} style={{ height: 5, width: slideIndex === index ? 20 : 5, borderRadius: 3, backgroundColor: slideIndex === index ? tokens.accent : tokens.chartTrack }} />)}
        </View>
        <SpringPressable
          haptic="tick"
          scaleTo={0.97}
          disabled={saving || updatingPreference}
          onPress={handleNext}
          accessibilityRole="button"
          accessibilityLabel={ctaLabel}
          accessibilityState={{ disabled: saving || updatingPreference, busy: saving }}
          style={{
            height: 40,
            borderRadius: 8,
            backgroundColor: tokens.accent,
            alignItems: "center",
            justifyContent: "center",
            opacity: saving || updatingPreference ? 0.55 : 1,
          }}
        >
          {saving ? (
            <ActivityIndicator size="small" color={tokens.onAccent} />
          ) : (
            <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 13.5, color: tokens.onAccent }}>
              {ctaLabel}
            </Text>
          )}
        </SpringPressable>
      </View>
    </View>
  );
};
