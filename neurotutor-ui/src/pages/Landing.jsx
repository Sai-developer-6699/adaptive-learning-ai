import React from "react";
import { Link } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import LearningCurveQuestCard from "../components/LearningCurveQuestCard";

const SUBJECTS = [
  "APTITUDE",
  "OPERATING SYSTEMS",
  "NETWORKS",
  "PYTHON",
  "DATABASES",
  "ALGORITHMS",
  "SYSTEM DESIGN",
  "MOCK INTERVIEWS",
];

const PixelNoviceIcon = () => (
  <svg viewBox="0 0 16 16" className="w-8 h-8" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="2" y="3" width="12" height="10" fill="#0D111E" />
    <rect x="5" y="5" width="6" height="6" fill="#FFFFFF" />
  </svg>
);

const PixelScoutIcon = () => (
  <svg viewBox="0 0 16 16" className="w-8 h-8" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="7" y="1" width="4" height="3" fill="#0D111E" />
    <rect x="5" y="4" width="5" height="3" fill="#0D111E" />
    <rect x="3" y="7" width="10" height="2" fill="#0D111E" />
    <rect x="6" y="9" width="5" height="3" fill="#0D111E" />
    <rect x="5" y="12" width="4" height="3" fill="#0D111E" />
  </svg>
);

const PixelKnightIcon = () => (
  <svg viewBox="0 0 16 16" className="w-8 h-8" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="2" y="2" width="12" height="7" fill="#162BF5" />
    <rect x="3" y="9" width="10" height="3" fill="#162BF5" />
    <rect x="5" y="12" width="6" height="2" fill="#162BF5" />
    <rect x="7" y="14" width="2" height="1" fill="#162BF5" />
    <rect x="4" y="4" width="2" height="3" fill="#FFFFFF" />
    <rect x="10" y="4" width="2" height="3" fill="#FFFFFF" />
    <rect x="7" y="8" width="2" height="2" fill="#FFFFFF" />
  </svg>
);

const PixelSageIcon = () => (
  <svg viewBox="0 0 16 16" className="w-8 h-8" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="5" y="2" width="6" height="2" fill="#0D111E" />
    <rect x="3" y="4" width="10" height="6" fill="#0D111E" />
    <rect x="5" y="10" width="6" height="2" fill="#0D111E" />
    <rect x="7" y="5" width="2" height="4" fill="#C9F61C" />
    <rect x="6" y="6" width="4" height="2" fill="#C9F61C" />
    <rect x="4" y="13" width="8" height="2" fill="#0D111E" />
  </svg>
);

const PixelLegendIcon = () => (
  <svg viewBox="0 0 16 16" className="w-8 h-8" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="2" y="4" width="2" height="4" fill="#C9F61C" />
    <rect x="7" y="3" width="2" height="5" fill="#C9F61C" />
    <rect x="12" y="4" width="2" height="4" fill="#C9F61C" />
    <rect x="2" y="8" width="12" height="5" fill="#C9F61C" />
  </svg>
);

const LEVELS = [
  {
    lvl: "LVL 1",
    name: "NOVICE",
    xp: "0 XP",
    bg: "bg-white",
    icon: <PixelNoviceIcon />,
  },
  {
    lvl: "LVL 5",
    name: "SCOUT",
    xp: "500 XP",
    bg: "bg-[#C9F61C]",
    icon: <PixelScoutIcon />,
  },
  {
    lvl: "LVL 10",
    name: "KNIGHT",
    xp: "2,000 XP",
    bg: "bg-white",
    icon: <PixelKnightIcon />,
  },
  {
    lvl: "LVL 20",
    name: "SAGE",
    xp: "6,000 XP",
    bg: "bg-[#C9F61C]",
    icon: <PixelSageIcon />,
  },
  {
    lvl: "LVL 50",
    name: "LEGEND",
    xp: "20,000 XP",
    bg: "bg-white",
    icon: <PixelLegendIcon />,
  },
];

