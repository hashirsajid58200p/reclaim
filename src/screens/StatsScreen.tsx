import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Modal as RNModal,
  Animated,
  TouchableWithoutFeedback,
} from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { NativeBridge } from "../services/nativeBridge";
import { WeeklyStats } from "../types";
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Share2,
  Copy,
  FileText,
  CheckCircle2,
  X,
  Calendar,
  Award,
} from "lucide-react-native";
import { ExportService } from "../services/exportService";
import { calculateFocusStreak, getAchievedMilestone } from "../utils/streak";
import { HapticsService } from "../services/haptics";

interface DayAppUsage {
  packageName: string;
  appName: string;
  usedMs: number;
  iconBase64?: string;
  iconUri?: string;
}

const formatHoursVal = (ms: number) => {
  const hours = (ms / (1000 * 3600)).toFixed(1);
  return `${hours}h`;
};

interface ActivityBarProps {
  item: { day: string; totalUsageMs: number };
  idx: number;
  targetHeightPx: number;
  isSelected: boolean;
  dayOffsetForBar: number;
  isLocked: boolean;
  isDark: boolean;
  onSelect: (offset: number) => void;
}

const ActivityBar: React.FC<ActivityBarProps> = ({
  item,
  idx,
  targetHeightPx,
  isSelected,
  dayOffsetForBar,
  isLocked,
  isDark,
  onSelect,
}) => {
  const heightAnim = useRef(new Animated.Value(6)).current;
  const selectScaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    heightAnim.setValue(6);
    const delay = idx * 25;
    const timer = setTimeout(() => {
      Animated.timing(heightAnim, {
        toValue: targetHeightPx,
        duration: 220,
        useNativeDriver: false,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [targetHeightPx, idx]);

  useEffect(() => {
    if (isSelected) {
      selectScaleAnim.setValue(0.95);
      Animated.spring(selectScaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 140,
        useNativeDriver: true,
      }).start();
    }
  }, [isSelected]);

  let barBgColor = isDark ? "#242C32" : "#EEF1F4";
  if (isSelected) {
    barBgColor = isDark ? "#91C8BE" : "#2F6F68";
  } else if (isLocked) {
    barBgColor = isDark ? "#F0ADB3" : "#A33D45";
  }

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onSelect(dayOffsetForBar)}
      accessibilityRole="button"
      accessibilityLabel={`${item.day}: ${formatHoursVal(item.totalUsageMs)}`}
      className="flex-col items-center flex-1"
    >
      <View className="w-full h-36 justify-end items-center px-1">
        <Text
          numberOfLines={1}
          className={`font-mono text-[11px] text-center mb-1.5 ${
            isSelected
              ? isDark
                ? "text-[#EDF1F4] font-mono-bold"
                : "text-[#172027] font-mono-bold"
              : isDark
              ? "text-[#B1BDC6]"
              : "text-[#53616C]"
          }`}
        >
          {formatHoursVal(item.totalUsageMs)}
        </Text>

        <Animated.View
          style={{
            height: heightAnim,
            backgroundColor: barBgColor,
            borderTopLeftRadius: 6,
            borderTopRightRadius: 6,
          }}
          className="w-full"
        />
      </View>

      <Animated.View
        style={{ transform: [{ scale: isSelected ? selectScaleAnim : 1 }] }}
        className="items-center mt-2"
      >
        <Text
          className={`text-[12px] ${
            isSelected
              ? "font-body-semibold text-[#172027] dark:text-[#EDF1F4]"
              : "font-body text-[#53616C] dark:text-[#B1BDC6]"
          }`}
        >
          {item.day}
        </Text>
        {isSelected ? (
          <View className="w-1.5 h-1.5 rounded-full bg-[#2F6F68] dark:bg-[#91C8BE] mt-1" />
        ) : (
          <View className="w-1.5 h-1.5 mt-1" />
        )}
      </Animated.View>
    </TouchableOpacity>
  );
};

