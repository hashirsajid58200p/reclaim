import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal as RNModal,
  ScrollView,
  Text,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MinusIcon, PlusIcon, TrashIcon, XIcon } from "phosphor-react-native";
import { useApp } from "../../context/AppContext";
import { isScheduleActiveToday } from "../../services/storage";
import { getThemeSurfaces, resolveColorTheme } from "../../theme/tokens";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { AppIcon } from "../ui/AppIcon";
import { FlushSegmentedGroup, SlidingSegmentedControl, SpringPressable } from "../ui/AnimatedPrimitives";

export type AllowanceScheduleType = "everyday" | "weekdays" | "weekends";

export interface AllowanceEditorApp {
  packageName: string;
  appName: string;
  iconUri?: string;
  iconBase64?: string;
  usedTodayMs?: number;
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
  const { width: windowWidth } = useWindowDimensions();
  const compactStepper = windowWidth < 395;
  const stepperBtnSize = compactStepper ? 34 : 38;
  const stepperInnerGap = compactStepper ? 6 : 10;
  const stepperDigitMinWidth = compactStepper ? 36 : 44;
  const stepperDigitFontSize = compactStepper ? 26 : 30;
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const isDark = effectiveTheme === "dark";
  const surfaces = getThemeSurfaces(resolveColorTheme(colorTheme), isDark);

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
  const canDecHours = !saving && hours > 0;
  const canIncHours = !saving && hours < 23;
  const canDecMinutes = !saving && minutes > 0;
  const canIncMinutes = !saving && minutes < 59;
  const saveLabel = mode === "add" ? "Set limit" : "Save limit";
  const ctaText = hasValidLimit
    ? `${mode === "add" ? "Set" : "Save"} ${formattedLimit} limit`
    : saveLabel;

