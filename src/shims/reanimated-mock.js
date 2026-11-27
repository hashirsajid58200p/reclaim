module.exports = {
  default: {},
  useAnimatedStyle: () => ({}),
  makeMutable: (v) => ({ value: v }),
  withTiming: (v) => v,
  withRepeat: (v) => v,
  withSequence: (v) => v,
  Easing: { linear: (v) => v },
};
