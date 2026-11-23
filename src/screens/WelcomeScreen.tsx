import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, CircleAlert, ImagePlus, Monitor, Moon, Sun, User, X } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { GenderIcon } from "../components/ui/GenderIcon";
import { UserAvatar } from "../components/ui/UserAvatar";
import { ColorTheme, UserGender } from "../types";
import {
  AvatarId,
  getDefaultAvatarId,
  PRESET_AVATARS,
} from "../constants/profileAssets";
import {
  deleteCustomAvatarFile,
  MAX_AVATAR_BYTES,
  pickAndStoreCustomAvatar,
} from "../services/profileAvatar";
import { COLOR_THEMES, resolveColorTheme } from "../theme/tokens";
import { HapticsService } from "../services/haptics";

const STARTER_MIXED_AVATAR_IDS: AvatarId[] = [
  "male_1",
  "female_1",
  "male_2",
  "female_2",
  "male_3",
];

const APPEARANCE_OPTIONS = [
  { mode: "light" as const, label: "Light", icon: Sun },
  { mode: "dark" as const, label: "Dark", icon: Moon },
  { mode: "system" as const, label: "System", icon: Monitor },
];

const inferInitialGender = (userGender?: UserGender, avatarId?: string): UserGender | null => {
  if (userGender === "female" || userGender === "male") {
    return userGender;
  }
  if (avatarId?.startsWith("female_")) {
    return "female";
  }
  if (avatarId?.startsWith("male_")) {
    return "male";
  }
  return null;
};

const resolvePresetForGender = (candidateId: string | undefined, gender: UserGender): AvatarId => {
  const match = PRESET_AVATARS.find(
    (preset) => preset.id === candidateId && preset.gender === gender
  );
  return match ? match.id : getDefaultAvatarId(gender);
};

/**
 * Step 1 of 4: Profile & Theme Setup screen.
 * Top-to-bottom hierarchy: Large Circular Avatar Preview (themed fill + light/dark outline)
 * -> Avatars + Upload Photo -> Required Gender -> Required Name ->
 * Theme Customization (Light/Dark/System + 5 profile colors) -> 4-step dots & Continue CTA.
 */
