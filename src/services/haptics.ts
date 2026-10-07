import { NativeBridge } from "./nativeBridge";

export const HapticsService = {
  /**
   * Selection feedback for theme swatches and segmented controls.
   */
  selection(): void {
    NativeBridge.triggerHaptic("tick");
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
};

