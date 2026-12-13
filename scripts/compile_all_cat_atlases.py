"""Compile per-cat lossless WebP atlases (`public/nook/rig/atlases/<templateCode>.webp`)
for ALL 10 collectible Series 01 cats sharing the exact UV layout and 43-bone skeletal
topology of `public/nook/rig/study-cat-rig.json`.

Also renders a 10-cat x 4-pose visual QA audit sheet (`all_10_cats_rig_audit.png`)
composited onto `#FAF6EF` so every cat's Walk, Sit, PurrNuzzle (Happy), Sleep, neck seam,
and accessory placement can be visually audited.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Literal

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from compile_study_cat_rig import (
    ACCESSORY_HEAD_ID,
    ACCESSORY_HEAD_SIZE,
    ACCESSORY_NECK_ID,
    ACCESSORY_NECK_SIZE,
    SPRITE_EXTRUDE,
    build_shadow_sprite,
    paste_with_extrude,
)

import os

REPO = Path(__file__).resolve().parent.parent
NUOMI_ASSETS = REPO / "rive" / "study-cat" / "assets"
CATS_DIR = REPO / "public" / "nook" / "cats"
RIG_JSON = REPO / "public" / "nook" / "rig" / "study-cat-rig.json"
ATLASES_DIR = REPO / "public" / "nook" / "rig" / "atlases"
BRAIN_DIR = Path(os.environ.get("CAT_ASSETS_DIR", str(REPO / "tmp" / "cat-assets")))
AUDIT_OUT = BRAIN_DIR / "all_10_cats_rig_audit.png"

ArtStyle = Literal["journal", "collage", "pixel"]

# Exact 4x3 grid slot mapping matching `nuomi_blueprint_4x3.png`
GRID_PART_MAP = [
    (0, 0, "0:800", "head_open.webp"),
    (1, 0, "0:801", "head_happy.webp"),
    (2, 0, "0:802", "ear_L.webp"),
    (3, 0, "0:803", "ear_R.webp"),
    (0, 1, "0:804", "torso.webp"),
    (1, 1, "0:806", "leg_fl.webp"),
    (2, 1, "0:807", "leg_bl.webp"),
    (3, 1, "0:805", "tail.webp"),
    (0, 2, "0:816", "sit_torso_b.webp"),
    (1, 2, "0:817", "sit_tail_b.webp"),
    (2, 2, "0:815", "chest_ruff.webp"),
]


class CatSkinSpec:
    def __init__(
        self,
        code: str,
        style: ArtStyle,
        sheet_glob: str | None,
        far_leg_tint: tuple[float, float, float],
        accessory_mode: Literal["none", "neck", "crown_and_neck"] = "none",
        strip_pixel_ruff_outline: bool = False,
        feather_shoulder: bool = True,
        neck_acc_scale: float = 0.88,
        head_acc_scale: float = 0.90,
    ) -> None:
        self.code = code
        self.style = style
        self.sheet_glob = sheet_glob
        self.far_leg_tint = far_leg_tint
        self.accessory_mode = accessory_mode
        self.strip_pixel_ruff_outline = strip_pixel_ruff_outline
        self.feather_shoulder = feather_shoulder
        self.neck_acc_scale = neck_acc_scale
        self.head_acc_scale = head_acc_scale


CAT_SPECS: list[CatSkinSpec] = [
    CatSkinSpec("journal_nuomi", "journal", None, (0.945, 0.885, 0.775)),
    CatSkinSpec("journal_mianmian", "journal", "mianmian_spritesheet_4x3_*.jpg", (0.945, 0.915, 0.875)),
    CatSkinSpec("journal_guihua", "journal", "guihua_rig_sheet_4x3_v2_*.jpg", (0.935, 0.865, 0.765)),
    CatSkinSpec(
        "collage_zhituan",
        "collage",
        "zhituan_rig_sheet_4x3_clean_*.jpg",
        (0.935, 0.895, 0.840),
        accessory_mode="neck",
        feather_shoulder=True,
        neck_acc_scale=0.92,
    ),
    CatSkinSpec(
        "collage_yunduo",
        "collage",
        "yunduo_rig_sheet_4x3_*.jpg",
        (0.920, 0.920, 0.935),
        accessory_mode="neck",
        feather_shoulder=True,
        neck_acc_scale=0.84,
    ),
    CatSkinSpec(
        "collage_hupo",
        "collage",
        "hupo_collage_spritesheet_4x3_*.jpg",
        (0.935, 0.890, 0.820),
        accessory_mode="crown_and_neck",
        feather_shoulder=True,
        neck_acc_scale=0.76,
        head_acc_scale=0.92,
    ),
    CatSkinSpec(
        "pixel_mantou",
        "pixel",
        "pixel_mantou_sheet_4x3_v2_*.jpg",
        (0.930, 0.910, 0.880),
        strip_pixel_ruff_outline=True,
        feather_shoulder=False,
    ),
    CatSkinSpec(
        "pixel_youtiao",
        "pixel",
        "youtiao_sprite_sheet_4x3_*.jpg",
        (0.920, 0.860, 0.770),
        strip_pixel_ruff_outline=False,
        feather_shoulder=False,
    ),
    CatSkinSpec(
        "pixel_zhishi",
        "pixel",
        "zhishi_pixel_rig_4x3_v2_*.jpg",
        (0.925, 0.905, 0.875),
        strip_pixel_ruff_outline=True,
        feather_shoulder=False,
    ),
    CatSkinSpec(
        "pixel_meiqiu",
        "pixel",
        "meiqiu_rig_sheet_4x3_*.jpg",
        (0.840, 0.835, 0.880),
        accessory_mode="neck",
        strip_pixel_ruff_outline=True,
        feather_shoulder=False,
        neck_acc_scale=0.82,
    ),
]


def resolve_latest_sheet(pattern: str) -> Path:
    matches = sorted(BRAIN_DIR.glob(pattern), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        # Also search PNG just in case
        png_pat = pattern.replace(".jpg", ".png")
        matches = sorted(BRAIN_DIR.glob(png_pat), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        raise FileNotFoundError(f"Could not find generated sheet matching {pattern} in {BRAIN_DIR}")
    return matches[0]


def chroma_key_universal(cell_img: Image.Image, style: ArtStyle, keep_all_components: bool = False) -> np.ndarray:
    """Color-safe `#00FF00` green-screen keyer + relative-ratio inward despill.

    Handles ALL 10 cat coats (pure white, charcoal black, warm tabby, kraft paper, blue ribbon,
    golden crown, muted olive postage-stamp stems) AND interior chroma holes (e.g. inside Meiqiu's
    closed collar ring) while eliminating 100% of JPEG chartreuse/yellow-green spill rims!
    """
    arr = np.asarray(cell_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    rb_max = np.maximum(r, b)
    excess = g - rb_max

    # 1. Identify definite neon chroma-green background BOTH on exterior AND interior ring holes!
    #    Muted olive flower stems on Zhituan's postage stamp have g < 145 and excess < 38,
    #    whereas neon chroma green (including interior holes!) has g > 155 and excess > 65.
    interior_neon_hole = (g > 155.0) & (excess > 65.0)

    if style == "pixel":
        bg_seed = ((g > 135.0) & (excess > 48.0)) | interior_neon_hole
        border = np.zeros_like(bg_seed)
        border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
        lbl, _ = ndimage.label(bg_seed)
        border_labels = set(np.unique(lbl[border])) - {0}
        ext_bg = np.isin(lbl, list(border_labels)) | interior_neon_hole
        near_bg = ndimage.binary_dilation(ext_bg, iterations=3)
        is_bg_like = (g > 110.0) & (excess > 22.0)
        raw_alpha = np.where(is_bg_like, 1.0 - np.clip((excess - 22.0) / 42.0, 0.0, 1.0), 1.0)
        alpha = np.where(near_bg, raw_alpha, 1.0)
        alpha = np.where(alpha < 0.38, 0.0, np.where(alpha > 0.72, 1.0, alpha))
    else:
        bg_seed = ((g > 125.0) & (excess > 38.0)) | interior_neon_hole
        border = np.zeros_like(bg_seed)
        border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
        lbl, _ = ndimage.label(bg_seed)
        border_labels = set(np.unique(lbl[border])) - {0}
        ext_bg = np.isin(lbl, list(border_labels)) | interior_neon_hole
        near_bg = ndimage.binary_dilation(ext_bg, iterations=6)
        raw_alpha = 1.0 - np.clip((excess - 4.0) / 46.0, 0.0, 1.0)
        alpha = np.where(near_bg, raw_alpha, 1.0)
        alpha = np.where(alpha < 0.05, 0.0, alpha)

    # 2. Remove tiny isolated JPEG chroma specks
    fg_bin = alpha > 0.12
    lbl_fg, n_cc = ndimage.label(fg_bin)
    if n_cc > 1:
        sizes = ndimage.sum(fg_bin, lbl_fg, range(1, n_cc + 1))
        if keep_all_components:
            max_sz = float(np.max(sizes))
            keep_ids = [i + 1 for i, sz in enumerate(sizes) if sz >= max(35.0, max_sz * 0.06)]
            keep_mask = ndimage.binary_dilation(np.isin(lbl_fg, keep_ids), iterations=2)
        else:
            main_id = int(np.argmax(sizes)) + 1
            keep_mask = ndimage.binary_dilation(lbl_fg == main_id, iterations=2)
        alpha = np.where(keep_mask, alpha, 0.0)

    # 3. Relative-G/R inward despill (eliminates JPEG chartreuse/yellow spill where G <= R!)
    solid = (alpha > 0.96) & (excess < 10.0)
    dist_in = ndimage.distance_transform_edt(solid)
    clean_radius = 2.8 if style == "pixel" else 6.0
    clean_seed = solid & (dist_in >= clean_radius)
    if np.count_nonzero(clean_seed) < 25:
        clean_seed = solid & (dist_in >= 2.0)
    if np.count_nonzero(clean_seed) < 10:
        clean_seed = alpha > 0.45

    _, nidx = ndimage.distance_transform_edt(~clean_seed, return_indices=True)
    nr = r[nidx[0], nidx[1]]
    ng = g[nidx[0], nidx[1]]
    nb = b[nidx[0], nidx[1]]

    # Expected G/max(R,B) ratio from each pixel's own nearest clean interior neighbor
    n_rb = np.maximum(np.maximum(nr, nb), 12.0)
    expected_g_ratio = np.clip(ng / n_rb, 0.35, 1.18)
    cur_rb = np.maximum(rb_max, 12.0)
    cur_g_ratio = g / cur_rb

    near_edge = (alpha > 0.0) & (dist_in < clean_radius + 1.5)
    is_spill = near_edge & (cur_g_ratio > expected_g_ratio + 0.028)
    g_desp = np.where(is_spill, np.minimum(g, cur_rb * (expected_g_ratio + 0.015)), g)
    b_desp = np.where(is_spill & (nb > b), 0.55 * b + 0.45 * nb, b)

    # Trim extreme outer contaminated 0.8px chartreuse rim on watercolor/collage parts
    if style != "pixel":
        outer_spill = (alpha > 0.0) & (dist_in < 1.3) & (cur_g_ratio > expected_g_ratio + 0.04)
        alpha = np.where(outer_spill, alpha * np.clip((dist_in - 0.4) / 0.9, 0.0, 1.0), alpha)

    # Smoothly replace semi-transparent edge RGB (alpha < 0.96) & spill-rim RGB with clean interior RGB
    aa_w = np.clip((0.96 - alpha) / 0.45, 0.0, 1.0)
    aa_w = aa_w * aa_w * (3.0 - 2.0 * aa_w)
    spill_w = np.where(
        is_spill,
        np.clip((clean_radius + 1.0 - dist_in) / (clean_radius + 1.0), 0.0, 1.0) * 0.90,
        0.0,
    )
    w_blend = np.maximum(aa_w, spill_w)

    r_out = r * (1.0 - w_blend) + nr * w_blend
    g_out = g_desp * (1.0 - w_blend) + ng * w_blend
    b_out = b_desp * (1.0 - w_blend) + nb * w_blend

    # Final safety clamp so NO near-edge pixel exceeds its own interior G/RB ratio + 0.03
    bnd = (alpha > 0.0) & (dist_in < clean_radius)
    out_rb = np.maximum(np.maximum(r_out, b_out), 12.0)
    g_out = np.where(bnd, np.minimum(g_out, out_rb * (expected_g_ratio + 0.025)), g_out)

    rgba = np.stack(
        [
            np.clip(r_out, 0, 255),
            np.clip(g_out, 0, 255),
            np.clip(b_out, 0, 255),
            np.clip(alpha * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    return rgba


def get_tight_bbox(rgba: np.ndarray, thresh: int = 16) -> tuple[int, int, int, int]:
    ys, xs = np.where(rgba[..., 3] > thresh)
    if len(xs) == 0:
        return 0, 0, rgba.shape[1], rgba.shape[0]
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def fit_rgba_into_target_bbox(
    src_rgba: np.ndarray,
    target_size: tuple[int, int],
    target_bbox: tuple[int, int, int, int],
    style: ArtStyle,
    anchor: Literal["center", "bottom", "top"] = "center",
    uniform_scale_override: float | None = None,
) -> tuple[np.ndarray, float]:
    """Crop foreground of `src_rgba` and place it accurately inside `target_bbox` on a `target_size` RGBA canvas."""
    sx0, sy0, sx1, sy1 = get_tight_bbox(src_rgba, thresh=14)
    crop = Image.fromarray(src_rgba[sy0:sy1, sx0:sx1], mode="RGBA")
    sw, sh = crop.size
    tx0, ty0, tx1, ty1 = target_bbox
    tw, th = tx1 - tx0, ty1 - ty0

    if uniform_scale_override is not None:
        sc = uniform_scale_override
    else:
        sc = min(tw / max(1, sw), th / max(1, sh))

    nw = max(1, int(round(sw * sc)))
    nh = max(1, int(round(sh * sc)))
    # Clamp to target canvas bounds safely
    if nw > target_size[0]:
        sc2 = target_size[0] / nw
        nw = target_size[0]
        nh = max(1, int(round(nh * sc2)))
    if nh > target_size[1]:
        sc2 = target_size[1] / nh
        nh = target_size[1]
        nw = max(1, int(round(nw * sc2)))

    resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
    resized = crop.resize((nw, nh), resamp)

    dx = int(round(tx0 + (tw - nw) * 0.5))
    if anchor == "bottom":
        dy = int(round(ty1 - nh))
    elif anchor == "top":
        dy = int(round(ty0))
    else:
        dy = int(round(ty0 + (th - nh) * 0.5))

    dx = max(0, min(target_size[0] - nw, dx))
    dy = max(0, min(target_size[1] - nh, dy))

    out = Image.new("RGBA", target_size, (0, 0, 0, 0))
    out.paste(resized, (dx, dy))
    return np.asarray(out, dtype=np.uint8), sc


def make_far_leg(near_leg_rgba: np.ndarray, rgb_mult: tuple[float, float, float], style: ArtStyle) -> np.ndarray:
    """Create far leg (`leg_fr` / `leg_br`) from near leg with subtle 2.5D depth shading."""
    out = near_leg_rgba.astype(np.float32)
    h = out.shape[0]
    v = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    t = np.clip(v / 0.48, 0.0, 1.0)
    smooth = t * t * (3.0 - 2.0 * t)
    top_shadow = 0.05 if style == "pixel" else 0.08
    v_shade = 1.0 - top_shadow * (1.0 - smooth)
    mult = np.array(rgb_mult, dtype=np.float32)[None, None, :] * v_shade[..., None]
    out[..., :3] = np.clip(out[..., :3] * mult, 0, 255)
    return np.round(out).astype(np.uint8)


def soften_pixel_ruff_top_outline(ruff_rgba: np.ndarray) -> np.ndarray:
    """On pixel cats, remove hard dark outline pixels around `chest_ruff` so the chest fur tuft
    merges organically into the torso/throat instead of drawing a dark bar across the chest!
    """
    arr = ruff_rgba.copy()
    a = arr[..., 3] > 128
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    fg_lums = lum[a]
    if len(fg_lums) < 20:
        return arr
    if float(np.median(fg_lums)) < 75.0:
        # Charcoal black coat (Meiqiu): strip dark outer rim (< 34) cleanly
        is_outline = a & (lum < 34.0)
    else:
        # Light coat (Mantou, Zhishi): strip dark-brown pixel outline completely so ruff blends seamlessly!
        is_outline = a & (lum < 145.0)
    if np.any(is_outline):
        arr[is_outline, 3] = 0
    return arr


def soften_pixel_dark_leg_top(leg_rgba: np.ndarray) -> np.ndarray:
    """On Meiqiu's charcoal pixel legs, strip the dark outline across the top 16% shoulder dome."""
    arr = leg_rgba.copy()
    a = arr[..., 3] > 128
    ys = np.where(a)[0]
    if len(ys) == 0:
        return arr
    y0, y1 = int(ys.min()), int(ys.max())
    top_cut = y0 + int(round((y1 - y0) * 0.18))
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    yy = np.arange(arr.shape[0])[:, None]
    strip = a & (yy <= top_cut) & (lum < 35.0)
    arr[strip, 3] = 0
    return arr


