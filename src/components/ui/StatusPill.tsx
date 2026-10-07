import React from "react";
import { View, Text } from "react-native";

export type StatusPillState = "locked" | "active" | "idle" | "permitted" | "warning";

interface StatusPillProps {
  isLocked?: boolean;
  status?: StatusPillState;
  label?: string;
  icon?: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({ isLocked, status, label, icon }) => {
  const resolvedStatus: StatusPillState = status || (isLocked ? "locked" : "active");

  let containerStyles = "flex-row items-center px-2 py-0.5 rounded-[6px] border ";
  let textStyles = "font-body-semibold text-[12px] leading-tight ";

  switch (resolvedStatus) {
    case "locked":
      // Calm neutral styling with lock context per design spec
      containerStyles += "bg-[#EAF0F6] dark:bg-[#202936] border-[#DFE5ED] dark:border-[#303C4D]";
      textStyles += "text-[#526174] dark:text-[#B3BECE]";
      break;

    case "active":
      containerStyles += "bg-[#E5EDF7] dark:bg-[#243A54] border-[#385D86]/30 dark:border-[#A3BFE1]/30";
      textStyles += "text-[#27496F] dark:text-[#D7E7FC]";
      break;

    case "warning":
      containerStyles += "bg-[#FDF6E9] dark:bg-[#332A1C] border-[#785A21]/30 dark:border-[#DBC48E]/30";
      textStyles += "text-[#785A21] dark:text-[#DBC48E]";
      break;

    case "permitted":
    case "idle":
    default:
      containerStyles += "bg-[#EAF0F6] dark:bg-[#202936] border-[#DFE5ED] dark:border-[#303C4D]";
      textStyles += "text-[#526174] dark:text-[#B3BECE]";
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
    <View className={containerStyles}>
      {icon && <View className="mr-1">{icon}</View>}
      <Text className={textStyles}>{label || defaultLabel}</Text>
    </View>
  );
};
