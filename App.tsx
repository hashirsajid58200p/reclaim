import "./global.css";
import React, { useEffect } from "react";
import { View, StatusBar, BackHandler, LogBox } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

LogBox.ignoreLogs([
  "The app is running using the Legacy Architecture",
]);
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import * as SystemUI from "expo-system-ui";
import { AppProvider, useApp } from "./src/context/AppContext";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { PermissionsScreen } from "./src/screens/PermissionsScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { AddAppScreen } from "./src/screens/AddAppScreen";
import { StatsScreen } from "./src/screens/StatsScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { AnimatedScreen } from "./src/components/AnimatedScreen";

SplashScreen.preventAutoHideAsync().catch(() => {});

const MainContent: React.FC = () => {
  const { currentScreen, setCurrentScreen, effectiveTheme, isInitialized } = useApp();

  useEffect(() => {
    const onBackPress = () => {
      if (currentScreen !== "home" && currentScreen !== "onboarding") {
        setCurrentScreen("home");
        return true;
      }
      return false;
    };

    const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => subscription.remove();
  }, [currentScreen, setCurrentScreen]);

  const isDark = effectiveTheme === "dark";

  useEffect(() => {
    const canvasColor = isDark ? "#000000" : "#F7F7F3";
    SystemUI.setBackgroundColorAsync(canvasColor).catch(() => {});
  }, [isDark]);

  useEffect(() => {
    if (isInitialized) {
      // Dismiss splash only once state, theme, and initial screen are fully hydrated
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isInitialized]);

  // Fallback safety timeout to guarantee splash dismissal
  useEffect(() => {
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const renderScreen = () => {
    switch (currentScreen) {
      case "onboarding":
        return <OnboardingScreen />;
      case "permissions":
        return <PermissionsScreen />;
      case "home":
        return <HomeScreen />;
      case "add_app":
        return <AddAppScreen />;
      case "stats":
        return <StatsScreen />;
      case "settings":
        return <SettingsScreen />;
      default:
        return <HomeScreen />;
    }
  };

  if (!isInitialized) {
    return (
      <View
        className="flex-1 bg-[#F7F7F3] dark:bg-[#000000]"
        style={{ backgroundColor: isDark ? "#000000" : "#F7F7F3" }}
      />
    );
  }

  return (
    <View className="flex-1 bg-[#F7F7F3] dark:bg-[#000000]">
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle={isDark ? "light-content" : "dark-content"}
      />
      <AnimatedScreen key={currentScreen}>
        {renderScreen()}
      </AnimatedScreen>
    </View>
  );
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    "Inter-Regular": require("./assets/fonts/Inter-Regular.otf"),
    "Inter-Medium": require("./assets/fonts/Inter-Medium.otf"),
    "Inter-SemiBold": require("./assets/fonts/Inter-SemiBold.otf"),
    "Inter-Bold": require("./assets/fonts/Inter-Bold.otf"),
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <MainContent />
      </AppProvider>
    </SafeAreaProvider>
  );
}
