import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  TrackedApp,
  Settings,
  UserGender,
  StorageMutationResult,
  MIN_DISPLAYED_APP_USAGE_MS,
} from "../types";
import { NativeBridge } from "./nativeBridge";

export { MIN_DISPLAYED_APP_USAGE_MS };

const TRACKED_APPS_KEY = "tracked_apps";
const SETTINGS_KEY = "settings";
const ONBOARDING_COMPLETED_KEY = "onboarding_completed";
const SETUP_COMPLETED_KEY = "setup_completed";
const FOCUS_STREAK_KEY = "focus_streak_record";

export interface FocusStreakRecord {
  currentStreak: number;
  lastActiveDate: string;
  highestMilestoneCelebrated: number;
  lastUpdatedTimestamp?: number;
}

const SOCIAL_EXACT_PACKAGES = new Set([
  "com.ss.android.ugc.trill",
  "com.zhiliaoapp.musically",
  "com.zhiliaoapp.musically.go",
  "com.ss.android.ugc.aweme",
  "com.snapchat.android",
  "com.instagram.barcelona",
  "com.discord",
  "com.x.android",
  "com.bereal.ft",
  "xyz.blueskyweb.app",
  "org.thoughtcrime.securesms",
  "com.viber.voip",
  "jp.naver.line.android",
  "com.tencent.mm",
  "com.tumblr",
  "com.quora.android",
  "com.tinder",
  "com.bumble.app",
  "co.hinge.app",
  "com.kakao.talk",
  "org.joinmastodon.android",
  "com.vkontakte.android",
  "com.imo.android.imoim",
  "com.sina.weibo",
  "com.zhihu.android",
  "com.badoo.mobile",
  "com.grindrapp.android",
]);

const MEDIA_EXACT_PACKAGES = new Set([
  "com.disney.disneyplus",
  "com.wbd.stream",
  "com.hbo.hbonow",
  "com.hulu.plus",
  "com.soundcloud.android",
  "deezer.android.app",
  "com.aspiro.tidal",
  "com.pandora.android",
  "com.shazam.android",
  "com.apple.android.music",
  "com.amazon.avod.thirdpartyclient",
  "com.plexapp.android",
  "org.xbmc.kodi",
  "com.crunchyroll.crunchyroid",
  "tv.danmaku.bili",
  "com.dailymotion.dailymotion",
  "com.vimeo.android.videoapp",
  "com.audible.application",
  "com.amazon.kindle",
  "com.peacocktv.peacockandroid",
  "com.tubitv",
  "tv.pluto.android",
  "com.jiocinema.app",
  "com.sonyliv",
  "com.zee5.international",
  "au.com.shiftyjelly.pocketcasts",
  "com.google.android.apps.podcasts",
  "com.bandcamp.android",
  "com.bambuna.podcastaddict",
]);

const BROWSER_EXACT_PACKAGES = new Set([
  "com.microsoft.emmx",
  "org.mozilla.fenix",
  "org.mozilla.focus",
  "com.ucmobile.intl",
  "com.ecosia.android",
  "org.torproject.torbrowser",
  "com.kiwibrowser.browser",
  "com.vivaldi.browser",
  "com.yandex.browser",
  "com.sec.android.app.sbrowser",
  "com.transsion.phoenix",
  "com.naver.whale",
  "org.cromite.cromite",
  "com.cloudmosa.puffinfree",
]);

const GAME_PACKAGE_PREFIXES = [
  "com.supercell.",
  "com.tencent.ig",
  "com.pubg.",
  "com.activision.",
  "com.dts.freefire",
  "com.mojang.",
  "com.roblox.",
  "com.king.",
  "com.kiloo.",
  "com.mihoyo.",
  "com.hoyoverse.",
  "com.riotgames.",
  "com.mobile.legends",
  "com.nianticlabs.",
  "com.miniclip.",
  "com.ea.gp.",
  "com.innersloth.",
  "com.chess",
  "com.outfit7.",
  "com.zynga.",
  "com.playrix.",
  "com.rovio.",
  "com.gameloft.",
];

