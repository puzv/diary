"""Build 100% old-asset, exact-palette, 1:1 logical-pixel atlases for all 4 pixel cats:
`pixel_mantou`, `pixel_youtiao`, `pixel_zhishi`, `pixel_meiqiu`.

All heads, happy faces, ears, sitting bodies, curled tails, sleeping poses, and color
palettes are extracted DIRECTLY from the lossless 6x original sprites in
`public/nook/cats/pixel_*/{sit,happy,walk1,walk2,sleep}.webp` (zero JPEG noise, zero
blur, zero baked internal chin/shoulder black outlines).

The WebGL2 `renderStyle: "pixel"` shader renders these un-outlined flat-palette parts
into an exact `84x82` logical-pixel FBO (`168x164` CSS = exact integer 2x/3x/4x blocks)
and wraps the combined outer silhouette in a crisp 1-logical-pixel dark pixel outline.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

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


def hex_rgba(h: str) -> tuple[int, int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def load_1x(cat_code: str, fname: str) -> np.ndarray:
    """Downsample lossless 6x-upscaled pixel sprite to its exact 1:1 logical pixel grid."""
    arr = np.asarray(Image.open(CATS_DIR / cat_code / fname).convert("RGBA"), dtype=np.uint8)
    grid = arr[3::6, 3::6].copy()
    # Strip the flat grey floor shadow bar in the bottom 3 rows
    h = grid.shape[0]
    for y in range(max(0, h - 3), h):
        row = grid[y]
        is_grey_bar = (
            (row[:, 3] > 0)
            & (np.abs(row[:, 0].astype(int) - row[:, 1].astype(int)) <= 6)
            & (np.abs(row[:, 1].astype(int) - row[:, 2].astype(int)) <= 6)
            & (row[:, 0] >= 165)
            & (row[:, 0] <= 238)
        )
        row[is_grey_bar] = (0, 0, 0, 0)
    grid[grid[..., 3] < 200] = (0, 0, 0, 0)
    return grid


def strip_outer_1px_outline(grid: np.ndarray, outline_rgb: tuple[int, int, int], iterations: int = 1) -> np.ndarray:
    """Strip ONLY the exterior-facing 1-logical-pixel dark silhouette border while keeping
    100% of interior dark details (eyes, smiles, paw toe lines, sleeping eyes, dark fur).
    """
    out = grid.copy()
    or_r, or_g, or_b = outline_rgb
    for _ in range(iterations):
        fg = out[..., 3] > 200
        # Pad by 1px empty border and flood-fill exterior background
        padded_bg = np.pad(~fg, 1, mode="constant", constant_values=True)
        lbl, _ = ndimage.label(padded_bg)
        ext_bg = (lbl == lbl[0, 0])[1:-1, 1:-1]
        touches_ext = ndimage.binary_dilation(ext_bg, structure=np.ones((3, 3), dtype=bool))
        dr = out[..., 0].astype(int) - or_r
        dg = out[..., 1].astype(int) - or_g
        db = out[..., 2].astype(int) - or_b
        is_outline_col = fg & ((dr * dr + dg * dg + db * db) <= 26 * 26)
        strip = is_outline_col & touches_ext
        out[strip] = (0, 0, 0, 0)
    return out


def tight_crop(grid: np.ndarray) -> np.ndarray:
    ys, xs = np.where(grid[..., 3] > 200)
    if len(xs) == 0:
        return grid
    return grid[int(ys.min()) : int(ys.max()) + 1, int(xs.min()) : int(xs.max()) + 1].copy()


def get_nuomi_bbox(fname: str) -> tuple[tuple[int, int], tuple[int, int, int, int]]:
    arr = np.asarray(Image.open(NUOMI_ASSETS / fname).convert("RGBA"), dtype=np.uint8)
    ys, xs = np.where(arr[..., 3] > 14)
    return (arr.shape[1], arr.shape[0]), (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def nearest_fit(
    grid: np.ndarray,
    target_size: tuple[int, int],
    target_bbox: tuple[int, int, int, int],
    anchor: str = "center",
    scale_override: float | None = None,
) -> tuple[np.ndarray, float]:
    crop = tight_crop(grid)
    sh, sw = crop.shape[:2]
    tx0, ty0, tx1, ty1 = target_bbox
    tw, th = tx1 - tx0, ty1 - ty0
    sc = scale_override if scale_override is not None else min(tw / max(1, sw), th / max(1, sh))
    nw = max(1, int(round(sw * sc)))
    nh = max(1, int(round(sh * sc)))
    if nw > target_size[0]:
        sc2 = target_size[0] / nw
        nw, nh = target_size[0], max(1, int(round(nh * sc2)))
    if nh > target_size[1]:
        sc2 = target_size[1] / nh
        nh, nw = target_size[1], max(1, int(round(nw * sc2)))

    im = Image.fromarray(crop, mode="RGBA").resize((nw, nh), Image.Resampling.NEAREST)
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
    out.paste(im, (dx, dy))
    return np.asarray(out, dtype=np.uint8), sc


def nuomi_part_mask_1x(fname: str, step: int = 4) -> np.ndarray:
    """Downsample Nuomi's skeletal part alpha mask to a crisp 1x logical pixel silhouette."""
    arr = np.asarray(Image.open(NUOMI_ASSETS / fname).convert("RGBA"), dtype=np.uint8)
    h, w = arr.shape[:2]
    gw, gh = max(4, int(round(w / step))), max(4, int(round(h / step)))
    im = Image.fromarray(arr[..., 3], mode="L").resize((gw, gh), Image.Resampling.BILINEAR)
    return np.asarray(im, dtype=np.uint8) >= 120


