import React from "react";
import { View, Text, Pressable } from "react-native";
import { CircleAlert, RotateCcw } from "lucide-react-native";
import { useApp } from "../../context/AppContext";

export const InlineNotice: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  const { tokens } = useApp();
  return (
    <View style={{ padding: 12, marginBottom: 16, borderRadius: 12, borderWidth: 1, borderColor: tokens.borderSubtle, backgroundColor: tokens.surface, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <CircleAlert size={18} color={tokens.warning} accessible={false} />
      <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 19, color: tokens.textSecondary }}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry loading activity" style={({ pressed }) => ({ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <RotateCcw size={18} color={tokens.accentInk} />
        </Pressable>
      )}
    </View>
  );
};
