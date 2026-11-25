import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { useReducedMotion } from "../../hooks/useReducedMotion";

interface AnimatedScreenProps {
  children: React.ReactNode;
}

export const AnimatedScreen: React.FC<AnimatedScreenProps> = ({ children }) => {
  const opacityAnim = useRef(new Animated.Value(0.88)).current;
  const translateYAnim = useRef(new Animated.Value(4)).current;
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

    opacityAnim.setValue(0.88);
    translateYAnim.setValue(4);

    const animation = Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateYAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    animation.start(({ finished }) => {
      if (!finished) {
        opacityAnim.setValue(1);
        translateYAnim.setValue(0);
      }
    });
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
