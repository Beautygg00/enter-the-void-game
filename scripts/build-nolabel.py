import argparse
import collections
import math
import os
import subprocess
import sys

import bmesh
import bpy
from mathutils import Euler, Vector


BONE_SPECS = [
    # (name, parent_name, connected, head, tail) fitted to NoLabel normalized 1.80m A-pose
    ("Hips", None, False, (0.0, 0.0, 0.90), (0.0, 0.0, 1.02)),
    ("Spine", "Hips", True, (0.0, 0.0, 1.02), (0.0, 0.0, 1.22)),
    ("Chest", "Spine", True, (0.0, 0.0, 1.22), (0.0, 0.0, 1.45)),
    ("Neck", "Chest", True, (0.0, 0.0, 1.45), (0.0, 0.0, 1.54)),
    ("Head", "Neck", True, (0.0, 0.0, 1.54), (0.0, 0.0, 1.798)),
    ("UpperArm_L", "Chest", False, (0.185, 0.0, 1.39), (0.327, 0.0, 1.15)),
    ("Forearm_L", "UpperArm_L", True, (0.327, 0.0, 1.15), (0.445, -0.02, 0.87)),
    ("UpperArm_R", "Chest", False, (-0.185, 0.0, 1.39), (-0.327, 0.0, 1.15)),
    ("Forearm_R", "UpperArm_R", True, (-0.327, 0.0, 1.15), (-0.445, -0.02, 0.87)),
    ("Thigh_L", "Hips", False, (0.120, 0.0, 0.90), (0.135, 0.0, 0.46)),
    ("Shin_L", "Thigh_L", True, (0.135, 0.0, 0.46), (0.155, 0.01, 0.06)),
    ("Thigh_R", "Hips", False, (-0.120, 0.0, 0.90), (-0.135, 0.0, 0.46)),
    ("Shin_R", "Thigh_R", True, (-0.135, 0.0, 0.46), (-0.155, 0.01, 0.06)),
]

