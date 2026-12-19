"""Compile V7 60fps Watercolor (`journal_mianmian`, `journal_guihua`) atlases from our spacious
`2 x (3x2)` Nuomi-locked sheets, and export shared atlas helpers (`crop_3x2_cell`, `harden_collage_alpha`).

Preserves `journal_nuomi.webp` and `pixel_mantou.webp` 100% untouched!
Note: Collage cats (`collage_zhituan`, `collage_yunduo`, `collage_hupo`) were promoted to the
dedicated V10 true-60fps 1024x1024 zero-splice skeletal pipeline in `scripts/build_collage_v10_atlases.py`
and are intentionally not overwritten by this script.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from build_prototype_atlases import fit_tail_bottom_right, pack_atlas, remove_tiny_specks
from compile_all_cat_atlases import (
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
    build_shadow_sprite,
)

STUDY_RIG_JSON = REPO / "public" / "nook" / "rig" / "study-cat-rig.json"
CURRENT_BRAIN = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\3ba475f4-44c9-4929-91cb-286d436990d3")


def find_latest(pattern: str) -> Path:
    cands = sorted(CURRENT_BRAIN.glob(pattern), key=lambda p: p.stat().st_mtime)
    assert cands, f"No asset matching {pattern} in {CURRENT_BRAIN}"
    return cands[-1]


def crop_3x2_cell(img: Image.Image, col: int, row: int, margin: int = 4) -> Image.Image:
    w, h = img.size
    cw, ch = w / 3.0, h / 2.0
    x0 = max(0, int(round(col * cw)) + margin)
    y0 = max(0, int(round(row * ch)) + margin)
    x1 = min(w, int(round((col + 1) * cw)) - margin)
    y1 = min(h, int(round((row + 1) * ch)) - margin)
    return img.crop((x0, y0, x1, y1))


def despill_green_clean(rgba: np.ndarray, style: str) -> np.ndarray:
    """Eliminate any residual green/chartreuse chroma fringe along edges."""
    arr = rgba.astype(np.float32).copy()
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    # Any pixel where green exceeds warm/neutral max(R, B)
    max_rb = np.maximum(r, b)
    excess = np.maximum(0.0, g - max_rb)
    # Stronger cleanup near translucent/edge pixels and olive fringe
    fg = a > 12
    if not np.any(fg):
        return rgba
    dist_in = ndimage.distance_transform_edt(fg)
    edge = dist_in <= 4.5
    # On warm coats (journal/collage cats without green fur), cap green to max_rb on edge pixels,
    # and softly attenuate green excess even inside (while preserving golden-yellow osmanthus blossoms where R > G!)
    g_new = np.where(edge & (excess > 2.0), np.minimum(g, max_rb + 1.0), g)
    # Remove semi-transparent chartreuse fringes completely
    if style == "journal":
        a_new = np.where(edge & (excess > 18.0) & (a < 180.0), 0.0, a)
    else:
        a_new = np.where(edge & (excess > 14.0) & (a < 210.0), 0.0, a)
    arr[..., 1] = g_new
    arr[..., 3] = a_new
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def feather_watercolor_ear_l_base(ear_rgba: np.ndarray) -> np.ndarray:
    """Softly feather the lower-right ~20% base of watercolor `ear_L` (matching Nuomi's `ear_L.webp`!)
    so `[13] EarLImg` melts invisibly into the forehead fur."""
    arr = ear_rgba.astype(np.float32).copy()
    h, w = arr.shape[:2]
    fg = arr[..., 3] > 20
    if not np.any(fg):
        return ear_rgba
    x0, y0, x1, y1 = get_tight_bbox(ear_rgba, thresh=20)
    bw, bh = max(1.0, float(x1 - x0)), max(1.0, float(y1 - y0))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx - x0) / bw  # 0 left .. 1 right
    ny = (yy - y0) / bh  # 0 top .. 1 bottom
    # Diagonal coordinate running toward bottom-right corner (`0.55*nx + 0.85*ny`)
    diag = 0.48 * nx + 0.88 * ny
    fade = np.clip((1.18 - diag) / 0.24, 0.0, 1.0)
    fade = fade * fade * (3.0 - 2.0 * fade)
    # Apply only in bottom-right region (`ny > 0.68`) so ear tip and osmanthus blossoms stay 100% crisp!
    mask = ny > 0.72
    arr[..., 3] = np.where(mask, arr[..., 3] * fade, arr[..., 3])
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def soften_watercolor_chest_ruff(ruff_rgba: np.ndarray) -> np.ndarray:
    """Apply subtle soft watercolor edge feathering around the chest ruff perimeter so it blends smoothly."""
    arr = ruff_rgba.astype(np.float32).copy()
    fg = arr[..., 3] > 20
    if not np.any(fg):
        return ruff_rgba
    dist_in = ndimage.distance_transform_edt(fg)
    edge_fade = np.clip(dist_in / 4.0, 0.0, 1.0)
    arr[..., 3] *= edge_fade
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def harden_collage_alpha(rgba: np.ndarray, low: float = 0.30, high: float = 0.75) -> np.ndarray:
    """Eliminate semi-transparent haze on torn-washi collage sprites so WebGL2 Pass-2 sticker shader
    never blooms into white milk-fog (`topSemi <= 0.12`, crisp deckled 1px anti-aliased edge!)."""
    arr = rgba.astype(np.float32).copy()
    a = arr[..., 3] / 255.0
    a_hard = np.clip((a - low) / max(1e-4, high - low), 0.0, 1.0)
    # Smoothstep only across the 1px physical paper edge
    a_hard = a_hard * a_hard * (3.0 - 2.0 * a_hard)
    arr[..., 3] = a_hard * 255.0
    arr[arr[..., 3] < 6.0] = 0.0
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def load_clean_canonical_sleep(cat_code: str, style: str, target_size: tuple[int, int], target_bbox: tuple[int, int, int, int]) -> np.ndarray:
    """Reuse canonical `public/nook/cats/<cat>/sleep.webp` with baked ground shadow (and baked white
    sticker border for collage cats) cleanly stripped so `PoseSleepMesh` matches the binder art 100%!"""
    src = np.asarray(Image.open(CATS_DIR / cat_code / "sleep.webp").convert("RGBA"), dtype=np.uint8)
    arr = src.copy()
    h, w = arr.shape[:2]
    a = arr[..., 3]
    # Strip translucent ground shadow beneath the curled cat (low alpha + dark neutral gray in bottom 22%)
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    sat = np.max(arr[..., :3], axis=-1).astype(np.float32) - np.min(arr[..., :3], axis=-1).astype(np.float32)
    yy = np.arange(h)[:, None]
    if style == "collage":
        # Strip semi-transparent drop shadow AND baked bright white sticker rim (`lum > 246 & sat < 10`) on exterior
        is_shadow = (a < 215) & (lum < 195)
        arr[is_shadow] = (0, 0, 0, 0)
        # Iteratively peel baked white sticker halo on exterior (up to 8px on 512px source)
        struct4 = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool)
        for _ in range(10):
            fg = arr[..., 3] > 128
            if not np.any(fg):
                break
            padded = np.pad(~fg, 1, mode="constant", constant_values=True)
            lbl, _ = ndimage.label(padded)
            ext = (lbl == lbl[0, 0])[1:-1, 1:-1]
            ring = ndimage.binary_dilation(ext, structure=struct4) & fg
            lum2 = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
            sat2 = np.max(arr[..., :3], axis=-1).astype(np.float32) - np.min(arr[..., :3], axis=-1).astype(np.float32)
            # Only peel pure flat sticker white (NOT warm cream fur `#FAF3E4` which has sat >= 14 or warm R-B >= 10)
            rb_diff = arr[..., 0].astype(np.float32) - arr[..., 2].astype(np.float32)
            peel = ring & (lum2 > 243.0) & (sat2 < 11.0) & (rb_diff < 9.0)
            if not np.any(peel):
                break
            arr[peel] = (0, 0, 0, 0)
    else:
        # Watercolor: strip soft translucent drop shadow below bottom 72%
        is_shadow = (yy > int(h * 0.68)) & (a < 185) & (lum < 210) & (sat < 35)
        arr[is_shadow] = (0, 0, 0, 0)

    arr = remove_tiny_specks(arr, min_pixels=80)
    fitted, _ = fit_rgba_into_target_bbox(arr, target_size, target_bbox, style, anchor="bottom")
    if style == "collage":
        fitted = harden_collage_alpha(fitted)
    return fitted


def compile_watercolor_v7(
    cat_code: str,
    sheet_a_path: Path,
    sheet_b_path: Path,
    far_leg_tint: tuple[float, float, float],
    rig_data: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> dict[str, np.ndarray]:
    img_a = Image.open(sheet_a_path).convert("RGB")
    img_b = Image.open(sheet_b_path).convert("RGB")
    parts: dict[str, np.ndarray] = {}

    def key_cell(im: Image.Image, keep_all: bool = False) -> np.ndarray:
        k = chroma_key_universal(im, "journal", keep_all_components=keep_all)
        k = despill_green_clean(k, "journal")
        return remove_tiny_specks(k, min_pixels=24)

    # Sheet A: (0,0) head_open, (1,0) head_happy, (2,0) chest_ruff, (0,1) ear_L, (1,1) ear_R
    t_sz, t_bb = nuomi_info["0:800"]
    k_ho = key_cell(crop_3x2_cell(img_a, 0, 0))
    parts["0:800"], head_scale = fit_rgba_into_target_bbox(k_ho, t_sz, t_bb, "journal", anchor="bottom")

    t_sz, t_bb = nuomi_info["0:801"]
    k_hh = key_cell(crop_3x2_cell(img_a, 1, 0))
    parts["0:801"], _ = fit_rgba_into_target_bbox(
        k_hh, t_sz, t_bb, "journal", anchor="bottom", uniform_scale_override=head_scale
    )

    t_sz, t_bb = nuomi_info["0:815"]
    k_ruff = key_cell(crop_3x2_cell(img_a, 2, 0))
    ruff_fit, _ = fit_rgba_into_target_bbox(k_ruff, t_sz, t_bb, "journal", anchor="center")
    parts["0:815"] = soften_watercolor_chest_ruff(ruff_fit)

    t_sz, t_bb = nuomi_info["0:802"]
    k_el = key_cell(crop_3x2_cell(img_a, 0, 1), keep_all=True)  # keep osmanthus petals attached!
    el_fit, _ = fit_rgba_into_target_bbox(k_el, t_sz, t_bb, "journal", anchor="bottom")
    parts["0:802"] = feather_watercolor_ear_l_base(el_fit)

    t_sz, t_bb = nuomi_info["0:803"]
    k_er = key_cell(crop_3x2_cell(img_a, 1, 1))
    parts["0:803"], _ = fit_rgba_into_target_bbox(k_er, t_sz, t_bb, "journal", anchor="bottom")

    # Sheet B: (0,0) torso, (1,0) leg_fl, (2,0) leg_bl, (0,1) tail, (1,1) sit_torso_b, (2,1) sit_tail_b
    t_sz, t_bb = nuomi_info["0:804"]
    parts["0:804"], _ = fit_rgba_into_target_bbox(key_cell(crop_3x2_cell(img_b, 0, 0)), t_sz, t_bb, "journal", anchor="center")

    t_sz, t_bb = nuomi_info["0:806"]
    lfl, _ = fit_rgba_into_target_bbox(key_cell(crop_3x2_cell(img_b, 1, 0)), t_sz, t_bb, "journal", anchor="bottom")
    parts["0:806"] = feather_leg_top(lfl, fade_frac=0.14)

    t_sz, t_bb = nuomi_info["0:807"]
    lbl, _ = fit_rgba_into_target_bbox(key_cell(crop_3x2_cell(img_b, 2, 0)), t_sz, t_bb, "journal", anchor="bottom")
    parts["0:807"] = feather_leg_top(lbl, fade_frac=0.14)

    t_sz, t_bb = nuomi_info["0:805"]
    parts["0:805"] = fit_tail_bottom_right(key_cell(crop_3x2_cell(img_b, 0, 1)), t_sz, t_bb, "journal")

    t_sz, t_bb = nuomi_info["0:816"]
    parts["0:816"], _ = fit_rgba_into_target_bbox(key_cell(crop_3x2_cell(img_b, 1, 1)), t_sz, t_bb, "journal", anchor="bottom")

    t_sz, t_bb = nuomi_info["0:817"]
    parts["0:817"], _ = fit_rgba_into_target_bbox(key_cell(crop_3x2_cell(img_b, 2, 1)), t_sz, t_bb, "journal", anchor="bottom")

    # Derived far legs, canonical sleep, shadow, empty accessories
    parts["0:808"] = make_far_leg(parts["0:806"], far_leg_tint, "journal")
    parts["0:809"] = make_far_leg(parts["0:807"], far_leg_tint, "journal")
    parts["0:812"] = load_clean_canonical_sleep(cat_code, "journal", *nuomi_info["0:812"])
    parts["__shadow_0:250"] = shadow_arr
    parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)
    parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    pack_atlas(cat_code, parts, rig_data)
    return parts


def main() -> None:
    targets = set(sys.argv[1:]) if len(sys.argv) > 1 else {
        "journal_mianmian",
        "journal_guihua",
    }
    collage_requested = sorted(t for t in targets if t.startswith("collage_"))
    if collage_requested:
        raise SystemExit(
            f"Refusing to overwrite V10 1024x1024 collage atlases ({', '.join(collage_requested)}) with V7 512x576; "
            "run `python scripts/build_collage_v10_atlases.py` instead."
        )
    study_rig = json.loads(STUDY_RIG_JSON.read_text(encoding="utf-8"))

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

    if "journal_mianmian" in targets:
        compile_watercolor_v7(
            "journal_mianmian",
            find_latest("journal_mianmian_v7_sheet_a_3x2*.jpg"),
            find_latest("journal_mianmian_v7_sheet_b_3x2*.jpg"),
            far_leg_tint=(0.945, 0.915, 0.875),
            rig_data=study_rig,
            nuomi_info=nuomi_info,
            shadow_arr=shadow_arr,
        )
    if "journal_guihua" in targets:
        compile_watercolor_v7(
            "journal_guihua",
            find_latest("journal_guihua_v7_sheet_a_3x2*.jpg"),
            find_latest("journal_guihua_v7_sheet_b_3x2*.jpg"),
            far_leg_tint=(0.935, 0.865, 0.765),
            rig_data=study_rig,
            nuomi_info=nuomi_info,
            shadow_arr=shadow_arr,
        )


if __name__ == "__main__":
    main()
