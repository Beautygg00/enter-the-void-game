import argparse
import json
import math
import os
import subprocess
import sys

import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Inspect and extract cars from ps2_car_pack.glb")
    parser.add_argument("--input", required=True, help="Input car pack GLB")
    parser.add_argument("--inspect-out", help="Output contact sheet PNG path")
    parser.add_argument("--export-dir", help="Output directory for extracted car GLBs")
    parser.add_argument("--meshes", help="Comma-separated mesh specs: obj_name:out_name:length_m[:flip180]")
    parser.add_argument("--verify-out", help="Output verification contact sheet PNG path")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def point_camera_at(cam_obj, target: Vector):
    direction = target - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def world_bbox(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    corners = [eval_obj.matrix_world @ Vector(c) for c in eval_obj.bound_box]
    xs = [c.x for c in corners]
    ys = [c.y for c in corners]
    zs = [c.z for c in corners]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def setup_render(res_x=480, res_y=360):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    world = bpy.data.worlds.new("CarPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.045, 0.06, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    def add_sun(name, rot_deg, energy):
        ldata = bpy.data.lights.new(name=name, type="SUN")
        ldata.energy = energy
        lobj = bpy.data.objects.new(name, ldata)
        lobj.rotation_euler = [math.radians(a) for a in rot_deg]
        bpy.context.collection.objects.link(lobj)

    add_sun("KeySun", (48, 0, -35), 2.8)
    add_sun("FillSun", (55, 0, 145), 1.4)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 45.0
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def stitch_grid(entries, out_path, cols=4, w=480, h=360):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    rows = math.ceil(len(entries) / cols)
    payload = json.dumps(entries)
    code = f"""
import json, sys
from PIL import Image, ImageDraw
entries = json.loads(sys.argv[1])
out_path = sys.argv[2]
cols, rows, w, h = {cols}, {rows}, {w}, {h}
sheet = Image.new('RGB', (cols * w, rows * h), (26, 28, 34))
draw = ImageDraw.Draw(sheet)
for idx, (label, path) in enumerate(entries):
    r, c = divmod(idx, cols)
    x0, y0 = c * w, r * h
    im = Image.open(path).convert('RGB').resize((w, h))
    sheet.paste(im, (x0, y0))
    draw.rectangle([x0 + 6, y0 + 6, x0 + w - 6, y0 + 42], fill=(15, 17, 22))
    draw.text((x0 + 12, y0 + 14), label, fill=(240, 244, 250))
sheet.save(out_path)
"""
    res = subprocess.run(["python3", "-c", code, payload, out_path], capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Grid stitch failed: {res.stderr}")


def inspect_pack(input_path, inspect_out):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=input_path)
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mesh_objs.sort(key=lambda o: o.name)
    print(f"[cars] Found {len(mesh_objs)} meshes:")

    info_list = []
    for o in mesh_objs:
        bmin, bmax = world_bbox(o)
        sz = bmax - bmin
        tris = sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
        mats = []
        texs = []
        for ms in o.material_slots:
            if ms.material:
                mats.append(ms.material.name)
                if ms.material.use_nodes:
                    for n in ms.material.node_tree.nodes:
                        if n.type == "TEX_IMAGE" and n.image:
                            texs.append(n.image.name)
        info_list.append((o, bmin, bmax, sz, tris, mats, texs))
        print(
            f"  {o.name}: tris={tris} size=({sz.x:.2f},{sz.y:.2f},{sz.z:.2f}) "
            f"center=({(bmin.x+bmax.x)*0.5:.1f},{(bmin.y+bmax.y)*0.5:.1f},{(bmin.z+bmax.z)*0.5:.1f}) "
            f"mats={mats} texs={texs}"
        )

    scene, cam_obj = setup_render(480, 360)
    scratch = os.path.join(os.path.dirname(inspect_out), "cars_inspect_frames")
    os.makedirs(scratch, exist_ok=True)
    entries = []

    for i, (o, bmin, bmax, sz, tris, mats, texs) in enumerate(info_list):
        for other, *_ in info_list:
            other.hide_render = other != o
            other.hide_viewport = other != o
        center = (bmin + bmax) * 0.5
        radius = max(sz.length * 0.5, 1.0)
        dist = radius * 2.15
        # Look from front-right-top 3/4 (-X, -Y, +Z) so front and side both show clearly
        cam_obj.location = center + Vector((dist * 0.62, -dist * 0.72, dist * 0.42))
        point_camera_at(cam_obj, center)
        fpath = os.path.join(scratch, f"mesh_{i:02d}.png")
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        tex_label = texs[0] if texs else (mats[0] if mats else "no-tex")
        entries.append((f"{o.name} | {tex_label} ({tris}t)", fpath))

    stitch_grid(entries, inspect_out, cols=4)
    print(f"[cars] Inspect contact sheet -> {inspect_out}")


def normalize_and_export(input_path, export_dir, specs_str, verify_out):
    os.makedirs(export_dir, exist_ok=True)
    specs = []
    for item in specs_str.split(","):
        parts = [p.strip() for p in item.split(":") if p.strip()]
        if len(parts) < 3:
            raise ValueError(f"Bad spec '{item}', expected obj:out_name:length_m[:axis_rot_deg]")
        obj_name = parts[0]
        out_name = parts[1]
        target_len = float(parts[2])
        rot_z_deg = float(parts[3]) if len(parts) >= 4 else 0.0
        specs.append((obj_name, out_name, target_len, rot_z_deg))

    exported = []
    for obj_name, out_name, target_len, rot_z_deg in specs:
        clear_scene()
        bpy.ops.import_scene.gltf(filepath=input_path)
        target = bpy.data.objects.get(obj_name)
        if not target or target.type != "MESH":
            raise RuntimeError(f"Mesh '{obj_name}' not found in {input_path}")

        # Duplicate target or unparent cleanly keeping world transform
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")

        for o in list(bpy.context.scene.objects):
            if o != target:
                bpy.data.objects.remove(o, do_unlink=True)

        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        # Rotate around Z so length axis aligns with Y and front faces -Y (Three.js +Z)
        bmin, bmax = world_bbox(target)
        sz = bmax - bmin
        target.rotation_mode = "XYZ"
        # Auto-align longest horizontal axis to Y unless rot_z_deg explicitly rotates it
        if sz.x > sz.y:
            target.rotation_euler = (0.0, 0.0, math.radians(90.0 + rot_z_deg))
        else:
            target.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        bmin, bmax = world_bbox(target)
        sz = bmax - bmin
        scale = target_len / max(sz.y, 1e-4)
        target.scale = (scale, scale, scale)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        bmin, bmax = world_bbox(target)
        cx = (bmin.x + bmax.x) * 0.5
        cy = (bmin.y + bmax.y) * 0.5
        cz = bmin.z
        target.location = (-cx, -cy, -cz)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        # Clean material so only base color Principled BSDF remains (clean for modelLoader)
        for ms in target.material_slots:
            mat = ms.material
            if mat and mat.use_nodes:
                tex_img = None
                for n in mat.node_tree.nodes:
                    if n.type == "TEX_IMAGE" and n.image:
                        tex_img = n.image
                        break
                if tex_img:
                    mat.node_tree.nodes.clear()
                    out_node = mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
                    bsdf = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
                    tex_node = mat.node_tree.nodes.new("ShaderNodeTexImage")
                    tex_node.image = tex_img
                    mat.node_tree.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
                    mat.node_tree.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

        target.name = out_name
        if target.data:
            target.data.name = out_name

        bmin, bmax = world_bbox(target)
        sz = bmax - bmin
        out_path = os.path.join(export_dir, f"{out_name}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            use_selection=True,
            export_image_format="AUTO",
        )
        print(f"[cars] Exported {out_name}.glb (size: W={sz.x:.2f}m L={sz.y:.2f}m H={sz.z:.2f}m) -> {out_path}")
        exported.append((out_name, out_path, sz))

    if verify_out and exported:
        scratch = os.path.join(os.path.dirname(verify_out), "cars_verify_frames")
        os.makedirs(scratch, exist_ok=True)
        entries = []
        for idx, (out_name, glb_path, sz) in enumerate(exported):
            clear_scene()
            bpy.ops.import_scene.gltf(filepath=glb_path)
            scene, cam_obj = setup_render(480, 360)
            target = Vector((0.0, 0.0, sz.z * 0.45))
            # Camera looking at front-right 3/4 (-Y is front!)
            cam_obj.location = Vector((3.2, -5.2, 1.85))
            point_camera_at(cam_obj, target)
            fpath = os.path.join(scratch, f"verify_{idx:02d}.png")
            scene.render.filepath = fpath
            bpy.ops.render.render(write_still=True)
            entries.append((f"{out_name} ({sz.x:.1f}x{sz.y:.1f}x{sz.z:.1f}m)", fpath))
        stitch_grid(entries, verify_out, cols=4)
        print(f"[cars] Verification contact sheet -> {verify_out}")


def main():
    args = parse_args()
    if args.inspect_out:
        inspect_pack(args.input, args.inspect_out)
    elif args.export_dir and args.meshes:
        normalize_and_export(args.input, args.export_dir, args.meshes, args.verify_out)
    else:
        raise RuntimeError("Specify --inspect-out OR (--export-dir and --meshes)")


if __name__ == "__main__":
    main()