BONE_SEGMENTS = {name: (Vector(h), Vector(t)) for name, _, _, h, t in BONE_SPECS}
ALL_BONE_NAMES = [name for name, *_ in BONE_SPECS]
R_LIMBS = {"UpperArm_R", "Forearm_R", "Thigh_R", "Shin_R"}
L_LIMBS = {"UpperArm_L", "Forearm_L", "Thigh_L", "Shin_L"}
ARM_BONES = {"UpperArm_L", "Forearm_L", "UpperArm_R", "Forearm_R"}
TORSO_LEG_HEAD = {"Hips", "Spine", "Chest", "Neck", "Head", "Thigh_L", "Shin_L", "Thigh_R", "Shin_R"}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build NoLabel GLB with real photo face, fair skin, Ray-Bans, and rig.")
    parser.add_argument("--input", required=True)
    parser.add_argument("--front-shirt", required=True)
    parser.add_argument("--back-shirt", required=True)
    parser.add_argument("--face-rgba", required=True)
    parser.add_argument("--scalp-buzz", required=True)
    parser.add_argument("--sunglasses", required=True)
    parser.add_argument("--real-photo", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--preview", required=True)
    parser.add_argument("--face-compare", required=True)
    parser.add_argument("--glasses-fit", required=True)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def point_camera_at(cam_obj, target: Vector):
    direction = target - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def reshape_head_proportions(mesh_obj):
    """Balanced anatomical proportions on Z > 1.50 + youthful chin, softer cheeks & slimmer neck."""
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if z > 1.50:
            w_head = smoothstep(1.50, 1.58, z)
            w_chin = smoothstep(1.50, 1.555, z) * (1.0 - smoothstep(1.565, 1.71, z))
            z_new = z + 0.016 * w_chin - 0.008 * smoothstep(1.70, 1.80, z)
            w_wide = w_head * (1.0 - 0.35 * smoothstep(1.72, 1.80, z))
            x_new = x * (1.0 + 0.065 * w_wide)
            # Gentle +4.5% uniform head scale around (0, -0.01, 1.52) so head-to-shoulder & glasses proportions feel natural
            s_fac = 1.0 + 0.045 * w_head
            x = x_new * s_fac
            y = -0.01 + (y + 0.01) * s_fac
            z = 1.52 + (z_new - 1.52) * s_fac

        # Youthful anti-age sculpting:
        # 1. Shorter, softer chin (lift +8mm, tuck +4mm back)
        if 1.530 <= z <= 1.615 and y < -0.01 and abs(x) < 0.065:
            w_cz = smoothstep(1.530, 1.565, z) * (1.0 - smoothstep(1.565, 1.615, z))
            w_cx = 1.0 - smoothstep(0.025, 0.065, abs(x))
            w_cy = smoothstep(-0.010, -0.035, y)
            w_chin_y = w_cz * w_cx * w_cy
            z += 0.008 * w_chin_y
            y += 0.004 * w_chin_y

        # 2. Softer youthful cheeks (+2.5mm width, -2mm forward fullness)
        if 1.595 <= z <= 1.665 and 0.030 < abs(x) < 0.088 and y < 0.01:
            w_chk_z = smoothstep(1.595, 1.630, z) * (1.0 - smoothstep(1.630, 1.665, z))
            w_chk_x = smoothstep(0.030, 0.052, abs(x)) * (1.0 - smoothstep(0.068, 0.088, abs(x)))
            w_chk_y = smoothstep(0.010, -0.025, y)
            w_cheek = w_chk_z * w_chk_x * w_chk_y
            x += (0.0025 if x >= 0.0 else -0.0025) * w_cheek
            y -= 0.0020 * w_cheek

        # 3. Slightly slimmer neck (~6.5% radius reduction around z=1.505)
        if 1.455 <= z <= 1.560 and abs(x) < 0.092:
            w_nz = smoothstep(1.455, 1.505, z) * (1.0 - smoothstep(1.505, 1.560, z))
            w_nx = 1.0 - smoothstep(0.065, 0.092, abs(x))
            w_neck = w_nz * w_nx
            x *= 1.0 - 0.065 * w_neck
            y *= 1.0 - 0.065 * w_neck

        v.co.x, v.co.y, v.co.z = x, y, z
    bm.normal_update()
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.validate(verbose=False)
    mesh_obj.data.update()
    bpy.ops.object.shade_smooth()


def build_rect_mask_nodes(nt, geom_pos, geom_nrm, x_min, x_max, z_min, z_max, normal_axis_y_sign, normal_thresh, flip_u=False, feather=0.0):
    sep_p = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom_pos, sep_p.inputs["Vector"])

    if flip_u:
        sub_x = nt.nodes.new("ShaderNodeMath"); sub_x.operation = "SUBTRACT"
        sub_x.inputs[0].default_value = x_max
        nt.links.new(sep_p.outputs["X"], sub_x.inputs[1])
        u_raw = nt.nodes.new("ShaderNodeMath"); u_raw.operation = "DIVIDE"
        u_raw.inputs[1].default_value = max(x_max - x_min, 1e-5)
        nt.links.new(sub_x.outputs["Value"], u_raw.inputs[0])
    else:
        sub_x = nt.nodes.new("ShaderNodeMath"); sub_x.operation = "SUBTRACT"
        sub_x.inputs[1].default_value = x_min
        nt.links.new(sep_p.outputs["X"], sub_x.inputs[0])
        u_raw = nt.nodes.new("ShaderNodeMath"); u_raw.operation = "DIVIDE"
        u_raw.inputs[1].default_value = max(x_max - x_min, 1e-5)
        nt.links.new(sub_x.outputs["Value"], u_raw.inputs[0])

    sub_z = nt.nodes.new("ShaderNodeMath"); sub_z.operation = "SUBTRACT"
    sub_z.inputs[1].default_value = z_min
    nt.links.new(sep_p.outputs["Z"], sub_z.inputs[0])
    v_raw = nt.nodes.new("ShaderNodeMath"); v_raw.operation = "DIVIDE"
    v_raw.inputs[1].default_value = max(z_max - z_min, 1e-5)
    nt.links.new(sub_z.outputs["Value"], v_raw.inputs[0])

    comb_uv = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(u_raw.outputs["Value"], comb_uv.inputs["X"])
    nt.links.new(v_raw.outputs["Value"], comb_uv.inputs["Y"])

    def axis_band(val_sock, edge):
        if edge <= 1e-5:
            gt0 = nt.nodes.new("ShaderNodeMath"); gt0.operation = "GREATER_THAN"; gt0.inputs[1].default_value = 0.0
            nt.links.new(val_sock, gt0.inputs[0])
            lt1 = nt.nodes.new("ShaderNodeMath"); lt1.operation = "LESS_THAN"; lt1.inputs[1].default_value = 1.0
            nt.links.new(val_sock, lt1.inputs[0])
            mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
            nt.links.new(gt0.outputs["Value"], mul.inputs[0])
            nt.links.new(lt1.outputs["Value"], mul.inputs[1])
            return mul.outputs["Value"]
        r_lo = nt.nodes.new("ShaderNodeMapRange"); r_lo.clamp = True
        r_lo.inputs["From Min"].default_value = 0.0
        r_lo.inputs["From Max"].default_value = edge
        r_lo.inputs["To Min"].default_value = 0.0
        r_lo.inputs["To Max"].default_value = 1.0
        nt.links.new(val_sock, r_lo.inputs["Value"])
        r_hi = nt.nodes.new("ShaderNodeMapRange"); r_hi.clamp = True
        r_hi.inputs["From Min"].default_value = 1.0 - edge
        r_hi.inputs["From Max"].default_value = 1.0
        r_hi.inputs["To Min"].default_value = 1.0
        r_hi.inputs["To Max"].default_value = 0.0
        nt.links.new(val_sock, r_hi.inputs["Value"])
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
        nt.links.new(r_lo.outputs["Result"], mul.inputs[0])
        nt.links.new(r_hi.outputs["Result"], mul.inputs[1])
        return mul.outputs["Value"]

    mx = axis_band(u_raw.outputs["Value"], feather)
    mz = axis_band(v_raw.outputs["Value"], feather)
    mbox = nt.nodes.new("ShaderNodeMath"); mbox.operation = "MULTIPLY"
    nt.links.new(mx, mbox.inputs[0])
    nt.links.new(mz, mbox.inputs[1])

    sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom_nrm, sep_n.inputs["Vector"])
    nrm_range = nt.nodes.new("ShaderNodeMapRange"); nrm_range.clamp = True
    if normal_axis_y_sign == 0:
        # Omnidirectional inside box
        nrm_range.inputs["From Min"].default_value = -2.0
        nrm_range.inputs["From Max"].default_value = -1.5
        nrm_range.inputs["To Min"].default_value = 1.0
        nrm_range.inputs["To Max"].default_value = 1.0
    elif normal_axis_y_sign < 0:
        nrm_range.inputs["From Min"].default_value = -normal_thresh - 0.12
        nrm_range.inputs["From Max"].default_value = -normal_thresh + 0.08
        nrm_range.inputs["To Min"].default_value = 1.0
        nrm_range.inputs["To Max"].default_value = 0.0
    else:
        nrm_range.inputs["From Min"].default_value = normal_thresh - 0.08
        nrm_range.inputs["From Max"].default_value = normal_thresh + 0.12
        nrm_range.inputs["To Min"].default_value = 0.0
        nrm_range.inputs["To Max"].default_value = 1.0
    nt.links.new(sep_n.outputs["Y"], nrm_range.inputs["Value"])

    final_mask = nt.nodes.new("ShaderNodeMath"); final_mask.operation = "MULTIPLY"
    nt.links.new(mbox.outputs["Value"], final_mask.inputs[0])
    nt.links.new(nrm_range.outputs["Result"], final_mask.inputs[1])
    return comb_uv.outputs["Vector"], final_mask.outputs["Value"]


