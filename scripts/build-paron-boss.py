import collections
import math
import os
import bmesh
import bpy
from mathutils import Euler, Vector

INPUT_GLB = "/Users/geremia/.gemini/antigravity/brain/a36bac5e-4585-400f-bbd2-5e3db955e39f/.user_uploaded/media_1797092198029_419c5af4.glb"
AR15_GLB = "/Users/geremia/.gemini/antigravity/brain/a36bac5e-4585-400f-bbd2-5e3db955e39f/.user_uploaded/media_1797093311409_f8052324.glb"
OUTPUT_GLB = "/Users/geremia/Desktop/Enter the Void/game/public/assets/models/paron-boss.glb"

BONE_SPECS = [
    ("Hips", None, False, (0.0, 0.0, 0.86), (0.0, 0.0, 0.98)),
    ("Spine", "Hips", True, (0.0, 0.0, 0.98), (0.0, 0.0, 1.20)),
    ("Chest", "Spine", True, (0.0, 0.0, 1.20), (0.0, 0.0, 1.44)),
    ("Neck", "Chest", True, (0.0, 0.0, 1.44), (0.0, -0.01, 1.54)),
    ("Head", "Neck", True, (0.0, -0.01, 1.54), (0.0, -0.01, 1.79)),
    ("UpperArm_L", "Chest", False, (0.18, 0.02, 1.38), (0.44, 0.04, 1.30)),
    ("Forearm_L", "UpperArm_L", True, (0.44, 0.04, 1.30), (0.74, -0.07, 1.21)),
    ("UpperArm_R", "Chest", False, (-0.18, 0.02, 1.38), (-0.44, 0.04, 1.30)),
    ("Forearm_R", "UpperArm_R", True, (-0.44, 0.04, 1.30), (-0.74, -0.07, 1.21)),
    ("Thigh_L", "Hips", False, (0.11, 0.0, 0.85), (0.11, 0.0, 0.45)),
    ("Shin_L", "Thigh_L", True, (0.11, 0.0, 0.45), (0.11, -0.02, 0.06)),
    ("Thigh_R", "Hips", False, (-0.11, 0.0, 0.85), (-0.11, 0.0, 0.45)),
    ("Shin_R", "Thigh_R", True, (-0.11, 0.0, 0.45), (-0.11, -0.02, 0.06)),
]

BONE_SEGMENTS = {name: (Vector(h), Vector(t)) for name, _, _, h, t in BONE_SPECS}
ALL_BONE_NAMES = [name for name, *_ in BONE_SPECS]
R_LIMBS = {"UpperArm_R", "Forearm_R", "Thigh_R", "Shin_R"}
L_LIMBS = {"UpperArm_L", "Forearm_L", "Thigh_L", "Shin_L"}
ARM_BONES = {"UpperArm_L", "Forearm_L", "UpperArm_R", "Forearm_R"}
TORSO_LEG_HEAD = {"Hips", "Spine", "Chest", "Neck", "Head", "Thigh_L", "Shin_L", "Thigh_R", "Shin_R"}


def dist_point_to_segment(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-9:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    return (p - (a + ab * t)).length


def is_allowed_bone_for_vert(bname: str, co: Vector) -> bool:
    x, z = co.x, co.z
    if z > 1.53:
        return bname == "Head"
    if z < 0.72:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if x > 0.012 and bname in R_LIMBS:
        return False
    if x < -0.012 and bname in L_LIMBS:
        return False
    if abs(x) > 0.27 and z > 1.08:
        if x > 0:
            return bname in {"UpperArm_L", "Forearm_L"}
        return bname in {"UpperArm_R", "Forearm_R"}
    if z < 1.24 and abs(x) < 0.21 and bname in ARM_BONES:
        return False
    if 0.72 <= z < 1.24 and abs(x) > 0.26 and bname in TORSO_LEG_HEAD:
        return False
    return True


def assign_capsule_weights(mesh_obj: bpy.types.Object):
    for name in ALL_BONE_NAMES:
        if name not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=name)
    vg_map = {vg.name: vg for vg in mesh_obj.vertex_groups}

    for v in mesh_obj.data.vertices:
        co = v.co
        valid = [b for b in ALL_BONE_NAMES if is_allowed_bone_for_vert(b, co)] or ALL_BONE_NAMES
        scored = []
        for bname in valid:
            a, b = BONE_SEGMENTS[bname]
            d = dist_point_to_segment(co, a, b)
            scored.append((1.0 / max(1e-4, d * d + 0.0025), bname))
        scored.sort(reverse=True)
        top = scored[:4]
        tot = sum(w for w, _ in top)
        for w, bname in top:
            vg_map[bname].add([v.index], w / tot, "REPLACE")


