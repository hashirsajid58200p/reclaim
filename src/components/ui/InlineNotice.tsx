import React from "react";
import { View, Text, Pressable } from "react-native";
import { ArrowCounterClockwiseIcon, WarningCircleIcon } from "phosphor-react-native";
import { useThemeTokens } from "../../context/AppContext";

export interface InlineNoticeProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  variant?: "warning" | "danger";
}

export const InlineNotice: React.FC<InlineNoticeProps> = React.memo(({
  message,
  onRetry,
  retryLabel = "Retry",
  variant = "warning",
}) => {
  const { tokens } = useThemeTokens();
  const isDanger = variant === "danger";
  return (
    <View
      style={{
        marginBottom: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: isDanger ? `${tokens.danger}44` : tokens.borderSubtle,
        backgroundColor: isDanger ? tokens.dangerContainer : tokens.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}
      className="p-3"
    >
      <WarningCircleIcon
        size={16}
        color={isDanger ? tokens.danger : tokens.warning}
        weight="fill"
      />
      <Text
        accessibilityLiveRegion="polite"
        style={{
          flex: 1,
          fontFamily: "Inter-Regular",
          fontSize: 12,
          lineHeight: 17,
          color: isDanger ? tokens.danger : tokens.textSecondary,
        }}
      >
        {message}
      </Text>
      {onRetry && (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
          hitSlop={8}
          style={({ pressed }) => ({
            minWidth: 32,
            minHeight: 32,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <ArrowCounterClockwiseIcon size={16} color={tokens.accentInk} weight="bold" />
        </Pressable>
      )}
    </View>
  );
});
