"""Compile V7 silky-smooth 60fps Pixel Cat atlases on `public/nook/rig/pixel-cat-rig.json`
matching `GOLD: pixel_mantou.webp` (`pixel_mantou.webp` itself is NEVER overwritten!):
  - `public/nook/rig/atlases/pixel_youtiao.webp` (recompiled from V6 `pixel_youtiao_v6_sheet_4x3_v2` with
    complete iterative exterior outline peel & discrete flat-palette far legs)
  - `public/nook/rig/atlases/pixel_zhishi.webp` (recompiled from V6 `pixel_zhishi_v6_sheet_4x3_v2` with
    2-stage patch-aware exterior outline peel & discrete flat-palette far legs)
  - `public/nook/rig/atlases/pixel_meiqiu.webp` (compiled from regenerated V7 `pixel_meiqiu_v7_sheet_4x3`
    with high-contrast velvet-charcoal + slate-violet highlights, big golden eyes, luminous golden `^ ^`
    happy eyes, snug crimson bell collar, and discrete flat-palette far legs)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from build_prototype_atlases import (
    GRID_11_SLOTS,
    ROUND_HEAD_BBOX,
    clean_pixel_head_chin,
    extract_feathered_chest_ruff,
    fit_tail_bottom_right,
    pack_atlas,
    quantize_to_palette,
    remove_tiny_specks,
)
from build_v6_all_cats import YOUTIAO_PALETTE, ZHISHI_PALETTE
from compile_all_cat_atlases import (
    NUOMI_ASSETS,
    REPO,
    chroma_key_universal,
    fit_rgba_into_target_bbox,
    get_tight_bbox,
)
from compile_study_cat_rig import (
    ACCESSORY_HEAD_ID,
    ACCESSORY_HEAD_SIZE,
    ACCESSORY_NECK_ID,
    ACCESSORY_NECK_SIZE,
    build_shadow_sprite,
)

PIXEL_RIG_JSON = REPO / "public" / "nook" / "rig" / "pixel-cat-rig.json"
LEGACY_BRAIN = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\4d76aa79-dccd-4d87-987c-66cca3452351")
CURRENT_BRAIN = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\3ba475f4-44c9-4929-91cb-286d436990d3")

YOUTIAO_V6_SHEET = LEGACY_BRAIN / "pixel_youtiao_v6_sheet_4x3_v2_1797183956127.jpg"
ZHISHI_V6_SHEET = LEGACY_BRAIN / "pixel_zhishi_v6_sheet_4x3_v2_1797183931362.jpg"

# High-contrast V7 velvet-charcoal + bright slate-violet Meiqiu palette (13 exact discrete retro colors!)
MEIQIU_V7_PALETTE = np.array(
    [
        [20, 19, 26],     # 0: midnight outline (#14131A) — stripped from exterior before Pass 2!
        [38, 36, 52],     # 1: deeper velvet-charcoal far-leg & shadow (#262434, L=38)
        [54, 52, 72],     # 2: authentic velvet black-charcoal main coat (#363448, L=55)
        [88, 84, 118],    # 3: slate-violet fur tuft & leg rim highlight (#585476, L=89)
        [136, 132, 174],  # 4: luminous pale lavender-slate shine (#8884AE, L=138)
        [214, 138, 152],  # 5: dusty rose inner ear & blush (#D68A98)
        [234, 174, 186],  # 6: pale rose nose & inner ear highlight (#EAAEBA)
        [142, 59, 86],    # 7: crimson-berry collar (#8E3B56)
        [184, 84, 114],   # 8: crimson collar highlight (#B85472)
        [217, 119, 6],    # 9: deep amber-gold eye/bell shade (#D97706)
        [251, 191, 36],   # 10: luminous golden-amber eye/bell & happy `^ ^` (#FBBF24)
        [254, 240, 138],  # 11: bright lemon-gold shine (#FEF08A)
        [255, 255, 255],  # 12: pure white eye catchlight (#FFFFFF)
    ],
    dtype=np.float32,
)

# Exact discrete palette-preserving far-leg shading maps (RGB -> gentle 1-step darker RGB in the EXACT same palette!)
YOUTIAO_FAR_MAP: dict[tuple[int, int, int], tuple[int, int, int]] = {
    (255, 255, 255): (236, 214, 184),
    (255, 245, 225): (236, 214, 184),
    (236, 214, 184): (221, 188, 155),
    (221, 188, 155): (221, 188, 155),
    (244, 198, 135): (223, 148, 72),
    (223, 148, 72): (200, 118, 52),
    (200, 118, 52): (168, 93, 36),
    (168, 93, 36): (168, 93, 36),
    (124, 72, 42): (124, 72, 42),
    (240, 149, 154): (221, 188, 155),
    (43, 29, 18): (43, 29, 18),
}

ZHISHI_FAR_MAP: dict[tuple[int, int, int], tuple[int, int, int]] = {
    (255, 255, 255): (240, 226, 196),
    (255, 247, 226): (240, 226, 196),
    (240, 226, 196): (218, 196, 166),
    (218, 196, 166): (218, 196, 166),
    (235, 160, 88): (224, 135, 59),
    (224, 135, 59): (201, 111, 40),
    (201, 111, 40): (201, 111, 40),
    (106, 98, 92): (82, 75, 69),
    (82, 75, 69): (60, 54, 50),
    (60, 54, 50): (60, 54, 50),
    (246, 138, 153): (218, 196, 166),
    (35, 31, 29): (35, 31, 29),
}

MEIQIU_FAR_MAP: dict[tuple[int, int, int], tuple[int, int, int]] = {
    (136, 132, 174): (88, 84, 118),
    (88, 84, 118): (54, 52, 72),
    (54, 52, 72): (38, 36, 52),
    (38, 36, 52): (38, 36, 52),
    (20, 19, 26): (20, 19, 26),
}


def flood_peel_exterior_outline(
    rgba: np.ndarray,
    max_iters: int,
    dark_lum_thresh: float,
    protect_deep_patch_thresh: float | None = None,
) -> np.ndarray:
    """Iteratively peel exterior dark outline pixels touching the outside background so Pass 2
    draws ONE exact 1-logical-pixel outer outline with ZERO chunky double-borders!

    When `protect_deep_patch_thresh` is set (for calico `pixel_zhishi`), Stage 1 peels true outline
    ink (`lum < dark_lum_thresh`), and Stage 2 peels thin 1-2px charcoal AA rim (`lum < protect_deep_patch_thresh`)
    ONLY where a dark border pixel sits directly adjacent to bright cream coat (not a solid calico patch!).
    """
    out = rgba.copy()

    def exterior_mask(fg_mask: np.ndarray) -> np.ndarray:
        padded = np.pad(~fg_mask, 1, mode="constant", constant_values=True)
        lbl, _ = ndimage.label(padded)
        return (lbl == lbl[0, 0])[1:-1, 1:-1]

    # Stage 1: Iterative 4-connected peel of dark exterior outline pixels
    struct4 = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool)
    for _ in range(max_iters):
        fg = out[..., 3] >= 128
        if not np.any(fg):
            break
        ext = exterior_mask(fg)
        touches_ext = ndimage.binary_dilation(ext, structure=struct4) & fg
        lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
        peel = touches_ext & (lum < dark_lum_thresh)
        if not np.any(peel):
            break
        out[peel] = (0, 0, 0, 0)

    # Stage 2 (Calico patch-aware AA rim cleanup): peel thin dark rim pixels touching both ext & light coat
    if protect_deep_patch_thresh is not None:
        for _ in range(3):
            fg = out[..., 3] >= 128
            if not np.any(fg):
                break
            ext = exterior_mask(fg)
            touches_ext = ndimage.binary_dilation(ext, structure=struct4) & fg
            lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
            is_dark = fg & (lum < protect_deep_patch_thresh)
            is_light = fg & (lum >= 165.0)
            # Only peel dark rim pixels that are thin (<= 2px deep) AND adjacent to bright coat
            near_light = ndimage.binary_dilation(is_light, iterations=2)
            deep_dark = ndimage.binary_erosion(is_dark, iterations=2)
            thick_patch = ndimage.binary_dilation(deep_dark, iterations=2)
            peel2 = touches_ext & is_dark & near_light & (~thick_patch)
            if not np.any(peel2):
                break
            out[peel2] = (0, 0, 0, 0)

    return out


def make_pixel_far_leg(
    near_leg: np.ndarray,
    far_map: dict[tuple[int, int, int], tuple[int, int, int]],
    palette: np.ndarray,
) -> np.ndarray:
    """Shift every opaque pixel to its exact discrete darker palette shade (0 new colors created!)."""
    out = near_leg.copy()
    fg = out[..., 3] >= 128
    out[~fg] = (0, 0, 0, 0)
    if not np.any(fg):
        return out
    # Map every color via discrete lookup table (fallback to darkened nearest palette color)
    rgb = out[..., :3]
    for src_c, dst_c in far_map.items():
        m = fg & (rgb[..., 0] == src_c[0]) & (rgb[..., 1] == src_c[1]) & (rgb[..., 2] == src_c[2])
        if np.any(m):
            out[m, 0] = dst_c[0]
            out[m, 1] = dst_c[1]
            out[m, 2] = dst_c[2]
    # Re-snap to exact palette just in case
    return quantize_to_palette(out, palette)


def clean_pixel_leg_v7(
    leg_rgba: np.ndarray,
    fill_rgba: tuple[int, int, int, int],
    contour_rgba: tuple[int, int, int, int],
    dark_lum_thresh: float,
    add_highlight_rim: bool = False,
) -> np.ndarray:
    """Clean top socket dark lines into body fill, replace side contour ink with warm/violet contour,
    and optionally ensure crisp readable outer rim highlights on dark-coat legs (Meiqiu)."""
    out = leg_rgba.copy()
    x0, y0, x1, y1 = get_tight_bbox(out, thresh=128)
    h = max(1, y1 - y0)
    yy = np.arange(out.shape[0])[:, None]
    fg = out[..., 3] >= 128
    lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]

    # Top 30% socket: replace any leftover dark outline with body fill
    top_socket = fg & (yy <= y0 + int(round(h * 0.30))) & (lum < dark_lum_thresh)
    out[top_socket] = fill_rgba

    padded_bg = np.pad(~fg, 1, mode="constant", constant_values=True)
    lbl, _ = ndimage.label(padded_bg)
    ext_bg = (lbl == lbl[0, 0])[1:-1, 1:-1]
    dist_from_bg = ndimage.distance_transform_edt(~ext_bg)

    if add_highlight_rim:
        # On dark velvet-charcoal Meiqiu, add a crisp 3.0px slate-violet rim on mid-shaft sides
        # so front/back legs read with razor separation against the dark charcoal torso!
        side_rim = (
            fg
            & (yy > y0 + int(round(h * 0.22)))
            & (yy < y1 - int(round(h * 0.14)))
            & (dist_from_bg <= 3.0)
            & (lum < 82.0)
        )
        out[side_rim] = contour_rgba
    else:
        mid_outer_dark = (
            fg
            & (yy > y0 + int(round(h * 0.30)))
            & (yy < y1 - int(round(h * 0.12)))
            & (dist_from_bg <= 2.8)
            & (lum < dark_lum_thresh)
        )
        out[mid_outer_dark] = contour_rgba

    # Bottom 12% paw sole: strip dark outline so Pass 2 draws clean 1px sole line
    bottom_outer_dark = fg & (yy >= y1 - int(round(h * 0.12))) & (dist_from_bg <= 2.5) & (lum < dark_lum_thresh)
    out[bottom_outer_dark] = (0, 0, 0, 0)
    return out


def compile_pixel_cat_v7(
    cat_code: str,
    sheet_path: Path,
    palette: np.ndarray,
    far_map: dict[tuple[int, int, int], tuple[int, int, int]],
    dark_lum_thresh: float,
    protect_deep_patch_thresh: float | None,
    body_fill: tuple[int, int, int, int],
    leg_contour: tuple[int, int, int, int],
    has_neck_acc: bool,
    dark_coat: bool,
    rig_data: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> dict[str, np.ndarray]:
    sheet_img = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet_img.size
    cw, ch = sw / 4.0, sh / 3.0

    parts: dict[str, np.ndarray] = {}
    head_scale: float | None = None
    for col, row, aid in GRID_11_SLOTS:
        cell = sheet_img.crop(
            (int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch)))
        )
        keyed = chroma_key_universal(cell, "pixel", keep_all_components=False)
        t_sz, t_bb = nuomi_info[aid]
        if aid == "0:800":
            aligned, head_scale = fit_rgba_into_target_bbox(keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom")
        elif aid == "0:801":
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom", uniform_scale_override=head_scale
            )
        elif aid in ("0:802", "0:803"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, (3, 2, t_sz[0] - 3, t_sz[1] - 1), "pixel", anchor="bottom")
        elif aid == "0:805":
            aligned = fit_tail_bottom_right(keyed, t_sz, t_bb, "pixel")
        elif aid in ("0:806", "0:807", "0:816", "0:812"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="bottom")
        else:
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="center")

        q = quantize_to_palette(aligned, palette)
        q = remove_tiny_specks(q, min_pixels=16)

        if aid in ("0:806", "0:807"):
            q = flood_peel_exterior_outline(q, max_iters=3, dark_lum_thresh=dark_lum_thresh, protect_deep_patch_thresh=protect_deep_patch_thresh)
            q = clean_pixel_leg_v7(q, body_fill, leg_contour, dark_lum_thresh, add_highlight_rim=dark_coat)
        elif aid == "0:812":
            q = flood_peel_exterior_outline(q, max_iters=4, dark_lum_thresh=dark_lum_thresh, protect_deep_patch_thresh=protect_deep_patch_thresh)
        elif aid in ("0:800", "0:801"):
            q = flood_peel_exterior_outline(q, max_iters=4, dark_lum_thresh=dark_lum_thresh, protect_deep_patch_thresh=protect_deep_patch_thresh)
            q = clean_pixel_head_chin(q, body_fill, dark_lum_thresh)
        else:
            q = flood_peel_exterior_outline(q, max_iters=4, dark_lum_thresh=dark_lum_thresh, protect_deep_patch_thresh=protect_deep_patch_thresh)

        parts[aid] = quantize_to_palette(remove_tiny_specks(q, min_pixels=12), palette)

    # Discrete flat-palette far legs (ZERO gradient colors!)
    parts["0:808"] = make_pixel_far_leg(parts["0:806"], far_map, palette)
    parts["0:809"] = make_pixel_far_leg(parts["0:807"], far_map, palette)
    parts["0:815"] = quantize_to_palette(
        extract_feathered_chest_ruff(parts["0:804"], nuomi_info["0:815"][0], "pixel", dark_coat=dark_coat),
        palette,
    )
    parts["__shadow_0:250"] = shadow_arr

    hw, hh = ACCESSORY_HEAD_SIZE
    nw, nh = ACCESSORY_NECK_SIZE
    parts[ACCESSORY_HEAD_ID] = np.zeros((hh, hw, 4), dtype=np.uint8)
    if has_neck_acc:
        acc_cell = sheet_img.crop((int(round(3 * cw)), int(round(2 * ch)), sw, sh))
        keyed_acc = chroma_key_universal(acc_cell, "pixel", keep_all_components=True)
        aligned_acc, _ = fit_rgba_into_target_bbox(
            keyed_acc, ACCESSORY_NECK_SIZE, (4, 2, nw - 4, nh - 2), "pixel", anchor="top"
        )
        q_acc = quantize_to_palette(aligned_acc, palette)
        q_acc = flood_peel_exterior_outline(q_acc, max_iters=3, dark_lum_thresh=36.0)
        parts[ACCESSORY_NECK_ID] = remove_tiny_specks(q_acc, min_pixels=10)
    else:
        parts[ACCESSORY_NECK_ID] = np.zeros((nh, nw, 4), dtype=np.uint8)

    # Strict discrete palette audit!
    unique_colors: set[tuple[int, int, int]] = set()
    for aid, arr in parts.items():
        if aid == "__shadow_0:250":
            continue
        fg = arr[..., 3] >= 128
        if np.any(fg):
            cols = np.unique(arr[fg, :3].reshape(-1, 3), axis=0)
            for c in cols:
                unique_colors.add((int(c[0]), int(c[1]), int(c[2])))
    print(f"  [{cat_code}] discrete palette count = {len(unique_colors)} (limit <= {len(palette)})")
    assert len(unique_colors) <= len(palette), f"{cat_code} palette exploded to {len(unique_colors)} colors!"

    pack_atlas(cat_code, parts, rig_data)
    return parts


def main() -> None:
    targets = set(sys.argv[1:]) if len(sys.argv) > 1 else {"pixel_youtiao", "pixel_zhishi", "pixel_meiqiu"}
    pixel_rig = json.loads(PIXEL_RIG_JSON.read_text(encoding="utf-8"))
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

    if "pixel_youtiao" in targets:
        compile_pixel_cat_v7(
            "pixel_youtiao",
            YOUTIAO_V6_SHEET,
            YOUTIAO_PALETTE,
            YOUTIAO_FAR_MAP,
            dark_lum_thresh=96.0,
            protect_deep_patch_thresh=None,
            body_fill=(244, 198, 135, 255),
            leg_contour=(200, 118, 52, 255),
            has_neck_acc=False,
            dark_coat=False,
            rig_data=pixel_rig,
            nuomi_info=nuomi_info,
            shadow_arr=shadow_arr,
        )

    if "pixel_zhishi" in targets:
        compile_pixel_cat_v7(
            "pixel_zhishi",
            ZHISHI_V6_SHEET,
            ZHISHI_PALETTE,
            ZHISHI_FAR_MAP,
            dark_lum_thresh=45.0,
            protect_deep_patch_thresh=92.0,
            body_fill=(255, 247, 226, 255),
            leg_contour=(218, 196, 166, 255),
            has_neck_acc=False,
            dark_coat=False,
            rig_data=pixel_rig,
            nuomi_info=nuomi_info,
            shadow_arr=shadow_arr,
        )

    if "pixel_meiqiu" in targets:
        cands = sorted(CURRENT_BRAIN.glob("pixel_meiqiu_v7_sheet_4x3*.jpg"), key=lambda p: p.stat().st_mtime)
        if not cands:
            cands = sorted(CURRENT_BRAIN.glob("pixel_meiqiu_v7_sheet_4x3*.png"), key=lambda p: p.stat().st_mtime)
        assert cands, f"No pixel_meiqiu_v7_sheet_4x3 found in {CURRENT_BRAIN}"
        meiqiu_sheet = cands[-1]
        print(f"Using Meiqiu V7 sheet: {meiqiu_sheet.name}")
        compile_pixel_cat_v7(
            "pixel_meiqiu",
            meiqiu_sheet,
            MEIQIU_V7_PALETTE,
            MEIQIU_FAR_MAP,
            dark_lum_thresh=30.0,  # strips ONLY #14131A (L=20) outline, keeps #262434/#363448 velvet charcoal!
            protect_deep_patch_thresh=None,
            body_fill=(54, 52, 72, 255),
            leg_contour=(88, 84, 118, 255),  # crisp #585476 slate-violet leg edge separation!
            has_neck_acc=True,
            dark_coat=True,
            rig_data=pixel_rig,
            nuomi_info=nuomi_info,
            shadow_arr=shadow_arr,
        )


if __name__ == "__main__":
    main()