  return (
    <RNModal
      visible={visible && Boolean(app)}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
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
            maxWidth: 520,
            maxHeight: "88%",
            alignSelf: "center",
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingHorizontal: compactStepper ? 16 : 20,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 20),
            gap: 14,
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

          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ gap: 16 }}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >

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
              <AppIcon iconUri={app?.iconUri} iconBase64={app?.iconBase64} size={40} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: surfaces.textPrimary,
                    fontFamily: "Inter-SemiBold",
                    fontSize: 17,
                    lineHeight: 22,
                    letterSpacing: -0.2,
                    includeFontPadding: false,
                  }}
                >
                  {app?.appName || ""}
                </Text>
                <Text
                  style={{
                    color: surfaces.textSecondary,
                    fontFamily: "Inter-Regular",
                    fontSize: 12.5,
                    lineHeight: 17,
                    marginTop: 2,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {mode === "add" ? "Set daily time limit" : "Adjust daily time limit"}
                </Text>
              </View>
            </View>

            <SpringPressable
              haptic="tick"
              scaleTo={0.9}
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close limit editor"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: surfaces.canvas,
              }}
            >
              <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
            </SpringPressable>
          </View>

          {/* Clean Time Dial Container (calm canvas step, no extra divider chrome) */}
          <View
            style={{
              borderRadius: 16,
              backgroundColor: surfaces.canvas,
              borderColor: surfaces.border,
              borderWidth: 1,
              paddingVertical: 16,
              paddingHorizontal: 14,
            }}
          >
            {/* Hours : Minutes Steppers */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "center",
                gap: compactStepper ? 4 : 8,
              }}
            >
              {/* Hours */}
              <View style={{ flex: 1, alignItems: "center" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: stepperInnerGap,
                  }}
                >
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    disabled={!canDecHours}
                    hitSlop={6}
                    onPress={() => {
                      if (!canDecHours) return;
                      bumpAnim(hoursBumpAnim);
                      setHours((prev) => Math.max(0, prev - 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease hours"
                    accessibilityState={{ disabled: !canDecHours }}
                    style={{
                      width: stepperBtnSize,
                      height: stepperBtnSize,
                      borderRadius: 10,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: canDecHours ? 1 : 0.35,
                    }}
                  >
                    <MinusIcon size={compactStepper ? 13 : 15} color={surfaces.textPrimary} weight="bold" />
                  </SpringPressable>

                  <Animated.View
                    style={{
                      transform: [{ scale: hoursBumpAnim }],
                      minWidth: stepperDigitMinWidth,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={{
                        color: surfaces.textPrimary,
                        fontFamily: "Inter-SemiBold",
                        fontSize: stepperDigitFontSize,
                        lineHeight: stepperDigitFontSize + 6,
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
                    disabled={!canIncHours}
                    hitSlop={6}
                    onPress={() => {
                      if (!canIncHours) return;
                      bumpAnim(hoursBumpAnim);
                      setHours((prev) => Math.min(23, prev + 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Increase hours"
                    accessibilityState={{ disabled: !canIncHours }}
                    style={{
                      width: stepperBtnSize,
                      height: stepperBtnSize,
                      borderRadius: 10,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: canIncHours ? 1 : 0.35,
                    }}
                  >
                    <PlusIcon size={compactStepper ? 13 : 15} color={surfaces.textPrimary} weight="bold" />
                  </SpringPressable>
                </View>

                <Text
                  style={{
                    color: surfaces.textSecondary,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    marginTop: 6,
                  }}
                >
                  Hours
                </Text>
              </View>

              <View
                style={{
                  width: compactStepper ? 14 : 18,
                  height: stepperBtnSize,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: compactStepper ? 22 : 24,
                    lineHeight: stepperBtnSize,
                    color: surfaces.textTertiary,
                    textAlign: "center",
                    includeFontPadding: false,
                  }}
                >
                  :
                </Text>
              </View>

              {/* Minutes */}
              <View style={{ flex: 1, alignItems: "center" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: stepperInnerGap,
                  }}
                >
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.9}
                    disabled={!canDecMinutes}
                    hitSlop={6}
                    onPress={() => {
                      if (!canDecMinutes) return;
                      bumpAnim(minutesBumpAnim);
                      setMinutes((prev) => Math.max(0, prev - 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease minutes"
                    accessibilityState={{ disabled: !canDecMinutes }}
                    style={{
                      width: stepperBtnSize,
                      height: stepperBtnSize,
                      borderRadius: 10,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: canDecMinutes ? 1 : 0.35,
                    }}
                  >
                    <MinusIcon size={compactStepper ? 13 : 15} color={surfaces.textPrimary} weight="bold" />
                  </SpringPressable>

                  <Animated.View
                    style={{
                      transform: [{ scale: minutesBumpAnim }],
                      minWidth: stepperDigitMinWidth,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={{
                        color: surfaces.textPrimary,
                        fontFamily: "Inter-SemiBold",
                        fontSize: stepperDigitFontSize,
                        lineHeight: stepperDigitFontSize + 6,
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
                    disabled={!canIncMinutes}
                    hitSlop={6}
                    onPress={() => {
                      if (!canIncMinutes) return;
                      bumpAnim(minutesBumpAnim);
                      setMinutes((prev) => Math.min(59, prev + 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Increase minutes"
                    accessibilityState={{ disabled: !canIncMinutes }}
                    style={{
                      width: stepperBtnSize,
                      height: stepperBtnSize,
                      borderRadius: 10,
                      backgroundColor: surfaces.surface,
                      borderWidth: 1,
                      borderColor: surfaces.border,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: canIncMinutes ? 1 : 0.35,
                    }}
                  >
                    <PlusIcon size={compactStepper ? 13 : 15} color={surfaces.textPrimary} weight="bold" />
                  </SpringPressable>
                </View>

                <Text
                  style={{
                    color: surfaces.textSecondary,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    marginTop: 6,
                  }}
                >
                  Minutes
                </Text>
              </View>
            </View>
          </View>

          {/* Quick Duration Presets (quiet standalone row on sheet surface) */}
          <FlushSegmentedGroup
            options={PRESETS.map((preset) => ({
              label: preset.label,
              value: preset.label,
              accessibilityLabel: `Preset ${preset.label}`,
            }))}
            value={PRESETS.find((p) => hours === p.h && minutes === p.m)?.label ?? null}
            onChange={(label) => {
              const matched = PRESETS.find((p) => p.label === label);
              if (!matched) return;
              bumpAnim(hoursBumpAnim);
              bumpAnim(minutesBumpAnim);
              setHours(matched.h);
              setMinutes(matched.m);
            }}
            accessibilityRole="radiogroup"
            itemAccessibilityRole="button"
            height={36}
            borderRadius={10}
            borderColor={surfaces.border}
            activeBackgroundColor={tokens.accent}
            inactiveBackgroundColor={surfaces.canvas}
            activeTextColor={tokens.onAccent}
            inactiveTextColor={surfaces.textSecondary}
            fontSize={12.5}
            haptic="tick"
          />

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

          {/* Primary Action & Optional Remove Button */}
          <View style={{ gap: 10 }}>
            {!hasValidLimit ? (
              <Text
                style={{
                  color: surfaces.textSecondary,
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  textAlign: "center",
                }}
              >
                Select at least 1 minute
              </Text>
            ) : (isScheduleActiveToday(scheduleType) && (app?.usedTodayMs || 0) >= (hours * 60 + minutes) * 60_000) ? (
              <Text
                style={{
                  color: tokens.warning,
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  textAlign: "center",
                }}
              >
                Today's usage already exceeds this limit — saving locks this app until 12:00 AM.
              </Text>
            ) : null}

            <SpringPressable
              haptic="tick"
              scaleTo={0.98}
              onPress={handleSavePress}
              disabled={saving || !hasValidLimit}
              accessibilityRole="button"
              accessibilityLabel={saveLabel}
              accessibilityState={{ disabled: saving || !hasValidLimit, busy: saving }}
              style={{
                minHeight: 48,
                paddingVertical: 12,
                paddingHorizontal: 16,
                borderRadius: 14,
                backgroundColor: tokens.accent,
                opacity: saving || !hasValidLimit ? 0.45 : 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {saving ? (
                <ActivityIndicator size="small" color={tokens.onAccent} />
              ) : (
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
              )}
            </SpringPressable>

            {mode === "edit" && onRemove ? (
              <SpringPressable
                haptic="stamp"
                scaleTo={0.98}
                onPress={onRemove}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Remove limit"
                style={{
                  width: "100%",
                  minHeight: 44,
                  borderRadius: 14,
                  backgroundColor: isDark ? "#C4313E" : tokens.danger,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  gap: 6,
                }}
              >
                <TrashIcon size={15} color="#FFFFFF" weight="bold" />
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                  }}
                >
                  Remove limit
                </Text>
              </SpringPressable>
            ) : null}
          </View>
          </ScrollView>
        </View>
      </View>
    </RNModal>
  );
};
