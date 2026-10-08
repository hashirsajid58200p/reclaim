import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useColorScheme as useRNColorScheme, Appearance, AppState, NativeEventEmitter, Platform } from "react-native";
import { useColorScheme as useNativeWindColorScheme } from "nativewind";
import { TrackedApp, Settings, WeeklyStats, DowntimeConfig, FocusSessionState, DailyMotivationState, ColorTheme, AppearanceMode } from "../types";
import { ThemeColors, getThemeTokens, resolveColorTheme } from "../theme/tokens";
import {
  StorageService,
  getTodayDateString,
  isScheduleActiveToday,
  getEffectiveDailyLimitMs,
  FocusStreakRecord,
} from "../services/storage";
import { NativeBridge, NativePermissionsStatus } from "../services/nativeBridge";
import { evaluateDailyBehavior } from "../services/motivationEngine";
import {
  calculateFocusStreak,
  updateDurableStreakRecord,
  checkNewStreakMilestone,
} from "../utils/streak";

type ScreenType =
  | "onboarding"
  | "permissions"
  | "home"
  | "add_app"
  | "stats"
  | "settings";

export interface DeviceAppUsage {
  packageName: string;
  appName: string;
  usedMs: number;
  openCount?: number;
  iconBase64?: string;
  iconUri?: string;
}