def feather_leg_top(leg_rgba: np.ndarray, fade_frac: float = 0.11) -> np.ndarray:
    """Softly feather the very top shoulder/hip edge of watercolor legs so joints stay invisible."""
    out = leg_rgba.astype(np.float32)
    ys = np.where(out[..., 3] > 20)[0]
    if len(ys) == 0:
        return leg_rgba
    y0, y1 = int(ys.min()), int(ys.max())
    span = max(8.0, (y1 - y0) * fade_frac)
    yy = np.arange(out.shape[0], dtype=np.float32)[:, None]
    t = np.clip((yy - y0) / span, 0.0, 1.0)
    ramp = t * t * (3.0 - 2.0 * t)
    out[..., 3] *= ramp
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def build_pose_sleep_for_cat(cat_code: str, style: ArtStyle, nuomi_sleep_bbox: tuple[int, int, int, int]) -> np.ndarray:
    """Fit each cat's canonical `public/nook/cats/<cat>/sleep.webp` onto the exact 300x226 PoseSleepMesh canvas."""
    src = np.asarray(Image.open(CATS_DIR / cat_code / "sleep.webp").convert("RGBA"), dtype=np.uint8)
    fitted, _ = fit_rgba_into_target_bbox(src, (300, 226), nuomi_sleep_bbox, style, anchor="bottom")
    return fitted


