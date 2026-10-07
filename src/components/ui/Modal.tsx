import React, { useEffect, useRef } from "react";
import { Modal as RNModal, View, Text, Animated, TouchableWithoutFeedback } from "react-native";
import { Button } from "./Button";
import { AlertTriangle, Info, CheckCircle2 } from "lucide-react-native";
import { useApp } from "../../context/AppContext";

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

  const scaleAnim = useRef(new Animated.Value(0.96)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.96);
      opacityAnim.setValue(0);
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 7,
          tension: 150,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const renderIcon = () => {
    if (icon) return icon;
    switch (variant) {
      case "danger":
        return <AlertTriangle size={20} color={isDark ? "#F0ADB3" : "#A33D45"} strokeWidth={1.75} />;
      case "warning":
        return <AlertTriangle size={20} color={isDark ? "#F3C078" : "#8A5B20"} strokeWidth={1.75} />;
      case "success":
        return <CheckCircle2 size={20} color={isDark ? "#86D2A3" : "#28704D"} strokeWidth={1.75} />;
      case "info":
      default:
        return <Info size={20} color={isDark ? "#91C8BE" : "#2F6F68"} strokeWidth={1.75} />;
    }
  };

  const resolvedConfirmVariant =
    confirmVariant || (variant === "danger" ? "danger" : "primary");

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <TouchableWithoutFeedback onPress={onCancel}>
        <View className="flex-1 bg-black/60 justify-center items-center px-5">
          <TouchableWithoutFeedback>
            <Animated.View
              style={{
                opacity: opacityAnim,
                transform: [{ scale: scaleAnim }],
              }}
              className="w-full max-w-[360px] bg-white dark:bg-[#1B2126] border border-[#DCE2E7] dark:border-[#35424B] p-6 rounded-[16px] flex-col gap-4 shadow-lg"
            >
              <View className="flex-row items-center gap-3">
                <View className="w-9 h-9 rounded-full bg-[#EEF1F4] dark:bg-[#20282E] items-center justify-center shrink-0">
                  {renderIcon()}
                </View>
                <Text
                  numberOfLines={2}
                  className="font-body-semibold text-[18px] text-[#172027] dark:text-[#EDF1F4] flex-1"
                >
                  {title}
                </Text>
              </View>

              <Text className="font-body text-[14px] text-[#53616C] dark:text-[#B1BDC6] leading-relaxed">
                {description}
              </Text>

              {calloutText ? (
                <View
                  className={`p-3 rounded-[8px] border ${
                    calloutVariant === "info"
                      ? "bg-[#E3EFEC] dark:bg-[#213C37] border-[#91C8BE]/30"
                      : "bg-[#FCECEE] dark:bg-[#3D2024] border-[#A33D45]/30"
                  }`}
                >
                  <Text
                    className={`text-[13px] font-body-semibold text-center ${
                      calloutVariant === "info"
                        ? "text-[#244F49] dark:text-[#C4E8DF]"
                        : "text-[#A33D45] dark:text-[#F0ADB3]"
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
