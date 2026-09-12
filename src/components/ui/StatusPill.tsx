import React from "react";
import { View, Text } from "react-native";
import { Lock, Check } from "lucide-react-native";
import { useApp } from "../../context/AppContext";

export type StatusPillState = "locked" | "active" | "permitted";

interface StatusPillProps {
  isLocked?: boolean;
  status?: StatusPillState;
}

export const StatusPill: React.FC<StatusPillProps> = ({ isLocked, status }) => {
  const { effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";

  const resolvedStatus: StatusPillState = status || (isLocked ? "locked" : "active");

  if (resolvedStatus === "locked") {
    const lockedRed = isDark ? "#C1503A" : "#A8462F";
    return (
      <View className="bg-transparent border border-stamp-red dark:border-stamp-red-dark px-2 py-0.5 rounded-none flex-row items-center justify-center gap-1 min-h-[22px]">
        <Lock size={11} color={lockedRed} strokeWidth={1.25} />
        <Text className="text-stamp-red dark:text-stamp-red-dark font-mono-bold text-[10px] uppercase tracking-[0.1em] leading-none">
          LOCKED
        </Text>
      </View>
    );
  }

  if (resolvedStatus === "active") {
    const brassColor = isDark ? "#C99A4E" : "#A67C3D";
    return (
      <View className="bg-transparent border border-brass dark:border-brass-dark px-2 py-0.5 rounded-none flex-row items-center justify-center gap-1 min-h-[22px]">
        <Check size={11} color={brassColor} strokeWidth={1.25} />
        <Text className="text-brass dark:text-brass-dark font-mono-bold text-[10px] uppercase tracking-[0.1em] leading-none">
          ACTIVE
        </Text>
      </View>
    );
  }

  // Permitted / Idle state
  return (
    <View className="bg-transparent border border-hairline dark:border-hairline-dark px-2 py-0.5 rounded-none flex-row items-center justify-center gap-1 min-h-[22px]">
      <Text className="text-ink-muted dark:text-bone-muted font-mono-bold text-[10px] uppercase tracking-[0.1em] leading-none">
        PERMITTED
      </Text>
    </View>
  );
};
