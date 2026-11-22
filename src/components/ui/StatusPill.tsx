import React from "react";
import { Text, View } from "react-native";
import { useApp } from "../../context/AppContext";

export type StatusPillState = "locked" | "active" | "idle" | "permitted" | "warning";

interface StatusPillProps {
  isLocked?: boolean;
  status?: StatusPillState;
  label?: string;
  icon?: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  isLocked,
  status,
  label,
  icon,
}) => {
  const { tokens } = useApp();
  const resolvedStatus: StatusPillState = status || (isLocked ? "locked" : "active");

  let backgroundColor = tokens.surfaceMuted;
  let borderColor = tokens.borderSubtle;
  let textColor = tokens.textSecondary;

  switch (resolvedStatus) {
    case "locked":
      backgroundColor = tokens.accentContainer;
      borderColor = `${tokens.accent}55`;
      textColor = tokens.accentInk;
      break;

    case "active":
      backgroundColor = tokens.accentContainer;
      borderColor = `${tokens.accent}88`;
      textColor = tokens.onAccentContainer;
      break;

    case "warning":
      backgroundColor = tokens.warningContainer;
      borderColor = `${tokens.warning}66`;
      textColor = tokens.warning;
      break;

    case "permitted":
      backgroundColor = tokens.successContainer;
      borderColor = `${tokens.success}66`;
      textColor = tokens.success;
      break;

    case "idle":
    default:
      backgroundColor = tokens.surfaceMuted;
      borderColor = tokens.borderSubtle;
      textColor = tokens.textSecondary;
      break;
  }

  const defaultLabel =
    resolvedStatus === "locked"
      ? "Locked"
      : resolvedStatus === "active"
      ? "Active"
      : resolvedStatus === "warning"
      ? "Warning"
      : resolvedStatus === "permitted"
      ? "Permitted"
      : "Idle";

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
};