def compile_cat_atlas(
    spec: CatSkinSpec,
    rig_data: dict,
    nuomi_part_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> Path:
    atlas_w = int(rig_data["atlas"]["width"])
    atlas_h = int(rig_data["atlas"]["height"])
    atlas_rects: dict[str, list[int]] = rig_data["atlas"]["rects"]

    if spec.sheet_glob is None:
        # `journal_nuomi` already compiled by `compile_study_cat_rig.py`
        out_path = ATLASES_DIR / f"{spec.code}.webp"
        assert out_path.exists(), f"Run `npm run rig:compile` first to create {out_path}"
        return out_path

    sheet_path = resolve_latest_sheet(spec.sheet_glob)
    sheet_img = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet_img.size
    cw, ch = sw / 4.0, sh / 3.0

    parts_rgba: dict[str, np.ndarray] = {}

    # 1. Extract and align all 11 blueprint slots onto Nuomi's exact part dimensions & foreground bboxes
    head_shared_scale: float | None = None
    for col, row, aid, _fname in GRID_PART_MAP:
        x0 = int(round(col * cw))
        y0 = int(round(row * ch))
        x1 = int(round((col + 1) * cw))
        y1 = int(round((row + 1) * ch))
        cell = sheet_img.crop((x0, y0, x1, y1))
        keyed = chroma_key_universal(cell, spec.style, keep_all_components=False)

        target_size, target_bbox = nuomi_part_info[aid]
        anchor: Literal["center", "bottom", "top"] = "center"
        if aid in ("0:806", "0:807", "0:816"):  # legs + sit_torso_b: pin paws flush to bottom!
            anchor = "bottom"

        if aid == "0:800":
            aligned, head_shared_scale = fit_rgba_into_target_bbox(
                keyed, target_size, target_bbox, spec.style, anchor="bottom"
            )
        elif aid == "0:801":
            # Lock `head_happy` to exact same scale & bottom-jaw anchor as `head_open` -> 0.00px blink jitter!
            aligned, _ = fit_rgba_into_target_bbox(
                keyed,
                target_size,
                target_bbox,
                spec.style,
                anchor="bottom",
                uniform_scale_override=head_shared_scale,
            )
        else:
            aligned, _ = fit_rgba_into_target_bbox(keyed, target_size, target_bbox, spec.style, anchor=anchor)

        if aid in ("0:806", "0:807") and spec.feather_shoulder:
            aligned = feather_leg_top(aligned, fade_frac=0.14 if spec.style == "collage" else 0.11)
        if aid in ("0:806", "0:807") and spec.code == "pixel_meiqiu":
            aligned = soften_pixel_dark_leg_top(aligned)
        if aid == "0:815" and spec.strip_pixel_ruff_outline:
            aligned = soften_pixel_ruff_top_outline(aligned)

        parts_rgba[aid] = aligned

    # 2. Derive far legs (`leg_fr` 0:808, `leg_br` 0:809) with style-matched 2.5D depth shading
    parts_rgba["0:808"] = make_far_leg(parts_rgba["0:806"], spec.far_leg_tint, spec.style)
    parts_rgba["0:809"] = make_far_leg(parts_rgba["0:807"], spec.far_leg_tint, spec.style)

    # 3. Canonical `pose_sleep` (0:812) from `public/nook/cats/<cat>/sleep.webp`
    parts_rgba["0:812"] = build_pose_sleep_for_cat(spec.code, spec.style, nuomi_part_info["0:812"][1])

    # 4. Shared ground shadow
    parts_rgba["__shadow_0:250"] = shadow_arr

    # 5. Optional Head & Neck Accessories from Row 3 Col 4
    acc_head = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)
    acc_neck = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    if spec.accessory_mode != "none":
        rx0 = int(round(3 * cw))
        ry0 = int(round(2 * ch))
        acc_cell = sheet_img.crop((rx0, ry0, sw, sh))
        if spec.accessory_mode == "crown_and_neck":
            mid_y = int(round(acc_cell.height * 0.48))
            top_half = chroma_key_universal(acc_cell.crop((0, 0, acc_cell.width, mid_y)), spec.style, keep_all_components=True)
            bot_half = chroma_key_universal(acc_cell.crop((0, mid_y, acc_cell.width, acc_cell.height)), spec.style, keep_all_components=True)
            hw, hh = ACCESSORY_HEAD_SIZE
            pad_h = int(round(hw * (1.0 - spec.head_acc_scale) * 0.5))
            pad_v = int(round(hh * (1.0 - spec.head_acc_scale) * 0.5))
            acc_head, _ = fit_rgba_into_target_bbox(
                top_half, ACCESSORY_HEAD_SIZE, (pad_h, pad_v, hw - pad_h, hh - pad_v), spec.style, anchor="bottom"
            )
            nw, nh = ACCESSORY_NECK_SIZE
            npad_h = int(round(nw * (1.0 - spec.neck_acc_scale) * 0.5))
            npad_v = int(round(nh * (1.0 - spec.neck_acc_scale) * 0.5))
            acc_neck, _ = fit_rgba_into_target_bbox(
                bot_half, ACCESSORY_NECK_SIZE, (npad_h, npad_v, nw - npad_h, nh - npad_v), spec.style, anchor="center"
            )
        else:
            keyed_acc = chroma_key_universal(acc_cell, spec.style, keep_all_components=True)
            # For pixel_meiqiu's closed 3D collar ring, trim the upper back arch so only the front strap + golden bell sits cleanly under the chin!
            if spec.code == "pixel_meiqiu":
                ax0, ay0, ax1, ay1 = get_tight_bbox(keyed_acc, thresh=20)
                cut_y = ay0 + int(round((ay1 - ay0) * 0.28))
                keyed_acc[:cut_y, :, 3] = 0
            nw, nh = ACCESSORY_NECK_SIZE
            npad_h = int(round(nw * (1.0 - spec.neck_acc_scale) * 0.5))
            npad_v = int(round(nh * (1.0 - spec.neck_acc_scale) * 0.5))
            acc_neck, _ = fit_rgba_into_target_bbox(
                keyed_acc, ACCESSORY_NECK_SIZE, (npad_h, npad_v, nw - npad_h, nh - npad_v), spec.style, anchor="center"
            )

    parts_rgba[ACCESSORY_HEAD_ID] = acc_head
    parts_rgba[ACCESSORY_NECK_ID] = acc_neck

    # 6. Paste all 17 slots into the EXACT atlas rect coordinates of `study-cat-rig.json` with 3px extruded edges!
    atlas_arr = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
    for aid, (ax, ay, tw, th) in atlas_rects.items():
        part = parts_rgba[aid]
        assert part.shape[1] == tw and part.shape[0] == th, f"{spec.code} {aid} shape mismatch {part.shape} != {(th, tw)}"
        paste_with_extrude(atlas_arr, part, ax, ay, SPRITE_EXTRUDE)

    ATLASES_DIR.mkdir(parents=True, exist_ok=True)
    out_path = ATLASES_DIR / f"{spec.code}.webp"
    Image.fromarray(atlas_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"  Built {out_path.relative_to(REPO)} ({kb:.1f} KB) <- {sheet_path.name}")
    return out_path


