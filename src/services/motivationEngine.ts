import rawMessages from "../data/motivationMessages.json";
import { TrackedApp, WeeklyStats } from "../types";
import { sortCopy } from "../utils/sort";
import { checkNewStreakMilestone, StreakMilestone } from "../utils/streak";
import { getTodayDateString } from "./storage";

export type MotivationCategory =
  | "IMPROVED_MAJOR"
  | "IMPROVED_MINOR"
  | "DECLINED"
  | "CONSISTENT"
  | "FIRST_DAY"
  | "STREAK_MILESTONE"
  | "zen_reminder"
  | "stoic_wisdom";

export interface MotivationMessage {
  id: number;
  category: string;
  text: string;
}

export interface MotivationEvaluation {
  category: MotivationCategory;
  headline: string;
  message: string;
  deltaMs: number;
  deltaText: string;
  appName?: string;
  streakDays?: number;
  newMilestone?: StreakMilestone | null;
}

const messages: MotivationMessage[] = (rawMessages as { messages: MotivationMessage[] }).messages;

/**
 * Formats a millisecond duration into a clean compact string e.g. "45m" or "1h 15m".
 */
export const formatDeltaDuration = (ms: number): string => {
  const absMs = Math.abs(ms);
  const totalMinutes = Math.round(absMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (hours > 0 && mins > 0) {
    return `${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  return `${Math.max(1, mins)}m`;
};

/**
 * Selects a message for a given category and slots in template values.
 */
export const renderMotivationMessage = (
  category: string,
  params: { deltaText?: string; appName?: string; streak?: number }
): string => {
  const matching = messages.filter((m) => m.category === category);
  if (matching.length === 0) {
    return "Focus is the preservation of your finite hours.";
  }

  // Pick deterministically by local calendar day seed so it is consistent within a local day
  const todayParts = getTodayDateString().split("-").map(Number);
  const localDayMs =
    todayParts.length === 3
      ? Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2])
      : Date.now();
  const daySeed = Math.floor(localDayMs / 86400000);
  const index = daySeed % matching.length;
  let template = matching[index].text;

  const delta = params.deltaText || "30m";
  const app = params.appName || "apps";
  const streak = params.streak ? params.streak.toString() : "7";

  template = template.replace(/{delta}/g, delta);
  template = template.replace(/{appName}/g, app);
  template = template.replace(/{streak}/g, streak);

  return template;
};

/**
 * Compares today's usage against yesterday and 7-day average,
 * categorizing the behavior delta and returning a rendered insight.
 */
export const evaluateDailyBehavior = (
  todayUsageMs: number,
  yesterdayUsageMs: number,
  weeklyStats: WeeklyStats[],
  trackedApps: TrackedApp[] = [],
  currentStreak: number = 1,
  lastCelebratedMilestone: number = 0
): MotivationEvaluation => {
  // Check if a streak milestone was just achieved
  const newMilestone = checkNewStreakMilestone(currentStreak, lastCelebratedMilestone);
  if (newMilestone !== null) {
    const deltaText = formatDeltaDuration(Math.abs(todayUsageMs - yesterdayUsageMs));
    const message = renderMotivationMessage("STREAK_MILESTONE", { streak: newMilestone });
    return {
      category: "STREAK_MILESTONE",
      headline: `${newMilestone}-day streak`,
      message,
      deltaMs: 0,
      deltaText,
      streakDays: currentStreak,
      newMilestone,
    };
  }

  // First day check: no prior day stats
  const validHistory = weeklyStats.filter((w) => w.totalUsageMs > 0);
  if (validHistory.length <= 1 && yesterdayUsageMs <= 0) {
    const message = renderMotivationMessage("FIRST_DAY", {});
    return {
      category: "FIRST_DAY",
      headline: "Tracking started",
      message,
      deltaMs: 0,
      deltaText: "Day 1",
      streakDays: currentStreak,
    };
  }

  // Calculate 7-day average excluding today and zero-usage pre-install days
  const pastDays = weeklyStats.slice(0, -1).filter((d) => d.totalUsageMs > 0);
  const pastTotal = pastDays.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgMs = pastDays.length > 0 ? pastTotal / pastDays.length : yesterdayUsageMs;

  const diffYesterday = todayUsageMs - yesterdayUsageMs;
  const diffAvg = todayUsageMs - avgMs;

  // Find app with most noticeable usage delta if tracked apps are present
  let topApp: TrackedApp | undefined;
  if (trackedApps.length > 0) {
    topApp = sortCopy(trackedApps, (a, b) => b.usedTodayMs - a.usedTodayMs)[0];
  }
  const appName = topApp?.appName || "tracked apps";

  // Classification rules:
  // Improved Major: >= 20% or >= 30m reduction
  if (diffYesterday <= -30 * 60 * 1000 || diffAvg <= -30 * 60 * 1000) {
    const deltaMs = Math.abs(Math.min(diffYesterday, diffAvg));
    const deltaText = formatDeltaDuration(deltaMs);
    const message = renderMotivationMessage("IMPROVED_MAJOR", { deltaText, appName });
    return {
      category: "IMPROVED_MAJOR",
      headline: "Noticeably less screen time",
      message,
      deltaMs: -deltaMs,
      deltaText: `-${deltaText}`,
      appName,
      streakDays: currentStreak,
    };
  }

  // Improved Minor: 5m to 30m reduction
  if (diffYesterday <= -5 * 60 * 1000 || diffAvg <= -10 * 60 * 1000) {
    const deltaMs = Math.abs(Math.min(diffYesterday, diffAvg));
    const deltaText = formatDeltaDuration(deltaMs);
    const message = renderMotivationMessage("IMPROVED_MINOR", { deltaText, appName });
    return {
      category: "IMPROVED_MINOR",
      headline: "Steady progress",
      message,
      deltaMs: -deltaMs,
      deltaText: `-${deltaText}`,
      appName,
      streakDays: currentStreak,
    };
  }

  // Declined: >= 20m or >= 20% increase
  if (diffYesterday >= 20 * 60 * 1000 || diffAvg >= 25 * 60 * 1000) {
    const deltaMs = Math.max(diffYesterday, diffAvg);
    const deltaText = formatDeltaDuration(deltaMs);
    const message = renderMotivationMessage("DECLINED", { deltaText, appName });
    return {
      category: "DECLINED",
      headline: "Higher screen time",
      message,
      deltaMs,
      deltaText: `+${deltaText}`,
      appName,
      streakDays: currentStreak,
    };
  }

  // Consistent
  const deltaText = formatDeltaDuration(Math.abs(diffYesterday));
  const message = renderMotivationMessage("CONSISTENT", { appName });
  return {
    category: "CONSISTENT",
    headline: "Balanced pace",
    message,
    deltaMs: diffYesterday,
    deltaText: "Steady",
    appName,
    streakDays: currentStreak,
  };
};