def mix_overlay(nt, base_col, ov_col, mask_sock, blend_type="MIX"):
    m = nt.nodes.new("ShaderNodeMix")
    m.data_type = "RGBA"
    m.blend_type = blend_type
    m.clamp_factor = True
    nt.links.new(mask_sock, m.inputs["Factor"])
    nt.links.new(base_col, m.inputs[6])
    nt.links.new(ov_col, m.inputs[7])
    return m.outputs[2]


def build_and_bake_texture(mesh_obj, front_shirt_path, back_shirt_path, face_rgba_path, scalp_buzz_path, baked_jpg_path):
    mat = mesh_obj.material_slots[0].material
    nt = mat.node_tree

    orig_img = None
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            if orig_img is None or "0" in n.image.name:
                orig_img = n.image
    if orig_img is None:
        raise RuntimeError("Original Base Color image not found")

    nt.nodes.clear()
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    base_tex = nt.nodes.new("ShaderNodeTexImage")
    base_tex.image = orig_img
    cur_col = base_tex.outputs["Color"]

    # Fair unified Italian skin target: sRGB (198, 160, 140) matching clean-shaven photo albedo
    fair_skin_rgb = nt.nodes.new("ShaderNodeRGB")
    fair_skin_rgb.outputs[0].default_value = (
        srgb_to_linear(198 / 255.0),
        srgb_to_linear(160 / 255.0),
        srgb_to_linear(140 / 255.0),
        1.0,
    )

    # A. Lift & balance ARM/HAND skin (|X| > 0.215, Z in [0.75, 1.36], only skin pixels with brightness > 0.05)
    # Build brightness mask so black shirt sleeves aren't lightened
    lum_node = nt.nodes.new("ShaderNodeRGBToBW")
    nt.links.new(cur_col, lum_node.inputs["Color"])
    is_skin_bright = nt.nodes.new("ShaderNodeMapRange"); is_skin_bright.clamp = True
    is_skin_bright.inputs["From Min"].default_value = 0.035
    is_skin_bright.inputs["From Max"].default_value = 0.085
    is_skin_bright.inputs["To Min"].default_value = 0.0
    is_skin_bright.inputs["To Max"].default_value = 1.0
    nt.links.new(lum_node.outputs["Val"], is_skin_bright.inputs["Value"])

    # Lighten arms softly toward fair_skin_rgb (preserving muscle/knuckle shading)
    sep_p = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_p.inputs["Vector"])
    abs_x = nt.nodes.new("ShaderNodeMath"); abs_x.operation = "ABSOLUTE"
    nt.links.new(sep_p.outputs["X"], abs_x.inputs[0])
    arm_x = nt.nodes.new("ShaderNodeMapRange"); arm_x.clamp = True
    arm_x.inputs["From Min"].default_value = 0.215
    arm_x.inputs["From Max"].default_value = 0.255
    arm_x.inputs["To Min"].default_value = 0.0
    arm_x.inputs["To Max"].default_value = 1.0
    nt.links.new(abs_x.outputs["Value"], arm_x.inputs["Value"])
    arm_z = nt.nodes.new("ShaderNodeMapRange"); arm_z.clamp = True
    arm_z.inputs["From Min"].default_value = 1.32
    arm_z.inputs["From Max"].default_value = 1.40
    arm_z.inputs["To Min"].default_value = 1.0
    arm_z.inputs["To Max"].default_value = 0.0
    nt.links.new(sep_p.outputs["Z"], arm_z.inputs["Value"])
    arm_mask1 = nt.nodes.new("ShaderNodeMath"); arm_mask1.operation = "MULTIPLY"
    nt.links.new(arm_x.outputs["Result"], arm_mask1.inputs[0])
    nt.links.new(arm_z.outputs["Result"], arm_mask1.inputs[1])
    arm_mask2 = nt.nodes.new("ShaderNodeMath"); arm_mask2.operation = "MULTIPLY"
    nt.links.new(arm_mask1.outputs["Value"], arm_mask2.inputs[0])
    nt.links.new(is_skin_bright.outputs["Result"], arm_mask2.inputs[1])
    arm_strength = nt.nodes.new("ShaderNodeMath"); arm_strength.operation = "MULTIPLY"
    arm_strength.inputs[1].default_value = 0.48
    nt.links.new(arm_mask2.outputs["Value"], arm_strength.inputs[0])
    cur_col = mix_overlay(nt, cur_col, fair_skin_rgb.outputs[0], arm_strength.outputs["Value"])

    # B. Fair Neck (Z in [1.46, 1.57], |X| < 0.10, bright pixels only so collar stays black)
    _, neck_box = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.10, x_max=0.10, z_min=1.45, z_max=1.575,
        normal_axis_y_sign=0, normal_thresh=0.0, feather=0.08,
    )
    neck_skin = nt.nodes.new("ShaderNodeMath"); neck_skin.operation = "MULTIPLY"
    nt.links.new(neck_box, neck_skin.inputs[0])
    nt.links.new(is_skin_bright.outputs["Result"], neck_skin.inputs[1])
    neck_strength = nt.nodes.new("ShaderNodeMath"); neck_strength.operation = "MULTIPLY"
    neck_strength.inputs[1].default_value = 0.72
    nt.links.new(neck_skin.outputs["Value"], neck_strength.inputs[0])
    cur_col = mix_overlay(nt, cur_col, fair_skin_rgb.outputs[0], neck_strength.outputs["Value"])

    # C. Unified Fair Head Base (erases old muddy brows, dark jaw shadow & grey back cap before real face!)
    _, head_all_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.126, x_max=0.126, z_min=1.555, z_max=1.825,
        normal_axis_y_sign=0, normal_thresh=0.0, feather=0.04,
    )
    head_base_str = nt.nodes.new("ShaderNodeMath"); head_base_str.operation = "MULTIPLY"
    head_base_str.inputs[1].default_value = 0.88
    nt.links.new(head_all_mask, head_base_str.inputs[0])
    cur_col = mix_overlay(nt, cur_col, fair_skin_rgb.outputs[0], head_base_str.outputs["Value"])

    # D. Youthful 2-3mm buzzcut grain wrapping cleanly around sides, back & upper crown
    buzz_img = bpy.data.images.load(scalp_buzz_path, check_existing=False)
    buzz_tex = nt.nodes.new("ShaderNodeTexImage")
    buzz_tex.image = buzz_img
    buzz_tex.extension = "REPEAT"
    buzz_scale = nt.nodes.new("ShaderNodeVectorMath"); buzz_scale.operation = "SCALE"
    buzz_scale.inputs["Scale"].default_value = 7.5
    nt.links.new(geom.outputs["Position"], buzz_scale.inputs[0])
    nt.links.new(buzz_scale.outputs["Vector"], buzz_tex.inputs["Vector"])
    _, buzz_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.126, x_max=0.126, z_min=1.692, z_max=1.825,
        normal_axis_y_sign=+1, normal_thresh=-0.38, feather=0.28,
    )
    buzz_str = nt.nodes.new("ShaderNodeMath"); buzz_str.operation = "MULTIPLY"
    buzz_str.inputs[1].default_value = 0.56
    nt.links.new(buzz_mask, buzz_str.inputs[0])
    cur_col = mix_overlay(nt, cur_col, buzz_tex.outputs["Color"], buzz_str.outputs["Value"])

    # E. Project Wider Real Photo Face onto Reshaped Front Head (X scaled +17.4% wider & +4.5% head scale)
    face_img = bpy.data.images.load(face_rgba_path, check_existing=False)
    face_uv, face_rect_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.1202, x_max=0.1202, z_min=1.5566, z_max=1.8178,
        normal_axis_y_sign=-1, normal_thresh=0.02, flip_u=False, feather=0.04,
    )
    face_tex = nt.nodes.new("ShaderNodeTexImage")
    face_tex.image = face_img
    face_tex.extension = "CLIP"
    nt.links.new(face_uv, face_tex.inputs["Vector"])
    face_alpha_mul = nt.nodes.new("ShaderNodeMath"); face_alpha_mul.operation = "MULTIPLY"
    nt.links.new(face_rect_mask, face_alpha_mul.inputs[0])
    nt.links.new(face_tex.outputs["Alpha"], face_alpha_mul.inputs[1])
    cur_col = mix_overlay(nt, cur_col, face_tex.outputs["Color"], face_alpha_mul.outputs["Value"])

    # F. Clean old front chest print + KEEP APPROVED Veneto d'Acciaio Front & Back Shirt!
    _, clean_chest_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.20, x_max=0.20, z_min=1.15, z_max=1.51,
        normal_axis_y_sign=-1, normal_thresh=0.15, flip_u=False, feather=0.06,
    )
    shirt_black = nt.nodes.new("ShaderNodeRGB")
    shirt_black.outputs[0].default_value = (
        srgb_to_linear(12 / 255.0),
        srgb_to_linear(12 / 255.0),
        srgb_to_linear(13 / 255.0),
        1.0,
    )
    cur_col = mix_overlay(nt, cur_col, shirt_black.outputs[0], clean_chest_mask)

    front_img = bpy.data.images.load(front_shirt_path, check_existing=False)
    front_uv, front_rect_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.135, x_max=0.135, z_min=1.340, z_max=1.425,
        normal_axis_y_sign=-1, normal_thresh=0.22, flip_u=False, feather=0.02,
    )
    front_tex = nt.nodes.new("ShaderNodeTexImage")
    front_tex.image = front_img
    front_tex.extension = "CLIP"
    nt.links.new(front_uv, front_tex.inputs["Vector"])
    front_alpha_mul = nt.nodes.new("ShaderNodeMath"); front_alpha_mul.operation = "MULTIPLY"
    nt.links.new(front_rect_mask, front_alpha_mul.inputs[0])
    nt.links.new(front_tex.outputs["Alpha"], front_alpha_mul.inputs[1])
    cur_col = mix_overlay(nt, cur_col, front_tex.outputs["Color"], front_alpha_mul.outputs["Value"])

    back_img = bpy.data.images.load(back_shirt_path, check_existing=False)
    back_uv, back_rect_mask = build_rect_mask_nodes(
        nt, geom.outputs["Position"], geom.outputs["Normal"],
        x_min=-0.130, x_max=0.130, z_min=1.095, z_max=1.495,
        normal_axis_y_sign=+1, normal_thresh=0.22, flip_u=True, feather=0.02,
    )
    back_tex = nt.nodes.new("ShaderNodeTexImage")
    back_tex.image = back_img
    back_tex.extension = "CLIP"
    nt.links.new(back_uv, back_tex.inputs["Vector"])
    back_alpha_mul = nt.nodes.new("ShaderNodeMath"); back_alpha_mul.operation = "MULTIPLY"
    nt.links.new(back_rect_mask, back_alpha_mul.inputs[0])
    nt.links.new(back_tex.outputs["Alpha"], back_alpha_mul.inputs[1])
    cur_col = mix_overlay(nt, cur_col, back_tex.outputs["Color"], back_alpha_mul.outputs["Value"])

    # Emit bake -> 2048x2048
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(cur_col, em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out_node.inputs["Surface"])

    bake_img = bpy.data.images.new("NoLabel_Baked", width=2048, height=2048, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"
    bake_target_node = nt.nodes.new("ShaderNodeTexImage")
    bake_target_node.image = bake_img
    for n in nt.nodes:
        n.select = False
    bake_target_node.select = True
    nt.nodes.active = bake_target_node

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 1
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 8
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.bake(type="EMIT")

    os.makedirs(os.path.dirname(baked_jpg_path), exist_ok=True)
    bake_img.filepath_raw = baked_jpg_path
    bake_img.file_format = "JPEG"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    bake_img.save_render(baked_jpg_path)

    final_img = bpy.data.images.load(baked_jpg_path, check_existing=False)
    final_img.name = "NoLabel_Albedo"
    final_img.pack()

    nt.nodes.clear()
    out2 = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.85
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12
    tx2 = nt.nodes.new("ShaderNodeTexImage")
    tx2.image = final_img
    nt.links.new(tx2.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out2.inputs["Surface"])

    for img in list(bpy.data.images):
        if img != final_img:
            bpy.data.images.remove(img, do_unlink=True)
    print(f"[nolabel] Baked 2048x2048 albedo -> {baked_jpg_path}")


def make_solid_material(name, srgb, roughness=0.35, metallic=0.0, specular=0.35):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (
        srgb_to_linear(srgb[0] / 255.0),
        srgb_to_linear(srgb[1] / 255.0),
        srgb_to_linear(srgb[2] / 255.0),
        1.0,
    )
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_sunglasses_and_earring(sunglasses_path, arm_obj, mesh_obj):
    """Import Ray-Bans with sleek Wayfarer proportions, flush bridge, zero-wing temples, silver pins & earring."""
    # Dynamically measure reshaped head landmarks so fit is millimeter-accurate
    eye_z = 1.52 + (1.677 - 1.52) * 1.045
    bridge_v = min(
        mesh_obj.data.vertices,
        key=lambda v: (v.co.x - 0.0) ** 2 + (v.co.z - (eye_z + 0.008)) ** 2 + (0.0 if v.co.y < 0 else 1.0),
    )
    ear_l_vs = [v.co for v in mesh_obj.data.vertices if v.co.x > 0.092 and 1.62 <= v.co.z <= 1.66]
    ear_lobe = (
        Vector((
            max(v.x for v in ear_l_vs) - 0.009,
            sum(v.y for v in ear_l_vs) / len(ear_l_vs),
            min(v.z for v in ear_l_vs) + 0.004,
        ))
        if ear_l_vs
        else Vector((0.102, -0.002, 1.632))
    )

    def skull_half_w(y_val):
        vs = [abs(v.co.x) for v in mesh_obj.data.vertices if 1.665 <= v.co.z <= 1.715 and abs(v.co.y - y_val) < 0.015]
        return max(vs) if vs else 0.095

    before_objs = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=sunglasses_path)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]

    keep_names = {"Object_4", "Object_5"}
    kept = []
    for o in list(new_objs):
        if o.type == "MESH" and o.name in keep_names:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            kept.append(o)
    for o in list(new_objs):
        if o not in kept:
            bpy.data.objects.remove(o, do_unlink=True)

    for o in kept:
        if o.name == "Object_4":
            mod = o.modifiers.new("Dec", "DECIMATE")
            mod.ratio = 0.16
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)

    all_pts = [Vector(v.co) for o in kept for v in o.data.vertices]
    mnx, mxx = min(v.x for v in all_pts), max(v.x for v in all_pts)
    mny, mxy = min(v.y for v in all_pts), max(v.y for v in all_pts)
    mnz, mxz = min(v.z for v in all_pts), max(v.z for v in all_pts)
    raw_w = mxx - mnx

    # Slightly larger balanced Wayfarer proportions (0.158m wide, 0.90x lens height) while keeping brows visible above rim!
    target_width = 0.158
    sc = target_width / raw_w
    z_sc = sc * 0.90
    cx_raw = (mnx + mxx) * 0.5
    rim_y_raw = mny + (mxy - mny) * 0.03
    rim_z_raw = mnz + (mxz - mnz) * 0.48

    mat_frame = make_solid_material("RayBanFrame", (18, 18, 22), roughness=0.58, metallic=0.04, specular=0.18)
    mat_lens = make_solid_material("RayBanLenses", (30, 42, 38), roughness=0.16, metallic=0.15, specular=0.45)
    mat_rivet = make_solid_material("RayBanRivets", (218, 224, 230), roughness=0.22, metallic=0.88, specular=0.6)

    tilt_x = math.radians(3.5)
    # Rest bridge flush ~5.5mm in front of actual nose_bridge vertex and ~5mm below eye line so eyebrows peek above!
    target_front = Vector((0.0, bridge_v.co.y - 0.0055, eye_z - 0.005))

    frame_obj = [o for o in kept if o.name == "Object_4"][0]
    lens_obj = [o for o in kept if o.name == "Object_5"][0]

    # Pre-sample skull clearance along temple length (y_world = target_front.y + y_loc)
    sk_y_samples = [
        (0.018, 0.0),
        (0.065, max(0.0, skull_half_w(target_front.y + 0.065) - 0.070)),
        (0.115, max(0.0, skull_half_w(target_front.y + 0.115) - 0.062)),
        (0.165, max(0.0, skull_half_w(target_front.y + 0.165) - 0.044)),
    ]

    def interp_extra_x(yl):
        if yl <= sk_y_samples[0][0]:
            return 0.0
        for i in range(len(sk_y_samples) - 1):
            y0, e0 = sk_y_samples[i]
            y1, e1 = sk_y_samples[i + 1]
            if yl <= y1:
                t = smoothstep(y0, y1, yl)
                return e0 * (1.0 - t) + e1 * t
        return sk_y_samples[-1][1]

    for o in kept:
        for v in o.data.vertices:
            x_loc = (v.co.x - cx_raw) * sc
            y_loc = (v.co.y - rim_y_raw) * sc
            z_loc = (v.co.z - rim_z_raw) * z_sc

            if o is frame_obj and y_loc > 0.018:
                # Slim vertical temple height slightly so arms stay tucked, never poking above front corners
                z_loc *= 0.84
                x_loc += (1.0 if x_loc >= 0.0 else -1.0) * interp_extra_x(y_loc)
                # Stay level onto ear top (+2mm max) and dip gently behind ear
                z_loc += 0.002 * smoothstep(0.03, 0.11, y_loc) - 0.004 * smoothstep(0.135, 0.185, y_loc)

            v.co.x = x_loc
            v.co.y = y_loc
            v.co.z = z_loc
        o.data.update()
        o.rotation_mode = "XYZ"
        o.rotation_euler = (tilt_x, 0.0, 0.0)
        o.location = target_front
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    frame_obj.name = "RayBanFrame"
    lens_obj.name = "RayBanLenses"

    # Build 2 crisp Wayfarer corner silver pins on front upper outer corners
    pin_objs = []
    for sign in (-1.0, 1.0):
        corner_candidates = [
            v.co for v in frame_obj.data.vertices
            if v.co.x * sign > 0.056 and v.co.z > target_front.z + 0.005 and v.co.y < target_front.y + 0.008
        ]
        if corner_candidates:
            top_z = max(c.z for c in corner_candidates)
            front_y = min(c.y for c in corner_candidates if c.z > top_z - 0.007)
            outer_x = max(abs(c.x) for c in corner_candidates if c.z > top_z - 0.007) * sign
            pin_loc = (outer_x * 0.92, front_y - 0.0003, top_z - 0.0048)
        else:
            pin_loc = (0.064 * sign, target_front.y - 0.002, target_front.z + 0.012)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=12, ring_count=6, radius=1.0, location=pin_loc,
            rotation=(tilt_x, 0.0, math.radians(-12.0 * sign)),
        )
        pin = bpy.context.active_object
        pin.scale = (0.0034, 0.0010, 0.0011)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        pin_objs.append(pin)

    bpy.ops.object.select_all(action="DESELECT")
    for po in pin_objs:
        po.select_set(True)
    bpy.context.view_layer.objects.active = pin_objs[0]
    bpy.ops.object.join()
    rivets_obj = bpy.context.view_layer.objects.active
    rivets_obj.name = "RayBanRivets"

    for obj, mat in [(frame_obj, mat_frame), (lens_obj, mat_lens), (rivets_obj, mat_rivet)]:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.shade_smooth()

    # Silver hoop earring dynamically placed on left ear lobe
    bpy.ops.mesh.primitive_torus_add(
        major_segments=16, minor_segments=8,
        major_radius=0.0072, minor_radius=0.0014,
        location=ear_lobe,
        rotation=(0.0, math.radians(82.0), math.radians(10.0)),
    )
    earring = bpy.context.active_object
    earring.name = "SilverEarring"
    earring.data.materials.clear()
    earring.data.materials.append(mat_rivet)
    bpy.ops.object.shade_smooth()

    accessories = [frame_obj, lens_obj, rivets_obj, earring]
    for acc in accessories:
        vg = acc.vertex_groups.new(name="Head")
        vg.add(list(range(len(acc.data.vertices))), 1.0, "REPLACE")
        acc.parent = arm_obj
        mod = acc.modifiers.new("Armature", "ARMATURE")
        mod.object = arm_obj
        tris = sum(max(1, len(p.vertices) - 2) for p in acc.data.polygons)
        print(f"[accessory] {acc.name}: {tris} tris bound to Head")

    return accessories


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
    if z < 0.72:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if x > 0.012 and bname in R_LIMBS:
        return False
    if x < -0.012 and bname in L_LIMBS:
        return False
    if z < 0.82 and abs(x) <= 0.012:
        return bname in ({"Thigh_L", "Shin_L"} if x >= 0.0 else {"Thigh_R", "Shin_R"})
    if z < 1.25 and abs(x) < 0.215 and bname in ARM_BONES:
        return False
    if 1.25 <= z < 1.35 and abs(x) < 0.175 and bname in ARM_BONES:
        return False
    if 0.72 <= z < 1.30 and abs(x) > 0.235 and bname in TORSO_LEG_HEAD:
        return False
    return True


