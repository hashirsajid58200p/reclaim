import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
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
import { Check, CircleAlert, ImagePlus, X } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { GenderIcon } from "../components/ui/GenderIcon";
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
import { resolveColorTheme } from "../theme/tokens";
import { HapticsService } from "../services/haptics";

const WELCOME_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/redesign/welcome-hero-coral.png"),
  ocean: require("../../assets/redesign/welcome-hero-ocean.png"),
  glacier: require("../../assets/redesign/welcome-hero-glacier.png"),
  mint: require("../../assets/redesign/welcome-hero-mint.png"),
  apricot: require("../../assets/redesign/welcome-hero-apricot.png"),
};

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
 * First-launch Welcome screen (Screen 01) introducing Reclaim and collecting
 * the user's name, gender, and initial avatar (preset or <= 10 MB custom upload)
 * before navigating to the walkthrough steps.
 */
export const WelcomeScreen: React.FC = () => {
  const { setCurrentScreen, effectiveTheme, colorTheme, tokens, settings, updateProfile } = useApp();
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
  const [validationError, setValidationError] = useState<{
    field: "name" | "gender";
    message: string;
  } | null>(null);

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

  const genderPresets = useMemo(
    () => (selectedGender ? PRESET_AVATARS.filter((preset) => preset.gender === selectedGender) : []),
    [selectedGender]
  );

  const effectiveGender = selectedGender ?? "male";
  const activePresetId = resolvePresetForGender(selectedAvatarId, effectiveGender);
  const maxAvatarMb = Math.round(MAX_AVATAR_BYTES / (1024 * 1024));
  const trimmedName = nameInput.trim();
  const isFormComplete = trimmedName.length > 0 && selectedGender !== null;

  const handleSelectGender = (gender: UserGender) => {
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
    if (validationError?.field === "gender") {
      setValidationError(null);
    }
    if (gender === selectedGender) return;
    setSelectedGender(gender);
    setSelectedAvatarId((prev) => resolvePresetForGender(prev, gender));
  };

  const handleSelectPreset = (presetId: AvatarId) => {
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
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
    if (isSubmitting) return;
    if (!trimmedName) {
      HapticsService.strike();
      setValidationError({ field: "name", message: "Please enter your name to continue." });
      return;
    }
    if (!selectedGender) {
      HapticsService.strike();
      setValidationError({ field: "gender", message: "Please select your gender to continue." });
      return;
    }
    setValidationError(null);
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
      : insets.top) + (isCompactHeight ? 10 : 18);
  const bottomPadding = Math.max(insets.bottom, 16) + (isCompactHeight ? 8 : 16);

  const maxContentWidth = Math.min(width, 480);
  const heroWidth = Math.min(maxContentWidth - 140, isCompactHeight ? 148 : 196);
  const heroHeight = Math.round(heroWidth * (708 / 960));
  const formWidth = Math.min(Math.max(240, width - 40), 400);
  const tileGap = width < 360 ? 6 : 8;
  const tileSize = Math.min(54, Math.floor((formWidth - tileGap * 5) / 6));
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
            maxWidth: maxContentWidth,
            alignItems: "center",
            paddingTop: isCompactHeight ? 2 : 6,
            marginBottom: isCompactHeight ? 20 : 28,
          }}
        >
          <Image
            source={WELCOME_HERO_ASSETS[resolvedTheme] || WELCOME_HERO_ASSETS.coral}
            resizeMode="contain"
            accessible
            accessibilityLabel="Awake cat holding an hourglass beside a locked smartphone"
            style={{
              width: heroWidth,
              height: heroHeight,
              marginBottom: isCompactHeight ? 10 : 14,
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
              fontSize: isCompactHeight ? 21 : 24,
              lineHeight: isCompactHeight ? 27 : 30,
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
              maxWidth: 312,
              paddingHorizontal: 6,
              marginTop: 6,
              fontFamily: "Inter-Regular",
              fontSize: 13,
              lineHeight: 18,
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
            maxWidth: 400,
            alignItems: "center",
          }}
        >
          {/* 1. Name */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 10 : 14,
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
              What would we call you?
            </Text>
            <TextInput
              value={nameInput}
              onChangeText={(text) => {
                hasDirtyDraftRef.current = true;
                setNameInput(text);
                if (validationError?.field === "name" && text.trim().length > 0) {
                  setValidationError(null);
                }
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
                height: isCompactHeight ? 44 : 46,
                borderRadius: 14,
                borderWidth: 1,
                borderColor:
                  validationError?.field === "name"
                    ? tokens.danger
                    : isFocused
                      ? tokens.accent
                      : borderColor,
                backgroundColor: inputBg,
                paddingHorizontal: 14,
                fontFamily: "Inter-Medium",
                fontSize: 14.5,
                color: titleColor,
              }}
            />
          </View>

          {/* 2. Gender */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 10 : 14,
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
              Gender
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
                      minHeight: isCompactHeight ? 40 : 42,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor:
                        validationError?.field === "gender" && !selectedGender
                          ? tokens.danger
                          : isSelected
                            ? tokens.accent
                            : borderColor,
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

          {/* 3. Compact 5 Presets + Upload Avatar Row */}
          <View
            style={{
              width: "100%",
              marginBottom: isCompactHeight ? 14 : 18,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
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
              ) : (
                <Text
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 15,
                    includeFontPadding: false,
                    color: subtitleColor,
                  }}
                >
                  Max {maxAvatarMb} MB
                </Text>
              )}
            </View>

            {selectedGender ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: tileGap,
                }}
              >
                {genderPresets.map((preset) => {
                const isSelected = !customAvatarUri && activePresetId === preset.id;
                return (
                  <SpringPressable
                    key={preset.id}
                    haptic="none"
                    scaleTo={0.95}
                    onPress={() => handleSelectPreset(preset.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Select ${preset.label} avatar`}
                    style={{
                      width: tileSize,
                      height: tileSize,
                      borderRadius: tileRadius,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? tokens.accent : borderColor,
                      backgroundColor: elevatedBg,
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
                          backgroundColor: tokens.accent,
                          borderWidth: 1.5,
                          borderColor: screenBg,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={10} color={tokens.onAccent} strokeWidth={3} />
                      </View>
                    )}
                  </SpringPressable>
                );
              })}

              {/* Upload custom photo circle */}
              <SpringPressable
                haptic="tick"
                scaleTo={0.95}
                disabled={isPickingAvatar}
                onPress={handlePickCustomAvatar}
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(customAvatarUri) }}
                accessibilityLabel={
                  customAvatarUri
                    ? "Change uploaded custom photo"
                    : `Upload custom photo, maximum ${maxAvatarMb} MB`
                }
                style={{
                  width: tileSize,
                  height: tileSize,
                  borderRadius: tileRadius,
                  borderWidth: customAvatarUri ? 2 : 1,
                  borderColor: customAvatarUri ? tokens.accent : borderColor,
                  backgroundColor: customAvatarUri ? elevatedBg : surfaceBg,
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                }}
              >
                {isPickingAvatar ? (
                  <ActivityIndicator size="small" color={tokens.accent} />
                ) : customAvatarUri && !customPreviewFailed ? (
                  <>
                    <View
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: innerTileRadius,
                        overflow: "hidden",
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
                        style={{
                          width: "100%",
                          height: "100%",
                          borderRadius: innerTileRadius,
                        }}
                      />
                    </View>
                    <View
                      style={{
                        position: "absolute",
                        right: -2,
                        bottom: -2,
                        width: 18,
                        height: 18,
                        borderRadius: 6,
                        backgroundColor: tokens.accent,
                        borderWidth: 1.5,
                        borderColor: screenBg,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Check size={10} color={tokens.onAccent} strokeWidth={3} />
                    </View>
                  </>
                ) : (
                  <View style={{ alignItems: "center", justifyContent: "center", paddingHorizontal: 2 }}>
                    <ImagePlus size={tileSize < 44 ? 14 : 15} color={tokens.accentInk} strokeWidth={1.85} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      style={{
                        marginTop: 1,
                        fontFamily: "Inter-Medium",
                        fontSize: 9.5,
                        lineHeight: 11,
                        includeFontPadding: false,
                        color: subtitleColor,
                      }}
                    >
                      Upload
                    </Text>
                  </View>
                )}
              </SpringPressable>
              </View>
            ) : (
              <View
                style={{
                  width: "100%",
                  height: tileSize,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: surfaceBg,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 14,
                }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12.5,
                    lineHeight: 16,
                    includeFontPadding: false,
                    color: subtitleColor,
                  }}
                >
                  Select Male or Female above to choose an avatar
                </Text>
              </View>
            )}

            {validationError || avatarError ? (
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
                  {validationError?.message || avatarError}
                </Text>
              </View>
            ) : null}
          </View>

          <View
            accessible
            accessibilityLabel="Welcome, step 1 of 3"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: isCompactHeight ? 12 : 16,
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
            disabled={isSubmitting}
            onPress={handleGetStarted}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
            style={{
              height: 50,
              borderRadius: 14,
              alignSelf: "center",
              paddingHorizontal: 40,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
              opacity: isSubmitting ? 0.65 : isFormComplete ? 1 : 0.55,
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
                Get Started
              </Text>
            )}
          </SpringPressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
