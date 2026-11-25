const nativewindBabel = require("nativewind/babel");

// Strip react-native-worklets/plugin injected by react-native-css-interop so fresh npm ci builds
// bundle cleanly without react-native-worklets or react-native-reanimated installed.
function nativewindWithoutWorklets(api, options) {
  const preset = nativewindBabel(api, options);
  return {
    ...preset,
    plugins: (preset.plugins || []).filter((plugin) => {
      const name = Array.isArray(plugin) ? plugin[0] : plugin;
      return name !== "react-native-worklets/plugin";
    }),
  };
}

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind", worklets: false, reanimated: false }],
      [nativewindWithoutWorklets, { inline: true }],
    ],
    plugins: [],
  };
};
