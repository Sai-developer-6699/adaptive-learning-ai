import React, { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment, ContactShadows, Preload } from "@react-three/drei";
import { motion } from "framer-motion";
import AvatarController from "./AvatarController";
import useInterviewStore from "../../stores/interviewStore";

/**
 * AvatarCanvas — the full-screen WebGL scene that renders the AI interviewer.
 *
 * Scene composition:
 *   - Soft environment map for realistic material reflections
 *   - Warm key light (left) + cool fill light (right) for interview-room feel
 *   - Contact shadows for grounding the avatar
 *   - Suspense with a skeleton loader while the .glb loads
 */

// State-aware background gradient
const BG_GRADIENTS = {
  idle: "from-[#07070f] via-[#0a0a1a] to-[#050510]",
  listening: "from-[#060e14] via-[#070d18] to-[#050510]",
  thinking: "from-[#0c0a08] via-[#0e0c08] to-[#070610]",
  speaking: "from-[#08060e] via-[#0a0714] to-[#060510]",
};

// State-aware vignette color
const VIGNETTE_COLORS = {
  idle: "rgba(0,0,0,0)",
  listening: "rgba(0,243,255,0.06)",
  thinking: "rgba(251,191,36,0.05)",
  speaking: "rgba(188,19,254,0.07)",
};

const AvatarFallback = () => (
  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
    <div className="w-24 h-24 rounded-full bg-white/5 animate-pulse border border-white/10" />
    <div className="flex gap-1.5">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-2 h-2 rounded-full bg-cyan-500/40 animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
    <p className="text-white/30 text-sm font-medium">Preparing interviewer…</p>
  </div>
);

const AvatarCanvas = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Background gradient — shifts per state */}
      <motion.div
        className={`absolute inset-0 bg-gradient-to-b ${BG_GRADIENTS[voiceState] || BG_GRADIENTS.idle}`}
        animate={{ opacity: 1 }}
        transition={{ duration: 1 }}
      />

      {/* Subtle virtual-room depth: blurred office BG radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 80%, rgba(20,20,40,0.7) 0%, transparent 100%)",
        }}
      />

      {/* State vignette overlay */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{
          boxShadow: `inset 0 0 120px 40px ${VIGNETTE_COLORS[voiceState] || "rgba(0,0,0,0)"}`,
        }}
        transition={{ duration: 0.8 }}
      />

      {/* Three.js Canvas */}
      <Canvas
        camera={{ position: [0, 0.1, 2.2], fov: 42 }}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        style={{ position: "absolute", inset: 0 }}
      >
        {/* Ambient base */}
        <ambientLight intensity={0.4} />

        {/* Warm key light (left of camera) */}
        <pointLight position={[-1.5, 1.5, 2]} intensity={1.8} color="#ffe8c8" />

        {/* Cool fill / backlight (right) */}
        <pointLight position={[2, 0.5, -1]} intensity={0.9} color="#a8c4ff" />

        {/* Top hair light */}
        <directionalLight position={[0, 3, 1]} intensity={0.6} color="#ffffff" />

        {/* Environment for material reflections */}
        <Environment preset="city" />

        {/* Contact shadow under the avatar */}
        <ContactShadows
          position={[0, -1.72, 0]}
          opacity={0.5}
          scale={3}
          blur={2.5}
          far={4}
        />

        {/* Avatar with Suspense */}
        <Suspense fallback={null}>
          <AvatarController />
          <Preload all />
        </Suspense>
      </Canvas>

      {/* Fallback shown while WebGL initializes */}
      <Suspense fallback={<AvatarFallback />}>
        <div style={{ display: "none" }} />
      </Suspense>
    </div>
  );
};

export default AvatarCanvas;
