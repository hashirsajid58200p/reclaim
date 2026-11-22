import React from "react";
import { Animated, Text, View, ViewProps } from "react-native";
import { useApp } from "../../context/AppContext";

interface CardProps extends ViewProps {
  children: React.ReactNode;
  variant?: "default" | "locked" | "muted" | "raised";
  frameHeader?: string;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = "default",
  frameHeader,
  className = "",
  style,
  ...props
}) => {
  const { tokens } = useApp();

  let backgroundColor = tokens.surface;
  if (variant === "muted" || variant === "locked") {
    backgroundColor = tokens.surfaceMuted;
  } else if (variant === "raised") {
    backgroundColor = tokens.surfaceRaised;
  }

  return (
    <View
      style={[
        {
          borderRadius: 16,
          backgroundColor,
          borderColor: tokens.borderSubtle,
          borderWidth: 1,
          overflow: "hidden",
        },
        style,
      ]}
      className={className}
      {...props}
    >
      {frameHeader ? (
        <View
          style={{
            backgroundColor: tokens.surfaceMuted,
            borderBottomColor: tokens.borderSubtle,
            borderBottomWidth: 1,
          }}
          className="px-4 py-2.5"
        >
          <Text
            style={{ color: tokens.textSecondary }}
            className="font-body-semibold text-[13px]"
          >
            {frameHeader}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
};
