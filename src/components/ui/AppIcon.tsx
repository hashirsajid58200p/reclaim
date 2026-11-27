import React, { useEffect, useState } from "react";
import { Image, View, StyleProp, ViewStyle } from "react-native";
import { AppWindowIcon } from "phosphor-react-native";
import { useThemeTokens } from "../../context/AppContext";

interface AppIconProps {
  iconUri?: string;
  iconBase64?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Prefer device artwork, fall back to embedded artwork, then one neutral app glyph. */
export const AppIcon: React.FC<AppIconProps> = React.memo(({ iconUri, iconBase64, size = 28, style }) => {
  const { tokens } = useThemeTokens();
  const [failedUri, setFailedUri] = useState(false);
  const [failedBase64, setFailedBase64] = useState(false);
  useEffect(() => { setFailedUri(false); setFailedBase64(false); }, [iconUri, iconBase64]);
  const useUri = Boolean(iconUri && !failedUri);
  const uri = useUri ? iconUri : iconBase64 && !failedBase64 ? `data:image/png;base64,${iconBase64}` : undefined;
  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, style]} importantForAccessibility="no-hide-descendants">
      {uri ? (
        <Image
          source={{ uri }}
          fadeDuration={0}
          resizeMethod="resize"
          style={{ width: size, height: size, borderRadius: Math.round(size * 0.25) }}
          resizeMode="contain"
          onError={() => useUri ? setFailedUri(true) : setFailedBase64(true)}
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.25),
            backgroundColor: tokens.background,
            borderWidth: 1,
            borderColor: tokens.borderSubtle,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppWindowIcon size={size * 0.56} color={tokens.textSecondary} weight="fill" />
        </View>
      )}
    </View>
  );
});
