import { NativeBridge } from "./nativeBridge";

let hapticsEnabled = true;

const triggerNative = (
  type: "tick" | "pulse" | "stamp" | "strike" | "heavy" | "success" | "test" | "selection"
): void => {
  if (!hapticsEnabled) return;
  try {
    NativeBridge.triggerHaptic(type);
  } catch {
    // Ignore haptic bridge errors on unsupported environments
  }
};

export const HapticsService = {
  /**
   * Synchronize JS-side haptic preference guard.
   * NativeBridge.triggerHaptic also checks ReclaimPrefs["haptic_feedback_enabled"].
   */
  setEnabled(enabled: boolean): void {
    hapticsEnabled = enabled;
  },

  /**
   * Selection feedback for theme swatches and segmented controls.
   */
  selection(): void {
    triggerNative("selection");
  },

  /**
   * Light mechanical click for subtle UI feedback (buttons, tab bar, presets, date carousel).
   */
  tick(): void {
    triggerNative("tick");
  },

  /**
   * Medium tactile pulse for state toggles, mechanical switches, and stepper adjustments.
   */
  pulse(): void {
    triggerNative("pulse");
  },

  /**
   * Heavy mechanical stamp thud for deliberate commitments ("LOCK IT IN", modal confirm).
   */
  stamp(): void {
    triggerNative("stamp");
  },
};

