/** @type {import('tailwindcss').Config} */
module.exports = {
  // Update this to include the paths to all of component and screen files
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  plugins: [],
};
