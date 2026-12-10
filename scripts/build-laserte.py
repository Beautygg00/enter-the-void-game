#!/usr/bin/env python3
"""Rig and repose Laserte GLB out of A-pose into a natural standing pose."""

import argparse
import collections
import json
import math
import os
import subprocess
import sys

import bpy
from mathutils import Euler, Vector

BONE_SPECS = [
    ("Hips", None, False, (0.0, 0.01, 0.88), (0.0, 0.01, 1.02)),
    ("Spine", "Hips", True, (0.0, 0.01, 1.02), (0.0, 0.005, 1.24)),
    ("Chest", "Spine", True, (0.0, 0.005, 1.24), (0.0, 0.0, 1.48)),
    ("Neck", "Chest", True, (0.0, 0.0, 1.48), (0.0, -0.01, 1.56)),
    ("Head", "Neck", True, (0.0, -0.01, 1.56), (0.0, -0.02, 1.80)),
    ("UpperArm_L", "Chest", False, (0.19, 0.035, 1.40), (0.32, 0.02, 1.19)),
    ("Forearm_L", "UpperArm_L", True, (0.32, 0.02, 1.19), (0.44, -0.05, 0.99)),
    ("UpperArm_R", "Chest", False, (-0.19, 0.035, 1.40), (-0.32, 0.02, 1.19)),
    ("Forearm_R", "UpperArm_R", True, (-0.32, 0.02, 1.19), (-0.44, -0.05, 0.99)),
    ("Thigh_L", "Hips", False, (0.115, 0.02, 0.88), (0.132, 0.05, 0.46)),
    ("Shin_L", "Thigh_L", True, (0.132, 0.05, 0.46), (0.155, 0.02, 0.07)),
    ("Thigh_R", "Hips", False, (-0.115, 0.02, 0.88), (-0.132, 0.05, 0.46)),
    ("Shin_R", "Thigh_R", True, (-0.132, 0.05, 0.46), (-0.155, 0.02, 0.07)),
]