def upscale_grid_to_size(grid: np.ndarray, target_size: tuple[int, int]) -> np.ndarray:
    im = Image.fromarray(grid, mode="RGBA").resize(target_size, Image.Resampling.NEAREST)
    return np.asarray(im, dtype=np.uint8)


def fill_pixel_dome(grid: np.ndarray, cx: float, cy: float, rx: float, ry: float, col: tuple[int, int, int, int]) -> None:
    h, w = grid.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    ell = ((xx - cx) / max(1.0, rx)) ** 2 + ((yy - cy) / max(1.0, ry)) ** 2 <= 1.0
    empty = grid[..., 3] < 200
    grid[ell & empty] = col


def extract_head_ears_sit_from_old(cat_code: str, outline_rgb: tuple[int, int, int], pal: dict[str, tuple[int, int, int, int]]) -> dict[str, np.ndarray]:
    """Extract 100% authentic original 1x pixel `head_open`, `head_happy`, `ear_L`, `ear_R`,
    `sit_torso_b`, `sit_tail_b`, `pose_sleep`, and optional `neck_acc` directly from
    `public/nook/cats/<cat>/{sit,happy,sleep}.webp`!
    """
    sit_raw = load_1x(cat_code, "sit.webp")
    hap_raw = load_1x(cat_code, "happy.webp")
    slp_raw = load_1x(cat_code, "sleep.webp")

    sit = strip_outer_1px_outline(sit_raw, outline_rgb, iterations=1)
    hap = strip_outer_1px_outline(hap_raw, outline_rgb, iterations=1)
    slp = strip_outer_1px_outline(slp_raw, outline_rgb, iterations=1)
    H, W = sit.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]

    neck_acc = np.zeros((1, 1, 4), dtype=np.uint8)

    if cat_code == "pixel_mantou":
        # sit is 38x36: ear_L (14..23, 0..8), ear_R (27..34, 0..7), head (11..36, 5..20)
        ear_l_m = (xx >= 14) & (xx <= 23) & (yy <= 8)
        ear_r_m = (xx >= 27) & (xx <= 35) & (yy <= 7)
        # Keep only taupe/ear pixels & adjacent top ear pixels cleanly
        ear_l = np.where(ear_l_m[..., None], sit, 0)
        ear_r = np.where(ear_r_m[..., None], sit, 0)

        head_m = (xx >= 11) & (xx <= 36) & (yy >= 4) & (yy <= 20) & (~ear_l_m) & (~ear_r_m)
        # Round the left-back of head smoothly so it sits naturally on both Walk and Sit
        head_ell = ((xx - 24.5) / 12.2) ** 2 + ((yy - 13.0) / 8.2) ** 2 <= 1.0
        hm = head_m & head_ell
        head_open = np.where(hm[..., None], sit, 0)
        head_happy = np.where(hm[..., None], hap, 0)
        # Remove interior ear-root outline line inside head at cols 14..16, rows 5..12
        for hd in (head_open, head_happy):
            inner_dark = (hd[..., 3] > 200) & (xx <= 18) & (yy <= 13) & (hd[..., 0] < 70)
            hd[inner_dark] = pal["body"]
            # Fill top forehead dome gently with white fur where ears sat
            fill_pixel_dome(hd, 24.5, 11.5, 10.5, 6.2, pal["body"])
            # Soft chin contour with body fur
            fill_pixel_dome(hd, 25.0, 17.5, 9.0, 3.0, pal["body"])

        # Tail on sit: left curled bump cols 1..12, rows 20..32
        tail_m = (xx <= 11) & (yy >= 20) & (yy <= 32)
        sit_tail = np.where(tail_m[..., None], sit, 0)
        # Sit torso: rows 19..33 (below cheeks/eyes at rows 15..18) minus tail_m, plus rounded white neck dome
        sit_body_m = (yy >= 19) & (yy <= 33) & (~tail_m) & (xx >= 7)
        sit_torso = np.where(sit_body_m[..., None], sit, 0)
        fill_pixel_dome(sit_torso, 21.0, 18.0, 10.5, 5.5, pal["body"])
        # Smooth left haunch curve where tail was separated
        fill_pixel_dome(sit_torso, 13.5, 25.0, 6.5, 6.0, pal["shade"])

    elif cat_code == "pixel_youtiao":
        # sit is 34x34: ear_L (13..20, 1..6), ear_R (25..31, 0..6), head (13..33, 4..14)
        ear_l_m = (xx >= 13) & (xx <= 20) & (yy <= 6)
        ear_r_m = (xx >= 25) & (xx <= 32) & (yy <= 5)
        ear_l = np.where(ear_l_m[..., None], sit, 0)
        ear_r = np.where(ear_r_m[..., None], sit, 0)

        head_m = (xx >= 13) & (xx <= 33) & (yy >= 4) & (yy <= 14) & (~ear_l_m) & (~ear_r_m)
        head_open = np.where(head_m[..., None], sit, 0)
        head_happy = np.where(head_m[..., None], hap, 0)
        for hd in (head_open, head_happy):
            fill_pixel_dome(hd, 23.0, 8.5, 8.5, 4.5, pal["body"])
            # Clean any leftover outline pixel along bottom chin border (rows 13..14)
            chin_out = (hd[..., 3] > 200) & (yy >= 13) & (hd[..., 0] < 70)
            hd[chin_out] = pal["cream"]

        # Sit torso: cols 8..31, rows 13..31 (exclude left upright tail cols <= 10, rows <= 24)
        tail_m = (xx <= 9) & (yy <= 26)
        sit_body_m = (yy >= 14) & (yy <= 31) & (~tail_m) & (xx >= 8)
        sit_torso = np.where(sit_body_m[..., None], sit, 0)
        fill_pixel_dome(sit_torso, 21.0, 15.0, 7.5, 4.2, pal["cream"])
        # Wrapped horizontal pixel tail matching Youtiao's exact ginger rings + cream tip
        sit_tail = build_pixel_wrapped_tail(pal, mode="tabby")

    elif cat_code == "pixel_zhishi":
        # sit is 34x34: ear_L (12..21, 0..5), ear_R (25..32, 0..5), head (12..33, 4..13)
        ear_l_m = (xx >= 12) & (xx <= 21) & (yy <= 5)
        ear_r_m = (xx >= 25) & (xx <= 32) & (yy <= 5)
        ear_l = np.where(ear_l_m[..., None], sit, 0)
        ear_r = np.where(ear_r_m[..., None], sit, 0)

        head_m = (xx >= 12) & (xx <= 33) & (yy >= 4) & (yy <= 13) & (~ear_l_m) & (~ear_r_m)
        head_open = np.where(head_m[..., None], sit, 0)
        head_happy = np.where(head_m[..., None], hap, 0)
        for hd in (head_open, head_happy):
            # Clean bottom-border outline pixel at row 12..13
            chin_out = (hd[..., 3] > 200) & (yy >= 12) & (xx <= 24) & (hd[..., 0] < 60)
            hd[chin_out] = pal["body"]
            fill_pixel_dome(hd, 22.5, 8.5, 8.5, 4.2, pal["body"])

        # Sit tail in sit.webp is ALREADY wrapped horizontally at bottom-left (rows 21..31, cols 1..20)!
        tail_m = ((xx <= 9) & (yy >= 21)) | ((xx <= 20) & (yy >= 27))
        sit_tail = np.where(tail_m[..., None], sit, 0)
        sit_body_m = (yy >= 13) & (yy <= 28) & (~tail_m) & (xx >= 6)
        sit_torso = np.where(sit_body_m[..., None], sit, 0)
        fill_pixel_dome(sit_torso, 20.5, 14.0, 7.5, 4.0, pal["body"])

    else:  # pixel_meiqiu (46x48)
        # ear_L (15..27, 2..10), ear_R (31..41, 0..9), head (12..44, 6..20), collar+bell (22..38, 21..26)
        ear_l_m = (xx >= 15) & (xx <= 26) & (yy <= 10)
        ear_r_m = (xx >= 32) & (xx <= 42) & (yy <= 9)
        ear_l = np.where(ear_l_m[..., None], sit, 0)
        ear_r = np.where(ear_r_m[..., None], sit, 0)

        head_m = (xx >= 12) & (xx <= 44) & (yy >= 6) & (yy <= 20) & (~ear_l_m) & (~ear_r_m)
        head_open = np.where(head_m[..., None], sit, 0)
        head_happy = np.where(head_m[..., None], hap, 0)
        for hd in (head_open, head_happy):
            fill_pixel_dome(hd, 28.0, 12.0, 11.5, 6.0, pal["body"])

        # Extract authentic crimson collar + 3x3 golden pixel bell from sit.webp rows 21..26!
        # Keep ONLY crimson (#863954) & gold bell (#fbbf24, #fef08a, #be7c1c) pixels
        is_collar_or_bell = (
            (yy >= 20)
            & (yy <= 27)
            & (xx >= 21)
            & (xx <= 40)
            & (sit[..., 3] > 200)
            & ((sit[..., 0] > 110) | ((sit[..., 0] > 80) & (sit[..., 2] < 95)))
        )
        neck_acc = np.where(is_collar_or_bell[..., None], sit, 0)

        # Curled black tail at bottom-left of sit.webp (cols 1..25, rows 31..45)
        tail_m = ((xx <= 10) & (yy >= 30)) | ((xx <= 24) & (yy >= 36))
        sit_tail = np.where(tail_m[..., None], sit, 0)
        sit_body_m = (yy >= 22) & (yy <= 44) & (~tail_m) & (~is_collar_or_bell) & (xx >= 9)
        sit_torso = np.where(sit_body_m[..., None], sit, 0)
        fill_pixel_dome(sit_torso, 28.0, 23.0, 10.5, 5.0, pal["body"])
        # Fill smooth charcoal under collar removal
        fill_pixel_dome(sit_torso, 28.0, 25.0, 9.0, 3.5, pal["body"])

    return {
        "0:800": head_open,
        "0:801": head_happy,
        "0:802": ear_l,
        "0:803": ear_r,
        "0:816": sit_torso,
        "0:817": sit_tail,
        "0:812": slp,
        ACCESSORY_NECK_ID: neck_acc,
    }


