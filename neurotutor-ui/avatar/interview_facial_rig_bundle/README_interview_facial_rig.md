# Interview avatar – subtle facial morph rig

## Files

- `interview_expressive.glb` – updated GLB with 13 named facial morph targets.
- `interview_blender_setup.py` – Blender helper that imports the GLB, labels the shape keys, and saves `interview_expressive.blend`.
- `interviewer_morphs.js` – Three.js / React Three Fiber expression presets and a smooth morph controller.

## What was added

The original avatar was static: nine mesh chunks, no armature, no facial bones, no morph targets, and no animation clips. The modified GLB preserves the original geometry, materials, UVs, and scene layout and adds these channels:

| Shape key | Purpose |
|---|---|
| `smile` | Soft, friendly smile |
| `frown` | Slightly downturned mouth corners |
| `doubt` | Asymmetric questioning brow and subtle mouth tension |
| `browRaiseLeft` / `browRaiseRight` | Independent eyebrow raises |
| `browLower` | Concentrated / concerned brow |
| `blinkLeft` / `blinkRight` | Local eyelid compression |
| `jawOpen` | Lower-face / jaw opening approximation |
| `mouthPucker` | Rounded, forward mouth shape |
| `mouthWide` | Wider speaking mouth shape |
| `cheekRaise` | Subtle cheek lift |
| `eyeSquint` | Soft attentive squint |

The targets are subtle, deliberately localized deformations intended for an interviewer avatar. They are glTF morph targets, which Blender imports as shape keys and Three.js exposes through `morphTargetDictionary` and `morphTargetInfluences`.

## Blender setup

Put `interview_expressive.glb` and `interview_blender_setup.py` in the same folder. Run the script from Blender's Scripting workspace. It imports the GLB and saves `interview_expressive.blend` beside the files. The scene opens in a neutral pose; select a mesh and use Object Data Properties → Shape Keys to preview each channel.

## Three.js / React Three Fiber

Import `interview_expressive.glb` with `useGLTF`, create the driver once, and call `update(delta)` from `useFrame`:

```jsx
const { scene } = useGLTF('/models/interview_expressive.glb');
const face = useMemo(() => createInterviewerExpressionDriver(scene), [scene]);
useFrame((_, delta) => face.update(delta));

// Later, in response to interview state:
face.setExpression('friendly');
face.setExpression('doubtful');
face.setExpression('listening');
face.setExpression('surprised');
```

Import the controller from `interviewer_morphs.js`.

## Important limitations

- The source avatar has sculpted eyelid forms but no separate eyeball meshes. `blinkLeft`, `blinkRight`, and `eyeSquint` deform the existing eyelid surface; there are no independent eyeball gaze-direction controls.
- `jawOpen` and vowel shapes are approximations based on the existing static mouth geometry. The source has no separate tongue/teeth/jaw rig, so this is not a full phoneme-accurate lip-sync rig.
- No armature or head/neck skeletal animation was added. This deliverable is a facial morph-target rig, not a full-body skeleton.
- Blender was not installed in the generation runtime. The GLB morph targets were written directly using the glTF 2.0 format and previewed as deformed mesh geometry. The included Blender helper imports those morph targets as shape keys and saves a native `.blend` project on a machine with Blender installed.

## Attribution

The source GLB metadata identifies the underlying Sketchfab model as “Interview” by `chsuryachowdary12`, licensed under CC BY 4.0, and links to the original model page. The source attribution metadata is preserved in the output GLB.
