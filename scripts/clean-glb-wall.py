import argparse
import collections
import math
import os
import subprocess
import sys

import bmesh
import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Remove backdrop wall from Hunyuan3D GLB and render preview.")
    parser.add_argument("--input", required=True, help="Input GLB file path")
    parser.add_argument("--output", required=True, help="Output cleaned GLB file path")
    parser.add_argument("--preview", required=True, help="Output 4-panel preview PNG path")
    parser.add_argument("--target-height", type=float, default=1.80, help="Target character height in meters")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def point_camera_at(cam_obj, target: Vector):
    direction = target - cam_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()


def clean_wall_and_normalize(mesh_obj, target_height: float):
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)

    # Merge coincident UV-split vertices while preserving loop UVs
    before_verts = len(bm.verts)
    before_faces = len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    print(f"[clean] Imported: {before_verts} verts, {before_faces} faces -> merged: {len(bm.verts)} verts, {len(bm.faces)} faces")

    # Auto-detect wall bounds from pure wall vertices above head (z > 0.55)
    pure_wall_verts = [v for v in bm.verts if v.co.z > 0.55]
    if not pure_wall_verts:
        raise RuntimeError("Could not find pure wall vertices with z > 0.55")

    wall_y_min = min(v.co.y for v in pure_wall_verts)
    wall_y_max = max(v.co.y for v in pure_wall_verts)
    wall_x_min = min(v.co.x for v in pure_wall_verts)
    wall_x_max = max(v.co.x for v in pure_wall_verts)
    print(
        f"[clean] Auto-detected wall bounds: Y=[{wall_y_min:.4f}, {wall_y_max:.4f}], "
        f"X=[{wall_x_min:.4f}, {wall_x_max:.4f}] ({len(pure_wall_verts)} verts)"
    )

    # Two-seed BFS flood-fill to isolate the wall
    wall_faces = set()
    queue = collections.deque()

    y_seed_lo = wall_y_min - 0.0030
    y_seed_hi = wall_y_max + 0.0030
    y_bfs_lo = wall_y_min - 0.0050
    y_bfs_hi = wall_y_max + 0.0050

    for f in bm.faces:
        center = f.calc_center_median()
        seed1 = center.z > 0.44
        seed2 = (
            center.z > -0.46
            and abs(f.normal.y) > 0.85
            and all(y_seed_lo <= v.co.y <= y_seed_hi for v in f.verts)
        )
        if seed1 or seed2:
            wall_faces.add(f)
            queue.append(f)

    print(f"[clean] Initial BFS seed faces: {len(wall_faces)}")

    while queue:
        f = queue.popleft()
        for e in f.edges:
            for nf in e.link_faces:
                if nf in wall_faces:
                    continue
                if not all(y_bfs_lo <= v.co.y <= y_bfs_hi for v in nf.verts):
                    continue
                nc = nf.calc_center_median()
                if (
                    abs(nf.normal.y) > 0.65
                    or nc.z > 0.43
                    or nc.x < wall_x_min + 0.020
                    or nc.x > wall_x_max - 0.020
                ):
                    wall_faces.add(nf)
                    queue.append(nf)

    print(f"[clean] BFS expanded wall faces to delete: {len(wall_faces)}")
    bmesh.ops.delete(bm, geom=list(wall_faces), context="FACES")

    # Remove loose edges and verts after face deletion
    loose_edges = [e for e in bm.edges if not e.link_faces]
    if loose_edges:
        bmesh.ops.delete(bm, geom=loose_edges, context="EDGES")
    loose_verts = [v for v in bm.verts if not v.link_faces]
    if loose_verts:
        bmesh.ops.delete(bm, geom=loose_verts, context="VERTS")

    # Delete disconnected floating islands (keep only largest face component)
    bm.faces.ensure_lookup_table()
    visited = set()
    components = []
    for f in bm.faces:
        if f in visited:
            continue
        comp = []
        q = collections.deque([f])
        visited.add(f)
        while q:
            cf = q.popleft()
            comp.append(cf)
            for e in cf.edges:
                for nf in e.link_faces:
                    if nf not in visited:
                        visited.add(nf)
                        q.append(nf)
        components.append(comp)

    components.sort(key=len, reverse=True)
    print(f"[clean] Face components after wall deletion: {len(components)} (sizes: {[len(c) for c in components[:5]]})")
    if len(components) > 1:
        island_faces = [f for comp in components[1:] for f in comp]
        bmesh.ops.delete(bm, geom=island_faces, context="FACES")
        loose_edges = [e for e in bm.edges if not e.link_faces]
        if loose_edges:
            bmesh.ops.delete(bm, geom=loose_edges, context="EDGES")
        loose_verts = [v for v in bm.verts if not v.link_faces]
        if loose_verts:
            bmesh.ops.delete(bm, geom=loose_verts, context="VERTS")

    # Trace open boundary loops and zipper the front/back silhouette slit cleanly
    boundary_edges = [e for e in bm.edges if e.is_boundary]
    print(f"[clean] Open boundary edges to heal: {len(boundary_edges)}")

    orig_faces = set(bm.faces)
    uv_layer = bm.loops.layers.uv.active or bm.loops.layers.uv.verify()

    # Trace closed boundary vertex loops
    visited_e = set()
    loops = []
    for e in boundary_edges:
        if e in visited_e:
            continue
        loop_verts = []
        cur_e = e
        cur_v = e.verts[0]
        while cur_e not in visited_e:
            visited_e.add(cur_e)
            cur_v = cur_e.other_vert(cur_v)
            loop_verts.append(cur_v)
            nxt = [ne for ne in cur_v.link_edges if ne.is_boundary and ne not in visited_e]
            if not nxt:
                break
            cur_e = nxt[0]
        if len(loop_verts) >= 3:
            loops.append(loop_verts)

    zipped_tris = 0
    for loop_verts in loops:
        if len(loop_verts) > 24:
            # Split silhouette slit loop at min-X and max-X extremities into front and back chains
            n = len(loop_verts)
            i_min = min(range(n), key=lambda k: loop_verts[k].co.x)
            i_max = max(range(n), key=lambda k: loop_verts[k].co.x)

            # Build two chains both running from i_min -> i_max
            chain1 = []
            k = i_min
            while True:
                chain1.append(loop_verts[k])
                if k == i_max:
                    break
                k = (k + 1) % n

            chain2 = []
            k = i_min
            while True:
                chain2.append(loop_verts[k])
                if k == i_max:
                    break
                k = (k - 1) % n

            # Two-pointer zipper along matching (x, z) coordinates across the narrow Y-gap
            i, j = 0, 0
            while i < len(chain1) - 1 or j < len(chain2) - 1:
                if i == len(chain1) - 1:
                    tri = (chain1[i], chain2[j], chain2[j + 1])
                    j += 1
                elif j == len(chain2) - 1:
                    tri = (chain1[i], chain2[j], chain1[i + 1])
                    i += 1
                else:
                    # Compare XZ distance to choose the tighter cross-bridge
                    dx1 = chain1[i + 1].co.x - chain2[j].co.x
                    dz1 = chain1[i + 1].co.z - chain2[j].co.z
                    dx2 = chain2[j + 1].co.x - chain1[i].co.x
                    dz2 = chain2[j + 1].co.z - chain1[i].co.z
                    if (dx1 * dx1 + dz1 * dz1) <= (dx2 * dx2 + dz2 * dz2):
                        tri = (chain1[i], chain2[j], chain1[i + 1])
                        i += 1
                    else:
                        tri = (chain1[i], chain2[j], chain2[j + 1])
                        j += 1

                if len({tri[0], tri[1], tri[2]}) == 3:
                    try:
                        bm.faces.new(tri)
                        zipped_tris += 1
                    except ValueError:
                        pass

    print(f"[clean] Zippered {zipped_tris} silhouette slit triangles")

    # Fill any remaining small boundary holes (<= 24 edges)
    rem_boundary = [e for e in bm.edges if e.is_boundary]
    print(f"[clean] Remaining small boundary edges: {len(rem_boundary)}")
    if rem_boundary:
        bmesh.ops.holes_fill(bm, edges=rem_boundary, sides=0)
        cap_ngons = [f for f in bm.faces if f not in orig_faces and len(f.verts) > 3]
        if cap_ngons:
            bmesh.ops.triangulate(bm, faces=cap_ngons)

    cap_faces = [f for f in bm.faces if f not in orig_faces]
    print(f"[clean] Total healed cap triangles: {len(cap_faces)}")

    # Assign UVs to each cap face from ONE coherent UV island (never stretch across atlas seams!)
    def face_uv_center(face):
        c = Vector((0.0, 0.0))
        for lp in face.loops:
            c += lp[uv_layer].uv
        return c / max(1, len(face.loops))

    for f in cap_faces:
        # Find adjacent original faces sharing an edge (preferred) or vertex
        adj_orig = []
        for e in f.edges:
            for nf in e.link_faces:
                if nf in orig_faces:
                    adj_orig.append(nf)
        if not adj_orig:
            for v in f.verts:
                for nf in v.link_faces:
                    if nf in orig_faces:
                        adj_orig.append(nf)
        if not adj_orig:
            for lp in f.loops:
                lp[uv_layer].uv = Vector((0.5, 0.5))
            continue

        # Prefer an original face sharing an edge whose centroid is closest
        fc = f.calc_center_median()
        ref_f = min(adj_orig, key=lambda nf: (nf.calc_center_median() - fc).length)
        ref_uv_map = {lp.vert: lp[uv_layer].uv.copy() for lp in ref_f.loops}
        ref_uv_center = face_uv_center(ref_f)

        for lp in f.loops:
            v = lp.vert
            if v in ref_uv_map:
                lp[uv_layer].uv = ref_uv_map[v]
            else:
                # Check if v has an original face loop in the SAME UV island (< 0.06 UV units)
                same_island_uvs = [
                    olp[uv_layer].uv.copy()
                    for olp in v.link_loops
                    if olp.face in orig_faces and (olp[uv_layer].uv - ref_uv_center).length < 0.06
                ]
                if same_island_uvs:
                    avg = Vector((0.0, 0.0))
                    for uv in same_island_uvs:
                        avg += uv
                    lp[uv_layer].uv = avg / len(same_island_uvs)
                else:
                    # Clamp to ref_f's closest vertex UV so we stay strictly inside one UV island
                    nearest_rv = min(ref_uv_map.keys(), key=lambda rv: (rv.co - v.co).length)
                    lp[uv_layer].uv = ref_uv_map[nearest_rv]

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Normalize transforms: center XY at 0, feet at Z=0, scale height to target_height
    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    zs = [v.co.z for v in bm.verts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)

    cx = 0.5 * (min_x + max_x)
    cy = 0.5 * (min_y + max_y)
    cur_height = max(1e-5, max_z - min_z)
    scale = target_height / cur_height

    for v in bm.verts:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale

    bm.normal_update()
    print(
        f"[clean] Final mesh: {len(bm.verts)} verts, {len(bm.faces)} faces | "
        f"orig height={cur_height:.4f} -> scaled to {target_height:.3f}m"
    )

    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.validate(verbose=True)
    mesh_obj.data.update()


