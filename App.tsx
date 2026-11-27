import "./global.css";
import React, { useEffect, useState } from "react";
import { View, StatusBar, BackHandler, LogBox } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

LogBox.ignoreLogs([
  "The app is running using the Legacy Architecture",
]);
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import * as SystemUI from "expo-system-ui";
import { AppProvider, useApp } from "./src/context/AppContext";
import { getThemeSurfaces } from "./src/theme/tokens";
import { HapticsService } from "./src/services/haptics";
import { WelcomeScreen } from "./src/screens/WelcomeScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { PermissionsScreen } from "./src/screens/PermissionsScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { AddAppScreen } from "./src/screens/AddAppScreen";
import { StatsScreen } from "./src/screens/StatsScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { AnimatedScreen } from "./src/components/navigation/AnimatedScreen";
import { BottomNavBar } from "./src/components/navigation/BottomNavBar";

SplashScreen.preventAutoHideAsync().catch(() => {});

const MainContent: React.FC = () => {
  const { currentScreen, previousScreen, setCurrentScreen, effectiveTheme, colorTheme, isInitialized, settings } = useApp();

  useEffect(() => {
    HapticsService.setEnabled(settings.hapticFeedback !== false);
  }, [settings.hapticFeedback]);

  useEffect(() => {
    const onBackPress = () => {
      if (currentScreen === "permissions") {
        if (previousScreen === "settings") {
          setCurrentScreen("settings");
          return true;
        }
        if (previousScreen === "home") {
          setCurrentScreen("home");
          return true;
        }
        setCurrentScreen("onboarding");
        return true;
      }
      if (currentScreen === "add_app" || currentScreen === "profile") {
        setCurrentScreen(previousScreen || "home");
        return true;
      }
      if (
        currentScreen !== "home" &&
        currentScreen !== "onboarding" &&
        currentScreen !== "welcome"
      ) {
        setCurrentScreen("home");
        return true;
      }
      return false;
    };

    const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => subscription.remove();
  }, [currentScreen, previousScreen, setCurrentScreen]);

  const isDark = effectiveTheme === "dark";
  const surfaces = getThemeSurfaces(colorTheme, isDark);
  const activeBackground = surfaces.canvas;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(activeBackground).catch(() => {});
  }, [activeBackground]);

  useEffect(() => {
    if (isInitialized) {
      // Dismiss splash immediately once state, theme, and initial screen are hydrated
      SplashScreen.hideAsync().catch(() => {});
      return;
    }

    // Fallback safety timeout to guarantee splash dismissal
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, [isInitialized]);

  const renderScreen = () => {
    switch (currentScreen) {
      case "welcome":
        return <WelcomeScreen />;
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
      case "profile":
        return <ProfileScreen />;
      default:
        return <HomeScreen />;
    }
  };

  const [visitedTabs, setVisitedTabs] = useState<{ home?: boolean; stats?: boolean; settings?: boolean }>({});

  useEffect(() => {
    if (!isInitialized) return;
    if (currentScreen === "home" || currentScreen === "stats" || currentScreen === "settings") {
      setVisitedTabs((prev) => (prev[currentScreen] ? prev : { ...prev, [currentScreen]: true }));
    }
  }, [isInitialized, currentScreen]);

  if (!isInitialized) {
    return (
      <View
        className="flex-1"
        style={{ backgroundColor: activeBackground }}
      >
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle={isDark ? "light-content" : "dark-content"}
        />
      </View>
    );
  }

  const showBottomNav =
    currentScreen === "home" || currentScreen === "stats" || currentScreen === "settings";

  return (
    <View className="flex-1" style={{ backgroundColor: activeBackground }}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle={isDark ? "light-content" : "dark-content"}
      />
      {(visitedTabs.home || currentScreen === "home") && (
        <View style={{ flex: 1, display: currentScreen === "home" ? "flex" : "none" }}>
          <HomeScreen />
        </View>
      )}
      {(visitedTabs.stats || currentScreen === "stats") && (
        <View style={{ flex: 1, display: currentScreen === "stats" ? "flex" : "none" }}>
          <StatsScreen />
        </View>
      )}
      {(visitedTabs.settings || currentScreen === "settings") && (
        <View style={{ flex: 1, display: currentScreen === "settings" ? "flex" : "none" }}>
          <SettingsScreen />
        </View>
      )}
      {!showBottomNav && (
        <AnimatedScreen key={currentScreen}>
          {renderScreen()}
        </AnimatedScreen>
      )}
      {showBottomNav && <BottomNavBar />}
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
