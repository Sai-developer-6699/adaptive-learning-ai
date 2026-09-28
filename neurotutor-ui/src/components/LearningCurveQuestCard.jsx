import React, { useState, useEffect } from "react";
import { motion as Motion } from "framer-motion";

const WORLDS = [
  { id: 1, label: "WORLD 1 · DATABASES", topic: "B-Trees & ACID" },
  { id: 2, label: "WORLD 2 · ALGORITHMS", topic: "Dynamic Programming" },
  { id: 3, label: "WORLD 3 · SYSTEM DESIGN", topic: "Caching & Sharding" },
];

const NODES = [
  {
    id: 1,
    label: "1",
    xPct: 10,
    yPct: 82,
    clipWidth: 54,
    bloom: "Remember",
    xp: 250,
    level: 2,
    segments: 2,
    gain: "+25 XP",
  },
  {
    id: 2,
    label: "2",
    xPct: 30,
    yPct: 64,
    clipWidth: 142,
    bloom: "Understand",
    xp: 750,
    level: 5,
    segments: 4,
    gain: "+35 XP",
  },
  {
    id: 3,
    label: "3",
    xPct: 50,
    yPct: 48.8,
    clipWidth: 230,
    bloom: "Apply",
    xp: 1350,
    level: 8,
    segments: 6,
    gain: "+50 XP",
  },
  {
    id: 4,
    label: "4",
    xPct: 70,
    yPct: 33.6,
    clipWidth: 318,
    bloom: "Analyze",
    xp: 2000,
    level: 10,
    segments: 7,
    gain: "+75 XP",
  },
  {
    id: 5,
    label: "★",
    xPct: 90,
    yPct: 16.8,
    clipWidth: 440,
    bloom: "Mastery",
    xp: 3500,
    level: 15,
    segments: 10,
    gain: "+120 XP",
  },
];

const PixelBrainIcon = ({ className = "w-7 h-7", primary = "#FFFFFF", accent = "#162BF5" }) => (
  <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
    <rect x="4" y="1" width="8" height="2" fill={primary} />
    <rect x="2" y="3" width="12" height="2" fill={primary} />
    <rect x="1" y="5" width="14" height="5" fill={primary} />
    <rect x="2" y="10" width="12" height="2" fill={primary} />
    <rect x="4" y="12" width="3" height="2" fill={primary} />
    <rect x="9" y="12" width="3" height="2" fill={primary} />
    <rect x="5" y="14" width="6" height="1" fill={primary} />
    <rect x="7" y="3" width="2" height="8" fill={accent} />
    <rect x="4" y="5" width="2" height="3" fill={accent} />
    <rect x="10" y="5" width="2" height="3" fill={accent} />
    <rect x="3" y="8" width="2" height="1" fill={accent} />
    <rect x="11" y="8" width="2" height="1" fill={accent} />
  </svg>
);

const PixelStarIcon = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
    <rect x="7" y="1" width="2" height="3" fill="#0D111E" />
    <rect x="6" y="4" width="4" height="2" fill="#0D111E" />
    <rect x="1" y="6" width="14" height="2" fill="#0D111E" />
    <rect x="3" y="8" width="10" height="2" fill="#0D111E" />
    <rect x="4" y="10" width="8" height="2" fill="#0D111E" />
    <rect x="3" y="12" width="3" height="2" fill="#0D111E" />
    <rect x="10" y="12" width="3" height="2" fill="#0D111E" />
  </svg>
);

const MASTERY_PATH =
  "M 44 205 C 88 195, 100 172, 132 160 C 164 148, 186 125, 220 122 C 254 119, 276 102, 308 84 C 340 66, 366 50, 396 42";

const FORGETTING_PATH = "M 44 205 C 125 198, 235 218, 396 232";

