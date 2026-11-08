# Interview avatar – expanded facial rig and English lip-sync

## Main file

- `interview_lipsync_complete.glb` — the updated GLB. It contains 58 named facial morph targets on the avatar's nine mesh chunks.
- `interviewer_lipsync.js` — a Three.js / React Three Fiber controller and Azure viseme-ID mapping.
- `interview_blender_setup_complete.py` — Blender script to import the GLB and save a native `.blend` project.
- `build_complete_interview_rig.py` — reproducible GLB morph-target builder (uses the original `interview.glb`).

Use **`interview_lipsync_complete.glb`** in your app, not the original `interview.glb` or the earlier 13-channel `interview_expressive.glb`.

## What's inside

The 58 morph targets are:

**Brow and eye controls (13):** `browDownLeft`, `browDownRight`, `browInnerUp`, `browOuterUpLeft`, `browOuterUpRight`, `eyeBlinkLeft`, `eyeBlinkRight`, `eyeSquintLeft`, `eyeSquintRight`, `eyeWideLeft`, `eyeWideRight`, `cheekSquintLeft`, `cheekSquintRight`.

**Cheek and nose controls (3):** `cheekPuff`, `noseSneerLeft`, `noseSneerRight`.

**Jaw controls (4):** `jawForward`, `jawLeft`, `jawOpen`, `jawRight`.

**Lip and mouth controls (23):** `mouthClose`, `mouthDimpleLeft`, `mouthDimpleRight`, `mouthFrownLeft`, `mouthFrownRight`, `mouthFunnel`, `mouthLeft`, `mouthLowerDownLeft`, `mouthLowerDownRight`, `mouthPressLeft`, `mouthPressRight`, `mouthPucker`, `mouthRight`, `mouthRollLower`, `mouthRollUpper`, `mouthShrugLower`, `mouthShrugUpper`, `mouthSmileLeft`, `mouthSmileRight`, `mouthStretchLeft`, `mouthStretchRight`, `mouthUpperUpLeft`, `mouthUpperUpRight`.

**Speech visemes (15):** `viseme_sil`, `viseme_PP`, `viseme_FF`, `viseme_TH`, `viseme_DD`, `viseme_kk`, `viseme_CH`, `viseme_SS`, `viseme_nn`, `viseme_RR`, `viseme_aa`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`.

The 15 speech shapes are approximate shapes adapted to the supplied avatar, not a studio-certified phoneme rig. They are intended as a usable starting point for English TTS lip-sync. Azure's 22 IDs are consolidated into these 15 shapes; for example, IDs 18 (F/V) use `viseme_FF`, 21 (P/B/M) use `viseme_PP`, 15 (S/Z) use `viseme_SS`, and 1–2 (open vowel family) use `viseme_aa`. The complete mapping is in `interviewer_lipsync.js`.

## Beginner setup

### 1. Add the GLB to React

Copy `interview_lipsync_complete.glb` into your React app's `public/models/` folder.

Install only packages not already in the project:

```bash
npm install three @react-three/fiber @react-three/drei
```

### 2. Load the avatar and initialize the controller

```jsx
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { createInterviewerFaceController } from "./interviewer_lipsync.js";

export function InterviewerAvatar({ audioUrl, visemes = [], expression = "friendly" }) {
  const { scene } = useGLTF("/models/interview_lipsync_complete.glb");
  const face = useMemo(() => createInterviewerFaceController(scene), [scene]);
  const audioRef = useRef(null);

  useEffect(() => {
    face.setExpression(expression);
  }, [face, expression]);

  useEffect(() => {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    audio.play().catch((error) => console.error("Audio playback failed:", error));
    return () => {
      audio.pause();
      audioRef.current = null;
      face.resetSpeech();
    };
  }, [audioUrl, face]);

  useFrame((_, delta) => {
    const audio = audioRef.current;
    if (audio) face.applyVisemeEvents(visemes, audio.currentTime * 1000);
    face.update(delta);
  });

  return <primitive object={scene} dispose={null} />;
}

useGLTF.preload("/models/interview_lipsync_complete.glb");
```

Pass `audioUrl` and `visemes` from your Django API response. Make sure the `visemes` array is sorted by `timeMs` ascending. Start audio playback from a user action (such as clicking **Start interview**) because browsers may block autoplay.

### 3. Use expressions

The controller supports:

```js
face.setExpression("friendly");
face.setExpression("doubtful");
face.setExpression("curious");
face.setExpression("listening");
face.setExpression("surprised");
face.setExpression("thinking");
face.setExpression("concerned");
face.setExpression("neutral");
```

### 4. Connect Azure Speech viseme events

The controller maps Azure viseme IDs 0–21 to the 15 speech shapes. From Django, return events in this format:

```json
{
  "audioUrl": "/media/interviewer/question.wav",
  "visemes": [
    {"timeMs": 0, "visemeId": 0},
    {"timeMs": 120, "visemeId": 21},
    {"timeMs": 240, "visemeId": 6}
  ]
}
```

Those values above are an example of the data structure, not a real spoken sentence. Azure Speech SDK's `viseme_received` event provides an `audio_offset` and `viseme_id`. Convert the offset to milliseconds using `audio_offset / 10000`.

## Open in Blender

1. Install Blender (a current version with glTF 2.0 import support).
2. Put `interview_lipsync_complete.glb` and `interview_blender_setup_complete.py` in the same folder.
3. Open Blender > **Scripting**.
4. Open `interview_blender_setup_complete.py` and click **Run Script**.
5. The script imports the GLB, reports the number of shape keys and saves `interview_lipsync_complete.blend` beside the GLB.
6. Select a face mesh, open **Object Data Properties** (green triangle) > **Shape Keys**, and change one value at a time from 0 to 1 to preview it. Set it back to 0 before testing another key.

## Honest limitations of the source avatar

The uploaded model is a stylized, static sculpt split into nine mesh chunks. It contains no facial armature, separate eyeball objects, tongue mesh or clearly separate dental meshes. Therefore:

- This is a **morph-target facial rig**, not a bone-based jaw/eye rig.
- Eyelid blink and eye-wide controls deform the sculpted eyelid surface. Eye gaze/look-direction controls are not included because there are no separate eyeballs.
- The speech visemes approximate lip shapes using the existing mouth topology. There is no independently modeled tongue or teeth, so tongue placement and detailed dental contact for TH/FF/V cannot be physically accurate.
- The file supports 15 useful speech shapes and 43 other face controls, but should be visually reviewed in Blender and tuned for your lighting/camera before production.
- It is not a trained speech model. English-only behavior comes from choosing an English TTS voice and constraining the interviewer prompt; the morph rig itself is language-independent.

For production-grade photorealistic lip articulation, the next asset step would be sculpting a real mouth interior (inner mouth, upper/lower teeth, tongue) and refining the lip topology around the mouth opening in Blender. The supplied GLB does not contain those elements, so they cannot be recovered automatically from its current mesh.
