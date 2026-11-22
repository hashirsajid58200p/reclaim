import React, { useEffect, useRef } from "react";
import { Modal as RNModal, View, Text, Animated, TouchableWithoutFeedback } from "react-native";
import { Button } from "./Button";
import { useApp } from "../../context/AppContext";
import { useReducedMotion } from "../../utils/useReducedMotion";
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
  const { tokens } = useApp();
  const reduceMotion = useReducedMotion();

  const translateYAnim = useRef(new Animated.Value(8)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      if (reduceMotion) { translateYAnim.setValue(0); opacityAnim.setValue(1); return; }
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
    return () => { translateYAnim.stopAnimation(); opacityAnim.stopAnimation(); };
  }, [visible, opacityAnim, translateYAnim, reduceMotion]);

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
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 20,
              }}
              className="w-full max-w-[360px] p-6 flex-col gap-3"
            >
              <View className="flex-row items-center gap-2.5">
                {icon ? <View className="shrink-0">{icon}</View> : null}
                <Text
                  numberOfLines={2}
                  style={{ color: tokens.textPrimary }}
                  className="font-body-semibold text-[18px] leading-[24px] flex-1"
                >
                  {title}
                </Text>
              </View>

              <Text
                style={{ color: tokens.textSecondary }}
                className="font-body text-[14px] leading-[20px]"
              >
                {description}
              </Text>

              {calloutText ? (
                <Text
                  style={{
                    color:
                      calloutVariant === "info"
                        ? tokens.accentInk
                        : calloutVariant === "warning"
                        ? tokens.warning
                        : tokens.danger,
                  }}
                  className="text-[13px] font-body-medium"
                >
                  {calloutText}
                </Text>
              ) : null}

              <View className="flex-col gap-2.5 pt-2">
                {singleButton ? (
                  <Button
                    label={confirmLabel || "OK"}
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
