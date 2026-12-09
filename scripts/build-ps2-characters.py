import math
import os
import bpy
import bmesh
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PREP_DIR = "/Users/geremia/.gemini/antigravity/brain/86084835-0b77-4ff5-abdc-8ae9326d440f/scratch/etv_char_prep"
OUT_MODELS = os.path.join(ROOT, "game", "public", "assets", "models")
os.makedirs(OUT_MODELS, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_image_mat(name: str, img_path: str, roughness: float = 0.85, metallic: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(img_path, check_existing=True)
    img.pack()
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def make_solid_mat(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.85, metallic: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def gaussian(x: float, center: float, width: float) -> float:
    d = (x - center) / max(1e-5, width)
    return math.exp(-d * d)


def create_mesh_obj(name: str, bm: bmesh.types.BMesh, location: tuple[float, float, float], mat):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    if mat is not None:
        obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def assign_smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_cylinder_with_uvs(
    bm: bmesh.types.BMesh,
    rings: list[tuple[float, float, float, float]],  # (z, rx, ry, y_offset)
    segs: int = 12,
    cap_bottom: bool = True,
    cap_top: bool = True,
    u_offset: float = 0.5,
):
    """Creates a sculpted open/capped tube centered in XY with clean frontal UV at u=0.5 (facing -Y)."""
    uv_layer = bm.loops.layers.uv.verify()
    ring_verts: list[list[bmesh.types.BMVert]] = []
    z_min = rings[0][0]
    z_max = rings[-1][0]
    z_span = max(1e-5, z_max - z_min)

    for z, rx, ry, y_off in rings:
        row = []
        for s in range(segs):
            # theta=0 faces -Y (front in glTF +Z)
            theta = (s / segs) * 2.0 * math.pi
            x = rx * math.sin(theta)
            y = y_off - ry * math.cos(theta)
            row.append(bm.verts.new((x, y, z)))
        ring_verts.append(row)

    for r_idx in range(len(ring_verts) - 1):
        r0 = ring_verts[r_idx]
        r1 = ring_verts[r_idx + 1]
        v0 = (rings[r_idx][0] - z_min) / z_span
        v1 = (rings[r_idx + 1][0] - z_min) / z_span

        for s in range(segs):
            s_next = (s + 1) % segs
            u0 = u_offset + (s / segs)
            u1 = u_offset + ((s + 1) / segs)
            # Wrap cleanly into [0, 1] range per face loop
            if u0 >= 1.0 and u1 > 1.0:
                u0 -= 1.0
                u1 -= 1.0
            try:
                f = bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))
                uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass

    if cap_bottom:
        try:
            f = bm.faces.new(list(reversed(ring_verts[0])))
            for loop in f.loops:
                loop[uv_layer].uv = (0.05, 0.02)
        except ValueError:
            pass
    if cap_top:
        try:
            f = bm.faces.new(ring_verts[-1])
            for loop in f.loops:
                loop[uv_layer].uv = (0.05, 0.98)
        except ValueError:
            pass


def build_sculpted_head(
    name: str,
    head_mat,
    skin_mat,
    silver_mat,
    dark_mat,
    location=(0.0, 0.0, 1.48),
    has_earring: bool = False,
    has_glasses: bool = False,
):
    """
    Sculpted PS2 anatomical head+neck facing -Y in Blender (+Z in glTF):
    - v = (z + 0.02) / 0.36 matches prepare-char-textures.py landmarks 1:1:
      crown=0.96, brow=0.62, eyes=0.56, nose_tip=0.44, mouth=0.30, chin=0.16
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    segs = 22
    v_levels = [0.00, 0.08, 0.14, 0.18, 0.24, 0.30, 0.37, 0.44, 0.50, 0.56, 0.62, 0.70, 0.79, 0.87, 0.93, 0.975, 1.00]
    z_base = -0.02
    z_height = 0.345

    rings: list[list[bmesh.types.BMVert]] = []
    for vn in v_levels:
        z = z_base + vn * z_height
        row: list[bmesh.types.BMVert] = []

        # Base head oval silhouette per height
        if vn <= 0.14:
            # Neck
            rx = 0.058 + 0.006 * (1.0 - vn / 0.14)
            ry = 0.060
            y_shift = 0.014
        elif vn <= 0.35:
            # Jaw & lower face widening up toward cheekbones
            t = (vn - 0.14) / 0.21
            rx = 0.066 + 0.027 * math.sin(t * math.pi * 0.5)
            ry = 0.082 + 0.024 * t
            y_shift = 0.004 * (1.0 - t)
        elif vn <= 0.74:
            # Mid-face / temples / skull sides
            t = (vn - 0.35) / 0.39
            rx = 0.094 + 0.005 * math.sin(t * math.pi)
            ry = 0.106 + 0.006 * math.sin(t * math.pi)
            y_shift = 0.0
        else:
            # Cranium dome tapering smoothly to rounded apex (avoid cone tip)
            t = (vn - 0.74) / 0.26
            ang = t * math.pi * 0.5
            rx = 0.093 * math.cos(ang)
            ry = 0.105 * math.cos(ang)
            y_shift = 0.006 * t
            z = z_base + (0.74 + 0.22 * math.sin(ang)) * z_height

        for s in range(segs):
            # theta = 0 faces -Y (front), +pi/2 = +X (right side), -pi/2 = -X (left side)
            theta = ((s / segs) - 0.5) * 2.0 * math.pi  # [-pi .. +pi), center at s = segs//2 -> theta=0
            x = rx * math.sin(theta)
            y = y_shift - ry * math.cos(theta)

            # Anatomical face sculpting on frontal hemisphere (|theta| < pi/2)
            if abs(theta) < math.pi * 0.52 and vn > 0.14:
                # 1. Jaw & chin protrusion
                chin_bump = 0.014 * gaussian(vn, 0.20, 0.06) * gaussian(theta, 0.0, 0.34)
                # 2. Mouth/lip mound
                mouth_bump = 0.011 * gaussian(vn, 0.30, 0.045) * gaussian(theta, 0.0, 0.30)
                # 3. Cheekbone fullness
                cheek_bump = 0.008 * gaussian(vn, 0.45, 0.08) * (
                    gaussian(theta, -0.80, 0.26) + gaussian(theta, 0.80, 0.26)
                )
                # 4. Recessed eye sockets
                eye_recess = -0.013 * gaussian(vn, 0.55, 0.042) * (
                    gaussian(theta, -0.52, 0.20) + gaussian(theta, 0.52, 0.20)
                )
                # 5. Brow ridge
                brow_bump = 0.009 * gaussian(vn, 0.625, 0.036) * gaussian(theta, 0.0, 0.55)
                # 6. Projecting 3D nose bridge + tip (peaking at v=0.44)
                nose_profile = gaussian(vn, 0.45, 0.055) + 0.65 * gaussian(vn, 0.53, 0.055)
                nose_bump = 0.028 * nose_profile * gaussian(theta, 0.0, 0.15)

                forward_push = chin_bump + mouth_bump + cheek_bump + eye_recess + brow_bump + nose_bump
                # Push outward toward front (-Y)
                y -= forward_push

            row.append(bm.verts.new((x, y, z)))
        rings.append(row)

    # Connect rings with cylindrical UVs (theta=0 -> u=0.5, back seam wrapped cleanly)
    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        v0 = clamp(v_levels[r_idx], 0.005, 0.995)
        v1 = clamp(v_levels[r_idx + 1], 0.005, 0.995)

        for s in range(segs):
            s_next = (s + 1) % segs
            u0 = s / segs
            u1 = (s + 1) / segs
            try:
                f = bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass

    # Cap apex smoothly
    try:
        top_center = bm.verts.new((0.0, 0.006, z_base + 0.965 * z_height))
        top_ring = rings[-2]
        for s in range(segs):
            s_next = (s + 1) % segs
            f = bm.faces.new((top_ring[s], top_ring[s_next], top_center))
            u0 = s / segs
            u1 = (s + 1) / segs
            for loop, uv in zip(f.loops, [(u0, 0.97), (u1, 0.97), (0.5, 0.995)]):
                loop[uv_layer].uv = uv
    except ValueError:
        pass

    head_obj = create_mesh_obj(name, bm, location, head_mat)
    assign_smooth(head_obj)

    # Modeled 3D Ears attached cleanly on left (-X) and right (+X)
    for side in (-1.0, 1.0):
        ebm = bmesh.new()
        bmesh.ops.create_icosphere(ebm, subdivisions=1, radius=0.024)
        for v in ebm.verts:
            v.co.x *= 0.48
            v.co.y *= 0.72
            v.co.z *= 1.38
        ear_obj = create_mesh_obj(f"{name}_Ear_{'L' if side < 0 else 'R'}", ebm, (side * 0.094, 0.015, 0.165), skin_mat)
        ear_obj.parent = head_obj
        assign_smooth(ear_obj)

    # No Label: small silver hoop earring on his right ear (viewer's left side -X)
    if has_earring:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.013,
            minor_radius=0.0025,
            major_segments=12,
            minor_segments=6,
            location=(0, 0, 0),
        )
        ring = bpy.context.active_object
        ring.name = f"{name}_Earring"
        ring.location = (-0.100, 0.014, 0.128)
        ring.rotation_euler = (0.0, math.pi * 0.5, 0.0)
        ring.data.materials.append(silver_mat)
        ring.parent = head_obj

    # sickMatteo: subtle 3D dark eyeglass temple arms from frame sides back to ears
    if has_glasses:
        for side in (-1.0, 1.0):
            gbm = bmesh.new()
            bmesh.ops.create_cube(gbm, size=1.0)
            for v in gbm.verts:
                v.co.x *= 0.007
                v.co.y *= 0.075
                v.co.z *= 0.007
            arm = create_mesh_obj(f"{name}_GlassArm_{side}", gbm, (side * 0.090, -0.024, 0.184), dark_mat)
            arm.parent = head_obj

    return head_obj


def build_torso(
    name: str,
    body_mat,
    skirt_mat,
    dark_mat,
    pad_mat,
    is_matteo: bool,
):
    bm = bmesh.new()
    if is_matteo:
        rings = [
            (-0.35, 0.175, 0.115, 0.0),
            (-0.22, 0.165, 0.110, 0.0),
            (-0.04, 0.172, 0.115, 0.0),
            (0.14, 0.195, 0.126, -0.006),
            (0.28, 0.215, 0.128, -0.004),
            (0.38, 0.190, 0.112, 0.0),
        ]
    else:
        rings = [
            (-0.35, 0.182, 0.120, 0.0),
            (-0.20, 0.172, 0.114, 0.0),
            (-0.02, 0.184, 0.122, 0.0),
            (0.16, 0.208, 0.132, -0.006),
            (0.30, 0.228, 0.134, -0.004),
            (0.38, 0.195, 0.115, 0.0),
        ]
    add_cylinder_with_uvs(bm, rings, segs=14, cap_bottom=True, cap_top=True, u_offset=0.5)
    torso_obj = create_mesh_obj(name, bm, (0.0, 0.0, 1.09), body_mat)
    assign_smooth(torso_obj)

    if is_matteo:
        # Wide pleated dark-navy hakama long skirt-trousers from waist down to ankle!
        sbm = bmesh.new()
        uv_layer = sbm.loops.layers.uv.verify()
        segs = 20
        s_rings = [
            (-0.98, 0.305, 0.205),  # Ankle hem
            (-0.76, 0.278, 0.188),
            (-0.54, 0.246, 0.166),
            (-0.34, 0.208, 0.138),  # Waistband overlap
        ]
        rv = []
        for zr, rx, ry in s_rings:
            row = []
            for s in range(segs):
                theta = (s / segs) * 2.0 * math.pi
                # Crisp alternating vertical pleat depth
                pleat = 1.0 + (0.045 if s % 2 == 0 else -0.035)
                x = rx * pleat * math.sin(theta)
                y = -ry * pleat * math.cos(theta)
                row.append(sbm.verts.new((x, y, zr)))
            rv.append(row)
        for ri in range(len(rv) - 1):
            r0, r1 = rv[ri], rv[ri + 1]
            v0 = ri / (len(rv) - 1)
            v1 = (ri + 1) / (len(rv) - 1)
            for s in range(segs):
                sn = (s + 1) % segs
                u0 = s / segs
                u1 = (s + 1) / segs
                f = sbm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
        skirt_obj = create_mesh_obj(f"{name}_Hakama", sbm, (0.0, 0.0, 0.0), skirt_mat)
        skirt_obj.parent = torso_obj
        assign_smooth(skirt_obj)
    else:
        # No Label studio headphones resting around his collar!
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.105,
            minor_radius=0.015,
            major_segments=16,
            minor_segments=6,
            location=(0, 0, 0),
        )
        hb = bpy.context.active_object
        hb.name = f"{name}_Headband"
        hb.location = (0.0, -0.015, 0.37)
        hb.rotation_euler = (0.35, 0.0, 0.0)
        hb.data.materials.append(dark_mat)
        hb.parent = torso_obj

        for side in (-1.0, 1.0):
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.042, depth=0.032)
            cup = bpy.context.active_object
            cup.name = f"{name}_EarCup_{side}"
            cup.location = (side * 0.088, -0.072, 0.32)
            cup.rotation_euler = (0.2, math.pi * 0.42 * side, 0.0)
            cup.data.materials.append(pad_mat)
            cup.parent = torso_obj

    return torso_obj


def build_arm(name: str, side: float, arm_mat, skin_mat):
    """Pivots at shoulder (z_local = 0 down to fist z_local = -0.62)."""
    bm = bmesh.new()
    rings = [
        (-0.54, 0.044, 0.046, 0.0),  # Wrist
        (-0.31, 0.052, 0.054, 0.0),  # Forearm
        (-0.26, 0.056, 0.058, 0.0),  # Elbow
        (-0.08, 0.064, 0.066, 0.0),  # Upper bicep
        (0.01, 0.058, 0.058, 0.0),   # Shoulder slope
        (0.04, 0.036, 0.038, 0.0),   # Rounded deltoid cap
    ]
    add_cylinder_with_uvs(bm, rings, segs=10, cap_bottom=True, cap_top=True, u_offset=0.5)
    arm_obj = create_mesh_obj(name, bm, (side * 0.242, 0.0, 1.38), arm_mat)
    assign_smooth(arm_obj)

    hbm = bmesh.new()
    bmesh.ops.create_icosphere(hbm, subdivisions=1, radius=0.052)
    for v in hbm.verts:
        v.co.x *= 0.85
        v.co.y *= 0.95
        v.co.z *= 1.25
    hand_obj = create_mesh_obj(f"{name}_Hand", hbm, (0.0, -0.008, -0.59), skin_mat)
    hand_obj.parent = arm_obj
    assign_smooth(hand_obj)
    return arm_obj


def build_leg(name: str, side: float, pants_mat, shoe_mat, is_matteo: bool):
    """Pivots at hip (z_local = 0 down to sole z_local = -0.75)."""
    bm = bmesh.new()
    r_top = 0.065 if is_matteo else 0.095
    r_bot = 0.052 if is_matteo else 0.072
    rings = [
        (-0.66, r_bot, r_bot, 0.0),
        (-0.36, r_bot * 1.12, r_bot * 1.12, 0.0),
        (0.00, r_top, r_top, 0.0),
    ]
    add_cylinder_with_uvs(bm, rings, segs=10, cap_bottom=True, cap_top=True, u_offset=0.5)
    leg_obj = create_mesh_obj(name, bm, (side * 0.115, 0.0, 0.75), pants_mat)
    assign_smooth(leg_obj)

    # Sculpted leather boot / sneaker pointing forward (-Y Blender = +Z glTF)
    sbm = bmesh.new()
    bmesh.ops.create_cube(sbm, size=1.0)
    for v in sbm.verts:
        v.co.x *= 0.115
        v.co.y *= 0.225
        v.co.z *= 0.095
        if v.co.y < 0 and v.co.z > 0:
            v.co.z *= 0.68  # Taper toe box downward cleanly
            v.co.x *= 0.86
    shoe_obj = create_mesh_obj(f"{name}_Shoe", sbm, (0.0, -0.038, -0.70), shoe_mat)
    shoe_obj.parent = leg_obj
    return leg_obj


def export_character(filename: str):
    out_path = os.path.join(OUT_MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported {out_path}")


def build_nolabel():
    clear_scene()
    head_mat = make_image_mat("NL_Head", os.path.join(PREP_DIR, "nolabel_head.png"), roughness=0.78)
    body_mat = make_image_mat("NL_Body", os.path.join(PREP_DIR, "nolabel_body.png"), roughness=0.90)
    knit_mat = make_solid_mat("NL_Sleeve", (0.018, 0.026, 0.046, 1.0), roughness=0.92)
    skin_mat = make_solid_mat("NL_Skin", (0.72, 0.54, 0.44, 1.0), roughness=0.80)
    pants_mat = make_solid_mat("NL_Pants", (0.045, 0.052, 0.072, 1.0), roughness=0.88)
    shoe_mat = make_solid_mat("NL_Shoe", (0.05, 0.05, 0.06, 1.0), roughness=0.75)
    silver_mat = make_solid_mat("NL_Silver", (0.82, 0.86, 0.90, 1.0), roughness=0.25, metallic=0.85)
    dark_mat = make_solid_mat("NL_Dark", (0.07, 0.075, 0.09, 1.0), roughness=0.65)
    pad_mat = make_solid_mat("NL_Pad", (0.16, 0.18, 0.21, 1.0), roughness=0.85)

    build_sculpted_head("Head", head_mat, skin_mat, silver_mat, dark_mat, has_earring=True, has_glasses=False)
    build_torso("Torso", body_mat, None, dark_mat, pad_mat, is_matteo=False)
    build_arm("LeftArm", -1.0, knit_mat, skin_mat)
    build_arm("RightArm", 1.0, knit_mat, skin_mat)
    build_leg("LeftLeg", -1.0, pants_mat, shoe_mat, is_matteo=False)
    build_leg("RightLeg", 1.0, pants_mat, shoe_mat, is_matteo=False)

    export_character("nolabel.glb")


def build_matteo():
    clear_scene()
    head_mat = make_image_mat("SM_Head", os.path.join(PREP_DIR, "matteo_head.png"), roughness=0.78)
    body_mat = make_image_mat("SM_Body", os.path.join(PREP_DIR, "matteo_body.png"), roughness=0.85)
    sleeve_mat = make_image_mat("SM_Sleeve", os.path.join(PREP_DIR, "matteo_sleeve.png"), roughness=0.88)
    skirt_mat = make_image_mat("SM_Skirt", os.path.join(PREP_DIR, "matteo_skirt.png"), roughness=0.90)
    skin_mat = make_solid_mat("SM_Skin", (0.71, 0.53, 0.44, 1.0), roughness=0.80)
    pants_mat = make_solid_mat("SM_Pants", (0.05, 0.06, 0.10, 1.0), roughness=0.90)
    shoe_mat = make_solid_mat("SM_Boot", (0.04, 0.04, 0.045, 1.0), roughness=0.55)
    silver_mat = make_solid_mat("SM_Silver", (0.82, 0.86, 0.90, 1.0), roughness=0.25, metallic=0.85)
    dark_mat = make_solid_mat("SM_Dark", (0.06, 0.05, 0.05, 1.0), roughness=0.50)

    build_sculpted_head("Head", head_mat, skin_mat, silver_mat, dark_mat, has_earring=False, has_glasses=True)
    build_torso("Torso", body_mat, skirt_mat, dark_mat, dark_mat, is_matteo=True)
    build_arm("LeftArm", -1.0, sleeve_mat, skin_mat)
    build_arm("RightArm", 1.0, sleeve_mat, skin_mat)
    build_leg("LeftLeg", -1.0, pants_mat, shoe_mat, is_matteo=True)
    build_leg("RightLeg", 1.0, pants_mat, shoe_mat, is_matteo=True)

    export_character("matteo.glb")


if __name__ == "__main__":
    build_nolabel()
    build_matteo()
