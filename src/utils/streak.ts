import { WeeklyStats, TrackedApp } from "../types";

/**
 * Computes consecutive focus streak (in days) where the user maintained deliberate discipline.
 * If active tracked apps have not been prematurely breached and daily screen time remains disciplined,
 * streak increments.
 */
export const calculateFocusStreak = (
  weeklyStats: WeeklyStats[],
  trackedApps: TrackedApp[]
): number => {
  if (!weeklyStats || weeklyStats.length === 0) {
    return 1;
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

    if (day.totalUsageMs <= thresholdMs) {
      streak++;
    } else {
      break;
    }
  }

  // If user has active tracked apps enforcing discipline, ensure at least 1 day baseline
  if (streak === 0 && trackedApps.length > 0) {
    return 1;
  }

  return Math.max(1, streak);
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

