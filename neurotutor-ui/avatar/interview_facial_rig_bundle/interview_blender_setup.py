"""Blender helper: import the expressive GLB and save a native .blend project.

Usage:
  1. Put this script beside interview_expressive.glb.
  2. Open Blender > Scripting > Open this file > Run Script.
  3. The script imports the GLB, labels its shape keys, and saves
     interview_expressive.blend in the same directory.

Tested by construction for Blender's bpy API; Blender itself was not available
in the generation runtime, so run it once in your installed Blender version.
"""
import bpy
from pathlib import Path

HERE = Path(__file__).resolve().parent
GLB_PATH = HERE / "interview_expressive.glb"
BLEND_PATH = HERE / "interview_expressive.blend"

TARGET_NAMES = [
    "smile", "frown", "doubt", "browRaiseLeft", "browRaiseRight",
    "browLower", "blinkLeft", "blinkRight", "jawOpen", "mouthPucker",
    "mouthWide", "cheekRaise", "eyeSquint",
]

if not GLB_PATH.exists():
    raise FileNotFoundError(f"Could not find {GLB_PATH}. Keep this script beside the GLB.")

# Start with a clean scene.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

# Import the GLB; glTF morph targets are imported as Blender shape keys.
bpy.ops.import_scene.gltf(filepath=str(GLB_PATH))

mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
if not mesh_objects:
    raise RuntimeError("The GLB imported, but no mesh objects were found.")

objects_with_shape_keys = 0
for obj in mesh_objects:
    obj["facial_rig"] = "glTF morph targets / Blender shape keys"
    if not obj.data.shape_keys:
        continue
    keys = obj.data.shape_keys.key_blocks
    if len(keys) < len(TARGET_NAMES) + 1:
        raise RuntimeError(
            f"{obj.name} has {len(keys)-1} shape keys; expected {len(TARGET_NAMES)}. "
            "Check that Blender imported the morph targets."
        )
    # First shape key is Basis; name the imported channels in target order.
    for index, target_name in enumerate(TARGET_NAMES, start=1):
        key = keys[index]
        key.name = target_name
        key.slider_min = 0.0
        key.slider_max = 1.0
        key.value = 0.0
    obj["facial_morph_count"] = len(TARGET_NAMES)
    objects_with_shape_keys += 1

if objects_with_shape_keys == 0:
    raise RuntimeError("No imported mesh exposed shape keys. Check the Blender glTF importer version.")

# Save neutral as the startup state; use the Shape Keys panel to preview channels.
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
print(f"Saved {BLEND_PATH}")
print(f"Prepared {objects_with_shape_keys} mesh objects with {len(TARGET_NAMES)} facial channels each.")
