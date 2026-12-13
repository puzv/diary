"""Rebuild `public/nook/rig/atlases/journal_mianmian.webp` and
`public/nook/rig/atlases/journal_guihua.webp` (leaving `journal_nuomi.webp` untouched)
by directly reusing their original canonical `sit.webp` / `happy.webp` / `sleep.webp`
artwork for heads, ears (Mianmian biscuit-tan rims; Guihua osmanthus blossoms),
sitting bodies, wrapped tails, and curled sleeping poses, paired with their watercolor
walking torsos/legs/tails (plus creamy-white watercolor paw mittens on Guihua matching
`journal_guihua/walk1.webp`).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from compile_all_cat_atlases import (
    ATLASES_DIR,
    BRAIN_DIR,
    CATS_DIR,
    NUOMI_ASSETS,
    REPO,
    RIG_JSON,
    chroma_key_universal,
    feather_leg_top,
    fit_rgba_into_target_bbox,
    get_tight_bbox,
    make_far_leg,
    resolve_latest_sheet,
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

DEBUG_PARTS_OUT = BRAIN_DIR / "scratch" / "journal_extracted_parts_debug.png"


@dataclass(frozen=True)
class JournalCatRecipe:
    code: str
    sheet_glob: str
    far_leg_tint: tuple[float, float, float]
    ear_l_poly: list[tuple[float, float]]
    ear_r_poly: list[tuple[float, float]]
    head_poly: list[tuple[float, float]]
    sit_tail_poly: list[tuple[float, float]]
    sit_torso_y_top: int
    sit_torso_x_range: tuple[int, int]
    shadow_cut_y: int
    sleep_shadow_cut_y: int
    neck_dome_rgb: tuple[int, int, int]
    paint_white_mittens: bool = False
    is_white_coat: bool = False


RECIPES: list[JournalCatRecipe] = [
    JournalCatRecipe(
        code="journal_mianmian",
        sheet_glob="mianmian_spritesheet_4x3_*.jpg",
        far_leg_tint=(0.945, 0.915, 0.875),
        # Verified on `collage_journal_coords.png` (223x247) — trimmed top-left to remove tan ear-rim sliver
        ear_l_poly=[(52, 16), (92, 18), (110, 48), (92, 68), (60, 74), (52, 46)],
        ear_r_poly=[(134, 44), (154, 4), (188, 6), (186, 62), (148, 54)],
        head_poly=[
            (76, 64),
            (104, 41),
            (148, 39),
            (182, 54),
            (203, 80),
            (202, 111),
            (179, 129),
            (136, 135),
            (93, 129),
            (65, 110),
            (60, 84),
        ],
        sit_tail_poly=[
            (18, 152),
            (60, 156),
            (102, 178),
            (126, 198),
            (122, 228),
            (62, 232),
            (22, 220),
            (18, 184),
        ],
        sit_torso_y_top=120,
        sit_torso_x_range=(22, 198),
        shadow_cut_y=227,
        sleep_shadow_cut_y=161,
        neck_dome_rgb=(251, 241, 231),
        paint_white_mittens=False,
        is_white_coat=True,
    ),
    JournalCatRecipe(
        code="journal_guihua",
        sheet_glob="guihua_rig_sheet_4x3_v2_*.jpg",
        far_leg_tint=(0.935, 0.865, 0.765),
        # Verified on `collage_journal_coords.png` (287x301) — follows true orange jawline (y<=137), zero chin-shelf!
        ear_l_poly=[(86, 14), (138, 14), (164, 52), (140, 82), (104, 92), (86, 58)],
        ear_r_poly=[(176, 44), (204, 4), (246, 4), (244, 66), (194, 56)],
        head_poly=[
            (124, 76),
            (152, 44),
            (192, 38),
            (236, 54),
            (262, 84),
            (260, 114),
            (236, 132),
            (186, 137),
            (138, 133),
            (112, 116),
            (112, 94),
        ],
        sit_tail_poly=[
            (20, 198),
            (74, 202),
            (132, 224),
            (158, 244),
            (154, 276),
            (78, 282),
            (24, 266),
            (18, 232),
        ],
        sit_torso_y_top=126,
        sit_torso_x_range=(24, 256),
        shadow_cut_y=276,
        sleep_shadow_cut_y=215,
        neck_dome_rgb=(252, 235, 204),
        paint_white_mittens=True,
        is_white_coat=False,
    ),
]


def poly_mask(shape_hw: tuple[int, int], pts: list[tuple[float, float]], feather: float = 1.4) -> np.ndarray:
    h, w = shape_hw
    im = Image.new("L", (w, h), 0)
    ImageDraw.Draw(im).polygon(pts, fill=255)
    m = np.asarray(im, dtype=np.float32) / 255.0
    if feather > 0.0:
        m = ndimage.gaussian_filter(m, sigma=feather)
    return np.clip(m, 0.0, 1.0)


def apply_mask(rgba: np.ndarray, mask: np.ndarray) -> np.ndarray:
    out = rgba.astype(np.float32)
    out[..., 3] *= mask
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def strip_baked_ground_shadow(rgba: np.ndarray, shadow_cut_y: int) -> np.ndarray:
    """Remove the soft semi-transparent drop shadow beneath the paws of original `sit.webp`
    without hurting the warm paw soles."""
    arr = rgba.astype(np.float32)
    h, w = arr.shape[:2]
    yy = np.arange(h, dtype=np.float32)[:, None]
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    # Soft grey-beige shadow sits below `shadow_cut_y - 6` with low alpha or low saturation
    below = yy >= float(shadow_cut_y)
    near_bottom = yy >= float(shadow_cut_y - 8)
    is_shadow = below | (near_bottom & ((a < 210.0) | (sat < 14.0)))
    fade = np.where(is_shadow, 0.0, 1.0)
    fade = ndimage.gaussian_filter(fade, sigma=0.7)
    arr[..., 3] *= np.where(near_bottom, fade, 1.0)
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def strip_baked_sleep_shadow(rgba: np.ndarray, sleep_shadow_cut_y: int) -> np.ndarray:
    """Remove the baked semi-transparent grey oval shadow underneath original `sleep.webp`
    so the rig's native `WalkGroundShadow` sits snugly right under the curled body."""
    arr = rgba.astype(np.float32)
    h = arr.shape[0]
    yy = np.arange(h, dtype=np.float32)[:, None]
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    below = yy >= float(sleep_shadow_cut_y)
    near_bottom = yy >= float(sleep_shadow_cut_y - 10)
    is_shadow = below | (near_bottom & ((a < 155.0) | (lum < 120.0)))
    keep = np.where(is_shadow, 0.0, 1.0)
    keep = ndimage.gaussian_filter(keep, sigma=0.7)
    arr[..., 3] *= np.where(near_bottom, keep, 1.0)
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def despill_watercolor_green(rgba: np.ndarray, is_white_coat: bool) -> np.ndarray:
    """Eliminate all `#00FF00` chroma-key green tint/stripes on warm cream/orange watercolor parts."""
    arr = rgba.astype(np.float32)
    a = arr[..., 3]
    fg = a > 6.0
    if not np.any(fg):
        return rgba
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # Detect any pixel whose green channel exceeds warm fur expectations
    if is_white_coat:
        # Warm marshmallow white always has R >= G >= B (never G > R - 2!)
        green_excess = g - (r - 2.0)
        is_green = fg & (green_excess > 0.0)
        # Replace green-contaminated pixels with clean warm cream matching local brightness
        target_r = np.maximum(r, np.minimum(252.0, 0.55 * r + 0.45 * g + 6.0))
        target_g = np.minimum(g, target_r - 8.0)
        target_b = np.minimum(np.maximum(b, target_r - 22.0), target_r - 14.0)
        arr[is_green, 0] = target_r[is_green]
        arr[is_green, 1] = target_g[is_green]
        arr[is_green, 2] = target_b[is_green]
        # Gently erode 1.2px of outer low-alpha chroma fringe
        dist_in = ndimage.distance_transform_edt(a > 64.0)
        rim_green = fg & (dist_in <= 2.2) & (green_excess > -4.0)
        arr[rim_green, 3] *= np.clip((dist_in[rim_green] - 0.7) / 1.4, 0.0, 1.0)
    else:
        # Warm apricot/marmalade tabby fur always has R > G + 24 (never olive-green where R - G < 24 and G > B + 45!)
        green_excess = g - (r - 22.0)
        is_olive = fg & ((g > b + 40.0) & ((r - g) < 26.0))
        is_green = (fg & (green_excess > 0.0)) | is_olive
        # Clamp olive/greenish chroma blotches directly back into warm honey-orange fur
        target_g = np.minimum(g, 0.62 * r + 0.38 * b)
        arr[is_green, 1] = target_g[is_green]
        arr[is_green, 0] = np.clip(np.maximum(r[is_green], g[is_green] + 28.0), 0.0, 255.0)
        dist_in = ndimage.distance_transform_edt(a > 64.0)
        rim_green = fg & (dist_in <= 2.2) & ((green_excess > -6.0) | is_olive)
        arr[rim_green, 3] *= np.clip((dist_in[rim_green] - 0.8) / 1.3, 0.0, 1.0)

    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def build_journal_sit_torso(sit_clean: np.ndarray, recipe: JournalCatRecipe) -> np.ndarray:
    """Extract original sitting body with a soft rounded neck dome extending upwards so
    `Sit` + `Pet` head-nods never show a gap, and trim the left tail wrap behind `SitWrapTailMesh`."""
    h, w = sit_clean.shape[:2]
    arr = sit_clean.astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    x0, x1 = recipe.sit_torso_x_range

    tail_m = poly_mask((h, w), recipe.sit_tail_poly, feather=0.7) > 0.5
    x_rump_min = x0 + 20.0 + 0.16 * np.maximum(0.0, yy - (recipe.sit_torso_y_top + 45.0))
    below_neck = yy >= recipe.sit_torso_y_top + 4
    keep_body = (arr[..., 3] > 10.0) & below_neck & (xx >= x0) & (xx <= x1) & ~(tail_m & (xx < x_rump_min))

    # Rounded watercolor neck dome overlapping behind the jaw
    cx = (x0 + x1) * 0.56
    rx = (x1 - x0) * 0.31
    cy = float(recipe.sit_torso_y_top + 6)
    ry = 24.0
    dome = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) <= 1.0
    dome_zone = dome & (yy >= recipe.sit_torso_y_top - 14)

    rng = np.random.default_rng(77)
    wash = ndimage.gaussian_filter(rng.normal(0.0, 3.8, size=(h, w)), sigma=1.6)[..., None]
    fill_rgb = np.clip(np.array(recipe.neck_dome_rgb, dtype=np.float32)[None, None, :] + wash, 0, 255)

    out = arr.copy()
    dome_only = dome_zone & ~keep_body
    out[dome_only, :3] = fill_rgb[dome_only]
    out[dome_only, 3] = 255.0
    combined = keep_body | dome_zone
    out[~combined, 3] = 0.0

    top_soft = ndimage.gaussian_filter(combined.astype(np.float32), sigma=0.9)
    out[..., 3] = np.where(yy < recipe.sit_torso_y_top + 10, np.minimum(out[..., 3], top_soft * 255.0), out[..., 3])
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def paint_guihua_cream_mittens(leg_rgba: np.ndarray) -> np.ndarray:
    """Blend soft creamy-white watercolor paw mittens (`#FAF0DD`) onto the lower 26% of
    Guihua's walking legs to match `public/nook/cats/journal_guihua/walk1.webp`."""
    arr = leg_rgba.astype(np.float32)
    ys = np.where(arr[..., 3] > 20)[0]
    if len(ys) == 0:
        return leg_rgba
    y0, y1 = int(ys.min()), int(ys.max())
    h = max(1, y1 - y0)
    mitten_top = y1 - h * 0.27
    yy = np.arange(arr.shape[0], dtype=np.float32)[:, None]
    t = np.clip((yy - mitten_top) / max(4.0, h * 0.14), 0.0, 1.0)
    t = t * t * (3.0 - 2.0 * t)
    # Preserve darker toe contour lines by scaling blend down on dark pixels
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    is_line = np.clip((185.0 - lum) / 55.0, 0.0, 1.0)
    w = (t * (1.0 - 0.65 * is_line) * 0.82)[..., None]
    cream = np.array([251.0, 241.0, 220.0], dtype=np.float32)[None, None, :]
    arr[..., :3] = arr[..., :3] * (1.0 - w) + cream * w
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def build_journal_atlas(
    recipe: JournalCatRecipe,
    rig_data: dict,
    nuomi_part_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> tuple[Path, dict[str, np.ndarray]]:
    atlas_w = int(rig_data["atlas"]["width"])
    atlas_h = int(rig_data["atlas"]["height"])
    atlas_rects: dict[str, list[int]] = rig_data["atlas"]["rects"]

    sit_raw = np.asarray(Image.open(CATS_DIR / recipe.code / "sit.webp").convert("RGBA"), dtype=np.uint8)
    happy_raw = np.asarray(Image.open(CATS_DIR / recipe.code / "happy.webp").convert("RGBA"), dtype=np.uint8)
    if happy_raw.shape[:2] != sit_raw.shape[:2]:
        hh, hw = sit_raw.shape[:2]
        padded = np.zeros((hh, hw, 4), dtype=np.uint8)
        ch, cw = min(hh, happy_raw.shape[0]), min(hw, happy_raw.shape[1])
        padded[:ch, :cw] = happy_raw[:ch, :cw]
        happy_raw = padded
    sit_clean = strip_baked_ground_shadow(sit_raw, recipe.shadow_cut_y)

    parts: dict[str, np.ndarray] = {}

    # 1. Original heads (`head_open`, `head_happy`) with locked scale -> 0.00px blink jitter!
    h_mask = poly_mask(sit_raw.shape[:2], recipe.head_poly, feather=1.6)
    head_open_src = apply_mask(sit_raw, h_mask)
    head_happy_src = apply_mask(happy_raw, h_mask)

    head_sz, head_bb = nuomi_part_info["0:800"]
    parts["0:800"], head_scale = fit_rgba_into_target_bbox(
        head_open_src, head_sz, head_bb, "journal", anchor="bottom"
    )
    parts["0:801"], _ = fit_rgba_into_target_bbox(
        head_happy_src, head_sz, head_bb, "journal", anchor="bottom", uniform_scale_override=head_scale
    )

    # 2. Original ears (`ear_L` includes Mianmian biscuit rim / Guihua osmanthus flowers!)
    ear_l_src = apply_mask(sit_raw, poly_mask(sit_raw.shape[:2], recipe.ear_l_poly, feather=1.0))
    ear_r_src = apply_mask(sit_raw, poly_mask(sit_raw.shape[:2], recipe.ear_r_poly, feather=1.0))
    ear_l_sz, ear_l_bb = nuomi_part_info["0:802"]
    ear_r_sz, ear_r_bb = nuomi_part_info["0:803"]
    parts["0:802"], _ = fit_rgba_into_target_bbox(ear_l_src, ear_l_sz, ear_l_bb, "journal", anchor="bottom")
    parts["0:803"], _ = fit_rgba_into_target_bbox(ear_r_src, ear_r_sz, ear_r_bb, "journal", anchor="bottom")

    # 3. Original sitting body (`sit_torso_b`) & wrapped tail (`sit_tail_b`)
    sit_torso_src = build_journal_sit_torso(sit_clean, recipe)
    st_sz, st_bb = nuomi_part_info["0:816"]
    parts["0:816"], _ = fit_rgba_into_target_bbox(sit_torso_src, st_sz, st_bb, "journal", anchor="bottom")

    sit_tail_src = apply_mask(sit_clean, poly_mask(sit_clean.shape[:2], recipe.sit_tail_poly, feather=1.0))
    sw_sz, sw_bb = nuomi_part_info["0:817"]
    parts["0:817"], _ = fit_rgba_into_target_bbox(sit_tail_src, sw_sz, sw_bb, "journal", anchor="bottom")

    # 4. Canonical `pose_sleep` (0:812) directly from original `sleep.webp` with baked ground shadow stripped
    sleep_raw = np.asarray(Image.open(CATS_DIR / recipe.code / "sleep.webp").convert("RGBA"), dtype=np.uint8)
    sleep_clean = strip_baked_sleep_shadow(sleep_raw, recipe.sleep_shadow_cut_y)
    sl_sz, sl_bb = nuomi_part_info["0:812"]
    parts["0:812"], _ = fit_rgba_into_target_bbox(sleep_clean, sl_sz, sl_bb, "journal", anchor="bottom")

    # 5. Reuse watercolor walking body/legs/tail/chest_ruff from existing verified 4x3 Nano Banana sheet
    sheet_path = resolve_latest_sheet(recipe.sheet_glob)
    sheet_img = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet_img.size
    cw, ch = sw / 4.0, sh / 3.0
    walk_slots = [
        (0, 1, "0:804"),  # torso
        (1, 1, "0:806"),  # leg_fl
        (2, 1, "0:807"),  # leg_bl
        (3, 1, "0:805"),  # tail
    ]
    for col, row, aid in walk_slots:
        cell = sheet_img.crop((int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch))))
        keyed = chroma_key_universal(cell, "journal", keep_all_components=False)
        keyed = despill_watercolor_green(keyed, is_white_coat=recipe.is_white_coat)
        t_sz, t_bb = nuomi_part_info[aid]
        anchor = "bottom" if aid in ("0:806", "0:807") else "center"
        aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "journal", anchor=anchor)
        aligned = despill_watercolor_green(aligned, is_white_coat=recipe.is_white_coat)
        if aid in ("0:806", "0:807"):
            if recipe.code == "journal_mianmian" and aid == "0:807":
                # Trim faint 2px outer chroma/grey fringe on Mianmian's white back-leg silhouette
                a_f = aligned[..., 3].astype(np.float32) / 255.0
                dist_in = ndimage.distance_transform_edt(a_f > 0.50)
                erode_w = np.clip((dist_in - 1.8) / 1.2, 0.0, 1.0)
                aligned = aligned.copy()
                aligned[..., 3] = np.clip(np.round(aligned[..., 3].astype(np.float32) * erode_w), 0, 255).astype(np.uint8)
            aligned = feather_leg_top(aligned, fade_frac=0.14)
            if recipe.paint_white_mittens:
                aligned = paint_guihua_cream_mittens(aligned)
        parts[aid] = aligned

    # Build clean feathered watercolor `chest_ruff` directly from front chest of `torso` (zero chroma tint!)
    torso_a = parts["0:804"]
    tx0, ty0, tx1, ty1 = get_tight_bbox(torso_a, thresh=20)
    tw_t, th_t = tx1 - tx0, ty1 - ty0
    rc = torso_a[int(round(ty0 + th_t * 0.22)) : int(round(ty0 + th_t * 0.86)), int(round(tx0 + tw_t * 0.60)) : tx1].astype(np.float32)
    rch, rcw = rc.shape[:2]
    ryy, rxx = np.mgrid[0:rch, 0:rcw]
    r2 = ((rxx - rcw * 0.56) / max(1.0, rcw * 0.46)) ** 2 + ((ryy - rch * 0.50) / max(1.0, rch * 0.45)) ** 2
    rfade = np.clip((1.0 - r2) / 0.48, 0.0, 1.0)
    rfade = rfade * rfade * (3.0 - 2.0 * rfade)
    rc[..., 3] *= rfade
    ruff_sz = nuomi_part_info["0:815"][0]
    parts["0:815"], _ = fit_rgba_into_target_bbox(
        np.clip(np.round(rc), 0, 255).astype(np.uint8),
        ruff_sz,
        (4, 4, ruff_sz[0] - 4, ruff_sz[1] - 4),
        "journal",
        anchor="center",
    )

    # 6. Far legs + shared shadow + empty accessories
    parts["0:808"] = make_far_leg(parts["0:806"], recipe.far_leg_tint, "journal")
    parts["0:809"] = make_far_leg(parts["0:807"], recipe.far_leg_tint, "journal")
    parts["__shadow_0:250"] = shadow_arr
    parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)
    parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    # 7. Pack lossless WebP atlas
    atlas_arr = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
    for aid, (ax, ay, tw, th) in atlas_rects.items():
        part = parts[aid]
        assert part.shape[1] == tw and part.shape[0] == th, f"{recipe.code} {aid} shape {part.shape} != {(th, tw)}"
        paste_with_extrude(atlas_arr, part, ax, ay, SPRITE_EXTRUDE)

    out_path = ATLASES_DIR / f"{recipe.code}.webp"
    Image.fromarray(atlas_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"  Built {out_path.relative_to(REPO)} ({kb:.1f} KB) [original sit/happy/sleep + {sheet_path.name}]")
    return out_path, parts