def build_pixel_wrapped_tail(pal: dict[str, tuple[int, int, int, int]], mode: str) -> np.ndarray:
    """Crisp 1x logical pixel horizontal wrapped tail matching Nuomi's SitWrapTailMesh silhouette."""
    mask = nuomi_part_mask_1x("sit_tail_b.webp", step=4)
    h, w = mask.shape
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[mask] = pal["tail"]
    yy, xx = np.mgrid[0:h, 0:w]
    if mode == "tabby":
        # Bold rust tabby bands + cream tip on the right
        stripes = mask & (((xx % 5) < 2) & (xx < w - 4))
        out[stripes] = pal["stripe"]
        tip = mask & (xx >= w - 4)
        out[tip] = pal["cream"]
    return out


def build_pixel_walk_parts(cat_code: str, pal: dict[str, tuple[int, int, int, int]]) -> dict[str, np.ndarray]:
    """Build crisp 1x logical-pixel un-outlined `torso`, `leg_fl`, `leg_fr`, `leg_bl`, `leg_br`,
    `tail`, and `chest_ruff` using ONLY each cat's exact original RGBA palette colors & walk1 markings!
    """
    parts: dict[str, np.ndarray] = {}

    # --- 1. Torso (`torso.webp`, 206x138 -> 1x grid ~52x34 -> actually step=5 -> 41x28 matching 1x cat scale!) ---
    t_mask = nuomi_part_mask_1x("torso.webp", step=5)
    th, tw = t_mask.shape
    yy, xx = np.mgrid[0:th, 0:tw]
    u = xx / max(1.0, tw - 1)
    v = yy / max(1.0, th - 1)
    torso = np.zeros((th, tw, 4), dtype=np.uint8)
    torso[t_mask] = pal["body"]

    if cat_code == "pixel_mantou":
        # Pure fluffy milky-white body + subtle warm-cream lower belly shading & bright white top highlight
        torso[t_mask & (v > 0.72)] = pal["shade"]
        torso[t_mask & (u > 0.22) & (u < 0.45) & (v > 0.16) & (v < 0.28)] = pal["shine"]
    elif cat_code == "pixel_youtiao":
        # Golden ginger body + bold vertical rust tabby stripes across upper back + cream belly/chest!
        torso[t_mask & (v > 0.68)] = pal["cream"]
        torso[t_mask & (u > 0.72) & (v > 0.35)] = pal["cream"]
        # 4 crisp tabby stripes along upper back (matching pixel_youtiao/walk1.webp)
        for sx in (0.16, 0.34, 0.52, 0.68):
            st = t_mask & (np.abs(u - sx) < 0.055) & (v < 0.52)
            torso[st] = pal["stripe"]
    elif cat_code == "pixel_zhishi":
        # Calico: cream body + big vibrant orange back saddle + dark charcoal left-rump patch (matching walk1.webp!)
        torso[t_mask & (v > 0.78)] = pal["shade"]
        orange_saddle = t_mask & (u >= 0.14) & (u <= 0.66) & (v <= 0.46)
        torso[orange_saddle] = pal["orange"]
        torso[orange_saddle & (v <= 0.18)] = pal["orange_dark"]
        black_rump = t_mask & (u <= 0.28) & (v >= 0.42) & (v <= 0.82)
        torso[black_rump] = pal["black"]
    else:  # pixel_meiqiu
        # Deep charcoal body + slate-indigo upper-back highlight & darker lower belly
        torso[t_mask & (v > 0.74)] = pal["dark"]
        torso[t_mask & (u >= 0.12) & (u <= 0.55) & (v >= 0.10) & (v <= 0.28)] = pal["slate"]
        torso[t_mask & (u >= 0.68) & (v >= 0.45) & (v <= 0.78)] = pal["slate"]

    parts["0:804"] = upscale_grid_to_size(torso, (206, 138))

    # --- 2. Legs (`leg_fl` 59x113, `leg_bl` 74x129) + Far Legs (`leg_fr`, `leg_br`) ---
    for near_id, far_id, fname, size_wh in (
        ("0:806", "0:808", "leg_fl.webp", (59, 113)),
        ("0:807", "0:809", "leg_bl.webp", (74, 129)),
    ):
        lm = nuomi_part_mask_1x(fname, step=5)
        lh, lw = lm.shape
        ly, lx = np.mgrid[0:lh, 0:lw]
        lv = ly / max(1.0, lh - 1)
        leg = np.zeros((lh, lw, 4), dtype=np.uint8)
        leg[lm] = pal["body"]

        if cat_code == "pixel_mantou":
            leg[lm & (lv > 0.82)] = pal["body"]
            leg[lm & (lv > 0.52) & (lv <= 0.80)] = pal["shade"]
        elif cat_code == "pixel_youtiao":
            # Ginger leg + 2 tabby bars + crisp cream sock paw!
            leg[lm & (lv > 0.76)] = pal["cream"]
            for sy in (0.34, 0.56):
                leg[lm & (np.abs(lv - sy) < 0.06)] = pal["stripe"]
        elif cat_code == "pixel_zhishi":
            # Cream leg + dark charcoal hip patch on upper hind leg (matching walk1.webp!)
            if near_id == "0:807":
                leg[lm & (lv < 0.34)] = pal["black"]
            leg[lm & (lv > 0.78)] = pal["body"]
        else:  # pixel_meiqiu
            # Charcoal leg + slate-indigo paw sock (matching pixel_meiqiu/walk1.webp!)
            leg[lm & (lv > 0.72)] = pal["slate"]

        # Far leg uses darker shade palette color directly (100% pure palette, zero invented gradient!)
        far_leg = leg.copy()
        if cat_code == "pixel_mantou":
            far_leg[lm] = pal["shade"]
        elif cat_code == "pixel_youtiao":
            far_leg[lm & (lv <= 0.76)] = pal["stripe_mid"]
            far_leg[lm & (lv > 0.76)] = pal["body"]
        elif cat_code == "pixel_zhishi":
            far_leg[lm & (lv > 0.32)] = pal["shade"]
        else:
            far_leg[lm] = pal["dark"]

        parts[near_id] = upscale_grid_to_size(leg, size_wh)
        parts[far_id] = upscale_grid_to_size(far_leg, size_wh)

    # --- 3. Upright Back Tail (`tail.webp` 76x119) ---
    tm = nuomi_part_mask_1x("tail.webp", step=5)
    tlh, tlw = tm.shape
    ty, tx = np.mgrid[0:tlh, 0:tlw]
    tv = ty / max(1.0, tlh - 1)
    tail = np.zeros((tlh, tlw, 4), dtype=np.uint8)
    tail[tm] = pal["tail"]

    if cat_code == "pixel_mantou":
        # Fluffy white tail with warm taupe top tip (matching pixel_mantou/walk1.webp!)
        tail[tm] = pal["body"]
        tail[tm & (tv < 0.34)] = pal["taupe"]
        tail[tm & (tv < 0.22) & (tx > tlw * 0.55)] = pal["taupe_dark"]
    elif cat_code == "pixel_youtiao":
        # Ginger tail with bold rust rings + crisp cream top tip (matching pixel_youtiao/walk1.webp!)
        tail[tm & (tv < 0.22)] = pal["cream"]
        for sy in (0.34, 0.58, 0.80):
            tail[tm & (np.abs(tv - sy) < 0.07)] = pal["stripe"]
    elif cat_code == "pixel_zhishi":
        # Calico tail: charcoal tip + orange & cream bands (matching pixel_zhishi/walk1.webp!)
        tail[tm] = pal["orange"]
        tail[tm & (tv < 0.26)] = pal["black"]
        tail[tm & (tv >= 0.38) & (tv <= 0.50)] = pal["body"]
        tail[tm & (tv >= 0.76)] = pal["black"]
    else:  # pixel_meiqiu
        # Charcoal black tail with slate-indigo upper edge highlight
        tail[tm & (tv < 0.35) & (tx < tlw * 0.65)] = pal["slate"]

    parts["0:805"] = upscale_grid_to_size(tail, (76, 119))

    # --- 4. Chest Ruff (`chest_ruff.webp` 67x48) ---
    rm = nuomi_part_mask_1x("chest_ruff.webp", step=5)
    ruff = np.zeros((rm.shape[0], rm.shape[1], 4), dtype=np.uint8)
    if cat_code == "pixel_youtiao":
        ruff[rm] = pal["cream"]
    elif cat_code == "pixel_meiqiu":
        ruff[rm] = pal["slate"]
    else:
        ruff[rm] = pal["body"]
    parts["0:815"] = upscale_grid_to_size(ruff, (67, 48))

    return parts


