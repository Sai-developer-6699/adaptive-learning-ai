import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import useInterviewStore from "../../stores/interviewStore";
import useInterviewFlow from "../../hooks/useInterviewFlow";

/**
 * InterviewControls — the three-button control bar at the bottom.
 *
 * Layout:
 *   [Mute]         [● Push-to-Talk]         [End Interview]
 *
 * The center button is the primary interaction: hold to speak, release to submit.
 * In Phase 1: simulates the flow with mock timers.
 */

const MicIcon = ({ active, muted }) => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
    <rect x="9" y="3" width="10" height="16" rx="5" fill={muted ? "rgba(255,80,80,0.8)" : active ? "#00f3ff" : "white"} />
    <path
      d="M5 14c0 5 3.8 9 9 9s9-4 9-9"
      stroke={muted ? "rgba(255,80,80,0.8)" : active ? "#00f3ff" : "white"}
      strokeWidth="2"
      strokeLinecap="round"
    />
    <line x1="14" y1="23" x2="14" y2="27" stroke={muted ? "rgba(255,80,80,0.8)" : active ? "#00f3ff" : "white"} strokeWidth="2" strokeLinecap="round" />
    {muted && (
      <line x1="4" y1="4" x2="24" y2="24" stroke="rgba(255,80,80,0.9)" strokeWidth="2.5" strokeLinecap="round" />
    )}
  </svg>
);