export const StatsScreen: React.FC = () => {
  const {
    effectiveTheme,
    todayDeviceUsage,
    todayTotalUsageMs,
    weeklyUsageStats,
    trackedApps,
    refreshUsageStats,
  } = useApp();
  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDF1F4" : "#172027";

  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [historicalDayApps, setHistoricalDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [monthlyStats, setMonthlyStats] = useState<
    Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number }>
  >([]);
  const [selectedMonthlyIndex, setSelectedMonthlyIndex] = useState<number | null>(null);

  useEffect(() => {
    if (viewMode === "monthly") {
      NativeBridge.getMonthlyUsageStats().then((data) => {
        if (data && data.length > 0) {
          setMonthlyStats(data);
          setSelectedMonthlyIndex(data.length - 1);
        }
      });
    }
  }, [viewMode]);

  useEffect(() => {
    refreshUsageStats();
    const interval = setInterval(refreshUsageStats, 4000);
    return () => clearInterval(interval);
  }, [refreshUsageStats]);

  useEffect(() => {
    if (selectedDayOffset === 0) {
      setIsLoadingHistorical(false);
      return;
    }

    let isMounted = true;
    setIsLoadingHistorical(true);
    setHistoricalDayApps([]);

    NativeBridge.getDayUsageStats(selectedDayOffset)
      .then((data) => {
        if (isMounted) {
          if (data && data.length > 0) {
            const sorted = [...data].sort((a, b) => b.usedMs - a.usedMs);
            setHistoricalDayApps(sorted);
          } else {
            setHistoricalDayApps([]);
          }
          setIsLoadingHistorical(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setHistoricalDayApps([]);
          setIsLoadingHistorical(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedDayOffset]);

  const dayApps: DayAppUsage[] =
    selectedDayOffset === 0
      ? todayDeviceUsage.map((d) => ({
          packageName: d.packageName,
          appName: d.appName,
          usedMs: d.usedMs,
          iconUri: d.iconUri,
          iconBase64: d.iconBase64,
        }))
      : historicalDayApps;

  const activeWeeklyStats: WeeklyStats[] =
    weeklyUsageStats.length === 7
      ? weeklyUsageStats.map((item, idx) => {
          if (idx === 6 && todayTotalUsageMs > 0) {
            return { ...item, totalUsageMs: todayTotalUsageMs };
          }
          return item;
        })
      : (() => {
          const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          const fallback: WeeklyStats[] = [];
          for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            fallback.push({
              day: dayNames[d.getDay()],
              dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
              totalUsageMs: i === 0 ? todayTotalUsageMs : 0,
            });
          }
          return fallback;
        })();

  const totalWeeklyMs = activeWeeklyStats.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const weeklyAverageMs = totalWeeklyMs / 7;
  const maxUsage = Math.max(1, ...activeWeeklyStats.map((w) => w.totalUsageMs));
  const streakDays = calculateFocusStreak(activeWeeklyStats, trackedApps);
  const milestone = getAchievedMilestone(streakDays);

  const getSelectedDayLabel = () => {
    if (selectedDayOffset === 0) return "Today";
    if (selectedDayOffset === -1) return "Yesterday";
    const d = new Date();
    d.setDate(d.getDate() + selectedDayOffset);
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  const selectedIndex = 6 + selectedDayOffset;
  const selectedDayTotalMs =
    selectedDayOffset === 0
      ? todayTotalUsageMs
      : dayApps.reduce((acc, curr) => acc + curr.usedMs, 0) ||
        (activeWeeklyStats[selectedIndex]?.totalUsageMs ?? 0);

  const formatHours = (ms: number) => {
    const hours = (ms / (1000 * 3600)).toFixed(1);
    return `${hours}h`;
  };

  const formatMs = (ms: number) => {
    const totalMinutes = Math.round(ms / (1000 * 60));
    const hours = Math.floor(totalMinutes / 60);
    const minsRem = totalMinutes % 60;
    if (hours > 0) {
      return `${hours}h ${minsRem}m`;
    }
    return `${minsRem}m`;
  };

  const handleExport = () => {
    HapticsService.tick();
    setShowExportModal(true);
  };

  const handleCopyClipboard = async () => {
    setShowExportModal(false);
    const success = await ExportService.copyLedgerToClipboard({
      trackedApps,
      weeklyUsage: activeWeeklyStats,
      streakDays,
    });
    if (success) {
      HapticsService.tick();
      setExportFeedback("Report copied to clipboard");
      setTimeout(() => setExportFeedback(null), 3500);
    }
  };

  const handleSharePdf = async () => {
    HapticsService.tick();
    setShowExportModal(false);
    await ExportService.shareLedgerAsPdf(
      {
        trackedApps,
        weeklyUsage: activeWeeklyStats,
        streakDays,
      },
      effectiveTheme
    );
  };

  return (
    <View className="flex-1 bg-[#F7F8FA] dark:bg-[#121619]">
      <NavigationHeader
        title="Usage stats"
        showBack
        rightAction={
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleExport}
            accessibilityRole="button"
            accessibilityLabel="Export usage report"
            className="w-10 h-10 rounded-[10px] border border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] items-center justify-center"
          >
            <Share2 size={16} color={iconColor} strokeWidth={2} />
          </TouchableOpacity>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        className="px-5 pt-4 flex-1"
      >
        {/* Feedback Banner */}
        {exportFeedback && (
          <View className="flex-row items-center gap-2 border border-[#2F6F68]/30 dark:border-[#91C8BE]/30 bg-[#E3EFEC] dark:bg-[#213C37] p-3 mb-4 rounded-[10px]">
            <CheckCircle2 size={16} color={isDark ? "#91C8BE" : "#2F6F68"} strokeWidth={2} />
            <Text className="font-body-semibold text-[13px] text-[#244F49] dark:text-[#C4E8DF] flex-1">
              {exportFeedback}
            </Text>
          </View>
        )}

        {/* Milestone Banner */}
        {milestone && (
          <View className="mb-4 p-3.5 border border-[#91C8BE]/30 dark:border-[#91C8BE]/20 bg-[#E3EFEC] dark:bg-[#213C37] rounded-[12px] flex-row items-center gap-3">
            <View className="w-9 h-9 rounded-full bg-[#2F6F68] dark:bg-[#91C8BE] items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#102A26" : "#FFFFFF"} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-[13px] text-[#244F49] dark:text-[#C4E8DF]">
                {milestone.milestone}-day milestone achieved
              </Text>
              <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
                {milestone.label}
              </Text>
            </View>
          </View>
        )}

        {/* View Toggle (7-Day vs Monthly) */}
        <View className="flex-row border border-[#DCE2E7] dark:border-[#35424B] rounded-[10px] overflow-hidden mb-5 bg-[#EEF1F4] dark:bg-[#20282E] p-1 gap-1">
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              HapticsService.tick();
              setViewMode("weekly");
            }}
            className={`flex-1 py-2 rounded-[8px] items-center justify-center ${
              viewMode === "weekly"
                ? "bg-white dark:bg-[#1B2126] shadow-sm"
                : "bg-transparent"
            }`}
          >
            <Text
              className={`text-[13px] ${
                viewMode === "weekly"
                  ? "font-body-semibold text-[#172027] dark:text-[#EDF1F4]"
                  : "font-body text-[#53616C] dark:text-[#B1BDC6]"
              }`}
            >
              7-Day overview
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              HapticsService.tick();
              setViewMode("monthly");
            }}
            className={`flex-1 py-2 rounded-[8px] items-center justify-center ${
              viewMode === "monthly"
                ? "bg-white dark:bg-[#1B2126] shadow-sm"
                : "bg-transparent"
            }`}
          >
            <Text
              className={`text-[13px] ${
                viewMode === "monthly"
                  ? "font-body-semibold text-[#172027] dark:text-[#EDF1F4]"
                  : "font-body text-[#53616C] dark:text-[#B1BDC6]"
              }`}
            >
              Monthly heatmap
            </Text>
          </TouchableOpacity>
        </View>

        {viewMode === "monthly" ? (
          <Card className="p-4 mb-5 border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
            <View className="flex-row items-center justify-between mb-3 px-1">
              <View className="flex-row items-center gap-2">
                <Calendar size={16} color={iconColor} strokeWidth={2} />
                <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
                  28-Day activity heatmap
                </Text>
              </View>
            </View>

            {/* Day of week headers */}
            <View className="flex-row justify-between mb-2 px-1">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <View key={`dow-${i}`} className="flex-1 items-center">
                  <Text className="font-body text-[11px] text-[#53616C] dark:text-[#B1BDC6]">
                    {d}
                  </Text>
                </View>
              ))}
            </View>

            {/* 28-day grid */}
            <View className="flex-row flex-wrap justify-between gap-y-2">
              {monthlyStats.map((item, idx) => {
                const isSelected = selectedMonthlyIndex === idx;
                const hoursVal = item.totalUsageMs / (1000 * 3600);
                let heatClass = "border border-[#DCE2E7] dark:border-[#35424B] bg-[#F7F8FA] dark:bg-[#151A1E]";

                if (item.totalUsageMs > 0) {
                  if (hoursVal < 1.0) {
                    heatClass = isDark
                      ? "bg-[#213C37] border-[#2F6F68]"
                      : "bg-[#E3EFEC] border-[#ADCBC5]";
                  } else if (hoursVal < 2.5) {
                    heatClass = isDark
                      ? "bg-[#356F66] border-[#53988D]"
                      : "bg-[#91C8BE] border-[#7BB8AD]";
                  } else if (hoursVal < 4.0) {
                    heatClass = isDark
                      ? "bg-[#67A89D] border-[#7BB8AD]"
                      : "bg-[#3E7D76] border-[#2F6F68]";
                  } else {
                    heatClass = isDark
                      ? "bg-[#91C8BE] border-[#C4E8DF]"
                      : "bg-[#2F6F68] border-[#102A26]";
                  }
                }

                return (
                  <TouchableOpacity
                    key={`month-${idx}`}
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      setSelectedMonthlyIndex(idx);
                    }}
                    style={{ width: "13%" }}
                    className={`aspect-square items-center justify-center rounded-[6px] ${heatClass} ${
                      isSelected ? "border-2 border-[#172027] dark:border-[#EDF1F4]" : ""
                    }`}
                  >
                    <Text
                      className={`text-[11px] ${
                        isSelected
                          ? "font-body-semibold text-[#172027] dark:text-[#EDF1F4]"
                          : hoursVal >= 2.5
                          ? "font-body-semibold text-white dark:text-[#102A26]"
                          : "font-body text-[#172027] dark:text-[#EDF1F4]"
                      }`}
                    >
                      {item.dayOfMonth || idx + 1}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Selected Month Detail */}
            {selectedMonthlyIndex !== null && monthlyStats[selectedMonthlyIndex] && (
              <View className="mt-4 pt-3 border-t border-[#DCE2E7] dark:border-[#35424B] flex-row items-center justify-between px-1">
                <View>
                  <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
                    Selected day
                  </Text>
                  <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4] mt-0.5">
                    {monthlyStats[selectedMonthlyIndex].dateStr} ({monthlyStats[selectedMonthlyIndex].day})
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
                    Screen time
                  </Text>
                  <Text className="font-mono-bold text-[16px] text-[#172027] dark:text-[#EDF1F4] mt-0.5">
                    {formatHoursVal(monthlyStats[selectedMonthlyIndex].totalUsageMs)}
                  </Text>
                </View>
              </View>
            )}
          </Card>
        ) : (
          <>
            {/* Date Selector Navigation */}
            <View className="flex-row items-center justify-between border border-[#DCE2E7] dark:border-[#35424B] p-2 bg-white dark:bg-[#1B2126] rounded-[12px] mb-4 gap-2 shadow-sm">
              <TouchableOpacity
                activeOpacity={0.7}
                disabled={selectedDayOffset <= -6}
                onPress={() => {
                  HapticsService.tick();
                  setSelectedDayOffset((prev) => Math.max(-6, prev - 1));
                }}
                className={`w-9 h-9 rounded-[8px] border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center shrink-0 ${
                  selectedDayOffset <= -6 ? "opacity-30" : "bg-[#F7F8FA] dark:bg-[#20282E]"
                }`}
              >
                <ChevronLeft size={18} color={iconColor} strokeWidth={2} />
              </TouchableOpacity>

              <View className="flex-col items-center flex-1 min-w-0 px-2">
                <Text
                  numberOfLines={1}
                  className="font-body-semibold text-[15px] text-[#172027] dark:text-[#EDF1F4] text-center"
                >
                  {getSelectedDayLabel()}
                </Text>
                <Text
                  numberOfLines={1}
                  className="font-body text-[11px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5 text-center"
                >
                  {selectedDayOffset === 0 ? "Today's log" : "Historical record"}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                disabled={selectedDayOffset >= 0}
                onPress={() => {
                  HapticsService.tick();
                  setSelectedDayOffset((prev) => Math.min(0, prev + 1));
                }}
                className={`w-9 h-9 rounded-[8px] border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center shrink-0 ${
                  selectedDayOffset >= 0 ? "opacity-30" : "bg-[#F7F8FA] dark:bg-[#20282E]"
                }`}
              >
                <ChevronRight size={18} color={iconColor} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            {/* Summary Metrics Card */}
            <Card className="flex-row justify-around items-center py-4 px-3 mb-4 rounded-[12px] border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126]">
              <View className="flex-1 items-center justify-center px-2">
                <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] text-center">
                  {getSelectedDayLabel()}
                </Text>
                <Text className="font-mono-bold text-[24px] text-[#172027] dark:text-[#EDF1F4] mt-0.5">
                  {formatHours(selectedDayTotalMs)}
                </Text>
              </View>

              <View className="w-px self-stretch my-1 bg-[#DCE2E7] dark:bg-[#35424B]" />

              <View className="flex-1 items-center justify-center px-2">
                <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] text-center">
                  Daily average
                </Text>
                <Text className="font-mono-bold text-[24px] text-[#172027] dark:text-[#EDF1F4] mt-0.5">
                  {formatHours(weeklyAverageMs)}
                </Text>
              </View>
            </Card>

            {/* 7-Day Bar Chart */}
            <Card className="pt-3 pb-3 px-4 mb-5 rounded-[12px] border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] flex-col">
              <View className="flex-row items-center justify-between py-2 mb-2 px-1 border-b border-[#DCE2E7] dark:border-[#35424B]">
                <View className="flex-row items-center gap-2">
                  <BarChart2 size={16} color={iconColor} strokeWidth={2} />
                  <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
                    7-Day activity
                  </Text>
                </View>
                <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6]">
                  {formatHours(totalWeeklyMs)} total
                </Text>
              </View>

              <View className="flex-row justify-between items-end h-48 pt-2 px-1">
                {activeWeeklyStats.map((item, idx) => {
                  const targetHeightPx = Math.min(
                    110,
                    Math.max(6, Math.round((item.totalUsageMs / maxUsage) * 110))
                  );
                  const isSelected = idx === selectedIndex;
                  const dayOffsetForBar = idx - 6;
                  const isHardLockedDay = trackedApps.some((app) => app.isLocked);

                  return (
                    <ActivityBar
                      key={idx}
                      item={item}
                      idx={idx}
                      targetHeightPx={targetHeightPx}
                      isSelected={isSelected}
                      dayOffsetForBar={dayOffsetForBar}
                      isLocked={isHardLockedDay && isSelected}
                      isDark={isDark}
                      onSelect={(offset) => {
                        HapticsService.tick();
                        setSelectedDayOffset(offset);
                      }}
                    />
                  );
                })}
              </View>
            </Card>

            {/* App Breakdown List */}
            <View className="flex-col gap-2.5">
              <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4] px-1">
                {getSelectedDayLabel()} breakdown
              </Text>

              {isLoadingHistorical ? (
                <Card className="py-8 items-center justify-center border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
                  <ActivityIndicator size="small" color={isDark ? "#91C8BE" : "#2F6F68"} />
                </Card>
              ) : dayApps.length === 0 ? (
                <Card className="py-6 items-center border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[12px]">
                  <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6]">
                    No app usage recorded for this date
                  </Text>
                </Card>
              ) : (
                dayApps.map((app) => {
                  return (
                    <View
                      key={app.packageName}
                      className="flex-row justify-between items-center py-3 px-3.5 border border-[#DCE2E7] dark:border-[#35424B] bg-white dark:bg-[#1B2126] rounded-[10px]"
                    >
                      <View className="flex-row items-center gap-3 flex-1 pr-2">
                        {app.iconUri ? (
                          <Image
                            source={{ uri: app.iconUri }}
                            className="w-8 h-8 rounded-[6px]"
                            resizeMode="contain"
                          />
                        ) : app.iconBase64 ? (
                          <Image
                            source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                            className="w-8 h-8 rounded-[6px]"
                            resizeMode="contain"
                          />
                        ) : (
                          <View className="w-8 h-8 rounded-[6px] bg-[#EEF1F4] dark:bg-[#20282E] items-center justify-center">
                            <Text className="font-body-semibold text-[13px] text-[#172027] dark:text-[#EDF1F4]">
                              {app.appName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <Text
                          numberOfLines={1}
                          className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4] flex-1"
                        >
                          {app.appName}
                        </Text>
                      </View>

                      <Text className="font-mono text-[13px] text-[#53616C] dark:text-[#B1BDC6]">
                        {formatMs(app.usedMs)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      <BottomNavBar />

      {/* Export & Share Modal */}
      <RNModal
        transparent
        visible={showExportModal}
        animationType="fade"
        onRequestClose={() => setShowExportModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowExportModal(false)}>
          <View className="flex-1 bg-black/60 justify-center items-center px-5">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-[360px] bg-white dark:bg-[#1B2126] border border-[#DCE2E7] dark:border-[#35424B] p-6 rounded-[16px] shadow-lg">
                <View className="flex-row items-center justify-between pb-3 mb-3 border-b border-[#DCE2E7] dark:border-[#35424B]">
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[18px] text-[#172027] dark:text-[#EDF1F4]">
                      Export focus report
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowExportModal(false)}
                    className="w-8 h-8 rounded-full border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center"
                  >
                    <X size={16} color={iconColor} />
                  </TouchableOpacity>
                </View>

                <Text className="font-body text-[13px] text-[#53616C] dark:text-[#B1BDC6] mb-4 leading-relaxed">
                  Export your usage statistics and discipline record as plain text or a clean PDF report.
                </Text>

                {/* Option 1: Copy Text */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleCopyClipboard}
                  className="flex-row items-start gap-3 border border-[#DCE2E7] dark:border-[#35424B] p-3.5 mb-3 bg-[#F7F8FA] dark:bg-[#20282E] rounded-[10px]"
                >
                  <View className="w-9 h-9 rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126] shrink-0">
                    <Copy size={18} color={iconColor} strokeWidth={1.75} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
                      Copy to clipboard
                    </Text>
                    <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
                      Formatted summary ready to paste into notes or messages.
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Option 2: Share PDF */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleSharePdf}
                  className="flex-row items-start gap-3 border border-[#DCE2E7] dark:border-[#35424B] p-3.5 mb-4 bg-[#F7F8FA] dark:bg-[#20282E] rounded-[10px]"
                >
                  <View className="w-9 h-9 rounded-[8px] items-center justify-center bg-white dark:bg-[#1B2126] shrink-0">
                    <FileText size={18} color={isDark ? "#91C8BE" : "#2F6F68"} strokeWidth={1.75} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[14px] text-[#172027] dark:text-[#EDF1F4]">
                      Share as PDF
                    </Text>
                    <Text className="font-body text-[12px] text-[#53616C] dark:text-[#B1BDC6] mt-0.5">
                      Print-friendly document formatted with clean tables and charts.
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setShowExportModal(false)}
                  className="w-full py-2.5 rounded-[10px] border border-[#DCE2E7] dark:border-[#35424B] items-center justify-center"
                >
                  <Text className="font-body-semibold text-[13px] text-[#53616C] dark:text-[#B1BDC6]">
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </RNModal>
    </View>
  );
};