export const inferAppCategory = (
  packageName: string,
  existingCategory?: string
): "SOCIAL" | "GAMES" | "MEDIA" | "BROWSERS" | "TOOLS" => {
  const upper = (existingCategory || "").trim().toUpperCase();
  if (
    upper === "SOCIAL" ||
    upper === "GAMES" ||
    upper === "MEDIA" ||
    upper === "BROWSERS" ||
    upper === "TOOLS"
  ) {
    return upper;
  }
  const lower = packageName.toLowerCase();
  if (
    SOCIAL_EXACT_PACKAGES.has(lower) ||
    lower.includes("whatsapp") ||
    lower.includes("instagram") ||
    lower.includes("barcelona") ||
    lower.includes("twitter") ||
    lower.includes("facebook") ||
    lower.includes("snapchat") ||
    lower.includes("tiktok") ||
    lower.includes("musically") ||
    lower.includes("ugc.trill") ||
    lower.includes("telegram") ||
    lower.includes("reddit") ||
    lower.includes("discord") ||
    lower.includes("threads") ||
    lower.includes("linkedin") ||
    lower.includes("pinterest") ||
    lower.includes("messenger") ||
    lower.includes("mastodon") ||
    lower.includes("bsky") ||
    lower.includes("bluesky") ||
    lower.includes("tumblr") ||
    lower.includes("bereal") ||
    lower.includes("wechat") ||
    lower.includes("tencent.mm") ||
    lower.includes("com.viber") ||
    lower.includes("jp.naver.line") ||
    lower.includes("org.thoughtcrime.securesms")
  ) {
    return "SOCIAL";
  }
  if (
    MEDIA_EXACT_PACKAGES.has(lower) ||
    lower.includes("youtube") ||
    lower.includes("netflix") ||
    lower.includes("spotify") ||
    lower.includes("primevideo") ||
    lower.includes("hotstar") ||
    lower.includes("twitch") ||
    lower.includes("vlc") ||
    lower.includes("music") ||
    lower.includes("video") ||
    lower.includes("player") ||
    lower.includes("disney") ||
    lower.includes("hulu") ||
    lower.includes("hbomax") ||
    lower.includes("crunchyroll") ||
    lower.includes("soundcloud") ||
    lower.includes("audible") ||
    lower.includes("podcast") ||
    lower.includes("plex") ||
    lower.includes("mxtech")
  ) {
    return "MEDIA";
  }
  if (
    BROWSER_EXACT_PACKAGES.has(lower) ||
    lower.includes("chrome") ||
    lower.includes("firefox") ||
    lower.includes("browser") ||
    lower.includes("opera") ||
    lower.includes("brave") ||
    lower.includes("duckduckgo") ||
    lower.endsWith(".edge") ||
    lower.includes(".edge.") ||
    lower.includes("emmx") ||
    lower.includes("vivaldi") ||
    lower.includes("kiwi") ||
    lower.includes("torproject") ||
    lower.includes("ucmobile") ||
    lower.includes("org.mozilla")
  ) {
    return "BROWSERS";
  }
  if (
    lower.includes("game") ||
    GAME_PACKAGE_PREFIXES.some((prefix) => lower.startsWith(prefix)) ||
    lower.includes("supercell") ||
    lower.includes("king.") ||
    lower.includes("rovio") ||
    lower.includes("niantic") ||
    lower.includes("mojang") ||
    lower.includes("roblox") ||
    lower.includes("epicgames") ||
    lower.includes("tencent.ig") ||
    lower.includes("pubg") ||
    lower.includes("garena") ||
    lower.includes("mihoyo") ||
    lower.includes("hoyoverse") ||
    lower.includes("zynga") ||
    lower.includes("miniclip") ||
    lower.includes("gameloft") ||
    lower.includes("playrix") ||
    lower.includes("voodoo.") ||
    lower.includes("mobcontrol")
  ) {
    return "GAMES";
  }
  return "TOOLS";
};

