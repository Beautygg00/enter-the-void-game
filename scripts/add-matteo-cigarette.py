import argparse
import json
import math
import os
import shutil
import subprocess
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


# Coordinate conversion between Three.js Y-up (X, Y, Z) and Blender Z-up (X, -Z, Y)
C_THREE_TO_BL = Matrix((
    (1.0, 0.0, 0.0),
    (0.0, 0.0, -1.0),
    (0.0, 1.0, 0.0),
))
C_BL_TO_THREE = C_THREE_TO_BL.transposed()


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Add lit 3D cigarette to Matteo GLB and verify idle_smoke poses.")
    p.add_argument("--input", required=True)
    p.add_argument("--output", required=True)
    p.add_argument("--preview", required=True)
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_cig_material(name: str, srgb: tuple[int, int, int], emissive: bool = False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    lin = (
        srgb_to_linear(srgb[0] / 255.0),
        srgb_to_linear(srgb[1] / 255.0),
        srgb_to_linear(srgb[2] / 255.0),
        1.0,
    )
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Roughness"].default_value = 0.85 if not emissive else 0.4
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.05
    if emissive:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = lin
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_segment_mesh(
    name: str,
    p_start: Vector,
    p_end: Vector,
    radius: float,
    mat,
    arm_obj,
    bone_name: str = "Forearm_R",
    segs: int = 10,
):
    bm = bmesh.new()
    axis = p_end - p_start
    length = axis.length
    z_dir = axis.normalized()
    up_ref = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    x_dir = up_ref.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    ring0 = []
    ring1 = []
    for s in range(segs):
        ang = (s / segs) * 2.0 * math.pi
        offset = (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * radius
        ring0.append(bm.verts.new(p_start + offset))
        ring1.append(bm.verts.new(p_end + offset))

    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((ring0[s], ring0[sn], ring1[sn], ring1[s]))
    bm.faces.new(list(reversed(ring0)))
    bm.faces.new(ring1)
    bm.normal_update()

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)

    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    return obj


def pose_bone_three_char_space(pb: bpy.types.PoseBone, rx: float, ry: float, rz: float):
    """Exact mirror of characters.ts poseBoneCharSpace(rx, ry, rz) converted to Blender Z-up."""
    r_three = Euler((rx, ry, rz), "YXZ").to_matrix()
    r_bl_char = C_THREE_TO_BL @ r_three @ C_BL_TO_THREE
    r_arm = pb.bone.matrix_local.to_3x3()
    r_local = r_arm.inverted() @ r_bl_char @ r_arm
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = r_local.to_quaternion()


def reset_pose(arm_obj: bpy.types.Object):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)


def apply_idle_smoke_pose(arm_obj: bpy.types.Object, puff: float):
    reset_pose(arm_obj)
    pb = arm_obj.pose.bones
    # Match characters.ts idle_smoke at breath=0, sway=0, lookYaw=0
    pose_bone_three_char_space(pb["Hips"], 0.012, -0.04, 0.025)
    pose_bone_three_char_space(pb["Spine"], 0.018, 0.02, -0.015)
    pose_bone_three_char_space(pb["Chest"], 0.018, 0.03, -0.01)
    pose_bone_three_char_space(pb["Neck"], -0.015, 0.0, 0.008)
    pose_bone_three_char_space(pb["Head"], -0.02 + 0.05 * puff, 0.0, 0.02)

    pose_bone_three_char_space(pb["UpperArm_L"], -0.04, 0.05, -0.32)
    pose_bone_three_char_space(pb["Forearm_L"], -0.18, 0.04, -0.02)
    pose_bone_three_char_space(
        pb["UpperArm_R"],
        -0.12 - 0.34 * puff,
        0.08 + 0.12 * puff,
        0.28 - 0.04 * puff,
    )
    pose_bone_three_char_space(
        pb["Forearm_R"],
        -0.58 - 0.80 * puff,
        0.24 + 0.14 * puff,
        0.04 - 0.34 * puff,
    )

    pose_bone_three_char_space(pb["Thigh_L"], -0.06, 0.03, -0.02)
    pose_bone_three_char_space(pb["Shin_L"], 0.09, 0.0, 0.0)
    pose_bone_three_char_space(pb["Thigh_R"], 0.03, -0.03, 0.02)
    pose_bone_three_char_space(pb["Shin_R"], 0.03, 0.0, 0.0)


