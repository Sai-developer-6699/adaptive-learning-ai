/**
 * Converts English spoken text + total audio duration (ms) into sorted
 * Azure-compatible viseme events (`{ timeMs, visemeId }`) so Groq Orpheus TTS
 * `.wav` audio (and SpeechSynthesis fallback) drives `interview_lipsync_complete.glb`
 * lip shapes cleanly without requiring Azure Speech SDK.
 */

const DIGRAPH_VISEME = {
  th: 17, // viseme_TH
  ch: 16, // viseme_CH
  sh: 16, // viseme_CH
  zh: 16,
  ph: 18, // viseme_FF
  qu: 7,  // viseme_U
  ee: 6,  // viseme_I
  ea: 6,
  oo: 7,  // viseme_U
  ou: 8,  // viseme_O
  ow: 8,
  ai: 4,  // viseme_E
  ay: 4,
};

const CHAR_VISEME = {
  a: 1,  // viseme_aa
  e: 4,  // viseme_E
  i: 6,  // viseme_I
  y: 6,
  o: 8,  // viseme_O
  u: 7,  // viseme_U
  p: 21, // viseme_PP
  b: 21,
  m: 21,
  f: 18, // viseme_FF
  v: 18,
  s: 15, // viseme_SS
  z: 15,
  c: 15,
  t: 19, // viseme_DD
  d: 19,
  k: 20, // viseme_kk
  g: 20,
  q: 20,
  n: 14, // viseme_nn
  l: 14,
  r: 13, // viseme_RR
  j: 16, // viseme_CH
  w: 7,  // viseme_U
  h: 12, // viseme_sil
  x: 15,
};

export function generateVisemesFromText(text, durationMs) {
  const clean = String(text || "").trim();
  const totalMs = Math.max(400, Number(durationMs) || 2000);
  if (!clean) {
    return [{ timeMs: 0, visemeId: 0 }];
  }

  const tokens = clean.match(/[A-Za-z]+|[,.?!;:\s]+/g) || [clean];
  const rawUnits = [];

  for (const tok of tokens) {
    if (/^\s+$/.test(tok)) {
      rawUnits.push({ visemeId: 0, weight: 0.6 });
      continue;
    }
    if (/^[,.?!;:]+$/.test(tok)) {
      rawUnits.push({ visemeId: 0, weight: 2.2 });
      continue;
    }

    const lower = tok.toLowerCase();
    let i = 0;
    let lastId = -1;
    while (i < lower.length) {
      const pair = lower.slice(i, i + 2);
      let visemeId;
      if (DIGRAPH_VISEME[pair] !== undefined) {
        visemeId = DIGRAPH_VISEME[pair];
        i += 2;
      } else {
        visemeId = CHAR_VISEME[lower[i]] ?? 1;
        i += 1;
      }
      if (visemeId !== lastId) {
        rawUnits.push({ visemeId, weight: 1.0 });
        lastId = visemeId;
      }
    }
  }

  if (rawUnits.length === 0) {
    return [{ timeMs: 0, visemeId: 0 }];
  }

  const totalWeight = rawUnits.reduce((acc, u) => acc + u.weight, 0) || 1;
  // Leave slight lead-in/tail-out margin
  const usableMs = Math.max(250, totalMs - 80);
  let cursor = 20;
  const events = [{ timeMs: 0, visemeId: 0 }];

  for (const unit of rawUnits) {
    events.push({
      timeMs: Math.round(cursor),
      visemeId: unit.visemeId,
    });
    cursor += (unit.weight / totalWeight) * usableMs;
  }

  events.push({ timeMs: Math.round(totalMs), visemeId: 0 });
  return events;
}
