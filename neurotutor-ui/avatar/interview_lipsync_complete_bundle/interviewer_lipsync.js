/**
 * Beginner-friendly facial controller for interview_lipsync_complete.glb.
 * Three.js / React Three Fiber compatible.
 *
 * Azure viseme events: [{ timeMs: number, visemeId: number }, ...]
 * Call applyVisemeEvents(events, audio.currentTime * 1000) every frame.
 */

export const AZURE_VISEME_TO_SHAPE = {
  0: "viseme_sil",
  1: "viseme_aa",
  2: "viseme_aa",
  3: "viseme_O",
  4: "viseme_E",
  5: "viseme_RR",
  6: "viseme_I",
  7: "viseme_U",
  8: "viseme_O",
  9: "viseme_aa",
  10: "viseme_O",
  11: "viseme_aa",
  12: "viseme_sil", // H is mainly a breath transition
  13: "viseme_RR",
  14: "viseme_nn",
  15: "viseme_SS",
  16: "viseme_CH",
  17: "viseme_TH",
  18: "viseme_FF",
  19: "viseme_DD",
  20: "viseme_kk",
  21: "viseme_PP",
};

export const INTERVIEWER_EXPRESSIONS = {
  neutral: {},
  friendly: {
    mouthSmileLeft: 0.30,
    mouthSmileRight: 0.30,
    cheekSquintLeft: 0.16,
    cheekSquintRight: 0.16,
  },
  doubtful: {
    browOuterUpLeft: 0.42,
    browDownRight: 0.18,
    browInnerUp: 0.12,
    mouthDimpleRight: 0.12,
  },
  curious: {
    browInnerUp: 0.26,
    browOuterUpLeft: 0.18,
    browOuterUpRight: 0.18,
    eyeWideLeft: 0.10,
    eyeWideRight: 0.10,
  },
  listening: {
    cheekSquintLeft: 0.08,
    cheekSquintRight: 0.08,
  },
  surprised: {
    browInnerUp: 0.42,
    browOuterUpLeft: 0.48,
    browOuterUpRight: 0.48,
    eyeWideLeft: 0.26,
    eyeWideRight: 0.26,
  },
  thinking: {
    browInnerUp: 0.18,
    mouthPucker: 0.08,
  },
  concerned: {
    browDownLeft: 0.22,
    browDownRight: 0.22,
    mouthFrownLeft: 0.18,
    mouthFrownRight: 0.18,
  },
};

const TARGETS = [
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "eyeBlinkLeft", "eyeBlinkRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawOpen", "jawRight",
  "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft",
  "mouthPressRight", "mouthPucker", "mouthRight", "mouthRollLower", "mouthRollUpper",
  "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight",
  "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
  "noseSneerLeft", "noseSneerRight",
  "viseme_sil", "viseme_PP", "viseme_FF", "viseme_TH", "viseme_DD",
  "viseme_kk", "viseme_CH", "viseme_SS", "viseme_nn", "viseme_RR",
  "viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U",
];

const VISEME_TARGETS = TARGETS.filter((name) => name.startsWith("viseme_"));
const EXPRESSION_TARGETS = TARGETS.filter((name) => !name.startsWith("viseme_"));

/** Create once per loaded GLB scene. */
export function createInterviewerFaceController(root, smoothing = 14) {
  const meshes = [];
  root.traverse((object) => {
    if (!object.isMesh || !object.morphTargetDictionary || !object.morphTargetInfluences) return;
    const indices = {};
    for (const name of TARGETS) {
      const index = object.morphTargetDictionary[name];
      if (index !== undefined) indices[name] = index;
    }
    if (Object.keys(indices).length) meshes.push({ object, indices });
  });

  if (!meshes.length) {
    throw new Error(
      "No facial morph targets found. Make sure you loaded interview_lipsync_complete.glb, not the original GLB."
    );
  }

  const desired = Object.fromEntries(TARGETS.map((name) => [name, 0]));
  let activeViseme = "viseme_sil";

  function clearExpression() {
    for (const name of EXPRESSION_TARGETS) desired[name] = 0;
  }

  function setExpression(name) {
    const expression = INTERVIEWER_EXPRESSIONS[name];
    if (!expression) throw new Error(`Unknown expression: ${name}`);
    clearExpression();
    for (const [channel, value] of Object.entries(expression)) {
      if (channel in desired) desired[channel] = Math.max(0, Math.min(1, value));
    }
  }

  function setVisemeName(name) {
    if (!VISEME_TARGETS.includes(name)) name = "viseme_sil";
    for (const target of VISEME_TARGETS) desired[target] = 0;
    desired[name] = name === "viseme_sil" ? 0 : 1;
    activeViseme = name;
  }

  function setVisemeId(id) {
    const name = AZURE_VISEME_TO_SHAPE[Number(id)] ?? "viseme_sil";
    setVisemeName(name);
  }

  function applyVisemeEvents(events, audioTimeMs) {
    if (!Array.isArray(events) || events.length === 0) {
      setVisemeName("viseme_sil");
      return;
    }
    // Pick the latest event whose timestamp is not later than the audio clock.
    let selected = events[0];
    for (const event of events) {
      if (Number(event.timeMs) <= audioTimeMs) selected = event;
      else break; // Azure events should be sorted by timeMs.
    }
    setVisemeId(selected.visemeId);
  }

  function setBlink(left = 0, right = left) {
    desired.eyeBlinkLeft = Math.max(0, Math.min(1, left));
    desired.eyeBlinkRight = Math.max(0, Math.min(1, right));
  }

  function resetSpeech() {
    setVisemeName("viseme_sil");
  }

  function update(deltaSeconds) {
    const alpha = 1 - Math.exp(-smoothing * Math.max(0, deltaSeconds));
    for (const { object, indices } of meshes) {
      for (const [name, index] of Object.entries(indices)) {
        const current = object.morphTargetInfluences[index] || 0;
        object.morphTargetInfluences[index] = current + (desired[name] - current) * alpha;
      }
    }
  }

  return {
    setExpression,
    setVisemeId,
    setVisemeName,
    applyVisemeEvents,
    setBlink,
    resetSpeech,
    update,
    get activeViseme() { return activeViseme; },
    get meshCount() { return meshes.length; },
  };
}