const LearningCurveQuestCard = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [worldIndex, setWorldIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        if (prev >= NODES.length - 1) {
          setWorldIndex((w) => (w + 1) % WORLDS.length);
          return 0;
        }
        return prev + 1;
      });
    }, 2400);
    return () => clearInterval(timer);
  }, [isPaused]);

  const activeNode = NODES[activeIndex];
  const currentWorld = WORLDS[worldIndex];

  return (
    <div
      className="bg-[#162BF5] border-[3px] border-[#0D111E] shadow-[7px_7px_0_#0D111E] p-4 sm:p-5 select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Top HUD Bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={() => setWorldIndex((w) => (w + 1) % WORLDS.length)}
          title="Click to switch quest world"
          className="font-pixel text-[11px] sm:text-xs text-white tracking-wider hover:text-[#C9F61C] transition-colors flex items-center gap-2 text-left"
        >
          <span>{currentWorld.label}</span>
          <span className="hidden sm:inline-block text-[10px] text-white/65 font-mono">
            [{currentWorld.topic}]
          </span>
        </button>

        <span className="font-pixel text-xs text-[#C9F61C] tracking-wider tabular-nums min-w-[70px] text-right">
          {activeNode.gain}
        </span>
      </div>

      {/* Inner Playfield */}
      <div className="relative bg-[#0E1ED6] border-2 border-[#0D111E] h-[250px] sm:h-[275px] overflow-hidden">
        {/* Subtle arcade grid lines */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        {/* Bloom Stage Tag */}
        <div className="absolute top-2.5 left-3 z-10 flex items-center gap-2">
          <span className="bg-[#0D111E]/90 border border-[#C9F61C]/60 text-[#C9F61C] font-pixel text-[10px] px-2 py-0.5">
            STAGE {activeNode.id}/5 · {activeNode.bloom.toUpperCase()}
          </span>
        </div>

        {/* SVG Curves — clipPath prevents strokeDasharray/pathLength collision */}
        <svg
          viewBox="0 0 440 250"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <clipPath id="quest-progress-clip">
              <rect
                x="0"
                y="0"
                height="250"
                width={activeNode.clipWidth}
                style={{ transition: "width 0.65s cubic-bezier(0.22, 1, 0.36, 1)" }}
              />
            </clipPath>
          </defs>

          {/* Baseline Forgetting Curve */}
          <path
            d={FORGETTING_PATH}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="2.5"
            strokeDasharray="6 6"
          />

          {/* Dimmed full mastery track */}
          <path
            d={MASTERY_PATH}
            fill="none"
            stroke="rgba(201,246,28,0.26)"
            strokeWidth="5"
            strokeDasharray="10 8"
          />

          {/* Active illuminated mastery track (smoothly clipped, zero dash-fight) */}
          <g clipPath="url(#quest-progress-clip)">
            <path
              d={MASTERY_PATH}
              fill="none"
              stroke="#C9F61C"
              strokeWidth="5"
              strokeDasharray="10 8"
              className="animate-dash-flow"
            />
          </g>
        </svg>

        {/* Subtle Forgetting Curve caption */}
        <div className="absolute bottom-2 right-3 text-[9px] font-pixel text-white/40 tracking-wider pointer-events-none">
          FORGETTING CURVE ↘
        </div>

        {/* Interactive Nodes along the curve */}
        {NODES.map((node, idx) => {
          const isReached = idx <= activeIndex;
          const isCurrent = idx === activeIndex;
          const isFinal = node.id === 5;

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Stage ${node.id}: ${node.bloom}`}
              style={{
                left: `${node.xPct}%`,
                top: `${node.yPct}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group focus:outline-none"
            >
              <div
                style={{
                  transform: isCurrent ? "scale(1.14)" : "scale(1)",
                  transition: "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease",
                }}
                className={`flex items-center justify-center border-2 border-[#0D111E] font-pixel ${
                  isFinal
                    ? `w-10 h-10 sm:w-11 sm:h-11 ${
                        isReached
                          ? "bg-[#C9F61C] shadow-[0_0_14px_rgba(201,246,28,0.55)]"
                          : "bg-[#0D111E] text-[#C9F61C]"
                      }`
                    : `w-8 h-8 sm:w-9 sm:h-9 text-xs ${
                        isReached
                          ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                          : "bg-white text-[#0D111E] hover:bg-[#C9F61C]/80"
                      }`
                }`}
              >
                {isFinal ? (
                  isReached ? (
                    <PixelStarIcon className="w-5 h-5" />
                  ) : (
                    <span className="text-[#C9F61C] text-base">★</span>
                  )
                ) : (
                  node.label
                )}
              </div>
            </button>
          );
        })}

        {/* Animated Pixel Mascot hopping smoothly without flicker */}
        <Motion.div
          className="absolute z-20 pointer-events-none -translate-x-1/2"
          style={{ willChange: "left, top" }}
          animate={{
            left: `${activeNode.xPct}%`,
            top: `calc(${activeNode.yPct}% - 48px)`,
          }}
          transition={{
            type: "spring",
            stiffness: 180,
            damping: 22,
          }}
        >
          <Motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
            className="drop-shadow-[2px_2px_0_#0D111E]"
          >
            <PixelBrainIcon className="w-8 h-8 sm:w-9 sm:h-9" primary="#FFFFFF" accent="#0E1ED6" />
          </Motion.div>
        </Motion.div>
      </div>

      {/* Bottom Segmented XP HUD */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
          <div className="w-6 h-6 bg-[#0D111E] border border-white/20 flex items-center justify-center flex-shrink-0">
            <PixelBrainIcon className="w-4 h-4" primary="#8AA8FF" accent="#0D111E" />
          </div>
          <div className="flex gap-1 flex-1 max-w-[230px]">
            {Array.from({ length: 10 }).map((_, i) => {
              const filled = i < activeNode.segments;
              return (
                <div
                  key={i}
                  style={{
                    backgroundColor: filled ? "#C9F61C" : "#1B2A9E",
                    transition: `background-color 0.25s ease ${i * 20}ms`,
                  }}
                  className="h-3.5 flex-1 border border-[#0D111E]"
                />
              );
            })}
          </div>
        </div>

        <div className="font-pixel text-[11px] text-white tracking-wider whitespace-nowrap tabular-nums">
          LVL {activeNode.level} · {activeNode.xp.toLocaleString()} XP
        </div>
      </div>
    </div>
  );
};

export default LearningCurveQuestCard;