BONE_SEGMENTS = {name: (Vector(h), Vector(t)) for name, _, _, h, t in BONE_SPECS}
ALL_BONE_NAMES = [name for name, *_ in BONE_SPECS]
R_LIMBS = {"UpperArm_R", "Forearm_R", "Thigh_R", "Shin_R"}
L_LIMBS = {"UpperArm_L", "Forearm_L", "Thigh_L", "Shin_L"}
ARM_BONES = {"UpperArm_L", "Forearm_L", "UpperArm_R", "Forearm_R"}
TORSO_LEG_HEAD = {
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "Thigh_L",
    "Shin_L",
    "Thigh_R",
    "Shin_R",
}


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser(description="Build rigged natural-pose Laserte GLB.")
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--preview", required=True)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def point_camera_at(cam_obj, target: Vector):
    direction = target - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def dist_point_to_segment(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-9:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    proj = a + ab * t
    return (p - proj).length


def normalize_material(mesh_obj: bpy.types.Object) -> None:
    if not mesh_obj.material_slots:
        return
    mat = mesh_obj.material_slots[0].material
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return

    for sock_name in ("Metallic", "Roughness", "Specular IOR Level"):
        sock = bsdf.inputs.get(sock_name)
        if sock:
            for link in list(sock.links):
                nt.links.remove(link)
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = 0.0
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = 0.85


def build_armature() -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("HumanoidRig")
    arm_obj = bpy.data.objects.new("HumanoidRig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)

    bpy.ops.object.mode_set(mode="EDIT")
    ebones = arm_data.edit_bones
    created = {}
    for name, parent_name, connected, head, tail in BONE_SPECS:
        eb = ebones.new(name)
        eb.head = Vector(head)
        eb.tail = Vector(tail)
        eb.roll = 0.0
        if parent_name:
            eb.parent = created[parent_name]
            eb.use_connect = connected
        created[name] = eb

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def assign_capsule_fallback_weights(mesh_obj: bpy.types.Object) -> None:
    for name in ALL_BONE_NAMES:
        if name not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=name)
    vg_map = {vg.name: vg for vg in mesh_obj.vertex_groups}

    for v in mesh_obj.data.vertices:
        p = v.co
        scored = []
        for bname in ALL_BONE_NAMES:
            a, b = BONE_SEGMENTS[bname]
            d = dist_point_to_segment(p, a, b)
            w = 1.0 / max(1e-4, d * d + 0.0025)
            scored.append((w, bname))
        scored.sort(reverse=True)
        top = scored[:4]
        total = sum(w for w, _ in top)
        for w, bname in top:
            vg_map[bname].add([v.index], w / total, "REPLACE")


def is_allowed_bone_for_vert(bname: str, co: Vector) -> bool:
    x, z = co.x, co.z
    if z > 1.545:
        return bname == "Head"
    if z < 0.72:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if x > 0.012 and bname in R_LIMBS:
        return False
    if x < -0.012 and bname in L_LIMBS:
        return False
    if z < 0.84 and abs(x) <= 0.012:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if z < 1.24 and abs(x) < 0.215 and bname in ARM_BONES:
        return False
    if 0.72 <= z < 1.28 and abs(x) > 0.235 and bname in TORSO_LEG_HEAD:
        return False
    return True


def clean_and_hygiene_weights(mesh_obj: bpy.types.Object) -> None:
    mesh = mesh_obj.data
    nverts = len(mesh.vertices)

    for bname in ALL_BONE_NAMES:
        if bname not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=bname)

    idx_to_name = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    name_to_vg = {vg.name: vg for vg in mesh_obj.vertex_groups}

    weights = []
    unweighted_before = 0
    for v in mesh.vertices:
        wmap = {}
        for g in v.groups:
            bname = idx_to_name.get(g.group)
            if bname in BONE_SEGMENTS and g.weight > 1e-6:
                wmap[bname] = g.weight
        if not wmap:
            unweighted_before += 1
        weights.append(wmap)

    if unweighted_before > nverts * 0.25:
        assign_capsule_fallback_weights(mesh_obj)
        weights = []
        for v in mesh.vertices:
            wmap = {
                idx_to_name[g.group]: g.weight
                for g in v.groups
                if idx_to_name.get(g.group) in BONE_SEGMENTS and g.weight > 1e-6
            }
            weights.append(wmap)

    for vi, v in enumerate(mesh.vertices):
        co = v.co
        wmap = {b: w for b, w in weights[vi].items() if is_allowed_bone_for_vert(b, co)}
        total = sum(wmap.values())
        if total < 1e-6:
            valid_bones = [b for b in ALL_BONE_NAMES if is_allowed_bone_for_vert(b, co)] or ALL_BONE_NAMES
            best_b = min(valid_bones, key=lambda b: dist_point_to_segment(co, *BONE_SEGMENTS[b]))
            wmap = {best_b: 1.0}
        else:
            for b in list(wmap.keys()):
                wmap[b] /= total
        weights[vi] = wmap

    adj = [set() for _ in range(nverts)]
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].add(b)
        adj[b].add(a)

    def in_smooth_zone(co: Vector) -> bool:
        x, z = co.x, co.z
        return (
            (1.22 <= z <= 1.48 and 0.14 <= abs(x) <= 0.28)
            or (0.36 <= z <= 0.56)
            or (0.78 <= z <= 0.98)
        )

    for _ in range(4):
        new_weights = list(weights)
        for vi, v in enumerate(mesh.vertices):
            co = v.co
            if not in_smooth_zone(co):
                continue
            accum = collections.defaultdict(float)
            for b, w in weights[vi].items():
                accum[b] += w * 0.5
            nbrs = [ni for ni in adj[vi] if not (co.x * mesh.vertices[ni].co.x < 0 and co.z < 0.88)]
            if not nbrs:
                continue
            nbr_share = 0.5 / len(nbrs)
            for ni in nbrs:
                for b, w in weights[ni].items():
                    if is_allowed_bone_for_vert(b, co):
                        accum[b] += w * nbr_share
            tot = sum(accum.values())
            if tot > 1e-6:
                new_weights[vi] = {b: w / tot for b, w in accum.items()}
        weights = new_weights

    all_verts = list(range(nverts))
    for vg in mesh_obj.vertex_groups:
        vg.remove(all_verts)

    for vi, wmap in enumerate(weights):
        top = sorted(wmap.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top)
        if tot <= 1e-8:
            name_to_vg["Hips"].add([vi], 1.0, "REPLACE")
        else:
            for bname, w in top:
                if w > 1e-5:
                    name_to_vg[bname].add([vi], w / tot, "REPLACE")


