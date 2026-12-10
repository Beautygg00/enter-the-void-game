#!/usr/bin/env python3
"""Generate README logo and clean ENTER THE VOID wordmark variants (light/dark)."""

from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path("/Users/geremia/Desktop/Enter the Void")
DOCS = ROOT / "game" / "docs"
SRC_LOGO = ROOT / "PAE LOGO vettoriale no scritta.png"
SRC_COVER = ROOT / "game" / "public" / "assets" / "existing" / "cover.jpeg"


def build_logos() -> None:
    src = Image.open(SRC_LOGO).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)

    target_w = 560
    scale = target_w / src.width
    target_h = round(src.height * scale)
    resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    pad_x, pad_y = 28, 24
    canvas_size = (target_w + pad_x * 2, target_h + pad_y * 2)
    alpha = resized.split()[3]

    for filename, rgb in (
        ("pae-logo-light.png", (18, 18, 22)),
        ("pae-logo-dark.png", (243, 238, 226)),
    ):
        colored = Image.new("RGBA", resized.size, rgb + (0,))
        colored.putalpha(alpha)
        out = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
        out.paste(colored, (pad_x, pad_y), colored)
        out.save(DOCS / filename, optimize=True)


def build_title_wordmark() -> None:
    cover = Image.open(SRC_COVER).convert("L")
    # Crop top wordmark band cleanly above the illustration
    band = cover.crop((0, 0, cover.width, 210))
    lum = np.array(band, dtype=np.float32)

    alpha = np.clip((235.0 - lum) / 195.0, 0.0, 1.0) * 255.0
    alpha[alpha < 14] = 0.0
    alpha_img = Image.fromarray(alpha.astype(np.uint8), mode="L")

    bbox = alpha_img.getbbox()
    if bbox:
        alpha_img = alpha_img.crop(bbox)

    pad_x, pad_y = 20, 14
    canvas_size = (alpha_img.width + pad_x * 2, alpha_img.height + pad_y * 2)

    for filename, rgb in (
        ("title-light.png", (18, 18, 22)),
        ("title-dark.png", (243, 238, 226)),
    ):
        colored = Image.new("RGBA", alpha_img.size, rgb + (0,))
        colored.putalpha(alpha_img)
        out = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
        out.paste(colored, (pad_x, pad_y), colored)
        out.save(DOCS / filename, optimize=True)


if __name__ == "__main__":
    DOCS.mkdir(parents=True, exist_ok=True)
    build_logos()
    build_title_wordmark()
    print("Generated clean logo & wordmark assets in", DOCS)
