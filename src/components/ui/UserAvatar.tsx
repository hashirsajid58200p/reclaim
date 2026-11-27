import React, { useEffect, useState } from "react";
import { Image, StyleProp, View, ViewStyle } from "react-native";
import { getAvatarImageSource } from "../../constants/assets";
import { getAvatarOutlineColor, getThemeTokens, resolveColorTheme, ThemeColors } from "../../theme/tokens";
import { ColorTheme, UserGender } from "../../types";

export interface UserAvatarProps {
  size?: number;
  avatarId?: string | null;
  userGender?: UserGender | null;
  customAvatarUri?: string | null;
  colorTheme?: ColorTheme;
  isDark?: boolean;
  tokens?: ThemeColors;
  showBorder?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable 1:1 circular user avatar frame.
 * Renders a persisted custom photo with automatic fallback to the active
 * gender-matched 3D clay preset when no custom photo exists or loading fails.
 */
export const UserAvatar: React.FC<UserAvatarProps> = React.memo(({
  size = 42,
  avatarId,
  userGender,
  customAvatarUri,
  colorTheme = "glacier",
  isDark = false,
  tokens,
  showBorder = true,
  accessibilityLabel,
  style,
}) => {
  const [customLoadFailed, setCustomLoadFailed] = useState(false);

  useEffect(() => {
    setCustomLoadFailed(false);
  }, [customAvatarUri]);

  const resolvedTheme = resolveColorTheme(colorTheme);
  const resolvedTokens = tokens ?? getThemeTokens(resolvedTheme, isDark);
  const borderRadius = size / 2;
  const borderWidth = showBorder ? (size >= 72 ? 2 : 1.5) : 0;
  const innerRadius = Math.max(0, size / 2 - borderWidth);
  const frameBg = resolvedTokens.accent;
  const outlineColor = getAvatarOutlineColor(resolvedTheme, isDark);

  const trimmedCustomUri = typeof customAvatarUri === "string" ? customAvatarUri.trim() : "";
  const useCustomPhoto = Boolean(trimmedCustomUri) && !customLoadFailed;

  const presetSource = getAvatarImageSource(
    avatarId ?? undefined,
    resolvedTheme,
    userGender ?? undefined
  );
  const imageSource = useCustomPhoto ? { uri: trimmedCustomUri } : presetSource;

  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          borderWidth,
          borderColor: showBorder ? outlineColor : "transparent",
          backgroundColor: frameBg,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <View
        style={{
          width: "100%",
          height: "100%",
          borderRadius: innerRadius,
          overflow: "hidden",
        }}
      >
        <Image
          source={imageSource}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={0}
          onError={() => {
            if (useCustomPhoto) {
              setCustomLoadFailed(true);
            }
          }}
          style={{
            width: "100%",
            height: "100%",
            transform: useCustomPhoto
              ? undefined
              : [{ translateY: Math.max(2, Math.round(size * 0.08)) }],
          }}
        />
      </View>
    </View>
  );
});
