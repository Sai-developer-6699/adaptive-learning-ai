import React, { useState } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  BarChart3,
  Activity,
  Target,
  TrendingUp,
} from "lucide-react";
import MasteryChart from "./MasteryChart.jsx";

const CollapsibleMetrics = ({
  masteryData,
  heatmapData,
  reviewStats,
  userData,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const DAYS = ["", "Mon", "", "Wed", "", "Fri", ""];
  const MONTHS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const getColor = (count) => {
    if (count < 0) return "bg-transparent";
    if (count === 0) return "bg-white/[0.04] border border-white/[0.06]";
    if (count <= 2) return "bg-cyan-900/60 border border-cyan-800/40";
    if (count <= 5) return "bg-cyan-600/70 border border-cyan-500/40";
    if (count <= 10)
      return "bg-cyan-400/80 border border-cyan-300/40 shadow-[0_0_6px_rgba(0,243,255,0.3)]";
    return "bg-cyan-300 border border-cyan-200/60 shadow-[0_0_10px_rgba(0,243,255,0.5)]";
  };

  const buildGrid = () => {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0=Sun
    // Start from the Sunday 26 weeks ago
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 26 * 7 - dayOfWeek);

    const weeksList = [];
    let current = new Date(startDate);

    // Convert heatmapData array/object to a lookup map for easy check
    const activityMap = {};
    if (Array.isArray(heatmapData)) {
      heatmapData.forEach((item) => {
        if (item && item.date) {
          activityMap[item.date] = item.count || 0;
        }
      });
    } else if (heatmapData && typeof heatmapData === "object") {
      Object.entries(heatmapData).forEach(([date, count]) => {
        activityMap[date] = count || 0;
      });
    }

    for (let w = 0; w < 27; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        // Timezone-safe local date formatting
        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, "0");
        const day = String(current.getDate()).padStart(2, "0");
        const dateStr = `${year}-${month}-${day}`;
        
        const isFuture = current > today;
        week.push({
          date: dateStr,
          count: isFuture ? -1 : activityMap[dateStr] || 0,
          month: current.getMonth(),
          day: current.getDate(),
        });
        current.setDate(current.getDate() + 1);
      }
      weeksList.push(week);
    }
    return weeksList;
  };

  const weeks = buildGrid();

  // Detect month label positions (first week of each month)
  const monthLabels = [];
  weeks.forEach((week, wi) => {
    const firstDay = week.find((d) => d.count >= 0);
    if (!firstDay) return;
    const prevWeek = weeks[wi - 1];
    const prevMonth = prevWeek?.find((d) => d.count >= 0)?.month;
    if (firstDay.month !== prevMonth) {
      monthLabels.push({ week: wi, label: MONTHS[firstDay.month] });
    }
  });

  return (
    <div className="collapsible-metrics">
      {/* Toggle Button */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full bg-white p-4 border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] hover:bg-[#F8F9FE] transition-colors"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#162BF5] border-2 border-[#0D111E] flex items-center justify-center">
              <BarChart3 size={16} className="text-white" />
            </div>
            <div className="text-left">
              <h3 className="font-arcade font-bold text-base text-[#0D111E]">
                Learning Analytics
              </h3>
              <p className="text-xs text-[#4B5568]">
                {isExpanded ? "Hide detailed Bloom taxonomy & retention metrics" : "Show detailed Bloom taxonomy & retention metrics"}
              </p>
            </div>
          </div>
          <Motion.div
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: 0.25 }}
          >
            <ChevronUp size={18} className="text-[#0D111E]" />
          </Motion.div>
        </div>
      </button>

      {/* Collapsible Content */}
      <AnimatePresence>
        {isExpanded && (
          <Motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.25 }}
            className="mt-4 space-y-4"
          >
            {/* Mastery Overview */}
            {masteryData && (
              <div className="bg-[#090B14] p-6 border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E]">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-[#162BF5] border border-white/20 flex items-center justify-center">
                    <Target size={18} className="text-white" />
                  </div>
                  <div>
                    <h4 className="font-arcade text-lg font-bold text-white">
                      Mastery Overview
                    </h4>
                    <p className="text-sm text-gray-400">
                      Track your Bloom&apos;s taxonomy progress
                    </p>
                  </div>
                </div>
                <MasteryChart concepts={masteryData?.concepts || []} />
              </div>
            )}

            {/* Progress Heatmap - Last 6 Months */}
            <div className="bg-[#090B14] p-6 border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E]">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-[#C9F61C] border border-[#0D111E] flex items-center justify-center">
                  <Activity size={18} className="text-[#0D111E]" />
                </div>
                <div>
                  <h4 className="font-arcade text-lg font-bold text-white">
                    Progress Heatmap
                  </h4>
                  <p className="text-sm text-gray-400">
                    Last 6 months of activity
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="relative" style={{ minWidth: "max-content" }}>
                  {/* Month labels */}
                  <div className="flex mb-1 ml-6">
                    {weeks.map((_, wi) => {
                      const label = monthLabels.find((m) => m.week === wi);
                      return (
                        <div
                          key={wi}
                          className="w-3 mr-0.5 text-[9px] text-gray-600 font-medium"
                        >
                          {label?.label || ""}
                        </div>
                      );
                    })}
                  </div>

                  {/* Day labels + grid */}
                  <div className="flex gap-0.5">
                    {/* Day-of-week labels */}
                    <div className="flex flex-col gap-0.5 mr-1">
                      {DAYS.map((d, i) => (
                        <div
                          key={i}
                          className="h-3 text-[9px] text-gray-600 leading-3 w-4 text-right"
                        >
                          {d}
                        </div>
                      ))}
                    </div>

                    {/* Weeks */}
                    {weeks.map((week, wi) => (
                      <div key={wi} className="flex flex-col gap-0.5">
                        {week.map((day, di) => (
                          <div
                            key={day.date}
                            className={`w-3 h-3 rounded-[2px] cursor-default transition-transform hover:scale-125 ${getColor(day.count)}`}
                            title={
                              day.count < 0
                                ? ""
                                : day.count === 0
                                  ? `No activity on ${day.date}`
                                  : `${day.count} answer${day.count > 1 ? "s" : ""} on ${day.date}`
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Legend */}
              <div className="flex items-center justify-end gap-1.5 mt-3">
                <span className="text-[10px] text-gray-500">Less</span>
                {[
                  "bg-white/[0.04]",
                  "bg-cyan-900/60",
                  "bg-cyan-600/70",
                  "bg-cyan-400/80",
                  "bg-cyan-300",
                ].map((c, i) => (
                  <div key={i} className={`w-2.5 h-2.5 rounded-[2px] ${c}`} />
                ))}
                <span className="text-[10px] text-gray-500">More</span>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Overall Progress Card */}
              <div className="bg-white p-4 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E]">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={16} className="text-[#162BF5]" />
                  <span className="font-pixel text-[10px] text-[#4B5568]">
                    OVERALL PROGRESS
                  </span>
                </div>
                <p className="font-arcade text-2xl font-bold text-[#0D111E]">
                  {masteryData?.overall_progress || 0}%
                </p>
              </div>

              {/* Review Queue Card */}
              <div className="bg-white p-4 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E]">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 bg-[#C9F61C] border border-[#0D111E] flex items-center justify-center">
                    <span className="text-[#0D111E] text-xs font-bold">!</span>
                  </div>
                  <span className="font-pixel text-[10px] text-[#4B5568]">
                    REVIEW QUEUE
                  </span>
                </div>
                <p className="font-arcade text-2xl font-bold text-[#162BF5]">
                  {reviewStats?.due_today || 0}
                </p>
                <p className="text-xs text-[#4B5568]">due today</p>
              </div>

              {/* Daily Goal Card */}
              <div className="bg-white p-4 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] sm:col-span-2 lg:col-span-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 bg-[#162BF5] border border-[#0D111E] flex items-center justify-center">
                    <Target size={12} className="text-white" />
                  </div>
                  <span className="font-pixel text-[10px] text-[#4B5568]">
                    DAILY GOAL
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="font-arcade text-2xl font-bold text-[#0D111E]">
                    {userData?.daily_goal_progress || 0}
                  </p>
                  <p className="text-sm text-[#4B5568]">
                    / {userData?.daily_goal_target || 5}
                  </p>
                </div>
              </div>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CollapsibleMetrics;
