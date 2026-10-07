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
      containerStyles += "bg-[#FCECEE] dark:bg-[#3D2024] border-[#A33D45]/30 dark:border-[#F0ADB3]/30";
      textStyles += "text-[#A33D45] dark:text-[#F0ADB3]";
      break;

    case "active":
      containerStyles += "bg-[#E3EFEC] dark:bg-[#213C37] border-[#2F6F68]/30 dark:border-[#91C8BE]/30";
      textStyles += "text-[#244F49] dark:text-[#C4E8DF]";
      break;

    case "warning":
      containerStyles += "bg-[#FAF0E3] dark:bg-[#3D2E1A] border-[#8A5B20]/30 dark:border-[#F3C078]/30";
      textStyles += "text-[#8A5B20] dark:text-[#F3C078]";
      break;

    case "permitted":
    case "idle":
    default:
      containerStyles += "bg-[#EEF1F4] dark:bg-[#20282E] border-[#DCE2E7] dark:border-[#35424B]";
      textStyles += "text-[#53616C] dark:text-[#B1BDC6]";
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
