import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useColorScheme as useRNColorScheme, Appearance, AppState, DeviceEventEmitter, Platform } from "react-native";
import { useColorScheme as useNativeWindColorScheme } from "nativewind";
import {
  TrackedApp,
  Settings,
  WeeklyStats,
  DowntimeConfig,
  FocusSessionState,
  ColorTheme,
  UserGender,
  EnforcementMode,
  DeviceAppUsage,
  StorageMutationResult,
  FocusSessionActionResult,
} from "../types";
import { ThemeColors, getThemeSurfaces, getThemeTokens, resolveColorTheme } from "../theme/tokens";
import {
  StorageService,
  getTodayDateString,
  isScheduleActiveToday,
  getEffectiveDailyLimitMs,
  inferAppCategory,
  FocusStreakRecord,
} from "../services/storage";
import { deleteCustomAvatarFile } from "../services/profileAvatar";
import { NativeBridge, NativePermissionsStatus } from "../services/nativeBridge";
import {
  calculateFocusStreak,
  updateDurableStreakRecord,
  checkNewStreakMilestone,
} from "../utils/streak";

export type { UserGender, DeviceAppUsage } from "../types";

export type ScreenType =
  | "welcome"
  | "onboarding"
  | "permissions"
  | "home"
  | "add_app"
  | "stats"
  | "settings"
  | "profile";

interface AppContextType {
  currentScreen: ScreenType;
  previousScreen: ScreenType | null;
  setCurrentScreen: (screen: ScreenType) => void;
  trackedApps: TrackedApp[];
  settings: Settings;
  permissions: NativePermissionsStatus;
  refreshPermissions: () => Promise<boolean>;
  updateThemeMode: (mode: "system" | "light" | "dark") => Promise<void>;
  updateUserName: (name: string) => Promise<void>;
  updateProfile: (updates: {
    userName?: string;
    userGender?: UserGender;
    avatarId?: string;
    customAvatarUri?: string | null;
  }) => Promise<void>;
  colorTheme: ColorTheme;
  updateColorTheme: (theme: ColorTheme) => Promise<void>;
  tokens: ThemeColors;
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
  ) => Promise<StorageMutationResult>;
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
  ) => Promise<StorageMutationResult>;
  unlockTrackedApp: (packageName: string) => Promise<{ success: boolean; error?: string }>;
  removeTrackedApp: (packageName: string) => Promise<StorageMutationResult>;
  colorScheme: "light" | "dark";
  effectiveTheme: "light" | "dark";
  refreshData: () => Promise<void>;
  todayDeviceUsage: DeviceAppUsage[];
  todayTotalUsageMs: number;
  weeklyUsageStats: WeeklyStats[];
  refreshUsageStats: () => Promise<DeviceAppUsage[] | null>;
  usageError: string | null;
  isInitialized: boolean;
  focusSession: FocusSessionState;
  startFocusSession: (durationMinutes: number) => Promise<FocusSessionActionResult>;
  stopFocusSession: () => Promise<FocusSessionActionResult>;
  refreshFocusSession: () => Promise<void>;
  updateCategoryLimit: (category: string, limitMs: number) => Promise<StorageMutationResult>;
  activeStreak: number;
  bankingExclusions: string[];
  setBankingExclusions: (exclusions: string[]) => Promise<void>;
  setBankingExclusion: (packageName: string, enabled: boolean) => Promise<void>;
  toggleBankingExclusion: (packageName: string) => Promise<void>;
  isEnforcementPaused: boolean;
  pauseEnforcement: () => Promise<void>;
  resumeEnforcement: () => Promise<void>;
  enforcementMode: EnforcementMode;
  updateEnforcementMode: (mode: EnforcementMode) => Promise<EnforcementMode>;
  dynamicIconEnabled: boolean;
  updateDynamicIconEnabled: (enabled: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const areDeviceUsagesEqual = (a: DeviceAppUsage[], b: DeviceAppUsage[]): boolean => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (
      left.packageName !== right.packageName ||
      left.appName !== right.appName ||
      left.usedMs !== right.usedMs ||
      left.openCount !== right.openCount ||
      left.category !== right.category ||
      left.iconUri !== right.iconUri
    ) {
      return false;
    }
  }
  return true;
};

export const areWeeklyStatsEqual = (a: WeeklyStats[], b: WeeklyStats[]): boolean => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (
      left.day !== right.day ||
      left.dateStr !== right.dateStr ||
      left.totalUsageMs !== right.totalUsageMs
    ) {
      return false;
    }
  }
  return true;
};

