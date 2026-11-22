import React, { useEffect, useRef } from "react";
import { Animated, Easing, Modal as RNModal, Text, TouchableWithoutFeedback, View } from "react-native";
import { Button } from "./Button";
import { useApp } from "../../context/AppContext";
import { useReducedMotion } from "../../utils/useReducedMotion";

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

  const scaleAnim = useRef(new Animated.Value(0.96)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      if (reduceMotion) {
        scaleAnim.setValue(1);
        opacityAnim.setValue(1);
        backdropOpacity.setValue(1);
        return;
      }

      scaleAnim.setValue(0.96);
      opacityAnim.setValue(0);
      backdropOpacity.setValue(0);

      const anim = Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 280,
          friction: 22,
          useNativeDriver: true,
        }),
      ]);
      anim.start();
      return () => anim.stop();
    }

    scaleAnim.stopAnimation();
    opacityAnim.stopAnimation();
    backdropOpacity.stopAnimation();
  }, [visible, opacityAnim, scaleAnim, backdropOpacity, reduceMotion]);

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
        <Animated.View
          style={{ opacity: backdropOpacity }}
          className="flex-1 bg-black/60 justify-center items-center px-5"
        >
          <TouchableWithoutFeedback>
            <Animated.View
              style={{
                opacity: opacityAnim,
                transform: [{ scale: scaleAnim }],
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 14,
                padding: 16,
                elevation: 0,
              }}
              className="w-full max-w-[340px] flex-col gap-2.5"
            >
              <View className="flex-row items-center gap-2">
                {icon ? <View className="shrink-0">{icon}</View> : null}
                <Text
                  numberOfLines={2}
                  style={{
                    color: tokens.textPrimary,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 16,
                    lineHeight: 22,
                  }}
                  className="flex-1"
                >
                  {title}
                </Text>
              </View>

              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Regular",
                  fontSize: 13,
                  lineHeight: 19,
                }}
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
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 17,
                  }}
                >
                  {calloutText}
                </Text>
              ) : null}

              <View className="flex-row justify-end items-center gap-2 pt-1.5">
                {singleButton ? (
                  <Button
                    label={confirmLabel || "OK"}
                    onPress={onConfirm || onCancel}
                    variant={resolvedConfirmVariant}
                    fullWidth={false}
                  />
                ) : (
                  <>
                    <Button
                      label={cancelLabel}
                      onPress={onCancel}
                      variant="secondary"
                      fullWidth={false}
                    />
                    <Button
                      label={confirmLabel}
                      onPress={onConfirm || onCancel}
                      variant={resolvedConfirmVariant}
                      fullWidth={false}
                    />
                  </>
                )}
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </RNModal>
  );
};