def clean_materials(mesh_obj):
    for mat in mesh_obj.data.materials:
        if mat is None or not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = None
        for node in nt.nodes:
            if node.type == "BSDF_PRINCIPLED":
                bsdf = node
                break
        if bsdf is None:
            continue

        # Disconnect Metallic and Roughness links so preview & export stay cleanly matte
        for inp_name in ("Metallic", "Roughness"):
            inp = bsdf.inputs.get(inp_name)
            if inp is not None:
                for link in list(inp.links):
                    nt.links.remove(link)

        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.88
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = 0.0

        # Ensure base color texture is packed
        for node in nt.nodes:
            if node.type == "TEX_IMAGE" and node.image is not None:
                if not node.image.packed_file:
                    try:
                        node.image.pack()
                    except Exception:
                        pass


def setup_studio_render(target_height: float):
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

    # Neutral dark-slate background #262a33 (linear equivalent ~ 0.0194, 0.0232, 0.0331)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.0194, 0.0232, 0.0331, 1.0)
        bg.inputs["Strength"].default_value = 0.65

    # 3-point lighting
    def add_area_light(name, loc, target, energy, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        bpy.context.collection.objects.link(lobj)
        point_camera_at(lobj, target)
        return lobj

    mid = Vector((0.0, 0.0, target_height * 0.5))
    add_area_light("KeyLight", Vector((1.6, -2.8, target_height * 1.35)), mid, energy=260.0, size=2.2)
    add_area_light("FillLight", Vector((-2.2, -2.0, target_height * 0.85)), mid, energy=120.0, size=2.6)
    add_area_light("RimLight", Vector((0.4, 2.8, target_height * 1.4)), mid, energy=180.0, size=2.0)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def stitch_contact_sheet(frame_paths: list[tuple[str, str]], preview_out: str):
    os.makedirs(os.path.dirname(preview_out), exist_ok=True)
    # Use system python3 with Pillow to build a crisp labeled 4-panel contact sheet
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
    draw.rectangle([x0 + 10, 10, x0 + 120, 34], fill=(20, 22, 28))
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
        raise RuntimeError("No mesh objects found in input GLB")

    # Select and apply transforms on imported objects
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh_obj = mesh_objs[0]
    clean_wall_and_normalize(mesh_obj, args.target_height)
    clean_materials(mesh_obj)

    mesh_obj.name = "MatteoMesh"
    if mesh_obj.data:
        mesh_obj.data.name = "MatteoMesh"

    # Export cleaned GLB (select only the mesh object)
    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format="GLB",
        use_selection=True,
        export_image_format="AUTO",
    )
    print(f"[clean] Exported GLB -> {args.output}")

    # Render 4-angle turnaround
    scene, cam_obj = setup_studio_render(args.target_height)
    dist = 3.2
    target = Vector((0.0, 0.0, args.target_height * 0.50))
    cam_z = args.target_height * 0.52

    angles = [
        ("FRONT", 0.0),
        ("3/4", math.radians(38.0)),
        ("SIDE", math.radians(90.0)),
        ("BACK", math.radians(180.0)),
    ]

    scratch_dir = os.path.join(os.path.dirname(args.preview), "scratch")
    os.makedirs(scratch_dir, exist_ok=True)
    frame_paths = []

    for idx, (label, ang) in enumerate(angles):
        # ang=0 places camera on -Y looking toward +Y (glTF +Z front)
        cam_obj.location = Vector((dist * math.sin(ang), -dist * math.cos(ang), cam_z))
        point_camera_at(cam_obj, target)
        frame_path = os.path.join(scratch_dir, f"matteo_view_{idx}.png")
        scene.render.filepath = frame_path
        bpy.ops.render.render(write_still=True)
        frame_paths.append((label, frame_path))

    stitch_contact_sheet(frame_paths, args.preview)
    print(f"[clean] Preview saved -> {args.preview}")


if __name__ == "__main__":
    main()