def save_debug_parts_sheet(all_parts: list[tuple[str, dict[str, np.ndarray]]]) -> None:
    keys = [
        ("0:800", "head_open"),
        ("0:801", "head_happy"),
        ("0:802", "ear_L"),
        ("0:803", "ear_R"),
        ("0:804", "torso"),
        ("0:806", "leg_fl"),
        ("0:807", "leg_bl"),
        ("0:805", "tail"),
        ("0:816", "sit_torso"),
        ("0:817", "sit_tail"),
        ("0:815", "chest_ruff"),
        ("0:812", "sleep"),
    ]
    cw, ch = 128, 128
    sheet = Image.new("RGBA", (110 + cw * len(keys), 28 + ch * len(all_parts)), (215, 228, 212, 255))
    draw = ImageDraw.Draw(sheet)
    for ci, (_, label) in enumerate(keys):
        draw.text((110 + ci * cw + 14, 8), label, fill=(40, 45, 40, 255))
    for ri, (code, parts) in enumerate(all_parts):
        y0 = 28 + ri * ch
        draw.text((8, y0 + 50), code.replace("journal_", ""), fill=(35, 35, 35, 255))
        for ci, (aid, _) in enumerate(keys):
            im = Image.fromarray(parts[aid], mode="RGBA")
            im.thumbnail((cw - 8, ch - 8), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (110 + ci * cw + (cw - im.width) // 2, y0 + (ch - im.height) // 2))
    DEBUG_PARTS_OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(DEBUG_PARTS_OUT, "PNG")
    print(f"Saved journal extracted parts debug sheet: {DEBUG_PARTS_OUT}")


def main() -> None:
    rig_data = json.loads(RIG_JSON.read_text(encoding="utf-8"))

    nuomi_part_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]] = {}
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
        nuomi_part_info[aid] = ((arr.shape[1], arr.shape[0]), get_tight_bbox(arr, thresh=14))

    shadow_arr = np.asarray(build_shadow_sprite(), dtype=np.uint8)

    all_parts: list[tuple[str, dict[str, np.ndarray]]] = []
    for recipe in RECIPES:
        _, parts = build_journal_atlas(recipe, rig_data, nuomi_part_info, shadow_arr)
        all_parts.append((recipe.code, parts))

    save_debug_parts_sheet(all_parts)


if __name__ == "__main__":
    main()
