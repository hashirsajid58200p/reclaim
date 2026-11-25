import { WeeklyStats, TrackedApp } from "../types";
import { FocusStreakRecord, getTodayDateString } from "../services/storage";

/**
 * Computes consecutive focus streak (in days) where the user maintained deliberate discipline.
 * If active tracked apps have not been prematurely breached and daily screen time remains disciplined,
 * streak increments. Incorporates durable streak records so long-term milestones (30, 100 days)
 * are retained beyond the 7-day rolling window.
 */
export const calculateFocusStreak = (
  weeklyStats: WeeklyStats[],
  trackedApps: TrackedApp[],
  durableRecord?: FocusStreakRecord
): number => {
  const durableStreak = durableRecord?.currentStreak || 0;

  if (!weeklyStats || weeklyStats.length === 0) {
    return Math.max(1, durableStreak);
  }

  // Calculate 7-day average threshold
  const total = weeklyStats.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgMs = total / weeklyStats.length;
  // Threshold: usage below 1.25x average or under 5 hours per day is considered disciplined
  const thresholdMs = Math.max(avgMs * 1.25, 5 * 3600 * 1000);

  let streak = 0;

  // Traverse from today (last index) backward
  for (let i = weeklyStats.length - 1; i >= 0; i--) {
    const day = weeklyStats[i];
    // If today has 0 usage yet, don't break the streak
    if (i === weeklyStats.length - 1 && day.totalUsageMs === 0) {
      streak++;
      continue;
    }

    // Stop counting when a past day has no recorded usage history (pre-install empty days)
    if (i < weeklyStats.length - 1 && day.totalUsageMs <= 0) {
      break;
    }

    if (day.totalUsageMs <= thresholdMs) {
      streak++;
    } else {
      break;
    }
  }

  // If user has active tracked apps enforcing discipline, ensure at least 1 day baseline
  if (streak === 0 && trackedApps.length > 0) {
    streak = 1;
  }

  return Math.max(1, streak, durableStreak);
};

export const updateDurableStreakRecord = (
  record: FocusStreakRecord,
  weeklyStats: WeeklyStats[],
  trackedApps: TrackedApp[],
  todayStr: string = getTodayDateString()
): FocusStreakRecord => {
  if (!weeklyStats || weeklyStats.length < 2) {
    return record;
  }

  if (record.lastActiveDate === todayStr) {
    return record;
  }

  const parts = record.lastActiveDate.split("-").map(Number);
  const todayParts = todayStr.split("-").map(Number);
  let daysDiff = 1;
  if (parts.length === 3 && todayParts.length === 3) {
    const lastDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const todayDate = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);
    todayDate.setHours(0, 0, 0, 0);
    lastDate.setHours(0, 0, 0, 0);
    const msDiff = todayDate.getTime() - lastDate.getTime();
    daysDiff = Math.round(msDiff / (1000 * 60 * 60 * 24));
  }

  if (daysDiff === 1) {
    const total = weeklyStats.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
    const avgMs = weeklyStats.length > 0 ? total / weeklyStats.length : 0;
    const thresholdMs = Math.max(avgMs * 1.25, 5 * 3600 * 1000);
    const yesterdayUsage = weeklyStats.length >= 2 ? weeklyStats[weeklyStats.length - 2].totalUsageMs : 0;
    const compliant = yesterdayUsage <= thresholdMs;

    const newStreak = compliant ? record.currentStreak + 1 : 1;
    return {
      ...record,
      currentStreak: newStreak,
      lastActiveDate: todayStr,
      lastUpdatedTimestamp: Date.now(),
    };
  } else if (daysDiff > 1) {
    return {
      ...record,
      currentStreak: 1,
      lastActiveDate: todayStr,
      lastUpdatedTimestamp: Date.now(),
    };
  }

  return record;
};

export const STREAK_MILESTONES = [7, 30, 100] as const;
export type StreakMilestone = (typeof STREAK_MILESTONES)[number];

export interface MilestoneInfo {
  milestone: StreakMilestone;
  label: string;
  subtext: string;
}

/**
 * Checks if the user just crossed a milestone threshold that hasn't been celebrated yet.
 * Returns the milestone number (7, 30, 100) or null.
 */
export const checkNewStreakMilestone = (
  currentStreak: number,
  lastCelebrated: number = 0
): StreakMilestone | null => {
  for (let i = STREAK_MILESTONES.length - 1; i >= 0; i--) {
    const milestone = STREAK_MILESTONES[i];
    if (currentStreak >= milestone && lastCelebrated < milestone) {
      return milestone;
    }
  }
  return null;
};

/**
 * Returns the highest achieved milestone info for persistent stamp badge display.
 */
export const getAchievedMilestone = (
  currentStreak: number
): MilestoneInfo | null => {
  if (currentStreak >= 100) {
    return {
      milestone: 100,
      label: "100 DAYS // CENTURY",
      subtext: "UNBROKEN RESOLVE",
    };
  }
  if (currentStreak >= 30) {
    return {
      milestone: 30,
      label: "30 DAYS // MONTH",
      subtext: "IRON DISCIPLINE",
    };
  }
  if (currentStreak >= 7) {
    return {
      milestone: 7,
      label: "7 DAYS // WEEK",
      subtext: "INITIAL ANCHOR",
    };
  }
  return null;
};