const InterviewControls = () => {
  const isMuted = useInterviewStore((s) => s.isMuted);
  const toggleMute = useInterviewStore((s) => s.toggleMute);
  const voiceState = useInterviewStore((s) => s.voiceState);
  const endInterview = useInterviewStore((s) => s.endInterview);
  const isInterviewEnded = useInterviewStore((s) => s.isInterviewEnded);
  const isHandsFree = useInterviewStore((s) => s.isHandsFree);
  const toggleHandsFree = useInterviewStore((s) => s.toggleHandsFree);

  const { startListening, stopListening } = useInterviewFlow();
  const navigate = useNavigate();

  const pressStartTimeRef = React.useRef(0);
  const isHoldingRef = React.useRef(false);
  const [isToggleMode, setIsToggleMode] = useState(false);

  const canSpeak = (voiceState === "idle" || voiceState === "speaking") && !isMuted && !isInterviewEnded;
  const isListening = voiceState === "listening";

  const handleMicDown = (e) => {
    if (e) {
      if (e.cancelable) e.preventDefault();
    }
    if (isHandsFree) return; // mic trigger disabled in hands-free mode
    if (!canSpeak && !isListening) return;

    // If already listening (from a toggle tap), click again to stop
    if (isListening && isToggleMode) {
      setIsToggleMode(false);
      stopListening();
      return;
    }

    if (!canSpeak) return;

    pressStartTimeRef.current = Date.now();
    isHoldingRef.current = true;
    setIsToggleMode(false);
    startListening();
  };

  const handleMicUp = (e) => {
    if (e) {
      if (e.cancelable) e.preventDefault();
    }
    if (isHandsFree) return;
    if (!isListening) return;

    const pressDuration = Date.now() - pressStartTimeRef.current;
    isHoldingRef.current = false;

    if (pressDuration < 350) {
      // It was a short tap! Remain in listening state (toggle mode)
      setIsToggleMode(true);
      console.log("[InterviewControls] 🎙 Short tap: switching to click-to-submit mode");
    } else {
      // Long press: stop recording immediately on release
      setIsToggleMode(false);
      console.log("[InterviewControls] 🎙 Long press release: submitting audio response");
      stopListening();
    }
  };

  const handleMouseLeave = () => {
    if (isHandsFree) return;
    // If user was holding the mouse down and drags away, release recording safely
    if (isHoldingRef.current && isListening && !isToggleMode) {
      console.log("[InterviewControls] 🎙 Mouse left button while holding: auto-submitting");
      isHoldingRef.current = false;
      stopListening();
    }
  };

  const handleEnd = () => {
    endInterview();
    navigate("/dashboard");
  };

  return (
    <div
      className="flex items-center justify-center gap-6 px-8 py-6"
      style={{
        background: "rgba(7,7,15,0.85)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderTop: "1px solid rgba(255,255,255,0.05)",
      }}
    >
      {/* ── Mute button ── */}
      <div className="flex flex-col items-center gap-1.5 w-20">
        <motion.button
          onClick={toggleMute}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${
            isMuted
              ? "bg-red-500/15 border border-red-500/40"
              : "bg-white/5 border border-white/10 hover:bg-white/10"
          }`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
            {isMuted ? (
              <>
                <path d="M7 7.5A3 3 0 0113 10v0a3 3 0 01-6 0V7.5z" fill="rgba(255,80,80,0.8)" />
                <path d="M4 10c0 3.3 2.7 6 6 6s6-2.7 6-6" stroke="rgba(255,80,80,0.8)" strokeWidth="1.5" strokeLinecap="round"/>
                <line x1="10" y1="16" x2="10" y2="19" stroke="rgba(255,80,80,0.8)" strokeWidth="1.5" strokeLinecap="round"/>
                <line x1="3" y1="3" x2="17" y2="17" stroke="rgba(255,80,80,0.9)" strokeWidth="1.8" strokeLinecap="round"/>
              </>
            ) : (
              <>
                <path d="M7 7.5A3 3 0 0113 10v0a3 3 0 01-6 0V7.5z" fill="rgba(255,255,255,0.7)" />
                <path d="M4 10c0 3.3 2.7 6 6 6s6-2.7 6-6" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round"/>
                <line x1="10" y1="16" x2="10" y2="19" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round"/>
              </>
            )}
          </svg>
        </motion.button>
        <span className="text-[10px] text-white/30 font-medium">{isMuted ? "Unmute" : "Mute"}</span>
      </div>

      {/* ── Hands-Free Mode Toggle ── */}
      <div className="flex flex-col items-center gap-1.5 w-20">
        <motion.button
          onClick={toggleHandsFree}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${
            isHandsFree
              ? "bg-cyan-500/15 border border-cyan-500/50 text-cyan-400"
              : "bg-white/5 border border-white/10 hover:bg-white/10 text-white/60"
          }`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 10v4" />
            <path d="M6 6v12" />
            <path d="M9 3v18" />
            <path d="M12 7v10" />
            <path d="M15 5v14" />
            <path d="M18 8v8" />
            <path d="M21 10v4" />
          </svg>
        </motion.button>
        <span className="text-[10px] text-white/30 font-medium">{isHandsFree ? "Auto Mode" : "Auto Mode"}</span>
      </div>

      {/* ── Push-to-Talk (center) ── */}
      <div className="flex flex-col items-center gap-1.5 min-w-[150px]">
        <motion.button
          onMouseDown={handleMicDown}
          onMouseUp={handleMicUp}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleMicDown}
          onTouchEnd={handleMicUp}
          disabled={(!canSpeak && !isListening) || isInterviewEnded || isHandsFree}
          className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all overflow-hidden
            ${isInterviewEnded ? "opacity-30 cursor-not-allowed" : isHandsFree ? "opacity-90 cursor-default" : "cursor-pointer"}`}
          whileHover={canSpeak && !isHandsFree ? { scale: 1.05 } : {}}
          whileTap={canSpeak && !isHandsFree ? { scale: 0.94 } : {}}
          style={{
            background: isListening
              ? isHandsFree
                ? "radial-gradient(circle, rgba(6,182,212,0.3) 0%, rgba(8,145,178,0.3) 100%)"
                : "radial-gradient(circle, rgba(0,243,255,0.25) 0%, rgba(0,120,200,0.3) 100%)"
              : voiceState === "thinking"
              ? "radial-gradient(circle, rgba(251,191,36,0.2) 0%, rgba(180,120,0,0.2) 100%)"
              : voiceState === "speaking"
              ? "radial-gradient(circle, rgba(100,80,180,0.2) 0%, rgba(60,40,120,0.2) 100%)"
              : "radial-gradient(circle, rgba(60,80,180,0.6) 0%, rgba(30,50,150,0.8) 100%)",
            border: isListening
              ? isHandsFree
                ? "2px solid rgba(6,182,212,0.7)"
                : "2px solid rgba(0,243,255,0.6)"
              : "2px solid rgba(100,120,255,0.4)",
            boxShadow: isListening
              ? isHandsFree
                ? "0 0 40px rgba(6,182,212,0.4), 0 0 80px rgba(6,182,212,0.15)"
                : "0 0 40px rgba(0,243,255,0.4), 0 0 80px rgba(0,243,255,0.15)"
              : "0 0 30px rgba(60,80,220,0.3)",
          }}
        >
          {/* Pulse ring when listening */}
          {isListening && (
            <motion.div
              className={`absolute inset-0 rounded-full border-2 ${isHandsFree ? "border-cyan-500/40" : "border-cyan-400/40"}`}
              animate={{ scale: [1, 1.4], opacity: [0.6, 0] }}
              transition={{ duration: 1, repeat: Infinity }}
            />
          )}
          <MicIcon active={isListening} muted={isMuted} />
        </motion.button>
        <span className="text-[11px] text-white/30 font-medium text-center">
          {isListening
            ? isHandsFree
              ? "Auto (VAD) listening..."
              : isToggleMode
              ? "Click to submit"
              : "Release to submit"
            : voiceState === "thinking"
            ? "Processing…"
            : voiceState === "speaking"
            ? "AI speaking — tap to interrupt"
            : isHandsFree
            ? "Waiting for speech..."
            : "Hold or Click to speak"}
        </span>
      </div>

      {/* ── End Interview ── */}
      <div className="flex flex-col items-center gap-1.5 w-20">
        <motion.button
          onClick={handleEnd}
          className="w-11 h-11 rounded-full flex items-center justify-center bg-white/5 border border-white/10 hover:bg-red-500/15 hover:border-red-500/40 transition-all group"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path
              d="M3.5 5.5C5 3.5 7 2.5 9 2.5s4 1 5.5 3"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="group-hover:stroke-red-400 transition-colors"
            />
            <rect
              x="5.5"
              y="7"
              width="7"
              height="5"
              rx="1"
              fill="rgba(255,255,255,0.5)"
              className="group-hover:fill-red-400 transition-colors"
            />
            <path d="M3 9.5H1.5M16.5 9.5H15" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" strokeLinecap="round" className="group-hover:stroke-red-400 transition-colors" />
          </svg>
        </motion.button>
        <span className="text-[10px] text-white/30 font-medium">End</span>
      </div>
    </div>
  );
};

export default InterviewControls;