def clean_and_hygiene_weights(mesh_obj: bpy.types.Object):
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
            (1.26 <= z <= 1.48 and 0.15 <= abs(x) <= 0.25)
            or (0.35 <= z <= 0.56)
            or (0.78 <= z <= 0.98)
        )

    for _ in range(2):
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


def reset_pose(arm_obj: bpy.types.Object):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)


def render_verifications(arm_obj, accessories, real_photo_path, preview_out, face_compare_out, glasses_fit_out):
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

    mid = Vector((0.0, 0.0, 0.92))
    add_area_light("KeyLight", Vector((1.5, -2.8, 2.3)), mid, energy=185.0, size=2.2)
    add_area_light("FillLight", Vector((-2.0, -2.0, 1.5)), mid, energy=105.0, size=2.6)
    add_area_light("BackKeyLight", Vector((0.0, 2.8, 2.0)), mid, energy=190.0, size=2.4)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 55.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def pose_idle():
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones
        pose_bone_char_space(pb["UpperArm_L"], rx=-0.04, ry=0.22, rz=0.04)
        pose_bone_char_space(pb["Forearm_L"], rx=-0.20, ry=0.05, rz=0.04)
        pose_bone_char_space(pb["UpperArm_R"], rx=0.04, ry=-0.22, rz=-0.04)
        pose_bone_char_space(pb["Forearm_R"], rx=-0.20, ry=-0.05, rz=-0.04)

    def pose_walk():
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones
        pose_bone_char_space(pb["Thigh_L"], rx=-0.42, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Shin_L"], rx=0.16, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Thigh_R"], rx=0.38, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Shin_R"], rx=0.48, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["UpperArm_L"], rx=0.35, ry=0.22, rz=0.0)
        pose_bone_char_space(pb["Forearm_L"], rx=-0.35, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["UpperArm_R"], rx=-0.35, ry=-0.22, rz=0.0)
        pose_bone_char_space(pb["Forearm_R"], rx=-0.45, ry=0.0, rz=0.0)
        pose_bone_char_space(pb["Head"], rx=0.02, ry=0.0, rz=-0.18)

    scratch_dir = os.path.join(os.path.dirname(preview_out), "nolabel_preview_frames")
    os.makedirs(scratch_dir, exist_ok=True)

    # 1. Main 5-panel sheet (WITH Ray-Bans)
    panels = [
        ("FRONT IDLE", pose_idle, Vector((0.0, -3.15, 0.94)), Vector((0.0, 0.0, 0.90))),
        ("BACK COLLAGE", pose_idle, Vector((0.0, 2.85, 1.05)), Vector((0.0, 0.0, 1.02))),
        ("FACE FRONT", pose_idle, Vector((0.0, -0.95, 1.66)), Vector((0.0, 0.0, 1.65))),
        ("FACE 3/4", pose_idle, Vector((0.50, -0.82, 1.68)), Vector((0.0, 0.0, 1.64))),
        ("WALK + HEAD TURN", pose_walk, Vector((1.85, -2.35, 1.15)), Vector((0.0, 0.0, 1.00))),
    ]
    frame_paths = []
    for idx, (label, pose_fn, cam_loc, target) in enumerate(panels):
        pose_fn()
        cam_obj.location = cam_loc
        point_camera_at(cam_obj, target)
        fpath = os.path.join(scratch_dir, f"panel_{idx}.png")
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        frame_paths.append((label, fpath))

    # 2. Face Compare renders (NO Ray-Bans front & 3/4 + WITH Ray-Bans 3/4 opposite side)
    glasses_objs = [a for a in accessories if "RayBan" in a.name]
    for g in glasses_objs:
        g.hide_render = True
    pose_idle()
    cam_obj.location = Vector((0.0, -0.82, 1.67))
    point_camera_at(cam_obj, Vector((0.0, -0.02, 1.65)))
    no_glasses_front = os.path.join(scratch_dir, "cmp_no_glasses_front.png")
    scene.render.filepath = no_glasses_front
    bpy.ops.render.render(write_still=True)

    cam_obj.location = Vector((-0.46, -0.74, 1.68))
    point_camera_at(cam_obj, Vector((0.0, -0.02, 1.64)))
    no_glasses_34 = os.path.join(scratch_dir, "cmp_no_glasses_34.png")
    scene.render.filepath = no_glasses_34
    bpy.ops.render.render(write_still=True)

    for g in glasses_objs:
        g.hide_render = False
    cam_obj.location = Vector((-0.46, -0.74, 1.68))
    point_camera_at(cam_obj, Vector((0.0, -0.02, 1.64)))
    glasses_left_34 = os.path.join(scratch_dir, "cmp_glasses_left_34.png")
    scene.render.filepath = glasses_left_34
    bpy.ops.render.render(write_still=True)

    # Stitch preview sheet & face comparison sheet
    os.makedirs(os.path.dirname(preview_out), exist_ok=True)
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
    draw.rectangle([x0 + 10, 10, x0 + 230, 38], fill=(16, 18, 24))
    draw.text((x0 + 18, 17), lbl, fill=(235, 242, 250))
    if i > 0:
        draw.line([(x0, 0), (x0, h)], fill=(70, 78, 92), width=2)