def point_at(obj, target: Vector):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def render_verification(arm_obj, preview_out: str):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 480
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    world = bpy.data.worlds.new("VerifyWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.055, 0.062, 0.075, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    def add_light(name, loc, tgt, energy, size):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        bpy.context.collection.objects.link(lo)
        point_at(lo, tgt)

    mid = Vector((0.0, 0.0, 0.92))
    add_light("Key", Vector((1.6, -2.6, 2.2)), mid, 190.0, 2.2)
    add_light("Fill", Vector((-2.0, -2.0, 1.5)), mid, 105.0, 2.5)
    add_light("Rim", Vector((0.0, 2.6, 1.9)), mid, 140.0, 2.4)

    cd = bpy.data.cameras.new("VerifyCam")
    cd.lens = 52.0
    cam = bpy.data.objects.new("VerifyCam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    scratch_dir = os.path.join(os.path.dirname(preview_out), "matteo_smoke_frames")
    os.makedirs(scratch_dir, exist_ok=True)

    panels = [
        ("FRONT HOLD (puff=0)", 0.0, Vector((0.0, -3.15, 0.95)), Vector((0.0, 0.0, 0.90))),
        ("3/4 R HOLD (puff=0)", 0.0, Vector((-1.65, -2.55, 1.12)), Vector((-0.05, 0.0, 1.02))),
        ("FRONT PUFF (puff=1)", 1.0, Vector((0.0, -1.65, 1.38)), Vector((0.0, 0.0, 1.32))),
        ("3/4 PUFF (puff=1)", 1.0, Vector((-1.05, -1.35, 1.42)), Vector((-0.04, -0.08, 1.35))),
        ("HAND + CIG CLOSEUP", 0.0, Vector((-0.52, -0.76, 1.02)), Vector((-0.24, -0.22, 0.88))),
    ]
    pairs = []
    for idx, (label, puff, cloc, ctgt) in enumerate(panels):
        apply_idle_smoke_pose(arm_obj, puff)
        cam.location = cloc
        point_at(cam, ctgt)
        fpath = os.path.join(scratch_dir, f"panel_{idx}.png")
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        pairs.append((label, fpath))

    os.makedirs(os.path.dirname(preview_out), exist_ok=True)
    stitch_code = """
import json, sys
from PIL import Image, ImageDraw
pairs = json.loads(sys.argv[1])
out_path = sys.argv[2]
imgs = [Image.open(p).convert('RGB') for _, p in pairs]
w, h = imgs[0].size
sheet = Image.new('RGB', (w * len(imgs), h), (22, 24, 30))
draw = ImageDraw.Draw(sheet)
for i, ((lbl, _), im) in enumerate(zip(pairs, imgs)):
    x0 = i * w
    sheet.paste(im.resize((w, h)), (x0, 0))
    draw.rectangle([x0 + 10, 10, x0 + 250, 38], fill=(14, 16, 22))
    draw.text((x0 + 18, 17), lbl, fill=(238, 244, 252))
    if i > 0:
        draw.line([(x0, 0), (x0, h)], fill=(70, 78, 92), width=2)
sheet.save(out_path)
"""
    subprocess.run(["python3", "-c", stitch_code, json.dumps(pairs), preview_out], check=True)
    print(f"[matteo] Smoke verification sheet -> {preview_out}")


def main():
    args = parse_args()
    clear_scene()

    bpy.ops.import_scene.gltf(filepath=args.input)

    # Delete stray Icosphere bone-shape object and any previous MatteoCig* objects
    for obj in list(bpy.context.scene.objects):
        if obj.name.startswith("Icosphere") or obj.name.startswith("MatteoCig"):
            bpy.data.objects.remove(obj, do_unlink=True)

    arm_objs = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name == "MatteoMesh"]
    if not arm_objs or not mesh_objs:
        raise RuntimeError("Expected HumanoidRig and MatteoMesh in matteo.glb")

    arm_obj = arm_objs[0]
    matteo_mesh = mesh_objs[0]

    # Build 4 single-material meshes for a lit cigarette tucked between curled right fingers
    # Start filter right at the finger pinch (-0.346, -0.098, 0.770) so cork filter, white paper, ash & ember read crisply.
    p_filter = Vector((-0.346, -0.098, 0.770))
    cig_dir = Vector((-0.52, -0.76, -0.39)).normalized()
    r_cig = 0.0048

    p0 = p_filter
    p1 = p0 + cig_dir * 0.022  # Filter (22mm)
    p2 = p1 + cig_dir * 0.048  # Paper (48mm)
    p3 = p2 + cig_dir * 0.006  # Ash (6mm)
    p4 = p3 + cig_dir * 0.008  # Glowing ember (8mm)

    mat_filter = make_cig_material("CigFilter", (214, 152, 84))
    mat_paper = make_cig_material("CigPaper", (238, 234, 224))
    mat_ash = make_cig_material("CigAsh", (48, 46, 48))
    mat_ember = make_cig_material("CigEmber", (255, 72, 10), emissive=True)

    cig_parts = [
        create_segment_mesh("MatteoCigFilter", p0, p1, r_cig, mat_filter, arm_obj),
        create_segment_mesh("MatteoCigPaper", p1, p2, r_cig, mat_paper, arm_obj),
        create_segment_mesh("MatteoCigAsh", p2, p3, r_cig * 0.96, mat_ash, arm_obj),
        create_segment_mesh("MatteoCigEmber", p3, p4, r_cig * 0.90, mat_ember, arm_obj),
    ]

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    matteo_mesh.select_set(True)
    for part in cig_parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_all_influences=False,
        export_image_format="AUTO",
    )
    print(f"[matteo] Exported GLB with cigarette -> {args.output}")

    render_verification(arm_obj, args.preview)


if __name__ == "__main__":
    main()
