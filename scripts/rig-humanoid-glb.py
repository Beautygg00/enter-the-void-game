import argparse
import collections
import math
import os
import subprocess
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


BONE_SPECS = [
    # (name, parent_name, connected, head, tail)
    ("Hips", None, False, (0.0, -0.02, 0.86), (0.0, -0.02, 0.98)),
    ("Spine", "Hips", True, (0.0, -0.02, 0.98), (0.0, -0.02, 1.20)),
    ("Chest", "Spine", True, (0.0, -0.02, 1.20), (0.0, -0.02, 1.44)),
    ("Neck", "Chest", True, (0.0, -0.03, 1.44), (0.0, -0.04, 1.54)),
    ("Head", "Neck", True, (0.0, -0.04, 1.54), (0.0, -0.04, 1.79)),
    ("UpperArm_L", "Chest", False, (0.175, -0.02, 1.40), (0.285, -0.03, 1.13)),
    ("Forearm_L", "UpperArm_L", True, (0.285, -0.03, 1.13), (0.390, -0.04, 0.82)),
    ("UpperArm_R", "Chest", False, (-0.175, -0.02, 1.40), (-0.285, -0.03, 1.13)),
    ("Forearm_R", "UpperArm_R", True, (-0.285, -0.03, 1.13), (-0.390, -0.04, 0.82)),
    ("Thigh_L", "Hips", False, (0.120, -0.01, 0.85), (0.125, 0.00, 0.45)),
    ("Shin_L", "Thigh_L", True, (0.125, 0.00, 0.45), (0.125, 0.02, 0.06)),
    ("Thigh_R", "Hips", False, (-0.120, -0.01, 0.85), (-0.125, 0.00, 0.45)),
    ("Shin_R", "Thigh_R", True, (-0.125, 0.00, 0.45), (-0.125, 0.02, 0.06)),
]

BONE_SEGMENTS = {name: (Vector(h), Vector(t)) for name, _, _, h, t in BONE_SPECS}
ALL_BONE_NAMES = [name for name, *_ in BONE_SPECS]
R_LIMBS = {"UpperArm_R", "Forearm_R", "Thigh_R", "Shin_R"}
L_LIMBS = {"UpperArm_L", "Forearm_L", "Thigh_L", "Shin_L"}
ARM_BONES = {"UpperArm_L", "Forearm_L", "UpperArm_R", "Forearm_R"}
TORSO_LEG_HEAD = {"Hips", "Spine", "Chest", "Neck", "Head", "Thigh_L", "Shin_L", "Thigh_R", "Shin_R"}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Auto-rig cleaned humanoid GLB and render pose check.")
    parser.add_argument("--input", required=True, help="Input cleaned unrigged GLB file path")
    parser.add_argument("--output", required=True, help="Output rigged GLB file path")
    parser.add_argument("--preview", required=True, help="Output 3-pose preview PNG path")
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


def assign_capsule_fallback_weights(mesh_obj: bpy.types.Object):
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
    if z < 0.68:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if x > 0.012 and bname in R_LIMBS:
        return False
    if x < -0.012 and bname in L_LIMBS:
        return False
    if z < 0.80 and abs(x) <= 0.012:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if z < 1.25 and abs(x) < 0.195 and bname in ARM_BONES:
        return False
    if 1.25 <= z < 1.35 and abs(x) < 0.165 and bname in ARM_BONES:
        return False
    if 0.68 <= z < 1.28 and abs(x) > 0.225 and bname in TORSO_LEG_HEAD:
        return False
    return True


