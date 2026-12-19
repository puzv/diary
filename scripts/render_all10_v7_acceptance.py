"""Render the Master All-10-Cats V7 2x Close-Up Acceptance Contact Sheets directly into the
conversation artifacts directory so every single Series 01 cat can be visually audited at
exact `/hachimi/rig-lab` 2x scale AND on the real `/hachimi` Study Nook wood floor!
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_hachimi_prototype_preview import collage_postpass_thin, pixel_postpass_112_to_672, rasterize_rig_exact

REPO = Path(__file__).resolve().parent.parent
RIG_DIR = REPO / "public" / "nook" / "rig"
ATLAS_DIR = RIG_DIR / "atlases"
ART_DIR = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\3ba475f4-44c9-4929-91cb-286d436990d3")

ALL_10_CATS = [
    ("journal_nuomi", "糯米 (GOLD Watercolor)", "journal", "study-cat-rig.json", 0.72, None),
    ("journal_mianmian", "绵绵 (V7 Watercolor)", "journal", "study-cat-rig.json", 0.72, None),
    ("journal_guihua", "桂花 (V7 Watercolor)", "journal", "study-cat-rig.json", 0.72, None),
    ("collage_zhituan", "纸团 (V10 60fps Collage)", "collage", "collage-cat-rig.json", 0.72, None),
    ("collage_yunduo", "云朵 (V10 60fps Collage)", "collage", "collage-cat-rig.json", 0.72, None),
    ("collage_hupo", "琥珀 (V10 60fps UR Collage)", "collage", "collage-cat-rig.json", 0.72, None),
    ("pixel_mantou", "馒头 (GOLD 60fps Pixel)", "pixel", "pixel-cat-rig.json", 0.74, (43, 32, 26)),
    ("pixel_youtiao", "油条 (V7 60fps Pixel)", "pixel", "pixel-cat-rig.json", 0.74, (43, 29, 18)),
    ("pixel_zhishi", "芝士 (V7 60fps Pixel)", "pixel", "pixel-cat-rig.json", 0.74, (35, 31, 29)),
    ("pixel_meiqiu", "煤球 (V7 60fps Pixel)", "pixel", "pixel-cat-rig.json", 0.74, (20, 19, 26)),
]


def render_pose_rgba(rig: dict, atl: np.ndarray, style: str, sc: float, ol: tuple[int, int, int] | None, an: str, fr: float, hap: bool) -> Image.Image:
    if style == "pixel":
        p1 = rasterize_rig_exact(rig, atl, an, fr, "pixel", sc, 112, 109, happy=hap)
        return pixel_postpass_112_to_672(p1, ol or (43, 32, 26))
    p1 = rasterize_rig_exact(rig, atl, an, fr, style, sc, 672, 656, happy=hap)
    if style == "collage":
        return collage_postpass_thin(p1, px_per_css=2.0)
    rgba = np.zeros((656, 672, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(np.round(p1[..., :3]), 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(np.round(p1[..., 3] * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def build_group_sheet(cats: list, out_path: Path, bg_rgb: tuple[int, int, int] = (250, 246, 239)) -> None:
    rigs = {fn: json.loads((RIG_DIR / fn).read_text(encoding="utf-8")) for fn in ("study-cat-rig.json", "collage-cat-rig.json", "pixel-cat-rig.json")}
    poses = [("Walk", 0.0, False), ("Walk", 20.0, False), ("Sit", 20.0, False), ("Sit", 20.0, True), ("Play", 18.0, False), ("Sleep", 45.0, False)]
    cw, ch = 230, 230
    label_w = 195
    sheet = Image.new("RGB", (label_w + cw * len(poses), 34 + ch * len(cats)), bg_rgb)
    draw = ImageDraw.Draw(sheet)
    for ci, (an, fr, hap) in enumerate(poses):
        draw.text((label_w + ci * cw + 52, 10), f"{an} f={int(fr)}{' +Happy' if hap else ''}", fill=(65, 48, 34))

    for ri, (code, title, style, rig_fn, sc, ol) in enumerate(cats):
        y0 = 34 + ri * ch
        draw.line([(0, y0), (sheet.width, y0)], fill=(224, 217, 204))
        draw.text((12, y0 + 95), f"{code}\n({style} 60fps)", fill=(45, 32, 20))
        atl = np.asarray(Image.open(ATLAS_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
        for ci, (an, fr, hap) in enumerate(poses):
            im = render_pose_rgba(rigs[rig_fn], atl, style, sc, ol, an, fr, hap)
            resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
            crop = im.crop((150, 175, 530, 555)).resize((cw, ch), resamp)
            tile = Image.new("RGBA", (cw, ch), (*bg_rgb, 255))
            tile.alpha_composite(crop)
            sheet.paste(tile.convert("RGB"), (label_w + ci * cw, y0))

    sheet.save(out_path, "PNG")
    print(f"Saved {out_path.name} ({sheet.width}x{sheet.height})")


def build_wood_floor_lineup(out_path: Path) -> None:
    """Composite all 10 cats at live Study Nook 2x scale onto a realistic warm wood-plank floor."""
    rigs = {fn: json.loads((RIG_DIR / fn).read_text(encoding="utf-8")) for fn in ("study-cat-rig.json", "collage-cat-rig.json", "pixel-cat-rig.json")}
    w, h = 1480, 580
    bg = Image.new("RGBA", (w, h), (214, 184, 146, 255))
    draw = ImageDraw.Draw(bg)
    # Warm study-nook plank stripes + subtle grain
    for y in range(0, h, 48):
        tone = 212 + ((y // 48) % 3) * 5
        draw.rectangle((0, y, w, y + 48), fill=(tone, int(tone * 0.86), int(tone * 0.69), 255))
        draw.line([(0, y), (w, y)], fill=(182, 149, 112, 255), width=2)
    draw.text((22, 14), "All 10 Series 01 Cats — 60fps V7 Live Wood-Floor Proportion & Contrast Check (Walk + Sit)", fill=(62, 42, 24))

    for idx, (code, _title, style, rig_fn, sc, ol) in enumerate(ALL_10_CATS):
        row = idx // 5
        col = idx % 5
        atl = np.asarray(Image.open(ATLAS_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
        an, fr = ("Walk", 16.0) if row == 0 else ("Walk", 0.0)
        im = render_pose_rgba(rigs[rig_fn], atl, style, sc, ol, an, fr, False)
        resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
        crop = im.crop((160, 195, 520, 555)).resize((250, 250), resamp)
        px = 28 + col * 290
        py = 42 + row * 265
        bg.alpha_composite(crop, (px, py))
        draw.text((px + 55, py + 236), code, fill=(58, 38, 22))

    bg.convert("RGB").save(out_path, "PNG")
    print(f"Saved {out_path.name} ({w}x{h})")


def main() -> None:
    build_group_sheet(ALL_10_CATS[:3], ART_DIR / "v7_acceptance_watercolor_3.png")
    build_group_sheet(ALL_10_CATS[3:6], ART_DIR / "v7_acceptance_collage_3.png")
    build_group_sheet(ALL_10_CATS[6:], ART_DIR / "v7_acceptance_pixel_4.png")
    build_wood_floor_lineup(ART_DIR / "v7_acceptance_all10_woodfloor.png")


if __name__ == "__main__":
    main()
