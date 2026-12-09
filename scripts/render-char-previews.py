import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS_DIR = os.path.join(ROOT, "game", "public", "assets", "models")
OUT_DIR = "/Users/geremia/.gemini/antigravity/brain/86084835-0b77-4ff5-abdc-8ae9326d440f/scratch/etv_char_prep"
os.makedirs(OUT_DIR, exist_ok=True)


def setup_scene_and_render(name: str, glb_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    # Neutral world illumination
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.16, 0.18, 0.21, 1.0)
        bg.inputs["Strength"].default_value = 1.2
    scene.world = world

    # Key sun light + gentle fill sun light from front-ish
    sun_data = bpy.data.lights.new(name="KeySun", type="SUN")
    sun_data.energy = 2.6
    sun = bpy.data.objects.new("KeySun", sun_data)
    sun.rotation_euler = (0.85, 0.25, 0.45)
    bpy.context.collection.objects.link(sun)

    fill_data = bpy.data.lights.new(name="FillSun", type="SUN")
    fill_data.energy = 1.1
    fill = bpy.data.objects.new("FillSun", fill_data)
    fill.rotation_euler = (-1.1, -0.3, 2.5)
    bpy.context.collection.objects.link(fill)

    # Target empty for Track-To constraint
    target = bpy.data.objects.new("CamTarget", None)
    bpy.context.collection.objects.link(target)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 50.0
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    track = cam.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    views = [
        ("front", (0.0, -0.95, 1.66), (0.0, 0.0, 1.65)),
        ("34", (0.62, -0.74, 1.66), (0.0, 0.0, 1.65)),
        ("full", (0.65, -2.95, 1.05), (0.0, 0.0, 0.96)),
    ]

    for suffix, cam_loc, tgt_loc in views:
        cam.location = cam_loc
        target.location = tgt_loc
        bpy.context.view_layer.update()
        out_path = os.path.join(OUT_DIR, f"{name}_{suffix}.png")
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {out_path}")


if __name__ == "__main__":
    for char_name in ("matteo", "nolabel"):
        setup_scene_and_render(char_name, os.path.join(MODELS_DIR, f"{char_name}.glb"))
