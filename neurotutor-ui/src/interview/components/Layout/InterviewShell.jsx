import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import AvatarCanvas from "../Avatar/AvatarCanvas";
import VoiceVisualizer from "../Voice/VoiceVisualizer";
import VoiceStateGlow from "../Interview/VoiceStateGlow";
import CurrentQuestion from "../Interview/CurrentQuestion";
import InterviewControls from "../Interview/InterviewControls";
import QuestionHistory from "../Interview/QuestionHistory";
import useInterviewStore from "../../stores/interviewStore";

/**
 * InterviewShell — the master full-screen layout.
 *
 * Layout:
 * ┌────────────────────────────────────────┬──────────────┐
 * │                                        │              │
 * │          Avatar Area (flex-1)          │  Q History   │
 * │     • CurrentQuestion overlay (top)    │  Panel w-72  │
 * │     • AvatarCanvas (center, 3D)        │              │
 * │     • VoiceStateGlow (behind avatar)   │              │
 * │     • VoiceVisualizer (bottom edge)    │              │
 * ├────────────────────────────────────────┤              │
 * │          InterviewControls (h-28)      │              │
 * └────────────────────────────────────────┴──────────────┘
 *
 * The header is minimal: logo + LIVE badge + question counter only.
 */

const LiveBadge = () => (
  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/25">
    <motion.span
      className="w-1.5 h-1.5 rounded-full bg-red-400"
      animate={{ opacity: [1, 0.3, 1] }}
      transition={{ duration: 1.4, repeat: Infinity }}
    />
    <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">Live</span>
  </div>
);

const InterviewShell = () => {
  const company = useInterviewStore((s) => s.company);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const completedCount = questions.filter((q) => q.completed).length;
  const isPanelOpen = useInterviewStore((s) => s.isPanelOpen);

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden"
      style={{ background: "#07070f", fontFamily: "Inter, sans-serif" }}
    >
      {/* ── Minimal Header ── */}
      <header
        className="flex items-center justify-between px-6 py-3 flex-shrink-0 z-30"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-lg flex items-center justify-center text-black font-black text-sm">
            N
          </div>
          <span className="text-white/60 text-sm font-medium">
            AI Interview
            {company && <span className="text-white/30 ml-1.5">· {company}</span>}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Question progress */}
          {questions.length > 0 && (
            <span className="text-white/25 text-xs font-mono">
              {completedCount}/{questions.length}
            </span>
          )}
          <LiveBadge />
        </div>
      </header>

      {/* ── Main area ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ── Avatar + controls column ── */}
        <div className="flex flex-col flex-1 overflow-hidden relative">
          {/* Avatar viewport */}
          <div className="relative flex-1 overflow-hidden">
            {/* State glow ring (positioned behind avatar) */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
              <VoiceStateGlow />
            </div>

            {/* Three.js canvas */}
            <div className="absolute inset-0 z-10">
              <AvatarCanvas />
            </div>

            {/* Question text overlay */}
            <div className="absolute inset-0 z-20 pointer-events-none">
              <CurrentQuestion />
            </div>

            {/* Waveform — sits at the bottom of the avatar area */}
            <div className="absolute bottom-0 left-0 right-0 z-20 px-8 pb-2">
              <VoiceVisualizer />
            </div>
          </div>

          {/* Controls bar */}
          <div className="flex-shrink-0 z-30">
            <InterviewControls />
          </div>
        </div>

        {/* ── Question history panel (right) ── */}
        <div className="flex-shrink-0 relative z-30">
          <QuestionHistory />
        </div>
      </div>
    </div>
  );
};

export default InterviewShell;
