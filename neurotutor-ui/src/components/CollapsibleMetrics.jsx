import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
      <motion.button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full glass p-4 rounded-xl border border-white/10 hover:border-white/20 transition-all"
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center">
              <BarChart3 size={16} className="text-white" />
            </div>
            <div className="text-left">
              <h3 className="text-sm font-semibold text-white">
                Learning Analytics
              </h3>
              <p className="text-xs text-gray-400">
                {isExpanded ? "Hide detailed metrics" : "Show detailed metrics"}
              </p>
            </div>
          </div>
          <motion.div
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: 0.3 }}
          >
            <ChevronUp size={16} className="text-gray-400" />
          </motion.div>
        </div>
      </motion.button>

      {/* Collapsible Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="mt-4 space-y-4"
          >
            {/* Mastery Overview */}
            {masteryData && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="glass p-6 rounded-xl border border-white/10"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center">
                    <Target size={18} className="text-white" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-white">
                      Mastery Overview
                    </h4>
                    <p className="text-sm text-gray-400">
                      Track your learning progress
                    </p>
                  </div>
                </div>
                <MasteryChart concepts={masteryData?.concepts || []} />
              </motion.div>
            )}

            {/* Progress Heatmap - Last 6 Months */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="glass p-6 rounded-xl border border-white/10"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl flex items-center justify-center">
                  <Activity size={18} className="text-white" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-white">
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
                <span className="text-[10px] text-gray-600">Less</span>
                {[
                  "bg-white/[0.04]",
                  "bg-cyan-900/60",
                  "bg-cyan-600/70",
                  "bg-cyan-400/80",
                  "bg-cyan-300",
                ].map((c, i) => (
                  <div key={i} className={`w-2.5 h-2.5 rounded-[2px] ${c}`} />
                ))}
                <span className="text-[10px] text-gray-600">More</span>
              </div>
            </motion.div>

            {/* Quick Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {/* Overall Progress Card */}
              <div className="glass p-4 rounded-xl border border-white/10">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={16} className="text-green-400" />
                  <span className="text-sm font-medium text-gray-300">
                    Overall Progress
                  </span>
                </div>
                <p className="text-2xl font-bold text-white">
                  {masteryData?.overall_progress || 0}%
                </p>
              </div>

              {/* Review Queue Card */}
              <div className="glass p-4 rounded-xl border border-white/10">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center">
                    <span className="text-white text-xs font-bold">!</span>
                  </div>
                  <span className="text-sm font-medium text-gray-300">
                    Review Queue
                  </span>
                </div>
                <p className="text-2xl font-bold text-amber-400">
                  {reviewStats?.due_today || 0}
                </p>
                <p className="text-xs text-gray-500">due today</p>
              </div>

              {/* Daily Goal Card */}
              <div className="glass p-4 rounded-xl border border-white/10 sm:col-span-2 lg:col-span-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-cyan-500 rounded-lg flex items-center justify-center">
                    <Target size={14} className="text-white" />
                  </div>
                  <span className="text-sm font-medium text-gray-300">
                    Daily Goal
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="text-2xl font-bold text-cyan-400">
                    {userData?.daily_goal_progress || 0}
                  </p>
                  <p className="text-sm text-gray-500">
                    / {userData?.daily_goal_target || 5}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CollapsibleMetrics;