export const isCategoryLockedToday = (
  category: string,
  existingCapMs: number,
  todayDeviceUsage: DeviceAppUsage[],
  trackedApps: TrackedApp[],
  bankingExclusions: string[]
): boolean => {
  if (existingCapMs <= 0) return false;
  const normalizedCat = category.trim().toUpperCase();
  if (!normalizedCat) return false;
  const excludedSet = new Set(bankingExclusions);
  const trackedCategoryByPkg = new Map<string, string>();
  trackedApps.forEach((app) => {
    if (app.category) {
      trackedCategoryByPkg.set(app.packageName, app.category);
    }
  });
  let totalCategoryMs = 0;
  for (const app of todayDeviceUsage) {
    if (app.usedMs <= 0 || excludedSet.has(app.packageName)) continue;
    const resolved = inferAppCategory(
      app.packageName,
      trackedCategoryByPkg.get(app.packageName) || app.category
    );
    if (resolved === normalizedCat) {
      totalCategoryMs += app.usedMs;
    }
  }
  return totalCategoryMs >= existingCapMs;
};

export const computeFocusRemainingSeconds = (
  endTimestamp: number,
  now: number = Date.now()
): number => Math.max(0, Math.ceil((endTimestamp - now) / 1000));

const areTrackedAppsEqual = (a: TrackedApp[], b: TrackedApp[]): boolean => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (
      left.packageName !== right.packageName ||
      left.appName !== right.appName ||
      left.dailyLimitMs !== right.dailyLimitMs ||
      left.weekendLimitMs !== right.weekendLimitMs ||
      left.usedTodayMs !== right.usedTodayMs ||
      left.isLocked !== right.isLocked ||
      left.scheduleType !== right.scheduleType ||
      left.lockDate !== right.lockDate ||
      left.lockExpirationTimestamp !== right.lockExpirationTimestamp ||
      left.lockedAtTimestamp !== right.lockedAtTimestamp ||
      left.initialUsageMs !== right.initialUsageMs ||
      left.category !== right.category ||
      left.iconUri !== right.iconUri
    ) {
      return false;
    }
  }
  return true;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setColorScheme } = useNativeWindColorScheme();
  const setColorSchemeRef = useRef(setColorScheme);
  setColorSchemeRef.current = setColorScheme;
  const rnColorScheme = useRNColorScheme();

  // ── State declarations ───────────────────────────────────────────────────────
  const [sysScheme, setSysScheme] = useState<"light" | "dark">(
    rnColorScheme === "dark" ? "dark" : Appearance.getColorScheme() === "dark" ? "dark" : "light"
  );
  const sysSchemeRef = useRef(sysScheme);
  sysSchemeRef.current = sysScheme;
  const [currentScreen, setCurrentScreenState] = useState<ScreenType>("home");
  const [previousScreen, setPreviousScreen] = useState<ScreenType | null>(null);
  const currentScreenRef = useRef<ScreenType>("home");
  const setCurrentScreen = useCallback((nextScreen: ScreenType) => {
    const prev = currentScreenRef.current;
    if (prev !== nextScreen) {
      setPreviousScreen(prev);
      currentScreenRef.current = nextScreen;
    }
    setCurrentScreenState(nextScreen);
  }, []);
  const [trackedApps, setTrackedApps] = useState<TrackedApp[]>([]);
  const trackedAppsRef = useRef(trackedApps);
  trackedAppsRef.current = trackedApps;
  const [settings, setSettings] = useState<Settings>({ themeMode: "system", logoVersion: "light", autoCleanUninstalled: true, hapticFeedback: true });
  const [permissions, setPermissions] = useState<NativePermissionsStatus>({
    usageStats: false,
    overlay: false,
    accessibility: false,
    deviceAdmin: false,
    notifications: false,
    batteryOptimization: false,
    exactAlarms: false,
  });
  const [enforcementMode, setEnforcementModeState] = useState<EnforcementMode>("banking_safe");
  const [dynamicIconEnabled, setDynamicIconEnabledState] = useState<boolean>(false);
  const dynamicIconEnabledRef = useRef(dynamicIconEnabled);
  dynamicIconEnabledRef.current = dynamicIconEnabled;
  const lastSyncedIconKeyRef = useRef<string | null>(null);
  const iconSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  // Synchronized real device screen time state (consumed by HomeScreen & StatsScreen)
  const [usageError, setUsageError] = useState<string | null>(null);
  const usageRequestRef = useRef<Promise<DeviceAppUsage[] | null> | null>(null);
  const weeklyRefreshAtRef = useRef(0);
  const weeklyRefreshDayRef = useRef("");
  const [todayDeviceUsage, setTodayDeviceUsage] = useState<DeviceAppUsage[]>([]);
  const todayDeviceUsageRef = useRef(todayDeviceUsage);
  todayDeviceUsageRef.current = todayDeviceUsage;
  const [todayTotalUsageMs, setTodayTotalUsageMs] = useState<number>(0);
  const [weeklyUsageStats, setWeeklyUsageStats] = useState<WeeklyStats[]>([]);
  const [focusSession, setFocusSession] = useState<FocusSessionState>({
    active: false,
    endTimestamp: 0,
    durationMinutes: 25,
  });
  const [streakRecord, setStreakRecord] = useState<FocusStreakRecord | null>(null);
  const streakRecordRef = useRef(streakRecord);
  streakRecordRef.current = streakRecord;
  const [bankingExclusions, setBankingExclusionsState] = useState<string[]>([]);
  const [isEnforcementPaused, setIsEnforcementPaused] = useState<boolean>(false);

  // Serialized update lock / mutex for async state updates (Finding 40)
  const mutationLockRef = useRef<Promise<any>>(Promise.resolve());
  const withMutationLock = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = mutationLockRef.current.then(fn, fn);
    mutationLockRef.current = next.catch(() => {});
    return next;
  }, []);

  // ── Compute effective theme ──────────────────────────────────────────────────
  const effectiveTheme: "light" | "dark" =
    settings.themeMode === "system" ? sysScheme : settings.themeMode;

  const colorTheme: ColorTheme = resolveColorTheme(settings.colorTheme);

  const tokens: ThemeColors = React.useMemo(() => {
    const isDark = effectiveTheme === "dark";
    const base = getThemeTokens(colorTheme, isDark);
    const surfaces = getThemeSurfaces(colorTheme, isDark);
    return {
      ...base,
      background: surfaces.canvas,
      surface: surfaces.surface,
      surfaceRaised: surfaces.elevated,
      surfaceMuted: surfaces.canvas,
      textPrimary: surfaces.textPrimary,
      textSecondary: surfaces.textSecondary,
      textTertiary: surfaces.textTertiary,
      borderSubtle: surfaces.border,
      borderControl: surfaces.textTertiary,
      chartNeutral: surfaces.border,
      chartTertiary: surfaces.textSecondary,
      chartTrack: surfaces.track,
    };
  }, [colorTheme, effectiveTheme]);

  const mutateSettings = useCallback((patch: Partial<Settings>) => withMutationLock(async () => {
    const current = await StorageService.getSettings();
    const next = { ...current, ...patch, enforcementPaused: false };
    await StorageService.saveSettings(next);
    setSettings(next);
    return next;
  }), [withMutationLock]);

  const scheduleAppIconSync = useCallback(
    (nextColorTheme: ColorTheme, nextEffectiveTheme: "light" | "dark", forceEnabled?: boolean) => {
      if (!(forceEnabled ?? dynamicIconEnabledRef.current)) return;
      const iconMode = nextEffectiveTheme === "dark" ? "light" : "dark";
      const iconKey = `${nextColorTheme}_${iconMode}`;
      if (lastSyncedIconKeyRef.current === iconKey) return;

      if (iconSyncTimeoutRef.current) {
        clearTimeout(iconSyncTimeoutRef.current);
      }
      iconSyncTimeoutRef.current = setTimeout(() => {
        iconSyncTimeoutRef.current = null;
        if (!dynamicIconEnabledRef.current) return;
        if (lastSyncedIconKeyRef.current === iconKey) return;
        lastSyncedIconKeyRef.current = iconKey;
        NativeBridge.setAppIcon?.(iconKey).catch(() => {});
      }, 300);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (iconSyncTimeoutRef.current) {
        clearTimeout(iconSyncTimeoutRef.current);
        iconSyncTimeoutRef.current = null;
      }
    };
  }, []);

  const updateColorTheme = useCallback(async (theme: ColorTheme) => {
    const resolved = resolveColorTheme(theme);
    await mutateSettings({ colorTheme: resolved });
    scheduleAppIconSync(resolved, effectiveTheme);
  }, [effectiveTheme, mutateSettings, scheduleAppIconSync]);

  const updateUserName = useCallback(async (name: string) => {
    const trimmed = name.trim();
    await mutateSettings({ userName: trimmed || undefined });
  }, [mutateSettings]);

  const updateProfile = useCallback(
    async (updates: {
      userName?: string;
      userGender?: UserGender;
      avatarId?: string;
      customAvatarUri?: string | null;
    }) => {
      await withMutationLock(async () => {
        const current = await StorageService.getSettings();
        const patch: Partial<Settings> = {};

        if (updates.userName !== undefined) {
          patch.userName = updates.userName.trim() || undefined;
        }

        let resolvedCustomAvatarUri = current.customAvatarUri;
        if (updates.customAvatarUri === null) {
          patch.customAvatarUri = undefined;
          resolvedCustomAvatarUri = undefined;
        } else if (updates.customAvatarUri !== undefined) {
          const trimmedUri = updates.customAvatarUri.trim();
          patch.customAvatarUri = trimmedUri || undefined;
          resolvedCustomAvatarUri = patch.customAvatarUri;
        }

        if (updates.userGender !== undefined) {
          patch.userGender = updates.userGender;
        }

        if (updates.avatarId !== undefined) {
          patch.avatarId = updates.avatarId.trim() || undefined;
        } else if (
          updates.userGender !== undefined &&
          updates.userGender !== current.userGender &&
          !resolvedCustomAvatarUri &&
          !(current.avatarId && current.avatarId.startsWith(`${updates.userGender}_`))
        ) {
          patch.avatarId = `${updates.userGender}_1`;
        }

        const next: Settings = { ...current, ...patch, enforcementPaused: false };
        await StorageService.saveSettings(next);
        setSettings(next);

        if (
          current.customAvatarUri &&
          current.customAvatarUri !== resolvedCustomAvatarUri
        ) {
          await deleteCustomAvatarFile(current.customAvatarUri);
        }
      });
    },
    [withMutationLock]
  );

  useEffect(() => {
    NativeBridge.syncTheme(colorTheme, settings.themeMode, effectiveTheme === "dark");
  }, [colorTheme, settings.themeMode, effectiveTheme]);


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

  useEffect(() => {
    // Passing system clears the native Appearance override; resolving it to a
    // cached light/dark value would keep the previous manual choice pinned.
    setColorSchemeRef.current(settings.themeMode);
  }, [settings.themeMode]);

  // ── Synchronized permissions check ──────────────────────────────────────────
  const refreshPermissions = useCallback(async (): Promise<boolean> => {
    const [
      usageStats,
      overlay,
      accessibility,
      deviceAdmin,
      notifications,
      batteryOptimization,
      exactAlarms,
      mode,
    ] = await Promise.all([
      NativeBridge.checkUsageStatsPermission(),
      NativeBridge.checkOverlayPermission(),
      NativeBridge.checkAccessibilityPermission(),
      NativeBridge.isDeviceAdminActive(),
      NativeBridge.hasNotificationPermission(),
      NativeBridge.isBatteryOptimizationIgnored(),
      NativeBridge.canScheduleExactAlarms(),
      NativeBridge.getEnforcementMode(),
    ]);

    const newPerms: NativePermissionsStatus = {
      usageStats,
      overlay,
      accessibility,
      deviceAdmin,
      notifications,
      batteryOptimization,
      exactAlarms,
    };
    setPermissions(newPerms);
    setEnforcementModeState(mode);

    // Banking-safe mode requires Usage Access + Appear on Top; Instant Accessibility also requires Accessibility.
    return mode === "instant_accessibility"
      ? usageStats && overlay && accessibility
      : usageStats && overlay;
  }, []);

  // ── Native System & Accessibility Event Listeners (Android) ─────────────────
  useEffect(() => {
    if (Platform.OS !== "android") return;
    try {
      const themeSub = DeviceEventEmitter.addListener(
        "onSystemThemeChanged",
        (event: { isDark: boolean }) => {
          if (event && typeof event.isDark === "boolean") {
            setSysScheme(event.isDark ? "dark" : "light");
          }
        }
      );
      const a11ySub = DeviceEventEmitter.addListener(
        "onAccessibilityStateChanged",
        () => {
          refreshPermissions().catch(() => {});
        }
      );
      return () => {
        themeSub.remove();
        a11ySub.remove();
      };
    } catch (e) {
      console.warn("Could not register native DeviceEventEmitter listeners", e);
    }
  }, [refreshPermissions]);

  // ── Synchronized usage stats query (UsageStatsManager) ───────────────────────
  const refreshUsageStats = useCallback((): Promise<DeviceAppUsage[] | null> => {
    if (usageRequestRef.current) return usageRequestRef.current;
    const request = (async () => {
      try {
        if (!(await NativeBridge.checkUsageStatsPermission())) {
          throw new Error("Enable usage access to load screen time.");
        }
        const refreshWeek = weeklyRefreshDayRef.current !== getTodayDateString() || Date.now() - weeklyRefreshAtRef.current > 60000;
        const [dayStats, weekly] = await Promise.all([
          NativeBridge.getDayUsageStats(0),
          refreshWeek ? NativeBridge.getWeeklyUsageStats() : Promise.resolve(null),
        ]);
        const total = dayStats.reduce((sum, app) => sum + app.usedMs, 0);
        setTodayDeviceUsage((previous) =>
          areDeviceUsagesEqual(previous, dayStats) ? previous : dayStats
        );
        setTodayTotalUsageMs((previous) => (previous === total ? previous : total));
        setWeeklyUsageStats((previous) => {
          const source = weekly?.length ? weekly : previous;
          const next = source.map((item, index) =>
            index === source.length - 1 ? { ...item, totalUsageMs: total } : item
          );
          return areWeeklyStatsEqual(previous, next) ? previous : next;
        });
        if (weekly) {
          weeklyRefreshAtRef.current = Date.now();
          weeklyRefreshDayRef.current = getTodayDateString();
        }
        setUsageError(null);
        return dayStats;
      } catch (error) {
        setUsageError(error instanceof Error ? error.message : "Screen time could not be loaded. Try again.");
        return null;
      }
    })();
    usageRequestRef.current = request;
    request.finally(() => { usageRequestRef.current = null; });
    return request;
  }, []);

  const refreshFocusSession = useCallback(async () => {
    const status = await NativeBridge.getFocusSessionStatus();
    setFocusSession(status);
  }, []);

  // ── Refresh all application data ─────────────────────────────────────────────
  const refreshDataUnlocked = useCallback(async () => {
    const [loadedSettings, nativeDynIcon] = await Promise.all([
      StorageService.getSettings(),
      NativeBridge.isDynamicIconEnabled(),
    ]);
    await NativeBridge.resumeEnforcement();
    setSettings(loadedSettings);
    setBankingExclusionsState(loadedSettings.bankingExclusions || []);
    setDynamicIconEnabledState(nativeDynIcon);
    dynamicIconEnabledRef.current = nativeDynIcon;
    setIsEnforcementPaused(false);

    if (loadedSettings.categoryLimits) {
      NativeBridge.syncCategoryLimits(loadedSettings.categoryLimits);
    }
    if (loadedSettings.bankingExclusions) {
      NativeBridge.syncBankingExclusions(loadedSettings.bankingExclusions);
    }
    NativeBridge.syncHapticSetting(loadedSettings.hapticFeedback !== false);
    NativeBridge.syncNotificationSettings(
      loadedSettings.warningNotifications !== false,
      loadedSettings.lockoutNotifications !== false,
      loadedSettings.midnightResetNotifications !== false,
      loadedSettings.statusBarNotification !== false
    );

    const [, , dayStats, installedResult] = await Promise.all([
      refreshPermissions(),
      refreshFocusSession(),
      refreshUsageStats(),
      NativeBridge.getInstalledAppsResult(),
    ]);

    let loadedApps = await StorageService.getTrackedApps();
    const initialCount = loadedApps.length;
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

    const usageMap = new Map((dayStats || []).map((a) => [a.packageName, a.usedMs]));
    const now = Date.now();
    let appsModified = loadedApps.length !== initialCount;

    loadedApps = loadedApps.map((app) => {
      const installed = installedMap.get(app.packageName);
      const nextIconUri = app.iconUri || installed?.iconUri;
      const nextIconBase64 = app.iconBase64 || installed?.iconBase64;
      const nextCategory = app.category || installed?.category;

      let nextUsed = app.usedTodayMs || 0;
      let nextLocked = app.isLocked;
      let nextLockedAt = app.lockedAtTimestamp;
      let nextExpiration = app.lockExpirationTimestamp;

      if (!app.packageName.startsWith("custom.") && dayStats) {
        const live = usageMap.get(app.packageName) || 0;
        const rawInitial = app.initialUsageMs || 0;
        const effectiveInitial = live >= rawInitial ? rawInitial : 0;
        nextUsed = Math.max(nextUsed, 0, live - effectiveInitial);
        const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
        nextLocked = app.isLocked || (isScheduleActiveToday(app.scheduleType) && limit > 0 && nextUsed >= limit);
        nextLockedAt = !app.isLocked && nextLocked ? now : app.lockedAtTimestamp;
        nextExpiration = nextLocked ? (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp()) : 0;
      }

      if (
        nextIconUri !== app.iconUri ||
        nextIconBase64 !== app.iconBase64 ||
        nextCategory !== app.category ||
        Math.abs(nextUsed - (app.usedTodayMs || 0)) >= 1000 ||
        nextLocked !== app.isLocked ||
        nextExpiration !== app.lockExpirationTimestamp
      ) {
        appsModified = true;
        return {
          ...app,
          iconUri: nextIconUri,
          iconBase64: nextIconBase64,
          category: nextCategory,
          usedTodayMs: nextUsed,
          isLocked: nextLocked,
          lockedAtTimestamp: nextLockedAt,
          lockExpirationTimestamp: nextExpiration,
        };
      }
      return app;
    });

    if (appsModified) {
      await StorageService.saveTrackedApps(loadedApps);
    }

    setTrackedApps((previous) =>
      areTrackedAppsEqual(previous, loadedApps) ? previous : loadedApps
    );

    NativeBridge.syncLockedAppsToNative(JSON.stringify(loadedApps));
  }, [refreshPermissions, refreshFocusSession, refreshUsageStats]);

  const refreshData = useCallback(() => withMutationLock(refreshDataUnlocked), [withMutationLock, refreshDataUnlocked]);

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        // 1. Immediately hydrate persisted settings to lock in themeMode before rendering
        const [loadedSettings, nativeDynIcon] = await Promise.all([
          StorageService.getSettings(),
          NativeBridge.isDynamicIconEnabled(),
        ]);
        if (!isMounted) return;
        setSettings(loadedSettings);
        setDynamicIconEnabledState(nativeDynIcon);
        dynamicIconEnabledRef.current = nativeDynIcon;
        setBankingExclusionsState(loadedSettings.bankingExclusions || []);
        const initialScheme =
          loadedSettings.themeMode === "system" ? sysSchemeRef.current : loadedSettings.themeMode;
        setColorSchemeRef.current(loadedSettings.themeMode);
        const initialColor = resolveColorTheme(loadedSettings.colorTheme);
        NativeBridge.syncTheme(initialColor, loadedSettings.themeMode, initialScheme === "dark");

        // 2. Check onboarding and system permissions to resolve initial route
        const onboardingCompleted = await StorageService.isOnboardingCompleted();
        const allPerms = await refreshPermissions();
        if (!isMounted) return;

        if (!onboardingCompleted) {
          setCurrentScreen("welcome");
        } else if (!allPerms) {
          setCurrentScreen("permissions");
        } else {
          StorageService.setSetupCompleted(true).catch(() => {});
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
        refreshData().catch((error) => console.warn("Could not refresh application state", error));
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

  // A single foreground snapshot drives the UI and allowance calculations.
  useEffect(() => {
    let running = false;
    const fetchUsage = async () => {
      if (running || AppState.currentState !== "active") return;
      running = true;
      try {
        const snapshotDay = getTodayDateString();
        const snapshot = await refreshUsageStats();
        if (!snapshot) return;
        await withMutationLock(async () => {
          if (snapshotDay !== getTodayDateString()) return;
          const baseApps = await StorageService.getTrackedApps();
          const usage = new Map(snapshot.map((app) => [app.packageName, app.usedMs]));
          const now = Date.now();
          let changed = false;
          const updatedApps = baseApps.map((app) => {
            if (app.packageName.startsWith("custom.")) return app;
            const live = usage.get(app.packageName) || 0;
            const rawInitial = app.initialUsageMs || 0;
            const effectiveInitial = live >= rawInitial ? rawInitial : 0;
            const elapsed = Math.max(app.usedTodayMs, 0, live - effectiveInitial);
            const limit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
            const locked = app.isLocked || (isScheduleActiveToday(app.scheduleType) && limit > 0 && elapsed >= limit);
            if (Math.abs(elapsed - app.usedTodayMs) < 1000 && locked === app.isLocked) return app;
            changed = true;
            return {
              ...app, usedTodayMs: elapsed, isLocked: locked,
              lockedAtTimestamp: !app.isLocked && locked ? now : app.lockedAtTimestamp,
              lockExpirationTimestamp: locked ? (app.lockExpirationTimestamp || StorageService.getNextMidnightTimestamp()) : app.lockExpirationTimestamp,
            };
          });
          if (changed) await StorageService.saveTrackedApps(updatedApps);
          setTrackedApps((previous) =>
            areTrackedAppsEqual(previous, updatedApps) ? previous : updatedApps
          );
          if (changed) {
            NativeBridge.syncLockedAppsToNative(JSON.stringify(updatedApps));
          }
        });
      } catch (error) {
        console.warn("Could not refresh daily allowances", error);
      } finally {
        running = false;
      }
    };
    const interval = setInterval(fetchUsage, 3000);
    return () => clearInterval(interval);
  }, [refreshUsageStats, withMutationLock]);

  const updateThemeMode = useCallback(async (mode: "system" | "light" | "dark") => {
    await mutateSettings({ themeMode: mode });
    setColorSchemeRef.current(mode);
    const nextEffective: "light" | "dark" = mode === "system" ? sysSchemeRef.current : mode;
    scheduleAppIconSync(colorTheme, nextEffective);
  }, [colorTheme, mutateSettings, scheduleAppIconSync]);

  const updateEnforcementMode = useCallback(async (mode: EnforcementMode): Promise<EnforcementMode> => {
    const applied = await NativeBridge.setEnforcementMode(mode);
    setEnforcementModeState(applied);
    await mutateSettings({ enforcementMode: applied });
    await refreshPermissions();
    return applied;
  }, [mutateSettings, refreshPermissions]);

  const updateDynamicIconEnabled = useCallback(async (enabled: boolean) => {
    const applied = await NativeBridge.setDynamicIconEnabled(enabled);
    const nextEnabled = enabled ? applied : false;
    setDynamicIconEnabledState(nextEnabled);
    dynamicIconEnabledRef.current = nextEnabled;
    await mutateSettings({ dynamicIconEnabled: nextEnabled });
    if (nextEnabled) {
      scheduleAppIconSync(colorTheme, effectiveTheme, true);
    } else {
      if (iconSyncTimeoutRef.current) {
        clearTimeout(iconSyncTimeoutRef.current);
        iconSyncTimeoutRef.current = null;
      }
      lastSyncedIconKeyRef.current = null;
    }
  }, [colorTheme, effectiveTheme, mutateSettings, scheduleAppIconSync]);

  const updateAutoCleanSetting = useCallback(async (enabled: boolean) => {
    await mutateSettings({ autoCleanUninstalled: enabled });
    await refreshData();
  }, [mutateSettings, refreshData]);

  const updateNotificationSetting = useCallback(async (
    key: "warningNotifications" | "lockoutNotifications" | "midnightResetNotifications" | "statusBarNotification",
    enabled: boolean
  ) => {
    await mutateSettings({ [key]: enabled });
  }, [mutateSettings]);

  const updateHapticSetting = useCallback(async (enabled: boolean) => {
    await mutateSettings({ hapticFeedback: enabled });
  }, [mutateSettings]);

  const updateDowntimeSetting = useCallback(async (downtime: DowntimeConfig) => {
    await mutateSettings({ downtime });
  }, [mutateSettings]);

  const updateAppAllowance = useCallback(async (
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
        await refreshDataUnlocked();
      }
      return result;
    });
  }, [withMutationLock, refreshDataUnlocked]);

  const addTrackedApp = useCallback(async (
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
        await refreshDataUnlocked();
      }
      return result;
    });
  }, [withMutationLock, refreshDataUnlocked]);

  const unlockTrackedApp = useCallback(async (packageName: string) => {
    return withMutationLock(async () => {
      const result = await StorageService.unlockTrackedApp(packageName);
      if (result.success) {
        await refreshDataUnlocked();
      }
      return result;
    });
  }, [withMutationLock, refreshDataUnlocked]);

  const removeTrackedApp = useCallback(async (packageName: string) => {
    return withMutationLock(async () => {
      const result = await StorageService.removeTrackedApp(packageName);
      if (result.success) {
        await refreshDataUnlocked();
      }
      return result;
    });
  }, [withMutationLock, refreshDataUnlocked]);

  const startFocusSession = useCallback(async (durationMinutes: number): Promise<FocusSessionActionResult> => {
    try {
      await NativeBridge.startFocusSession(durationMinutes);
      setFocusSession(await NativeBridge.getFocusSessionStatus());
      return { success: true };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Could not start focus mode.",
      };
    }
  }, []);

  const stopFocusSession = useCallback(async (): Promise<FocusSessionActionResult> => {
    try {
      const stopped = await NativeBridge.stopFocusSession();
      const status = await NativeBridge.getFocusSessionStatus();
      setFocusSession(status);
      if (!stopped && status.active) {
        return { success: false, error: "Could not stop focus mode." };
      }
      return { success: true };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Could not stop focus mode.",
      };
    }
  }, []);

  const updateCategoryLimit = useCallback(async (
    category: string,
    limitMs: number
  ): Promise<StorageMutationResult> => {
    return withMutationLock(async () => {
      try {
        const catKey = category.trim().toUpperCase();
        const persisted = await StorageService.getSettings();
        const prevLimits = persisted.categoryLimits || {};
        const existingCap = prevLimits[catKey] || 0;
        if (
          isCategoryLockedToday(
            catKey,
            existingCap,
            todayDeviceUsageRef.current,
            trackedAppsRef.current,
            persisted.bankingExclusions || []
          )
        ) {
          return {
            success: false,
            code: "LOCKED",
            error: "Locked category limits cannot be modified until 12:00 AM.",
          };
        }
        const normalizedLimit = Math.max(0, limitMs);
        const newLimits = { ...prevLimits, [catKey]: normalizedLimit };
        const newSettings: Settings = { ...persisted, categoryLimits: newLimits, enforcementPaused: false };
        await StorageService.saveSettings(newSettings);
        setSettings(newSettings);
        return { success: true };
      } catch (error: unknown) {
        return {
          success: false,
          code: "STORAGE_ERROR",
          error: error instanceof Error ? error.message : "Failed to update category limit.",
        };
      }
    });
  }, [withMutationLock]);

  const setBankingExclusions = useCallback(async (exclusions: string[]) => {
    return withMutationLock(async () => {
      const persisted = await StorageService.getSettings();
      const newSettings = {
        ...persisted,
        bankingExclusions: exclusions,
        bankingExclusionsSeeded: true,
        enforcementPaused: false,
      };
      await StorageService.saveSettings(newSettings);
      setBankingExclusionsState(exclusions);
      setSettings(newSettings);
    });
  }, [withMutationLock]);

  const setBankingExclusion = useCallback(async (packageName: string, enabled: boolean) => {
    return withMutationLock(async () => {
      const persisted = await StorageService.getSettings();
      const current = persisted.bankingExclusions || [];
      const alreadyIncluded = current.includes(packageName);
      const updated = enabled
        ? (alreadyIncluded ? current : [...current, packageName])
        : current.filter((p) => p !== packageName);
      if (updated.length === current.length && persisted.bankingExclusionsSeeded) {
        return;
      }
      const newSettings = {
        ...persisted,
        bankingExclusions: updated,
        bankingExclusionsSeeded: true,
        enforcementPaused: false,
      };
      await StorageService.saveSettings(newSettings);
      setBankingExclusionsState(updated);
      setSettings(newSettings);
    });
  }, [withMutationLock]);

  const toggleBankingExclusion = useCallback(async (packageName: string) => {
    return withMutationLock(async () => {
      const persisted = await StorageService.getSettings();
      const current = persisted.bankingExclusions || [];
      const updated = current.includes(packageName)
        ? current.filter((p) => p !== packageName)
        : [...current, packageName];
      const newSettings = {
        ...persisted,
        bankingExclusions: updated,
        bankingExclusionsSeeded: true,
        enforcementPaused: false,
      };
      await StorageService.saveSettings(newSettings);
      setBankingExclusionsState(updated);
      setSettings(newSettings);
    });
  }, [withMutationLock]);

  // Retired pause APIs remain harmless for existing callers and stored backups.
  const resumeEnforcement = useCallback(async () => {
    await mutateSettings({ enforcementPaused: false });
    setIsEnforcementPaused(false);
  }, [mutateSettings]);
  const pauseEnforcement = resumeEnforcement;

  const activeStreak = streakRecord
    ? Math.max(streakRecord.currentStreak, calculateFocusStreak(weeklyUsageStats, trackedApps, streakRecord))
    : calculateFocusStreak(weeklyUsageStats, trackedApps);

  useEffect(() => {
    let active = true;
    const syncStreak = async () => {
      if (weeklyUsageStats.length > 0) {
        try {
          const loaded = streakRecordRef.current || (await StorageService.getFocusStreakRecord());
          if (!active) return;
          const updated = updateDurableStreakRecord(loaded, weeklyUsageStats, trackedApps);
          if (
            updated.currentStreak !== loaded.currentStreak ||
            updated.lastActiveDate !== loaded.lastActiveDate
          ) {
            await StorageService.saveFocusStreakRecord(updated);
          }
          if (active) {
            setStreakRecord(updated);
          }
        } catch (e) {
          console.warn("Failed to update durable streak on weekly stats change", e);
        }
      }
    };
    syncStreak();
    return () => {
      active = false;
    };
  }, [weeklyUsageStats, trackedApps]);

  useEffect(() => {
    if (activeStreak > 0 && streakRecord) {
      const lastCelebrated = streakRecord.highestMilestoneCelebrated || settings.lastCelebratedMilestone || 0;
      const newMilestone = checkNewStreakMilestone(activeStreak, lastCelebrated);
      if (newMilestone && newMilestone > lastCelebrated) {
        const updatedRecord = { ...streakRecord, highestMilestoneCelebrated: newMilestone };
        setStreakRecord(updatedRecord);
        StorageService.saveFocusStreakRecord(updatedRecord).catch(() => {});
        mutateSettings({ lastCelebratedMilestone: newMilestone }).catch(() => {});
      }
    }
  }, [activeStreak, streakRecord, settings.lastCelebratedMilestone, mutateSettings]);

  const contextValue = useMemo<AppContextType>(
    () => ({
      currentScreen,
      previousScreen,
      setCurrentScreen,
      trackedApps,
      settings,
      permissions,
      refreshPermissions,
      updateThemeMode,
      updateUserName,
      updateProfile,
      colorTheme,
      updateColorTheme,
      tokens,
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
      usageError,
      isInitialized,
      focusSession,
      startFocusSession,
      stopFocusSession,
      refreshFocusSession,
      updateCategoryLimit,
      activeStreak,
      bankingExclusions,
      setBankingExclusions,
      setBankingExclusion,
      toggleBankingExclusion,
      isEnforcementPaused,
      pauseEnforcement,
      resumeEnforcement,
      enforcementMode,
      updateEnforcementMode,
      dynamicIconEnabled,
      updateDynamicIconEnabled,
    }),
    [
      currentScreen,
      previousScreen,
      setCurrentScreen,
      trackedApps,
      settings,
      permissions,
      refreshPermissions,
      updateThemeMode,
      updateUserName,
      updateProfile,
      colorTheme,
      updateColorTheme,
      tokens,
      updateAutoCleanSetting,
      updateNotificationSetting,
      updateHapticSetting,
      updateDowntimeSetting,
      updateAppAllowance,
      addTrackedApp,
      unlockTrackedApp,
      removeTrackedApp,
      sysScheme,
      effectiveTheme,
      refreshData,
      todayDeviceUsage,
      todayTotalUsageMs,
      weeklyUsageStats,
      refreshUsageStats,
      usageError,
      isInitialized,
      focusSession,
      startFocusSession,
      stopFocusSession,
      refreshFocusSession,
      updateCategoryLimit,
      activeStreak,
      bankingExclusions,
      setBankingExclusions,
      setBankingExclusion,
      toggleBankingExclusion,
      isEnforcementPaused,
      pauseEnforcement,
      resumeEnforcement,
      enforcementMode,
      updateEnforcementMode,
      dynamicIconEnabled,
      updateDynamicIconEnabled,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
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