const QUEST_MOVES = [
  {
    num: "1",
    title: "ANSWER",
    desc: "Write answers in your own words.",
  },
  {
    num: "2",
    title: "GET GRADED",
    desc: "AI feedback shows what you missed.",
  },
  {
    num: "3",
    title: "LEVEL UP",
    desc: "Harder questions as you improve.",
  },
  {
    num: "4",
    title: "REVIEW",
    desc: "Spaced reviews right before you forget.",
  },
];

const LEADERBOARD_ROWS = [
  { rank: 1, name: "Aarav", tier: "Sage", xp: "9,420 XP", isYou: false },
  { rank: 2, name: "Meera", tier: "Knight", xp: "8,810 XP", isYou: false },
  { rank: 3, name: "You", tier: "Knight", xp: "7,650 XP", isYou: true },
  { rank: 4, name: "Kabir", tier: "Scout", xp: "6,200 XP", isYou: false },
];

const STREAK_DAYS = [
  { label: "M", done: true },
  { label: "T", done: true },
  { label: "W", done: true },
  { label: "T", done: true },
  { label: "F", done: true },
  { label: "S", done: true },
  { label: "S", done: false },
];

const Landing = () => {
  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans overflow-x-hidden">
      {/* ── Navbar ── */}
      <header className="sticky top-0 z-50 bg-white border-b-2 border-[#0D111E]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 bg-[#C9F61C] border-2 border-[#0D111E] flex items-center justify-center shadow-[2px_2px_0_#0D111E] group-hover:translate-x-[-1px] group-hover:translate-y-[-1px] transition-transform">
              <svg viewBox="0 0 16 16" className="w-5 h-5" shapeRendering="crispEdges" aria-hidden="true">
                <rect x="4" y="2" width="8" height="2" fill="#162BF5" />
                <rect x="2" y="4" width="12" height="6" fill="#162BF5" />
                <rect x="4" y="10" width="8" height="2" fill="#162BF5" />
                <rect x="5" y="12" width="6" height="2" fill="#162BF5" />
                <rect x="7" y="4" width="2" height="6" fill="#C9F61C" />
                <rect x="4" y="6" width="2" height="2" fill="#C9F61C" />
                <rect x="10" y="6" width="2" height="2" fill="#C9F61C" />
              </svg>
            </div>
            <span className="font-pixel text-sm sm:text-base tracking-wider text-[#0D111E]">
              NEUROTUTOR
            </span>
          </Link>

          <nav className="flex items-center gap-4 sm:gap-7">
            <a
              href="#levels"
              className="hidden md:inline text-sm font-medium text-[#0D111E] hover:text-[#162BF5] transition-colors"
            >
              Levels
            </a>
            <a
              href="#quests"
              className="hidden md:inline text-sm font-medium text-[#0D111E] hover:text-[#162BF5] transition-colors"
            >
              Quests
            </a>
            <a
              href="#leaderboard"
              className="hidden md:inline text-sm font-medium text-[#0D111E] hover:text-[#162BF5] transition-colors"
            >
              Leaderboard
            </a>
            <Link
              to="/login"
              className="text-sm font-semibold text-[#0D111E] hover:text-[#162BF5] transition-colors"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all px-4 py-2 font-pixel text-[11px] sm:text-xs text-[#0D111E]"
            >
              PLAY FREE
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Hero Copy */}
          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-block bg-[#0D111E] text-[#C9F61C] font-pixel text-[11px] px-3 py-1.5 tracking-wider">
              PLAYER 1 READY
            </div>

            <h1 className="font-arcade font-bold text-5xl sm:text-6xl lg:text-[64px] leading-[0.98] tracking-tight text-[#0D111E] uppercase">
              STUDY LIKE
              <br />
              IT&apos;S A{" "}
              <span className="inline-block bg-[#162BF5] text-white px-3.5 py-1 mt-1">
                GAME.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#4B5568] max-w-md leading-relaxed">
              Answer questions, earn XP, climb levels and beat your forgetting
              curve. NeuroTutor turns every topic into a quest you actually want
              to finish.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link
                to="/register"
                className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[3px] hover:translate-y-[3px] transition-all px-7 py-3.5 font-pixel text-xs tracking-wider"
              >
                START QUEST
              </Link>
              <a
                href="#quests"
                className="bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[3px] hover:translate-y-[3px] transition-all px-7 py-3.5 font-pixel text-xs tracking-wider"
              >
                HOW IT WORKS
              </a>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs font-medium text-[#4B5568]">
              <Link
                to="/interview"
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#C9F61C] text-[#0D111E] font-pixel text-[10px] transition-colors"
              >
                <span className="w-2 h-2 bg-[#162BF5] inline-block animate-pulse" />
                MOCK INTERVIEW WITH DANIEL →
              </Link>
            </div>
          </Motion.div>

          {/* Right Hero Animated Learning Curve */}
          <Motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: "easeOut" }}
            className="lg:col-span-6"
          >
            <LearningCurveQuestCard />
          </Motion.div>
        </div>
      </section>

      {/* ── Lime Subject Marquee Ribbon ── */}
      <div className="bg-[#C9F61C] border-y-2 border-[#0D111E] py-3 overflow-hidden">
        <div className="flex w-max animate-marquee whitespace-nowrap">
          {[...SUBJECTS, ...SUBJECTS].map((subject, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-5 mx-3 font-pixel text-xs text-[#0D111E] tracking-wider"
            >
              <span>{subject}</span>
              <span aria-hidden="true">★</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Five Levels Progression Section ── */}
      <section id="levels" className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
        <Motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="space-y-4 mb-12"
        >
          <div className="inline-block bg-[#0D111E] text-[#C9F61C] font-pixel text-[11px] px-3 py-1.5 tracking-wider">
            PROGRESSION
          </div>
          <h2 className="font-arcade font-bold text-4xl sm:text-5xl leading-[1.02] tracking-tight text-[#0D111E] uppercase">
            FIVE LEVELS FROM
            <br />
            NOVICE TO LEGEND
          </h2>
          <p className="text-[#4B5568] max-w-xl text-base">
            Every correct answer earns XP. Higher levels unlock harder
            questions and mock interviews.
          </p>
        </Motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {LEVELS.map((item, idx) => (
            <Motion.div
              key={item.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: idx * 0.07 }}
              whileHover={{ y: -4 }}
              className={`${item.bg} border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-5 flex flex-col justify-between min-h-[180px] transition-shadow hover:shadow-[7px_7px_0_#0D111E]`}
            >
              <div className="mb-8">{item.icon}</div>
              <div>
                <div className="font-pixel text-[10px] text-[#0D111E]/75 tracking-wider mb-1">
                  {item.lvl}
                </div>
                <div className="font-arcade font-bold text-xl text-[#0D111E] tracking-wide">
                  {item.name}
                </div>
                <div className="text-xs text-[#0D111E]/70 font-medium mt-1">
                  {item.xp}
                </div>
              </div>
            </Motion.div>
          ))}
        </div>
      </section>

      {/* ── Dark Section: The Quest Loop ── */}
      <section id="quests" className="bg-[#090B14] text-white py-20 border-y-2 border-[#0D111E]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45 }}
            className="space-y-4 mb-12"
          >
            <div className="inline-block bg-[#C9F61C] text-[#0D111E] font-pixel text-[11px] px-3 py-1.5 tracking-wider">
              THE QUEST LOOP
            </div>
            <h2 className="font-arcade font-bold text-4xl sm:text-5xl leading-[1.02] tracking-tight text-white uppercase">
              FOUR MOVES TO
              <br />
              MASTERY
            </h2>
            <p className="text-[#9CA3AF] max-w-xl text-base">
              The same loop every session, tuned to what you keep forgetting.
            </p>
          </Motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {QUEST_MOVES.map((step, idx) => (
              <Motion.div
                key={step.num}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                whileHover={{ y: -4 }}
                className="bg-[#0B1028] border-2 border-[#1B2AF0] p-6 flex flex-col justify-between min-h-[185px] hover:border-[#C9F61C] transition-colors"
              >
                <div className="w-7 h-7 bg-[#C9F61C] text-[#0D111E] font-pixel text-xs flex items-center justify-center mb-6">
                  {step.num}
                </div>
                <div>
                  <h3 className="font-arcade font-bold text-xl text-white uppercase tracking-wide mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              </Motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Weekly Leaderboard & Daily Streak ── */}
      <section id="leaderboard" className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Weekly Leaderboard Card */}
          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45 }}
            className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 sm:p-7"
          >
            <h3 className="font-arcade font-bold text-xl text-[#0D111E] uppercase tracking-wide mb-5">
              WEEKLY LEADERBOARD
            </h3>

            <div className="divide-y divide-[#E2E6F2]">
              {LEADERBOARD_ROWS.map((row) => (
                <div
                  key={row.rank}
                  className={`flex items-center justify-between py-3 px-3 ${
                    row.isYou
                      ? "bg-[#C9F61C] border-2 border-[#0D111E] my-1 font-semibold"
                      : ""
                  }`}
                >
                  <div className="flex items-center gap-5">
                    <span className="font-pixel text-xs text-[#0D111E] w-4">
                      {row.rank}
                    </span>
                    <span className="text-sm sm:text-base text-[#0D111E]">
                      {row.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="bg-white border-2 border-[#0D111E] text-[#0D111E] text-xs font-semibold px-2.5 py-0.5">
                      {row.tier}
                    </span>
                    <span className="text-sm font-bold text-[#0D111E] min-w-[72px] text-right">
                      {row.xp}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Motion.div>

          {/* Daily Streak Card */}
          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 sm:p-7 flex flex-col justify-between"
          >
            <div>
              <h3 className="font-arcade font-bold text-xl text-white uppercase tracking-wide mb-3">
                DAILY STREAK
              </h3>
              <div className="font-pixel text-3xl sm:text-4xl text-[#C9F61C] tracking-wider mb-6">
                12 DAYS
              </div>

              <div className="grid grid-cols-7 gap-2.5 mb-6">
                {STREAK_DAYS.map((day, idx) => (
                  <Motion.div
                    key={idx}
                    whileHover={{ y: -2 }}
                    className={`aspect-square flex items-center justify-center font-pixel text-xs ${
                      day.done
                        ? "bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E]"
                        : "bg-white text-[#0D111E] border-2 border-dashed border-[#C9F61C] animate-pulse"
                    }`}
                  >
                    {day.label}
                  </Motion.div>
                ))}
              </div>
            </div>

            <p className="text-sm text-white/90">
              Keep it going to earn the Streak Shield badge.
            </p>
          </Motion.div>
        </div>
      </section>

      {/* ── Bottom Lime CTA Section ── */}
      <section className="bg-[#C9F61C] border-t-2 border-[#0D111E] py-20 px-4 text-center">
        <Motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="max-w-3xl mx-auto space-y-5"
        >
          <h2 className="font-arcade font-bold text-4xl sm:text-5xl text-[#0D111E] uppercase tracking-tight">
            READY, PLAYER ONE?
          </h2>
          <p className="text-base text-[#0D111E]/85">
            Free to start. Your first quest takes five minutes.
          </p>
          <div className="pt-2 flex flex-col items-center gap-4">
            <Link
              to="/register"
              className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[3px] hover:translate-y-[3px] transition-all px-8 py-4 font-pixel text-xs tracking-wider"
            >
              CREATE FREE ACCOUNT
            </Link>
            <div className="flex items-center gap-5 text-xs font-semibold text-[#0D111E]/80">
              <Link to="/login" className="underline hover:text-[#162BF5]">
                Already have an account? Login
              </Link>
              <span>·</span>
              <Link to="/interview" className="underline hover:text-[#162BF5]">
                Try AI Interviewer (Daniel)
              </Link>
            </div>
          </div>
        </Motion.div>
      </section>
    </div>
  );
};

export default Landing;
