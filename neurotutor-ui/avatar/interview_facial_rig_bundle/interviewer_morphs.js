/**
 * Facial expression controller for interview_expressive.glb.
 * Works with Three.js / React Three Fiber objects loaded through GLTFLoader or useGLTF.
 *
 * Every GLB mesh chunk contains the same 13 morph-target names. This controller
 * updates every mesh that exposes morphTargetDictionary + morphTargetInfluences.
 */

export const INTERVIEWER_EXPRESSIONS = {
  neutral: {},
  friendly: { smile: 0.62, cheekRaise: 0.28 },
  doubtful: { doubt: 0.82, eyeSquint: 0.16 },
  curious: { browRaiseLeft: 0.36, browRaiseRight: 0.28 },
  listening: { cheekRaise: 0.16, eyeSquint: 0.12 },
  surprised: { browRaiseLeft: 0.62, browRaiseRight: 0.62, jawOpen: 0.22 },
  thinking: { browRaiseLeft: 0.28, mouthPucker: 0.12 },
  concerned: { frown: 0.50, browLower: 0.30 },
  speaking: { jawOpen: 0.16, mouthWide: 0.10 },
};

const CHANNELS = [
  "smile", "frown", "doubt", "browRaiseLeft", "browRaiseRight",
  "browLower", "blinkLeft", "blinkRight", "jawOpen", "mouthPucker",
  "mouthWide", "cheekRaise", "eyeSquint",
];

/**
 * Create a smooth expression driver.
 * Usage: const face = createInterviewerExpressionDriver(gltf.scene);
 *        face.setExpression("doubtful");
 *        useFrame((_, dt) => face.update(dt));
 */
export function createInterviewerExpressionDriver(root, speed = 12) {
  const desired = Object.fromEntries(CHANNELS.map((name) => [name, 0]));

  function setWeights(weights = {}, { additive = false } = {}) {
    if (!additive) {
      for (const name of CHANNELS) desired[name] = 0;
    }
    for (const [name, value] of Object.entries(weights)) {
      if (name in desired) desired[name] = Math.max(0, Math.min(1, Number(value) || 0));
    }
  }

  function setExpression(name) {
    const preset = INTERVIEWER_EXPRESSIONS[name];
    if (!preset) throw new Error(`Unknown interviewer expression: ${name}`);
    setWeights(preset);
  }

  function setMorph(name, value, { additive = false } = {}) {
    if (!(name in desired)) throw new Error(`Unknown facial morph: ${name}`);
    if (additive) {
      desired[name] = Math.max(0, Math.min(1, desired[name] + value));
    } else {
      desired[name] = Math.max(0, Math.min(1, value));
    }
  }

  function update(deltaSeconds) {
    const alpha = 1 - Math.exp(-speed * Math.max(0, deltaSeconds));
    root.traverse((object) => {
      if (!object.isMesh || !object.morphTargetDictionary || !object.morphTargetInfluences) return;
      for (const name of CHANNELS) {
        const index = object.morphTargetDictionary[name];
        if (index === undefined) continue;
        const current = object.morphTargetInfluences[index] || 0;
        object.morphTargetInfluences[index] = current + (desired[name] - current) * alpha;
      }
    });
  }

  return { setExpression, setWeights, setMorph, update };
}

/**
 * Minimal vowel-to-face mapping for a TTS viseme stream.
 * This is a simple starter mapping, not a full phoneme/ARKit viseme rig.
 */
export const SIMPLE_VISEMES = {
  A: { jawOpen: 0.42, mouthWide: 0.16 },
  E: { jawOpen: 0.18, mouthWide: 0.38 },
  I: { jawOpen: 0.08, mouthWide: 0.34 },
  O: { jawOpen: 0.18, mouthPucker: 0.48 },
  U: { jawOpen: 0.07, mouthPucker: 0.58 },
  MBP: { jawOpen: 0.0, mouthPucker: 0.10 },
};

export function setSimpleViseme(faceDriver, viseme, strength = 1) {
  const values = SIMPLE_VISEMES[viseme] || {};
  faceDriver.setWeights(
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value * strength])),
    { additive: false },
  );
}
