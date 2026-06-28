import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import useInterviewStore from "../../stores/interviewStore";

/**
 * AvatarController — Procedural Holographic AI Interviewer.
 *
 * Renders a futuristic, high-tech AI "mind" or holographic consciousness:
 *   - A central wireframe sphere (the "Core") that pulses and glows.
 *   - A surrounding particle cloud (the "Neural Network") representing thought paths.
 *   - Orbital rings (the "Data Rings") that wobble and rotate.
 *   - Voice state-aware color shifting and audio-responsive shape expansion.
 *
 * This design is 100% resilient (no external .glb network requests), loads instantly,
 * and visually feels much more premium and "AI-native".
 */

const STATE_COLORS = {
  idle: { core: "#ffffff", particles: "#00f3ff", rings: "#475569" },
  listening: { core: "#00f3ff", particles: "#0891b2", rings: "#00f3ff" },
  thinking: { core: "#fbbf24", particles: "#d97706", rings: "#fbbf24" },
  speaking: { core: "#bc13fe", particles: "#a21caf", rings: "#bc13fe" },
};

const AvatarController = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const audioLevel = useInterviewStore((s) => s.audioLevel);

  const coreRef = useRef();
  const particlesRef = useRef();
  const ring1Ref = useRef();
  const ring2Ref = useRef();
  const groupRef = useRef();

  const colors = STATE_COLORS[voiceState] || STATE_COLORS.idle;

  // Let's create uniform particle points procedurally
  const particleCount = 200;
  const positions = React.useMemo(() => {
    const arr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      // Distribute particles on a sphere surface with some noise
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 0.55 + Math.random() * 0.15; // sphere radius + noise

      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();

    // ── Breathing / Floating Idle Animation ─────────────────────────
    if (groupRef.current) {
      groupRef.current.position.y = -0.15 + Math.sin(time * 1.5) * 0.05;
      groupRef.current.rotation.y = Math.sin(time * 0.4) * 0.08;
      groupRef.current.rotation.x = Math.sin(time * 0.3) * 0.04;
    }

    // ── Core Animations (wireframe sphere) ──────────────────────────
    if (coreRef.current) {
      // Rotation
      coreRef.current.rotation.y += delta * 0.25;
      coreRef.current.rotation.x += delta * 0.15;

      // Audio reactive scale
      const scaleMultiplier = voiceState === "speaking" ? 1 + audioLevel * 0.35 : 1;
      coreRef.current.scale.setScalar(scaleMultiplier);

      // Color shift
      coreRef.current.material.color.lerp(new THREE.Color(colors.core), 0.1);
    }

    // ── Particle Cloud Animations ──────────────────────────────────
    if (particlesRef.current) {
      particlesRef.current.rotation.y -= delta * 0.12;

      // Pulse particle size or position with voice
      const pScale = voiceState === "speaking" ? 1 + audioLevel * 0.2 : 1;
      particlesRef.current.scale.setScalar(pScale);

      // Lerp color
      particlesRef.current.material.color.lerp(new THREE.Color(colors.particles), 0.1);
    }

    // ── Orbital Data Rings ─────────────────────────────────────────
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = Math.PI / 2 + Math.sin(time * 0.8) * 0.1;
      ring1Ref.current.rotation.y = time * 0.5;
      // Scale with voice activity
      const r1Scale = voiceState === "speaking" ? 1.0 + audioLevel * 0.25 : 1.0;
      ring1Ref.current.scale.setScalar(r1Scale);
      ring1Ref.current.material.color.lerp(new THREE.Color(colors.rings), 0.1);
    }

    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = -Math.PI / 3 + Math.cos(time * 0.7) * 0.15;
      ring2Ref.current.rotation.y = -time * 0.3;
      const r2Scale = voiceState === "speaking" ? 1.0 + audioLevel * 0.15 : 1.0;
      ring2Ref.current.scale.setScalar(r2Scale);
      ring2Ref.current.material.color.lerp(new THREE.Color(colors.rings), 0.1);
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.15, 0]}>
      {/* Outer Glow Halo Ring (Horizontal) */}
      <mesh ref={ring1Ref} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.9, 0.015, 8, 64]} />
        <meshBasicMaterial color={colors.rings} transparent opacity={0.35} wireframe />
      </mesh>

      {/* Outer Glow Halo Ring (Oblique) */}
      <mesh ref={ring2Ref} rotation={[-Math.PI / 3, 0, 0]}>
        <torusGeometry args={[1.05, 0.01, 8, 48]} />
        <meshBasicMaterial color={colors.rings} transparent opacity={0.2} wireframe />
      </mesh>

      {/* Central Holographic Core (Wireframe double-icosahedron) */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[0.5, 2]} />
        <meshBasicMaterial
          color={colors.core}
          wireframe
          transparent
          opacity={0.65}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Central Solid Glow Sphere */}
      <mesh>
        <sphereGeometry args={[0.42, 16, 16]} />
        <meshBasicMaterial
          color={colors.core}
          transparent
          opacity={0.08}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Particle Cloud */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[positions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.035}
          color={colors.particles}
          transparent
          opacity={0.8}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Orbiting tiny satellites representing sub-agents */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshBasicMaterial color={colors.particles} />
      </mesh>
    </group>
  );
};

export default AvatarController;
