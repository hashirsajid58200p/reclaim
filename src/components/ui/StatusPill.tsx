import React from "react";
import { View, Text } from "react-native";
import { useApp } from "../../context/AppContext";

export type StatusPillState = "locked" | "active" | "idle" | "permitted" | "warning";

interface StatusPillProps {
  isLocked?: boolean;
  status?: StatusPillState;
  label?: string;
  icon?: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({ isLocked, status, label, icon }) => {
  const { tokens } = useApp();
  const resolvedStatus: StatusPillState = status || (isLocked ? "locked" : "active");

  let backgroundColor = tokens.surfaceMuted;
  let borderColor = tokens.borderSubtle;
  let textColor = tokens.textSecondary;

  switch (resolvedStatus) {
    case "locked":
      backgroundColor = tokens.accentContainer;
      borderColor = `${tokens.accent}66`;
      textColor = tokens.accentInk;
      break;

    case "active":
      backgroundColor = tokens.accentContainer;
      borderColor = tokens.accent;
      textColor = tokens.onAccentContainer;
      break;

    case "warning":
      backgroundColor = tokens.warningContainer;
      borderColor = tokens.warning;
      textColor = tokens.warning;
      break;

    case "permitted":
      backgroundColor = tokens.successContainer;
      borderColor = tokens.success;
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
        paddingHorizontal: 8,
        paddingVertical: 2,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {icon && <View style={{ marginRight: 4 }}>{icon}</View>}
      <Text
        style={{ color: textColor }}
        className="font-body-semibold text-[12px] leading-tight"
      >
        {label || defaultLabel}
      </Text>
    </View>
  );
};