sheet.save(out_path)
"""
    import json
    subprocess.run(["python3", "-c", stitch_code, json.dumps(frame_paths), preview_out], check=True)

    # Crop real photo proportionally to match 3:4 face frame for direct side-by-side comparison
    real_crop_path = os.path.join(scratch_dir, "cmp_real_photo.png")
    subprocess.run([
        "python3", "-c",
        "import sys; from PIL import Image; "
        "im=Image.open(sys.argv[1]).convert('RGB'); "
        "w,h=im.size; "
        "cw=int(w*0.76); ch=int(cw*4/3); "
        "x0=max(0,(w-cw)//2); y0=max(0,int(h*0.12)); "
        "im=im.crop((x0,y0,min(w,x0+cw),min(h,y0+ch))).resize((480,640),Image.Resampling.LANCZOS); "
        "im.save(sys.argv[2])",
        real_photo_path, real_crop_path,
    ], check=True)

    cmp_pairs = [
        ("REAL PHOTO", real_crop_path),
        ("3D NO GLASSES FRONT", no_glasses_front),
        ("3D NO GLASSES 3/4", no_glasses_34),
        ("3D RAY-BAN FRONT", frame_paths[2][1]),
        ("3D RAY-BAN 3/4 (L)", glasses_left_34),
        ("3D RAY-BAN 3/4 (R)", frame_paths[3][1]),
    ]
    subprocess.run(["python3", "-c", stitch_code, json.dumps(cmp_pairs), face_compare_out], check=True)

    # 3. Dedicated 6-angle glasses fit verification (Front, 3/4 L, 3/4 R, Side L, Side R, Top-Down)
    fit_angles = [
        ("FRONT", Vector((0.0, -0.78, 1.67)), Vector((0.0, -0.04, 1.65))),
        ("3/4 LEFT", Vector((-0.44, -0.68, 1.69)), Vector((0.0, -0.04, 1.65))),
        ("3/4 RIGHT", Vector((0.44, -0.68, 1.69)), Vector((0.0, -0.04, 1.65))),
        ("SIDE LEFT (+X)", Vector((0.76, -0.02, 1.68)), Vector((0.0, -0.02, 1.66))),
        ("SIDE RIGHT (-X)", Vector((-0.76, -0.02, 1.68)), Vector((0.0, -0.02, 1.66))),
        ("TOP-DOWN (+Z)", Vector((0.0, -0.04, 2.38)), Vector((0.0, -0.03, 1.67))),
    ]
    pose_idle()
    fit_pairs = []
    for idx, (lbl, loc, tgt) in enumerate(fit_angles):
        cam_obj.location = loc
        point_camera_at(cam_obj, tgt)
        fpath = os.path.join(scratch_dir, f"fit_{idx}.png")
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        fit_pairs.append((lbl, fpath))
    subprocess.run(["python3", "-c", stitch_code, json.dumps(fit_pairs), glasses_fit_out], check=True)
    print(f"[nolabel] Verification sheets -> {preview_out}, {face_compare_out}, {glasses_fit_out}")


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

    zs = [v.co.z for v in mesh_obj.data.vertices]
    sc = 1.80 / max(max(zs) - min(zs), 1e-5)
    mesh_obj.scale = (sc, sc, sc)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    xs = [v.co.x for v in mesh_obj.data.vertices]
    ys = [v.co.y for v in mesh_obj.data.vertices]
    zs = [v.co.z for v in mesh_obj.data.vertices]
    mesh_obj.location = (-(min(xs) + max(xs)) * 0.5, -(min(ys) + max(ys)) * 0.5, -min(zs))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh_obj.name = "NoLabelMesh"
    if mesh_obj.data:
        mesh_obj.data.name = "NoLabelMesh"

    reshape_head_proportions(mesh_obj)

    baked_jpg = os.path.join(os.path.dirname(args.preview), "nolabel_baked_albedo.jpg")
    build_and_bake_texture(
        mesh_obj, args.front_shirt, args.back_shirt, args.face_rgba, args.scalp_buzz, baked_jpg
    )

    arm_obj = build_armature()
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    clean_and_hygiene_weights(mesh_obj)

    accessories = build_sunglasses_and_earring(args.sunglasses, arm_obj, mesh_obj)

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    for acc in accessories:
        acc.select_set(True)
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
    print(f"[nolabel] Exported GLB -> {args.output}")

    render_verifications(arm_obj, accessories, args.real_photo, args.preview, args.face_compare, args.glasses_fit)


if __name__ == "__main__":
    main()
