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
import { Button } from "../components/ui/Button";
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
  isDark: boolean;
  onSelect: (offset: number) => void;
}

const ActivityBar: React.FC<ActivityBarProps> = ({
  item,
  idx,
  targetHeightPx,
  isSelected,
  dayOffsetForBar,
  isDark,
  onSelect,
}) => {
  const heightAnim = useRef(new Animated.Value(6)).current;

  useEffect(() => {
    heightAnim.setValue(6);
    const delay = idx * 20;
    const timer = setTimeout(() => {
      Animated.timing(heightAnim, {
        toValue: targetHeightPx,
        duration: 220,
        useNativeDriver: false,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [targetHeightPx, idx]);

  // Neutral bars, selected bar uses accent
  const barBgColor = isSelected
    ? isDark
      ? "#A3BFE1"
      : "#385D86"
    : isDark
    ? "#232C38"
    : "#DFE5ED";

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
                ? "text-[#EDF2F8] font-mono-bold"
                : "text-[#17212F] font-mono-bold"
              : isDark
              ? "text-[#8F9DB0]"
              : "text-[#526174]"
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

      <View className="items-center mt-2">
        <Text
          className={`text-[12px] ${
            isSelected
              ? "font-body-semibold text-[#17212F] dark:text-[#EDF2F8]"
              : "font-body text-[#526174] dark:text-[#B3BECE]"
          }`}
        >
          {item.day}
        </Text>
        {isSelected ? (
          <View className="w-1.5 h-1.5 rounded-full bg-[#385D86] dark:bg-[#A3BFE1] mt-1" />
        ) : (
          <View className="w-1.5 h-1.5 mt-1" />
        )}
      </View>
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
  const iconColor = isDark ? "#EDF2F8" : "#17212F";

  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [historicalDayApps, setHistoricalDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [monthlyStats, setMonthlyStats] = useState<
    Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number }>
  >([]);
  const [selectedMonthlyIndex, setSelectedMonthlyIndex] = useState<number | null>(null);

  useEffect(() => {
    NativeBridge.getMonthlyUsageStats().then((data) => {
      if (data && data.length > 0) {
        setMonthlyStats(data);
        setSelectedMonthlyIndex(data.length - 1);
      }
    });
  }, []);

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
    <View className="flex-1 bg-[#F5F7FA] dark:bg-[#11151B]">
      {/* Header: "Your activity" + "Understand how you spend your time." */}
      <NavigationHeader
        title="Your activity"
        subtitle="Understand how you spend your time."
        rightAction={
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleExport}
            accessibilityRole="button"
            accessibilityLabel="Export usage report"
            className="w-10 h-10 rounded-[10px] border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] items-center justify-center"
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
          <View className="flex-row items-center gap-2 border border-[#385D86]/30 dark:border-[#A3BFE1]/30 bg-[#E5EDF7] dark:bg-[#243A54] p-3 mb-4 rounded-[12px]">
            <CheckCircle2 size={16} color={isDark ? "#A3BFE1" : "#385D86"} strokeWidth={2} />
            <Text className="font-body-semibold text-[13px] text-[#27496F] dark:text-[#D7E7FC] flex-1">
              {exportFeedback}
            </Text>
          </View>
        )}

        {/* Milestone Banner */}
        {milestone && (
          <View className="mb-4 p-3.5 border border-[#385D86]/20 dark:border-[#A3BFE1]/20 bg-[#E5EDF7]/70 dark:bg-[#243A54]/50 rounded-[12px] flex-row items-center gap-3">
            <View className="w-9 h-9 rounded-[10px] bg-[#385D86] dark:bg-[#A3BFE1] items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#14283F" : "#FFFFFF"} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-[13px] text-[#27496F] dark:text-[#D7E7FC]">
                {milestone.milestone}-day milestone reached
              </Text>
              <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
                {milestone.label}
              </Text>
            </View>
          </View>
        )}

        {/* 1. Compact Period/Day Selection */}
        <View className="flex-row items-center justify-between border border-[#DFE5ED] dark:border-[#303C4D] p-2 bg-white dark:bg-[#1A2029] rounded-[12px] mb-4 gap-2">
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={selectedDayOffset <= -6}
            onPress={() => {
              HapticsService.tick();
              setSelectedDayOffset((prev) => Math.max(-6, prev - 1));
            }}
            className={`w-9 h-9 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] items-center justify-center shrink-0 ${
              selectedDayOffset <= -6 ? "opacity-30" : "bg-[#F5F7FA] dark:bg-[#202936]"
            }`}
          >
            <ChevronLeft size={18} color={iconColor} strokeWidth={2} />
          </TouchableOpacity>

          <View className="flex-col items-center flex-1 min-w-0 px-2">
            <Text
              numberOfLines={1}
              className="font-body-semibold text-[15px] text-[#17212F] dark:text-[#EDF2F8] text-center"
            >
              {getSelectedDayLabel()}
            </Text>
            <Text
              numberOfLines={1}
              className="font-body text-[11px] text-[#526174] dark:text-[#B3BECE] mt-0.5 text-center"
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
            className={`w-9 h-9 rounded-[8px] border border-[#DFE5ED] dark:border-[#303C4D] items-center justify-center shrink-0 ${
              selectedDayOffset >= 0 ? "opacity-30" : "bg-[#F5F7FA] dark:bg-[#202936]"
            }`}
          >
            <ChevronRight size={18} color={iconColor} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        {/* 2. Selected Period's Total Usage */}
        <Card className="flex-row justify-around items-center py-4 px-3 mb-5 rounded-[16px] border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029]">
          <View className="flex-1 items-center justify-center px-2">
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] text-center">
              {getSelectedDayLabel()}
            </Text>
            <Text className="font-mono-bold text-[24px] text-[#17212F] dark:text-[#EDF2F8] mt-0.5">
              {formatHours(selectedDayTotalMs)}
            </Text>
          </View>

          <View className="w-px self-stretch my-1 bg-[#DFE5ED] dark:bg-[#303C4D]" />

          <View className="flex-1 items-center justify-center px-2">
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] text-center">
              Daily average
            </Text>
            <Text className="font-mono-bold text-[24px] text-[#17212F] dark:text-[#EDF2F8] mt-0.5">
              {formatHours(weeklyAverageMs)}
            </Text>
          </View>
        </Card>

        {/* 3. Main Usage Chart: 7-Day Bar Chart */}
        <Card className="pt-3 pb-4 px-4 mb-5 rounded-[16px] border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] flex-col">
          <View className="flex-row items-center justify-between py-2 mb-2 px-1 border-b border-[#DFE5ED] dark:border-[#303C4D]">
            <View className="flex-row items-center gap-2">
              <BarChart2 size={16} color={iconColor} strokeWidth={2} />
              <Text className="font-body-semibold text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                7-Day activity
              </Text>
            </View>
            <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE]">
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

              return (
                <ActivityBar
                  key={idx}
                  item={item}
                  idx={idx}
                  targetHeightPx={targetHeightPx}
                  isSelected={isSelected}
                  dayOffsetForBar={dayOffsetForBar}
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

        {/* 4. App Breakdown: Reuse Home app-row alignment */}
        <View className="mb-6">
          <Text className="font-body-semibold text-[16px] text-[#17212F] dark:text-[#EDF2F8] px-0.5 mb-2.5">
            {getSelectedDayLabel()} breakdown
          </Text>

          {isLoadingHistorical ? (
            <View className="py-8 items-center justify-center border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px]">
              <ActivityIndicator size="small" color={isDark ? "#A3BFE1" : "#385D86"} />
            </View>
          ) : dayApps.length === 0 ? (
            <View className="py-6 items-center border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px]">
              <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE]">
                No app usage recorded for this date
              </Text>
            </View>
          ) : (
            <View className="border border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px] overflow-hidden">
              {dayApps.map((app, index) => {
                const isLast = index === dayApps.length - 1;
                return (
                  <View
                    key={app.packageName}
                    className={`flex-row justify-between items-center py-3 px-4 ${
                      !isLast ? "border-b border-[#DFE5ED] dark:border-[#303C4D]" : ""
                    }`}
                  >
                    <View className="flex-row items-center gap-3 flex-1 pr-2">
                      {app.iconUri ? (
                        <Image
                          source={{ uri: app.iconUri }}
                          className="w-9 h-9 rounded-[8px]"
                          resizeMode="contain"
                        />
                      ) : app.iconBase64 ? (
                        <Image
                          source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                          className="w-9 h-9 rounded-[8px]"
                          resizeMode="contain"
                        />
                      ) : (
                        <View className="w-9 h-9 rounded-[8px] bg-[#EAF0F6] dark:bg-[#202936] items-center justify-center">
                          <Text className="font-body-semibold text-[14px] text-[#17212F] dark:text-[#EDF2F8]">
                            {app.appName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <Text
                        numberOfLines={1}
                        className="font-body-medium text-[15px] text-[#17212F] dark:text-[#EDF2F8] flex-1"
                      >
                        {app.appName}
                      </Text>
                    </View>

                    <Text className="font-mono text-[13px] text-[#526174] dark:text-[#B3BECE]">
                      {formatMs(app.usedMs)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 5. Activity Heatmap: 28-day sequential intensity with explicit legend */}
        {monthlyStats.length > 0 && (
          <Card className="p-4 mb-6 border-[#DFE5ED] dark:border-[#303C4D] bg-white dark:bg-[#1A2029] rounded-[16px]">
            <View className="flex-row items-center justify-between mb-3 px-1">
              <View className="flex-row items-center gap-2">
                <Calendar size={16} color={iconColor} strokeWidth={2} />
                <Text className="font-body-semibold text-[15px] text-[#17212F] dark:text-[#EDF2F8]">
                  28-Day activity heatmap
                </Text>
              </View>
            </View>

            {/* Day of week headers */}
            <View className="flex-row justify-between mb-2 px-1">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <View key={`dow-${i}`} className="flex-1 items-center">
                  <Text className="font-body text-[11px] text-[#526174] dark:text-[#B3BECE]">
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
                let heatClass = "border border-[#DFE5ED] dark:border-[#303C4D] bg-[#F5F7FA] dark:bg-[#11151B]";

                if (item.totalUsageMs > 0) {
                  if (hoursVal < 1.0) {
                    heatClass = isDark
                      ? "bg-[#243A54] border-[#385D86]"
                      : "bg-[#E5EDF7] border-[#DFE5ED]";
                  } else if (hoursVal < 2.5) {
                    heatClass = isDark
                      ? "bg-[#385D86] border-[#5A84B5]"
                      : "bg-[#A3BFE1] border-[#7EA4D0]";
                  } else if (hoursVal < 4.0) {
                    heatClass = isDark
                      ? "bg-[#5A84B5] border-[#7EA4D0]"
                      : "bg-[#385D86] border-[#27496F]";
                  } else {
                    heatClass = isDark
                      ? "bg-[#A3BFE1] border-[#D7E7FC]"
                      : "bg-[#27496F] border-[#14283F]";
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
                    className={`aspect-square items-center justify-center rounded-[8px] ${heatClass} ${
                      isSelected ? "border-2 border-[#17212F] dark:border-[#EDF2F8]" : ""
                    }`}
                  >
                    <Text
                      className={`text-[11px] ${
                        isSelected
                          ? "font-body-semibold text-[#17212F] dark:text-[#EDF2F8]"
                          : hoursVal >= 2.5
                          ? "font-body-semibold text-white dark:text-[#14283F]"
                          : "font-body text-[#17212F] dark:text-[#EDF2F8]"
                      }`}
                    >
                      {item.dayOfMonth || idx + 1}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Explicit Heatmap Legend */}
            <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-[#DFE5ED] dark:border-[#303C4D] px-1">
              <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                Less
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="w-3.5 h-3.5 rounded-[4px] bg-[#F5F7FA] dark:bg-[#11151B] border border-[#DFE5ED] dark:border-[#303C4D]" />
                <View className="w-3.5 h-3.5 rounded-[4px] bg-[#E5EDF7] dark:bg-[#243A54]" />
                <View className="w-3.5 h-3.5 rounded-[4px] bg-[#A3BFE1] dark:bg-[#385D86]" />
                <View className="w-3.5 h-3.5 rounded-[4px] bg-[#385D86] dark:bg-[#5A84B5]" />
                <View className="w-3.5 h-3.5 rounded-[4px] bg-[#27496F] dark:bg-[#A3BFE1]" />
              </View>
              <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                More
              </Text>
            </View>

            {/* Selected Month Detail */}
            {selectedMonthlyIndex !== null && monthlyStats[selectedMonthlyIndex] && (
              <View className="mt-3 pt-2.5 border-t border-[#DFE5ED] dark:border-[#303C4D] flex-row items-center justify-between px-1">
                <View>
                  <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                    Selected day
                  </Text>
                  <Text className="font-body-semibold text-[14px] text-[#17212F] dark:text-[#EDF2F8] mt-0.5">
                    {monthlyStats[selectedMonthlyIndex].dateStr} ({monthlyStats[selectedMonthlyIndex].day})
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE]">
                    Usage
                  </Text>
                  <Text className="font-mono-bold text-[16px] text-[#17212F] dark:text-[#EDF2F8] mt-0.5">
                    {formatHoursVal(monthlyStats[selectedMonthlyIndex].totalUsageMs)}
                  </Text>
                </View>
              </View>
            )}
          </Card>
        )}

        {/* 6. Secondary Export Action */}
        <View className="mt-1 mb-8">
          <Button
            label="Export activity report"
            variant="secondary"
            onPress={handleExport}
          />
        </View>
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
              <View className="w-full max-w-[360px] bg-white dark:bg-[#1A2029] border border-[#DFE5ED] dark:border-[#303C4D] p-6 rounded-[20px] shadow-lg">
                <View className="flex-row items-center justify-between pb-3 mb-3 border-b border-[#DFE5ED] dark:border-[#303C4D]">
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[18px] text-[#17212F] dark:text-[#EDF2F8]">
                      Export focus report
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowExportModal(false)}
                    className="w-8 h-8 rounded-full border border-[#DFE5ED] dark:border-[#303C4D] items-center justify-center"
                  >
                    <X size={16} color={iconColor} />
                  </TouchableOpacity>
                </View>

                <Text className="font-body text-[13px] text-[#526174] dark:text-[#B3BECE] mb-4 leading-relaxed">
                  Export your usage statistics and discipline record as plain text or a clean PDF report.
                </Text>

                {/* Option 1: Copy Text */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleCopyClipboard}
                  className="flex-row items-start gap-3 border border-[#DFE5ED] dark:border-[#303C4D] p-3.5 mb-3 bg-[#F5F7FA] dark:bg-[#202936] rounded-[12px]"
                >
                  <View className="w-9 h-9 rounded-[8px] items-center justify-center bg-white dark:bg-[#1A2029] shrink-0">
                    <Copy size={18} color={iconColor} strokeWidth={1.75} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[14px] text-[#17212F] dark:text-[#EDF2F8]">
                      Copy to clipboard
                    </Text>
                    <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
                      Formatted summary ready to paste into notes or messages.
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Option 2: Share PDF */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleSharePdf}
                  className="flex-row items-start gap-3 border border-[#DFE5ED] dark:border-[#303C4D] p-3.5 mb-4 bg-[#F5F7FA] dark:bg-[#202936] rounded-[12px]"
                >
                  <View className="w-9 h-9 rounded-[8px] items-center justify-center bg-white dark:bg-[#1A2029] shrink-0">
                    <FileText size={18} color={isDark ? "#A3BFE1" : "#385D86"} strokeWidth={1.75} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-body-semibold text-[14px] text-[#17212F] dark:text-[#EDF2F8]">
                      Share as PDF
                    </Text>
                    <Text className="font-body text-[12px] text-[#526174] dark:text-[#B3BECE] mt-0.5">
                      Print-friendly document formatted with clean tables and charts.
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setShowExportModal(false)}
                  className="w-full py-2.5 rounded-[12px] border border-[#DFE5ED] dark:border-[#303C4D] items-center justify-center"
                >
                  <Text className="font-body-semibold text-[13px] text-[#526174] dark:text-[#B3BECE]">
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
