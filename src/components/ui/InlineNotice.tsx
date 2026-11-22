import React from "react";
import { View, Text, Pressable } from "react-native";
import { CircleAlert, RotateCcw } from "lucide-react-native";
import { useApp } from "../../context/AppContext";

export const InlineNotice: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  const { tokens } = useApp();
  return (
    <View
      style={{
        marginBottom: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: tokens.borderSubtle,
        backgroundColor: tokens.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}
      className="p-2.5"
    >
      <CircleAlert size={15} color={tokens.warning} strokeWidth={1.65} accessible={false} />
      <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontFamily: "Inter-Regular", fontSize: 12, lineHeight: 17, color: tokens.textSecondary }}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry loading activity" hitSlop={8} style={({ pressed }) => ({ minWidth: 32, minHeight: 32, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <RotateCcw size={15} color={tokens.accentInk} strokeWidth={1.65} />
        </Pressable>
      )}
    </View>
  );
};
