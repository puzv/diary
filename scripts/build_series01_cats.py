"""Master Series 01 Asset Compiler for 今日哈基米 (40 cats: 20 journal watercolor + 20 pixel 16-bit).

Preserves the 7 existing golden-master cats 100% untouched:
  - journal_nuomi, journal_mianmian, journal_guihua
  - pixel_mantou, pixel_youtiao, pixel_zhishi, pixel_meiqiu

Compiles all 33 new Series 01 cats into the exact 3 runtime WebP files each:
  1. public/nook/rig/atlases/<code>.webp   (512x576 lossless V7 rig atlas with 3px extruded sprites)
  2. public/nook/cats/<code>/card.webp     (Binder & gacha reveal portrait)
  3. public/nook/cats/<code>/sit.webp      (Study / Cafe sitting avatar rendered from compiled V7 rig)

And renders visual QA audit contact sheets into the artifact scratch directory.
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_prototype_atlases import (
    GRID_11_SLOTS,
    MANTOU_PALETTE,
    ROUND_HEAD_BBOX,
    clean_pixel_head_chin,
    extract_feathered_chest_ruff,
    fit_tail_bottom_right,
    pack_atlas,
    quantize_to_palette,
    remove_tiny_specks,
)
from build_v6_all_cats import YOUTIAO_PALETTE, ZHISHI_PALETTE
from build_v7_pixel_cats import clean_pixel_leg_v7, flood_peel_exterior_outline
from build_v7_watercolor_and_collage import (
    crop_3x2_cell,
    despill_green_clean,
    feather_watercolor_ear_l_base,
    soften_watercolor_chest_ruff,
)
from compile_all_cat_atlases import (
    ATLASES_DIR,
    CATS_DIR,
    NUOMI_ASSETS,
    REPO,
    chroma_key_universal,
    feather_leg_top,
    fit_rgba_into_target_bbox,
    get_tight_bbox,
    make_far_leg,
)
from compile_study_cat_rig import (
    ACCESSORY_HEAD_ID,
    ACCESSORY_HEAD_SIZE,
    ACCESSORY_NECK_ID,
    ACCESSORY_NECK_SIZE,
    SPRITE_EXTRUDE,
    build_shadow_sprite,
    paste_with_extrude,
)
from render_all10_v7_acceptance import render_pose_rgba
from render_hachimi_prototype_preview import pixel_postpass_112_to_672, rasterize_rig_exact

STUDY_RIG_JSON = REPO / "public" / "nook" / "rig" / "study-cat-rig.json"
PIXEL_RIG_JSON = REPO / "public" / "nook" / "rig" / "pixel-cat-rig.json"

DEFAULT_BRAIN = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\7a2efd62-580b-458a-93a5-5654f47a25b5"
)
BRAIN = Path(os.environ.get("SERIES01_ASSETS_DIR", str(DEFAULT_BRAIN)))
AUDIT_DIR = BRAIN / "scratch" / "audit"

PROTECTED_GOLD_CATS = frozenset(
    {
        "journal_nuomi",
        "journal_mianmian",
        "journal_guihua",
        "pixel_mantou",
        "pixel_youtiao",
        "pixel_zhishi",
        "pixel_meiqiu",
    }
)


def find_latest(pattern: str) -> Path:
    cands = sorted(BRAIN.glob(pattern), key=lambda p: p.stat().st_mtime)
    assert cands, f"Missing asset matching {pattern} in {BRAIN}"
    return cands[-1]


# =============================================================================
# Chroma Keyers (Green #00FF00 with Leaf Protection + Magenta #FF00FF)
# =============================================================================


def chroma_key_magenta(
    cell_img: Image.Image, style: Literal["journal", "pixel"], keep_all_components: bool = False
) -> np.ndarray:
    """Color-safe `#FF00FF` magenta-screen keyer + inward despill for cyan/mint/blue/sky sprites."""
    arr = np.asarray(cell_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    rb_min = np.minimum(r, b)
    excess = rb_min - g  # Pure magenta: R=255, B=255, G=0 -> excess=255

    interior_neon_hole = (rb_min > 165.0) & (excess > 85.0) & (np.abs(r - b) < 55.0)

    if style == "pixel":
        bg_seed = ((rb_min > 140.0) & (excess > 58.0) & (np.abs(r - b) < 75.0)) | interior_neon_hole
        border = np.zeros_like(bg_seed)
        border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
        lbl, _ = ndimage.label(bg_seed)
        border_labels = set(np.unique(lbl[border])) - {0}
        ext_bg = np.isin(lbl, list(border_labels)) | interior_neon_hole
        near_bg = ndimage.binary_dilation(ext_bg, iterations=3)
        is_bg_like = (rb_min > 115.0) & (excess > 26.0) & (np.abs(r - b) < 90.0)
        raw_alpha = np.where(is_bg_like, 1.0 - np.clip((excess - 26.0) / 46.0, 0.0, 1.0), 1.0)
        alpha = np.where(near_bg, raw_alpha, 1.0)
        alpha = np.where(alpha < 0.42, 0.0, np.where(alpha > 0.72, 1.0, alpha))
    else:
        bg_seed = ((rb_min > 135.0) & (excess > 50.0) & (np.abs(r - b) < 75.0)) | interior_neon_hole
        border = np.zeros_like(bg_seed)
        border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
        lbl, _ = ndimage.label(bg_seed)
        border_labels = set(np.unique(lbl[border])) - {0}
        ext_bg = np.isin(lbl, list(border_labels)) | interior_neon_hole
        near_bg = ndimage.binary_dilation(ext_bg, iterations=5)
        raw_alpha = 1.0 - np.clip((excess - 12.0) / 50.0, 0.0, 1.0)
        alpha = np.where(near_bg, raw_alpha, 1.0)
        alpha = np.where(alpha < 0.06, 0.0, alpha)

    # Remove tiny isolated specks
    fg_bin = alpha > 0.12
    lbl_fg, n_cc = ndimage.label(fg_bin)
    if n_cc > 1:
        sizes = ndimage.sum(fg_bin, lbl_fg, range(1, n_cc + 1))
        if keep_all_components:
            max_sz = float(np.max(sizes))
            keep_ids = [i + 1 for i, sz in enumerate(sizes) if sz >= max(18.0, max_sz * 0.002)]
            keep_mask = ndimage.binary_dilation(np.isin(lbl_fg, keep_ids), iterations=2)
        else:
            main_id = int(np.argmax(sizes)) + 1
            keep_mask = ndimage.binary_dilation(lbl_fg == main_id, iterations=2)
        alpha = np.where(keep_mask, alpha, 0.0)

    # Inward despill to eliminate pink/magenta JPEG halo along outer 3px edge
    solid = (alpha > 0.96) & (excess < 18.0)
    dist_in = ndimage.distance_transform_edt(solid)
    clean_radius = 2.8 if style == "pixel" else 5.0
    clean_seed = solid & (dist_in >= clean_radius)
    if np.count_nonzero(clean_seed) < 20:
        clean_seed = solid & (dist_in >= 1.5)
    if np.count_nonzero(clean_seed) < 8:
        clean_seed = alpha > 0.45

    _, nidx = ndimage.distance_transform_edt(~clean_seed, return_indices=True)
    nr, ng, nb = r[nidx[0], nidx[1]], g[nidx[0], nidx[1]], b[nidx[0], nidx[1]]

    near_edge = (alpha > 0.0) & (dist_in < clean_radius + 1.2)
    is_spill = near_edge & (excess > 16.0) & (np.abs(r - b) < 85.0)
    aa_w = np.clip((0.96 - alpha) / 0.45, 0.0, 1.0)
    spill_w = np.where(is_spill, np.clip((clean_radius + 1.0 - dist_in) / (clean_radius + 1.0), 0.0, 1.0), 0.0)
    w_blend = np.maximum(aa_w, spill_w)

    r_out = r * (1.0 - w_blend) + nr * w_blend
    g_out = g * (1.0 - w_blend) + ng * w_blend
    b_out = b * (1.0 - w_blend) + nb * w_blend

    return np.stack(
        [
            np.clip(r_out, 0, 255),
            np.clip(g_out, 0, 255),
            np.clip(b_out, 0, 255),
            np.clip(alpha * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)


def chroma_key_leaf_safe_green(cell_img: Image.Image, keep_all_components: bool = True) -> np.ndarray:
    """Green-screen keyer that preserves natural dark/sage green leaves (tangerine leaf, tea bud)."""
    arr = np.asarray(cell_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    rb_max = np.maximum(r, b)
    excess = g - rb_max

    # Neon chroma green is ultra-bright (g > 180 and excess > 85); natural leaf watercolor has g < 175 or excess < 75
    bg_seed = (g > 175.0) & (excess > 82.0)
    border = np.zeros_like(bg_seed)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    lbl, _ = ndimage.label(bg_seed)
    border_labels = set(np.unique(lbl[border])) - {0}
    ext_bg = np.isin(lbl, list(border_labels))
    near_bg = ndimage.binary_dilation(ext_bg, iterations=5)

    raw_alpha = 1.0 - np.clip((excess - 45.0) / 65.0, 0.0, 1.0)
    alpha = np.where(near_bg, raw_alpha, 1.0)
    alpha = np.where(ext_bg, 0.0, alpha)
    alpha = np.where(alpha < 0.08, 0.0, alpha)

    fg_bin = alpha > 0.12
    lbl_fg, n_cc = ndimage.label(fg_bin)
    if n_cc > 1:
        sizes = ndimage.sum(fg_bin, lbl_fg, range(1, n_cc + 1))
        if keep_all_components:
            max_sz = float(np.max(sizes))
            keep_ids = [i + 1 for i, sz in enumerate(sizes) if sz >= max(24.0, max_sz * 0.004)]
            keep_mask = ndimage.binary_dilation(np.isin(lbl_fg, keep_ids), iterations=2)
        else:
            main_id = int(np.argmax(sizes)) + 1
            keep_mask = ndimage.binary_dilation(lbl_fg == main_id, iterations=2)
        alpha = np.where(keep_mask, alpha, 0.0)

    # Despill ONLY ultra-neon edge fringe (within 2.5px of exterior), leaving interior sage/leaf green untouched!
    solid = (alpha > 0.94) & (~near_bg | (excess < 68.0))
    dist_in = ndimage.distance_transform_edt(solid)
    clean_seed = solid & (dist_in >= 3.0)
    if np.count_nonzero(clean_seed) < 16:
        clean_seed = alpha > 0.5
    _, nidx = ndimage.distance_transform_edt(~clean_seed, return_indices=True)
    nr, ng, nb = r[nidx[0], nidx[1]], g[nidx[0], nidx[1]], b[nidx[0], nidx[1]]
    aa_w = np.where((alpha > 0.0) & (dist_in < 2.2), np.clip((0.96 - alpha) / 0.45, 0.0, 1.0), 0.0)
    # Also remove bright neon chartreuse rim (g > 185 & excess > 55) on outer 2.5px
    neon_rim = (alpha > 0.0) & (dist_in < 2.5) & (g > 180.0) & (excess > 52.0)
    w_blend = np.where(neon_rim, np.maximum(aa_w, 0.85), aa_w)

    r_out = r * (1.0 - w_blend) + nr * w_blend
    g_out = g * (1.0 - w_blend) + ng * w_blend
    b_out = b * (1.0 - w_blend) + nb * w_blend

    return np.stack(
        [
            np.clip(r_out, 0, 255),
            np.clip(g_out, 0, 255),
            np.clip(b_out, 0, 255),
            np.clip(alpha * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)


def fill_enclosed_battery_interior(cell_img: Image.Image) -> Image.Image:
    """For `pixel_srr_acc_4x3` cell (2,0) (1% battery bar): flood-fill enclosed neon-green interior
    inside the dark battery frame with dark charcoal #262B35 BEFORE green-screen keying!"""
    arr = np.asarray(cell_img.convert("RGB"), dtype=np.uint8).copy()
    r, g, b = arr[..., 0].astype(np.float32), arr[..., 1].astype(np.float32), arr[..., 2].astype(np.float32)
    is_green = (g > 140.0) & ((g - np.maximum(r, b)) > 55.0)
    border = np.zeros_like(is_green)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    lbl, _ = ndimage.label(is_green)
    border_labels = set(np.unique(lbl[border])) - {0}
    enclosed_green = is_green & (~np.isin(lbl, list(border_labels)))
    # Also slightly dilate 1px into green JPEG fringe inside the battery cavity
    enclosed_fill = ndimage.binary_dilation(enclosed_green, iterations=1) & (g > 105.0) & ((g - np.maximum(r, b)) > 20.0)
    arr[enclosed_fill] = (38, 43, 53)
    return Image.fromarray(arr, mode="RGB")


def crop_grid_cell(img: Image.Image, cols: int, rows: int, col: int, row: int, margin: int = 4) -> Image.Image:
    w, h = img.size
    cw, ch = w / float(cols), h / float(rows)
    x0 = max(0, int(round(col * cw)) + margin)
    y0 = max(0, int(round(row * ch)) + margin)
    x1 = min(w, int(round((col + 1) * cw)) - margin)
    y1 = min(h, int(round((row + 1) * ch)) - margin)
    return img.crop((x0, y0, x1, y1))


# =============================================================================
# Shared Accessory Extraction & Rig Helpers
# =============================================================================