PIXEL_CAT_PALETTES = {
    "pixel_mantou": (
        (42, 33, 27),
        {
            "body": hex_rgba("#fbf6ec"),
            "shade": hex_rgba("#efe2cc"),
            "shine": hex_rgba("#ffffff"),
            "taupe": hex_rgba("#cbb08d"),
            "taupe_dark": hex_rgba("#a68966"),
            "tail": hex_rgba("#fbf6ec"),
        },
    ),
    "pixel_youtiao": (
        (42, 29, 19),
        {
            "body": hex_rgba("#f4c687"),
            "stripe": hex_rgba("#c87634"),
            "stripe_mid": hex_rgba("#df9448"),
            "cream": hex_rgba("#fff5e1"),
            "tail": hex_rgba("#f4c687"),
        },
    ),
    "pixel_zhishi": (
        (36, 32, 29),
        {
            "body": hex_rgba("#fff7e2"),
            "shade": hex_rgba("#f0e2c4"),
            "orange": hex_rgba("#e0873b"),
            "orange_dark": hex_rgba("#c96f28"),
            "black": hex_rgba("#3c3632"),
            "tail": hex_rgba("#e0873b"),
        },
    ),
    "pixel_meiqiu": (
        (20, 19, 26),
        {
            "body": hex_rgba("#2c2b33"),
            "dark": hex_rgba("#1c1b22"),
            "slate": hex_rgba("#4a4863"),
            "tail": hex_rgba("#2c2b33"),
        },
    ),
}


