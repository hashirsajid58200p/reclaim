import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import { useReducedMotion } from "../utils/useReducedMotion";

interface AnimatedScreenProps {
  children: React.ReactNode;
}

export const AnimatedScreen: React.FC<AnimatedScreenProps> = ({ children }) => {
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(8)).current;
  const reduceMotion = useReducedMotion();
  const hasPlayedRef = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      opacityAnim.setValue(1);
      translateYAnim.setValue(0);
      return;
    }

    if (hasPlayedRef.current) return;
    hasPlayedRef.current = true;

    opacityAnim.setValue(0);
    translateYAnim.setValue(8);

    const animation = Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.spring(translateYAnim, {
        toValue: 0,
        tension: 260,
        friction: 24,
        useNativeDriver: true,
      }),
    ]);

    animation.start();
    return () => animation.stop();
  }, [opacityAnim, translateYAnim, reduceMotion]);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: opacityAnim,
          transform: [{ translateY: translateYAnim }],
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
