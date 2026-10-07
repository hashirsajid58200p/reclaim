import React, { useEffect, useRef } from "react";
import { Modal as RNModal, View, Text, Animated, TouchableWithoutFeedback } from "react-native";
import { Button } from "./Button";
import { AlertTriangle, Info, CheckCircle2 } from "lucide-react-native";
import { useApp } from "../../context/AppContext";
import { motion } from "../../theme/tokens";

export type ModalVariant = "default" | "danger" | "warning" | "info" | "success";

export interface ModalProps {
  visible: boolean;
  title: string;
  description: string;
  variant?: ModalVariant;
  icon?: React.ReactNode;
  calloutText?: string;
  calloutVariant?: "danger" | "warning" | "info";
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: "primary" | "secondary" | "danger";
  singleButton?: boolean;
  onConfirm?: () => void;
  onCancel: () => void;
}

export const Modal: React.FC<ModalProps> = ({
  visible,
  title,
  description,
  variant = "default",
  icon,
  calloutText,
  calloutVariant = "danger",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmVariant,
  singleButton = false,
  onConfirm,
  onCancel,
}) => {
  const { effectiveTheme } = useApp();
  const isDark = effectiveTheme === "dark";

  const translateYAnim = useRef(new Animated.Value(8)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      translateYAnim.setValue(8);
      opacityAnim.setValue(0);
      Animated.parallel([
        Animated.timing(translateYAnim, {
          toValue: 0,
          duration: motion.dialogTransitionMs,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: motion.dialogTransitionMs,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, opacityAnim, translateYAnim]);

  const renderIcon = () => {
    if (icon) return icon;
    switch (variant) {
      case "danger":
        return <AlertTriangle size={20} color={isDark ? "#F0A6AF" : "#A43C46"} strokeWidth={1.75} />;
      case "warning":
        return <AlertTriangle size={20} color={isDark ? "#DBC48E" : "#785A21"} strokeWidth={1.75} />;
      case "success":
        return <CheckCircle2 size={20} color={isDark ? "#A2CFB3" : "#35694F"} strokeWidth={1.75} />;
      case "info":
      default:
        return <Info size={20} color={isDark ? "#A3BFE1" : "#385D86"} strokeWidth={1.75} />;
    }
  };

  const resolvedConfirmVariant =
    confirmVariant || (variant === "danger" ? "danger" : "primary");

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onCancel}
    >
      <TouchableWithoutFeedback onPress={onCancel}>
        <View className="flex-1 bg-black/60 justify-center items-center px-5">
          <TouchableWithoutFeedback>
            <Animated.View
              style={{
                opacity: opacityAnim,
                transform: [{ translateY: translateYAnim }],
              }}
              className="w-full max-w-[360px] bg-white dark:bg-[#1A2029] border border-[#DFE5ED] dark:border-[#303C4D] p-6 rounded-[20px] flex-col gap-4 shadow-md"
            >
              <View className="flex-row items-center gap-3">
                <View className="w-9 h-9 rounded-full bg-[#EAF0F6] dark:bg-[#202936] items-center justify-center shrink-0">
                  {renderIcon()}
                </View>
                <Text
                  numberOfLines={2}
                  className="font-body-semibold text-[18px] text-[#17212F] dark:text-[#EDF2F8] flex-1"
                >
                  {title}
                </Text>
              </View>

              <Text className="font-body text-[14px] text-[#526174] dark:text-[#B3BECE] leading-relaxed">
                {description}
              </Text>

              {calloutText ? (
                <View
                  className={`p-3 rounded-[8px] border ${
                    calloutVariant === "info"
                      ? "bg-[#E5EDF7] dark:bg-[#243A54] border-[#385D86]/30 dark:border-[#A3BFE1]/30"
                      : "bg-[#FBECEE] dark:bg-[#3C252D] border-[#A43C46]/30 dark:border-[#F0A6AF]/30"
                  }`}
                >
                  <Text
                    className={`text-[13px] font-body-semibold text-center ${
                      calloutVariant === "info"
                        ? "text-[#27496F] dark:text-[#D7E7FC]"
                        : "text-[#A43C46] dark:text-[#F0A6AF]"
                    }`}
                  >
                    {calloutText}
                  </Text>
                </View>
              ) : null}

              <View className="flex-col gap-2.5 pt-2">
                {singleButton ? (
                  <Button
                    label={confirmLabel || "Dismiss"}
                    onPress={onConfirm || onCancel}
                    variant={resolvedConfirmVariant}
                  />
                ) : (
                  <>
                    <Button
                      label={confirmLabel}
                      onPress={onConfirm || onCancel}
                      variant={resolvedConfirmVariant}
                    />
                    <Button
                      label={cancelLabel}
                      onPress={onCancel}
                      variant="secondary"
                    />
                  </>
                )}
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </RNModal>
  );
};
