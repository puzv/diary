"""Render complete 10-Cat x 5-Pose (`/hachimi` 1.95x GPU-zoom) V6 Master Audit Sheets:
  - `all_10_cats_v6_sheet_a.png` (3 Watercolor + 3 Collage cats x 5 poses: Walk, Sit, Sit+Pet, Groom, Sleep)
  - `all_10_cats_v6_sheet_b.png` (4 Pixel cats x 5 poses: Walk, Sit, Sit+Pet, Groom, Sleep)
  - `all_10_cats_v6_final_audit.png` (Combined compact 10-cat overview for preview artifact)
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from compile_all_cat_atlases import ATLASES_DIR, BRAIN_DIR, REPO, RIG_JSON
from render_hachimi_prototype_preview import (
    COLLAGE_RIG_JSON,
    PIXEL_RIG_JSON,
    collage_postpass_thin,
    make_wood_floor_bg,
    pixel_postpass_112_to_672,
    rasterize_rig_exact,
)

SHEET_A_OUT = BRAIN_DIR / "all_10_cats_v6_sheet_a.png"
SHEET_B_OUT = BRAIN_DIR / "all_10_cats_v6_sheet_b.png"
COMBINED_OUT = BRAIN_DIR / "all_10_cats_v6_final_audit.png"


def render_cat_pose_hachimi(
    rig_data: dict,
    atlas_arr: np.ndarray,
    style: str,
    stage_scale: float,
    anim_name: str,
    frame: float,
    gpu_scale: float = 1.95,
    pet_frame: float | None = None,
    happy: bool = False,
    outline_rgb: tuple[int, int, int] = (43, 32, 26),
) -> Image.Image:
    if style == "pixel":
        p1 = rasterize_rig_exact(
            rig_data, atlas_arr, anim_name, frame, "pixel", stage_scale, 112, 109, pet_frame=pet_frame, happy=happy
        )
        canvas_672 = pixel_postpass_112_to_672(p1, outline_rgb)
    elif style == "collage":
        p1 = rasterize_rig_exact(
            rig_data, atlas_arr, anim_name, frame, "collage", stage_scale, 672, 656, pet_frame=pet_frame, happy=happy
        )
        canvas_672 = collage_postpass_thin(p1, px_per_css=4.0)
    else:
        p1 = rasterize_rig_exact(
            rig_data, atlas_arr, anim_name, frame, "journal", stage_scale, 672, 656, pet_frame=pet_frame, happy=happy
        )
        rgba_u8 = np.zeros_like(p1, dtype=np.uint8)
        rgba_u8[..., :3] = np.clip(np.round(p1[..., :3]), 0, 255).astype(np.uint8)
        rgba_u8[..., 3] = np.clip(np.round(p1[..., 3] * 255.0), 0, 255).astype(np.uint8)
        canvas_672 = Image.fromarray(rgba_u8, mode="RGBA")
    out_w = int(round(168 * gpu_scale))
    out_h = int(round(164 * gpu_scale))
    return canvas_672.resize((out_w, out_h), Image.Resampling.BILINEAR)


def render_group_sheet(
    title: str,
    specs: list[tuple[str, str, dict, str, float, tuple[int, int, int]]],
    out_path: Path,
) -> Image.Image:
    tile_w, tile_h = 200, 200
    label_w = 152
    header_h = 34
    poses = [
        ("Walk (f=16)", "Walk", 16.0, None, False, True, False),
        ("Sit (f=20)", "Sit", 20.0, None, False, False, False),
        ("Sit + Pet Happy", "Sit", 20.0, 26.0, True, False, False),
        ("Groom (f=18)", "Groom", 18.0, None, False, True, False),
        ("Sleep (Cushion)", "Sleep", 45.0, None, False, False, True),
    ]
    W = label_w + tile_w * len(poses)
    H = header_h + tile_h * len(specs)
    out = Image.new("RGB", (W, H), (245, 238, 224))
    draw = ImageDraw.Draw(out)
    draw.text((12, 10), title, fill=(65, 48, 34))
    for ci, (plbl, *_rest) in enumerate(poses):
        draw.text((label_w + ci * tile_w + 46, 10), plbl, fill=(65, 48, 34))

    for ri, (code, subtitle, rig_d, style, sc, out_rgb) in enumerate(specs):
        y0 = header_h + ri * tile_h
        draw.line([(0, y0), (W, y0)], fill=(218, 208, 192), width=1)
        draw.text((10, y0 + 72), f"{code}\n{subtitle}", fill=(58, 42, 30))
        atl = np.asarray(Image.open(ATLASES_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
        for ci, (_, aname, fr, pfr, hap, use_rug, use_cush) in enumerate(poses):
            bg = make_wood_floor_bg(tile_w, tile_h, with_rug=use_rug, with_cushion=use_cush)
            standee = render_cat_pose_hachimi(
                rig_d, atl, style, sc, aname, fr, gpu_scale=1.95, pet_frame=pfr, happy=hap, outline_rgb=out_rgb
            )
            cx = (standee.width - tile_w) // 2
            cy = int(round(128 * 1.95)) - 172
            cropped = standee.crop((cx, cy, cx + tile_w, cy + tile_h))
            bg.alpha_composite(cropped, (0, 0))
            out.paste(bg.convert("RGB"), (label_w + ci * tile_w, y0))

    out.save(out_path, "PNG")
    print(f"Saved {out_path}")
    return out


def main() -> None:
    study_rig = json.loads(RIG_JSON.read_text(encoding="utf-8"))
    collage_rig = json.loads(COLLAGE_RIG_JSON.read_text(encoding="utf-8"))
    pixel_rig = json.loads(PIXEL_RIG_JSON.read_text(encoding="utf-8"))

    group_a = [
        ("journal_nuomi", "(Watercolor R)\nCanonical Ref", study_rig, "journal", 0.72, (43, 32, 26)),
        ("journal_mianmian", "(Watercolor N)\nDespilled V6", study_rig, "journal", 0.72, (43, 32, 26)),
        ("journal_guihua", "(Watercolor SR)\nClean Jaw V6", study_rig, "journal", 0.72, (43, 32, 26)),
        ("collage_zhituan", "(Collage N)\nV6 Cozy Cute", collage_rig, "collage", 0.72, (43, 32, 26)),
        ("collage_yunduo", "(Collage SSR)\nV6 Tuxedo", collage_rig, "collage", 0.72, (43, 32, 26)),
        ("collage_hupo", "(Collage UR)\nV6 Crown+Bow", collage_rig, "collage", 0.72, (43, 32, 26)),
    ]
    group_b = [
        ("pixel_mantou", "(Pixel N)\nV4 Approved", pixel_rig, "pixel", 0.74, (43, 32, 26)),
        ("pixel_youtiao", "(Pixel R)\nV6 Tabby 6x", pixel_rig, "pixel", 0.74, (43, 29, 18)),
        ("pixel_zhishi", "(Pixel SR)\nV6 Calico 6x", pixel_rig, "pixel", 0.74, (35, 31, 29)),
        ("pixel_meiqiu", "(Pixel SSR)\nV4 Benchmark", pixel_rig, "pixel", 0.74, (17, 16, 23)),
    ]

    im_a = render_group_sheet("V6 Audit A: Watercolor (3) + Collage (3)", group_a, SHEET_A_OUT)
    im_b = render_group_sheet("V6 Audit B: Pixel 6x Supersampled (4)", group_b, SHEET_B_OUT)

    combined = Image.new("RGB", (max(im_a.width, im_b.width), im_a.height + im_b.height + 12), (245, 238, 224))
    combined.paste(im_a, (0, 0))
    combined.paste(im_b, (0, im_a.height + 12))
    combined.save(COMBINED_OUT, "PNG")
    print(f"Saved combined 10-cat V6 audit: {COMBINED_OUT}")


if __name__ == "__main__":
    main()
