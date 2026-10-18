import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import { Brain, Mic, Handshake } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { questionAPI } from "../services/api";
import ArcadeNavbar from "../components/ArcadeNavbar";

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "GOOD MORNING";
  if (h < 17) return "GOOD AFTERNOON";
  return "GOOD EVENING";
};

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

const HubDashboard = () => {
  const { user, logout } = useAuth();
  const [userStats, setUserStats] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [statsRes, lbRes] = await Promise.allSettled([
          questionAPI.getUserStats(),
          questionAPI.getLeaderboard(),
        ]);
        if (!mounted) return;
        if (statsRes.status === "fulfilled" && statsRes.value?.data) {
          setUserStats(statsRes.value.data);
        }
        if (lbRes.status === "fulfilled" && Array.isArray(lbRes.value?.data)) {
          setLeaderboard(lbRes.value.data);
        }
      } catch (err) {
        console.warn("Failed loading dashboard stats:", err);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Player";
  const firstName = displayName.split(" ")[0];
  const xp = userStats?.xp ?? 0;
  const level = userStats?.level ?? 1;
  const streakDays = userStats?.streak_days ?? 0;
  const dailyProgress = userStats?.daily_goal_progress ?? 0;
  const dailyTarget = userStats?.goal_target ?? 5;
  const remainingGoal = Math.max(0, dailyTarget - dailyProgress);

  // Build leaderboard rows highlighting the current user
  const sortedRows = (() => {
    const base = leaderboard.map((entry, idx) => ({
      rank: idx + 1,
      username: entry.username,
      xp: entry.xp ?? 0,
      isYou:
        entry.username?.toLowerCase() === displayName.toLowerCase() ||
        entry.username?.toLowerCase() === user?.email?.split("@")[0]?.toLowerCase(),
    }));

    if (base.length === 0) {
      return [
        { rank: 1, username: `You (${firstName})`, xp, isYou: true },
      ];
    }

    const hasYou = base.some((r) => r.isYou);
    if (!hasYou && user) {
      base.push({
        rank: base.length + 1,
        username: `You (${firstName})`,
        xp,
        isYou: true,
      });
    }
    return base.slice(0, 4);
  })();

  const userRank = sortedRows.find((r) => r.isYou)?.rank || 1;

  // Map streak into the 7 day tiles (Mon-Sun)
  const todayIdx = (new Date().getDay() + 6) % 7; // Mon=0..Sun=6
  const activeCount = Math.min(streakDays, 7);

  const stageCards = [
    {
      id: "learn",
      stage: "STAGE 01 · LEARN",
      badgeClass: "bg-[#C9F61C] text-[#0D111E]",
      icon: <Brain className="w-4 h-4 text-[#162BF5]" />,
      image: "/learning_hero.png",
      title: "NEUROTUTOR",
      desc: "Adaptive learning that evolves with you. Master every concept with AI-driven questions, spaced repetition, and Bloom's taxonomy tracking.",
      tags: ["Adaptive Questions", "Concept Maps"],
      footerMeta: `${dailyProgress}/${dailyTarget} DAILY`,
      cta: "CONTINUE LEARNING →",
      ctaClass: "bg-[#162BF5] text-white",
      href: "/learn",
    },
    {
      id: "interview",
      stage: "STAGE 02 · SIMULATE",
      badgeClass: "bg-[#162BF5] text-white",
      icon: <Mic className="w-4 h-4 text-[#162BF5]" />,
      image: "/interview_hero.png",
      title: "AI INTERVIEW",
      desc: "Practice with Daniel, your 3D AI interviewer. Get instant feedback on technical depth, communication clarity, and vocal confidence.",
      tags: ["Voice Analysis", "Session Reports"],
      footerMeta: "5 QUESTIONS",
      cta: "START INTERVIEW →",
      ctaClass: "bg-[#162BF5] text-white",
      href: "/interview",
    },
    {
      id: "alumni",
      stage: "STAGE 03 · CONNECT",
      badgeClass: "bg-[#E9ECFA] text-[#0D111E]",
      icon: <Handshake className="w-4 h-4 text-[#162BF5]" />,
      image: "/alumni_hero.png",
      title: "ALUMNI HUB",
      desc: "Upload your resume, match with alumni at top engineering companies, and get direct referrals, mentorship, and insider interview tips.",
      tags: ["Resume Matching", "Referrals"],
      footerMeta: "NETWORK READY",
      cta: "EXPLORE NETWORK →",
      ctaClass: "bg-white text-[#0D111E] hover:bg-[#C9F61C]",
      href: "/alumni",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar activeTab="dashboard" user={user} xp={xp} onLogout={logout} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* ── Top Hero + Streak + Leaderboard Grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Hero Quest Card */}
          <Motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-7 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-5">
                <span className="bg-[#162BF5] text-white font-pixel text-[10px] px-2.5 py-1 tracking-wider border border-[#0D111E]">
                  PLAYER 1 READY · LVL {level}
                </span>
                <span className="font-mono text-xs font-semibold text-[#4B5568] uppercase tracking-wider">
                  {getGreeting()}, {firstName}
                </span>
              </div>

              <h1 className="font-arcade font-bold text-4xl sm:text-5xl leading-[1.02] tracking-tight text-[#0D111E] uppercase mb-4">
                CONTINUE YOUR
                <br />
                <span className="inline-block bg-[#162BF5] text-white px-3 py-0.5 mr-2 mt-1">
                  PLACEMENT
                </span>
                QUEST.
              </h1>

              <p className="text-sm sm:text-base text-[#4B5568] max-w-xl leading-relaxed mb-7">
                Master core CS concepts in the Learning Room, test your clarity
                with Daniel in AI Interview, and unlock warm referrals in Alumni
                Hub.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to="/learn"
                className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all px-5 py-3 font-pixel text-[11px] tracking-wider"
              >
                RESUME LEARNING ROOM →
              </Link>
              <Link
                to="/interview"
                className="bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all px-5 py-3 font-pixel text-[11px] tracking-wider"
              >
                START MOCK INTERVIEW
              </Link>
            </div>
          </Motion.div>

          {/* Right Column: Daily Streak + Weekly Leaderboard */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Daily Streak Card */}
            <Motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
              className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-pixel text-xs tracking-wider text-white">
                  DAILY STREAK
                </span>
                <span className="bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] font-pixel text-[10px] px-2.5 py-0.5">
                  {streakDays} {streakDays === 1 ? "DAY" : "DAYS"}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-2 mb-3.5">
                {DAYS.map((day, idx) => {
                  const isToday = idx === todayIdx;
                  const distFromToday = (todayIdx - idx + 7) % 7;
                  const isDone =
                    streakDays > 0 &&
                    (isToday
                      ? dailyProgress > 0 || activeCount > 0
                      : distFromToday < activeCount);

                  return (
                    <div
                      key={idx}
                      className={`aspect-square flex items-center justify-center font-pixel text-xs ${
                        isDone
                          ? "bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E]"
                          : isToday
                          ? "bg-white text-[#0D111E] border-2 border-dashed border-[#C9F61C]"
                          : "bg-white/95 text-[#0D111E]/70 border-2 border-[#0D111E]"
                      }`}
                    >
                      {day}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-white/90">
                {remainingGoal > 0
                  ? `Complete ${remainingGoal} more question${remainingGoal === 1 ? "" : "s"} today to earn the Streak Shield badge.`
                  : "Daily goal complete! Streak Shield active for today."}
              </p>
            </Motion.div>

            {/* Weekly Leaderboard Card */}
            <Motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.14 }}
              className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 flex-1"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-arcade font-bold text-lg text-[#0D111E] uppercase tracking-wide">
                  WEEKLY LEADERBOARD
                </h2>
                <span className="font-pixel text-[10px] text-[#4B5568]">
                  RANK #{userRank}
                </span>
              </div>

              <div className="space-y-1.5">
                {sortedRows.map((row) => (
                  <div
                    key={`${row.rank}-${row.username}`}
                    className={`flex items-center justify-between px-3 py-2 text-xs sm:text-sm ${
                      row.isYou
                        ? "bg-[#C9F61C] border-2 border-[#0D111E] font-bold"
                        : "border-b border-[#E5E8F4] font-medium"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <span className="font-pixel text-[11px]">{row.rank} ·</span>
                      <span className="truncate">
                        {row.isYou && !row.username.startsWith("You")
                          ? `You (${row.username})`
                          : row.username}
                      </span>
                    </div>
                    <span className="font-pixel text-[10px] sm:text-[11px] whitespace-nowrap tabular-nums">
                      {Number(row.xp).toLocaleString()} XP
                    </span>
                  </div>
                ))}
              </div>
            </Motion.div>
          </div>
        </div>

        {/* ── 3-Stage Quest Sequence ── */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-6 border-b-2 border-[#0D111E]">
            <h2 className="font-arcade font-bold text-2xl sm:text-3xl uppercase tracking-tight text-[#0D111E]">
              YOUR 3-STAGE QUEST SEQUENCE
            </h2>
            <span className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
              LEARN → PRACTICE → CONNECT
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {stageCards.map((card, idx) => (
              <Motion.div
                key={card.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.12 + idx * 0.06 }}
                whileHover={{ y: -3 }}
                className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span
                      className={`${card.badgeClass} border border-[#0D111E] font-pixel text-[9px] px-2.5 py-1 tracking-wider`}
                    >
                      {card.stage}
                    </span>
                    <div className="w-7 h-7 bg-[#F2F3FA] border border-[#0D111E] flex items-center justify-center">
                      {card.icon}
                    </div>
                  </div>

                  <div className="w-full h-36 border-2 border-[#0D111E] bg-[#F8F9FE] overflow-hidden mb-5">
                    <img
                      src={card.image}
                      alt={card.title}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <h3 className="font-arcade font-bold text-xl text-[#0D111E] uppercase tracking-wide mb-2">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#4B5568] leading-relaxed mb-4">
                    {card.desc}
                  </p>

                  <div className="flex flex-wrap gap-2 mb-6">
                    {card.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-medium px-2.5 py-0.5 bg-[#F4F6FD] border border-[#0D111E] text-[#0D111E]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E8F4] flex items-center justify-between gap-2">
                  <span className="font-pixel text-[10px] text-[#4B5568]">
                    {card.footerMeta}
                  </span>
                  <Link
                    to={card.href}
                    className={`${card.ctaClass} border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all px-3.5 py-2 font-pixel text-[9px] sm:text-[10px] tracking-wider whitespace-nowrap`}
                  >
                    {card.cta}
                  </Link>
                </div>
              </Motion.div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default HubDashboard;
