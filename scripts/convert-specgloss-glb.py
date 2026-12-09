#!/usr/bin/env python3
"""Convert KHR_materials_pbrSpecularGlossiness GLB materials to standard glTF 2.0 PBR."""

import json
import struct
import sys
from pathlib import Path

GLB_MAGIC = b"glTF"
CHUNK_JSON = b"JSON"
CHUNK_BIN = b"BIN\x00"


def convert_glb(src_path: Path, dst_path: Path) -> None:
    raw = src_path.read_bytes()
    magic, version, total_len = struct.unpack("<4sII", raw[:12])
    if magic != GLB_MAGIC or version != 2:
        raise ValueError(f"Unsupported GLB header: {magic!r} v{version}")

    offset = 12
    json_chunk = None
    bin_chunk = b""

    while offset < len(raw):
        chunk_len, chunk_type = struct.unpack("<I4s", raw[offset : offset + 8])
        offset += 8
        chunk_data = raw[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == CHUNK_JSON:
            json_chunk = chunk_data
        elif chunk_type == CHUNK_BIN:
            bin_chunk = chunk_data

    if json_chunk is None:
        raise ValueError("Missing JSON chunk in GLB")

    gltf = json.loads(json_chunk.decode("utf-8"))

    for mat in gltf.get("materials", []):
        exts = mat.get("extensions")
        if isinstance(exts, dict) and "KHR_materials_pbrSpecularGlossiness" in exts:
            sg = exts.pop("KHR_materials_pbrSpecularGlossiness")
            pbr = mat.setdefault("pbrMetallicRoughness", {})
            pbr["baseColorFactor"] = sg.get("diffuseFactor", [1.0, 1.0, 1.0, 1.0])
            if "diffuseTexture" in sg:
                pbr["baseColorTexture"] = sg["diffuseTexture"]
            pbr["metallicFactor"] = 0.0
            pbr["roughnessFactor"] = 1.0
            if not exts:
                del mat["extensions"]

        if mat.get("alphaMode") == "BLEND":
            mat["alphaMode"] = "MASK"
            name_lower = mat.get("name", "").lower()
            mat["alphaCutoff"] = 0.30 if "lash" in name_lower else 0.35

    for key in ("extensionsUsed", "extensionsRequired"):
        if key in gltf:
            gltf[key] = [e for e in gltf[key] if e != "KHR_materials_pbrSpecularGlossiness"]
            if not gltf[key]:
                del gltf[key]

    new_json = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_pad = (4 - (len(new_json) % 4)) % 4
    new_json_padded = new_json + (b" " * json_pad)

    bin_pad = (4 - (len(bin_chunk) % 4)) % 4
    new_bin_padded = bin_chunk + (b"\x00" * bin_pad)

    new_total_len = 12 + 8 + len(new_json_padded) + (8 + len(new_bin_padded) if new_bin_padded else 0)

    out = bytearray()
    out += struct.pack("<4sII", GLB_MAGIC, 2, new_total_len)
    out += struct.pack("<I4s", len(new_json_padded), CHUNK_JSON)
    out += new_json_padded
    if new_bin_padded:
        out += struct.pack("<I4s", len(new_bin_padded), CHUNK_BIN)
        out += new_bin_padded

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    dst_path.write_bytes(bytes(out))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(f"Usage: {sys.argv[0]} <input.glb> <output.glb>", file=sys.stderr)
        sys.exit(2)
    convert_glb(Path(sys.argv[1]), Path(sys.argv[2]))