class AccessoryBank:
    def __init__(self) -> None:
        self.sheets: dict[str, tuple[Image.Image, int, int, Literal["green", "magenta"]]] = {
            "wc_ur": (Image.open(find_latest("watercolor_ur_acc_3x2_*.jpg")).convert("RGB"), 3, 2, "green"),
            "wc_ssr": (Image.open(find_latest("watercolor_ssr_acc_2x1_*.jpg")).convert("RGB"), 2, 1, "green"),
            "wc_srr": (Image.open(find_latest("watercolor_srr_acc_4x3_fixed_*.jpg")).convert("RGB"), 4, 3, "green"),
            "wc_crowns": (Image.open(find_latest("watercolor_soft_crowns_3x2_*.jpg")).convert("RGB"), 3, 2, "green"),
            "wc_wraps": (Image.open(find_latest("watercolor_34_wraps_4x2_*.jpg")).convert("RGB"), 4, 2, "green"),
            "px_ur": (Image.open(find_latest("pixel_ur_acc_3x2_*.jpg")).convert("RGB"), 3, 2, "magenta"),
            "px_ssr": (Image.open(find_latest("pixel_ssr_acc_2x2_*.jpg")).convert("RGB"), 2, 2, "magenta"),
            "px_srr": (Image.open(find_latest("pixel_srr_acc_4x3_*.jpg")).convert("RGB"), 4, 3, "green"),
        }
        self._cache: dict[tuple[str, int, int, str, bool, bool], np.ndarray] = {}

    def extract_raw(
        self,
        sheet_key: str,
        col: int,
        row: int,
        style: Literal["journal", "pixel"],
        leaf_safe: bool = False,
        battery_fix: bool = False,
    ) -> np.ndarray:
        ck = (sheet_key, col, row, style, leaf_safe, battery_fix)
        if ck in self._cache:
            return self._cache[ck].copy()
        img, cols, rows, bg_mode = self.sheets[sheet_key]
        cell = crop_grid_cell(img, cols, rows, col, row, margin=6)
        if battery_fix:
            cell = fill_enclosed_battery_interior(cell)
        if bg_mode == "magenta":
            keyed = chroma_key_magenta(cell, style, keep_all_components=True)
        elif leaf_safe:
            keyed = chroma_key_leaf_safe_green(cell, keep_all_components=True)
        else:
            keyed = chroma_key_universal(cell, style, keep_all_components=True)
            if style == "journal":
                keyed = despill_green_clean(keyed, "journal")
        keyed = remove_tiny_specks(keyed, min_pixels=14)
        self._cache[ck] = keyed
        return keyed.copy()

    def fit_slot(
        self,
        slot: Literal["head", "neck"],
        sheet_key: str,
        col: int,
        row: int,
        style: Literal["journal", "pixel"],
        scale: float = 0.88,
        anchor: Literal["center", "bottom", "top"] | None = None,
        leaf_safe: bool = False,
        battery_fix: bool = False,
        trim_top_frac: float = 0.0,
        peel_pixel_outline: bool = True,
        y_shift: int = 0,
        rotate_deg: float = 0.0,
        shadow_rgb: tuple[int, int, int] | None = None,
    ) -> np.ndarray:
        raw = self.extract_raw(sheet_key, col, row, style, leaf_safe=leaf_safe, battery_fix=battery_fix)
        if trim_top_frac > 0.0:
            _, ay0, _, ay1 = get_tight_bbox(raw, thresh=20)
            cut_y = ay0 + int(round((ay1 - ay0) * trim_top_frac))
            raw[:cut_y, :, 3] = 0
        if rotate_deg != 0.0 and style == "journal":
            rx0, ry0, rx1, ry1 = get_tight_bbox(raw, thresh=14)
            rot_im = Image.fromarray(raw[ry0:ry1, rx0:rx1], mode="RGBA").rotate(
                rotate_deg, resample=Image.Resampling.BICUBIC, expand=True
            )
            raw = np.asarray(rot_im, dtype=np.uint8)

        target_size = ACCESSORY_HEAD_SIZE if slot == "head" else ACCESSORY_NECK_SIZE
        tw, th = target_size
        pad_x = max(1, int(round(tw * (1.0 - scale) * 0.5)))
        pad_y = max(1, int(round(th * (1.0 - scale) * 0.5)))
        default_anchor: Literal["center", "bottom", "top"] = "bottom" if slot == "head" else "top"
        use_anchor = anchor or default_anchor
        fitted, _ = fit_rgba_into_target_bbox(
            raw, target_size, (pad_x, pad_y, tw - pad_x, th - pad_y), style, anchor=use_anchor
        )
        if y_shift != 0:
            shifted = np.zeros_like(fitted)
            if y_shift > 0:
                shifted[y_shift:, :] = fitted[:-y_shift, :]
            else:
                shifted[:y_shift, :] = fitted[-y_shift:, :]
            fitted = shifted

        if style == "journal":
            fitted = soften_watercolor_accessory(fitted)
            if shadow_rgb is not None:
                fitted = add_watercolor_contact_shadow(fitted, shadow_rgb)
        elif style == "pixel":
            # Crisp binary alpha + clean 10-color quantization + optional exterior dark outline peel
            fitted = quantize_adaptive_pixel(fitted, max_colors=12)
            if peel_pixel_outline:
                fitted = flood_peel_exterior_outline(fitted, max_iters=2, dark_lum_thresh=38.0)
            fitted = remove_tiny_specks(fitted, min_pixels=8)
        return fitted


def soften_watercolor_accessory(rgba: np.ndarray) -> np.ndarray:
    """Harmonize a watercolor accessory into soft lineless storybook gouache (no harsh clipart edges)."""
    arr = rgba.astype(np.float32).copy()
    fg = arr[..., 3] > 16.0
    if not np.any(fg):
        return rgba
    # Gently lift overly dark ink pixels so linework melts into soft watercolor warmth
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    too_dark = fg & (lum < 58.0)
    if np.any(too_dark):
        lift = np.clip((58.0 - lum) / 58.0, 0.0, 1.0) * 0.32
        arr[..., 0] = np.where(too_dark, arr[..., 0] * (1.0 - lift) + 82.0 * lift, arr[..., 0])
        arr[..., 1] = np.where(too_dark, arr[..., 1] * (1.0 - lift) + 74.0 * lift, arr[..., 1])
        arr[..., 2] = np.where(too_dark, arr[..., 2] * (1.0 - lift) + 70.0 * lift, arr[..., 2])
    # Subtle 1.2px soft painterly edge feather
    dist_in = ndimage.distance_transform_edt(fg)
    edge_soft = np.clip(dist_in / 1.4, 0.0, 1.0)
    arr[..., 3] *= np.where(dist_in < 1.4, 0.55 + 0.45 * edge_soft, 1.0)
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def add_watercolor_contact_shadow(
    rgba: np.ndarray,
    shadow_rgb: tuple[int, int, int] = (112, 84, 62),
    strength: float = 0.30,
) -> np.ndarray:
    """Paint a soft feathered watercolor contact shadow directly beneath the base of a headpiece
    so it rests physically nested into the cat's crown fur instead of floating like an emoji."""
    h, w = rgba.shape[:2]
    fg = rgba[..., 3] > 28
    if not np.any(fg):
        return rgba
    x0, y0, x1, y1 = get_tight_bbox(rgba, thresh=28)
    bw = max(6.0, float(x1 - x0))
    bh = max(4.0, float(y1 - y0))
    cx = (x0 + x1) * 0.5
    cy = min(float(h - 2), float(y1) - bh * 0.08)
    rx = bw * 0.44
    ry = max(2.2, min(5.0, bh * 0.14))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d2 = ((xx - cx) / max(1.0, rx)) ** 2 + ((yy - cy) / max(1.0, ry)) ** 2
    sh_a = np.clip(1.0 - d2, 0.0, 1.0)
    sh_a = sh_a * sh_a * strength
    sh_a = ndimage.gaussian_filter(sh_a, sigma=1.4)

    # Composite foreground OVER soft contact shadow (premultiplied-safe standard src-over)
    fg_a = rgba[..., 3].astype(np.float32) / 255.0
    fg_rgb = rgba[..., :3].astype(np.float32)
    sh_col = np.array(shadow_rgb, dtype=np.float32)[None, None, :]

    out_a = fg_a + sh_a * (1.0 - fg_a)
    safe_a = np.maximum(out_a, 1e-5)
    out_rgb = (fg_rgb * fg_a[..., None] + sh_col * (sh_a * (1.0 - fg_a))[..., None]) / safe_a[..., None]

    out = np.zeros_like(rgba)
    out[..., :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(np.round(out_a * 255.0), 0, 255).astype(np.uint8)
    return out


def crop_3x1_cell(img: Image.Image, col: int, margin: int = 4) -> Image.Image:
    w, h = img.size
    cw = w / 3.0
    x0 = max(0, int(round(col * cw)) + margin)
    x1 = min(w, int(round((col + 1) * cw)) - margin)
    return img.crop((x0, margin, x1, h - margin))


def bake_overlay_with_shadow(
    base_rgba: np.ndarray,
    overlay_rgba: np.ndarray,
    center_xy: tuple[float, float],
    target_w_frac: float,
    rotate_deg: float = 0.0,
    shadow_rgb: tuple[int, int, int] = (92, 68, 52),
    shadow_alpha: float = 0.28,
    shadow_dy: int = 3,
    clip_to_base_dilate: int = 2,
    feather_top_frac: float = 0.0,
) -> np.ndarray:
    """Naturally paint a soft watercolor accessory directly onto a cat body/ear/card part
    with multiply cast shadow on the fur and soft silhouette clipping."""
    bh, bw = base_rgba.shape[:2]
    ox0, oy0, ox1, oy1 = get_tight_bbox(overlay_rgba, thresh=14)
    ov_crop = Image.fromarray(overlay_rgba[oy0:oy1, ox0:ox1], mode="RGBA")
    tw = max(4, int(round(bw * target_w_frac)))
    th = max(4, int(round(tw * (ov_crop.height / max(1, ov_crop.width)))))
    ov_rs = ov_crop.resize((tw, th), Image.Resampling.LANCZOS)
    if rotate_deg != 0.0:
        ov_rs = ov_rs.rotate(rotate_deg, resample=Image.Resampling.BICUBIC, expand=True)
    ov_soft = Image.fromarray(soften_watercolor_accessory(np.asarray(ov_rs, dtype=np.uint8)), mode="RGBA")

    layer = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    px = int(round(bw * center_xy[0] - ov_soft.width * 0.5))
    py = int(round(bh * center_xy[1] - ov_soft.height * 0.5))
    layer.paste(ov_soft, (px, py))
    lay_arr = np.asarray(layer, dtype=np.float32)

    if feather_top_frac > 0.0:
        ys = np.where(lay_arr[..., 3] > 16)[0]
        if len(ys) > 0:
            y_min, y_max = int(ys.min()), int(ys.max())
            span = max(3.0, (y_max - y_min) * feather_top_frac)
            yy = np.arange(bh, dtype=np.float32)[:, None]
            ramp = np.clip((yy - y_min) / span, 0.0, 1.0)
            lay_arr[..., 3] *= ramp

    base_fg = base_rgba[..., 3] > 20
    if clip_to_base_dilate >= 0 and np.any(base_fg):
        allowed = (
            ndimage.binary_dilation(base_fg, iterations=clip_to_base_dilate)
            if clip_to_base_dilate > 0
            else base_fg
        )
        soft_clip = ndimage.gaussian_filter(allowed.astype(np.float32), sigma=0.8)
        lay_arr[..., 3] *= np.clip(soft_clip * 1.15, 0.0, 1.0)

    # Soft cast shadow shifted down onto opaque base fur only
    sh_mask = np.zeros((bh, bw), dtype=np.float32)
    if shadow_dy > 0 and shadow_dy < bh:
        sh_mask[shadow_dy:, :] = lay_arr[:-shadow_dy, :, 3] / 255.0
    else:
        sh_mask = lay_arr[..., 3] / 255.0
    sh_mask = ndimage.gaussian_filter(sh_mask, sigma=max(1.2, bw * 0.012)) * shadow_alpha
    sh_mask *= base_rgba[..., 3].astype(np.float32) / 255.0

    out_rgb = base_rgba[..., :3].astype(np.float32)
    out_a = base_rgba[..., 3].astype(np.float32) / 255.0
    sh_col = np.array(shadow_rgb, dtype=np.float32)[None, None, :]
    # Multiply-blend soft shadow onto fur
    out_rgb = out_rgb * (1.0 - sh_mask[..., None]) + (out_rgb * (sh_col / 255.0) * 1.15) * sh_mask[..., None]

    # Src-over composite accessory onto shadow-grounded fur
    sa = lay_arr[..., 3] / 255.0
    fin_a = sa + out_a * (1.0 - sa)
    safe_a = np.maximum(fin_a, 1e-5)
    fin_rgb = (lay_arr[..., :3] * sa[..., None] + out_rgb * (out_a * (1.0 - sa))[..., None]) / safe_a[..., None]

    out = np.zeros_like(base_rgba)
    out[..., :3] = np.clip(np.round(fin_rgb), 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(np.round(fin_a * 255.0), 0, 255).astype(np.uint8)
    return out


def quantize_adaptive_pixel(rgba: np.ndarray, max_colors: int = 16) -> np.ndarray:
    """Quantize an RGBA pixel sprite into <= max_colors crisp opaque retro colors (zero blurry gradients)."""
    out = rgba.copy()
    fg = out[..., 3] >= 128
    out[~fg] = (0, 0, 0, 0)
    if np.count_nonzero(fg) < 8:
        return out

    # Collect foreground RGB pixels into a compact 1D strip for PIL MEDIANCUT quantization
    pts = out[fg, :3]
    n = pts.shape[0]
    side = int(np.ceil(np.sqrt(n)))
    buf = np.zeros((side * side, 3), dtype=np.uint8)
    buf[:n] = pts
    buf[n:] = pts[0]
    strip_img = Image.fromarray(buf.reshape(side, side, 3), mode="RGB")
    q_img = strip_img.quantize(colors=max_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal_raw = q_img.getpalette()[: max_colors * 3]
    pal = np.array(pal_raw, dtype=np.float32).reshape(-1, 3)
    # Deduplicate palette entries
    pal = np.unique(np.round(pal), axis=0).astype(np.float32)
    return quantize_to_palette(out, pal)


def build_adaptive_sheet_palette(
    parts_raw: dict[str, np.ndarray],
    max_colors: int = 15,
    extra_colors: list[tuple[int, int, int]] | None = None,
) -> np.ndarray:
    """Build a unified discrete retro palette (<= 16 colors) from all parts of an AI pixel sheet."""
    samples: list[np.ndarray] = []
    for aid, arr in parts_raw.items():
        fg = arr[..., 3] >= 160
        if np.any(fg):
            pts = arr[fg, :3]
            # Weight eyes/head slightly higher so iris/blush colors are never dropped by median cut
            repeat = 2 if aid in ("0:800", "0:801") else 1
            for _ in range(repeat):
                samples.append(pts)
    all_pts = np.concatenate(samples, axis=0)
    if len(all_pts) > 60000:
        step = len(all_pts) // 60000
        all_pts = all_pts[::step]
    side = int(np.ceil(np.sqrt(len(all_pts))))
    buf = np.zeros((side * side, 3), dtype=np.uint8)
    buf[: len(all_pts)] = all_pts
    buf[len(all_pts) :] = all_pts[0]
    q_img = Image.fromarray(buf.reshape(side, side, 3), mode="RGB").quantize(
        colors=max_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    pal = np.array(q_img.getpalette()[: max_colors * 3], dtype=np.float32).reshape(-1, 3)
    extras = [[255.0, 255.0, 255.0]]
    if extra_colors:
        extras.extend([[float(c[0]), float(c[1]), float(c[2])] for c in extra_colors])
    pal = np.vstack([pal, np.array(extras, dtype=np.float32)])
    pal = np.unique(np.round(pal), axis=0).astype(np.float32)
    return pal


def make_discrete_pixel_far_leg(near_leg: np.ndarray, palette: np.ndarray, mult: float = 0.87) -> np.ndarray:
    """Create a 2.5D depth-shaded far leg using discrete palette colors (max 1 darker step per color)."""
    out = near_leg.copy()
    fg = out[..., 3] >= 128
    out[~fg] = (0, 0, 0, 0)
    if not np.any(fg):
        return out
    # Map each unique near-leg color to a slightly darkened version snapped to palette (or darkened discrete shade)
    dark_pal = np.clip(np.round(palette * mult), 0, 255).astype(np.float32)
    combined_pal = np.unique(np.vstack([palette, dark_pal]), axis=0)
    pts = out[fg, :3].astype(np.float32) * mult
    diff = pts[:, None, :] - combined_pal[None, :, :]
    d2 = diff[..., 0] ** 2 + diff[..., 1] ** 2 + diff[..., 2] ** 2
    idx = np.argmin(d2, axis=1)
    out[fg, :3] = np.round(combined_pal[idx]).astype(np.uint8)
    out[fg, 3] = 255
    return out


def render_clean_sit_avatar(
    rig_data: dict,
    atlas_arr: np.ndarray,
    style: Literal["journal", "pixel"],
    outline_rgb: tuple[int, int, int] | None,
    out_path: Path,
    include_shadow: bool = True,
    max_dim: int = 300,
) -> None:
    """Render `public/nook/cats/<code>/sit.webp` directly from the compiled V7 rig `Sit` pose."""
    atl = atlas_arr.copy()
    if not include_shadow:
        ax, ay, tw, th = rig_data["atlas"]["rects"]["__shadow_0:250"]
        atl[max(0, ay - 3) : ay + th + 3, max(0, ax - 3) : ax + tw + 3] = 0

    if style == "pixel":
        p1 = rasterize_rig_exact(rig_data, atl, "Sit", 20.0, "pixel", 0.74, 112, 109, happy=False)
        im_672 = pixel_postpass_112_to_672(p1, outline_rgb or (43, 32, 26))
        # Downsample cleanly by exact 2x -> 336x328 (3px per logical pixel), tight crop with 4px pad
        im_3x = im_672.resize((336, 328), Image.Resampling.NEAREST)
        arr = np.asarray(im_3x, dtype=np.uint8)
        x0, y0, x1, y1 = get_tight_bbox(arr, thresh=128)
        pad = 6
        crop = im_3x.crop((max(0, x0 - pad), max(0, y0 - pad), min(arr.shape[1], x1 + pad), min(arr.shape[0], y1 + pad)))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        crop.save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    else:
        im_672 = render_pose_rgba(rig_data, atl, "journal", 0.72, None, "Sit", 20.0, False)
        arr = np.asarray(im_672, dtype=np.uint8)
        x0, y0, x1, y1 = get_tight_bbox(arr, thresh=10)
        pad = 8
        crop = im_672.crop((max(0, x0 - pad), max(0, y0 - pad), min(arr.shape[1], x1 + pad), min(arr.shape[0], y1 + pad)))
        cw, ch = crop.size
        sc = min(1.0, max_dim / float(max(cw, ch)))
        resized = crop.resize((max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))), Image.Resampling.LANCZOS)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        resized.save(out_path, format="WEBP", quality=90, method=6)


def save_hero_card(
    src_path: Path,
    out_path: Path,
    style: Literal["journal", "pixel"],
    bg_mode: Literal["green", "magenta"] = "green",
    leaf_safe: bool = False,
) -> None:
    """Chroma-key and save a hero AI UR/SSR card portrait to `public/nook/cats/<code>/card.webp`."""
    img = Image.open(src_path).convert("RGB")
    if bg_mode == "magenta":
        keyed = chroma_key_magenta(img, style, keep_all_components=True)
    elif leaf_safe:
        keyed = chroma_key_leaf_safe_green(img, keep_all_components=True)
    else:
        keyed = chroma_key_universal(img, style, keep_all_components=True)
        if style == "journal":
            keyed = despill_green_clean(keyed, "journal")

    keyed = remove_tiny_specks(keyed, min_pixels=20)
    x0, y0, x1, y1 = get_tight_bbox(keyed, thresh=14 if style == "journal" else 128)
    pad = 8
    h, w = keyed.shape[:2]
    crop = keyed[max(0, y0 - pad) : min(h, y1 + pad), max(0, x0 - pad) : min(w, x1 + pad)]

    out_path.parent.mkdir(parents=True, exist_ok=True)
    if style == "pixel":
        # Clean crisp nearest-neighbor downscale to <= 288px max dim + lossless WebP
        crop_im = Image.fromarray(crop, mode="RGBA")
        cw, ch = crop_im.size
        sc = min(1.0, 288.0 / float(max(cw, ch)))
        nw, nh = max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))
        resized = crop_im.resize((nw, nh), Image.Resampling.NEAREST)
        r_arr = np.asarray(resized, dtype=np.uint8).copy()
        r_arr[r_arr[..., 3] < 128] = (0, 0, 0, 0)
        r_arr[r_arr[..., 3] >= 128, 3] = 255
        # Quantize slightly to clean JPEG noise on flat retro pixel blocks (keep rich 32-color hero card palette!)
        r_arr = quantize_adaptive_pixel(r_arr, max_colors=32)
        Image.fromarray(r_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    else:
        crop_im = Image.fromarray(crop, mode="RGBA")
        cw, ch = crop_im.size
        sc = min(1.0, 520.0 / float(max(cw, ch)))
        nw, nh = max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))
        resized = crop_im.resize((nw, nh), Image.Resampling.LANCZOS)
        resized.save(out_path, format="WEBP", quality=90, method=6)


