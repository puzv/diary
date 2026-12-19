"""Generate exact Nuomi-matched `2 x (3x2)` spacious 1536x1024 lossless PNG templates directly
from `rive/study-cat/assets/*.webp`:

1. Watercolor (`nuomi_watercolor_ref_{a,b}_3x2.png`):
   - Nuomi's ACTUAL painted watercolor/gouache parts placed cleanly in the 3x2 grid on `#00FF00`!
   - Gives `image-generator` a literal 1:1 visual gold benchmark for Nuomi's brushwork, softness,
     cheek fluff, eye placement, ear feathering, plump torso, chubby paws, and tailless sit_torso!

2. Collage (`nuomi_collage_bp_{a,b}_3x2.png`):
   - Crisp hard-edge opaque silhouettes locked 1:1 to Nuomi's plump proportions (with cozy 1.28:1
     round head, soft rounded kitten ears, plump torso, chunky legs, wide chest ruff, tailless sit torso).
   - Zero fuzzy watercolor alpha halos on the blueprint so the model paints 100% crisp opaque torn washi!
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parent.parent
NUOMI_ASSETS = REPO / "rive" / "study-cat" / "assets"
OUT_DIR = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\3ba475f4-44c9-4929-91cb-286d436990d3\scratch\blueprints")


def paste_nuomi_part(
    canvas: Image.Image,
    col: int,
    row: int,
    asset_file: str,
    mode: str,
    scale_mul: float = 1.0,
    pad: int = 58,
    stretch_y: float = 1.0,
    fill_rgb: tuple[int, int, int] = (158, 152, 144),
) -> tuple[int, int, int, int]:
    cell_w, cell_h = 512, 512
    im = Image.open(NUOMI_ASSETS / asset_file).convert("RGBA")
    arr = np.asarray(im, dtype=np.uint8)
    ys, xs = np.where(arr[..., 3] > 20)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    crop_im = im.crop((x0, y0, x1, y1))
    cw, ch = crop_im.size
    target_w = cw
    target_h = int(round(ch * stretch_y))
    max_dim = (cell_w - 2 * pad) * scale_mul
    sc = min(max_dim / max(1, target_w), max_dim / max(1, target_h))
    nw, nh = max(1, int(round(target_w * sc))), max(1, int(round(target_h * sc)))

    resized = crop_im.resize((nw, nh), Image.Resampling.LANCZOS)
    if mode == "hard_silhouette":
        r_arr = np.asarray(resized, dtype=np.uint8)
        hard_a = np.where(r_arr[..., 3] > 85, 255, 0).astype(np.uint8)
        sil = np.zeros((nh, nw, 4), dtype=np.uint8)
        sil[..., 0] = fill_rgb[0]
        sil[..., 1] = fill_rgb[1]
        sil[..., 2] = fill_rgb[2]
        sil[..., 3] = hard_a
        layer = Image.fromarray(sil, mode="RGBA")
    else:
        layer = resized

    ox = col * cell_w + (cell_w - nw) // 2
    oy = row * cell_h + (cell_h - nh) // 2
    canvas.alpha_composite(layer, (ox, oy))
    return (ox, oy, ox + nw, oy + nh)


def add_eye_guides(draw: ImageDraw.ImageDraw, bbox: tuple[int, int, int, int], happy: bool) -> None:
    x0, y0, x1, y1 = bbox
    w, h = x1 - x0, y1 - y0
    ex1, ey1 = x0 + w * 0.553, y0 + h * 0.474
    ex2, ey2 = x0 + w * 0.821, y0 + h * 0.363
    nx, ny = x0 + w * 0.72, y0 + h * 0.54
    r = w * 0.058
    if not happy:
        draw.ellipse((ex1 - r, ey1 - r, ex1 + r, ey1 + r), outline=(85, 76, 70, 210), width=4)
        draw.ellipse((ex2 - r * 0.88, ey2 - r * 0.88, ex2 + r * 0.88, ey2 + r * 0.88), outline=(85, 76, 70, 210), width=4)
    else:
        draw.arc((ex1 - r * 1.2, ey1 - r * 0.8, ex1 + r * 1.2, ey1 + r * 0.9), 200, 340, fill=(85, 76, 70, 220), width=5)
        draw.arc((ex2 - r * 1.0, ey2 - r * 0.8, ex2 + r * 1.0, ey2 + r * 0.9), 200, 340, fill=(85, 76, 70, 220), width=5)
    draw.ellipse((nx - 6, ny - 4, nx + 6, ny + 4), fill=(110, 90, 88, 190))


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. WATERCOLOR: Literal Nuomi painted parts 3x2 template on #00FF00!
    wa = Image.new("RGBA", (1536, 1024), (0, 255, 0, 255))
    paste_nuomi_part(wa, 0, 0, "head_open.webp", "color")
    paste_nuomi_part(wa, 1, 0, "head_happy.webp", "color")
    paste_nuomi_part(wa, 2, 0, "chest_ruff.webp", "color", scale_mul=0.88)
    paste_nuomi_part(wa, 0, 1, "ear_L.webp", "color", scale_mul=0.82)
    paste_nuomi_part(wa, 1, 1, "ear_R.webp", "color", scale_mul=0.82)
    wa.convert("RGB").save(OUT_DIR / "nuomi_watercolor_ref_a_3x2.png", "PNG")

    wb = Image.new("RGBA", (1536, 1024), (0, 255, 0, 255))
    paste_nuomi_part(wb, 0, 0, "torso.webp", "color", scale_mul=0.96)
    paste_nuomi_part(wb, 1, 0, "leg_fl.webp", "color", scale_mul=0.88)
    paste_nuomi_part(wb, 2, 0, "leg_bl.webp", "color", scale_mul=0.90)
    paste_nuomi_part(wb, 0, 1, "tail.webp", "color", scale_mul=0.90)
    paste_nuomi_part(wb, 1, 1, "sit_torso_b.webp", "color", scale_mul=0.92)
    paste_nuomi_part(wb, 2, 1, "sit_tail_b.webp", "color", scale_mul=0.88)
    wb.convert("RGB").save(OUT_DIR / "nuomi_watercolor_ref_b_3x2.png", "PNG")

    # 2. COLLAGE: Crisp hard-edge opaque silhouettes matching Nuomi's exact plump proportions!
    ca = Image.new("RGBA", (1536, 1024), (0, 255, 0, 255))
    dca = ImageDraw.Draw(ca)
    b0 = paste_nuomi_part(ca, 0, 0, "head_open.webp", "hard_silhouette", stretch_y=1.06)
    add_eye_guides(dca, b0, happy=False)
    b1 = paste_nuomi_part(ca, 1, 0, "head_happy.webp", "hard_silhouette", stretch_y=1.06)
    add_eye_guides(dca, b1, happy=True)
    paste_nuomi_part(ca, 2, 0, "chest_ruff.webp", "hard_silhouette", scale_mul=0.88)
    paste_nuomi_part(ca, 0, 1, "ear_L.webp", "hard_silhouette", scale_mul=0.82)
    paste_nuomi_part(ca, 1, 1, "ear_R.webp", "hard_silhouette", scale_mul=0.82)
    dca.rounded_rectangle((1024 + 130, 512 + 190, 1536 - 130, 1024 - 190), radius=28, fill=(175, 166, 158, 255))
    ca.convert("RGB").save(OUT_DIR / "nuomi_collage_bp_a_3x2.png", "PNG")

    cb = Image.new("RGBA", (1536, 1024), (0, 255, 0, 255))
    paste_nuomi_part(cb, 0, 0, "torso.webp", "hard_silhouette", scale_mul=0.96)
    paste_nuomi_part(cb, 1, 0, "leg_fl.webp", "hard_silhouette", scale_mul=0.88)
    paste_nuomi_part(cb, 2, 0, "leg_bl.webp", "hard_silhouette", scale_mul=0.90)
    paste_nuomi_part(cb, 0, 1, "tail.webp", "hard_silhouette", scale_mul=0.90)
    paste_nuomi_part(cb, 1, 1, "sit_torso_b.webp", "hard_silhouette", scale_mul=0.92)
    paste_nuomi_part(cb, 2, 1, "sit_tail_b.webp", "hard_silhouette", scale_mul=0.88)
    cb.convert("RGB").save(OUT_DIR / "nuomi_collage_bp_b_3x2.png", "PNG")
    print(f"Built watercolor color refs & hard-edge collage blueprints in {OUT_DIR}")


if __name__ == "__main__":
    main()