def clean_and_hygiene_weights(mesh_obj: bpy.types.Object):
    mesh = mesh_obj.data
    nverts = len(mesh.vertices)

    # Ensure all 13 vertex groups exist
    for bname in ALL_BONE_NAMES:
        if bname not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=bname)

    idx_to_name = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    name_to_vg = {vg.name: vg for vg in mesh_obj.vertex_groups}

    # Read current weights into per-vertex dict
    weights: list[dict[str, float]] = []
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

    print(f"[rig] Unweighted verts right after ARMATURE_AUTO: {unweighted_before}/{nverts}")
    if unweighted_before > nverts * 0.25:
        print("[rig] Too many unweighted verts -> applying capsule fallback weights")
        assign_capsule_fallback_weights(mesh_obj)
        weights = []
        for v in mesh.vertices:
            wmap = {
                idx_to_name[g.group]: g.weight
                for g in v.groups
                if idx_to_name.get(g.group) in BONE_SEGMENTS and g.weight > 1e-6
            }
            weights.append(wmap)

    # Anatomical weight-hygiene pass
    repaired_zero = 0
    for vi, v in enumerate(mesh.vertices):
        co = v.co
        wmap = {b: w for b, w in weights[vi].items() if is_allowed_bone_for_vert(b, co)}

        total = sum(wmap.values())
        if total < 1e-6:
            repaired_zero += 1
            valid_bones = [b for b in ALL_BONE_NAMES if is_allowed_bone_for_vert(b, co)]
            if not valid_bones:
                valid_bones = ALL_BONE_NAMES
            best_b = min(valid_bones, key=lambda b: dist_point_to_segment(co, *BONE_SEGMENTS[b]))
            wmap = {best_b: 1.0}
        else:
            for b in list(wmap.keys()):
                wmap[b] /= total

        weights[vi] = wmap

    print(f"[rig] Repaired {repaired_zero} zero-weight verts after anatomical masking")

    # Build vertex adjacency for targeted transition smoothing (shoulders & knees/hips)
    adj = [set() for _ in range(nverts)]
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].add(b)
        adj[b].add(a)

    def in_smooth_zone(co: Vector) -> bool:
        x, z = co.x, co.z
        shoulder = 1.26 <= z <= 1.48 and 0.14 <= abs(x) <= 0.24
        knee = 0.35 <= z <= 0.55
        hip = 0.76 <= z <= 0.96
        return shoulder or knee or hip

    for _ in range(2):
        new_weights = list(weights)
        for vi, v in enumerate(mesh.vertices):
            co = v.co
            if not in_smooth_zone(co):
                continue
            accum = collections.defaultdict(float)
            for b, w in weights[vi].items():
                accum[b] += w * 0.5
            nbrs = [ni for ni in adj[vi] if not (co.x * mesh.vertices[ni].co.x < 0 and co.z < 0.86)]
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

    # Limit to max 4 bone influences per vertex and normalize, then write back cleanly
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
    """Apply character-space Euler rotation (X=pitch, Y=roll/lean, Z=yaw in Blender space)."""
    r_arm = pb.bone.matrix_local.to_3x3()
    r_char = Euler((rx, ry, rz), "YXZ").to_matrix()
    r_local = r_arm.inverted() @ r_char @ r_arm
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = r_local.to_quaternion()


def reset_pose(arm_obj: bpy.types.Object):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)


