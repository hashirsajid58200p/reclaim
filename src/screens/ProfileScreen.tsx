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
import { Check, ChevronLeft, CircleAlert, ImagePlus, Trash2 } from "lucide-react-native";
import { useApp } from "../context/AppContext";
import { SpringPressable } from "../components/ui/AnimatedPrimitives";
import { GenderIcon } from "../components/ui/GenderIcon";
import { UserAvatar } from "../components/ui/UserAvatar";
import { UserGender } from "../types";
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

const inferInitialGender = (userGender?: UserGender, avatarId?: string): UserGender => {
  if (userGender === "female" || userGender === "male") {
    return userGender;
  }
  if (avatarId?.startsWith("female_")) {
    return "female";
  }
  return "male";
};

const resolvePresetForGender = (candidateId: string | undefined, gender: UserGender): AvatarId => {
  const match = PRESET_AVATARS.find(
    (preset) => preset.id === candidateId && preset.gender === gender
  );
  return match ? match.id : getDefaultAvatarId(gender);
};

/**
 * User Profile management screen opened from the Home top-left UserAvatar.
 * The sole place to edit display name, gender, circular 3D clay preset avatar,
 * or a custom <= 10 MB photo.
 */
export const ProfileScreen: React.FC = () => {
  const {
    setCurrentScreen,
    effectiveTheme,
    colorTheme,
    tokens,
    settings,
    updateProfile,
  } = useApp();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const initialGender = inferInitialGender(settings.userGender, settings.avatarId);
  const initialAvatarId = resolvePresetForGender(settings.avatarId, initialGender);

  const [nameInput, setNameInput] = useState(settings.userName || "");
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [selectedGender, setSelectedGender] = useState<UserGender>(initialGender);
  const [selectedAvatarId, setSelectedAvatarId] = useState<AvatarId>(initialAvatarId);
  const [customAvatarUri, setCustomAvatarUri] = useState<string | null>(
    settings.customAvatarUri || null
  );
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const sessionUploadsRef = useRef<Set<string>>(new Set());
  const persistedCustomUriRef = useRef<string | undefined>(settings.customAvatarUri);
  persistedCustomUriRef.current = settings.customAvatarUri;
  const hasDirtyDraftRef = useRef(false);

  useEffect(() => {
    if (hasDirtyDraftRef.current) return;
    const nextGender = inferInitialGender(settings.userGender, settings.avatarId);
    setNameInput(settings.userName || "");
    setSelectedGender(nextGender);
    setSelectedAvatarId(resolvePresetForGender(settings.avatarId, nextGender));
    setCustomAvatarUri(settings.customAvatarUri || null);
  }, [settings.userName, settings.userGender, settings.avatarId, settings.customAvatarUri]);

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

  const screenBg = isDark ? "#1C1B1B" : "#FAF1EC";
  const surfaceBg = isDark ? "#252323" : "#FFFFFF";
  const elevatedBg = isDark ? "#272525" : tokens.accentContainer;
  const borderColor = isDark ? "#2E2B2A" : "#E8DDD6";
  const titleColor = isDark ? "#F5F3F0" : "#181715";
  const subtitleColor = isDark ? "#ACA6A0" : "#5F5955";
  const placeholderColor = isDark ? "#857F79" : "#8A827C";
  const inputBg = isDark ? "#272525" : "#FFFFFF";

  const genderPresets = useMemo(
    () => PRESET_AVATARS.filter((preset) => preset.gender === selectedGender),
    [selectedGender]
  );

  const activePresetId = resolvePresetForGender(selectedAvatarId, selectedGender);
  const maxAvatarMb = Math.round(MAX_AVATAR_BYTES / (1024 * 1024));
  const previewDisplayName = nameInput.trim() || "Friend";

  const handleBack = () => {
    sessionUploadsRef.current.forEach((uri) => {
      if (uri !== settings.customAvatarUri) {
        deleteCustomAvatarFile(uri).catch(() => {});
      }
    });
    sessionUploadsRef.current.clear();
    setCurrentScreen("home");
  };

  const handleSelectGender = (nextGender: UserGender) => {
    if (nextGender === selectedGender) return;
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
    setSaveError(null);
    setSelectedGender(nextGender);
    setSelectedAvatarId((prev) => resolvePresetForGender(prev, nextGender));
  };

  const handleSelectPreset = (presetId: AvatarId) => {
    hasDirtyDraftRef.current = true;
    HapticsService.selection();
    setAvatarError(null);
    setSaveError(null);
    setSelectedAvatarId(presetId);
    setCustomAvatarUri(null);
  };

  const handlePickCustomAvatar = async () => {
    if (isPickingAvatar) return;
    setAvatarError(null);
    setSaveError(null);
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
      setCustomAvatarUri(result.uri);
    } catch {
      setAvatarError("Could not load selected image.");
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const handleRemovePhoto = () => {
    hasDirtyDraftRef.current = true;
    HapticsService.tick();
    setAvatarError(null);
    setSaveError(null);
    setCustomAvatarUri(null);
  };

  const handleSaveChanges = async () => {
    if (isSavingProfile) return;
    setSaveError(null);
    setIsSavingProfile(true);
    const trimmedName = nameInput.trim();
    const keptCustomUri = customAvatarUri ?? null;

    try {
      await updateProfile({
        userName: trimmedName,
        userGender: selectedGender,
        avatarId: activePresetId,
        customAvatarUri: keptCustomUri,
      });

      sessionUploadsRef.current.forEach((uri) => {
        if (uri !== keptCustomUri) {
          deleteCustomAvatarFile(uri).catch(() => {});
        }
      });
      sessionUploadsRef.current.clear();

      HapticsService.stamp();
      setCurrentScreen("home");
    } catch {
      setSaveError("Could not save profile changes. Please try again.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const topSafeAreaPadding =
    Platform.OS === "android"
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top;
  const bottomSafeAreaPadding = Math.max(insets.bottom, 20) + 14;
  const maxContentWidth = Math.min(Math.max(240, width - 40), 520);
  const cardInnerWidth = maxContentWidth - 32;
  const gridGap = width < 360 ? 6 : 8;
  const tileSize = Math.min(64, Math.floor((cardInnerWidth - gridGap * 4) / 5));
  const tileRadius = tileSize / 2;
  const innerTileRadius = Math.max(0, tileRadius - 2);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: screenBg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Header */}
      <View
        style={{
          paddingTop: topSafeAreaPadding + 8,
          paddingBottom: 12,
          paddingHorizontal: 18,
          backgroundColor: screenBg,
          borderBottomWidth: 1,
          borderBottomColor: borderColor,
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: maxContentWidth,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <SpringPressable
            haptic="tick"
            scaleTo={0.92}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back to home"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              borderWidth: 1,
              borderColor,
              backgroundColor: surfaceBg,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ChevronLeft size={20} color={titleColor} strokeWidth={2} />
          </SpringPressable>

          <Text
            accessibilityRole="header"
            style={{
              marginLeft: 12,
              fontFamily: "Inter-Bold",
              fontSize: 20,
              lineHeight: 26,
              letterSpacing: -0.3,
              includeFontPadding: false,
              color: titleColor,
            }}
          >
            Profile
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: 20,
          paddingBottom: bottomSafeAreaPadding,
          paddingHorizontal: 20,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxContentWidth }}>
          {/* Centered Large Circular UserAvatar Preview */}
          <View
            style={{
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <UserAvatar
              size={96}
              avatarId={activePresetId}
              userGender={selectedGender}
              customAvatarUri={customAvatarUri}
              colorTheme={resolvedTheme}
              isDark={isDark}
              tokens={tokens}
              showBorder
              accessibilityLabel="Current profile avatar"
            />

            <Text
              numberOfLines={1}
              style={{
                marginTop: 10,
                fontFamily: "Inter-Bold",
                fontSize: 18,
                lineHeight: 23,
                includeFontPadding: false,
                color: titleColor,
              }}
            >
              {previewDisplayName}
            </Text>
          </View>

          {/* Avatar Chooser directly under Profile Avatar Preview */}
          <View
            style={{
              backgroundColor: surfaceBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor,
              padding: 16,
              marginBottom: 14,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 12,
                  lineHeight: 16,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                  includeFontPadding: false,
                  color: subtitleColor,
                }}
              >
                Choose Avatar
              </Text>
              {customAvatarUri ? (
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                    color: tokens.accentInk,
                  }}
                >
                  Custom photo
                </Text>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: gridGap,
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
                      borderColor: isSelected ? (isDark ? "#F5F3F0" : "#181715") : borderColor,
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
                          width: 20,
                          height: 20,
                          borderRadius: 7,
                          backgroundColor: isDark ? "#F5F3F0" : "#181715",
                          borderWidth: 1.5,
                          borderColor: surfaceBg,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={11} color={isDark ? "#1C1B1B" : "#FAF1EC"} strokeWidth={3} />
                      </View>
                    )}
                  </SpringPressable>
                );
              })}
            </View>

            <View
              style={{
                marginTop: 14,
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                disabled={isPickingAvatar}
                onPress={handlePickCustomAvatar}
                accessibilityRole="button"
                accessibilityLabel={`Upload Photo, maximum ${maxAvatarMb} MB`}
                style={{
                  flex: 1,
                  minWidth: 140,
                  minHeight: 42,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: customAvatarUri ? tokens.accent : borderColor,
                  backgroundColor: inputBg,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {isPickingAvatar ? (
                  <ActivityIndicator size="small" color={tokens.accent} />
                ) : (
                  <ImagePlus size={16} color={tokens.accentInk} strokeWidth={1.85} />
                )}
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  {isPickingAvatar ? "Opening picker..." : "Upload Photo"}
                </Text>
              </SpringPressable>

              {customAvatarUri ? (
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.97}
                  onPress={handleRemovePhoto}
                  accessibilityRole="button"
                  accessibilityLabel="Remove Photo"
                  style={{
                    minHeight: 42,
                    paddingHorizontal: 14,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: `${tokens.danger}55`,
                    backgroundColor: tokens.dangerContainer,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <Trash2 size={15} color={tokens.danger} strokeWidth={2} />
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 13.5,
                      lineHeight: 18,
                      includeFontPadding: false,
                      color: tokens.danger,
                    }}
                  >
                    Remove Photo
                  </Text>
                </SpringPressable>
              ) : null}
            </View>

            <Text
              style={{
                marginTop: 8,
                textAlign: "center",
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 15,
                includeFontPadding: false,
                color: subtitleColor,
              }}
            >
              Max {maxAvatarMb} MB · JPG, PNG, WebP
            </Text>

            {avatarError ? (
              <View
                style={{
                  width: "100%",
                  marginTop: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: `${tokens.danger}55`,
                  backgroundColor: tokens.dangerContainer,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <CircleAlert size={16} color={tokens.danger} strokeWidth={2} />
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    flex: 1,
                    fontFamily: "Inter-Medium",
                    fontSize: 12.5,
                    lineHeight: 17,
                    color: tokens.danger,
                  }}
                >
                  {avatarError}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Display Name */}
          <View
            style={{
              backgroundColor: surfaceBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor,
              padding: 16,
              marginBottom: 14,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 12,
                lineHeight: 16,
                letterSpacing: 0.5,
                textTransform: "uppercase",
                includeFontPadding: false,
                color: subtitleColor,
                marginBottom: 8,
              }}
            >
              Display Name
            </Text>
            <TextInput
              value={nameInput}
              onChangeText={(text) => {
                hasDirtyDraftRef.current = true;
                setNameInput(text);
                if (saveError) setSaveError(null);
              }}
              onFocus={() => setIsNameFocused(true)}
              onBlur={() => setIsNameFocused(false)}
              placeholder="Your name"
              placeholderTextColor={placeholderColor}
              maxLength={40}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="done"
              accessibilityLabel="Display Name"
              style={{
                width: "100%",
                height: 48,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: isNameFocused ? tokens.accent : borderColor,
                backgroundColor: inputBg,
                paddingHorizontal: 14,
                fontFamily: "Inter-Medium",
                fontSize: 15,
                color: titleColor,
              }}
            />
          </View>

          {/* Gender */}
          <View
            style={{
              backgroundColor: surfaceBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor,
              padding: 16,
              marginBottom: 20,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 12,
                lineHeight: 16,
                letterSpacing: 0.5,
                textTransform: "uppercase",
                includeFontPadding: false,
                color: subtitleColor,
                marginBottom: 10,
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
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelected ? tokens.accent : borderColor,
                      backgroundColor: isSelected ? tokens.accent : inputBg,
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
                        fontSize: 14,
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

          {saveError ? (
            <View
              style={{
                marginBottom: 14,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: `${tokens.danger}55`,
                backgroundColor: tokens.dangerContainer,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <CircleAlert size={16} color={tokens.danger} strokeWidth={2} />
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  flex: 1,
                  fontFamily: "Inter-Medium",
                  fontSize: 12.5,
                  lineHeight: 17,
                  color: tokens.danger,
                }}
              >
                {saveError}
              </Text>
            </View>
          ) : null}

          <SpringPressable
            haptic="none"
            scaleTo={0.97}
            disabled={isSavingProfile}
            onPress={handleSaveChanges}
            accessibilityRole="button"
            accessibilityLabel="Save Changes"
            accessibilityState={{ disabled: isSavingProfile, busy: isSavingProfile }}
            style={{
              width: "100%",
              height: 50,
              borderRadius: 14,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
              opacity: isSavingProfile ? 0.65 : 1,
            }}
          >
            {isSavingProfile ? (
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
                Save Changes
              </Text>
            )}
          </SpringPressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
