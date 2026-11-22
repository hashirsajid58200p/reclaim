import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import { motion } from "../theme/tokens";
import { useReducedMotion } from "../utils/useReducedMotion";

interface AnimatedScreenProps {
  children: React.ReactNode;
}

export const AnimatedScreen: React.FC<AnimatedScreenProps> = ({ children }) => {
  const opacityAnim = useRef(new Animated.Value(0.9)).current;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      opacityAnim.setValue(1);
      return;
    }
    const animation = Animated.timing(opacityAnim, {
      toValue: 1,
      duration: motion.screenTransitionMs,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacityAnim, reduceMotion]);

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
