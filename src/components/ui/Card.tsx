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
  if (variant === "muted") {
    backgroundColor = tokens.surfaceMuted;
  } else if (variant === "raised") {
    backgroundColor = tokens.surfaceRaised;
  }

  const hasExplicitPaddingOrFlush = /\bp-\d|\bpx-|\bpy-|\bpt-|\bpb-|\bpl-|\bpr-|\boverflow-hidden/.test(
    className
  );
  const resolvedClassName = hasExplicitPaddingOrFlush ? className : `p-3 ${className}`.trim();

  return (
    <View
      style={[
        {
          borderRadius: 12,
          backgroundColor,
          borderColor: tokens.borderSubtle,
          borderWidth: 1,
          overflow: "hidden",
          elevation: 0,
        },
        style,
      ]}
      className={resolvedClassName}
      {...props}
    >
      {frameHeader ? (
        <View
          style={{
            backgroundColor: tokens.surface,
            borderBottomColor: tokens.borderSubtle,
            borderBottomWidth: 1,
          }}
          className="px-3 py-2"
        >
          <Text
            style={{
              color: tokens.textSecondary,
              fontFamily: "Inter-SemiBold",
              fontSize: 12,
              lineHeight: 16,
              includeFontPadding: false,
            }}
          >
            {frameHeader}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
};
