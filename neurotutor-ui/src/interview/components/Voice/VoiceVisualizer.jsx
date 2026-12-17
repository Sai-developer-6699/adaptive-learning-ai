import React, { useRef, useEffect } from "react";
import { motion as Motion } from "framer-motion";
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
  idle: { line: "rgba(13,17,30,0.16)", glow: "rgba(13,17,30,0.05)", shadow: "rgba(13,17,30,0.05)" },
  listening: { line: "#162BF5", glow: "rgba(22,43,245,0.28)", shadow: "rgba(22,43,245,0.15)" },
  thinking: { line: "#D97706", glow: "rgba(217,119,6,0.25)", shadow: "rgba(217,119,6,0.1)" },
  speaking: { line: "#65A30D", glow: "rgba(201,246,28,0.45)", shadow: "rgba(201,246,28,0.2)" },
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      const ctx = canvas.getContext("2d");
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    const renderFrame = () => {
      const ctx = canvas.getContext("2d");
      const { width, height } = canvas;
      const { voiceState: vs, audioLevel: al, colors: c } = stateRef.current;

      ctx.clearRect(0, 0, width, height);

      const mid = height / 2;
      const isActive = vs === "speaking" || vs === "listening";
      const now = (timeRef.current += 0.016);

      for (let i = 0; i < NUM_BARS; i++) {
        const x = i / NUM_BARS;
        const envelope = Math.sin(x * Math.PI);
        const f1 = Math.sin(now * 4.5 + i * 0.35) * 0.5;
        const f2 = Math.sin(now * 7.2 + i * 0.65) * 0.3;
        const f3 = Math.sin(now * 2.1 + i * 0.15) * 0.2;
        const wave = (f1 + f2 + f3) * envelope;

        const targetHeight = isActive
          ? Math.abs(wave) * al * (height * 0.42) + al * 2
          : Math.abs(wave) * 0.06 * (height * 0.2) + 1;

        waveDataRef.current[i] = waveDataRef.current[i] * 0.75 + targetHeight * 0.25;
      }

      const barW = width / NUM_BARS;
      ctx.shadowBlur = isActive ? 18 : 4;
      ctx.shadowColor = c.glow;
      ctx.fillStyle = c.line;

      for (let i = 0; i < NUM_BARS; i++) {
        const x = i * barW + barW * 0.15;
        const bw = barW * 0.7;
        const h = waveDataRef.current[i];

        ctx.beginPath();
        ctx.roundRect(x, mid - h, bw, h, 2);
        ctx.fill();

        ctx.beginPath();
        ctx.roundRect(x, mid, bw, h, 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      ctx.strokeStyle = c.shadow;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(width, mid);
      ctx.stroke();

      animFrameRef.current = requestAnimationFrame(renderFrame);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    animFrameRef.current = requestAnimationFrame(renderFrame);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  return (
    <div className="relative w-full flex items-center justify-center" style={{ height: 42 }}>
      <Motion.canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ display: "block" }}
        animate={{ opacity: voiceState === "idle" ? 0.45 : 1 }}
        transition={{ duration: 0.35 }}
      />
    </div>
  );
};

export default VoiceVisualizer;