def clean_weights(mesh_obj: bpy.types.Object):
    mesh = mesh_obj.data
    nverts = len(mesh.vertices)
    for bname in ALL_BONE_NAMES:
        if bname not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=bname)
    idx_to_name = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    name_to_vg = {vg.name: vg for vg in mesh_obj.vertex_groups}

    weights = []
    unweighted = 0
    for v in mesh.vertices:
        wmap = {
            idx_to_name[g.group]: g.weight
            for g in v.groups
            if idx_to_name.get(g.group) in BONE_SEGMENTS and g.weight > 1e-6
        }
        if not wmap:
            unweighted += 1
        weights.append(wmap)

    if unweighted > nverts * 0.20:
        print(f"[paron-rig] Fallback capsule weights ({unweighted}/{nverts} unweighted)")
        assign_capsule_weights(mesh_obj)
        weights = [
            {
                idx_to_name[g.group]: g.weight
                for g in v.groups
                if idx_to_name.get(g.group) in BONE_SEGMENTS and g.weight > 1e-6
            }
            for v in mesh.vertices
        ]

    for vi, v in enumerate(mesh.vertices):
        co = v.co
        wmap = {b: w for b, w in weights[vi].items() if is_allowed_bone_for_vert(b, co)}
        tot = sum(wmap.values())
        if tot < 1e-6:
            valid = [b for b in ALL_BONE_NAMES if is_allowed_bone_for_vert(b, co)] or ALL_BONE_NAMES
            best_b = min(valid, key=lambda b: dist_point_to_segment(co, *BONE_SEGMENTS[b]))
            weights[vi] = {best_b: 1.0}
        else:
            weights[vi] = {b: w / tot for b, w in wmap.items()}

    adj = [set() for _ in range(nverts)]
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].add(b)
        adj[b].add(a)

    for _ in range(2):
        nxt = list(weights)
        for vi, v in enumerate(mesh.vertices):
            co = v.co
            in_zone = (
                (1.24 <= co.z <= 1.48 and 0.14 <= abs(co.x) <= 0.27)
                or (0.35 <= co.z <= 0.55)
                or (0.76 <= co.z <= 0.96)
            )
            if not in_zone:
                continue
            accum = collections.defaultdict(float)
            for b, w in weights[vi].items():
                accum[b] += w * 0.5
            nbrs = [ni for ni in adj[vi] if not (co.x * mesh.vertices[ni].co.x < 0 and co.z < 0.86)]
            if not nbrs:
                continue
            share = 0.5 / len(nbrs)
            for ni in nbrs:
                for b, w in weights[ni].items():
                    if is_allowed_bone_for_vert(b, co):
                        accum[b] += w * share
            tot = sum(accum.values())
            if tot > 1e-6:
                nxt[vi] = {b: w / tot for b, w in accum.items()}
        weights = nxt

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


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=INPUT_GLB)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No mesh found in input GLB")

    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    if len(mesh_objs) > 1:
        bpy.ops.object.join()
    mesh_obj = bpy.context.view_layer.objects.active

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for o in list(bpy.context.scene.objects):
        if o != mesh_obj:
            bpy.data.objects.remove(o, do_unlink=True)

    mesh_obj.name = "ParonBoss"
    if mesh_obj.data:
        mesh_obj.data.name = "ParonBoss"

    # Normalize to height 1.80, centered on X/Y, feet at Z=0
    verts = mesh_obj.data.vertices
    xs = [v.co.x for v in verts]
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    scale = 1.80 / max(1e-5, max(zs) - min(zs))
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    mz = min(zs)
    for v in verts:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - mz) * scale

    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.validate(verbose=False)
    mesh_obj.data.update()

    # Build 13-bone armature
    arm_data = bpy.data.armatures.new("HumanoidRig")
    arm_obj = bpy.data.objects.new("HumanoidRig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)

    bpy.ops.object.mode_set(mode="EDIT")
    created = {}
    for name, parent_name, connected, head, tail in BONE_SPECS:
        eb = arm_data.edit_bones.new(name)
        eb.head = Vector(head)
        eb.tail = Vector(tail)
        eb.roll = 0.0
        if parent_name:
            eb.parent = created[parent_name]
            eb.use_connect = connected
        created[name] = eb
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    clean_weights(mesh_obj)

    # Relax arms from T/wide-A into natural A-pose rest pose (~38 deg down + slight elbow bend)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    pose_bone_char_space(pb["UpperArm_L"], rx=0.0, ry=math.radians(38.0), rz=-0.04)
    pose_bone_char_space(pb["Forearm_L"], rx=-0.16, ry=0.0, rz=-0.12)
    pose_bone_char_space(pb["UpperArm_R"], rx=0.0, ry=-math.radians(38.0), rz=0.04)
    pose_bone_char_space(pb["Forearm_R"], rx=-0.16, ry=0.0, rz=0.12)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Bake posed mesh & apply pose as new armature rest pose
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    arm_mod = next((m for m in mesh_obj.modifiers if m.type == "ARMATURE"), None)
    if arm_mod:
        bpy.ops.object.modifier_apply(modifier=arm_mod.name)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    new_mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    new_mod.object = arm_obj

    # Import PS1 AR-15 and bind 100% to Forearm_R in his right hand
    existing_objs = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=AR15_GLB)
    new_objs = [o for o in bpy.context.scene.objects if o not in existing_objs]
    rifle_meshes = [o for o in new_objs if o.type == "MESH"]
    if not rifle_meshes:
        raise RuntimeError("No mesh found in AR15_GLB")

    bpy.ops.object.select_all(action="DESELECT")
    for o in rifle_meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rifle_meshes[0]
    if len(rifle_meshes) > 1:
        bpy.ops.object.join()
    rifle_obj = bpy.context.view_layer.objects.active
    rifle_obj.name = "ParonAR15"
    if rifle_obj.data:
        rifle_obj.data.name = "ParonAR15"

    bpy.ops.object.select_all(action="DESELECT")
    rifle_obj.select_set(True)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for o in new_objs:
        if o in bpy.data.objects.values() and o != rifle_obj:
            bpy.data.objects.remove(o, do_unlink=True)

    hand_pos = arm_obj.data.bones["Forearm_R"].tail_local.copy()
    rifle_obj.scale = (0.36, 0.36, 0.36)
    rifle_obj.rotation_euler = (0.05, 0.0, math.pi + 0.08)
    rifle_obj.location = (hand_pos.x + 0.02, hand_pos.y - 0.14, hand_pos.z + 0.04)
    bpy.ops.object.select_all(action="DESELECT")
    rifle_obj.select_set(True)
    bpy.context.view_layer.objects.active = rifle_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    vg = rifle_obj.vertex_groups.new(name="Forearm_R")
    vg.add([v.index for v in rifle_obj.data.vertices], 1.0, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    rifle_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="OBJECT", keep_transform=True)
    rifle_mod = rifle_obj.modifiers.new(name="Armature", type="ARMATURE")
    rifle_mod.object = arm_obj

    os.makedirs(os.path.dirname(OUTPUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    rifle_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_all_influences=False,
        export_image_format="AUTO",
    )
    print(f"[paron-rig] Exported -> {OUTPUT_GLB}")


if __name__ == "__main__":
    main()
