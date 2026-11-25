export interface TrackedApp {
  packageName: string;
  appName: string;
  dailyLimitMs: number; // Set once per day, immutable after set
  usedTodayMs: number;
  isLocked: boolean;
  lockDate: string; // "YYYY-MM-DD" — the day this lock applies to
  category?: string;
  initialUsageMs?: number; // Device usage baseline at moment timer was configured
  lockExpirationTimestamp?: number; // Milliseconds epoch for 12:00 AM next day
  lockedAtTimestamp?: number; // Milliseconds epoch when app transitioned to locked
  scheduleType?: "everyday" | "weekdays" | "weekends";
  weekendLimitMs?: number;
  iconName?: string;
  iconBase64?: string;
  iconUri?: string;
}

export interface DowntimeConfig {
  enabled: boolean;
  startHour: number; // 0-23
  startMinute: number; // 0-59
  endHour: number; // 0-23
  endMinute: number; // 0-59
  activeDays: "everyday" | "weekdays" | "weekends";
}

export interface FocusSessionState {
  active: boolean;
  endTimestamp: number;
  durationMinutes: number;
}

export interface DailyMotivationState {
  dateStr: string;
  headline: string;
  message: string;
  category: string;
  deltaText?: string;
}

export type ColorTheme = "coral" | "ocean" | "glacier" | "mint" | "apricot";
export type AppearanceMode = "system" | "light" | "dark";
export type UserGender = "male" | "female";
export type EnforcementMode = "banking_safe" | "instant_accessibility";
export type AccessibilityServiceState = "ACTIVE" | "NEEDS_REBIND" | "DISABLED";

export interface AccessibilityServiceStatus {
  state: AccessibilityServiceState;
  enabledInSettings: boolean;
  boundInAm: boolean;
  instanceAlive: boolean;
  restrictedSettingsLikely: boolean;
}

export interface ExternalAccessibilityServiceInfo {
  id: string;
  packageName: string;
  label: string;
  capabilities: number;
}

export interface Settings {
  userName?: string;
  userGender?: UserGender;
  avatarId?: string;
  customAvatarUri?: string;
  themeMode: AppearanceMode; // default: "system"
  colorTheme?: ColorTheme; // default: "glacier"
  logoVersion?: "light" | "dark"; // default: "light"
  dynamicIconEnabled?: boolean; // default: false (opt-in to avoid launcher-switch kills)
  enforcementMode?: EnforcementMode; // default: "banking_safe"
  autoCleanUninstalled?: boolean; // default: true
  warningNotifications?: boolean; // default: true (5m remaining alert)
  lockoutNotifications?: boolean; // default: true (when app locks)
  midnightResetNotifications?: boolean; // default: true (12:00 AM reset summary)
  statusBarNotification?: boolean; // default: true (ongoing status bar indicator)
  hapticFeedback?: boolean; // default: true (tactile mechanical clicks & stamp thuds)
  downtime?: DowntimeConfig; // Scheduled Downtime ("Night Watch")
  categoryLimits?: Record<string, number>; // e.g. { SOCIAL: 7200000, GAMES: 3600000 }
  bankingExclusions?: string[]; // Package names excluded from blocking enforcement
  bankingExclusionsSeeded?: boolean; // True once initial auto-seed or explicit user edit completes
  enforcementPaused?: boolean; // Whether user intentionally paused accessibility enforcement for banking
  lastCelebratedMilestone?: number; // 7, 30, 100
  focusSession?: FocusSessionState;
  dailyMotivation?: DailyMotivationState;
}

export interface SystemDiagnostics {
  isAccessibilityActive: boolean;
  accessibilityState: AccessibilityServiceState;
  isMonitorServiceRunning: boolean;
  enforcementMode: EnforcementMode;
  canScheduleExactAlarms: boolean;
  isBatteryIgnored: boolean;
  isNotificationGranted: boolean;
  isDeviceAdminActive: boolean;
  nextMidnightTimestamp: number;
  otherEnabledAccessibilityServices: ExternalAccessibilityServiceInfo[];
  downtimeActive?: boolean;
  downtimeWindow?: string;
}

export interface InstalledAppInfo {
  packageName: string;
  appName: string;
  iconName?: string;
  category?: string;
  iconBase64?: string;
  iconUri?: string;
  usedTodayMs?: number;
}

export interface WeeklyStats {
  day: string; // "Mon", "Tue", etc.
  dateStr: string;
  totalUsageMs: number;
}

export type StorageMutationErrorCode =
  | "LOCKED"
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "STORAGE_ERROR";

export interface StorageMutationResult {
  success: boolean;
  code?: StorageMutationErrorCode;
  error?: string;
}

export type CategoryLimitUpdateResult = StorageMutationResult;

export interface FocusSessionActionResult {
  success: boolean;
  error?: string;
}

export interface DeviceAppUsage {
  packageName: string;
  appName: string;
  usedMs: number;
  openCount?: number;
  category?: string;
  iconBase64?: string;
  iconUri?: string;
}

export const MIN_DISPLAYED_APP_USAGE_MS = 60_000;