interface AppContextType {
  currentScreen: ScreenType;
  setCurrentScreen: (screen: ScreenType) => void;
  trackedApps: TrackedApp[];
  settings: Settings;
  permissions: NativePermissionsStatus;
  refreshPermissions: () => Promise<boolean>;
  updateThemeMode: (mode: "system" | "light" | "dark") => Promise<void>;
  colorTheme: ColorTheme;
  updateColorTheme: (theme: ColorTheme) => Promise<void>;
  tokens: ThemeColors;
  logoVersion: "light" | "dark";
  appLogo: any;
  masterLogo: any;
  foregroundLogo: any;
  updateAutoCleanSetting: (enabled: boolean) => Promise<void>;
  updateNotificationSetting: (
    key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications" | "statusBarNotification",
    enabled: boolean
  ) => Promise<void>;
  updateHapticSetting: (enabled: boolean) => Promise<void>;
  updateDowntimeSetting: (downtime: DowntimeConfig) => Promise<void>;
  updateAppAllowance: (
    packageName: string,
    newDailyLimitMs: number,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ) => Promise<{ success: boolean; error?: string }>;
  addTrackedApp: (
    packageName: string,
    appName: string,
    dailyLimitMs: number,
    category?: string,
    iconName?: string,
    iconBase64?: string,
    iconUri?: string,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ) => Promise<{ success: boolean; error?: string }>;
  unlockTrackedApp: (packageName: string) => Promise<{ success: boolean; error?: string }>;
  removeTrackedApp: (packageName: string) => Promise<{ success: boolean; error?: string }>;
  colorScheme: "light" | "dark";
  effectiveTheme: "light" | "dark";
  refreshData: () => Promise<void>;
  todayDeviceUsage: DeviceAppUsage[];
  todayTotalUsageMs: number;
  weeklyUsageStats: WeeklyStats[];
  refreshUsageStats: () => Promise<void>;
  isInitialized: boolean;
  focusSession: FocusSessionState;
  startFocusSession: (durationMinutes: number) => Promise<void>;
  refreshFocusSession: () => Promise<void>;
  updateCategoryLimit: (category: string, limitMs: number) => Promise<void>;
  dailyMotivation: DailyMotivationState | null;
  activeStreak: number;
  bankingExclusions: string[];
  setBankingExclusions: (exclusions: string[]) => Promise<void>;
  toggleBankingExclusion: (packageName: string) => Promise<void>;
  isEnforcementPaused: boolean;
  pauseEnforcement: () => Promise<void>;
  resumeEnforcement: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setColorScheme } = useNativeWindColorScheme();
  const setColorSchemeRef = useRef(setColorScheme);
  setColorSchemeRef.current = setColorScheme;
  const rnColorScheme = useRNColorScheme();

  // ── State declarations ───────────────────────────────────────────────────────
  const [sysScheme, setSysScheme] = useState<"light" | "dark">(
    rnColorScheme === "dark" ? "dark" : Appearance.getColorScheme() === "dark" ? "dark" : "light"
  );
  const [currentScreen, setCurrentScreen] = useState<ScreenType>("home");
  const [trackedApps, setTrackedApps] = useState<TrackedApp[]>([]);
  const [settings, setSettings] = useState<Settings>({ themeMode: "system", logoVersion: "light", autoCleanUninstalled: true, hapticFeedback: true });
  const [permissions, setPermissions] = useState<NativePermissionsStatus>({
    usageStats: false,
    overlay: false,
    accessibility: false,
    deviceAdmin: false,
    notifications: false,
    batteryOptimization: false,
  });
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  // Synchronized real device screen time state (consumed by HomeScreen & StatsScreen)
  const [todayDeviceUsage, setTodayDeviceUsage] = useState<DeviceAppUsage[]>([]);
  const [todayTotalUsageMs, setTodayTotalUsageMs] = useState<number>(0);
  const [weeklyUsageStats, setWeeklyUsageStats] = useState<WeeklyStats[]>([]);
  const [focusSession, setFocusSession] = useState<FocusSessionState>({
    active: false,
    endTimestamp: 0,
    durationMinutes: 25,
  });
  const [dailyMotivation, setDailyMotivation] = useState<DailyMotivationState | null>(null);
  const [streakRecord, setStreakRecord] = useState<FocusStreakRecord | null>(null);
  const [bankingExclusions, setBankingExclusionsState] = useState<string[]>([]);
  const [isEnforcementPaused, setIsEnforcementPaused] = useState<boolean>(false);

  // Serialized update lock / mutex for async state updates (Finding 40)
  const mutationLockRef = useRef<Promise<any>>(Promise.resolve());
  const withMutationLock = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = mutationLockRef.current.then(fn, fn);
    mutationLockRef.current = next.catch(() => {});
    return next;
  }, []);

  // ── Compute effective theme and auto-inverted logo ──────────────────────────
  // Rule: Dark theme uses Light logo, Light theme uses Dark logo for maximum contrast
  const effectiveTheme: "light" | "dark" =
    settings.themeMode === "system" ? sysScheme : settings.themeMode;

  const colorTheme: ColorTheme = resolveColorTheme(settings.colorTheme);

  const tokens: ThemeColors = React.useMemo(
    () => getThemeTokens(colorTheme, effectiveTheme === "dark"),
    [colorTheme, effectiveTheme]
  );

  const updateColorTheme = useCallback(async (theme: ColorTheme) => {
    const resolved = resolveColorTheme(theme);
    const newSettings: Settings = { ...settings, colorTheme: resolved };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
    NativeBridge.syncTheme(resolved, newSettings.themeMode, effectiveTheme === "dark");
  }, [settings, effectiveTheme]);

  useEffect(() => {
    NativeBridge.syncTheme(colorTheme, settings.themeMode, effectiveTheme === "dark");
  }, [colorTheme, settings.themeMode, effectiveTheme]);

  const logoVersion: "light" | "dark" = effectiveTheme === "dark" ? "light" : "dark";

  const appLogo = logoVersion === "dark"
    ? require("../../assets/favico_logo_dark.png")
    : require("../../assets/favico_logo_light.png");

  const masterLogo = logoVersion === "dark"
    ? require("../../assets/master_logo_dark.png")
    : require("../../assets/master_logo_light.png");

  const foregroundLogo = effectiveTheme === "dark"
    ? require("../../assets/adaptive_icon_dark.png")
    : require("../../assets/adaptive_icon_light.png");


  // ── Real-time system theme change handling ──────────────────────────────────
  useEffect(() => {
    if (rnColorScheme) {
      setSysScheme(rnColorScheme === "dark" ? "dark" : "light");
    }
  }, [rnColorScheme]);

  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (colorScheme) {
        setSysScheme(colorScheme === "dark" ? "dark" : "light");
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // ── Native System Theme Change Listener (Android Quick Settings) ─────────────
  useEffect(() => {
    if (Platform.OS !== "android") return;
    try {
      const eventEmitter = new NativeEventEmitter();
      const subscription = eventEmitter.addListener(
        "onSystemThemeChanged",
        (event: { isDark: boolean }) => {
          if (event && typeof event.isDark === "boolean") {
            setSysScheme(event.isDark ? "dark" : "light");
          }
        }
      );
      return () => {
        subscription.remove();
      };
    } catch (e) {
      console.warn("Could not register onSystemThemeChanged listener", e);
    }
  }, []);

  useEffect(() => {
    const targetScheme = settings.themeMode === "system" ? sysScheme : settings.themeMode;
    setColorSchemeRef.current(targetScheme);
  }, [settings.themeMode, sysScheme]);

  // ── Synchronized permissions check ──────────────────────────────────────────
  const refreshPermissions = useCallback(async (): Promise<boolean> => {
    const [usageStats, overlay, accessibility, deviceAdmin, notifications, batteryOptimization] = await Promise.all([
      NativeBridge.checkUsageStatsPermission(),
      NativeBridge.checkOverlayPermission(),
      NativeBridge.checkAccessibilityPermission(),
      NativeBridge.isDeviceAdminActive(),
      NativeBridge.hasNotificationPermission(),
      NativeBridge.isBatteryOptimizationIgnored(),
    ]);

    const newPerms = { usageStats, overlay, accessibility, deviceAdmin, notifications, batteryOptimization };
    setPermissions(newPerms);

    // Monitoring requires usageStats. Blocking requires accessibility. Overlay is optional alert fallback.
    // Device admin is NO LONGER required (Finding 11).
    return usageStats && overlay && accessibility;
  }, []);

  // ── Synchronized usage stats query (UsageStatsManager) ───────────────────────
  const refreshUsageStats = useCallback(async () => {
    try {
      const hasPerm = await NativeBridge.checkUsageStatsPermission();
      if (!hasPerm) {
        return;
      }

      const [dayStats, weekly] = await Promise.all([
        NativeBridge.getDayUsageStats(0),
        NativeBridge.getWeeklyUsageStats(),
      ]);

      if (Array.isArray(dayStats)) {
        setTodayDeviceUsage(dayStats);
        const total = dayStats.reduce((acc, curr) => acc + curr.usedMs, 0);
        setTodayTotalUsageMs(total);
      }

      if (Array.isArray(weekly) && weekly.length > 0) {
        setWeeklyUsageStats(weekly);
      }
    } catch (err) {
      console.error("Error refreshing usage stats", err);
    }
  }, []);

  // ── Refresh all application data ─────────────────────────────────────────────
  const refreshData = useCallback(async () => {
    const loadedSettings = await StorageService.getSettings();
    setSettings(loadedSettings);
    setBankingExclusionsState(loadedSettings.bankingExclusions || []);
    setIsEnforcementPaused(loadedSettings.enforcementPaused || false);

    let loadedApps = await StorageService.getTrackedApps();
    const installedResult = await NativeBridge.getInstalledAppsResult();
    const installedApps = installedResult.apps;
    const installedMap = new Map(installedApps.map((a) => [a.packageName, a]));

    // Auto-clean uninstalled apps if enabled (default true)
    // Finding 01 safeguard: ONLY perform clean if query succeeded and installedApps.length > 0!
    if (loadedSettings.autoCleanUninstalled !== false && installedResult.status === "success" && installedApps.length > 0) {
      const validApps = loadedApps.filter(
        (app) => app.packageName.startsWith("custom.") || installedMap.has(app.packageName)
      );

      if (validApps.length !== loadedApps.length) {
        loadedApps = validApps;
      }
    }

    // Hydrate missing iconUri and iconBase64 on trackedApps if not present
    let appsUpdatedWithIcons = false;
    loadedApps = loadedApps.map((app) => {
      const installed = installedMap.get(app.packageName);
      if (installed) {
        const needsUri = installed.iconUri && !app.iconUri;
        const needsBase64 = installed.iconBase64 && !app.iconBase64;
        if (needsUri || needsBase64) {
          appsUpdatedWithIcons = true;
          return {
            ...app,
            iconUri: app.iconUri || installed.iconUri,
            iconBase64: app.iconBase64 || installed.iconBase64,
          };
        }
      }
      return app;
    });

    if (appsUpdatedWithIcons || (loadedSettings.autoCleanUninstalled !== false && loadedApps.length !== (await StorageService.getTrackedApps()).length)) {
      await StorageService.saveTrackedApps(loadedApps);
    }

    setTrackedApps(loadedApps);

    // Sync durable focus streak record
    try {
      const currentStreakRecord = await StorageService.getFocusStreakRecord();
      const updatedStreak = updateDurableStreakRecord(currentStreakRecord, weeklyUsageStats, loadedApps);
      if (
        updatedStreak.currentStreak !== currentStreakRecord.currentStreak ||
        updatedStreak.lastActiveDate !== currentStreakRecord.lastActiveDate
      ) {
        await StorageService.saveFocusStreakRecord(updatedStreak);
      }
      setStreakRecord(updatedStreak);
    } catch (e) {
      console.warn("Failed to sync durable streak record", e);
    }

    // Sync locked packages list to Native Accessibility Service & EncryptedSharedPreferences
    const lockedPkgs = loadedApps
      .filter((a) => a.isLocked)
      .map((a) => a.packageName);

    NativeBridge.syncLockedPackages(lockedPkgs);
    NativeBridge.syncLockedAppsToNative(JSON.stringify(loadedApps));

    await refreshPermissions();
    await refreshUsageStats();
  }, [refreshPermissions, refreshUsageStats, weeklyUsageStats]);

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        // 1. Immediately hydrate persisted settings to lock in themeMode before rendering
        const loadedSettings = await StorageService.getSettings();
        if (!isMounted) return;
        setSettings(loadedSettings);
        const initialScheme = loadedSettings.themeMode === "system" ? sysScheme : loadedSettings.themeMode;
        setColorSchemeRef.current(initialScheme);
        const initialColor = resolveColorTheme(loadedSettings.colorTheme);
        NativeBridge.syncTheme(initialColor, loadedSettings.themeMode, initialScheme === "dark");

        // 2. Check onboarding and system permissions to resolve initial route
        const onboardingCompleted = await StorageService.isOnboardingCompleted();
        const allPerms = await refreshPermissions();
        if (!isMounted) return;

        if (!onboardingCompleted) {
          setCurrentScreen("onboarding");
        } else if (!allPerms) {
          setCurrentScreen("permissions");
        } else {
          setCurrentScreen("home");
        }

        // 3. Load remaining application state and usage stats
        await refreshData();
      } catch (err) {
        console.error("Error during AppContext initialization:", err);
      } finally {
        if (isMounted) {
          setIsInitialized(true);
        }
      }
    };

    init();

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        refreshData();
      }
    });

    // Dynamic background/split-screen permission revocation polling (ISSUE-14)
    // Throttled to 10s and only active when foregrounded to preserve battery
    const pollInterval = setInterval(() => {
      if (AppState.currentState === "active") {
        refreshPermissions();
      }
    }, 10000);

    return () => {
      isMounted = false;
      appStateSub.remove();
      clearInterval(pollInterval);
    };
  }, []); // Run strictly once on mount

  // Periodically fetch real device usage stats from Native Android
  useEffect(() => {
    const fetchUsage = async () => {
      if (AppState.currentState !== "active") return;
      await refreshUsageStats();

      if (trackedApps.length === 0) return;
      const now = Date.now();
      const baseApps = await StorageService.applyMidnightResetIfNeeded(trackedApps);
      let hasUpdates = baseApps !== trackedApps;

      const updatedApps = await Promise.all(
        baseApps.map(async (app) => {
          if (app.packageName.startsWith("custom.")) return app;
          const currentDeviceUsage = await NativeBridge.getTodayUsageStats(app.packageName);
          const initial = app.initialUsageMs || 0;
          const elapsed = Math.max(0, currentDeviceUsage - initial);
          const timeDiff = Math.abs(elapsed - app.usedTodayMs);

          const isExpired = Boolean(app.lockExpirationTimestamp && now >= app.lockExpirationTimestamp);
          const effectiveLocked = !isExpired && app.isLocked;
          const scheduleActive = isScheduleActiveToday(app.scheduleType);
          const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
          const isNowLocked = scheduleActive && effectiveLimit > 0 && elapsed >= effectiveLimit;
          const finalLocked = effectiveLocked || isNowLocked;
          const lockChanged = app.isLocked !== finalLocked;

          if (timeDiff >= 1000 || lockChanged || isExpired) {
            hasUpdates = true;
            return {
              ...app,
              usedTodayMs: elapsed,
              isLocked: finalLocked,
              lockedAtTimestamp: (!app.isLocked && isNowLocked) ? now : (finalLocked ? app.lockedAtTimestamp : undefined),
              lockExpirationTimestamp: finalLocked
                ? (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp())
                : 0,
            };
          }
          return app;
        })
      );

      if (hasUpdates) {
        setTrackedApps(updatedApps);
        await StorageService.saveTrackedApps(updatedApps);
        NativeBridge.syncLockedAppsToNative(JSON.stringify(updatedApps));
        const lockedPkgs = updatedApps.filter((a) => a.isLocked).map((a) => a.packageName);
        NativeBridge.syncLockedPackages(lockedPkgs);
      }
    };

    const interval = setInterval(fetchUsage, 3000);
    return () => clearInterval(interval);
  }, [trackedApps, refreshUsageStats]);

  const updateThemeMode = async (mode: "system" | "light" | "dark") => {
    const newSettings = { ...settings, themeMode: mode };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
    setColorSchemeRef.current(mode);
  };

  const updateAutoCleanSetting = async (enabled: boolean) => {
    const newSettings = { ...settings, autoCleanUninstalled: enabled };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
    await refreshData();
  };

  const updateNotificationSetting = async (
    key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications" | "statusBarNotification",
    enabled: boolean
  ) => {
    const newSettings = { ...settings, [key]: enabled };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
  };

  const updateHapticSetting = async (enabled: boolean) => {
    const newSettings = { ...settings, hapticFeedback: enabled };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
  };

  const updateDowntimeSetting = async (downtime: DowntimeConfig) => {
    const newSettings = { ...settings, downtime };
    setSettings(newSettings);
    await StorageService.saveSettings(newSettings);
  };

  const updateAppAllowance = async (
    packageName: string,
    newDailyLimitMs: number,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ) => {
    return withMutationLock(async () => {
      const result = await StorageService.updateTrackedAppAllowance(
        packageName,
        newDailyLimitMs,
        scheduleType,
        weekendLimitMs
      );
      if (result.success) {
        await refreshData();
      }
      return result;
    });
  };

  const addTrackedApp = async (
    packageName: string,
    appName: string,
    dailyLimitMs: number,
    category?: string,
    iconName?: string,
    iconBase64?: string,
    iconUri?: string,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ) => {
    return withMutationLock(async () => {
      const result = await StorageService.addTrackedApp(
        packageName,
        appName,
        dailyLimitMs,
        category,
        iconName,
        iconBase64,
        iconUri,
        scheduleType,
        weekendLimitMs
      );
      if (result.success) {
        await refreshData();
      }
      return result;
    });
  };

  const unlockTrackedApp = async (packageName: string) => {
    return withMutationLock(async () => {
      const result = await StorageService.unlockTrackedApp(packageName);
      if (result.success) {
        await refreshData();
      }
      return result;
    });
  };

  const removeTrackedApp = async (packageName: string) => {
    return withMutationLock(async () => {
      const result = await StorageService.removeTrackedApp(packageName);
      if (result.success) {
        await refreshData();
      }
      return result;
    });
  };

  const refreshFocusSession = useCallback(async () => {
    const status = await NativeBridge.getFocusSessionStatus();
    setFocusSession(status);
  }, []);

  const startFocusSession = async (durationMinutes: number) => {
    const until = await NativeBridge.startFocusSession(durationMinutes);
    NativeBridge.triggerHaptic("stamp");
    setFocusSession({
      active: true,
      endTimestamp: until,
      durationMinutes,
    });
  };

  const updateCategoryLimit = async (category: string, limitMs: number) => {
    return withMutationLock(async () => {
      const prevLimits = settings.categoryLimits || {};
      const newLimits = { ...prevLimits, [category.toUpperCase()]: limitMs };
      const newSettings: Settings = { ...settings, categoryLimits: newLimits };
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
      NativeBridge.syncCategoryLimits(newLimits);
    });
  };

  const setBankingExclusions = async (exclusions: string[]) => {
    return withMutationLock(async () => {
      setBankingExclusionsState(exclusions);
      const newSettings = { ...settings, bankingExclusions: exclusions };
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
      NativeBridge.syncBankingExclusions(exclusions);
    });
  };

  const toggleBankingExclusion = async (packageName: string) => {
    return withMutationLock(async () => {
      const current = settings.bankingExclusions || [];
      const updated = current.includes(packageName)
        ? current.filter((p) => p !== packageName)
        : [...current, packageName];
      setBankingExclusionsState(updated);
      const newSettings = { ...settings, bankingExclusions: updated };
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
      NativeBridge.syncBankingExclusions(updated);
    });
  };

  const pauseEnforcement = async () => {
    return withMutationLock(async () => {
      setIsEnforcementPaused(true);
      const newSettings = { ...settings, enforcementPaused: true };
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
      NativeBridge.pauseEnforcement();
    });
  };

  const resumeEnforcement = async () => {
    return withMutationLock(async () => {
      setIsEnforcementPaused(false);
      const newSettings = { ...settings, enforcementPaused: false };
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
      NativeBridge.resumeEnforcement();
    });
  };

  const activeStreak = streakRecord
    ? Math.max(streakRecord.currentStreak, calculateFocusStreak(weeklyUsageStats, trackedApps, streakRecord))
    : calculateFocusStreak(weeklyUsageStats, trackedApps);

  useEffect(() => {
    const syncStreak = async () => {
      if (weeklyUsageStats.length > 0) {
        try {
          const loaded = streakRecord || (await StorageService.getFocusStreakRecord());
          const updated = updateDurableStreakRecord(loaded, weeklyUsageStats, trackedApps);
          if (
            updated.currentStreak !== loaded.currentStreak ||
            updated.lastActiveDate !== loaded.lastActiveDate
          ) {
            await StorageService.saveFocusStreakRecord(updated);
          }
          setStreakRecord(updated);
        } catch (e) {
          console.warn("Failed to update durable streak on weekly stats change", e);
        }
      }
    };
    syncStreak();
  }, [weeklyUsageStats, trackedApps]);

  useEffect(() => {
    if (activeStreak > 0 && streakRecord) {
      const lastCelebrated = streakRecord.highestMilestoneCelebrated || settings.lastCelebratedMilestone || 0;
      const newMilestone = checkNewStreakMilestone(activeStreak, lastCelebrated);
      if (newMilestone && newMilestone > lastCelebrated) {
        const updatedRecord = { ...streakRecord, highestMilestoneCelebrated: newMilestone };
        setStreakRecord(updatedRecord);
        StorageService.saveFocusStreakRecord(updatedRecord).catch(() => {});
        const updatedSettings = { ...settings, lastCelebratedMilestone: newMilestone };
        setSettings(updatedSettings);
        StorageService.saveSettings(updatedSettings).catch(() => {});
      }
    }
  }, [activeStreak, streakRecord, settings]);

  useEffect(() => {
    if (weeklyUsageStats.length > 0) {
      const todayMs = todayTotalUsageMs;
      const yesterday = weeklyUsageStats[weeklyUsageStats.length - 2]?.totalUsageMs || 0;
      const evalResult = evaluateDailyBehavior(
        todayMs,
        yesterday,
        weeklyUsageStats,
        trackedApps,
        activeStreak,
        settings.lastCelebratedMilestone || 0
      );
      setDailyMotivation({
        dateStr: getTodayDateString(),
        headline: evalResult.headline,
        message: evalResult.message,
        category: evalResult.category,
        deltaText: evalResult.deltaText,
      });
    }
  }, [todayTotalUsageMs, weeklyUsageStats, trackedApps, activeStreak, settings.lastCelebratedMilestone]);

  return (
    <AppContext.Provider
      value={{
        currentScreen,
        setCurrentScreen,
        trackedApps,
        settings,
        permissions,
        refreshPermissions,
        updateThemeMode,
        colorTheme,
        updateColorTheme,
        tokens,
        logoVersion,
        appLogo,
        masterLogo,
        foregroundLogo,
        updateAutoCleanSetting,
        updateNotificationSetting,
        updateHapticSetting,
        updateDowntimeSetting,
        updateAppAllowance,
        addTrackedApp,
        unlockTrackedApp,
        removeTrackedApp,
        colorScheme: sysScheme,
        effectiveTheme,
        refreshData,
        todayDeviceUsage,
        todayTotalUsageMs,
        weeklyUsageStats,
        refreshUsageStats,
        isInitialized,
        focusSession,
        startFocusSession,
        refreshFocusSession,
        updateCategoryLimit,
        dailyMotivation,
        activeStreak,
        bankingExclusions,
        setBankingExclusions,
        toggleBankingExclusion,
        isEnforcementPaused,
        pauseEnforcement,
        resumeEnforcement,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
