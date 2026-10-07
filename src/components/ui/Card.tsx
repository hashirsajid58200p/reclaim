import React from "react";
import { View, Text, ViewProps } from "react-native";

interface CardProps extends ViewProps {
  children: React.ReactNode;
  variant?: "default" | "locked" | "muted";
  frameHeader?: string;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = "default",
  frameHeader,
  className = "",
  ...props
}) => {
  let baseStyle =
    "border rounded-[12px] overflow-hidden ";

  switch (variant) {
    case "locked":
      baseStyle += "border-[#A33D45]/30 dark:border-[#F0ADB3]/30 bg-[#FCECEE]/50 dark:bg-[#3D2024]/40 ";
      break;
    case "muted":
      baseStyle += "border-[#DCE2E7] dark:border-[#35424B] bg-[#EEF1F4] dark:bg-[#20282E] ";
      break;
    case "default":
    default:
      baseStyle += "border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] ";
      break;
  }

  return (
    <View className={`${baseStyle}${className}`} {...props}>
      {frameHeader ? (
        <View className="px-4 py-2.5 border-b border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#151A1E]">
          <Text className="font-body-semibold text-[13px] text-[#53616C] dark:text-[#B1BDC6]">
            {frameHeader}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
};
