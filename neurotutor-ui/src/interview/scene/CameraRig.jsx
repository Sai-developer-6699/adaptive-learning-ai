import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DIGITAL_HUMAN_CONFIG } from "../config/digitalHumanConfig";

/**
 * CameraRig — controls subtle organic camera micro-sway.
 * Simulates a tripod camera settle drift (Amplitude 0.006) to give life to the frame.
 */
const CameraRig = () => {
  const cfg = DIGITAL_HUMAN_CONFIG.camera;

  useFrame((state) => {
    const time = state.clock.getElapsedTime();
    const camera = state.camera;

    // Base position
    const targetX = cfg.position[0] + Math.sin(time * cfg.drift.frequencyX) * cfg.drift.amplitudeX;
    const targetY = cfg.position[1] + Math.cos(time * cfg.drift.frequencyY) * cfg.drift.amplitudeY;
    const targetZ = cfg.position[2];

    // Lerp to target position smoothly
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.05);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.05);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 0.05);

    // Keep camera looking at the center eye level of the recruiter
    camera.lookAt(new THREE.Vector3(0, -0.05, 0));
  });

  return null;
};

export default CameraRig;