def setup_studio_render():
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
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.0194, 0.0232, 0.0331, 1.0)
        bg.inputs["Strength"].default_value = 0.65

    def add_area_light(name, loc, target, energy, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        bpy.context.collection.objects.link(lobj)
        point_camera_at(lobj, target)

    mid = Vector((0.0, 0.0, 0.90))
    add_area_light("KeyLight", Vector((1.6, -2.8, 2.4)), mid, energy=260.0, size=2.2)
    add_area_light("FillLight", Vector((-2.2, -2.0, 1.5)), mid, energy=120.0, size=2.6)
    add_area_light("RimLight", Vector((0.4, 2.8, 2.5)), mid, energy=180.0, size=2.0)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def stitch_contact_sheet(frame_paths: list[tuple[str, str]], preview_out: str):
    os.makedirs(os.path.dirname(preview_out), exist_ok=True)
    stitch_code = """
import sys
from PIL import Image, ImageDraw

pairs = [tuple(x.split("::", 1)) for x in sys.argv[2:]]
imgs = [Image.open(p).convert("RGB") for _, p in pairs]
w, h = imgs[0].size
sheet = Image.new("RGB", (w * len(imgs), h), (38, 42, 51))
draw = ImageDraw.Draw(sheet)
for i, ((label, _), im) in enumerate(zip(pairs, imgs)):
    x0 = i * w
    sheet.paste(im, (x0, 0))
    draw.rectangle([x0 + 10, 10, x0 + 175, 34], fill=(20, 22, 28))
    draw.text((x0 + 18, 16), label, fill=(235, 240, 250))
    if i > 0:
        draw.line([(x0, 0), (x0, h)], fill=(70, 78, 92), width=2)
sheet.save(sys.argv[1])
"""
    cmd = ["python3", "-c", stitch_code, preview_out] + [f"{lbl}::{path}" for lbl, path in frame_paths]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Pillow stitch failed: {res.stderr}")


def main():
    args = parse_args()
    clear_scene()

    bpy.ops.import_scene.gltf(filepath=args.input)
    mesh_objs = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No mesh found in input GLB")
    mesh_obj = mesh_objs[0]

    # Apply transforms cleanly and remove any stray armature from input
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for obj in list(bpy.context.scene.objects):
        if obj != mesh_obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    mesh_obj.name = "MatteoMesh"
    if mesh_obj.data:
        mesh_obj.data.name = "MatteoMesh"
        bm = bmesh.new()
        bm.from_mesh(mesh_obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.normal_update()
        bm.to_mesh(mesh_obj.data)
        bm.free()
        mesh_obj.data.validate(verbose=False)
        mesh_obj.data.update()

    # Build 13-bone armature & parent with automatic weights
    arm_obj = build_armature()
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    clean_and_hygiene_weights(mesh_obj)

    # Export clean REST POSE rigged GLB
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
        export_image_format="AUTO",
    )
    print(f"[rig] Exported rigged GLB -> {args.output}")

    # Render 3-pose deformation preview
    scene, cam_obj = setup_studio_render()
    scratch_dir = os.path.join(os.path.dirname(args.preview), "scratch")
    os.makedirs(scratch_dir, exist_ok=True)

    poses = []

    def pose_relaxed_idle():
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones
        # In Blender (+X=L, -Y=front, +Z=up): +ry lowers L arm toward body, -ry lowers R arm; -rx bends elbow forward
        pose_bone_char_space(pb["UpperArm_L"], rx=-0.05, ry=0.22, rz=0.04)
        pose_bone_char_space(pb["Forearm_L"], rx=-0.24, ry=0.05, rz=0.05)
        pose_bone_char_space(pb["UpperArm_R"], rx=0.04, ry=-0.22, rz=-0.04)
        pose_bone_char_space(pb["Forearm_R"], rx=-0.22, ry=-0.05, rz=-0.05)
        pose_bone_char_space(pb["Chest"], rx=0.03, ry=0.0, rz=0.02)
        pose_bone_char_space(pb["Head"], rx=-0.03, ry=0.0, rz=-0.10)

    def pose_walk_stride():
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones
        # -rx swings limb forward (-Y); +rx swings limb / bends knee backward (+Y)
        pose_bone_char_space(pb["Thigh_L"], rx=-0.45, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Shin_L"], rx=0.18, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Thigh_R"], rx=0.40, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Shin_R"], rx=0.50, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["UpperArm_L"], rx=0.35, ry=0.22, rz=0.0)
        pose_bone_char_space(pb["Forearm_L"], rx=-0.35, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["UpperArm_R"], rx=-0.38, ry=-0.22, rz=0.0)
        pose_bone_char_space(pb["Forearm_R"], rx=-0.50, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Chest"], rx=0.04, ry=0.0, rz=0.10)

    def pose_wave_talk():
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones
        pose_bone_char_space(pb["UpperArm_L"], rx=-0.04, ry=0.22, rz=0.0)
        pose_bone_char_space(pb["Forearm_L"], rx=-0.22, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["UpperArm_R"], rx=-1.15, ry=0.35, rz=0.10)
        pose_bone_char_space(pb["Forearm_R"], rx=-0.95, ry=0.15, rz=0.25)
        pose_bone_char_space(pb["Chest"], rx=-0.04, ry=0.02, rz=-0.08)
        pose_bone_char_space(pb["Head"], rx=0.04, ry=-0.05, rz=0.18)

    poses = [
        ("RELAXED IDLE", pose_relaxed_idle, 0.0),
        ("WALK STRIDE 3/4", pose_walk_stride, math.radians(42.0)),
        ("WAVE / TALK", pose_wave_talk, math.radians(-22.0)),
    ]

    dist = 3.2
    target = Vector((0.0, 0.0, 0.90))
    frame_paths = []
    for idx, (label, pose_fn, cam_ang) in enumerate(poses):
        pose_fn()
        cam_obj.location = Vector((dist * math.sin(cam_ang), -dist * math.cos(cam_ang), 0.96))
        point_camera_at(cam_obj, target)
        frame_path = os.path.join(scratch_dir, f"rig_pose_{idx}.png")
        scene.render.filepath = frame_path
        bpy.ops.render.render(write_still=True)
        frame_paths.append((label, frame_path))

    stitch_contact_sheet(frame_paths, args.preview)
    print(f"[rig] Pose preview saved -> {args.preview}")


if __name__ == "__main__":
    main()
