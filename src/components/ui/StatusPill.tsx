import React from "react";
import { Text, View } from "react-native";
import { useThemeTokens } from "../../context/AppContext";

interface StatusPillProps {
  isLocked?: boolean;
  label?: string;
  icon?: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = React.memo(({
  isLocked,
  label,
  icon,
}) => {
  const { tokens } = useThemeTokens();
  const backgroundColor = isLocked ? tokens.accent : tokens.accentContainer;
  const borderColor = isLocked ? tokens.accent : `${tokens.accent}88`;
  const textColor = isLocked ? tokens.onAccent : tokens.onAccentContainer;
  const defaultLabel = isLocked ? "Locked" : "Active";

  return (
    <View
      style={{
        backgroundColor,
        borderColor,
        borderWidth: 1,
        borderRadius: 6,
        flexDirection: "row",
        alignItems: "center",
      }}
      className="px-2 py-0.5"
    >
      {icon && <View style={{ marginRight: 4 }}>{icon}</View>}
      <Text
        numberOfLines={1}
        style={{
          color: textColor,
          fontFamily: "Inter-SemiBold",
          fontSize: 10.5,
          lineHeight: 14,
          includeFontPadding: false,
        }}
      >
        {label || defaultLabel}
      </Text>
    </View>
  );
});
