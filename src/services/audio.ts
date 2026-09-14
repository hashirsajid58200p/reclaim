import { NativeBridge } from "./nativeBridge";

export const SoundService = {
  /**
   * Subtle mechanical key/detent click for steppers and presets.
   */
  click(): void {
    NativeBridge.playSound("click");
  },

  /**
   * Analog tactile lever toggle for switches and segmented controls.
   */
  toggle(): void {
    NativeBridge.playSound("toggle");
  },

  /**
   * Solid mechanical stamp / heavy tactile thud for commits, locks, and modal actions.
   */
  stamp(): void {
    NativeBridge.playSound("stamp");
  },
};
