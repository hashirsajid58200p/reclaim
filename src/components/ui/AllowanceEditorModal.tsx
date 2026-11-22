import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal as RNModal,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { useApp } from "../../context/AppContext";
import { useReducedMotion } from "../../utils/useReducedMotion";
import { AppIcon } from "./AppIcon";
import { SlidingSegmentedControl, SpringPressable } from "./AnimatedPrimitives";

export type AllowanceScheduleType = "everyday" | "weekdays" | "weekends";

export interface AllowanceEditorApp {
  packageName: string;
  appName: string;
  iconUri?: string;
  iconBase64?: string;
}

export interface AllowanceEditorModalProps {
  visible: boolean;
  mode: "add" | "edit";
  app: AllowanceEditorApp | null;
  initialHours: number;
  initialMinutes: number;
  initialScheduleType?: AllowanceScheduleType;
  onSave: (hours: number, minutes: number, scheduleType: AllowanceScheduleType) => void | Promise<void>;
  onClose: () => void;
  onRemove?: () => void;
}

const PRESETS = [
  { label: "5m", h: 0, m: 5 },
  { label: "15m", h: 0, m: 15 },
  { label: "30m", h: 0, m: 30 },
  { label: "1h", h: 1, m: 0 },
  { label: "2h", h: 2, m: 0 },
] as const;

const SCHEDULE_OPTIONS: Array<{ label: string; value: AllowanceScheduleType }> = [
  { label: "Everyday", value: "everyday" },
  { label: "Weekdays", value: "weekdays" },
  { label: "Weekends", value: "weekends" },
];