# =============================================================================
# Visual QA Audit Sheet Renderer (All 10 Cats x 4 Poses on #FAF6EF Cream Paper)
# =============================================================================

def eval_cubic_y(u: float, x1: float, y1: float, x2: float, y2: float) -> float:
    lo, hi = 0.0, 1.0
    for _ in range(18):
        t = 0.5 * (lo + hi)
        mt = 1.0 - t
        x = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t
        if x < u:
            lo = t
        else:
            hi = t
    t = 0.5 * (lo + hi)
    mt = 1.0 - t
    return 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t


def eval_track_json(kfs: list, frame: float) -> float:
    if len(kfs) == 1 or frame <= kfs[0][0]:
        return float(kfs[0][1])
    if frame >= kfs[-1][0]:
        return float(kfs[-1][1])
    for i in range(len(kfs) - 1):
        f0, v0, it = kfs[i][0], float(kfs[i][1]), kfs[i][2]
        f1, v1 = kfs[i + 1][0], float(kfs[i + 1][1])
        if f0 <= frame <= f1:
            if it == 0 or f1 == f0:
                return v0
            u = (frame - f0) / float(f1 - f0)
            if it == 2:
                u = eval_cubic_y(u, kfs[i][3], kfs[i][4], kfs[i][5], kfs[i][6])
            return v0 + (v1 - v0) * u
    return float(kfs[-1][1])