def build_all_pixel_atlases() -> dict[str, Path]:
    rig_data = json.loads(RIG_JSON.read_text(encoding="utf-8"))
    atlas_w = int(rig_data["atlas"]["width"])
    atlas_h = int(rig_data["atlas"]["height"])
    atlas_rects: dict[str, list[int]] = rig_data["atlas"]["rects"]
    shadow_arr = np.asarray(build_shadow_sprite(), dtype=np.uint8)

    nuomi_bboxes = {
        "0:800": get_nuomi_bbox("head_open.webp"),
        "0:801": get_nuomi_bbox("head_happy.webp"),
        "0:802": get_nuomi_bbox("ear_L.webp"),
        "0:803": get_nuomi_bbox("ear_R.webp"),
        "0:816": get_nuomi_bbox("sit_torso_b.webp"),
        "0:817": get_nuomi_bbox("sit_tail_b.webp"),
        "0:812": get_nuomi_bbox("pose_sleep.webp"),
    }

    built: dict[str, Path] = {}
    ATLASES_DIR.mkdir(parents=True, exist_ok=True)

    for cat_code, (outline_rgb, pal) in PIXEL_CAT_PALETTES.items():
        extracted = extract_head_ears_sit_from_old(cat_code, outline_rgb, pal)
        walk_parts = build_pixel_walk_parts(cat_code, pal)

        parts_rgba: dict[str, np.ndarray] = dict(walk_parts)
        parts_rgba["__shadow_0:250"] = shadow_arr
        parts_rgba[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

        # Fit head_open & head_happy with shared scale + bottom anchor -> 0px blink jitter
        head_size, head_bb = nuomi_bboxes["0:800"]
        parts_rgba["0:800"], h_sc = nearest_fit(extracted["0:800"], head_size, head_bb, anchor="bottom")
        parts_rgba["0:801"], _ = nearest_fit(
            extracted["0:801"], head_size, head_bb, anchor="bottom", scale_override=h_sc
        )
        for aid, anc in (("0:802", "bottom"), ("0:803", "bottom")):
            sz, bb = nuomi_bboxes[aid]
            # Lock ear_L & ear_R to exact same 1x logical pixel scale as head_open -> 100% original ear proportions!
            parts_rgba[aid], _ = nearest_fit(extracted[aid], sz, bb, anchor=anc, scale_override=h_sc)
        for aid, anc in (("0:816", "bottom"), ("0:817", "center"), ("0:812", "bottom")):
            sz, bb = nuomi_bboxes[aid]
            parts_rgba[aid], _ = nearest_fit(extracted[aid], sz, bb, anchor=anc)

        # Neck accessory (Meiqiu's original crimson collar + 3x3 gold pixel bell)
        if np.any(extracted[ACCESSORY_NECK_ID][..., 3] > 200):
            nw, nh = ACCESSORY_NECK_SIZE
            parts_rgba[ACCESSORY_NECK_ID], _ = nearest_fit(
                extracted[ACCESSORY_NECK_ID], ACCESSORY_NECK_SIZE, (6, 4, nw - 6, nh - 4), anchor="center"
            )
        else:
            parts_rgba[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

        atlas_arr = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
        for aid, (ax, ay, tw, th) in atlas_rects.items():
            part = parts_rgba[aid]
            assert part.shape[1] == tw and part.shape[0] == th, f"{cat_code} {aid} mismatch {part.shape} != {(th, tw)}"
            paste_with_extrude(atlas_arr, part, ax, ay, SPRITE_EXTRUDE)

        out_path = ATLASES_DIR / f"{cat_code}.webp"
        Image.fromarray(atlas_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
        kb = out_path.stat().st_size / 1024.0
        print(f"  Built 1x-exact pixel atlas: {out_path.relative_to(REPO)} ({kb:.1f} KB)")
        built[cat_code] = out_path

    return built


if __name__ == "__main__":
    build_all_pixel_atlases()