# =============================================================================
# Part A1: Hero AI Watercolor Compiler (3 UR + 2 SSR)
# =============================================================================


@dataclass(frozen=True)
class HeroWatercolorSpec:
    code: str
    card_glob: str
    sheet_a_glob: str
    sheet_b_glob: str
    wear_3x1_glob: str
    far_leg_tint: tuple[float, float, float]
    # (sheet_key, col, row, scale, leaf_safe, y_shift, rotate_deg, shadow_rgb)
    head_acc: tuple[str, int, int, float, bool, int, float, tuple[int, int, int]]
    card_leaf_safe: bool = False
    use_wear_torso: bool = True


HERO_WATERCOLOR_SPECS: list[HeroWatercolorSpec] = [
    HeroWatercolorSpec(
        code="journal_naitanglong",
        card_glob="journal_naitanglong_card_*.jpg",
        sheet_a_glob="journal_naitanglong_sheet_a_*.jpg",
        sheet_b_glob="journal_naitanglong_sheet_b_*.jpg",
        wear_3x1_glob="journal_naitanglong_wear_3x1_*.jpg",
        far_leg_tint=(0.94, 0.87, 0.74),
        head_acc=("wc_crowns", 0, 0, 0.96, False, 1, 0.0, (162, 108, 48)),
    ),
    HeroWatercolorSpec(
        code="journal_jingxun",
        card_glob="journal_jingxun_card_*.jpg",
        sheet_a_glob="journal_jingxun_sheet_a_*.jpg",
        sheet_b_glob="journal_jingxun_sheet_b_*.jpg",
        wear_3x1_glob="journal_jingxun_wear_3x1_*.jpg",
        far_leg_tint=(0.86, 0.88, 0.94),
        head_acc=("wc_crowns", 1, 0, 0.84, False, -2, 0.0, (48, 72, 130)),
        # Keep Jingxun's clean starry walking torso (the ribbon bow is already on its fluffy chest_ruff!)
        use_wear_torso=False,
    ),
    HeroWatercolorSpec(
        code="journal_tunju",
        card_glob="journal_tunju_card_*.jpg",
        sheet_a_glob="journal_tunju_sheet_a_*.jpg",
        sheet_b_glob="journal_tunju_sheet_b_*.jpg",
        wear_3x1_glob="journal_tunju_wear_3x1_*.jpg",
        far_leg_tint=(0.92, 0.86, 0.78),
        head_acc=("wc_ur", 2, 0, 0.76, True, 0, 0.0, (98, 60, 34)),
        card_leaf_safe=True,
    ),
    HeroWatercolorSpec(
        code="journal_qinghua",
        card_glob="journal_qinghua_card_*.jpg",
        sheet_a_glob="journal_qinghua_sheet_a_*.jpg",
        sheet_b_glob="journal_qinghua_sheet_b_*.jpg",
        wear_3x1_glob="journal_qinghua_wear_3x1_*.jpg",
        far_leg_tint=(0.91, 0.92, 0.96),
        head_acc=("wc_ssr", 0, 0, 0.72, False, 1, -5.0, (66, 92, 152)),
    ),
    HeroWatercolorSpec(
        code="journal_jiyue",
        card_glob="journal_jiyue_card_*.jpg",
        sheet_a_glob="journal_jiyue_sheet_a_*.jpg",
        sheet_b_glob="journal_jiyue_sheet_b_*.jpg",
        wear_3x1_glob="journal_jiyue_wear_3x1_*.jpg",
        far_leg_tint=(0.90, 0.91, 0.96),
        head_acc=("wc_crowns", 2, 0, 0.74, False, 0, 0.0, (76, 94, 138)),
    ),
]


def compile_hero_watercolor(
    spec: HeroWatercolorSpec,
    study_rig: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
    acc_bank: AccessoryBank,
) -> np.ndarray:
    assert spec.code not in PROTECTED_GOLD_CATS
    img_a = Image.open(find_latest(spec.sheet_a_glob)).convert("RGB")
    img_b = Image.open(find_latest(spec.sheet_b_glob)).convert("RGB")
    img_wear = Image.open(find_latest(spec.wear_3x1_glob)).convert("RGB")
    parts: dict[str, np.ndarray] = {}

    def key_cell(im: Image.Image, keep_all: bool = False) -> np.ndarray:
        k = chroma_key_universal(im, "journal", keep_all_components=keep_all)
        k = despill_green_clean(k, "journal")
        return remove_tiny_specks(k, min_pixels=20)

    # Sheet A: (0,0) head_open, (1,0) head_happy, (0,1) ear_L, (1,1) ear_R, (2,1) pose_sleep
    parts["0:800"], head_scale = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_a, 0, 0)), *nuomi_info["0:800"], "journal", anchor="bottom"
    )
    parts["0:801"], _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_a, 1, 0)),
        *nuomi_info["0:801"],
        "journal",
        anchor="bottom",
        uniform_scale_override=head_scale,
    )
    # Integrated ChestRuff from `wear_3x1` col 1 (draped naturally beneath the fluffy chin!)
    ruff_fit, _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x1_cell(img_wear, 1), keep_all=True), *nuomi_info["0:815"], "journal", anchor="center"
    )
    parts["0:815"] = soften_watercolor_chest_ruff(ruff_fit)
    el_fit, _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_a, 0, 1), keep_all=True), *nuomi_info["0:802"], "journal", anchor="bottom"
    )
    parts["0:802"] = feather_watercolor_ear_l_base(el_fit)
    parts["0:803"], _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_a, 1, 1)), *nuomi_info["0:803"], "journal", anchor="bottom"
    )
    parts["0:812"], _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_a, 2, 1), keep_all=True), *nuomi_info["0:812"], "journal", anchor="bottom"
    )

    # Sheet B + Integrated Wear 3x1: torso (col 0) & sit_torso_b (col 2) natively wearing collar/shawl/towel!
    torso_src = crop_3x1_cell(img_wear, 0) if spec.use_wear_torso else crop_3x2_cell(img_b, 0, 0)
    parts["0:804"], _ = fit_rgba_into_target_bbox(
        key_cell(torso_src, keep_all=True), *nuomi_info["0:804"], "journal", anchor="center"
    )
    lfl, _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_b, 1, 0)), *nuomi_info["0:806"], "journal", anchor="bottom"
    )
    parts["0:806"] = feather_leg_top(lfl, fade_frac=0.14)
    lbl, _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_b, 2, 0)), *nuomi_info["0:807"], "journal", anchor="bottom"
    )
    parts["0:807"] = feather_leg_top(lbl, fade_frac=0.14)
    parts["0:805"] = fit_tail_bottom_right(key_cell(crop_3x2_cell(img_b, 0, 1)), *nuomi_info["0:805"], "journal")
    parts["0:816"], _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x1_cell(img_wear, 2), keep_all=True), *nuomi_info["0:816"], "journal", anchor="bottom"
    )
    parts["0:817"], _ = fit_rgba_into_target_bbox(
        key_cell(crop_3x2_cell(img_b, 2, 1)), *nuomi_info["0:817"], "journal", anchor="bottom"
    )

    parts["0:808"] = make_far_leg(parts["0:806"], spec.far_leg_tint, "journal")
    parts["0:809"] = make_far_leg(parts["0:807"], spec.far_leg_tint, "journal")
    parts["__shadow_0:250"] = shadow_arr

    # Delicate shadow-grounded watercolor crown; ZERO floating NeckAccessoryImg sticker!
    h_sk, h_c, h_r, h_sc, h_ls, h_ys, h_rot, h_sh = spec.head_acc
    parts[ACCESSORY_HEAD_ID] = acc_bank.fit_slot(
        "head",
        h_sk,
        h_c,
        h_r,
        "journal",
        scale=h_sc,
        leaf_safe=h_ls,
        y_shift=h_ys,
        rotate_deg=h_rot,
        shadow_rgb=h_sh,
    )
    parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    out_atlas = pack_atlas(spec.code, parts, study_rig)
    atlas_arr = np.asarray(Image.open(out_atlas).convert("RGBA"), dtype=np.uint8)

    save_hero_card(
        find_latest(spec.card_glob),
        CATS_DIR / spec.code / "card.webp",
        style="journal",
        bg_mode="green",
        leaf_safe=spec.card_leaf_safe,
    )
    render_clean_sit_avatar(
        study_rig, atlas_arr, "journal", None, CATS_DIR / spec.code / "sit.webp", include_shadow=True
    )
    print(f"  [HERO WC] {spec.code} -> integrated wear atlas + card + sit complete")
    return atlas_arr


# =============================================================================
# Part A2: Hero AI Pixel Compiler (3 UR + 3 SSR)
# =============================================================================


@dataclass(frozen=True)
class HeroPixelSpec:
    code: str
    card_glob: str
    sheet_glob: str
    bg_mode: Literal["green", "magenta"]
    outline_rgb: tuple[int, int, int]
    dark_lum_thresh: float
    body_fill: tuple[int, int, int, int]
    leg_contour: tuple[int, int, int, int]
    dark_coat: bool
    head_acc: tuple[str, int, int, float, int]  # (sheet_key, col, row, scale, y_shift)
    neck_acc: tuple[str, int, int, float, int, float]  # (sheet_key, col, row, scale, y_shift, trim_top_frac)
    extra_palette: tuple[tuple[int, int, int], ...] = ()
    protect_deep_patch_thresh: float | None = None


