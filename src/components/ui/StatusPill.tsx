import React from "react";
import { View, Text } from "react-native";

export type StatusPillState = "locked" | "active" | "idle" | "permitted";

interface StatusPillProps {
  isLocked?: boolean;
  status?: StatusPillState;
  label?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({ isLocked, status, label }) => {
  const resolvedStatus: StatusPillState = status || (isLocked ? "locked" : "active");

  if (resolvedStatus === "locked") {
    return (
      <View className="border border-locked-red dark:border-locked-red-dark bg-locked-red/10 dark:bg-locked-red-dark/10 px-[6px] py-[2px] rounded-none flex-row items-center justify-center">
        <Text className="text-locked-red dark:text-locked-red-dark font-body-semibold text-[11px] uppercase tracking-[0.12em] leading-none">
          {label || "LOCKED"}
        </Text>
      </View>
    );
  }

  if (resolvedStatus === "active") {
    return (
      <View className="border border-amber dark:border-amber-dark bg-amber/10 dark:bg-amber-dark/10 px-[6px] py-[2px] rounded-none flex-row items-center justify-center">
        <Text className="text-amber dark:text-amber-dark font-body-semibold text-[11px] uppercase tracking-[0.12em] leading-none">
          {label || "ACTIVE"}
        </Text>
      </View>
    );
  }

  // Idle / Permitted state
  return (
    <View className="border border-hairline dark:border-hairline-dark bg-transparent px-[6px] py-[2px] rounded-none flex-row items-center justify-center">
      <Text className="text-ink-muted dark:text-bone-muted font-body-semibold text-[11px] uppercase tracking-[0.12em] leading-none">
        {label || (resolvedStatus === "permitted" ? "PERMITTED" : "IDLE")}
      </Text>
    </View>
  );
};