export const WelcomeScreen: React.FC = () => {
  const {
    setCurrentScreen,
    effectiveTheme,
    colorTheme,
    updateColorTheme,
    updateThemeMode,
    tokens,
    settings,
    updateProfile,
  } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const initialGender = inferInitialGender(settings.userGender, settings.avatarId);
  const initialAvatarId = initialGender
    ? resolvePresetForGender(settings.avatarId, initialGender)
    : getDefaultAvatarId("male");

  const [nameInput, setNameInput] = useState(settings.userName || "");
  const [selectedGender, setSelectedGender] = useState<UserGender | null>(initialGender);
  const [selectedAvatarId, setSelectedAvatarId] = useState<AvatarId>(initialAvatarId);
  const [customAvatarUri, setCustomAvatarUri] = useState<string | null>(
    settings.customAvatarUri || null
  );
  const [customPreviewFailed, setCustomPreviewFailed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const sessionUploadsRef = useRef<Set<string>>(new Set());
  const persistedCustomUriRef = useRef<string | undefined>(settings.customAvatarUri);
  persistedCustomUriRef.current = settings.customAvatarUri;
  const hasDirtyDraftRef = useRef(false);

  useEffect(() => {
    if (hasDirtyDraftRef.current) return;
    const nextGender = inferInitialGender(settings.userGender, settings.avatarId);
    setNameInput(settings.userName || "");
    setSelectedGender(nextGender);
    if (nextGender) {
      setSelectedAvatarId(resolvePresetForGender(settings.avatarId, nextGender));
    }
    setCustomAvatarUri(settings.customAvatarUri || null);
  }, [settings.userName, settings.userGender, settings.avatarId, settings.customAvatarUri]);

  useEffect(() => {
    setCustomPreviewFailed(false);
  }, [customAvatarUri]);

  useEffect(() => {
    const uploads = sessionUploadsRef.current;
    return () => {
      uploads.forEach((uri) => {
        if (uri !== persistedCustomUriRef.current) {
          deleteCustomAvatarFile(uri).catch(() => {});
        }
      });
      uploads.clear();
    };
  }, []);

  const resolvedTheme = resolveColorTheme(colorTheme);
  const isDark = effectiveTheme === "dark";
  const isCompactHeight = height < 760;

  // Match the warm matte canvas and soft ink hierarchy from Redesigned Screens.
  const screenBg = isDark ? "#1C1B1B" : "#FAF1EC";
  const surfaceBg = isDark ? "#252323" : "#FFFFFF";
  const elevatedBg = isDark ? "#272525" : tokens.accentContainer;
  const borderColor = isDark ? "#2E2B2A" : "#E8DDD6";
  const titleColor = isDark ? "#F5F3F0" : "#181715";
  const subtitleColor = isDark ? "#ACA6A0" : "#5F5955";
  const inactiveDotColor = isDark ? "#3D3A38" : "#DED5CE";
  const inputBg = isDark ? "#272525" : "#FFFFFF";
  const placeholderColor = isDark ? "#857F79" : "#8A827C";
  const avatarOutlineColor = isDark ? "#F5F3F0" : "#181715";

  const displayedPresets = useMemo(() => {
    if (!selectedGender) {
      return STARTER_MIXED_AVATAR_IDS.map((id) =>
        PRESET_AVATARS.find((preset) => preset.id === id)
      ).filter((preset): preset is (typeof PRESET_AVATARS)[number] => Boolean(preset));
    }
    return PRESET_AVATARS.filter((preset) => preset.gender === selectedGender);
  }, [selectedGender]);

  const activePresetId = selectedGender
    ? resolvePresetForGender(selectedAvatarId, selectedGender)
    : selectedAvatarId;
  const maxAvatarMb = Math.round(MAX_AVATAR_BYTES / (1024 * 1024));
  const trimmedName = nameInput.trim();
  const isFormComplete = trimmedName.length > 0 && selectedGender !== null;
  const hasPreviewAvatar = Boolean(customAvatarUri && !customPreviewFailed) || selectedGender !== null;

  const handleSelectGender = (gender: UserGender) => {
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
    if (gender === selectedGender) return;
    setSelectedGender(gender);
    setSelectedAvatarId((prev) => resolvePresetForGender(prev, gender));
  };

  const handleSelectPreset = (presetId: AvatarId, presetGender: UserGender) => {
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
    setSelectedGender(presetGender);
    setSelectedAvatarId(presetId);
    setCustomAvatarUri(null);
  };

  const handlePickCustomAvatar = async () => {
    if (isPickingAvatar) return;
    setAvatarError(null);
    setIsPickingAvatar(true);
    try {
      const result = await pickAndStoreCustomAvatar();
      if (result.canceled) {
        return;
      }
      if (!result.success || !result.uri) {
        setAvatarError(result.error || `Image must be ${maxAvatarMb} MB or smaller.`);
        return;
      }
      hasDirtyDraftRef.current = true;
      sessionUploadsRef.current.add(result.uri);
      HapticsService.stamp();
      setCustomPreviewFailed(false);
      setCustomAvatarUri(result.uri);
    } catch {
      setAvatarError("Could not load selected image.");
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const handleClearCustomAvatar = () => {
    hasDirtyDraftRef.current = true;
    HapticsService.tick();
    setAvatarError(null);
    setCustomAvatarUri(null);
  };

  const handleGetStarted = async () => {
    if (isSubmitting || !trimmedName || !selectedGender) return;
    setIsSubmitting(true);
    const keptCustomUri = customAvatarUri ?? null;
    try {
      await updateProfile({
        userName: trimmedName,
        userGender: selectedGender,
        avatarId: resolvePresetForGender(selectedAvatarId, selectedGender),
        customAvatarUri: keptCustomUri,
      });
      sessionUploadsRef.current.forEach((uri) => {
        if (uri !== keptCustomUri) {
          deleteCustomAvatarFile(uri).catch(() => {});
        }
      });
      sessionUploadsRef.current.clear();
    } catch {
      // Never block getting started if storage write throws.
    } finally {
      setIsSubmitting(false);
    }
    setCurrentScreen("onboarding");
  };

  const topPadding =
    (Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top) + (isCompactHeight ? 10 : 16);
  const bottomPadding = Math.max(insets.bottom, 14) + (isCompactHeight ? 8 : 14);

  const formWidth = Math.min(Math.max(240, width - 40), 400);
  const previewSize = isCompactHeight ? 86 : 98;
  const tileGap = width < 360 ? 8 : 12;
  const tileSize = Math.min(52, Math.floor((formWidth - tileGap * 4) / 5));
  const tileRadius = tileSize / 2;
  const innerTileRadius = Math.max(0, tileRadius - 2);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: screenBg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingBottom: bottomPadding,
          paddingHorizontal: 20,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 400,
            alignItems: "center",
          }}
        >
          {/* 1. Largest Circular Avatar Preview at Top (Color theme bg + Light/Dark outline) */}
          <View
            style={{
              alignItems: "center",
              marginBottom: isCompactHeight ? 12 : 16,
            }}
          >
            {hasPreviewAvatar ? (
              <UserAvatar
                size={previewSize}
                avatarId={activePresetId}
                userGender={selectedGender ?? "male"}
                customAvatarUri={customAvatarUri}
                colorTheme={resolvedTheme}
                isDark={isDark}
                tokens={tokens}
              />
            ) : (
              <View
                accessible
                accessibilityLabel="Avatar preview placeholder"
                style={{
                  width: previewSize,
                  height: previewSize,
                  borderRadius: previewSize / 2,
                  borderWidth: 2,
                  borderColor: avatarOutlineColor,
                  backgroundColor: tokens.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <User size={Math.round(previewSize * 0.42)} color={tokens.onAccent} strokeWidth={1.7} />
              </View>
            )}
          </View>

          {/* 2. Avatar Picker + Dedicated Upload Photo */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 12 : 14,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12.5,
                  lineHeight: 16,
                  includeFontPadding: false,
                  color: subtitleColor,
                }}
              >
                Choose an avatar
              </Text>

              {customAvatarUri ? (
                <SpringPressable
                  haptic="none"
                  scaleTo={0.95}
                  onPress={handleClearCustomAvatar}
                  accessibilityRole="button"
                  accessibilityLabel="Remove custom photo"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor,
                    backgroundColor: surfaceBg,
                  }}
                >
                  <X size={11} color={subtitleColor} strokeWidth={2.2} />
                  <Text
                    style={{
                      fontFamily: "Inter-Medium",
                      fontSize: 11,
                      lineHeight: 14,
                      includeFontPadding: false,
                      color: subtitleColor,
                    }}
                  >
                    Remove photo
                  </Text>
                </SpringPressable>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: tileGap,
              }}
            >
              {displayedPresets.map((preset) => {
                const isSelected =
                  !customAvatarUri &&
                  selectedGender !== null &&
                  activePresetId === preset.id;
                return (
                  <SpringPressable
                    key={preset.id}
                    haptic="none"
                    scaleTo={0.95}
                    onPress={() => handleSelectPreset(preset.id, preset.gender)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Select ${preset.label} avatar`}
                    style={{
                      width: tileSize,
                      height: tileSize,
                      borderRadius: tileRadius,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? avatarOutlineColor : borderColor,
                      backgroundColor: tokens.accent,
                      position: "relative",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <View
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: innerTileRadius,
                        overflow: "hidden",
                      }}
                    >
                      <Image
                        source={preset.assets[resolvedTheme]}
                        resizeMode="cover"
                        style={{
                          width: "100%",
                          height: "100%",
                          borderRadius: innerTileRadius,
                        }}
                      />
                    </View>
                    {isSelected && (
                      <View
                        style={{
                          position: "absolute",
                          right: -2,
                          bottom: -2,
                          width: 18,
                          height: 18,
                          borderRadius: 6,
                          backgroundColor: avatarOutlineColor,
                          borderWidth: 1.5,
                          borderColor: screenBg,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={10} color={screenBg} strokeWidth={3} />
                      </View>
                    )}
                  </SpringPressable>
                );
              })}
            </View>

            <View
              style={{
                marginTop: isCompactHeight ? 8 : 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                disabled={isPickingAvatar}
                onPress={handlePickCustomAvatar}
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(customAvatarUri) }}
                accessibilityLabel={
                  customAvatarUri ? "Change uploaded custom photo" : "Upload Photo"
                }
                style={{
                  flex: 1,
                  minHeight: isCompactHeight ? 38 : 40,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: customAvatarUri ? avatarOutlineColor : borderColor,
                  backgroundColor: customAvatarUri ? elevatedBg : surfaceBg,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {isPickingAvatar ? (
                  <ActivityIndicator size="small" color={tokens.accent} />
                ) : customAvatarUri && !customPreviewFailed ? (
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      overflow: "hidden",
                      borderWidth: 1,
                      borderColor: avatarOutlineColor,
                      backgroundColor: tokens.accent,
                    }}
                  >
                    <Image
                      source={{ uri: customAvatarUri }}
                      resizeMode="cover"
                      onError={() => {
                        setCustomPreviewFailed(true);
                        setCustomAvatarUri(null);
                        setAvatarError("Could not load selected image.");
                      }}
                      style={{ width: "100%", height: "100%" }}
                    />
                  </View>
                ) : (
                  <ImagePlus size={15} color={tokens.accentInk} strokeWidth={1.85} />
                )}
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13,
                    lineHeight: 18,
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  {isPickingAvatar
                    ? "Opening picker..."
                    : customAvatarUri
                      ? "Change Custom Photo"
                      : "Upload Photo"}
                </Text>
              </SpringPressable>
            </View>

            {/* Shown only when selected file exceeds 10 MB or fails to load */}
            {avatarError ? (
              <View
                style={{
                  marginTop: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: `${tokens.danger}55`,
                  backgroundColor: tokens.dangerContainer,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <CircleAlert size={15} color={tokens.danger} strokeWidth={2} />
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    flex: 1,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    color: tokens.danger,
                  }}
                >
                  {avatarError}
                </Text>
              </View>
            ) : null}
          </View>

          {/* 3. Required Gender (Directly Below Avatars) */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 10 : 12,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-Medium",
                fontSize: 12.5,
                lineHeight: 16,
                includeFontPadding: false,
                color: subtitleColor,
                marginBottom: 6,
              }}
            >
              {"Gender "}
              <Text style={{ color: tokens.accent }}>*</Text>
            </Text>
            <View
              accessibilityRole="radiogroup"
              style={{
                flexDirection: "row",
                gap: 10,
              }}
            >
              {(["male", "female"] as UserGender[]).map((genderOption) => {
                const isSelected = selectedGender === genderOption;
                const label = genderOption === "male" ? "Male" : "Female";
                const iconAndTextColor = isSelected ? tokens.onAccent : titleColor;
                return (
                  <SpringPressable
                    key={genderOption}
                    haptic="none"
                    scaleTo={0.97}
                    onPress={() => handleSelectGender(genderOption)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={label}
                    style={{
                      flex: 1,
                      minHeight: isCompactHeight ? 38 : 40,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelected ? tokens.accent : borderColor,
                      backgroundColor: isSelected ? tokens.accent : surfaceBg,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 7,
                    }}
                  >
                    <GenderIcon
                      gender={genderOption}
                      size={15}
                      color={iconAndTextColor}
                    />
                    <Text
                      style={{
                        fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                        fontSize: 13.5,
                        lineHeight: 18,
                        includeFontPadding: false,
                        color: iconAndTextColor,
                      }}
                    >
                      {label}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          </View>

          {/* 4. Required Name (Directly Below Gender) */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 10 : 12,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-Medium",
                fontSize: 12.5,
                lineHeight: 16,
                includeFontPadding: false,
                color: subtitleColor,
                marginBottom: 6,
              }}
            >
              {"What would we call you? "}
              <Text style={{ color: tokens.accent }}>*</Text>
            </Text>
            <TextInput
              value={nameInput}
              onChangeText={(text) => {
                hasDirtyDraftRef.current = true;
                setNameInput(text);
              }}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="Your name"
              placeholderTextColor={placeholderColor}
              maxLength={40}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="done"
              accessibilityLabel="What would we call you?"
              style={{
                width: "100%",
                height: isCompactHeight ? 42 : 44,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: isFocused ? tokens.accent : borderColor,
                backgroundColor: inputBg,
                paddingHorizontal: 14,
                fontFamily: "Inter-Medium",
                fontSize: 14.5,
                color: titleColor,
              }}
            />
          </View>

          {/* 5. Theme & Profile Color Customization */}
          <View
            style={{
              width: "100%",
              backgroundColor: surfaceBg,
              borderWidth: 1,
              borderColor,
              borderRadius: 16,
              padding: 12,
              marginBottom: isCompactHeight ? 14 : 18,
              gap: 10,
            }}
          >
            <SlidingSegmentedControl
              options={APPEARANCE_OPTIONS.map((item) => {
                const IconComp = item.icon;
                const isSelected = settings.themeMode === item.mode;
                return {
                  label: item.label,
                  value: item.mode,
                  icon: (
                    <IconComp
                      size={13.5}
                      color={isSelected ? tokens.onAccentContainer : subtitleColor}
                      strokeWidth={1.75}
                    />
                  ),
                };
              })}
              value={settings.themeMode}
              onChange={(mode) => {
                HapticsService.tick();
                void updateThemeMode(mode);
              }}
              activeColor={tokens.accentContainer}
              activeTextColor={tokens.onAccentContainer}
              inactiveTextColor={subtitleColor}
              height={32}
              borderRadius={10}
            />

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              {(Object.keys(COLOR_THEMES) as ColorTheme[]).map((key) => {
                const themeDef = COLOR_THEMES[key];
                const isSelected = resolvedTheme === key;
                return (
                  <SpringPressable
                    key={key}
                    haptic="tick"
                    scaleTo={0.93}
                    onPress={() => {
                      void updateColorTheme(key);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${themeDef.displayName} theme`}
                    accessibilityState={{ selected: isSelected }}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingVertical: 2,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: themeDef.accentFill,
                        borderWidth: isSelected ? 2 : 1,
                        borderColor: isSelected ? avatarOutlineColor : borderColor,
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 3,
                      }}
                    >
                      {isSelected && (
                        <Check size={13} color={themeDef.onAccentText} strokeWidth={2.4} />
                      )}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                        fontSize: 10.5,
                        lineHeight: 14,
                        includeFontPadding: false,
                        color: isSelected ? titleColor : subtitleColor,
                      }}
                    >
                      {themeDef.displayName}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          </View>

          {/* 6. 4-Step Indicator + Primary Continue Button */}
          <View
            accessible
            accessibilityLabel="Profile setup, step 1 of 4"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: isCompactHeight ? 10 : 14,
            }}
          >
            {[0, 1, 2, 3].map((dotIndex) => (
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
            disabled={isSubmitting || !isFormComplete}
            onPress={handleGetStarted}
            accessibilityRole="button"
            accessibilityLabel="Continue"
            accessibilityState={{ disabled: isSubmitting || !isFormComplete, busy: isSubmitting }}
            style={{
              height: 48,
              borderRadius: 14,
              alignSelf: "center",
              paddingHorizontal: 44,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
              opacity: isSubmitting ? 0.65 : isFormComplete ? 1 : 0.4,
            }}
          >
            {isSubmitting ? (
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
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
