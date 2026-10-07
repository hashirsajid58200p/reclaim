import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, AccessibilityInfo } from "react-native";
import { motion } from "../theme/tokens";

interface AnimatedScreenProps {
  children: React.ReactNode;
}

export const AnimatedScreen: React.FC<AnimatedScreenProps> = ({ children }) => {
  const opacityAnim = useRef(new Animated.Value(0.9)).current;
  const reduceMotionRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!isMounted) return;
        reduceMotionRef.current = enabled;
        if (enabled) {
          opacityAnim.setValue(1);
        } else {
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: motion.screenTransitionMs,
            useNativeDriver: true,
          }).start();
        }
      })
      .catch(() => {
        if (isMounted) {
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: motion.screenTransitionMs,
            useNativeDriver: true,
          }).start();
        }
      });

    return () => {
      isMounted = false;
    };
  }, [opacityAnim]);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: opacityAnim,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