export const isScheduleActiveToday = (
  scheduleType?: "everyday" | "weekdays" | "weekends",
  date: Date = new Date()
): boolean => {
  const day = date.getDay(); // 0 is Sunday, 6 is Saturday
  const isWeekend = day === 0 || day === 6;
  if (scheduleType === "weekdays") return !isWeekend;
  if (scheduleType === "weekends") return isWeekend;
  return true;
};

export const getEffectiveDailyLimitMs = (
  dailyLimitMs: number,
  weekendLimitMs?: number,
  date: Date = new Date()
): number => {
  const day = date.getDay();
  const isWeekend = day === 0 || day === 6;
  if (isWeekend && (weekendLimitMs ?? 0) > 0) {
    return weekendLimitMs!;
  }
  return dailyLimitMs;
};

/**
 * Returns whether a tracked app has reached or locked its daily limit for today.
 */
export const isTrackedAppLockedToday = (
  app: Pick<
    TrackedApp,
    "isLocked" | "scheduleType" | "dailyLimitMs" | "weekendLimitMs" | "usedTodayMs"
  >,
  date: Date = new Date()
): boolean => {
  if (app.isLocked) return true;
  const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs, date);
  return (
    isScheduleActiveToday(app.scheduleType, date) &&
    effectiveLimit > 0 &&
    (app.usedTodayMs || 0) >= effectiveLimit
  );
};

export const getTodayDateString = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getNextMidnightTimestamp = (): number => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const sanitizeUserGender = (gender: unknown): UserGender | undefined =>
  gender === "male" || gender === "female" ? gender : undefined;

const sanitizeOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
};

