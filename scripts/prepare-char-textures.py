import math
import os
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_TMP = "/Users/geremia/.gemini/antigravity/brain/86084835-0b77-4ff5-abdc-8ae9326d440f/scratch/etv_char_prep"
OUT_FACES = os.path.join(ROOT, "game", "public", "assets", "textures", "faces")
SACRI_LOGO = os.path.join(ROOT, "game", "public", "assets", "existing", "sacrifikabile.png")

os.makedirs(OUT_TMP, exist_ok=True)
os.makedirs(OUT_FACES, exist_ok=True)


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def make_seamless_head_tex(
    src_img: Image.Image,
    crown_y: float,
    eye_y: float,
    mouth_y: float,
    chin_y: float,
    center_x: float,
    face_half_w: float,
    crown_color_rgb: tuple[int, int, int],
    side_hair_rgb: tuple[int, int, int],
    out_path: str,
    size: int = 512,
    head_half_x_ratio: float = 0.72,
) -> Image.Image:
    """
    Maps a frontal photo cleanly onto a 360° anatomical head UV texture:
    - Uses an anatomical oval mask tightly hugging the real face contour (zero background wall halo).
    - Smoothly blends forehead -> crown scalp/buzz and cheeks -> ears/nape/neck with continuous gradients.
    """
    src_arr = np.array(src_img.convert("RGB"), dtype=np.float32)
    sh, sw, _ = src_arr.shape

    cx_i = int(clamp(center_x, 0, sw - 1))
    ey_i = int(clamp(eye_y, 0, sh - 1))
    my_i = int(clamp(mouth_y, 0, sh - 1))
    ch_i = int(clamp(chin_y, 0, sh - 1))

    cheek_patch = src_arr[
        int(ey_i + (my_i - ey_i) * 0.25) : int(ey_i + (my_i - ey_i) * 0.62),
        max(0, int(cx_i - face_half_w * 0.55)) : min(sw, int(cx_i - face_half_w * 0.28)),
    ]
    skin_rgb = np.median(cheek_patch.reshape(-1, 3), axis=0) if cheek_patch.size else np.array([205.0, 168.0, 145.0])

    neck_patch = src_arr[
        min(sh - 1, ch_i + 4) : min(sh, int(ch_i + (ch_i - ey_i) * 0.28)),
        max(0, int(cx_i - face_half_w * 0.30)) : min(sw, int(cx_i + face_half_w * 0.30)),
    ]
    neck_rgb = np.median(neck_patch.reshape(-1, 3), axis=0) if neck_patch.size else skin_rgb * 0.88

    crown_arr = np.array(crown_color_rgb, dtype=np.float32)
    side_arr = np.array(side_hair_rgb, dtype=np.float32)

    y_crown = 0.04 * size
    y_eye = 0.44 * size
    y_mouth = 0.70 * size
    y_chin = 0.84 * size

    ys = np.arange(size, dtype=np.float32)
    src_y = np.zeros(size, dtype=np.float32)
    for i, y in enumerate(ys):
        if y <= y_crown:
            t = y / max(1.0, y_crown)
            src_y[i] = crown_y - (1.0 - t) * (eye_y - crown_y) * 0.10
        elif y <= y_eye:
            t = (y - y_crown) / (y_eye - y_crown)
            src_y[i] = crown_y + t * (eye_y - crown_y)
        elif y <= y_mouth:
            t = (y - y_eye) / (y_mouth - y_eye)
            src_y[i] = eye_y + t * (mouth_y - eye_y)
        elif y <= y_chin:
            t = (y - y_mouth) / (y_chin - y_mouth)
            src_y[i] = mouth_y + t * (chin_y - mouth_y)
        else:
            t = (y - y_chin) / max(1.0, size - y_chin)
            src_y[i] = chin_y + t * (chin_y - mouth_y) * 0.72

    # Frontal photo -> cylinder: photo x is the orthographic projection of the head,
    # so photo offset = sin(theta) * half head width (theta = 0 at the nose, u = 0.5).
    xs = np.arange(size, dtype=np.float32)
    us = xs / (size - 1.0)
    theta = (us - 0.5) * 2.0 * np.pi
    sin_theta = np.sin(np.clip(theta, -np.pi / 2, np.pi / 2))
    src_x = center_x + sin_theta * face_half_w

    sy_c = np.clip(src_y, 0, sh - 1.001)
    sx_c = np.clip(src_x, 0, sw - 1.001)
    y0 = np.floor(sy_c).astype(np.int32)[:, None]
    x0 = np.floor(sx_c).astype(np.int32)[None, :]
    dy = (sy_c - y0[:, 0])[:, None, None]
    dx = (sx_c - x0[0, :])[None, :, None]
    y1 = np.minimum(y0 + 1, sh - 1)
    x1 = np.minimum(x0 + 1, sw - 1)

    sampled = (
        src_arr[y0, x0] * (1 - dx) * (1 - dy)
        + src_arr[y0, x1] * dx * (1 - dy)
        + src_arr[y1, x0] * (1 - dx) * dy
        + src_arr[y1, x1] * dx * dy
    )

    # Continuous vertical wrap color matching eye/temple hairline height (no dark cheek mask!)
    v_norm = ys / (size - 1.0)  # 0 = top crown, 1 = bottom neck
    bg = np.zeros((size, size, 3), dtype=np.float32)
    for i, vn in enumerate(v_norm):
        if vn < 0.24:
            t = 0.5 - 0.5 * math.cos((vn / 0.24) * math.pi)
            row_col = crown_arr * (1 - t) + side_arr * t
        elif vn < 0.44:
            t = 0.5 - 0.5 * math.cos(((vn - 0.24) / 0.20) * math.pi)
            row_col = side_arr * (1 - t) + skin_rgb * 0.96 * t
        elif vn < 0.78:
            row_col = skin_rgb * 0.96
        else:
            t = 0.5 - 0.5 * math.cos(((vn - 0.78) / 0.22) * math.pi)
            row_col = skin_rgb * 0.96 * (1 - t) + neck_rgb * 0.92 * t
        bg[i, :, :] = row_col

    rng = np.random.default_rng(42)
    bg = np.clip(bg + rng.normal(0.0, 3.2, (size, size, 1)).astype(np.float32), 0, 255)

    # Smooth anatomical oval mask around head silhouette (zero wall background!)
    u_rel = sin_theta  # 0 at nose, +-1 at the ears (sin space)
    v_center = 0.45
    v_rad = 0.41
    v_rel = (v_norm - v_center) / v_rad

    # Taper chin narrower (for v_norm > 0.58)
    oval_width = np.full(size, head_half_x_ratio, dtype=np.float32)
    for i, vn in enumerate(v_norm):
        if vn > 0.62:
            oval_width[i] = head_half_x_ratio * (1.0 - 0.22 * ((vn - 0.62) / 0.38))
        elif vn < 0.24:
            oval_width[i] = head_half_x_ratio * (0.86 + 0.14 * (vn / 0.24))

    r_oval = np.sqrt((u_rel[None, :] / oval_width[:, None]) ** 2 + (v_rel[:, None] ** 2))
    # Inside r <= 0.78 -> 100% real photo; feather cleanly across 0.78 .. 0.98
    alpha = np.clip(1.0 - (r_oval - 0.78) / 0.20, 0.0, 1.0)
    alpha = 0.5 - 0.5 * np.cos(alpha * math.pi)
    # Back half of the head is always wrap color
    alpha[:, np.abs(theta) > np.pi * 0.5] = 0.0

    out_arr = np.clip(sampled * alpha[:, :, None] + bg * (1.0 - alpha[:, :, None]), 0, 255).astype(np.uint8)
    out_img = Image.fromarray(out_arr, mode="RGB")
    out_img.save(out_path, format="PNG")
    return out_img


