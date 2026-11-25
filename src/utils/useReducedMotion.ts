import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

let cachedReducedMotion = false;
let initialized = false;
let nativeSubscription: { remove?: () => void } | null = null;
const subscribers = new Set<(value: boolean) => void>();

const notifySubscribers = (nextValue: boolean) => {
  cachedReducedMotion = nextValue;
  subscribers.forEach((listener) => {
    listener(nextValue);
  });
};

const ensureReducedMotionSubscription = () => {
  if (initialized) return;
  initialized = true;

  if (typeof AccessibilityInfo?.isReduceMotionEnabled === "function") {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        notifySubscribers(Boolean(value));
      })
      .catch(() => {});
  }

  if (typeof AccessibilityInfo?.addEventListener === "function") {
    nativeSubscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      notifySubscribers(Boolean(value));
    });
  }
};

export const getReducedMotionSnapshot = (): boolean => cachedReducedMotion;

export const subscribeReducedMotion = (listener: (value: boolean) => void): (() => void) => {
  subscribers.add(listener);
  ensureReducedMotionSubscription();
  return () => {
    subscribers.delete(listener);
  };
};

export const resetReducedMotionForTest = (): void => {
  nativeSubscription?.remove?.();
  nativeSubscription = null;
  subscribers.clear();
  cachedReducedMotion = false;
  initialized = false;
};

export const useReducedMotion = () => {
  const [reduced, setReduced] = useState<boolean>(() => cachedReducedMotion);

  useEffect(() => {
    setReduced(cachedReducedMotion);
    return subscribeReducedMotion(setReduced);
  }, []);

  return reduced;
};
