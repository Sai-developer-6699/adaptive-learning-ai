import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import useInterviewStore from "../../stores/interviewStore";

/**
 * RenderQualityManager — monitors canvas frame rate in real-time.
 * Automatically downgrades quality presets (Ultra -> High -> Medium) if FPS drops below 32
 * to prevent device lag, thermal throttling, or battery drain on lower-spec hardware.
 */
const RenderQualityManager = () => {
  const qualityPreset = useInterviewStore((s) => s.qualityPreset);
  const setQualityPreset = useInterviewStore((s) => s.setQualityPreset);

  const frameTimesRef = useRef([]);
  const lastPresetChangeTimeRef = useRef(0);

  useFrame((state) => {
    const time = state.clock.getElapsedTime();
    const delta = state.delta;

    // Accumulate the last 90 frame delta times (~1.5 seconds of execution)
    frameTimesRef.current.push(delta);
    if (frameTimesRef.current.length > 90) {
      frameTimesRef.current.shift();
    }

    // Evaluate performance every 5 seconds to avoid rapid toggling (debounce logic)
    if (time - lastPresetChangeTimeRef.current > 5.0 && frameTimesRef.current.length >= 90) {
      const avgDelta = frameTimesRef.current.reduce((a, b) => a + b, 0) / frameTimesRef.current.length;
      const currentFPS = 1.0 / avgDelta;

      // If FPS drops below 32 sustained, scale down rendering features
      if (currentFPS < 32.0) {
        if (qualityPreset === "ultra") {
          setQualityPreset("high");
          console.warn(`⚠️ RenderQualityManager: Performance low (${Math.round(currentFPS)} FPS). Downgrading preset: ULTRA ──> HIGH.`);
        } else if (qualityPreset === "high") {
          setQualityPreset("medium");
          console.warn(`⚠️ RenderQualityManager: Performance low (${Math.round(currentFPS)} FPS). Downgrading preset: HIGH ──> MEDIUM.`);
        }
        lastPresetChangeTimeRef.current = time;
        frameTimesRef.current = []; // Clear timing buffer
      }
    }
  });

  return null;
};

export default RenderQualityManager;
