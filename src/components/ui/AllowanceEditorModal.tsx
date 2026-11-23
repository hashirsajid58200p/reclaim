import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal as RNModal,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Minus, Plus, X } from "lucide-react-native";
import { useApp } from "../../context/AppContext";
import { getThemeSurfaces, resolveColorTheme } from "../../theme/tokens";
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
  const { tokens, colorTheme, effectiveTheme } = useApp();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const isDark = effectiveTheme === "dark";
  const surfaces = getThemeSurfaces(resolveColorTheme(colorTheme), isDark);
  const accentInk = isDark ? tokens.accent : tokens.accentInk;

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

  const bumpAnim = (anim: Animated.Value) => {
    anim.stopAnimation();
    if (reduceMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(1.08);
    Animated.spring(anim, {
      toValue: 1,
      friction: 6,
      tension: 190,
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

  const formattedLimit =
    hours > 0 && minutes === 0
      ? `${hours}h`
      : hours > 0
      ? `${hours}h ${minutes}m`
      : `${minutes}m`;

  const hasValidLimit = hours * 60 + minutes >= 1;
  const saveLabel = mode === "add" ? "Set limit" : "Save limit";
  const ctaText = hasValidLimit
    ? `${mode === "add" ? "Set" : "Save"} ${formattedLimit} limit`
    : saveLabel;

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
          backgroundColor: "rgba(0,0,0,0.55)",
        }}
      >
        <TouchableWithoutFeedback onPress={onClose} accessible={false}>
          <View style={{ flex: 1 }} />
        </TouchableWithoutFeedback>

        <View
          style={{
            width: "100%",
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 20),
            gap: 16,
          }}
        >
          {/* Sheet Grabber */}
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: surfaces.border,
              alignSelf: "center",
            }}
          />

          {/* Header: App Identity + Quiet Close */}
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
                gap: 12,
                flex: 1,
                paddingRight: 10,
              }}
            >
              <AppIcon iconUri={app?.iconUri} iconBase64={app?.iconBase64} size={38} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: surfaces.textPrimary,
                    fontFamily: "Inter-Bold",
                    fontSize: 17,
                    lineHeight: 22,
                    letterSpacing: -0.25,
                    includeFontPadding: false,
                  }}
                >
                  {app?.appName || ""}
                </Text>
                <Text
                  style={{
                    color: surfaces.textSecondary,
                    fontFamily: "Inter-Medium",
                    fontSize: 12.5,
                    lineHeight: 17,
                    marginTop: 2,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {mode === "add" ? "Daily limit" : "Edit daily limit"}
                  {" · "}
                  <Text style={{ color: accentInk, fontFamily: "Inter-SemiBold" }}>
                    {formattedLimit} / day
                  </Text>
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
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: surfaces.canvas,
              }}
            >
              <X size={16} color={surfaces.textSecondary} strokeWidth={2} />
            </SpringPressable>
          </View>

          {/* Unified Time Selector Card */}
          <View
            style={{
              borderRadius: 16,
              backgroundColor: surfaces.canvas,
              borderColor: surfaces.border,
              borderWidth: 1,
              padding: 14,
              gap: 14,
            }}
          >
            {/* Hours : Minutes Steppers */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              {/* Hours */}
              <View style={{ flex: 1, alignItems: "center" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                  }}
                >
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpAnim(hoursBumpAnim);
                      setHours((prev) => Math.max(0, prev - 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease hours"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Minus size={15} color={surfaces.textPrimary} strokeWidth={2.2} />
                  </SpringPressable>

                  <Animated.View
                    style={{
                      transform: [{ scale: hoursBumpAnim }],
                      minWidth: 42,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: surfaces.textPrimary,
                        fontFamily: "Inter-Bold",
                        fontSize: 28,
                        lineHeight: 34,
                        fontVariant: ["tabular-nums"],
                        textAlign: "center",
                        includeFontPadding: false,
                      }}
                    >
                      {String(hours).padStart(2, "0")}
                    </Text>
                  </Animated.View>

                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpAnim(hoursBumpAnim);
                      setHours((prev) => Math.min(23, prev + 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Increase hours"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Plus size={15} color={surfaces.textPrimary} strokeWidth={2.2} />
                  </SpringPressable>
                </View>

                <Text
                  style={{
                    color: surfaces.textTertiary,
                    fontFamily: "Inter-Medium",
                    fontSize: 11.5,
                    lineHeight: 15,
                    marginTop: 4,
                  }}
                >
                  hours
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: "Inter-Bold",
                  fontSize: 24,
                  lineHeight: 30,
                  color: surfaces.textTertiary,
                  marginBottom: 16,
                }}
              >
                :
              </Text>

              {/* Minutes */}
              <View style={{ flex: 1, alignItems: "center" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                  }}
                >
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpAnim(minutesBumpAnim);
                      setMinutes((prev) => Math.max(0, prev - 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease minutes"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Minus size={15} color={surfaces.textPrimary} strokeWidth={2.2} />
                  </SpringPressable>

                  <Animated.View
                    style={{
                      transform: [{ scale: minutesBumpAnim }],
                      minWidth: 42,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: surfaces.textPrimary,
                        fontFamily: "Inter-Bold",
                        fontSize: 28,
                        lineHeight: 34,
                        fontVariant: ["tabular-nums"],
                        textAlign: "center",
                        includeFontPadding: false,
                      }}
                    >
                      {String(minutes).padStart(2, "0")}
                    </Text>
                  </Animated.View>

                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    onPress={() => {
                      bumpAnim(minutesBumpAnim);
                      setMinutes((prev) => Math.min(59, prev + 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Increase minutes"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Plus size={15} color={surfaces.textPrimary} strokeWidth={2.2} />
                  </SpringPressable>
                </View>

                <Text
                  style={{
                    color: surfaces.textTertiary,
                    fontFamily: "Inter-Medium",
                    fontSize: 11.5,
                    lineHeight: 15,
                    marginTop: 4,
                  }}
                >
                  minutes
                </Text>
              </View>
            </View>

            {/* Hairline Divider */}
            <View style={{ height: 1, backgroundColor: surfaces.border }} />

            {/* Quick Duration Presets */}
            <View style={{ flexDirection: "row", gap: 6 }}>
              {PRESETS.map((preset) => {
                const isCurrent = hours === preset.h && minutes === preset.m;
                return (
                  <SpringPressable
                    key={preset.label}
                    haptic="tick"
                    scaleTo={0.94}
                    onPress={() => {
                      bumpAnim(hoursBumpAnim);
                      bumpAnim(minutesBumpAnim);
                      setHours(preset.h);
                      setMinutes(preset.m);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Preset ${preset.label}`}
                    accessibilityState={{ selected: isCurrent }}
                    style={{
                      flex: 1,
                      height: 34,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isCurrent ? tokens.accent : surfaces.border,
                      backgroundColor: isCurrent ? tokens.accent : surfaces.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: isCurrent ? tokens.onAccent : surfaces.textSecondary,
                        fontFamily: isCurrent ? "Inter-SemiBold" : "Inter-Medium",
                        fontSize: 12.5,
                        lineHeight: 16,
                        includeFontPadding: false,
                      }}
                    >
                      {preset.label}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          </View>

          {/* Active Days */}
          <SlidingSegmentedControl
            options={SCHEDULE_OPTIONS}
            value={scheduleType}
            onChange={setScheduleType}
            containerStyle={{
              backgroundColor: surfaces.canvas,
              borderColor: surfaces.border,
            }}
            activeColor={tokens.accent}
            activeTextColor={tokens.onAccent}
            inactiveTextColor={surfaces.textSecondary}
            height={38}
            borderRadius={10}
            fontSize={12.5}
          />

          {/* Primary Action & Optional Remove Link */}
          <View style={{ gap: 10 }}>
            <SpringPressable
              haptic="tick"
              scaleTo={0.98}
              onPress={handleSavePress}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={saveLabel}
              style={{
                height: 48,
                borderRadius: 14,
                backgroundColor: tokens.accent,
                opacity: saving ? 0.6 : 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: tokens.onAccent,
                  fontFamily: "Inter-SemiBold",
                  fontSize: 15,
                  lineHeight: 20,
                  includeFontPadding: false,
                }}
              >
                {ctaText}
              </Text>
            </SpringPressable>

            {mode === "edit" && onRemove ? (
              <SpringPressable
                haptic="stamp"
                scaleTo={0.96}
                onPress={onRemove}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Remove limit"
                style={{
                  alignSelf: "center",
                  paddingVertical: 4,
                  paddingHorizontal: 12,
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
                  Remove limit
                </Text>
              </SpringPressable>
            ) : null}
          </View>
        </View>
      </View>
    </RNModal>
  );
};