def prepare_nolabel():
    im = Image.open("No Label.jpeg")
    # Shaved head: top forehead/crown skin-scalp buzz + dark buzz on sides/nape
    make_seamless_head_tex(
        im,
        crown_y=388.0,
        eye_y=858.0,
        mouth_y=1242.0,
        chin_y=1445.0,
        center_x=576.0,
        face_half_w=345.0,
        crown_color_rgb=(176, 146, 124),
        side_hair_rgb=(142, 118, 100),
        out_path=os.path.join(OUT_TMP, "nolabel_head.png"),
        size=512,
        head_half_x_ratio=0.90,
    )

    port = im.crop((145, 340, 1005, 1200)).resize((256, 256), Image.Resampling.LANCZOS)
    port.save(os.path.join(OUT_FACES, "nolabel.jpg"), quality=92)

    # Pure dark blue flecked knit sweater swatch from lower right of his chest
    sw = im.crop((540, 1780, 960, 2040)).convert("RGB")
    body = sw.resize((512, 512), Image.Resampling.BILINEAR)
    d = ImageDraw.Draw(body)
    # Subtle cream undershirt rim at top center neckline (u=0.5)
    d.polygon([(224, 0), (288, 0), (274, 24), (238, 24)], fill=(208, 196, 174))
    d.arc([218, -8, 294, 30], start=0, end=180, fill=(10, 14, 24), width=8)
    d.rectangle([0, 480, 512, 512], fill=(10, 13, 22))
    body.save(os.path.join(OUT_TMP, "nolabel_body.png"), format="PNG")