def pose_bone_char_space(pb: bpy.types.PoseBone, rx: float, ry: float, rz: float):
    r_arm = pb.bone.matrix_local.to_3x3()
    r_char = Euler((rx, ry, rz), "YXZ").to_matrix()
    r_local = r_arm.inverted() @ r_char @ r_arm
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = r_local.to_quaternion()


def apply_natural_standing_pose(arm_obj: bpy.types.Object) -> None:
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones

    pose_bone_char_space(pb["Hips"], rx=0.0, ry=0.0, rz=-0.025)
    pose_bone_char_space(pb["Spine"], rx=0.02, ry=0.0, rz=0.01)
    pose_bone_char_space(pb["Chest"], rx=0.02, ry=0.0, rz=0.02)
    pose_bone_char_space(pb["Neck"], rx=-0.02, ry=0.0, rz=-0.01)
    pose_bone_char_space(pb["Head"], rx=-0.02, ry=0.0, rz=0.015)

    # Relaxed street stance: lower arms comfortably along sides with natural elbow bend
    pose_bone_char_space(pb["UpperArm_L"], rx=-0.04, ry=0.44, rz=0.0)
    pose_bone_char_space(pb["Forearm_L"], rx=-0.18, ry=0.05, rz=0.0)
    pose_bone_char_space(pb["UpperArm_R"], rx=-0.08, ry=-0.43, rz=0.0)
    pose_bone_char_space(pb["Forearm_R"], rx=-0.25, ry=-0.04, rz=0.0)

    # Subtle contrapposto leg stance
    pose_bone_char_space(pb["Thigh_L"], rx=-0.05, ry=0.04, rz=0.0)
    pose_bone_char_space(pb["Shin_L"], rx=0.08, ry=0.0, rz=0.0)
    pose_bone_char_space(pb["Thigh_R"], rx=0.02, ry=-0.04, rz=0.0)
    pose_bone_char_space(pb["Shin_R"], rx=0.03, ry=0.0, rz=0.0)

    bpy.ops.object.mode_set(mode="OBJECT")


