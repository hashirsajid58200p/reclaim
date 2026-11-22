import React, { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, StatusBar, Platform, useWindowDimensions, NativeSyntheticEvent, NativeScrollEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G } from "react-native-svg";
import { Camera, Globe, Video, ShieldCheck, HardDrive, Lock, Check, Sun, Moon, Smartphone } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { StorageService } from "../services/storage";
import { Button } from "../components/ui/Button";
import { BlackoutLogo } from "../components/ui/BlackoutLogo";
import { InlineNotice } from "../components/ui/InlineNotice";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { HapticsService } from "../services/haptics";
import { useReducedMotion } from "../utils/useReducedMotion";
import { COLOR_THEMES, getThemeShades } from "../theme/tokens";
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
  const { setCurrentScreen, refreshPermissions, tokens, colorTheme, effectiveTheme, settings, updateColorTheme, updateThemeMode } = useApp();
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
    : Math.max(insets.top, 16);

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

  const circumference = 2 * Math.PI * 49;
  const segmentColors = tokens.shades;
  let offset = 0;
  // The final segment accounts for the remaining 14 minutes in this example day.
  const segments = [54, 42, 28, 14].map((minutes, index) => {
    const start = offset;
    const length = circumference * minutes / 138;
    offset += length;
    return { start, length, color: segmentColors[index] };
  });

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background, paddingTop: topPadding }}>
      <View style={{ paddingHorizontal: 28, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <BlackoutLogo size={30} accessible={false} />
        <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 19, color: tokens.textPrimary }}>Blackout</Text>
      </View>

      <View style={{ paddingHorizontal: 28, paddingTop: height < 740 ? 28 : 36, flexShrink: 0 }}>
        <Text accessibilityRole="header" style={{ fontFamily: "Inter-SemiBold", fontSize: width < 360 ? 32 : 36, lineHeight: width < 360 ? 39 : 44, minHeight: width < 360 ? 78 : 88, includeFontPadding: false, textAlignVertical: "top", letterSpacing: -1.1, color: tokens.textPrimary }}>{pages[slideIndex].title}</Text>
        <Text style={{ fontFamily: "Inter-Regular", fontSize: 15, lineHeight: 23, minHeight: 69, includeFontPadding: false, color: tokens.textSecondary, marginTop: 16 }}>{pages[slideIndex].copy}</Text>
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
          <ScrollView key={index} style={{ width, flexGrow: 0, flexShrink: 0 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 28 }}>

            {index === 0 && (
              <View style={{ marginTop: 34 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter-Medium", fontSize: 12, color: tokens.textSecondary }}>Example day</Text>
                    <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 34, letterSpacing: -1, fontVariant: ["tabular-nums"], color: tokens.textPrimary, marginTop: 10 }}>2h 18m</Text>
                  </View>
                  <View accessible accessibilityLabel="Example screen time: 54 minutes video, 42 minutes social, 28 minutes browsing, and 14 minutes other apps.">
                    <Svg width={122} height={122} viewBox="0 0 122 122" accessible={false}>
                      <G rotation={-90} origin="61, 61">
                        {segments.map((segment, i) => <Circle key={i} cx={61} cy={61} r={49} fill="none" stroke={segment.color} strokeWidth={16} strokeDasharray={`${Math.max(0, segment.length - 3)} ${circumference}`} strokeDashoffset={-segment.start} />)}
                      </G>
                    </Svg>
                  </View>
                </View>
                {exampleApps.map(({ name, minutes, Icon }, i) => (
                  <View key={name} style={{ paddingVertical: 17, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: tokens.borderSubtle }}>
                    <View>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                          <Icon size={24} strokeWidth={1.7} color={tokens.accent} accessible={false} />
                          <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 24, includeFontPadding: false, color: tokens.textPrimary }}>{name}</Text>
                        </View>
                        <Text style={{ fontFamily: "Inter-Regular", fontSize: 14, fontVariant: ["tabular-nums"], color: tokens.textSecondary }}>{minutes}m</Text>
                      </View>
                      <View style={{ height: 3, marginLeft: 40, borderRadius: 2, backgroundColor: tokens.chartTrack }}>
                        <View style={{ height: 3, width: `${minutes / 60 * 100}%`, borderRadius: 2, backgroundColor: segmentColors[i] }} />
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {index === 1 && (
              <View style={{ marginTop: 34, padding: 22, borderWidth: 1, borderColor: tokens.borderSubtle, borderRadius: 20 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <Lock size={24} strokeWidth={1.7} color={tokens.accent} accessible={false} />
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 24, includeFontPadding: false, color: tokens.textPrimary }}>Instagram</Text>
                </View>
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 14, lineHeight: 22, color: tokens.textSecondary, marginLeft: 40, marginTop: 7 }}>Daily limit reached</Text>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 28, marginBottom: 12 }}>
                  <Text style={{ fontFamily: "Inter-Medium", fontSize: 13, color: tokens.textSecondary }}>Daily allowance</Text>
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 13, color: tokens.textPrimary }}>30m / 30m</Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.accent }} />
                <Text style={{ fontFamily: "Inter-Medium", fontSize: 14, lineHeight: 22, color: tokens.textSecondary, marginTop: 24 }}>Unlocks at midnight · 12:00 AM</Text>
              </View>
            )}

            {index === 2 && (
              <View style={{ marginTop: 34 }}>
                {[
                  { Icon: ShieldCheck, title: "No tracking", copy: "Zero analytics, ads, or tracking" },
                  { Icon: Lock, title: "Stored on your phone", copy: "Your screen time metrics stay on your device" },
                  { Icon: HardDrive, title: "Works offline", copy: "No account or internet connection required" },
                ].map(({ Icon, title, copy }, i) => (
                  <View key={title} style={{ paddingVertical: 17, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: tokens.borderSubtle }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                      <View style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}>
                        <Icon size={20} strokeWidth={1.7} color={tokens.accent} accessible={false} />
                      </View>
                      <Text style={{ flex: 1, fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 24, includeFontPadding: false, textAlignVertical: "center", color: tokens.textPrimary }}>{title}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter-Regular", fontSize: 14, lineHeight: 22, color: tokens.textSecondary, marginLeft: 40, marginTop: 7 }}>{copy}</Text>
                  </View>
                ))}
              </View>
            )}
            {index === 3 && (
              <View style={{ marginTop: 34, gap: 24 }}>
                <View>
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 24, includeFontPadding: false, color: tokens.textPrimary, marginBottom: 12 }}>Appearance</Text>
                  <SlidingSegmentedControl
                    options={[
                      {
                        label: "System",
                        value: "system" as const,
                        icon: <Smartphone size={16} strokeWidth={1.8} color={settings.themeMode === "system" ? tokens.onAccentContainer : tokens.textSecondary} />,
                      },
                      {
                        label: "Light",
                        value: "light" as const,
                        icon: <Sun size={16} strokeWidth={1.8} color={settings.themeMode === "light" ? tokens.onAccentContainer : tokens.textSecondary} />,
                      },
                      {
                        label: "Dark",
                        value: "dark" as const,
                        icon: <Moon size={16} strokeWidth={1.8} color={settings.themeMode === "dark" ? tokens.onAccentContainer : tokens.textSecondary} />,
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
                    height={46}
                    borderRadius={12}
                  />
                </View>
                <View>
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 24, includeFontPadding: false, color: tokens.textPrimary, marginBottom: 12 }}>Color theme</Text>
                  <View style={{ gap: 12 }}>
                    {([ ["coral", "ocean"], ["glacier", "mint"], ["apricot"] ] as ColorTheme[][]).map((row, rowIndex) => (
                      <View key={rowIndex} style={{ flexDirection: "row", gap: 12 }}>
                        {row.map(theme => {
                          const selected = theme === colorTheme;
                          const shades = getThemeShades(theme, effectiveTheme === "dark");
                          return (
                            <SpringPressable
                              key={theme}
                              haptic="none"
                              scaleTo={0.96}
                              disabled={updatingPreference || saving}
                              onPress={() => changePreference("color", theme)}
                              accessibilityRole="button"
                              accessibilityLabel={`${COLOR_THEMES[theme].displayName} color theme`}
                              accessibilityState={{ selected, disabled: updatingPreference || saving }}
                              style={{ flex: 1, minWidth: 0, padding: 10, gap: 10, borderRadius: 12, borderWidth: 1.5, borderColor: selected ? tokens.accent : tokens.borderSubtle, backgroundColor: tokens.surface, opacity: updatingPreference || saving ? 0.6 : 1 }}
                            >
                              <View style={{ flexDirection: "row", height: 30, borderRadius: 4, overflow: "hidden" }}>
                                {shades.map(shade => <View key={shade} style={{ flex: 1, backgroundColor: shade }} />)}
                              </View>
                              <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 15, lineHeight: 20, includeFontPadding: false, color: tokens.textPrimary }}>{COLOR_THEMES[theme].displayName}</Text>
                              {selected && <View style={{ position: "absolute", top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: tokens.surface }}><Check size={14} strokeWidth={2.5} color={tokens.onAccent} accessible={false} /></View>}
                            </SpringPressable>
                          );
                        })}
                        {row.length === 1 && <View style={{ flex: 1 }} />}
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 28, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 20) }}>
        {error && <InlineNotice message={error} />}
        <View accessible accessibilityLabel={`Introduction, page ${slideIndex + 1} of ${pages.length}`} style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 24 }}>
          {pages.map((_, index) => <View key={index} style={{ height: 7, width: slideIndex === index ? 25 : 7, borderRadius: 4, backgroundColor: slideIndex === index ? tokens.accent : tokens.chartTrack }} />)}
        </View>
        <Button label={slideIndex === pages.length - 1 ? "Get started" : "Continue"} loading={saving} disabled={updatingPreference} onPress={handleNext} />
      </View>
    </View>
  );
};