HERO_PIXEL_SPECS: list[HeroPixelSpec] = [
    HeroPixelSpec(
        code="pixel_zhihuan",
        card_glob="pixel_zhihuan_card_*.jpg",
        sheet_glob="pixel_zhihuan_sheet_4x3_*.jpg",
        bg_mode="magenta",
        outline_rgb=(23, 28, 38),
        dark_lum_thresh=26.0,
        body_fill=(244, 248, 252, 255),
        leg_contour=(195, 208, 224, 255),
        dark_coat=False,
        head_acc=("px_ur", 0, 0, 0.90, -2),
        neck_acc=("px_ur", 0, 1, 0.84, 0, 0.32),
        extra_palette=((45, 212, 191), (20, 184, 166), (248, 250, 252), (30, 36, 48)),
    ),
    HeroPixelSpec(
        code="pixel_taomang",
        card_glob="pixel_taomang_card_*.jpg",
        sheet_glob="pixel_taomang_sheet_4x3_*.jpg",
        bg_mode="green",
        outline_rgb=(45, 28, 21),
        dark_lum_thresh=46.0,
        body_fill=(217, 119, 87, 255),
        leg_contour=(168, 76, 48, 255),
        dark_coat=False,
        head_acc=("px_ur", 1, 0, 0.96, 0),
        neck_acc=("px_ur", 1, 1, 0.86, 0, 0.0),
        extra_palette=((251, 191, 36), (250, 243, 228), (217, 119, 87)),
    ),
    HeroPixelSpec(
        code="pixel_mibo",
        card_glob="pixel_mibo_card_*.jpg",
        sheet_glob="pixel_mibo_sheet_4x3_*.jpg",
        bg_mode="green",
        outline_rgb=(46, 28, 14),
        dark_lum_thresh=48.0,
        body_fill=(247, 181, 56, 255),
        leg_contour=(212, 128, 28, 255),
        dark_coat=False,
        head_acc=("px_ur", 2, 0, 0.96, 2),
        neck_acc=("px_ur", 2, 1, 0.88, 0, 0.0),
        extra_palette=((236, 72, 153), (244, 114, 182), (247, 181, 56), (255, 247, 224)),
    ),
    HeroPixelSpec(
        code="pixel_xingfa",
        card_glob="pixel_xingfa_card_*.jpg",
        sheet_glob="pixel_xingfa_sheet_4x3_*.jpg",
        bg_mode="green",
        outline_rgb=(27, 21, 48),
        dark_lum_thresh=36.0,
        body_fill=(74, 62, 116, 255),
        leg_contour=(122, 108, 168, 255),
        dark_coat=True,
        head_acc=("px_srr", 3, 0, 1.0, -4),
        neck_acc=("px_srr", 3, 1, 0.94, -2, 0.0),
        extra_palette=((253, 224, 71), (251, 191, 36), (176, 162, 216), (74, 62, 116)),
    ),
    HeroPixelSpec(
        code="pixel_lamian",
        card_glob="pixel_lamian_card_*.jpg",
        sheet_glob="pixel_lamian_sheet_4x3_*.jpg",
        bg_mode="green",
        outline_rgb=(44, 27, 18),
        dark_lum_thresh=50.0,
        body_fill=(253, 245, 230, 255),
        leg_contour=(222, 188, 152, 255),
        dark_coat=False,
        head_acc=("px_ssr", 0, 0, 0.96, 8),
        neck_acc=("px_ssr", 0, 1, 0.90, -2, 0.0),
        extra_palette=((217, 107, 56), (253, 245, 230), (244, 164, 168)),
    ),
    HeroPixelSpec(
        code="pixel_yuhang",
        card_glob="pixel_yuhang_card_*.jpg",
        sheet_glob="pixel_yuhang_sheet_4x3_*.jpg",
        bg_mode="green",
        outline_rgb=(30, 41, 59),
        dark_lum_thresh=52.0,
        body_fill=(238, 242, 248, 255),
        leg_contour=(186, 198, 216, 255),
        dark_coat=False,
        head_acc=("px_ssr", 1, 0, 0.98, 6),
        neck_acc=("px_ssr", 1, 1, 0.88, -2, 0.0),
        extra_palette=((249, 115, 22), (56, 189, 248), (238, 242, 248)),
    ),
]


def compile_hero_pixel(
    spec: HeroPixelSpec,
    pixel_rig: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
    acc_bank: AccessoryBank,
) -> np.ndarray:
    assert spec.code not in PROTECTED_GOLD_CATS
    sheet_img = Image.open(find_latest(spec.sheet_glob)).convert("RGB")
    sw, sh = sheet_img.size
    cw, ch = sw / 4.0, sh / 3.0

    # Pass 1: Key and align all 11 parts
    aligned_raw: dict[str, np.ndarray] = {}
    head_scale: float | None = None
    for col, row, aid in GRID_11_SLOTS:
        cell = sheet_img.crop(
            (int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch)))
        )
        if spec.bg_mode == "magenta":
            keyed = chroma_key_magenta(cell, "pixel", keep_all_components=False)
        else:
            keyed = chroma_key_universal(cell, "pixel", keep_all_components=False)

        t_sz, t_bb = nuomi_info[aid]
        if aid == "0:800":
            aligned, head_scale = fit_rgba_into_target_bbox(keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom")
        elif aid == "0:801":
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom", uniform_scale_override=head_scale
            )
        elif aid in ("0:802", "0:803"):
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, (3, 2, t_sz[0] - 3, t_sz[1] - 1), "pixel", anchor="bottom"
            )
        elif aid == "0:805":
            aligned = fit_tail_bottom_right(keyed, t_sz, t_bb, "pixel")
        elif aid in ("0:806", "0:807", "0:816", "0:812"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="bottom")
        else:
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="center")
        aligned_raw[aid] = aligned

    # Build unified 15-color retro palette for this hero pixel cat
    palette = build_adaptive_sheet_palette(aligned_raw, max_colors=14, extra_colors=list(spec.extra_palette))

    # Pass 2: Quantize, peel exterior outline so WebGL2 Pass 2 draws ONE crisp 1px silhouette!
    parts: dict[str, np.ndarray] = {}
    for _col, _row, aid in GRID_11_SLOTS:
        q = quantize_to_palette(aligned_raw[aid], palette)
        q = remove_tiny_specks(q, min_pixels=14)
        if aid in ("0:806", "0:807"):
            q = flood_peel_exterior_outline(
                q,
                max_iters=3,
                dark_lum_thresh=spec.dark_lum_thresh,
                protect_deep_patch_thresh=spec.protect_deep_patch_thresh,
            )
            q = clean_pixel_leg_v7(
                q, spec.body_fill, spec.leg_contour, spec.dark_lum_thresh, add_highlight_rim=spec.dark_coat
            )
        elif aid in ("0:800", "0:801"):
            q = flood_peel_exterior_outline(
                q,
                max_iters=4,
                dark_lum_thresh=spec.dark_lum_thresh,
                protect_deep_patch_thresh=spec.protect_deep_patch_thresh,
            )
            q = clean_pixel_head_chin(q, spec.body_fill, spec.dark_lum_thresh)
        else:
            q = flood_peel_exterior_outline(
                q,
                max_iters=4,
                dark_lum_thresh=spec.dark_lum_thresh,
                protect_deep_patch_thresh=spec.protect_deep_patch_thresh,
            )
        parts[aid] = remove_tiny_specks(q, min_pixels=10)

    parts["0:808"] = make_discrete_pixel_far_leg(parts["0:806"], palette, mult=0.86)
    parts["0:809"] = make_discrete_pixel_far_leg(parts["0:807"], palette, mult=0.86)
    parts["0:815"] = quantize_to_palette(
        extract_feathered_chest_ruff(parts["0:804"], nuomi_info["0:815"][0], "pixel", dark_coat=spec.dark_coat),
        palette,
    )
    parts["__shadow_0:250"] = shadow_arr

    h_sk, h_c, h_r, h_sc, h_ys = spec.head_acc
    n_sk, n_c, n_r, n_sc, n_ys, n_trim = spec.neck_acc
    parts[ACCESSORY_HEAD_ID] = acc_bank.fit_slot(
        "head",
        h_sk,
        h_c,
        h_r,
        "pixel",
        scale=h_sc,
        anchor="top" if spec.code == "pixel_xingfa" else "bottom",
        y_shift=h_ys,
        peel_pixel_outline=(spec.code != "pixel_xingfa"),
    )
    parts[ACCESSORY_NECK_ID] = acc_bank.fit_slot(
        "neck", n_sk, n_c, n_r, "pixel", scale=n_sc, y_shift=n_ys, trim_top_frac=n_trim, peel_pixel_outline=True
    )

    out_atlas = pack_atlas(spec.code, parts, pixel_rig)
    atlas_arr = np.asarray(Image.open(out_atlas).convert("RGBA"), dtype=np.uint8)

    save_hero_card(
        find_latest(spec.card_glob),
        CATS_DIR / spec.code / "card.webp",
        style="pixel",
        bg_mode=spec.bg_mode,
    )
    render_clean_sit_avatar(
        pixel_rig, atlas_arr, "pixel", spec.outline_rgb, CATS_DIR / spec.code / "sit.webp", include_shadow=True
    )
    print(f"  [HERO PX] {spec.code} -> atlas + card + sit complete")
    return atlas_arr


# =============================================================================
# Part B1: Procedural Watercolor N/R/SR Composer (12 Cats)
# =============================================================================


def extract_atlas_parts(atlas_path: Path, rig_data: dict) -> dict[str, np.ndarray]:
    arr = np.asarray(Image.open(atlas_path).convert("RGBA"), dtype=np.uint8)
    parts: dict[str, np.ndarray] = {}
    for aid, (ax, ay, tw, th) in rig_data["atlas"]["rects"].items():
        parts[aid] = arr[ay : ay + th, ax : ax + tw].copy()
    return parts


def ramp3(t: np.ndarray, c_dark: tuple[int, int, int], c_mid: tuple[int, int, int], c_hi: tuple[int, int, int]) -> np.ndarray:
    """Evaluate a 3-stop piecewise-linear painterly color ramp on normalized luminance `t in [0, 1]`."""
    t = np.clip(t, 0.0, 1.0)[..., None]
    d = np.array(c_dark, dtype=np.float32)
    m = np.array(c_mid, dtype=np.float32)
    h = np.array(c_hi, dtype=np.float32)
    lo = d + (m - d) * np.clip(t * 2.0, 0.0, 1.0)
    hi = m + (h - m) * np.clip((t - 0.5) * 2.0, 0.0, 1.0)
    return np.where(t < 0.5, lo, hi)