def bake_pose_as_rest(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    for m in [m for m in mesh_obj.modifiers if m.type == "ARMATURE"]:
        bpy.ops.object.modifier_apply(modifier=m.name)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Snap baked feet cleanly to Z = 0 on both mesh & edit bones
    min_z = min(v.co.z for v in mesh_obj.data.vertices)
    if abs(min_z) > 1e-5:
        for v in mesh_obj.data.vertices:
            v.co.z -= min_z
        mesh_obj.data.update()

        bpy.ops.object.select_all(action="DESELECT")
        arm_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.mode_set(mode="EDIT")
        for eb in arm_obj.data.edit_bones:
            eb.head.z -= min_z
            eb.tail.z -= min_z
        bpy.ops.object.mode_set(mode="OBJECT")

    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mod.use_vertex_groups = True

    # Verify UpperArm_L unit direction so modelLoader.ts detects armsAlreadyRelaxed=true
    u_arm = arm_obj.data.bones["UpperArm_L"]
    dir_l = (u_arm.tail_local - u_arm.head_local).normalized()
    print(f"[laserte] Post-bake UpperArm_L dir = ({dir_l.x:+.3f}, {dir_l.y:+.3f}, {dir_l.z:+.3f})")


def render_preview(preview_out: str) -> None:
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

    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.045, 0.050, 0.062, 1.0)
        bg.inputs["Strength"].default_value = 0.8

    def add_area_light(name, loc, target, energy, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        bpy.context.collection.objects.link(lobj)
        point_camera_at(lobj, target)

    mid = Vector((0.0, 0.0, 0.90))
    add_area_light("KeyLight", Vector((1.5, -2.8, 2.3)), mid, energy=185.0, size=2.2)
    add_area_light("FillLight", Vector((-2.0, -2.0, 1.5)), mid, energy=110.0, size=2.6)
    add_area_light("BackKeyLight", Vector((0.0, 2.8, 2.0)), mid, energy=180.0, size=2.4)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 55.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scratch_dir = os.path.join(os.path.dirname(preview_out), "laserte_posed_frames")
    os.makedirs(scratch_dir, exist_ok=True)

    angles = [
        ("FRONT NATURAL", Vector((0.0, -3.15, 0.92)), Vector((0.0, 0.0, 0.90))),
        ("3/4 VIEW", Vector((1.90, -2.45, 1.05)), Vector((0.0, 0.0, 0.90))),
        ("SIDE VIEW", Vector((2.95, 0.0, 0.95)), Vector((0.0, 0.0, 0.90))),
        ("BACK VIEW", Vector((0.0, 3.05, 0.98)), Vector((0.0, 0.0, 0.90))),
    ]
    pairs = []
    for idx, (lbl, loc, tgt) in enumerate(angles):
        cam_obj.location = loc
        point_camera_at(cam_obj, tgt)
        fpath = os.path.join(scratch_dir, f"panel_{idx}.png")
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        pairs.append((lbl, fpath))

    stitch_code = """
import json, sys
from PIL import Image, ImageDraw
pairs = json.loads(sys.argv[1])
out_path = sys.argv[2]
imgs = [Image.open(p).convert('RGB') for _, p in pairs]
w, h = imgs[0].size
sheet = Image.new('RGB', (w * len(imgs), h), (26, 28, 34))
draw = ImageDraw.Draw(sheet)
for i, ((lbl, _), im) in enumerate(zip(pairs, imgs)):
    x0 = i * w
    sheet.paste(im.resize((w, h)), (x0, 0))
    draw.rectangle([x0 + 10, 10, x0 + 200, 38], fill=(16, 18, 24))
    draw.text((x0 + 18, 17), lbl, fill=(235, 242, 250))
    if i > 0:
        draw.line([(x0, 0), (x0, h)], fill=(70, 78, 92), width=2)
sheet.save(out_path)
"""
    os.makedirs(os.path.dirname(preview_out), exist_ok=True)
    subprocess.run(["python3", "-c", stitch_code, json.dumps(pairs), preview_out], check=True)
    print(f"[laserte] Preview sheet -> {preview_out}")


def main():
    args = parse_args()
    clear_scene()

    bpy.ops.import_scene.gltf(filepath=args.input)
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No mesh in input GLB")
    mesh_obj = mesh_objs[0]

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    for o in list(bpy.context.scene.objects):
        if o != mesh_obj:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Ensure grounded Z=0 and centered X/Y (preserving 1.8042m height from laserte_edited.glb)
    xs = [v.co.x for v in mesh_obj.data.vertices]
    ys = [v.co.y for v in mesh_obj.data.vertices]
    zs = [v.co.z for v in mesh_obj.data.vertices]
    mesh_obj.location = (-(min(xs) + max(xs)) * 0.5, -(min(ys) + max(ys)) * 0.5, -min(zs))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()

    mesh_obj.name = "LaserteMesh"
    if mesh_obj.data:
        mesh_obj.data.name = "LaserteMesh"

    normalize_material(mesh_obj)

    arm_obj = build_armature()
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    clean_and_hygiene_weights(mesh_obj)
    apply_natural_standing_pose(arm_obj)
    bake_pose_as_rest(mesh_obj, arm_obj)

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_all_influences=False,
        export_image_format="JPEG",
        export_jpeg_quality=92,
    )
    print(f"[laserte] Exported GLB -> {args.output}")

    render_preview(args.preview)


if __name__ == "__main__":
    main()
