"""Import the completed lip-sync GLB and save a Blender project.

How to use:
1. Place this script beside interview_lipsync_complete.glb.
2. Open Blender > Scripting > Open this file > Run Script.
3. The script imports the GLB and saves interview_lipsync_complete.blend.
"""
import bpy
from pathlib import Path

folder = Path(__file__).resolve().parent
source = folder / "interview_lipsync_complete.glb"
output = folder / "interview_lipsync_complete.blend"

if not source.exists():
    raise FileNotFoundError(f"Could not find {source}")

# Start with an empty scene so duplicate avatar imports do not occur.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

bpy.ops.import_scene.gltf(filepath=str(source))

mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
found = set()
for obj in mesh_objects:
    if obj.data.shape_keys:
        for key in obj.data.shape_keys.key_blocks:
            if key.name != 'Basis':
                found.add(key.name)

expected = 58
print(f"Imported {len(mesh_objects)} mesh objects")
print(f"Found {len(found)} unique facial shape keys")
if len(found) < expected:
    print("WARNING: fewer shape keys than expected; check the Blender glTF importer version.")

# Keep all shape keys neutral when the file opens.
for obj in mesh_objects:
    if obj.data.shape_keys:
        for key in obj.data.shape_keys.key_blocks:
            key.value = 0.0

bpy.ops.wm.save_as_mainfile(filepath=str(output))
print(f"Saved Blender project: {output}")
