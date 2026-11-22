import { Platform, Vibration } from "react-native";
import { NativeBridge } from "./nativeBridge";

export const HapticsService = {
  /**
   * Selection feedback for theme swatches and segmented controls.
   */
  selection(): void {
    NativeBridge.triggerHaptic("selection");
  },

  /**
   * Light mechanical click for subtle UI feedback (buttons, tab bar, presets, date carousel).
   */
  tick(): void {
    NativeBridge.triggerHaptic("tick");
  },

  /**
   * Medium tactile pulse for state toggles, mechanical switches, and stepper adjustments.
   */
  pulse(): void {
    NativeBridge.triggerHaptic("pulse");
  },

  /**
   * Heavy mechanical stamp thud for deliberate commitments ("LOCK IT IN", modal confirm).
   */
  stamp(): void {
    NativeBridge.triggerHaptic("stamp");
  },

  /**
   * Success confirmation waveform for ledger export and report saves.
   */
  success(): void {
    NativeBridge.triggerHaptic("success");
  },

  /**
   * High-priority double strike pattern when an application block overlay is enacted.
   */
  strike(): void {
    NativeBridge.triggerHaptic("strike");
  },

  /**
   * Dedicated perceptible test vibration for Settings screen verification.
   */
  test(): void {
    if (Platform.OS === "android") {
      NativeBridge.triggerHaptic("test");
      return;
    }
    try {
      Vibration.vibrate([0, 50, 60, 50]);
    } catch {
      // Ignore vibration errors on unsupported platforms
    }
  },
};