export const StorageService = {
  getNextMidnightTimestamp,

  async getSettings(): Promise<Settings> {
    const baseDefaults: Settings = {
      themeMode: "system",
      colorTheme: "glacier",
      logoVersion: "light",
      dynamicIconEnabled: false,
      enforcementMode: "banking_safe",
      hapticFeedback: true,
      statusBarNotification: true,
      bankingExclusions: [],
      enforcementPaused: false,
      downtime: { enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" },
    };

    try {
      const data = await AsyncStorage.getItem(SETTINGS_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        const validThemes = ["coral", "ocean", "glacier", "mint", "apricot"];
        const sanitizedTheme = validThemes.includes(parsed.colorTheme) ? parsed.colorTheme : "glacier";
        const sanitizedMode = parsed.enforcementMode === "instant_accessibility" ? "instant_accessibility" : "banking_safe";
        let resolvedExclusions: string[] = Array.isArray(parsed.bankingExclusions)
          ? parsed.bankingExclusions.filter((p: unknown): p is string => typeof p === "string" && p.length > 0)
          : [];
        let isSeeded = Boolean(parsed.bankingExclusionsSeeded) || resolvedExclusions.length > 0;
        let shouldPersist = false;

        // Night Watch migration: safely disable legacy scheduled downtime
        if (parsed.downtime?.enabled) {
          parsed.downtime = { ...parsed.downtime, enabled: false };
          NativeBridge.syncDowntimeSettings?.({ enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" });
          shouldPersist = true;
        }

        // First-init auto-seeding of detected banking/wallet/2FA packages if never user-configured
        if (!isSeeded) {
          try {
            const detected = await NativeBridge.getDetectedBankingPackages?.();
            if (Array.isArray(detected) && detected.length > 0) {
              resolvedExclusions = Array.from(new Set(detected));
              isSeeded = true;
              shouldPersist = true;
              NativeBridge.syncBankingExclusions?.(resolvedExclusions);
            }
          } catch {}
        }

        const result: Settings = {
          ...baseDefaults,
          ...parsed,
          userName: sanitizeOptionalString(parsed.userName),
          userGender: sanitizeUserGender(parsed.userGender),
          avatarId: sanitizeOptionalString(parsed.avatarId),
          customAvatarUri: sanitizeOptionalString(parsed.customAvatarUri),
          enforcementMode: sanitizedMode,
          dynamicIconEnabled: Boolean(parsed.dynamicIconEnabled),
          bankingExclusions: resolvedExclusions,
          bankingExclusionsSeeded: isSeeded,
          enforcementPaused: false,
          downtime: { enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" },
          colorTheme: sanitizedTheme,
        };

        if (shouldPersist) {
          try {
            await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(result));
          } catch {}
        }

        return result;
      }
    } catch (e) {
      console.error("Error reading settings", e);
    }

    try {
      const detected = await NativeBridge.getDetectedBankingPackages?.();
      if (Array.isArray(detected) && detected.length > 0) {
        const seededExclusions = Array.from(new Set(detected));
        const seededDefaults: Settings = {
          ...baseDefaults,
          bankingExclusions: seededExclusions,
          bankingExclusionsSeeded: true,
        };
        try {
          await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(seededDefaults));
        } catch {}
        NativeBridge.syncBankingExclusions?.(seededExclusions);
        return seededDefaults;
      }
    } catch {}

    return baseDefaults;
  },

  async saveSettings(settings: Settings): Promise<void> {
    const validThemes = ["coral", "ocean", "glacier", "mint", "apricot"];
    const sanitizedTheme = validThemes.includes(settings.colorTheme as any) ? settings.colorTheme : "glacier";
    const sanitizedMode = settings.enforcementMode === "instant_accessibility" ? "instant_accessibility" : "banking_safe";
    const sanitizedSettings: Settings = {
      ...settings,
      userName: sanitizeOptionalString(settings.userName),
      userGender: sanitizeUserGender(settings.userGender),
      avatarId: sanitizeOptionalString(settings.avatarId),
      customAvatarUri: sanitizeOptionalString(settings.customAvatarUri),
      enforcementMode: sanitizedMode,
      dynamicIconEnabled: Boolean(settings.dynamicIconEnabled),
      bankingExclusionsSeeded:
        settings.bankingExclusionsSeeded ??
        Boolean(settings.bankingExclusions && settings.bankingExclusions.length > 0),
      enforcementPaused: false,
      downtime: { enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" },
      colorTheme: sanitizedTheme,
    };
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizedSettings));
    NativeBridge.syncNotificationSettings?.(
      settings.warningNotifications !== false,
      settings.lockoutNotifications !== false,
      settings.midnightResetNotifications !== false,
      settings.statusBarNotification !== false
    );
    if (settings.downtime?.enabled) {
      NativeBridge.syncDowntimeSettings?.({ enabled: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0, activeDays: "everyday" });
    }
    NativeBridge.syncHapticSetting?.(settings.hapticFeedback !== false);
    if (settings.bankingExclusions) {
      NativeBridge.syncBankingExclusions?.(settings.bankingExclusions);
    }
    if (settings.categoryLimits) {
      NativeBridge.syncCategoryLimits?.(settings.categoryLimits);
    }
  },

  async getFocusStreakRecord(): Promise<FocusStreakRecord> {
    try {
      const data = await AsyncStorage.getItem(FOCUS_STREAK_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error("Error reading focus streak record", e);
    }
    return {
      currentStreak: 1,
      lastActiveDate: getTodayDateString(),
      highestMilestoneCelebrated: 0,
      lastUpdatedTimestamp: Date.now(),
    };
  },

  async saveFocusStreakRecord(record: FocusStreakRecord): Promise<void> {
    await AsyncStorage.setItem(FOCUS_STREAK_KEY, JSON.stringify(record));
  },

  async getTrackedApps(): Promise<TrackedApp[]> {
    try {
      const data = await AsyncStorage.getItem(TRACKED_APPS_KEY);
      const nativeApps = (await NativeBridge.getLockedApps?.()) || [];
      if (data) {
        const apps: TrackedApp[] = JSON.parse(data);
        const today = getTodayDateString();
        const now = Date.now();
        let mergedChanged = false;

        const byPackage = new Map<string, TrackedApp>();
        for (const app of apps) {
          const resolvedCategory = inferAppCategory(app.packageName, app.category);
          if (!app.category || app.category !== resolvedCategory) {
            mergedChanged = true;
          }
          byPackage.set(app.packageName, {
            ...app,
            category: resolvedCategory,
          });
        }

        for (const nativeApp of nativeApps) {
          const nativeIsFromToday =
            nativeApp.lockDate === today ||
            Boolean(nativeApp.lockExpirationTimestamp && nativeApp.lockExpirationTimestamp > now);
          const existing = byPackage.get(nativeApp.packageName);

          if (existing) {
            const nextLocked = Boolean(existing.isLocked || (nativeIsFromToday && nativeApp.isLocked));
            const nextUsed = nativeIsFromToday
              ? Math.max(existing.usedTodayMs || 0, nativeApp.usedTodayMs || 0)
              : existing.usedTodayMs;
            const nextLockDate = nativeIsFromToday && nativeApp.isLocked ? today : existing.lockDate;
            const nextExpiration =
              nativeIsFromToday && nativeApp.isLocked
                ? (nativeApp.lockExpirationTimestamp || getNextMidnightTimestamp())
                : existing.lockExpirationTimestamp;
            const nextCategory = inferAppCategory(
              existing.packageName,
              existing.category || nativeApp.category
            );

            if (
              nextLocked !== existing.isLocked ||
              nextUsed !== existing.usedTodayMs ||
              nextLockDate !== existing.lockDate ||
              nextExpiration !== existing.lockExpirationTimestamp ||
              nextCategory !== existing.category
            ) {
              mergedChanged = true;
              byPackage.set(nativeApp.packageName, {
                ...existing,
                isLocked: nextLocked,
                usedTodayMs: nextUsed,
                lockDate: nextLockDate,
                lockExpirationTimestamp: nextExpiration,
                lockedAtTimestamp:
                  nextLocked && !existing.isLocked
                    ? (nativeApp.lockedAtTimestamp || now)
                    : existing.lockedAtTimestamp,
                category: nextCategory,
              });
            }
          } else if (nativeIsFromToday && nativeApp.isLocked) {
            mergedChanged = true;
            byPackage.set(nativeApp.packageName, {
              ...nativeApp,
              lockDate: today,
              lockExpirationTimestamp: nativeApp.lockExpirationTimestamp || getNextMidnightTimestamp(),
              category: inferAppCategory(nativeApp.packageName, nativeApp.category),
            });
          }
        }

        const mergedApps = [...byPackage.values()];
        const currentApps = await StorageService.applyMidnightResetIfNeeded(mergedApps);
        if (mergedChanged && currentApps === mergedApps) {
          await StorageService.saveTrackedApps(currentApps);
        }
        return currentApps;
      }
      const backfilledNative = nativeApps.map((app) => ({
        ...app,
        category: inferAppCategory(app.packageName, app.category),
      }));
      return await StorageService.applyMidnightResetIfNeeded(backfilledNative);
    } catch (e) {
      console.error("Error reading tracked apps", e);
      throw new Error("Saved app limits could not be loaded. Your existing native locks remain active.");
    }
  },

  async saveTrackedApps(apps: TrackedApp[]): Promise<void> {
    await AsyncStorage.setItem(TRACKED_APPS_KEY, JSON.stringify(apps));
  },

  /**
   * Checks if date has changed (midnight pass).
   * Resets usedTodayMs = 0, isLocked = false, updates lockDate to today.
   * Keeps dailyLimitMs intact.
   */
  async applyMidnightResetIfNeeded(apps: TrackedApp[]): Promise<TrackedApp[]> {
    const today = getTodayDateString();
    const now = Date.now();
    let modified = false;

    const updatedApps = apps.map((app) => {
      const resolvedCategory = inferAppCategory(app.packageName, app.category);
      const categoryChanged = !app.category || app.category !== resolvedCategory;

      // Backfill retroactive lockExpirationTimestamp if missing or 0 on locked app
      let expiration = app.lockExpirationTimestamp;
      if (app.isLocked && (!expiration || expiration <= 0)) {
        modified = true;
        if (app.lockDate) {
          const parts = app.lockDate.split("-").map(Number);
          if (parts.length === 3) {
            const lockDateObj = new Date(parts[0], parts[1] - 1, parts[2]);
            lockDateObj.setDate(lockDateObj.getDate() + 1);
            lockDateObj.setHours(0, 0, 0, 0);
            expiration = lockDateObj.getTime();
          } else {
            expiration = getNextMidnightTimestamp();
          }
        } else {
          expiration = getNextMidnightTimestamp();
        }
      } else if (!app.isLocked && expiration && expiration > 0) {
        expiration = 0;
        modified = true;
      }

      const isExpired = Boolean(expiration && now >= expiration);
      const isNewDay = app.lockDate !== today;

      if (isNewDay || isExpired) {
        modified = true;
        return {
          ...app,
          category: resolvedCategory,
          usedTodayMs: 0,
          initialUsageMs: 0,
          isLocked: false,
          lockDate: today,
          lockExpirationTimestamp: 0,
          lockedAtTimestamp: undefined,
        };
      }

      if (categoryChanged || expiration !== app.lockExpirationTimestamp) {
        modified = true;
        return {
          ...app,
          category: resolvedCategory,
          lockExpirationTimestamp: expiration,
        };
      }

      return app;
    });

    if (modified) {
      await StorageService.saveTrackedApps(updatedApps);
      NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updatedApps));
      return updatedApps;
    }
    return apps;
  },

  /**
   * Compares stored locked apps against installed app package names.
   * If a locked app is no longer installed, removes it from AsyncStorage.
   */
  async cleanUninstalledTrackedApps(installedPackageNames: string[]): Promise<TrackedApp[]> {
    if (!installedPackageNames || installedPackageNames.length === 0) {
      return StorageService.getTrackedApps();
    }
    const settings = await StorageService.getSettings();
    if (settings.autoCleanUninstalled === false) {
      return StorageService.getTrackedApps();
    }
    const apps = await StorageService.getTrackedApps();
    const installedSet = new Set(installedPackageNames);

    const validApps = apps.filter(
      (app) => app.packageName.startsWith("custom.") || installedSet.has(app.packageName)
    );

    if (validApps.length !== apps.length) {
      await StorageService.saveTrackedApps(validApps);
    }
    return validApps;
  },

  async addTrackedApp(
    packageName: string,
    appName: string,
    dailyLimitMs: number,
    category?: string,
    iconName?: string,
    iconBase64?: string,
    iconUri?: string,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ): Promise<StorageMutationResult> {
    try {
      const apps = await StorageService.getTrackedApps();
      const today = getTodayDateString();

      const existing = apps.find((a) => a.packageName === packageName);
      if (existing) {
        return {
          success: false,
          code: "LOCKED",
          error: "This app already has a lock set for today and cannot be modified.",
        };
      }

      let initialUsage = 0;
      if (!packageName.startsWith("custom.")) {
        try {
          initialUsage = await NativeBridge.getTodayUsageStats(packageName);
        } catch {
          return {
            success: false,
            code: "PERMISSION_DENIED",
            error: "Usage could not be read. Enable usage access and try again.",
          };
        }
      }

      const resolvedCategory = inferAppCategory(packageName, category);
      const resolvedSchedule = scheduleType || "everyday";
      const resolvedWeekendLimit = weekendLimitMs || 0;
      const effectiveLimit = getEffectiveDailyLimitMs(dailyLimitMs, resolvedWeekendLimit);
      const shouldLockImmediately =
        isScheduleActiveToday(resolvedSchedule) &&
        effectiveLimit > 0 &&
        initialUsage >= effectiveLimit;
      const nextMidnight = getNextMidnightTimestamp();

      const newApp: TrackedApp = {
        packageName,
        appName,
        dailyLimitMs,
        usedTodayMs: initialUsage,
        initialUsageMs: 0,
        isLocked: shouldLockImmediately,
        lockDate: today,
        lockedAtTimestamp: shouldLockImmediately ? Date.now() : undefined,
        lockExpirationTimestamp: shouldLockImmediately ? nextMidnight : 0,
        category: resolvedCategory,
        iconName,
        iconBase64,
        iconUri,
        scheduleType: resolvedSchedule,
        weekendLimitMs: resolvedWeekendLimit,
      };

      const updated = [...apps, newApp];
      await StorageService.saveTrackedApps(updated);
      NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updated));
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        code: "STORAGE_ERROR",
        error: e instanceof Error ? e.message : "Could not save app limit.",
      };
    }
  },

  async updateAppUsage(packageName: string, currentDeviceUsageMs: number): Promise<TrackedApp[]> {
    const apps = await StorageService.getTrackedApps();
    const updated = apps.map((app) => {
      if (app.packageName === packageName) {
        const rawInitial = app.initialUsageMs || 0;
        const effectiveInitial = currentDeviceUsageMs >= rawInitial ? rawInitial : 0;
        const elapsed = Math.max(app.usedTodayMs || 0, Math.max(0, currentDeviceUsageMs - effectiveInitial));
        const scheduleActive = isScheduleActiveToday(app.scheduleType);
        const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
        const shouldLock = scheduleActive && effectiveLimit > 0 && elapsed >= effectiveLimit;
        const lockChanged = !app.isLocked && shouldLock;
        const nextLocked = app.isLocked || shouldLock;
        return {
          ...app,
          usedTodayMs: elapsed,
          isLocked: nextLocked,
          lockedAtTimestamp: lockChanged ? Date.now() : app.lockedAtTimestamp,
          lockExpirationTimestamp: nextLocked ? (app.lockExpirationTimestamp || getNextMidnightTimestamp()) : 0,
        };
      }
      return app;
    });
    await StorageService.saveTrackedApps(updated);
    return updated;
  },

  async unlockTrackedApp(packageName: string): Promise<{ success: boolean; error?: string }> {
    const apps = await StorageService.getTrackedApps();
    const target = apps.find((a) => a.packageName === packageName);
    if (!target) {
      return { success: false, error: "App not found." };
    }

    const today = getTodayDateString();
    const now = Date.now();
    const isToday = target.lockDate === today;

    // Strict Rule: If locked today and lock expiration has NOT elapsed, refuse unlock
    if (target.isLocked && isToday && target.lockExpirationTimestamp && now < target.lockExpirationTimestamp) {
      return {
        success: false,
        error: "This application is locked and cannot be unlocked until midnight in accordance with Reclaim rules.",
      };
    }

    // Call native unlock to verify against native source of truth
    try {
      const nativeOk = await NativeBridge.unlockPackage(packageName);
      if (!nativeOk) {
        return {
          success: false,
          error: "Native security policy prevented unlocking before expiration.",
        };
      }
    } catch (e: any) {
      return {
        success: false,
        error: e?.message || "Cannot unlock before lock period completes.",
      };
    }

    // Remove from tracked_apps and sync across systems
    const updated = apps.filter((a) => a.packageName !== packageName);
    await StorageService.saveTrackedApps(updated);
    NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updated));

    return { success: true };
  },

  async updateTrackedAppAllowance(
    packageName: string,
    newDailyLimitMs: number,
    scheduleType?: "everyday" | "weekdays" | "weekends",
    weekendLimitMs?: number
  ): Promise<StorageMutationResult> {
    try {
      const apps = await StorageService.getTrackedApps();
      const existingIndex = apps.findIndex((a) => a.packageName === packageName);
      if (existingIndex === -1) {
        return { success: false, code: "NOT_FOUND", error: "App is not tracked." };
      }
      const app = apps[existingIndex];
      let liveUsage = app.usedTodayMs || 0;
      if (!packageName.startsWith("custom.")) {
        try {
          liveUsage = await NativeBridge.getTodayUsageStats(packageName);
        } catch {
          return {
            success: false,
            code: "PERMISSION_DENIED",
            error: "Usage could not be read. Enable usage access to modify limits.",
          };
        }
      }
      const rawInitial = app.initialUsageMs || 0;
      const effectiveInitial = liveUsage >= rawInitial ? rawInitial : 0;
      const elapsed = Math.max(app.usedTodayMs || 0, Math.max(0, liveUsage - effectiveInitial));
      const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
      const exhausted = isScheduleActiveToday(app.scheduleType) &&
        effectiveLimit > 0 && elapsed >= effectiveLimit;
      if (app.isLocked || exhausted) {
        return {
          success: false,
          code: "LOCKED",
          error: "Locked apps cannot be modified until 12:00 AM.",
        };
      }
      const nextSchedule = scheduleType ?? app.scheduleType ?? "everyday";
      const nextWeekendLimit = weekendLimitMs !== undefined ? weekendLimitMs : 0;
      const nextEffectiveLimit = getEffectiveDailyLimitMs(newDailyLimitMs, nextWeekendLimit);
      const nowLocked = isScheduleActiveToday(nextSchedule) && nextEffectiveLimit > 0 && elapsed >= nextEffectiveLimit;
      apps[existingIndex] = {
        ...app,
        dailyLimitMs: newDailyLimitMs,
        usedTodayMs: elapsed,
        scheduleType: nextSchedule,
        weekendLimitMs: nextWeekendLimit,
        isLocked: nowLocked,
        lockedAtTimestamp: nowLocked ? (app.lockedAtTimestamp || Date.now()) : undefined,
        lockExpirationTimestamp: nowLocked ? getNextMidnightTimestamp() : 0,
      };
      await StorageService.saveTrackedApps(apps);
      NativeBridge.syncLockedAppsToNative?.(JSON.stringify(apps));
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        code: "STORAGE_ERROR",
        error: e instanceof Error ? e.message : "Failed to update allowance",
      };
    }
  },

  /**
   * Removes a tracked app before it is locked.
   * If the app is actively locked, rejects removal with an error to preserve the immutable lock rule.
   */
  async removeTrackedApp(packageName: string): Promise<StorageMutationResult> {
    try {
      const apps = await StorageService.getTrackedApps();
      const app = apps.find((a) => a.packageName === packageName);
      if (!app) {
        return { success: false, code: "NOT_FOUND", error: "App is not tracked." };
      }

      const now = Date.now();
      const isExpired = Boolean(app.lockExpirationTimestamp && now >= app.lockExpirationTimestamp);
      let liveUsage = app.usedTodayMs || 0;
      if (!packageName.startsWith("custom.")) {
        try {
          liveUsage = await NativeBridge.getTodayUsageStats(packageName);
        } catch {
          return {
            success: false,
            code: "PERMISSION_DENIED",
            error: "Usage could not be read. Enable usage access to modify limits.",
          };
        }
      }
      const rawInitial = app.initialUsageMs || 0;
      const effectiveInitial = liveUsage >= rawInitial ? rawInitial : 0;
      const elapsed = Math.max(app.usedTodayMs || 0, Math.max(0, liveUsage - effectiveInitial));
      const effectiveLimit = getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs);
      const exhausted = isScheduleActiveToday(app.scheduleType) &&
        effectiveLimit > 0 && elapsed >= effectiveLimit;
      const currentlyLocked = !isExpired && (app.isLocked || exhausted);

      if (currentlyLocked) {
        return {
          success: false,
          code: "LOCKED",
          error: "This application is locked and cannot be removed until midnight in accordance with Reclaim rules.",
        };
      }

      const updated = apps.filter((a) => a.packageName !== packageName);
      await StorageService.saveTrackedApps(updated);
      NativeBridge.syncLockedAppsToNative?.(JSON.stringify(updated));

      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        code: "STORAGE_ERROR",
        error: e instanceof Error ? e.message : "Failed to remove tracked app.",
      };
    }
  },

  async isOnboardingCompleted(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
      return val === "true";
    } catch {
      return false;
    }
  },

  async setOnboardingCompleted(completed: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, completed ? "true" : "false");
    } catch (e) {
      console.error("Error saving onboarding state", e);
      throw e;
    }
  },

  async hasSetupCompleted(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(SETUP_COMPLETED_KEY);
      return val === "true";
    } catch {
      return false;
    }
  },

  async setSetupCompleted(completed: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(SETUP_COMPLETED_KEY, completed ? "true" : "false");
    } catch (e) {
      console.error("Error saving setup state", e);
    }
  },
};