export const AllowanceEditorModal: React.FC<AllowanceEditorModalProps> = ({
  visible,
  mode,
  app,
  initialHours,
  initialMinutes,
  initialScheduleType = "everyday",
  onSave,
  onClose,
  onRemove,
}) => {
  const { tokens } = useApp();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const [hours, setHours] = useState(initialHours);
  const [minutes, setMinutes] = useState(initialMinutes);
  const [scheduleType, setScheduleType] = useState<AllowanceScheduleType>(initialScheduleType);
  const [saving, setSaving] = useState(false);

  const isMountedRef = useRef(true);
  const hoursBumpAnim = useRef(new Animated.Value(1)).current;
  const minutesBumpAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      hoursBumpAnim.stopAnimation();
      minutesBumpAnim.stopAnimation();
    };
  }, [hoursBumpAnim, minutesBumpAnim]);

  useEffect(() => {
    if (visible) {
      setHours(Math.max(0, Math.min(23, initialHours)));
      setMinutes(Math.max(0, Math.min(59, initialMinutes)));
      setScheduleType(initialScheduleType);
      setSaving(false);
    }
  }, [visible, app?.packageName, initialHours, initialMinutes, initialScheduleType]);

  const bumpHours = () => {
    hoursBumpAnim.stopAnimation();
    if (reduceMotion) {
      hoursBumpAnim.setValue(1);
      return;
    }
    hoursBumpAnim.setValue(1.1);
    Animated.spring(hoursBumpAnim, {
      toValue: 1,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  const bumpMinutes = () => {
    minutesBumpAnim.stopAnimation();
    if (reduceMotion) {
      minutesBumpAnim.setValue(1);
      return;
    }
    minutesBumpAnim.setValue(1.1);
    Animated.spring(minutesBumpAnim, {
      toValue: 1,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  const handleSavePress = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await Promise.resolve(onSave(hours, minutes, scheduleType));
    } finally {
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  const summaryLabel =
    hours > 0 && minutes === 0
      ? `${hours}h / day`
      : hours > 0
      ? `${hours}h ${minutes}m / day`
      : `${minutes}m / day`;

  const saveLabel = mode === "add" ? "Set limit" : "Save limit";

  return (
    <RNModal
      visible={visible && Boolean(app)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "rgba(0,0,0,0.6)",
        }}
      >
        <TouchableWithoutFeedback onPress={onClose} accessible={false}>
          <View style={{ flex: 1 }} />
        </TouchableWithoutFeedback>

        <View
          style={{
            width: "100%",
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderTopLeftRadius: 14,
            borderTopRightRadius: 14,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 18),
            gap: 12,
          }}
        >
          {/* Drag Handle */}
          <View
            style={{
              width: 32,
              height: 3.5,
              borderRadius: 2,
              backgroundColor: tokens.borderSubtle,
              alignSelf: "center",
            }}
          />

          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                flex: 1,
                paddingRight: 8,
              }}
            >
              <AppIcon iconUri={app?.iconUri} iconBase64={app?.iconBase64} size={28} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: tokens.textPrimary,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 16,
                    lineHeight: 22,
                  }}
                >
                  {app?.appName || ""}
                </Text>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 16,
                  }}
                >
                  Set daily allowance
                </Text>
              </View>
            </View>

            <SpringPressable
              haptic="tick"
              scaleTo={0.9}
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close allowance editor"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "transparent",
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
              }}
            >
              <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
            </SpringPressable>
          </View>

          {/* Summary Readout */}
          <View
            style={{
              backgroundColor: tokens.accentContainer,
              borderRadius: 8,
              paddingVertical: 8,
              paddingHorizontal: 12,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: tokens.onAccentContainer,
                fontFamily: "Inter-SemiBold",
                fontSize: 20,
                lineHeight: 26,
                fontVariant: ["tabular-nums"],
              }}
            >
              {summaryLabel}
            </Text>
          </View>

          {/* Presets */}
          <View style={{ gap: 6 }}>
            <Text
              style={{
                color: tokens.textSecondary,
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 16,
              }}
            >
              Presets
            </Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {PRESETS.map((preset) => {
                const isCurrent = hours === preset.h && minutes === preset.m;
                return (
                  <SpringPressable
                    key={preset.label}
                    haptic="tick"
                    scaleTo={0.94}
                    onPress={() => {
                      bumpHours();
                      bumpMinutes();
                      setHours(preset.h);
                      setMinutes(preset.m);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Preset ${preset.label}`}
                    accessibilityState={{ selected: isCurrent }}
                    style={{
                      flex: 1,
                      minHeight: 32,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: isCurrent ? tokens.accent : tokens.borderSubtle,
                      backgroundColor: isCurrent ? tokens.accent : tokens.background,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: isCurrent ? tokens.onAccent : tokens.textPrimary,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12,
                        lineHeight: 16,
                      }}
                    >
                      {preset.label}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          </View>

          {/* Time Steppers */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              padding: 10,
              borderRadius: 8,
              backgroundColor: tokens.background,
              borderColor: tokens.borderSubtle,
              borderWidth: 1,
            }}
          >
            {/* Hours */}
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Medium",
                  fontSize: 10.5,
                  lineHeight: 14,
                  marginBottom: 4,
                }}
              >
                Hours
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  width: "100%",
                }}
              >
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  onPress={() => {
                    bumpHours();
                    setHours((prev) => Math.max(0, prev - 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease hours"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: tokens.surface,
                    borderWidth: 1,
                    borderColor: tokens.borderSubtle,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 16,
                      lineHeight: 22,
                      color: tokens.textPrimary,
                    }}
                  >
                    {"−"}
                  </Text>
                </SpringPressable>
                <Animated.View
                  style={{
                    transform: [{ scale: hoursBumpAnim }],
                    width: 32,
                    height: 36,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: tokens.textPrimary,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 16,
                      lineHeight: 22,
                      fontVariant: ["tabular-nums"],
                      textAlign: "center",
                    }}
                  >
                    {hours}
                  </Text>
                </Animated.View>
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  onPress={() => {
                    bumpHours();
                    setHours((prev) => Math.min(23, prev + 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase hours"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: tokens.surface,
                    borderWidth: 1,
                    borderColor: tokens.borderSubtle,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 16,
                      lineHeight: 22,
                      color: tokens.textPrimary,
                    }}
                  >
                    +
                  </Text>
                </SpringPressable>
              </View>
            </View>

            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 16,
                lineHeight: 22,
                color: tokens.textSecondary,
                marginTop: 14,
              }}
            >
              :
            </Text>

            {/* Minutes */}
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text
                style={{
                  color: tokens.textSecondary,
                  fontFamily: "Inter-Medium",
                  fontSize: 10.5,
                  lineHeight: 14,
                  marginBottom: 4,
                }}
              >
                Minutes
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  width: "100%",
                }}
              >
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  onPress={() => {
                    bumpMinutes();
                    setMinutes((prev) => Math.max(0, prev - 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease minutes"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: tokens.surface,
                    borderWidth: 1,
                    borderColor: tokens.borderSubtle,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 16,
                      lineHeight: 22,
                      color: tokens.textPrimary,
                    }}
                  >
                    {"−"}
                  </Text>
                </SpringPressable>
                <Animated.View
                  style={{
                    transform: [{ scale: minutesBumpAnim }],
                    width: 32,
                    height: 36,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: tokens.textPrimary,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 16,
                      lineHeight: 22,
                      fontVariant: ["tabular-nums"],
                      textAlign: "center",
                    }}
                  >
                    {String(minutes).padStart(2, "0")}
                  </Text>
                </Animated.View>
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  onPress={() => {
                    bumpMinutes();
                    setMinutes((prev) => Math.min(59, prev + 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase minutes"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: tokens.surface,
                    borderWidth: 1,
                    borderColor: tokens.borderSubtle,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 16,
                      lineHeight: 22,
                      color: tokens.textPrimary,
                    }}
                  >
                    +
                  </Text>
                </SpringPressable>
              </View>
            </View>
          </View>

          {/* Schedule Selector */}
          <View style={{ gap: 6 }}>
            <Text
              style={{
                color: tokens.textSecondary,
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 16,
              }}
            >
              Active days
            </Text>
            <SlidingSegmentedControl
              options={SCHEDULE_OPTIONS}
              value={scheduleType}
              onChange={setScheduleType}
              activeColor={tokens.accent}
              activeTextColor={tokens.onAccent}
              inactiveTextColor={tokens.textSecondary}
              height={34}
              borderRadius={8}
            />
          </View>

          {/* Footer Actions */}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, paddingTop: 4 }}>
            {mode === "edit" && onRemove ? (
              <SpringPressable
                haptic="stamp"
                scaleTo={0.96}
                onPress={onRemove}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Remove limit"
                style={{
                  height: 38,
                  borderRadius: 8,
                  backgroundColor: tokens.dangerContainer,
                  borderColor: tokens.danger,
                  borderWidth: 1,
                  paddingHorizontal: 14,
                  marginRight: "auto",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: tokens.danger,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13,
                    lineHeight: 18,
                  }}
                >
                  Remove
                </Text>
              </SpringPressable>
            ) : null}

            <SpringPressable
              haptic="tick"
              scaleTo={0.96}
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={{
                height: 38,
                borderRadius: 8,
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                paddingHorizontal: 16,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: tokens.textPrimary,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13,
                  lineHeight: 18,
                }}
              >
                Cancel
              </Text>
            </SpringPressable>

            <SpringPressable
              haptic="tick"
              scaleTo={0.97}
              onPress={handleSavePress}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={saveLabel}
              style={{
                height: 38,
                borderRadius: 8,
                backgroundColor: tokens.accent,
                paddingHorizontal: 18,
                opacity: saving ? 0.6 : 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: tokens.onAccent,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13,
                  lineHeight: 18,
                }}
              >
                {saveLabel}
              </Text>
            </SpringPressable>
          </View>
        </View>
      </View>
    </RNModal>
  );
};
