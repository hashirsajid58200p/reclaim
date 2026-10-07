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
    "border rounded-[16px] overflow-hidden ";

  switch (variant) {
    case "locked":
      baseStyle += "border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#161C24] ";
      break;
    case "muted":
      baseStyle += "border-[#DFE5ED] dark:border-[#303C4D] bg-[#EAF0F6] dark:bg-[#202936] ";
      break;
    case "default":
    default:
      baseStyle += "border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] ";
      break;
  }

  return (
    <View className={`${baseStyle}${className}`} {...props}>
      {frameHeader ? (
        <View className="px-4 py-2.5 border-b border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#11151B]">
          <Text className="font-body-semibold text-[13px] text-[#526174] dark:text-[#B3BECE]">
            {frameHeader}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
};
