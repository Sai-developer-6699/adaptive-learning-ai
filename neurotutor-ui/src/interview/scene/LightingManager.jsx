import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DIGITAL_HUMAN_CONFIG } from "../config/digitalHumanConfig";
import useInterviewStore from "../stores/interviewStore";

/**
 * LightingManager — Renders cinematic warm key, cool rim, and fill lights.
 * Dynamically softens/dims lighting when the interview session ends.
 */
const LightingManager = () => {
  const sessionStatus = useInterviewStore((s) => s.sessionStatus);
  const keyLightRef = useRef(null);
  
  const cfg = DIGITAL_HUMAN_CONFIG.lighting;

  useFrame((state, delta) => {
    if (!keyLightRef.current) return;
    
    // Smoothly dim the key light if the interview is completed
    const targetIntensity = sessionStatus === "completed" ? 0.3 : cfg.key.intensity;
    keyLightRef.current.intensity = THREE.MathUtils.lerp(
      keyLightRef.current.intensity,
      targetIntensity,
      delta * 2.0
    );
  });

  return (
    <group>
      {/* Soft Base Ambient */}
      <ambientLight intensity={cfg.ambient.intensity} color={cfg.ambient.color} />

      {/* Warm Key Light (Tungsten 3200K style, front-left) */}
      <directionalLight
        ref={keyLightRef}
        position={cfg.key.position}
        intensity={cfg.key.intensity}
        color={cfg.key.color}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0001}
      />

      {/* Cool Rim Light (Daylight 6500K style, back-right) */}
      <directionalLight
        position={cfg.rim.position}
        intensity={cfg.rim.intensity}
        color={cfg.rim.color}
      />

      {/* Soft fill light (diffuses dark shadows on the right) */}
      <pointLight
        position={cfg.fill.position}
        intensity={cfg.fill.intensity}
        color={cfg.fill.color}
      />
    </group>
  );
};

export default LightingManager;
