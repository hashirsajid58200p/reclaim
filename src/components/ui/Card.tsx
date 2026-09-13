import React from "react";
import { View, Text, ViewProps } from "react-native";

interface CardProps extends ViewProps {
  children: React.ReactNode;
  variant?: "default" | "locked";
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
  const baseStyle =
    "border border-hairline dark:border-hairline-dark rounded-none bg-paper-surface dark:bg-espresso-surface ";
  const lockedStyle =
    variant === "locked"
      ? "border-stamp-red/60 dark:border-stamp-red-dark/60 "
      : "";

  return (
    <View className={`${baseStyle}${lockedStyle}${className}`} {...props}>
      {frameHeader ? (
        <View className="px-4 py-2 border-b border-hairline dark:border-hairline-dark">
          <Text className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink-muted dark:text-bone-muted">
            {frameHeader}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
};