def detect_watercolor_features(
    rgba: np.ndarray,
    base_kind: Literal["nuomi", "guihua", "mianmian"],
    part_role: str,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Return soft continuous masks `(w_eye, w_pink, w_pattern, norm_lum)` preserving painterly watercolor texture."""
    arr = rgba.astype(np.float32)
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    fg = a > 18.0
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / max(1.0, float(w))
    ny = yy / max(1.0, float(h))

    # 1. Eye mask (dark brown pupils on head_open / card / pose_sleep — protect catchlights & mouth)
    w_eye = np.zeros((h, w), dtype=np.float32)
    if part_role in ("head_open", "card"):
        if part_role == "head_open":
            eye_roi = (ny >= 0.30) & (ny <= 0.68) & (nx >= 0.34) & (nx <= 0.90)
        else:
            # 520px sitting card portrait (nuomi / guihua)
            eye_roi = (ny >= 0.20) & (ny <= 0.38) & (nx >= 0.50) & (nx <= 0.94)
        # Eye brown/dark pixels have low lum (< 128) inside eye_roi; keep bright white catchlight untouched!
        eye_dark = fg & eye_roi & (lum < 130.0)
        # Exclude tiny nose/mouth lines by keeping connected components around the two eye ovals
        w_eye = np.where(eye_dark, np.clip((135.0 - lum) / 55.0, 0.0, 1.0), 0.0)

    # 2. Pink blush / nose / inner-ear mask (warm coral-peach: R strongly > G and G ~ B)
    #    Distinguish pink (G - B <= 18) from orange/caramel fur (G - B >= 25)!
    pink_score = (r - g) - np.maximum(0.0, (g - b) * 1.15)
    is_pink_area = np.ones((h, w), dtype=bool)
    if part_role == "head_open" or part_role == "head_happy":
        is_pink_area = (ny >= 0.44) & (ny <= 0.86) & (nx >= 0.25) & (nx <= 0.98)
    elif part_role in ("ear_L", "ear_R"):
        is_pink_area = (ny >= 0.16) & (ny <= 0.88) & (nx >= 0.12) & (nx <= 0.88)
    elif part_role == "card":
        is_pink_area = (ny <= 0.45) & (nx >= 0.32)
    elif part_role == "pose_sleep":
        is_pink_area = (ny >= 0.22) & (ny <= 0.82) & (nx >= 0.42)
    else:
        is_pink_area = np.zeros((h, w), dtype=bool)
    w_pink = np.where(fg & is_pink_area & (lum > 135.0), np.clip((pink_score - 12.0) / 26.0, 0.0, 1.0), 0.0)
    w_pink = np.where(w_eye > 0.25, 0.0, w_pink)

    # 3. Pattern mask (bicolor patches on nuomi; tabby stripes on guihua; zero on mianmian)
    #    Warm caramel/orange pigment has high `(r - b)` relative to neutral cream/white!
    warmth = r - b
    if base_kind == "nuomi":
        # Nuomi cream body has warmth ~ 25-48, lum ~ 215-248; caramel patches have warmth ~ 75-130, lum ~ 135-195
        patch_raw = (warmth - 56.0) / 36.0 + (212.0 - lum) / 68.0
        w_pattern = np.clip(patch_raw * 0.65, 0.0, 1.0)
        w_pattern = np.where((w_eye > 0.2) | (w_pink > 0.35), 0.0, w_pattern)
    elif base_kind == "guihua":
        # Guihua tabby stripes are darker, warmer amber bands (lum < 188, warmth > 95) vs lighter golden coat
        stripe_raw = (195.0 - lum) / 48.0 + (warmth - 92.0) / 55.0
        w_pattern = np.clip(stripe_raw * 0.55, 0.0, 1.0)
        # Keep guihua's white paws & chest ruff pure body (low warmth < 55)
        w_pattern = np.where((warmth < 58.0) | (w_eye > 0.2) | (w_pink > 0.35), 0.0, w_pattern)
    else:
        w_pattern = np.zeros((h, w), dtype=np.float32)

    # 4. Normalized luminance preserving full watercolor brush/paper shading
    if np.any(fg):
        fg_lums = lum[fg & (w_eye < 0.2)]
        if len(fg_lums) > 20:
            p_lo, p_hi = float(np.percentile(fg_lums, 4)), float(np.percentile(fg_lums, 97))
        else:
            p_lo, p_hi = 140.0, 248.0
    else:
        p_lo, p_hi = 140.0, 248.0
    span = max(24.0, p_hi - p_lo)
    norm_lum = np.clip((lum - p_lo) / span, 0.0, 1.0)

    return w_eye, w_pink, w_pattern, norm_lum


@dataclass(frozen=True)
class ProceduralWatercolorSpec:
    code: str
    base: Literal["nuomi", "guihua", "mianmian"]
    mode: Literal["solid", "bicolor", "tabby", "calico", "siamese", "silver_shaded", "tuxedo"]
    body_ramp: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]]  # dark, mid, hi
    patch_ramp: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]]
    patch2_ramp: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]] | None
    eye_rgb: tuple[int, int, int]
    far_leg_tint: tuple[float, float, float]
    # (sheet_key, col, row, scale, leaf_safe, y_shift, shadow_rgb, mode="crown"|"ear")
    head_acc: tuple[str, int, int, float, bool, int, tuple[int, int, int], str] | None = None
    # (sheet_key, col, row, scale, leaf_safe) -> 3/4 wrap baked natively onto sit_torso_b, chest_ruff, torso & card!
    neck_wrap: tuple[str, int, int, float, bool] | None = None
    cool_blush: bool = False


PROCEDURAL_WATERCOLOR_SPECS: list[ProceduralWatercolorSpec] = [
    # --- N (5 new) ---
    ProceduralWatercolorSpec(
        code="journal_naigai",
        base="nuomi",
        mode="bicolor",
        body_ramp=((220, 214, 206), (244, 240, 234), (255, 253, 249)),
        patch_ramp=((38, 35, 34), (58, 53, 51), (86, 80, 77)),
        patch2_ramp=None,
        eye_rgb=(70, 57, 46),
        far_leg_tint=(0.93, 0.92, 0.90),
    ),
    ProceduralWatercolorSpec(
        code="journal_lihua",
        base="guihua",
        mode="tabby",
        body_ramp=((168, 144, 114), (206, 182, 148), (235, 218, 190)),
        patch_ramp=((96, 74, 52), (128, 100, 72), (156, 128, 96)),
        patch2_ramp=None,
        eye_rgb=(90, 134, 66),
        far_leg_tint=(0.91, 0.88, 0.82),
    ),
    ProceduralWatercolorSpec(
        code="journal_huidou",
        base="mianmian",
        mode="solid",
        body_ramp=((132, 142, 154), (178, 186, 196), (218, 224, 232)),
        patch_ramp=((132, 142, 154), (178, 186, 196), (218, 224, 232)),
        patch2_ramp=None,
        eye_rgb=(218, 154, 48),
        far_leg_tint=(0.89, 0.90, 0.93),
        cool_blush=True,
    ),
    ProceduralWatercolorSpec(
        code="journal_heizhima",
        base="mianmian",
        mode="solid",
        body_ramp=((38, 36, 44), (62, 58, 70), (104, 98, 116)),
        patch_ramp=((38, 36, 44), (62, 58, 70), (104, 98, 116)),
        patch2_ramp=None,
        eye_rgb=(238, 182, 24),
        far_leg_tint=(0.84, 0.84, 0.88),
        cool_blush=True,
    ),
    ProceduralWatercolorSpec(
        code="journal_baixue",
        base="mianmian",
        mode="solid",
        body_ramp=((194, 184, 174), (236, 231, 224), (255, 254, 252)),
        patch_ramp=((194, 184, 174), (236, 231, 224), (255, 254, 252)),
        patch2_ramp=None,
        eye_rgb=(92, 74, 62),
        far_leg_tint=(0.94, 0.92, 0.90),
    ),
    # --- R (4 new, 1 baked 3/4 watercolor neck wrap each) ---
    ProceduralWatercolorSpec(
        code="journal_jiaotang",
        base="mianmian",
        mode="siamese",
        body_ramp=((222, 206, 184), (244, 234, 216), (253, 248, 238)),
        patch_ramp=((86, 56, 38), (118, 78, 54), (154, 112, 82)),
        patch2_ramp=None,
        eye_rgb=(59, 138, 208),
        far_leg_tint=(0.92, 0.88, 0.82),
        neck_wrap=("wc_wraps", 0, 0, 0.96, False),
    ),
    ProceduralWatercolorSpec(
        code="journal_wulan",
        base="nuomi",
        mode="bicolor",
        body_ramp=((224, 222, 218), (246, 244, 240), (255, 254, 251)),
        patch_ramp=((96, 112, 130), (132, 148, 166), (168, 182, 198)),
        patch2_ramp=None,
        eye_rgb=(217, 146, 43),
        far_leg_tint=(0.90, 0.91, 0.94),
        neck_wrap=("wc_wraps", 1, 0, 0.96, False),
        cool_blush=True,
    ),
    ProceduralWatercolorSpec(
        code="journal_shibing",
        base="nuomi",
        mode="calico",
        body_ramp=((226, 214, 196), (248, 240, 226), (255, 251, 242)),
        patch_ramp=((184, 82, 38), (218, 108, 56), (240, 142, 86)),
        patch2_ramp=((46, 40, 38), (68, 60, 56), (96, 86, 80)),
        eye_rgb=(74, 58, 44),
        far_leg_tint=(0.93, 0.89, 0.83),
        neck_wrap=("wc_wraps", 2, 0, 0.96, False),
    ),
    ProceduralWatercolorSpec(
        code="journal_shuangxue",
        base="mianmian",
        mode="silver_shaded",
        body_ramp=((194, 202, 214), (232, 237, 244), (252, 253, 255)),
        patch_ramp=((128, 138, 152), (164, 174, 188), (202, 210, 222)),
        patch2_ramp=None,
        eye_rgb=(58, 172, 122),
        far_leg_tint=(0.91, 0.92, 0.95),
        neck_wrap=("wc_wraps", 3, 0, 0.96, False),
        cool_blush=True,
    ),
    # --- SR (3 new, delicate soft crown/ear ornament + baked 3/4 watercolor neck wrap) ---
    ProceduralWatercolorSpec(
        code="journal_xingye",
        base="guihua",
        mode="tabby",
        body_ramp=((218, 188, 136), (242, 218, 172), (254, 244, 218)),
        patch_ramp=((174, 122, 46), (208, 154, 68), (232, 186, 104)),
        patch2_ramp=None,
        eye_rgb=(112, 76, 36),
        far_leg_tint=(0.93, 0.87, 0.76),
        head_acc=("wc_crowns", 0, 1, 0.64, False, 0, (124, 86, 38), "ear"),
        neck_wrap=("wc_wraps", 0, 1, 1.04, False),
    ),
    ProceduralWatercolorSpec(
        code="journal_mocha",
        base="nuomi",
        mode="bicolor",
        body_ramp=((216, 222, 206), (240, 244, 232), (252, 254, 247)),
        patch_ramp=((92, 124, 78), (124, 156, 108), (160, 188, 144)),
        patch2_ramp=None,
        eye_rgb=(68, 106, 58),
        far_leg_tint=(0.90, 0.92, 0.87),
        head_acc=("wc_crowns", 1, 1, 0.72, True, 0, (78, 98, 66), "crown"),
        neck_wrap=("wc_wraps", 1, 1, 0.96, False),
    ),
    ProceduralWatercolorSpec(
        code="journal_yantai",
        base="mianmian",
        mode="tuxedo",
        body_ramp=((36, 38, 48), (58, 62, 74), (96, 102, 118)),
        patch_ramp=((220, 216, 208), (244, 240, 234), (254, 252, 248)),
        patch2_ramp=None,
        eye_rgb=(218, 146, 52),
        far_leg_tint=(0.85, 0.86, 0.90),
        head_acc=("wc_crowns", 2, 1, 0.96, False, 2, (28, 30, 42), "crown"),
        neck_wrap=("wc_wraps", 2, 1, 0.96, False),
        cool_blush=True,
    ),
]


def shade_watercolor_part(
    rgba: np.ndarray,
    spec: ProceduralWatercolorSpec,
    part_role: str,
) -> np.ndarray:
    """Painterly watercolor coat recolor preserving brushwork, soft paper shadows, rosy blush & sparkling eyes."""
    w_eye, w_pink, w_pattern, norm_lum = detect_watercolor_features(rgba, spec.base, part_role)
    arr = rgba.astype(np.float32)
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / max(1.0, float(w))
    ny = yy / max(1.0, float(h))

    body_col = ramp3(norm_lum, *spec.body_ramp)
    patch_col = ramp3(norm_lum, *spec.patch_ramp)

    if spec.mode == "solid":
        out_rgb = body_col
    elif spec.mode in ("bicolor", "tabby"):
        wp = w_pattern[..., None]
        out_rgb = body_col * (1.0 - wp) + patch_col * wp
    elif spec.mode == "calico":
        # Split nuomi's caramel patches cleanly into warm persimmon (patch1) & ink charcoal (patch2)
        assert spec.patch2_ramp is not None
        patch2_col = ramp3(norm_lum, *spec.patch2_ramp)
        if part_role in ("ear_R", "torso", "sit_torso_b"):
            # Charcoal left saddle / right ear; persimmon on front/tail/left ear
            split = np.clip((0.52 - nx) * 4.5 + (0.48 - ny) * 2.5, 0.0, 1.0)
            if part_role == "ear_R":
                split = np.ones((h, w), dtype=np.float32)
        elif part_role == "head_open" or part_role == "head_happy":
            split = np.clip((nx - 0.56) * 5.0, 0.0, 1.0)
        elif part_role == "card":
            # Back left saddle + right ear charcoal, head left + tail persimmon
            in_back_saddle = (nx < 0.45) & (ny > 0.35) & (ny < 0.72)
            in_right_ear = (nx > 0.64) & (ny < 0.22)
            split = np.where(in_back_saddle | in_right_ear, 1.0, 0.0).astype(np.float32)
            split = ndimage.gaussian_filter(split, sigma=3.0)
        else:
            split = np.zeros((h, w), dtype=np.float32)
        mix_patch = patch_col * (1.0 - split[..., None]) + patch2_col * split[..., None]
        wp = w_pattern[..., None]
        out_rgb = body_col * (1.0 - wp) + mix_patch * wp
    elif spec.mode == "siamese":
        # Soft toasted-caramel points on ears, tail, lower paws, and muzzle mask!
        if part_role in ("ear_L", "ear_R"):
            pt = np.clip((0.88 - ny) * 1.4, 0.25, 0.95)
        elif part_role in ("tail", "sit_tail_b"):
            pt = np.clip(0.35 + (1.0 - nx) * 0.65, 0.25, 0.92)
        elif part_role in ("leg_fl", "leg_bl"):
            pt = np.clip((ny - 0.45) * 1.85, 0.0, 0.88)
        elif part_role in ("head_open", "head_happy"):
            # Soft oval Siamese muzzle mask around nose/eyes
            d2 = ((nx - 0.66) / 0.26) ** 2 + ((ny - 0.56) / 0.24) ** 2
            pt = np.clip(1.0 - d2, 0.0, 0.80)
        elif part_role == "sit_torso_b":
            pt = np.clip((ny - 0.68) * 2.5, 0.0, 0.78)
        elif part_role == "card":
            ear_l = np.clip(1.0 - (((nx - 0.45) / 0.14) ** 2 + ((ny - 0.16) / 0.14) ** 2), 0.0, 0.92)
            ear_r = np.clip(1.0 - (((nx - 0.80) / 0.12) ** 2 + ((ny - 0.10) / 0.12) ** 2), 0.0, 0.92)
            muzzle = np.clip(1.0 - (((nx - 0.76) / 0.17) ** 2 + ((ny - 0.29) / 0.12) ** 2), 0.0, 0.76)
            tail = np.clip(1.0 - (((nx - 0.26) / 0.26) ** 2 + ((ny - 0.84) / 0.18) ** 2), 0.0, 0.86)
            paws = np.clip(1.0 - (((nx - 0.72) / 0.22) ** 2 + ((ny - 0.92) / 0.10) ** 2), 0.0, 0.72)
            pt = np.maximum.reduce([ear_l, ear_r, muzzle, tail, paws])
        else:
            pt = np.zeros((h, w), dtype=np.float32)
        out_rgb = body_col * (1.0 - pt[..., None]) + patch_col * pt[..., None]
    elif spec.mode == "silver_shaded":
        # Pearl-white coat with soft cool silver-mist shading along top/back/ears/tail tips
        if part_role in ("ear_L", "ear_R", "tail", "sit_tail_b"):
            sh = np.clip((0.78 - ny) * 1.15, 0.15, 0.75)
        elif part_role in ("torso", "sit_torso_b", "pose_sleep"):
            sh = np.clip((0.55 - ny) * 1.35, 0.0, 0.68)
        elif part_role in ("head_open", "head_happy"):
            sh = np.clip((0.46 - ny) * 1.4, 0.0, 0.58)
        elif part_role == "card":
            sh = np.clip((0.44 - ny) * 1.1, 0.0, 0.55)
        else:
            sh = np.zeros((h, w), dtype=np.float32)
        out_rgb = body_col * (1.0 - sh[..., None]) + patch_col * sh[..., None]
    elif spec.mode == "tuxedo":
        # 乌云踏雪 (Ink charcoal body + snowy white chest ruff, white paw socks, white muzzle chin!)
        if part_role == "chest_ruff":
            wt = np.ones((h, w), dtype=np.float32)
        elif part_role in ("leg_fl", "leg_bl"):
            wt = np.clip((ny - 0.66) * 4.5, 0.0, 1.0)
        elif part_role == "sit_torso_b":
            chest_v = np.clip(1.0 - (((nx - 0.60) / 0.22) ** 2 + ((ny - 0.34) / 0.26) ** 2), 0.0, 1.0)
            paws = np.clip((ny - 0.78) * 5.0, 0.0, 1.0)
            wt = np.maximum(chest_v, paws)
        elif part_role in ("head_open", "head_happy"):
            chin = np.clip(1.0 - (((nx - 0.68) / 0.24) ** 2 + ((ny - 0.74) / 0.22) ** 2), 0.0, 1.0)
            wt = chin
        elif part_role == "card":
            chin = np.clip(1.0 - (((nx - 0.74) / 0.18) ** 2 + ((ny - 0.36) / 0.10) ** 2), 0.0, 1.0)
            chest = np.clip(1.0 - (((nx - 0.72) / 0.18) ** 2 + ((ny - 0.55) / 0.18) ** 2), 0.0, 1.0)
            paws = np.clip(1.0 - (((nx - 0.70) / 0.26) ** 2 + ((ny - 0.92) / 0.09) ** 2), 0.0, 1.0)
            wt = np.maximum.reduce([chin, chest, paws])
        else:
            wt = np.zeros((h, w), dtype=np.float32)
        out_rgb = body_col * (1.0 - wt[..., None]) + patch_col * wt[..., None]
    else:
        out_rgb = body_col

    # Preserve soft rosy blush / pink nose / inner ears (slightly subtler on dark coats)
    blush_target = np.array([232.0, 174.0, 176.0] if spec.cool_blush else [244.0, 184.0, 168.0], dtype=np.float32)
    blush_strength = 0.65 if spec.body_ramp[1][0] < 90 else 0.85
    # Keep original rosy hue while anchoring luminance nicely
    pink_rgb = arr[..., :3] * 0.55 + blush_target * 0.45
    out_rgb = out_rgb * (1.0 - w_pink[..., None] * blush_strength) + pink_rgb * (w_pink[..., None] * blush_strength)

    # Recolor eyes cleanly (tinted luminous iris with crisp dark center & white catchlight preserved!)
    if np.any(w_eye > 0.05):
        orig_lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        # Bright iris pixels (lum 45..125) take vivid eye_rgb; deepest pupil core stays rich dark shade of eye_rgb
        iris_factor = np.clip((orig_lum - 28.0) / 72.0, 0.25, 1.15)[..., None]
        eye_col = np.clip(np.array(spec.eye_rgb, dtype=np.float32) * iris_factor, 18, 252)
        out_rgb = out_rgb * (1.0 - w_eye[..., None]) + eye_col * w_eye[..., None]

    # Re-preserve pure white eye catchlights & delicate dark whiskers/smile on head_open/head_happy/pose_sleep
    orig_lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    if part_role in ("head_open", "head_happy", "pose_sleep", "card"):
        # Catchlights: bright pixels surrounded by eye dark
        near_eye = ndimage.binary_dilation(w_eye > 0.3, iterations=3)
        catchlight = near_eye & (orig_lum > 205.0)
        out_rgb[catchlight] = (255.0, 253.0, 250.0)
        # On dark coats (`heizhima`, `yantai`), keep happy `^ ^` closed eyes & smile softly luminous gold/cream so they read!
        if spec.body_ramp[1][0] < 90 and part_role in ("head_happy", "pose_sleep"):
            line_roi = (ny >= 0.32) & (ny <= 0.72) & (nx >= 0.34) & (nx <= 0.92)
            dark_lines = (arr[..., 3] > 120.0) & line_roi & (orig_lum < 120.0)
            out_rgb[dark_lines] = (232.0, 206.0, 152.0)

    out = np.zeros_like(rgba)
    out[..., :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    out[..., 3] = rgba[..., 3]
    return out


def composite_watercolor_card_accessories(
    card_rgba: np.ndarray,
    spec: ProceduralWatercolorSpec,
    acc_bank: AccessoryBank,
) -> np.ndarray:
    """Blend soft 3/4 watercolor neck wrap & delicate crown/ear ornament directly into a 520px watercolor card
    with multiply cast shadows, silhouette hugging, and chin-fur overlap (ZERO pasted-emoji look!)."""
    out = card_rgba.copy()
    ch, cw = out.shape[:2]

    if spec.neck_wrap is not None:
        sk, col, row, sc, ls = spec.neck_wrap
        wrap_raw = acc_bank.extract_raw(sk, col, row, "journal", leaf_safe=ls)
        # Curve naturally from back-left neck across front-right collarbone; scarf gets a little extra width
        is_scarf = (sk == "wc_wraps" and col == 0 and row == 1)
        out = bake_overlay_with_shadow(
            out,
            wrap_raw,
            center_xy=(0.64, 0.455 if is_scarf else 0.435),
            target_w_frac=(0.56 if is_scarf else 0.50) * sc,
            rotate_deg=4.0,
            shadow_rgb=(82, 64, 52),
            shadow_alpha=0.28,
            shadow_dy=6,
            clip_to_base_dilate=4,
            feather_top_frac=0.14,
        )
        # Re-composite the cat's fluffy chin/lower-cheek fur smoothly OVER the very top edge of the neck wrap
        # so the head rests physically ON TOP of the collar/scarf!
        yy, xx = np.mgrid[0:ch, 0:cw].astype(np.float32)
        chin_oval = ((xx / cw - 0.72) / 0.24) ** 2 + ((yy / ch - 0.34) / 0.105) ** 2
        chin_w = np.clip((1.0 - chin_oval) * 2.2, 0.0, 1.0) * (card_rgba[..., 3].astype(np.float32) / 255.0)
        out[..., :3] = np.clip(
            np.round(out[..., :3].astype(np.float32) * (1.0 - chin_w[..., None]) + card_rgba[..., :3].astype(np.float32) * chin_w[..., None]),
            0,
            255,
        ).astype(np.uint8)

    if spec.head_acc is not None:
        sk, col, row, sc, ls, _ys, sh_rgb, mode = spec.head_acc
        acc_raw = acc_bank.extract_raw(sk, col, row, "journal", leaf_safe=ls)
        if mode == "ear":
            # Tuck dainty ginkgo leaves cleanly by the left ear just like `journal_guihua`'s osmanthus blossoms!
            out = bake_overlay_with_shadow(
                out,
                acc_raw,
                center_xy=(0.48, 0.195),
                target_w_frac=0.17 * sc / 0.64,
                rotate_deg=12.0,
                shadow_rgb=sh_rgb,
                shadow_alpha=0.26,
                shadow_dy=4,
                clip_to_base_dilate=4,
            )
        else:
            # Expand top canvas slightly only if needed (e.g., sprout or beret sitting gently on the crown)
            pad_top = 34
            expanded = np.zeros((ch + pad_top, cw, 4), dtype=np.uint8)
            expanded[pad_top:, :] = out
            is_beret = (col == 2 and row == 1)
            out = bake_overlay_with_shadow(
                expanded,
                acc_raw,
                center_xy=(0.61 if is_beret else 0.63, (0.145 * ch + pad_top) / (ch + pad_top)),
                target_w_frac=(0.28 if is_beret else 0.17) * sc,
                rotate_deg=12.0 if is_beret else 4.0,
                shadow_rgb=sh_rgb,
                shadow_alpha=0.30,
                shadow_dy=5,
                clip_to_base_dilate=-1,
            )

    return out


def compile_procedural_watercolor(
    spec: ProceduralWatercolorSpec,
    study_rig: dict,
    base_atlases: dict[str, dict[str, np.ndarray]],
    base_cards: dict[str, np.ndarray],
    shadow_arr: np.ndarray,
    acc_bank: AccessoryBank,
) -> np.ndarray:
    assert spec.code not in PROTECTED_GOLD_CATS
    src_parts = base_atlases[spec.base]

    role_by_aid = {
        "0:800": "head_open",
        "0:801": "head_happy",
        "0:802": "ear_L",
        "0:803": "ear_R",
        "0:804": "torso",
        "0:805": "tail",
        "0:806": "leg_fl",
        "0:807": "leg_bl",
        "0:812": "pose_sleep",
        "0:815": "chest_ruff",
        "0:816": "sit_torso_b",
        "0:817": "sit_tail_b",
    }

    parts: dict[str, np.ndarray] = {}
    for aid, role in role_by_aid.items():
        # For guihua base, swap `ear_L` with nuomi's flower-free `ear_L` so non-osmanthus tabbies stay clean!
        if spec.base == "guihua" and aid == "0:802":
            raw_part = base_atlases["nuomi"]["0:802"]
            # Temporarily treat as nuomi ear_L mapped to tabby patch color
            ear_spec = ProceduralWatercolorSpec(
                code=spec.code,
                base="nuomi",
                mode="bicolor",
                body_ramp=spec.body_ramp,
                patch_ramp=spec.patch_ramp,
                patch2_ramp=None,
                eye_rgb=spec.eye_rgb,
                far_leg_tint=spec.far_leg_tint,
                cool_blush=spec.cool_blush,
            )
            parts[aid] = shade_watercolor_part(raw_part, ear_spec, "ear_L")
        else:
            parts[aid] = shade_watercolor_part(src_parts[aid], spec, role)

    parts["0:808"] = make_far_leg(parts["0:806"], spec.far_leg_tint, "journal")
    parts["0:809"] = make_far_leg(parts["0:807"], spec.far_leg_tint, "journal")
    parts["__shadow_0:250"] = shadow_arr

    # Bake 3/4 neck wraps NATIVELY onto `sit_torso_b` (0:816) and `chest_ruff` (0:815)
    # so the head's fluffy chin rests naturally ON TOP of every ribbon/scarf/cord (ZERO floating NeckAccessoryImg!)
    if spec.neck_wrap is not None:
        sk, col, row, sc, ls = spec.neck_wrap
        wrap_raw = acc_bank.extract_raw(sk, col, row, "journal", leaf_safe=ls)
        is_scarf = (sk == "wc_wraps" and col == 0 and row == 1)
        parts["0:816"] = bake_overlay_with_shadow(
            parts["0:816"],
            wrap_raw,
            center_xy=(0.56, 0.30 if is_scarf else 0.27),
            target_w_frac=(0.76 if is_scarf else 0.68) * sc,
            rotate_deg=3.0,
            shadow_rgb=(82, 64, 52),
            shadow_alpha=0.30,
            shadow_dy=2,
            clip_to_base_dilate=1,
            feather_top_frac=0.16,
        )
        parts["0:815"] = bake_overlay_with_shadow(
            parts["0:815"],
            wrap_raw,
            center_xy=(0.54, 0.42 if is_scarf else 0.36),
            target_w_frac=(0.98 if is_scarf else 0.92) * sc,
            rotate_deg=2.0,
            shadow_rgb=(82, 64, 52),
            shadow_alpha=0.28,
            shadow_dy=2,
            clip_to_base_dilate=1,
            feather_top_frac=0.14,
        )

    parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    if spec.head_acc is not None:
        sk, col, row, sc, ls, ys, sh_rgb, mode = spec.head_acc
        if mode == "ear":
            # Bake dainty ginkgo leaves directly onto `ear_L` (0:802) just like `journal_guihua`'s osmanthus!
            ear_orn = acc_bank.extract_raw(sk, col, row, "journal", leaf_safe=ls)
            parts["0:802"] = bake_overlay_with_shadow(
                parts["0:802"],
                ear_orn,
                center_xy=(0.64, 0.56),
                target_w_frac=0.58,
                rotate_deg=10.0,
                shadow_rgb=sh_rgb,
                shadow_alpha=0.28,
                shadow_dy=2,
                clip_to_base_dilate=2,
            )
            parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)
        else:
            parts[ACCESSORY_HEAD_ID] = acc_bank.fit_slot(
                "head",
                sk,
                col,
                row,
                "journal",
                scale=sc,
                leaf_safe=ls,
                y_shift=ys,
                shadow_rgb=sh_rgb,
            )
    else:
        parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

    out_atlas = pack_atlas(spec.code, parts, study_rig)
    atlas_arr = np.asarray(Image.open(out_atlas).convert("RGBA"), dtype=np.uint8)

    # High-res 520px watercolor card portrait: shade base card + composite full-res AI accessories!
    # Note: for `mianmian`-based cats, we use a patch-neutralized clean solid card derived from `nuomi/card.webp`
    # so they don't carry Mianmian's exclusive vermilion-bookmark hardcover diary!
    card_base_key = "solid_clean" if spec.base == "mianmian" else spec.base
    card_shaded = shade_watercolor_part(base_cards[card_base_key], spec, "card")
    card_final = composite_watercolor_card_accessories(card_shaded, spec, acc_bank)
    card_path = CATS_DIR / spec.code / "card.webp"
    card_path.parent.mkdir(parents=True, exist_ok=True)
    x0, y0, x1, y1 = get_tight_bbox(card_final, thresh=10)
    card_crop = Image.fromarray(card_final[y0:y1, x0:x1], mode="RGBA")
    cw, ch = card_crop.size
    sc = min(1.0, 520.0 / float(max(cw, ch)))
    card_crop.resize((max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))), Image.Resampling.LANCZOS).save(
        card_path, format="WEBP", quality=90, method=6
    )

    render_clean_sit_avatar(
        study_rig, atlas_arr, "journal", None, CATS_DIR / spec.code / "sit.webp", include_shadow=True
    )
    print(f"  [PROC WC] {spec.code} -> atlas + card + sit complete")
    return atlas_arr


def build_clean_solid_watercolor_card(nuomi_card: np.ndarray) -> np.ndarray:
    """Create a neutral smooth creamy-white 506x520 base watercolor card by neutralizing Nuomi's
    caramel patches into matching luminance-shaded cream fur (keeping brush strokes, blush, and eyes intact!)."""
    w_eye, w_pink, w_patch, _ = detect_watercolor_features(nuomi_card, "nuomi", "card")
    arr = nuomi_card.astype(np.float32).copy()
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    # Lift darkened caramel patch luminance smoothly into soft warm cream range (216..244) preserving grain!
    patch_lifted = 216.0 + np.clip((lum - 135.0) / 80.0, 0.0, 1.0) * 28.0
    cream_rgb = np.stack([patch_lifted * 1.01, patch_lifted * 0.96, patch_lifted * 0.87], axis=-1)
    wp = np.where((w_eye > 0.15) | (w_pink > 0.25), 0.0, w_patch)[..., None]
    out_rgb = arr[..., :3] * (1.0 - wp) + cream_rgb * wp
    out = nuomi_card.copy()
    out[..., :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    return out


def build_clean_guihua_card(guihua_card: np.ndarray) -> np.ndarray:
    """Neutralize the two tiny yellow osmanthus blossoms near Guihua's left ear on the 477x520 card
    so tabby procedural cats (`journal_lihua`, `journal_xingye`) have a pristine tabby portrait."""
    arr = guihua_card.copy()
    h, w = arr.shape[:2]
    # Osmanthus flowers sit around x in [0.39W..0.55W], y in [0.12H..0.27H] with bright yellow hue (R>225, G>180, B<130)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    roi = (xx >= w * 0.38) & (xx <= w * 0.56) & (yy >= h * 0.11) & (yy <= h * 0.27)
    r, g, b = arr[..., 0].astype(np.float32), arr[..., 1].astype(np.float32), arr[..., 2].astype(np.float32)
    is_flower = roi & (arr[..., 3] > 120) & (
        ((r > 218) & (g > 170) & (b < 142)) | ((g > r - 25) & (g > b + 45) & (r < 195))
    )
    flower_mask = ndimage.binary_dilation(is_flower, iterations=3) & (arr[..., 3] > 80)
    # Replace flower pixels smoothly with nearest surrounding ear/fur pixels!
    valid = (arr[..., 3] > 180) & (~flower_mask)
    if np.any(flower_mask) and np.any(valid):
        _, idx = ndimage.distance_transform_edt(~valid, return_indices=True)
        arr[flower_mask, :3] = arr[idx[0][flower_mask], idx[1][flower_mask], :3]
    return arr


# =============================================================================
# Part B2: Procedural Pixel N/R/SR Composer (10 Cats, Strict Discrete Palettes)
# =============================================================================


@dataclass(frozen=True)
class ProceduralPixelSpec:
    code: str
    base: Literal["mantou", "youtiao", "zhishi"]
    outline_rgb: tuple[int, int, int]
    # Exact palette mapping (same length as base palette: 11 for mantou/youtiao, 12 for zhishi!)
    target_palette: tuple[tuple[int, int, int], ...]
    eye_iris_rgb: tuple[int, int, int] | None = None
    white_mittens: bool = False  # Pure-white paws + chest ruff (e.g. British blue-white `pixel_lanmei`)
    ragdoll_mask: bool = False  # Crisp pixel bicolor mask on face (`pixel_buou`)
    head_acc: tuple[str, int, int, float, int, bool] | None = None  # (sk, col, row, scale, y_shift, battery_fix)
    neck_acc: tuple[str, int, int, float, int, float] | None = None  # (sk, col, row, scale, y_shift, trim_top_frac)


PROCEDURAL_PIXEL_SPECS: list[ProceduralPixelSpec] = [
    # --- N (4 new) ---
    # 1. 奥利奥 (cow/Oreo tuxedo patches over zhishi 12-color layout)
    ProceduralPixelSpec(
        code="pixel_nainiu",
        base="zhishi",
        outline_rgb=(35, 31, 35),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (251, 249, 245),  # 1 snow-white main coat
            (232, 228, 224),  # 2 white mid-shade
            (206, 200, 196),  # 3 white deep-shade
            (78, 74, 82),     # 4 cow-black patch A highlight
            (54, 50, 58),     # 5 cow-black patch A mid
            (38, 34, 42),     # 6 cow-black patch A deep
            (68, 64, 72),     # 7 cow-black patch B highlight
            (46, 42, 50),     # 8 cow-black patch B mid
            (34, 30, 38),     # 9 cow-black patch B deep
            (244, 160, 170),  # 10 blush & nose pink
            (28, 24, 30),     # 11 dark eye pupil
        ),
    ),
    # 2. 虎子 (classic Chinese tabby over youtiao 11-color layout; keep role 8 warm brown so cheeks/paws stay clean!)
    ProceduralPixelSpec(
        code="pixel_lihua",
        base="youtiao",
        outline_rgb=(43, 34, 25),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (246, 238, 222),  # 1 cream chin/paws hi
            (226, 212, 188),  # 2 cream mid
            (198, 182, 156),  # 3 cream deep
            (189, 164, 133),  # 4 sandy-taupe tabby coat
            (142, 114, 82),   # 5 tabby mid-stripe
            (110, 86, 60),    # 6 tabby deep-stripe
            (84, 64, 44),     # 7 tabby darkest stripe
            (94, 72, 50),     # 8 warm umber inner/cheek contour (NOT green!)
            (236, 154, 158),  # 9 blush & nose pink
            (36, 28, 20),     # 10 dark eye pupil
        ),
        eye_iris_rgb=(75, 148, 72),
    ),
    # 3. 黄油 (buttercream golden cat over mantou 11-color layout)
    ProceduralPixelSpec(
        code="pixel_huangyou",
        base="mantou",
        outline_rgb=(51, 37, 24),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (250, 228, 178),  # 1 warm buttercream coat
            (240, 204, 140),  # 2 butter mid-shade
            (224, 178, 106),  # 3 butter deep-shade
            (228, 176, 98),   # 4 caramel ear/tail light
            (204, 146, 72),   # 5 caramel ear/tail mid
            (172, 114, 52),   # 6 caramel deep / leg contour
            (248, 176, 158),  # 7 peach inner ear & blush
            (236, 138, 128),  # 8 nose pink
            (132, 92, 56),    # 9 warm caramel contour
            (48, 34, 22),     # 10 espresso pupil
        ),
    ),
    # 4. 烟灰 (cool smoke-grey velvet cat with lemon-gold eyes over mantou 11-color layout)
    ProceduralPixelSpec(
        code="pixel_yanhui",
        base="mantou",
        outline_rgb=(31, 33, 39),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (134, 139, 150),  # 1 smoke-grey light
            (110, 114, 124),  # 2 smoke-grey mid
            (86, 90, 100),    # 3 smoke-grey deep
            (92, 97, 108),    # 4 ear/tail light
            (72, 76, 86),     # 5 ear/tail mid
            (54, 58, 68),     # 6 ear/tail deep
            (218, 152, 164),  # 7 dusty rose inner ear & blush
            (228, 142, 154),  # 8 nose pink
            (60, 64, 74),     # 9 neutral dark-slate paw/contour (NOT yellow!)
            (32, 34, 42),     # 10 dark pupil
        ),
        eye_iris_rgb=(250, 204, 21),
    ),
    # --- R (3 new, 1 neck accessory each) ---
    # 5. 布偶 (seal bicolor Ragdoll with sky-blue eyes + ice-blue bowtie)
    ProceduralPixelSpec(
        code="pixel_buou",
        base="mantou",
        outline_rgb=(45, 37, 32),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (252, 249, 242),  # 1 silky cream-white body
            (238, 232, 222),  # 2 body mid
            (216, 206, 194),  # 3 body deep
            (142, 125, 114),  # 4 seal-point ear/tail light
            (110, 94, 84),    # 5 seal-point ear/tail mid
            (82, 68, 60),     # 6 seal-point deep
            (244, 178, 182),  # 7 rose inner ear & blush
            (236, 146, 154),  # 8 nose pink
            (112, 96, 86),    # 9 neutral seal-taupe contour
            (38, 44, 62),     # 10 deep navy pupil
        ),
        eye_iris_rgb=(96, 165, 250),
        ragdoll_mask=True,
        neck_acc=("px_srr", 0, 2, 0.86, 0, 0.0),
    ),
    # 6. 玳瑁 (tortoiseshell cocoa + caramel-gold mottling over zhishi + tangerine bandana)
    ProceduralPixelSpec(
        code="pixel_daimao",
        base="zhishi",
        outline_rgb=(33, 24, 20),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (84, 68, 60),     # 1 warm cocoa main coat
            (66, 52, 46),     # 2 cocoa mid
            (50, 38, 34),     # 3 cocoa deep
            (242, 182, 102),  # 4 caramel-gold patch highlight
            (218, 134, 54),   # 5 tangerine-amber patch mid
            (182, 98, 36),    # 6 deep ginger patch
            (114, 92, 82),    # 7 cocoa highlight mottling
            (78, 62, 54),     # 8 dark espresso patch
            (54, 42, 36),     # 9 darkest espresso
            (236, 150, 156),  # 10 blush & nose pink
            (30, 22, 18),     # 11 dark pupil
        ),
        eye_iris_rgb=(245, 158, 11),
        neck_acc=("px_srr", 1, 2, 0.88, 0, 0.0),
    ),
    # 7. 蓝莓 (British blue-grey with pure-white paws & chest ruff + silver bell collar)
    ProceduralPixelSpec(
        code="pixel_lanmei",
        base="mantou",
        outline_rgb=(33, 40, 51),
        target_palette=(
            (255, 255, 255),  # 0 catchlight / white mittens
            (146, 164, 186),  # 1 British blue-grey light
            (122, 140, 164),  # 2 British blue-grey mid
            (96, 114, 138),   # 3 British blue-grey deep
            (110, 128, 150),  # 4 ear/tail light
            (86, 104, 126),   # 5 ear/tail mid
            (64, 78, 98),     # 6 ear/tail deep
            (236, 168, 178),  # 7 rose inner ear & blush
            (226, 144, 156),  # 8 nose pink
            (70, 84, 104),    # 9 neutral slate-blue contour (NOT yellow!)
            (32, 38, 48),     # 10 dark pupil
        ),
        eye_iris_rgb=(234, 179, 8),
        white_mittens=True,
        neck_acc=("px_srr", 2, 2, 0.86, 0, 0.30),
    ),
    # --- SR (3 new, BOTH head + neck accessories) ---
    # 8. 卡带 (retro DMG Game-Boy grey-purple + purple pixel sunglasses + console bowtie)
    ProceduralPixelSpec(
        code="pixel_zhangji",
        base="mantou",
        outline_rgb=(36, 31, 51),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (224, 227, 234),  # 1 DMG pearl-grey light
            (196, 200, 212),  # 2 DMG grey mid
            (166, 170, 186),  # 3 DMG grey deep
            (148, 138, 174),  # 4 retro purple-slate ear/tail light
            (108, 98, 138),   # 5 retro purple-slate mid
            (78, 68, 106),    # 6 retro purple-slate deep
            (238, 168, 198),  # 7 neon-pastel pink blush
            (224, 134, 176),  # 8 nose pink
            (92, 84, 118),    # 9 neutral retro-slate contour
            (38, 30, 56),     # 10 dark pupil
        ),
        eye_iris_rgb=(168, 85, 247),
        head_acc=("px_srr", 0, 0, 0.94, 4, False),
        neck_acc=("px_srr", 0, 1, 0.88, 0, 0.0),
    ),
    # 9. 波霸 (brown-sugar boba milk-tea swirls over zhishi + mini boba cup + milk-tea scarf)
    ProceduralPixelSpec(
        code="pixel_boba",
        base="zhishi",
        outline_rgb=(41, 26, 16),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (242, 220, 190),  # 1 milk-tea cream base
            (224, 192, 152),  # 2 milk-tea mid
            (198, 162, 120),  # 3 milk-tea deep
            (178, 126, 82),   # 4 caramel tea patch hi
            (144, 94, 56),    # 5 brown-sugar patch mid
            (114, 70, 40),    # 6 brown-sugar patch deep
            (126, 82, 52),    # 7 boba pearl patch hi
            (94, 58, 36),     # 8 boba pearl patch mid
            (68, 42, 24),     # 9 boba pearl patch deep
            (240, 158, 160),  # 10 blush & nose pink
            (40, 24, 14),     # 11 dark pupil
        ),
        head_acc=("px_srr", 1, 0, 0.96, 0, False),
        neck_acc=("px_srr", 1, 1, 0.88, 0, 0.0),
    ),
    # 10. 低电 (cool steel-silver + 1% red battery bar + blue paw work lanyard)
    ProceduralPixelSpec(
        code="pixel_diandian",
        base="mantou",
        outline_rgb=(34, 42, 53),
        target_palette=(
            (255, 255, 255),  # 0 catchlight
            (212, 220, 232),  # 1 steel-silver light
            (184, 196, 212),  # 2 steel-silver mid
            (152, 166, 186),  # 3 steel-silver deep
            (136, 154, 176),  # 4 slate ear/tail light
            (102, 120, 144),  # 5 slate ear/tail mid
            (74, 90, 112),    # 6 slate ear/tail deep
            (236, 168, 178),  # 7 rose inner ear & blush
            (224, 144, 156),  # 8 nose pink
            (84, 100, 122),   # 9 neutral slate contour (NOT red!)
            (36, 44, 56),     # 10 dark pupil
        ),
        eye_iris_rgb=(239, 68, 68),
        head_acc=("px_srr", 2, 0, 0.96, 0, True),
        neck_acc=("px_srr", 2, 1, 0.88, 0, 0.0),
    ),
]


def remap_pixel_part(
    part_rgba: np.ndarray,
    src_pal: np.ndarray,
    dst_pal: np.ndarray,
    part_id: str,
    spec: ProceduralPixelSpec,
) -> np.ndarray:
    """Exact discrete palette-index remapping with optional colored eyes, white mittens, or Ragdoll mask."""
    out = part_rgba.copy()
    fg = out[..., 3] >= 128
    out[~fg] = (0, 0, 0, 0)
    if not np.any(fg):
        return out

    pts = out[fg, :3].astype(np.float32)
    diff = pts[:, None, :] - src_pal[None, :, :]
    d2 = (diff[..., 0] ** 2) * 1.1 + (diff[..., 1] ** 2) * 1.2 + (diff[..., 2] ** 2) * 1.0
    idx = np.argmin(d2, axis=1)
    out[fg, :3] = np.round(dst_pal[idx]).astype(np.uint8)
    out[fg, 3] = 255

    h, w = out.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / max(1.0, float(w))
    ny = yy / max(1.0, float(h))

    # Optional white mittens + snowy chest ruff (`pixel_lanmei`)
    if spec.white_mittens:
        white_hi = (247, 245, 240)
        white_sh = (224, 222, 218)
        if part_id == "0:815":
            out[fg, :3] = white_hi
        elif part_id in ("0:806", "0:807", "0:808", "0:809"):
            is_paw = fg & (ny >= 0.72)
            out[is_paw, :3] = white_sh if part_id in ("0:808", "0:809") else white_hi
        elif part_id == "0:816":
            # Sitting paws + chest V
            paws = fg & (ny >= 0.80)
            chest = fg & (((nx - 0.62) / 0.16) ** 2 + ((ny - 0.42) / 0.22) ** 2 <= 1.0)
            out[paws | chest, :3] = white_hi

    # Optional Ragdoll seal-point forehead mask (`pixel_buou`)
    if spec.ragdoll_mask and part_id in ("0:800", "0:801"):
        # Two crisp seal-brown upper cheek/forehead mask lobes with inverted white V between eyes!
        in_top = fg & (ny >= 0.10) & (ny <= 0.56)
        left_lobe = in_top & (nx >= 0.18) & (nx <= 0.52) & (ny <= 0.50 - 0.35 * np.maximum(0.0, nx - 0.38))
        right_lobe = in_top & (nx >= 0.68) & (nx <= 0.90) & (ny <= 0.48 - 0.35 * np.maximum(0.0, 0.78 - nx))
        # Preserve eyes, blush, and catchlights!
        is_body_col = np.all(out[..., :3] == np.round(dst_pal[1]).astype(np.uint8), axis=-1) | np.all(
            out[..., :3] == np.round(dst_pal[2]).astype(np.uint8), axis=-1
        )
        mask_px = (left_lobe | right_lobe) & is_body_col
        out[mask_px, :3] = np.round(dst_pal[4]).astype(np.uint8)

    # Optional crisp luminous colored pixel iris strictly inside the two eyes of `0:800` (head_open)
    if spec.eye_iris_rgb is not None and part_id == "0:800":
        eye_roi = fg & (ny >= 0.40) & (ny <= 0.62) & (nx >= 0.36) & (nx <= 0.84)
        dark_idx = len(src_pal) - 1
        dark_col = np.round(dst_pal[dark_idx]).astype(np.uint8)
        is_dark = eye_roi & np.all(out[..., :3] == dark_col, axis=-1)
        # Keep top half of pupil dark and illuminate ONLY the lower iris crescent inside the eye cluster!
        if np.any(is_dark):
            ey_ys = np.where(is_dark)[0]
            mid_ey = int(np.percentile(ey_ys, 52))
            lower_iris = is_dark & (yy >= mid_ey) & (yy <= mid_ey + 8)
            out[lower_iris, :3] = spec.eye_iris_rgb

    return out


def compile_procedural_pixel(
    spec: ProceduralPixelSpec,
    pixel_rig: dict,
    base_pixel_atlases: dict[str, dict[str, np.ndarray]],
    shadow_arr: np.ndarray,
    acc_bank: AccessoryBank,
) -> np.ndarray:
    assert spec.code not in PROTECTED_GOLD_CATS
    src_parts = base_pixel_atlases[spec.base]
    src_pal = {
        "mantou": MANTOU_PALETTE,
        "youtiao": YOUTIAO_PALETTE,
        "zhishi": ZHISHI_PALETTE,
    }[spec.base]
    dst_pal = np.array(spec.target_palette, dtype=np.float32)
    assert len(src_pal) == len(dst_pal), f"{spec.code} palette length {len(dst_pal)} != {len(src_pal)}"

    parts: dict[str, np.ndarray] = {}
    for aid in ("0:800", "0:801", "0:802", "0:803", "0:804", "0:805", "0:806", "0:807", "0:812", "0:815", "0:816", "0:817"):
        parts[aid] = remap_pixel_part(src_parts[aid], src_pal, dst_pal, aid, spec)

    # Crisp discrete far legs (one palette shade darker)
    parts["0:808"] = make_discrete_pixel_far_leg(parts["0:806"], dst_pal, mult=0.87)
    parts["0:809"] = make_discrete_pixel_far_leg(parts["0:807"], dst_pal, mult=0.87)
    if spec.white_mittens:
        parts["0:808"] = remap_pixel_part(src_parts["0:808"], src_pal, dst_pal, "0:808", spec)
        parts["0:809"] = remap_pixel_part(src_parts["0:809"], src_pal, dst_pal, "0:809", spec)

    parts["__shadow_0:250"] = shadow_arr

    if spec.head_acc is not None:
        sk, col, row, sc, ys, bfix = spec.head_acc
        parts[ACCESSORY_HEAD_ID] = acc_bank.fit_slot(
            "head", sk, col, row, "pixel", scale=sc, y_shift=ys, battery_fix=bfix, peel_pixel_outline=True
        )
    else:
        parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

    if spec.neck_acc is not None:
        sk, col, row, sc, ys, n_trim = spec.neck_acc
        parts[ACCESSORY_NECK_ID] = acc_bank.fit_slot(
            "neck", sk, col, row, "pixel", scale=sc, y_shift=ys, trim_top_frac=n_trim, peel_pixel_outline=True
        )
    else:
        parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    out_atlas = pack_atlas(spec.code, parts, pixel_rig)
    atlas_arr = np.asarray(Image.open(out_atlas).convert("RGBA"), dtype=np.uint8)

    # Render BOTH `card.webp` (shadowless crisp 16-bit portrait) and `sit.webp` (with ground shadow) directly from the V7 rig!
    render_clean_sit_avatar(
        pixel_rig, atlas_arr, "pixel", spec.outline_rgb, CATS_DIR / spec.code / "card.webp", include_shadow=False
    )
    render_clean_sit_avatar(
        pixel_rig, atlas_arr, "pixel", spec.outline_rgb, CATS_DIR / spec.code / "sit.webp", include_shadow=True
    )
    print(f"  [PROC PX] {spec.code} -> atlas + card + sit complete")
    return atlas_arr


# =============================================================================
# Visual QA Contact Sheet Generator (All 40 Cats!)
# =============================================================================


def build_audit_sheets(study_rig: dict, pixel_rig: dict) -> None:
    AUDIT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Hero 11 (6 UR + 5 SSR) — Card + 4 Rig Poses (Sit, Walk, Happy, Sleep)
    hero_rows: list[tuple[str, str, tuple[int, int, int] | None]] = [
        (s.code, "journal", None) for s in HERO_WATERCOLOR_SPECS
    ] + [(s.code, "pixel", s.outline_rgb) for s in HERO_PIXEL_SPECS]

    cw, ch = 190, 190
    label_w = 155
    cols = 5  # Card, Sit, Walk, Happy, Sleep
    sheet = Image.new("RGB", (label_w + cw * cols, 34 + ch * len(hero_rows)), (250, 246, 239))
    draw = ImageDraw.Draw(sheet)
    for ci, title in enumerate(["Card Portrait", "Rig Sit", "Rig Walk", "Rig Happy", "Rig Sleep"]):
        draw.text((label_w + ci * cw + 45, 10), title, fill=(65, 48, 34))

    for ri, (code, style, ol) in enumerate(hero_rows):
        y0 = 34 + ri * ch
        draw.line([(0, y0), (sheet.width, y0)], fill=(224, 217, 204))
        draw.text((10, y0 + 82), f"{code}\n({style})", fill=(45, 32, 20))
        # Col 0: Card
        card_im = Image.open(CATS_DIR / code / "card.webp").convert("RGBA")
        resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
        sc = min((cw - 16) / max(1, card_im.width), (ch - 16) / max(1, card_im.height))
        c_rs = card_im.resize((max(1, int(round(card_im.width * sc))), max(1, int(round(card_im.height * sc)))), resamp)
        tile0 = Image.new("RGBA", (cw, ch), (250, 246, 239, 255))
        tile0.alpha_composite(c_rs, ((cw - c_rs.width) // 2, (ch - c_rs.height) // 2))
        sheet.paste(tile0.convert("RGB"), (label_w, y0))

        # Cols 1..4: Rig poses
        atl = np.asarray(Image.open(ATLASES_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
        rig = study_rig if style == "journal" else pixel_rig
        rig_sc = 0.72 if style == "journal" else 0.74
        for ci, (an, fr, hap) in enumerate([("Sit", 20.0, False), ("Walk", 18.0, False), ("Sit", 20.0, True), ("Sleep", 45.0, False)], start=1):
            im = render_pose_rgba(rig, atl, style, rig_sc, ol, an, fr, hap)
            crop = im.crop((145, 165, 535, 555)).resize((cw, ch), resamp)
            tile = Image.new("RGBA", (cw, ch), (250, 246, 239, 255))
            tile.alpha_composite(crop)
            sheet.paste(tile.convert("RGB"), (label_w + ci * cw, y0))

    hero_out = AUDIT_DIR / "audit_hero11_ur_ssr.png"
    sheet.save(hero_out, "PNG")
    print(f"Saved {hero_out}")

    # 2. All 40 Cats Cards + Live Rig Sit Grid (2 sheets: 20 Watercolor & 20 Pixel)
    wc_all = [
        ("journal_nuomi", "N"),
        ("journal_naigai", "N"),
        ("journal_lihua", "N"),
        ("journal_huidou", "N"),
        ("journal_heizhima", "N"),
        ("journal_baixue", "N"),
        ("journal_jiaotang", "R"),
        ("journal_wulan", "R"),
        ("journal_shibing", "R"),
        ("journal_shuangxue", "R"),
        ("journal_guihua", "SR"),
        ("journal_xingye", "SR"),
        ("journal_mocha", "SR"),
        ("journal_yantai", "SR"),
        ("journal_mianmian", "SSR"),
        ("journal_qinghua", "SSR"),
        ("journal_jiyue", "SSR"),
        ("journal_naitanglong", "UR"),
        ("journal_jingxun", "UR"),
        ("journal_tunju", "UR"),
    ]
    px_all = [
        ("pixel_mantou", "N", (43, 32, 26)),
        ("pixel_youtiao", "N", (43, 29, 18)),
        ("pixel_nainiu", "N", (35, 31, 35)),
        ("pixel_lihua", "N", (43, 34, 25)),
        ("pixel_huangyou", "N", (51, 37, 24)),
        ("pixel_yanhui", "N", (31, 33, 39)),
        ("pixel_zhishi", "R", (35, 31, 29)),
        ("pixel_buou", "R", (45, 37, 32)),
        ("pixel_daimao", "R", (33, 24, 20)),
        ("pixel_lanmei", "R", (33, 40, 51)),
        ("pixel_meiqiu", "SR", (20, 19, 26)),
        ("pixel_zhangji", "SR", (36, 31, 51)),
        ("pixel_boba", "SR", (41, 26, 16)),
        ("pixel_diandian", "SR", (34, 42, 53)),
        ("pixel_xingfa", "SSR", (27, 21, 48)),
        ("pixel_lamian", "SSR", (44, 27, 18)),
        ("pixel_yuhang", "SSR", (30, 41, 59)),
        ("pixel_zhihuan", "UR", (23, 28, 38)),
        ("pixel_taomang", "UR", (45, 28, 21)),
        ("pixel_mibo", "UR", (46, 28, 14)),
    ]

    for label, entries, style in [("watercolor20", wc_all, "journal"), ("pixel20", px_all, "pixel")]:
        grid_cols = 5
        grid_rows = 4
        tw, th = 280, 195
        img = Image.new("RGB", (grid_cols * tw, 36 + grid_rows * th), (250, 246, 239))
        d = ImageDraw.Draw(img)
        d.text((16, 10), f"Series 01 {label.upper()} — Left: Card Portrait | Right: Live 60fps Rig Sit", fill=(58, 42, 26))
        resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
        rig = study_rig if style == "journal" else pixel_rig
        rig_sc = 0.72 if style == "journal" else 0.74

        for idx, item in enumerate(entries):
            code = item[0]
            rarity = item[1]
            ol = item[2] if len(item) > 2 else None
            r, c = divmod(idx, grid_cols)
            x0, y0 = c * tw, 36 + r * th
            d.rectangle((x0, y0, x0 + tw - 1, y0 + th - 1), outline=(228, 220, 206))
            d.text((x0 + 8, y0 + 6), f"[{rarity}] {code}", fill=(55, 40, 26))

            # Left half: card.webp
            card_im = Image.open(CATS_DIR / code / "card.webp").convert("RGBA")
            sc1 = min(124.0 / max(1, card_im.width), 148.0 / max(1, card_im.height))
            c_rs = card_im.resize((max(1, int(round(card_im.width * sc1))), max(1, int(round(card_im.height * sc1)))), resamp)
            t1 = Image.new("RGBA", (134, 160), (250, 246, 239, 255))
            t1.alpha_composite(c_rs, ((134 - c_rs.width) // 2, (160 - c_rs.height) // 2))
            img.paste(t1.convert("RGB"), (x0 + 4, y0 + 26))

            # Right half: live rig Sit
            atl = np.asarray(Image.open(ATLASES_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
            rig_im = render_pose_rgba(rig, atl, style, rig_sc, ol, "Sit", 20.0, False)
            rig_crop = rig_im.crop((145, 165, 535, 555)).resize((134, 134), resamp)
            t2 = Image.new("RGBA", (134, 160), (242, 233, 218, 255))
            t2.alpha_composite(rig_crop, (0, 14))
            img.paste(t2.convert("RGB"), (x0 + 142, y0 + 26))

        out_p = AUDIT_DIR / f"audit_all_{label}.png"
        img.save(out_p, "PNG")
        print(f"Saved {out_p}")


def main() -> None:
    targets = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    study_rig = json.loads(STUDY_RIG_JSON.read_text(encoding="utf-8"))
    pixel_rig = json.loads(PIXEL_RIG_JSON.read_text(encoding="utf-8"))

    # Measure Nuomi's exact part sizes & tight foreground bboxes as V7 alignment anchors
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]] = {}
    for aid, fname in [
        ("0:800", "head_open.webp"),
        ("0:801", "head_happy.webp"),
        ("0:802", "ear_L.webp"),
        ("0:803", "ear_R.webp"),
        ("0:804", "torso.webp"),
        ("0:805", "tail.webp"),
        ("0:806", "leg_fl.webp"),
        ("0:807", "leg_bl.webp"),
        ("0:815", "chest_ruff.webp"),
        ("0:816", "sit_torso_b.webp"),
        ("0:817", "sit_tail_b.webp"),
        ("0:812", "pose_sleep.webp"),
    ]:
        arr = np.asarray(Image.open(NUOMI_ASSETS / fname).convert("RGBA"), dtype=np.uint8)
        nuomi_info[aid] = ((arr.shape[1], arr.shape[0]), get_tight_bbox(arr, thresh=14))

    shadow_arr = np.asarray(build_shadow_sprite(), dtype=np.uint8)
    acc_bank = AccessoryBank()

    print("=== Compiling 5 Hero Watercolor Cats (3 UR + 2 SSR) ===")
    for spec in HERO_WATERCOLOR_SPECS:
        if targets is None or spec.code in targets:
            compile_hero_watercolor(spec, study_rig, nuomi_info, shadow_arr, acc_bank)

    print("=== Compiling 6 Hero Pixel Cats (3 UR + 3 SSR) ===")
    for spec in HERO_PIXEL_SPECS:
        if targets is None or spec.code in targets:
            compile_hero_pixel(spec, pixel_rig, nuomi_info, shadow_arr, acc_bank)

    print("=== Compiling 12 Procedural Watercolor Cats (5 N + 4 R + 3 SR) ===")
    base_wc_atlases = {
        "nuomi": extract_atlas_parts(ATLASES_DIR / "journal_nuomi.webp", study_rig),
        "guihua": extract_atlas_parts(ATLASES_DIR / "journal_guihua.webp", study_rig),
        "mianmian": extract_atlas_parts(ATLASES_DIR / "journal_mianmian.webp", study_rig),
    }
    nuomi_card_arr = np.asarray(Image.open(CATS_DIR / "journal_nuomi" / "card.webp").convert("RGBA"), dtype=np.uint8)
    guihua_card_arr = np.asarray(Image.open(CATS_DIR / "journal_guihua" / "card.webp").convert("RGBA"), dtype=np.uint8)
    base_wc_cards = {
        "nuomi": nuomi_card_arr,
        "guihua": build_clean_guihua_card(guihua_card_arr),
        "solid_clean": build_clean_solid_watercolor_card(nuomi_card_arr),
    }
    for spec in PROCEDURAL_WATERCOLOR_SPECS:
        if targets is None or spec.code in targets:
            compile_procedural_watercolor(spec, study_rig, base_wc_atlases, base_wc_cards, shadow_arr, acc_bank)

    print("=== Compiling 10 Procedural Pixel Cats (4 N + 3 R + 3 SR) ===")
    base_px_atlases = {
        "mantou": extract_atlas_parts(ATLASES_DIR / "pixel_mantou.webp", pixel_rig),
        "youtiao": extract_atlas_parts(ATLASES_DIR / "pixel_youtiao.webp", pixel_rig),
        "zhishi": extract_atlas_parts(ATLASES_DIR / "pixel_zhishi.webp", pixel_rig),
    }
    for spec in PROCEDURAL_PIXEL_SPECS:
        if targets is None or spec.code in targets:
            compile_procedural_pixel(spec, pixel_rig, base_px_atlases, shadow_arr, acc_bank)

    if targets is None or "audit" in targets:
        print("=== Rendering Visual QA Contact Sheets for All 40 Cats ===")
        build_audit_sheets(study_rig, pixel_rig)


if __name__ == "__main__":
    main()