def render_rig_frame_from_atlas(
    rig_data: dict,
    atlas_arr: np.ndarray,
    anim_name: str,
    frame: float,
    pet_frame: float | None = None,
    happy: bool = False,
    pixelated: bool = False,
    crop: tuple[int, int, int, int] = (72, 78, 260, 266),
    zoom: float = 1.25,
) -> Image.Image:
    anims = {a["name"]: a for a in rig_data["animations"]}
    overrides: dict[tuple[str, str], float] = {}
    for tr in anims[anim_name]["tracks"]:
        overrides[(tr["objectId"], tr["property"])] = eval_track_json(tr["keyframes"], frame)
    if pet_frame is not None:
        for tr in anims["PurrNuzzle"]["tracks"]:
            overrides[(tr["objectId"], tr["property"])] = eval_track_json(tr["keyframes"], pet_frame)
    overrides[("0:211", "opacity")] = 0.0 if happy else 1.0
    overrides[("0:212", "opacity")] = 1.0 if happy else 0.0

    # Solve world matrices
    nodes = rig_data["nodes"]
    by_id = {n["id"]: n for n in nodes}
    world: dict[str, np.ndarray] = {}
    for n in nodes:
        nid = n["id"]
        cid = n["constraintTargetId"]
        if cid is not None:
            world[nid] = world[cid].copy()
            continue
        pid = n["parentId"]
        if n["tag"] == "Bone" and pid is not None:
            tx, ty = by_id[pid]["length"], 0.0
        else:
            tx = overrides.get((nid, "x"), n["x"])
            ty = overrides.get((nid, "y"), n["y"])
        rot = overrides.get((nid, "rotation"), n["rotation"])
        sx = overrides.get((nid, "scaleX"), n["scaleX"])
        sy = overrides.get((nid, "scaleY"), n["scaleY"])
        c, s = math.cos(rot), math.sin(rot)
        lm = np.array([[c * sx, -s * sy, tx], [s * sx, c * sy, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
        world[nid] = lm if pid is None else world[pid] @ lm

    op_defs = rig_data["opacityDefaults"]
    bind_inv = rig_data["bindWorldInv"]
    ah, aw = atlas_arr.shape[:2]
    atlas_f = atlas_arr.astype(np.float32)

    cx0, cy0, cx1, cy1 = crop
    cw, ch = int(round((cx1 - cx0) * zoom)), int(round((cy1 - cy0) * zoom))
    canvas = np.zeros((ch, cw, 4), dtype=np.float32)

    for d in rig_data["drawables"]:
        op = 1.0
        for oid in d["opacityNodeIds"]:
            op *= overrides.get((oid, "opacity"), op_defs.get(oid, 1.0))
        if op <= 0.005:
            continue

        if d["kind"] == "mesh":
            deltas = []
            for bid in d["tendons"]:
                a, c, tx, b, dd, ty = bind_inv[bid]
                inv_m = np.array([[a, c, tx], [b, dd, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
                deltas.append(world[bid] @ inv_m)
            verts = d["vertices"]
            nv = len(verts) // 12
            pts = np.zeros((nv, 2), dtype=np.float64)
            uvs = np.zeros((nv, 2), dtype=np.float64)
            for vi in range(nv):
                base = vi * 12
                bx, by = verts[base], verts[base + 1]
                uvs[vi] = (verts[base + 2], verts[base + 3])
                px, py = 0.0, 0.0
                for s_i in range(4):
                    w_val = verts[base + 5 + s_i * 2]
                    if w_val <= 0:
                        continue
                    m = deltas[int(verts[base + 4 + s_i * 2])]
                    px += w_val * (m[0, 0] * bx + m[0, 1] * by + m[0, 2])
                    py += w_val * (m[1, 0] * bx + m[1, 1] * by + m[1, 2])
                pts[vi] = (px, py)
            inds = d["indices"]
            tris = [(inds[k], inds[k + 1], inds[k + 2]) for k in range(0, len(inds), 3)]
        else:
            pm = world[d["parentNodeId"]]
            lm = np.array(
                [[d["scaleX"], 0.0, d["localX"]], [0.0, d["scaleY"], d["localY"]], [0.0, 0.0, 1.0]],
                dtype=np.float64,
            )
            m = pm @ lm
            hw, hh = d["width"] * 0.5, d["height"] * 0.5
            corners = np.array([[-hw, -hh, 1], [hw, -hh, 1], [hw, hh, 1], [-hw, hh, 1]], dtype=np.float64).T
            pts = (m @ corners)[:2].T
            u0, v0, u1, v1 = d["uvRect"]
            uvs = np.array([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], dtype=np.float64)
            tris = [(0, 1, 2), (0, 2, 3)]

        for ia, ib, ic in tris:
            p0 = (pts[ia] - np.array([cx0, cy0])) * zoom
            p1 = (pts[ib] - np.array([cx0, cy0])) * zoom
            p2 = (pts[ic] - np.array([cx0, cy0])) * zoom
            area = 0.5 * ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]))
            if abs(area) < 1e-6:
                continue
            x0 = max(0, int(math.floor(min(p0[0], p1[0], p2[0]))))
            x1 = min(cw - 1, int(math.ceil(max(p0[0], p1[0], p2[0]))))
            y0 = max(0, int(math.floor(min(p0[1], p1[1], p2[1]))))
            y1 = min(ch - 1, int(math.ceil(max(p0[1], p1[1], p2[1]))))
            if x1 < x0 or y1 < y0:
                continue
            ys, xs = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
            px, py = xs + 0.5, ys + 0.5
            inv2a = 1.0 / (2.0 * area)
            w0 = ((p1[0] - px) * (p2[1] - py) - (p1[1] - py) * (p2[0] - px)) * inv2a
            w1 = ((p2[0] - px) * (p0[1] - py) - (p2[1] - py) * (p0[0] - px)) * inv2a
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not np.any(inside):
                continue

            uu = (w0[inside] * uvs[ia, 0] + w1[inside] * uvs[ib, 0] + w2[inside] * uvs[ic, 0]) * aw - 0.5
            vv = (w0[inside] * uvs[ia, 1] + w1[inside] * uvs[ib, 1] + w2[inside] * uvs[ic, 1]) * ah - 0.5
            if pixelated:
                ix = np.clip(np.round(uu).astype(np.int32), 0, aw - 1)
                iy = np.clip(np.round(vv).astype(np.int32), 0, ah - 1)
                samp = atlas_f[iy, ix]
            else:
                ix = np.clip(np.floor(uu).astype(np.int32), 0, aw - 2)
                iy = np.clip(np.floor(vv).astype(np.int32), 0, ah - 2)
                fx = np.clip(uu - ix, 0.0, 1.0)[:, None]
                fy = np.clip(vv - iy, 0.0, 1.0)[:, None]
                # Premultiplied-alpha bilinear sample matching WebGL2 UNPACK_PREMULTIPLY_ALPHA_WEBGL!
                c00, c10 = atlas_f[iy, ix], atlas_f[iy, ix + 1]
                c01, c11 = atlas_f[iy + 1, ix], atlas_f[iy + 1, ix + 1]
                p00 = np.concatenate([c00[:, :3] * (c00[:, 3:4] / 255.0), c00[:, 3:4]], axis=1)
                p10 = np.concatenate([c10[:, :3] * (c10[:, 3:4] / 255.0), c10[:, 3:4]], axis=1)
                p01 = np.concatenate([c01[:, :3] * (c01[:, 3:4] / 255.0), c01[:, 3:4]], axis=1)
                p11 = np.concatenate([c11[:, :3] * (c11[:, 3:4] / 255.0), c11[:, 3:4]], axis=1)
                pm_s = (p00 * (1.0 - fx) + p10 * fx) * (1.0 - fy) + (p01 * (1.0 - fx) + p11 * fx) * fy
                sa_raw = np.maximum(pm_s[:, 3:4] / 255.0, 1e-6)
                samp = np.concatenate([pm_s[:, :3] / sa_raw, pm_s[:, 3:4]], axis=1)

            sa = (samp[:, 3] / 255.0) * op
            sy_i, sx_i = ys[inside], xs[inside]
            dst = canvas[sy_i, sx_i]
            out_a = sa + dst[:, 3] * (1.0 - sa)
            safe_a = np.maximum(out_a, 1e-6)
            out_rgb = (samp[:, :3] * sa[:, None] + dst[:, :3] * (dst[:, 3] * (1.0 - sa))[:, None]) / safe_a[:, None]
            canvas[sy_i, sx_i, :3] = out_rgb
            canvas[sy_i, sx_i, 3] = out_a

    bg = np.zeros((ch, cw, 3), dtype=np.float32)
    bg[:, :, 0], bg[:, :, 1], bg[:, :, 2] = (250, 246, 239)
    a = canvas[:, :, 3:4]
    comp = canvas[:, :, :3] * a + bg * (1.0 - a)
    return Image.fromarray(np.clip(np.round(comp), 0, 255).astype(np.uint8), mode="RGB")


def main() -> None:
    rig_data = json.loads(RIG_JSON.read_text(encoding="utf-8"))

    # Measure Nuomi's exact part sizes & tight foreground bboxes as alignment anchors
    nuomi_part_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]] = {}
    for _col, _row, aid, fname in GRID_PART_MAP:
        arr = np.asarray(Image.open(NUOMI_ASSETS / fname).convert("RGBA"), dtype=np.uint8)
        nuomi_part_info[aid] = ((arr.shape[1], arr.shape[0]), get_tight_bbox(arr, thresh=14))
    sleep_arr = np.asarray(Image.open(NUOMI_ASSETS / "pose_sleep.webp").convert("RGBA"), dtype=np.uint8)
    nuomi_part_info["0:812"] = ((sleep_arr.shape[1], sleep_arr.shape[0]), get_tight_bbox(sleep_arr, thresh=14))

    shadow_arr = np.asarray(build_shadow_sprite(), dtype=np.uint8)

    print("Compiling per-cat lossless WebP atlases (10 Series 01 cats)...")
    built_paths: dict[str, Path] = {}
    for spec in CAT_SPECS:
        built_paths[spec.code] = compile_cat_atlas(spec, rig_data, nuomi_part_info, shadow_arr)

    # Render 10-cat x 4-pose visual QA audit sheet on #FAF6EF
    print("Rendering 10-cat x 4-pose visual QA contact sheet...")
    cell_w, cell_h = 235, 235
    sheet = Image.new("RGB", (180 + cell_w * 4, 34 + cell_h * len(CAT_SPECS)), (250, 246, 239))
    draw = ImageDraw.Draw(sheet)
    col_titles = ["Sit (Default)", "Walk (Mid-Stride)", "Sit + Pet Nuzzle", "Sleep (Curled)"]
    for ci, title in enumerate(col_titles):
        draw.text((180 + ci * cell_w + 55, 10), title, fill=(75, 58, 42))

    poses = [
        ("Sit", 20.0, None, False),
        ("Walk", 18.0, None, False),
        ("Sit", 20.0, 26.0, True),
        ("Sleep", 45.0, None, False),
    ]
    for ri, spec in enumerate(CAT_SPECS):
        y0 = 34 + ri * cell_h
        draw.line([(0, y0), (sheet.width, y0)], fill=(230, 222, 208), width=1)
        draw.text((14, y0 + 100), f"{spec.code}\n({spec.style})", fill=(65, 48, 34))
        atlas_arr = np.asarray(Image.open(built_paths[spec.code]).convert("RGBA"), dtype=np.uint8)
        for ci, (aname, fr, pfr, hap) in enumerate(poses):
            tile = render_rig_frame_from_atlas(
                rig_data, atlas_arr, aname, fr, pet_frame=pfr, happy=hap, pixelated=(spec.style == "pixel"), zoom=1.25
            )
            sheet.paste(tile, (180 + ci * cell_w, y0))

    sheet.save(AUDIT_OUT, "PNG")
    print(f"Saved 10-cat visual QA audit sheet: {AUDIT_OUT}")


if __name__ == "__main__":
    main()