def prepare_matteo():
    im = Image.open("sickmatteo AM copy.png")
    make_seamless_head_tex(
        im,
        crown_y=236.0,
        eye_y=294.0,
        mouth_y=337.0,
        chin_y=364.0,
        center_x=404.0,
        face_half_w=56.0,
        crown_color_rgb=(64, 52, 44),
        side_hair_rgb=(96, 78, 66),
        out_path=os.path.join(OUT_TMP, "matteo_head.png"),
        size=512,
        head_half_x_ratio=0.88,
    )

    port = im.crop((318, 212, 488, 382)).convert("RGB").resize((256, 256), Image.Resampling.LANCZOS)
    port.save(os.path.join(OUT_FACES, "matteo.jpg"), quality=92)

    body = Image.new("RGB", (512, 512), (16, 16, 19))
    d = ImageDraw.Draw(body)

    def fill_checkered(y0: int, y1: int):
        d.rectangle([0, y0, 512, y1], fill=(214, 218, 222))
        for yy in range(y0, y1, 8):
            d.line([(0, yy), (512, yy)], fill=(182, 188, 194), width=1)
        for xx in range(0, 512, 8):
            d.line([(xx, y0), (xx, y1)], fill=(182, 188, 194), width=1)

    fill_checkered(0, 82)
    fill_checkered(432, 512)

    d.polygon([(0, 48), (196, 48), (256, 98), (316, 48), (512, 48), (512, 434), (0, 434)], fill=(15, 16, 19))
    d.polygon([(204, 14), (244, 28), (222, 108), (192, 74)], fill=(224, 226, 230), outline=(145, 150, 158))
    d.polygon([(308, 14), (268, 28), (290, 108), (320, 74)], fill=(224, 226, 230), outline=(145, 150, 158))

    if os.path.exists(SACRI_LOGO):
        logo = Image.open(SACRI_LOGO).convert("RGBA")
        bbox = logo.getbbox()
        if bbox:
            logo = logo.crop(bbox)
        logo = logo.resize((154, 130), Image.Resampling.LANCZOS)
        body.paste(logo, (256 - 77, 122), logo)

    d.arc([218, 14, 294, 92], start=15, end=165, fill=(210, 218, 226), width=4)
    d.ellipse([248, 82, 264, 98], outline=(230, 236, 242), width=3)

    body.save(os.path.join(OUT_TMP, "matteo_body.png"), format="PNG")

    sleeve = Image.new("RGB", (256, 256), (214, 218, 222))
    sd = ImageDraw.Draw(sleeve)
    for yy in range(0, 256, 6):
        sd.line([(0, yy), (256, yy)], fill=(182, 188, 194), width=1)
    for xx in range(0, 256, 6):
        sd.line([(xx, 0), (xx, 256)], fill=(182, 188, 194), width=1)
    sd.rectangle([0, 0, 256, 106], fill=(15, 16, 19))
    sd.line([(0, 106), (256, 106)], fill=(35, 36, 40), width=4)
    sleeve.save(os.path.join(OUT_TMP, "matteo_sleeve.png"), format="PNG")

    skirt = Image.new("RGB", (512, 512), (20, 24, 38))
    skd = ImageDraw.Draw(skirt)
    for x in range(0, 512, 32):
        skd.rectangle([x, 0, x + 8, 512], fill=(11, 14, 24))
        skd.rectangle([x + 14, 0, x + 22, 512], fill=(27, 32, 50))
    skirt.save(os.path.join(OUT_TMP, "matteo_skirt.png"), format="PNG")


if __name__ == "__main__":
    prepare_nolabel()
    prepare_matteo()
    print("Prepared clean textures & portraits in", OUT_TMP)
