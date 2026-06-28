import React, { useRef, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import useInterviewStore from "../../stores/interviewStore";

/**
 * VoiceVisualizer — GPU-accelerated canvas waveform that reacts to audio.
 *
 * Renders a symmetric waveform line beneath the avatar.
 * Color and amplitude adapt to the current voice state.
 *
 * In Phase 1: driven by mock audioLevel oscillation.
 * In Phase 3: driven by real Web Audio AnalyserNode FFT data.
 */

const STATE_COLORS = {
  idle: { line: "rgba(255,255,255,0.15)", glow: "rgba(255,255,255,0.08)", shadow: "rgba(255,255,255,0.05)" },
  listening: { line: "rgba(0,243,255,0.9)", glow: "rgba(0,243,255,0.4)", shadow: "rgba(0,243,255,0.15)" },
  thinking: { line: "rgba(251,191,36,0.7)", glow: "rgba(251,191,36,0.3)", shadow: "rgba(251,191,36,0.1)" },
  speaking: { line: "rgba(188,19,254,0.9)", glow: "rgba(188,19,254,0.4)", shadow: "rgba(188,19,254,0.15)" },
};

const NUM_BARS = 64;

const VoiceVisualizer = () => {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const waveDataRef = useRef(new Array(NUM_BARS).fill(0));
  const timeRef = useRef(0);

  const voiceState = useInterviewStore((s) => s.voiceState);
  const audioLevel = useInterviewStore((s) => s.audioLevel);

  const colors = STATE_COLORS[voiceState] || STATE_COLORS.idle;

  // Keep a ref to latest values without re-creating the draw function
  const stateRef = useRef({ voiceState, audioLevel, colors });
  useEffect(() => {
    stateRef.current = { voiceState, audioLevel, colors };
  }, [voiceState, audioLevel, colors]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const { voiceState: vs, audioLevel: al, colors: c } = stateRef.current;

    // Clear
    ctx.clearRect(0, 0, width, height);

    const mid = height / 2;
    const isActive = vs === "speaking" || vs === "listening";

    // Update wave data — smooth each bar toward a target
    const now = (timeRef.current += 0.016);

    for (let i = 0; i < NUM_BARS; i++) {
      const x = i / NUM_BARS; // 0..1
      // Centre bars are taller, edges taper off
      const envelope = Math.sin(x * Math.PI);
      // Multi-frequency wave for natural look
      const f1 = Math.sin(now * 4.5 + i * 0.35) * 0.5;
      const f2 = Math.sin(now * 7.2 + i * 0.65) * 0.3;
      const f3 = Math.sin(now * 2.1 + i * 0.15) * 0.2;
      const wave = (f1 + f2 + f3) * envelope;

      const targetHeight = isActive
        ? Math.abs(wave) * al * (height * 0.42) + al * 2
        : Math.abs(wave) * 0.06 * (height * 0.2) + 1;

      // Lerp toward target
      waveDataRef.current[i] = waveDataRef.current[i] * 0.75 + targetHeight * 0.25;
    }

    const barW = width / NUM_BARS;

    // ── Glow pass ─────────────────────────────────────────────────
    ctx.shadowBlur = isActive ? 18 : 4;
    ctx.shadowColor = c.glow;

    // ── Draw mirrored bars (top and bottom of centerline) ─────────
    ctx.fillStyle = c.line;

    for (let i = 0; i < NUM_BARS; i++) {
      const x = i * barW + barW * 0.15;
      const bw = barW * 0.7;
      const h = waveDataRef.current[i];

      // Top half (above center)
      ctx.beginPath();
      ctx.roundRect(x, mid - h, bw, h, 2);
      ctx.fill();

      // Bottom half (mirror)
      ctx.beginPath();
      ctx.roundRect(x, mid, bw, h, 2);
      ctx.fill();
    }

    // ── Subtle centerline ─────────────────────────────────────────
    ctx.shadowBlur = 0;
    ctx.strokeStyle = c.shadow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(width, mid);
    ctx.stroke();

    animFrameRef.current = requestAnimationFrame(draw);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      const ctx = canvas.getContext("2d");
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    animFrameRef.current = requestAnimationFrame(draw);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [draw]);

  return (
    <div className="relative w-full flex items-center justify-center" style={{ height: 72 }}>
      {/* Fade edges */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background:
            "linear-gradient(to right, #07070f 0%, transparent 12%, transparent 88%, #07070f 100%)",
        }}
      />
      <motion.canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ display: "block" }}
        animate={{ opacity: voiceState === "idle" ? 0.4 : 1 }}
        transition={{ duration: 0.5 }}
      />
    </div>
  );
};

export default VoiceVisualizer;
