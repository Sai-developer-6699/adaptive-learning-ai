import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import useInterviewStore from "../../stores/interviewStore";

/**
 * VoiceStateGlow — the ambient glow ring around / beneath the avatar
 * that visually communicates the current interview state without text.
 *
 * States:
 *   idle      → dim white pulse (breathing)
 *   listening → cyan pulsing ring (recording)
 *   thinking  → gold rotating halo
 *   speaking  → purple wave ring
 */

const GLOW_CONFIG = {
  idle: {
    color: "rgba(255,255,255,0.06)",
    border: "rgba(255,255,255,0.08)",
    size: 340,
    animate: { opacity: [0.4, 0.7, 0.4], scale: [1, 1.02, 1] },
    duration: 4,
  },
  listening: {
    color: "rgba(0,243,255,0.08)",
    border: "rgba(0,243,255,0.35)",
    size: 360,
    animate: { opacity: [0.6, 1, 0.6], scale: [1, 1.04, 1] },
    duration: 1.5,
  },
  thinking: {
    color: "rgba(251,191,36,0.06)",
    border: "rgba(251,191,36,0.3)",
    size: 350,
    animate: { opacity: [0.5, 0.9, 0.5], rotate: [0, 360] },
    duration: 3,
  },
  speaking: {
    color: "rgba(188,19,254,0.07)",
    border: "rgba(188,19,254,0.28)",
    size: 365,
    animate: { opacity: [0.7, 1, 0.7], scale: [1, 1.05, 1] },
    duration: 0.8,
  },
};

const VoiceStateGlow = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const cfg = GLOW_CONFIG[voiceState] || GLOW_CONFIG.idle;

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      {/* Outer diffuse glow */}
      <AnimatePresence mode="wait">
        <motion.div
          key={voiceState}
          className="absolute rounded-full"
          style={{
            width: cfg.size + 80,
            height: cfg.size + 80,
            background: `radial-gradient(ellipse at center, ${cfg.color} 0%, transparent 70%)`,
          }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.5 }}
        />
      </AnimatePresence>

      {/* Inner ring */}
      <motion.div
        className="absolute rounded-full"
        style={{
          width: cfg.size,
          height: cfg.size,
          border: `1.5px solid ${cfg.border}`,
          boxShadow: `0 0 30px 0 ${cfg.color}, inset 0 0 30px 0 ${cfg.color}`,
        }}
        animate={cfg.animate}
        transition={{
          duration: cfg.duration,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      {/* Listening: extra concentric rings */}
      {voiceState === "listening" && (
        <>
          <motion.div
            className="absolute rounded-full border border-cyan-400/15"
            style={{ width: cfg.size + 40, height: cfg.size + 40 }}
            animate={{ opacity: [0.3, 0.6, 0.3], scale: [1, 1.06, 1] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: 0.3 }}
          />
          <motion.div
            className="absolute rounded-full border border-cyan-400/08"
            style={{ width: cfg.size + 80, height: cfg.size + 80 }}
            animate={{ opacity: [0.2, 0.4, 0.2], scale: [1, 1.08, 1] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: 0.6 }}
          />
        </>
      )}

      {/* Thinking: rotating dashed ring */}
      {voiceState === "thinking" && (
        <motion.div
          className="absolute rounded-full"
          style={{
            width: cfg.size + 20,
            height: cfg.size + 20,
            border: "1px dashed rgba(251,191,36,0.25)",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
        />
      )}
    </div>
  );
};

export default VoiceStateGlow;
