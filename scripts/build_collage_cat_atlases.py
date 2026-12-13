"""Build dedicated `public/nook/rig/collage-cat-rig.json` and 3 authentic torn-paper
collage cat atlases (`collage_zhituan.webp`, `collage_yunduo.webp`, `collage_hupo.webp`)
by:
  1. De-stickering the original canonical `public/nook/cats/collage_*/{sit,happy,sleep}.webp`
     sprites (removing baked drop shadow + uniform white die-cut border so WebGL2's
     live `COLLAGE_STICKER_FRAG_SRC` renders ONE unified crisp `#FBF7EF` sticker edge
     and craft shadow across Walk, Sit, Pet, and Sleep with zero internal joint seams);
  2. Directly reusing original `sit.webp` / `happy.webp` / `sleep.webp` for heads,
     tall origami ears, almond eyes, whiskers, accessories (postage-stamp collar,
     blue cloud ribbon, golden crown + crimson bow), sitting bodies, wrapped tails,
     and curled sleeping poses;
  3. Combining those original parts with the 3 `walk1.webp`-anchored Nano Banana 2x2
     torn-paper walking-part sheets (`torso`, `leg_fl`, `leg_bl`, `tail`) for lively
     60fps skeletal walking without changing the cat's face or art style!
"""

from __future__ import annotations

import copy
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

COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"
DEBUG_PARTS_OUT = BRAIN_DIR / "scratch" / "collage_extracted_parts_debug.png"


@dataclass(frozen=True)
class CollageCatRecipe:
    code: str
    walk_sheet_name: str
    sit_border_px: float
    sleep_border_px: float
    far_leg_tint: tuple[float, float, float]
    # Exact polygonal masks / crop rects in canonical `sit.webp` / `happy.webp` pixel space
    ear_l_poly: list[tuple[float, float]]
    ear_r_poly: list[tuple[float, float]]
    head_poly: list[tuple[float, float]]
    neck_acc_poly: list[tuple[float, float]]
    head_acc_poly: list[tuple[float, float]] | None
    sit_tail_poly: list[tuple[float, float]]
    sit_torso_y_top: int
    sit_torso_x_range: tuple[int, int]
    neck_dome_rgb: tuple[int, int, int]
    # Collar inpaint region on sit_torso_b (so collar isn't duplicated beneath NeckAccessoryImg)
    collar_erase_poly: list[tuple[float, float]]
    # Optional tail scale/offset tweaks inside 76x119 canvas
    tail_anchor_bottom_right: bool = True


RECIPES: list[CollageCatRecipe] = [
    CollageCatRecipe(
        code="collage_zhituan",
        walk_sheet_name="collage_zhituan_walk_rig_sheet_v2_1797177125527.jpg",
        sit_border_px=3.9,
        sleep_border_px=4.8,
        far_leg_tint=(0.935, 0.895, 0.840),
        # Coordinates verified directly on `collage_journal_coords.png` (217x302)
        ear_l_poly=[(76, 14), (114, 16), (135, 52), (120, 62), (86, 72), (76, 52)],
        ear_r_poly=[(152, 52), (170, 12), (198, 12), (198, 64), (164, 58)],
        head_poly=[
            (86, 68),
            (116, 54),
            (156, 54),
            (184, 62),
            (204, 82),
            (206, 108),
            (186, 120),
            (156, 122),
            (126, 118),
            (92, 113),
            (74, 96),
            (78, 76),
        ],
        neck_acc_poly=[
            (92, 116),
            (128, 122),
            (164, 124),
            (184, 120),
            (184, 136),
            (172, 142),
            (172, 168),
            (142, 168),
            (142, 142),
            (108, 134),
            (90, 126),
        ],
        head_acc_poly=None,
        sit_tail_poly=[
            (12, 212),
            (46, 216),
            (88, 240),
            (126, 250),
            (124, 286),
            (78, 294),
            (26, 284),
            (10, 252),
        ],
        sit_torso_y_top=116,
        sit_torso_x_range=(18, 196),
        neck_dome_rgb=(241, 232, 215),
        collar_erase_poly=[
            (92, 114),
            (184, 118),
            (182, 138),
            (172, 142),
            (172, 167),
            (142, 167),
            (140, 140),
            (92, 128),
        ],
    ),
    CollageCatRecipe(
        code="collage_yunduo",
        walk_sheet_name="yunduo_collage_walk_rig_sheet_1797177125779.jpg",
        sit_border_px=3.9,
        sleep_border_px=4.8,
        far_leg_tint=(0.915, 0.920, 0.940),
        # Coordinates verified directly on `collage_journal_coords.png` (233x302)
        ear_l_poly=[(108, 22), (144, 24), (158, 50), (138, 64), (112, 70), (108, 48)],
        ear_r_poly=[(170, 48), (186, 12), (212, 14), (208, 60), (184, 56)],
        head_poly=[
            (116, 68),
            (144, 54),
            (182, 50),
            (204, 60),
            (218, 80),
            (222, 102),
            (204, 114),
            (176, 116),
            (144, 112),
            (112, 108),
            (100, 92),
            (108, 76),
        ],
        neck_acc_poly=[
            (126, 108),
            (168, 114),
            (202, 106),
            (220, 104),
            (222, 138),
            (206, 146),
            (182, 140),
            (170, 144),
            (150, 142),
            (148, 126),
            (124, 122),
        ],
        head_acc_poly=None,
        sit_tail_poly=[
            (14, 200),
            (54, 206),
            (92, 238),
            (132, 250),
            (130, 292),
            (72, 298),
            (20, 282),
            (10, 242),
        ],
        sit_torso_y_top=106,
        sit_torso_x_range=(36, 214),
        neck_dome_rgb=(242, 241, 238),
        collar_erase_poly=[
            (126, 108),
            (218, 104),
            (220, 142),
            (150, 144),
            (124, 124),
        ],
    ),
    CollageCatRecipe(
        code="collage_hupo",
        walk_sheet_name="collage_hupo_walk_rig_sheet_1797177103440.jpg",
        sit_border_px=4.0,
        sleep_border_px=4.8,
        far_leg_tint=(0.935, 0.890, 0.820),
        # Coordinates verified directly on `collage_journal_coords.png` (227x302)
        head_acc_poly=[(104, 10), (168, 10), (166, 55), (110, 55)],
        ear_l_poly=[(68, 22), (106, 24), (122, 54), (104, 70), (76, 80), (68, 54)],
        ear_r_poly=[(164, 54), (176, 22), (206, 24), (204, 74), (178, 68)],
        head_poly=[
            (78, 72),
            (114, 57),
            (164, 57),
            (194, 68),
            (212, 92),
            (214, 118),
            (194, 128),
            (158, 130),
            (124, 129),
            (86, 126),
            (62, 110),
            (66, 88),
        ],
        neck_acc_poly=[
            (100, 126),
            (148, 130),
            (194, 122),
            (196, 174),
            (152, 168),
            (102, 176),
        ],
        sit_tail_poly=[
            (14, 214),
            (54, 218),
            (100, 232),
            (134, 250),
            (132, 290),
            (72, 294),
            (20, 282),
            (12, 250),
        ],
        sit_torso_y_top=124,
        sit_torso_x_range=(20, 204),
        neck_dome_rgb=(245, 234, 214),
        collar_erase_poly=[
            (100, 124),
            (196, 122),
            (196, 174),
            (102, 176),
        ],
    ),
]


def desticker_collage_sprite(img_path: Path, border_px: float) -> np.ndarray:
    """Strip the baked exterior drop shadow AND uniform warm-white die-cut sticker border
    from an original `collage_*` sprite so live WebGL2 `COLLAGE_STICKER_FRAG_SRC` can
    apply ONE clean, consistent sticker border across Walk, Sit, Pet, and Sleep!

    Uses geometric distance inward from the opaque sticker edge (after removing semi-
    transparent drop shadow) so bright white fur on `collage_yunduo` is NEVER eaten,
    while dark paper edges get zero white halo!
    """
    arr = np.asarray(Image.open(img_path).convert("RGBA"), dtype=np.float32)
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    # 1. Remove exterior drop shadow: the sticker body itself is fully opaque (`a >= 245`)
    #    and on its outermost rim it is warm white (`lum > 180`), whereas baked drop shadow
    #    pixels immediately outside the white border are dark/semi-transparent (`a < 245` or
    #    dark outer shadow fringe touching alpha < 245).
    opaque = a >= 245.0
    # Strip any 1-2px dark shadow pixels that happened to hit a>=245 right on the exterior
    outer_rim = opaque & ~ndimage.binary_erosion(opaque, iterations=2)
    dark_shadow_rim = outer_rim & (lum < 155.0) & (sat < 45.0)
    sticker_solid = opaque & ~dark_shadow_rim

    # Keep only the main connected sticker component
    lbl, n_cc = ndimage.label(sticker_solid)
    if n_cc > 1:
        sizes = ndimage.sum(sticker_solid, lbl, range(1, n_cc + 1))
        sticker_solid = lbl == (int(np.argmax(sizes)) + 1)
    # Fill tiny interior holes if any
    sticker_solid = ndimage.binary_fill_holes(sticker_solid)

    # 2. Compute exact inward Euclidean distance from the sticker boundary
    dist_in = ndimage.distance_transform_edt(sticker_solid)

    # 3. Identify definite art pixels vs white sticker border:
    #    - Definitely sticker border: dist_in < border_px - 1.2 (always outer paper border)
    #    - Definitely interior: dist_in >= border_px + 0.9
    #    - Transition zone (border_px - 1.2 <= dist_in < border_px + 0.9):
    #      colored/shaded paper art (`lum < 218` or `sat > 24`) survives early, while
    #      pure warm-white sticker border (`lum >= 225` and `sat <= 22`) is stripped cleanly
    #      up to `border_px + 0.4`.
    is_bright_border = (lum >= 222.0) & (sat <= 26.0)
    eff_cut = np.where(is_bright_border, border_px + 0.35, border_px - 0.55)
    keep_alpha = np.clip((dist_in - (eff_cut - 0.8)) / 1.4, 0.0, 1.0)
    keep_alpha = np.where(sticker_solid, keep_alpha, 0.0)
    keep_alpha = np.where(keep_alpha < 0.06, 0.0, keep_alpha)

    # 4. Inward RGB despill on the newly cut 1.5px edge so anti-aliased border pixels
    #    never carry bright white fringe into dark charcoal/kraft paper!
    core = keep_alpha > 0.95
    core_in = ndimage.binary_erosion(core, iterations=1)
    if np.count_nonzero(core_in) > 20:
        _, nidx = ndimage.distance_transform_edt(~core_in, return_indices=True)
        nr, ng, nb = r[nidx[0], nidx[1]], g[nidx[0], nidx[1]], b[nidx[0], nidx[1]]
        edge_w = np.clip((0.95 - keep_alpha) / 0.65, 0.0, 1.0)
        r = r * (1.0 - edge_w) + nr * edge_w
        g = g * (1.0 - edge_w) + ng * edge_w
        b = b * (1.0 - edge_w) + nb * edge_w

    out = np.stack(
        [np.clip(r, 0, 255), np.clip(g, 0, 255), np.clip(b, 0, 255), np.clip(keep_alpha * 255.0, 0, 255)],
        axis=-1,
    )
    return np.round(out).astype(np.uint8)


def poly_mask(shape_hw: tuple[int, int], pts: list[tuple[float, float]], feather: float = 1.2) -> np.ndarray:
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


def extract_neck_accessory_clean(destickered: np.ndarray, recipe: CollageCatRecipe) -> np.ndarray:
    """Extract only the actual collar / stamp / ribbon / bow pixels inside `neck_acc_poly`
    while rejecting surrounding plain cream/white chest fur!"""
    m = poly_mask(destickered.shape[:2], recipe.neck_acc_poly, feather=0.8)
    sub = apply_mask(destickered, m)
    r = sub[..., 0].astype(np.float32)
    g = sub[..., 1].astype(np.float32)
    b = sub[..., 2].astype(np.float32)
    a = sub[..., 3].astype(np.float32) / 255.0
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    if recipe.code == "collage_zhituan":
        # Floral kraft strap + square postage stamp (`x=144..170, y=132..166`)
        yy, xx = np.mgrid[0 : sub.shape[0], 0 : sub.shape[1]]
        in_stamp = (xx >= 143) & (xx <= 170) & (yy >= 132) & (yy <= 165)
        is_strap = ((lum < 190.0) & (sat > 20.0)) | (sat > 38.0)
        keep = (a > 0.25) & (is_strap | in_stamp)
    elif recipe.code == "collage_yunduo":
        # Warm white paper fur has B <= R, whereas pale-blue ribbon has B > R + 2.2
        yy, xx = np.mgrid[0 : sub.shape[0], 0 : sub.shape[1]]
        is_blue = (b - r > 2.2) & (lum < 236.0)
        in_cloud = ((((xx - 161.0) / 6.5) ** 2 + ((yy - 131.5) / 5.5) ** 2) <= 1.0) & (lum >= 215.0)
        keep = (a > 0.25) & (is_blue | in_cloud)
    else:
        # `collage_hupo`: vivid crimson red bow!
        is_red = (r - g > 48.0) & (r - b > 55.0)
        keep = (a > 0.25) & is_red

    # Close tiny 1px holes inside the accessory & smooth alpha cleanly
    keep = ndimage.binary_closing(keep, iterations=1)
    # Keep large connected components (ribbon + charm / bow / strap + stamp)
    lbl, n = ndimage.label(keep)
    if n > 1:
        sizes = ndimage.sum(keep, lbl, range(1, n + 1))
        max_sz = float(np.max(sizes))
        good = [i + 1 for i, sz in enumerate(sizes) if sz >= max(24.0, max_sz * 0.04)]
        keep = np.isin(lbl, good)

    soft = ndimage.gaussian_filter(keep.astype(np.float32), sigma=0.65)
    soft = np.clip((soft - 0.15) / 0.70, 0.0, 1.0)
    out = sub.astype(np.float32)
    out[..., 3] = np.minimum(out[..., 3], soft * 255.0)
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def extract_head_accessory_clean(destickered: np.ndarray, recipe: CollageCatRecipe) -> np.ndarray:
    """Extract Hupo's golden gem crown cleanly above the forehead."""
    if recipe.head_acc_poly is None:
        return np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)
    m = poly_mask(destickered.shape[:2], recipe.head_acc_poly, feather=0.7)
    sub = apply_mask(destickered, m)
    r = sub[..., 0].astype(np.float32)
    g = sub[..., 1].astype(np.float32)
    b = sub[..., 2].astype(np.float32)
    a = sub[..., 3].astype(np.float32) / 255.0
    # Crown is golden yellow / amber / crimson gem (`r - b > 35` and `y <= 53`)
    yy = np.arange(sub.shape[0])[:, None]
    is_crown = (a > 0.25) & ((r - b > 32.0) | (r - g > 30.0)) & (yy <= 54)
    is_crown = ndimage.binary_closing(is_crown, iterations=1)
    lbl, n = ndimage.label(is_crown)
    if n > 1:
        sizes = ndimage.sum(is_crown, lbl, range(1, n + 1))
        is_crown = lbl == (int(np.argmax(sizes)) + 1)
    soft = np.clip((ndimage.gaussian_filter(is_crown.astype(np.float32), sigma=0.6) - 0.15) / 0.70, 0.0, 1.0)
    out = sub.astype(np.float32)
    out[..., 3] = np.minimum(out[..., 3], soft * 255.0)
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def build_sit_torso_from_original(destickered: np.ndarray, recipe: CollageCatRecipe) -> np.ndarray:
    """Extract original sitting body below the chin, gently inpaint away the collar pixels
    with warm paper chest fill, and extend a smooth rounded neck dome upwards so `Sit` +
    `Pet` head-nods NEVER reveal a neck gap."""
    h, w = destickered.shape[:2]
    arr = destickered.copy().astype(np.float32)

    # Erase collar pixels inside `collar_erase_poly` and replace with smooth chest paper fill
    collar_m = poly_mask((h, w), recipe.collar_erase_poly, feather=1.0)
    yy, xx = np.mgrid[0:h, 0:w]
    # Sample real paper texture from just below the collar on the chest!
    sample_patch = (
        (arr[..., 3] > 200)
        & (yy >= recipe.sit_torso_y_top + 48)
        & (yy <= recipe.sit_torso_y_top + 96)
        & (xx >= recipe.sit_torso_x_range[0] + 45)
        & (xx <= recipe.sit_torso_x_range[1] - 18)
    )
    if np.count_nonzero(sample_patch) > 40:
        med_rgb = np.median(arr[sample_patch, :3], axis=0)
    else:
        med_rgb = np.array(recipe.neck_dome_rgb, dtype=np.float32)

    # Subtle paper fiber grain so the inpainted neck dome looks like genuine paper!
    rng = np.random.default_rng(42)
    grain = ndimage.gaussian_filter(rng.normal(0.0, 6.5, size=(h, w)), sigma=1.1)[..., None]
    fill_rgb = np.clip(med_rgb[None, None, :] + grain, 0, 255)

    in_body = arr[..., 3] > 10.0
    replace_w = np.where(in_body, collar_m, 0.0)[..., None]
    arr[..., :3] = arr[..., :3] * (1.0 - replace_w) + fill_rgb * replace_w

    # Cut cleanly above `sit_torso_y_top` with a rounded neck dome extending 14px up into head!
    x0, x1 = recipe.sit_torso_x_range
    cx = (x0 + x1) * 0.54
    rx = (x1 - x0) * 0.30
    cy = float(recipe.sit_torso_y_top + 8)
    ry = 22.0
    dome = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) <= 1.0
    below_neck = yy >= recipe.sit_torso_y_top + 6
    keep_body = (arr[..., 3] > 10.0) & below_neck & (xx >= x0) & (xx <= x1)

    # Smoothly trim only the outer-left protruding wrapped tail from `sit_torso` so the
    # cat's haunch behind `SitWrapTailMesh` stays solid and gap-free while zero double-tail
    # protrudes on the left when `SitWrapTailMesh` sways!
    tail_m = poly_mask((h, w), recipe.sit_tail_poly, feather=0.6) > 0.5
    x_rump_min = x0 + 22.0 + 0.18 * np.maximum(0.0, yy - (recipe.sit_torso_y_top + 60.0))
    keep_body = (arr[..., 3] > 10.0) & below_neck & (xx >= x0) & (xx <= x1) & ~(tail_m & (xx < x_rump_min))
    combined = keep_body | (dome & (yy >= recipe.sit_torso_y_top - 12))
    out = arr.copy()
    dome_only = dome & ~keep_body & (yy >= recipe.sit_torso_y_top - 12)
    out[dome_only, :3] = fill_rgb[dome_only]
    out[dome_only, 3] = 255.0
    out[~combined, 3] = 0.0

    # Smooth the top dome rim slightly
    top_edge = ndimage.gaussian_filter(combined.astype(np.float32), sigma=0.7)
    out[..., 3] = np.where(yy < recipe.sit_torso_y_top + 10, np.minimum(out[..., 3], top_edge * 255.0), out[..., 3])
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def extract_chest_ruff_from_torso(torso_rgba: np.ndarray, target_size: tuple[int, int]) -> np.ndarray:
    """Crop the front-chest paper shingles from the front-right quarter of `torso_rgba`
    with soft radial feathering so `ChestRuffMesh` blends seamlessly over the front shoulder."""
    tx0, ty0, tx1, ty1 = get_tight_bbox(torso_rgba, thresh=20)
    tw, th = tx1 - tx0, ty1 - ty0
    cx0 = int(round(tx0 + tw * 0.62))
    cy0 = int(round(ty0 + th * 0.20))
    cx1 = tx1
    cy1 = int(round(ty0 + th * 0.86))
    crop = torso_rgba[cy0:cy1, cx0:cx1].copy().astype(np.float32)
    ch, cw = crop.shape[:2]
    yy, xx = np.mgrid[0:ch, 0:cw]
    # Elliptical feather so ruff merges seamlessly into torso + front leg shoulder
    nx = (xx - cw * 0.56) / max(1.0, cw * 0.48)
    ny = (yy - ch * 0.50) / max(1.0, ch * 0.46)
    r2 = nx * nx + ny * ny
    fade = np.clip((1.0 - r2) / 0.45, 0.0, 1.0)
    fade = fade * fade * (3.0 - 2.0 * fade)
    crop[..., 3] *= fade
    crop_u8 = np.clip(np.round(crop), 0, 255).astype(np.uint8)
    fitted, _ = fit_rgba_into_target_bbox(
        crop_u8, target_size, (4, 4, target_size[0] - 4, target_size[1] - 4), "collage", anchor="center"
    )
    return fitted


def build_collage_rig_json() -> dict:
    """Emit `public/nook/rig/collage-cat-rig.json` tuned for sleek origami collage cats:
    - Taller pointed origami ears (`EarLImg` & `EarRImg` scaled vertically & seated flush
      on the forehead crown);
    - Properly proportioned `NeckAccessoryImg` (stamp collar / blue cloud ribbon / red bow)
      and `HeadAccessoryImg` (Hupo golden crown) riding dynamically with `HeadVisual` (`0:200`).
    """
    rig = copy.deepcopy(json.loads(RIG_JSON.read_text(encoding="utf-8")))

    # Balanced ~2.1-head rig proportions matching newly generated unified collage parts
    # (zero bobblehead distortion; gracefully pointed origami ears seated flush on crown)
    node_pos_tweaks = {
        "0:121": (-19.0, -43.5),  # EarL_Rig
        "0:220": (-19.0, -43.5),  # EarLVisual
        "0:122": (22.5, -51.0),   # EarR_Rig
        "0:221": (22.5, -51.0),   # EarRVisual
    }
    for n in rig["nodes"]:
        if n["id"] in node_pos_tweaks:
            n["x"], n["y"] = node_pos_tweaks[n["id"]]

    for d in rig["drawables"]:
        name = d["name"]
        if name == "EarLImg":
            d["localX"] = -0.5
            d["localY"] = -8.5
            d["scaleX"] = 0.68
            d["scaleY"] = 0.76
        elif name == "EarRImg":
            d["localX"] = 0.8
            d["localY"] = -9.5
            d["scaleX"] = 0.66
            d["scaleY"] = 0.75
        elif name in ("HeadOpenImg", "HeadHappyImg"):
            d["localX"] = 9.54
            d["localY"] = -25.44
            d["scaleX"] = 0.644068
            d["scaleY"] = 0.644068
        elif name == "NeckAccessoryImg":
            d["localX"] = 5.5
            d["localY"] = 13.5
            d["scaleX"] = 0.74
            d["scaleY"] = 0.74
        elif name == "HeadAccessoryImg":
            d["localX"] = 4.5
            d["localY"] = -60.0
            d["scaleX"] = 0.72
            d["scaleY"] = 0.72

    COLLAGE_RIG_JSON.write_text(json.dumps(rig, separators=(",", ":")), encoding="utf-8")
    kb = COLLAGE_RIG_JSON.stat().st_size / 1024.0
    print(f"Wrote {COLLAGE_RIG_JSON.relative_to(REPO)} ({kb:.1f} KB)")
    return rig


def build_collage_atlas(
    recipe: CollageCatRecipe,
    rig_data: dict,
    nuomi_part_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> tuple[Path, dict[str, np.ndarray]]:
    atlas_w = int(rig_data["atlas"]["width"])
    atlas_h = int(rig_data["atlas"]["height"])
    atlas_rects: dict[str, list[int]] = rig_data["atlas"]["rects"]

    # 1. De-sticker original `sit.webp`, `happy.webp`, `sleep.webp`
    sit_raw = desticker_collage_sprite(CATS_DIR / recipe.code / "sit.webp", recipe.sit_border_px)
    happy_raw = desticker_collage_sprite(CATS_DIR / recipe.code / "happy.webp", recipe.sit_border_px)
    # Match `happy_raw` dimensions to `sit_raw` if off by 1px (`collage_zhituan` 218 vs 217)
    if happy_raw.shape[:2] != sit_raw.shape[:2]:
        hh, hw = sit_raw.shape[:2]
        padded = np.zeros((hh, hw, 4), dtype=np.uint8)
        ch, cw = min(hh, happy_raw.shape[0]), min(hw, happy_raw.shape[1])
        padded[:ch, :cw] = happy_raw[:ch, :cw]
        happy_raw = padded
    sleep_raw = desticker_collage_sprite(CATS_DIR / recipe.code / "sleep.webp", recipe.sleep_border_px)

    parts: dict[str, np.ndarray] = {}

    # 2. Extract original heads (`head_open`, `head_happy`) with IDENTICAL mask & scale -> 0.00px blink jitter!
    head_mask = poly_mask(sit_raw.shape[:2], recipe.head_poly, feather=1.1)
    head_open_src = apply_mask(sit_raw, head_mask)
    head_happy_src = apply_mask(happy_raw, head_mask)

    head_sz, head_bb = nuomi_part_info["0:800"]
    # Expand target head bbox slightly to preserve whiskers & cheek fluff nicely inside 156x116
    collage_head_bb = (max(2, head_bb[0] - 4), max(2, head_bb[1] - 2), min(head_sz[0] - 2, head_bb[2] + 4), head_bb[3])
    parts["0:800"], head_scale = fit_rgba_into_target_bbox(
        head_open_src, head_sz, collage_head_bb, "collage", anchor="bottom"
    )
    parts["0:801"], _ = fit_rgba_into_target_bbox(
        head_happy_src, head_sz, collage_head_bb, "collage", anchor="bottom", uniform_scale_override=head_scale
    )

    # 3. Extract original tall pointed origami ears (`ear_L`, `ear_R`) anchored to bottom ear base
    ear_l_src = apply_mask(sit_raw, poly_mask(sit_raw.shape[:2], recipe.ear_l_poly, feather=0.9))
    ear_r_src = apply_mask(sit_raw, poly_mask(sit_raw.shape[:2], recipe.ear_r_poly, feather=0.9))
    ear_l_sz, _ = nuomi_part_info["0:802"]
    ear_r_sz, _ = nuomi_part_info["0:803"]
    parts["0:802"], _ = fit_rgba_into_target_bbox(
        ear_l_src, ear_l_sz, (3, 2, ear_l_sz[0] - 3, ear_l_sz[1] - 1), "collage", anchor="bottom"
    )
    parts["0:803"], _ = fit_rgba_into_target_bbox(
        ear_r_src, ear_r_sz, (3, 2, ear_r_sz[0] - 3, ear_r_sz[1] - 1), "collage", anchor="bottom"
    )

    # 4. Extract original sitting body (`sit_torso_b`) & wrapped tail (`sit_tail_b`)
    sit_torso_src = build_sit_torso_from_original(sit_raw, recipe)
    st_sz, st_bb = nuomi_part_info["0:816"]
    parts["0:816"], _ = fit_rgba_into_target_bbox(
        sit_torso_src, st_sz, (max(2, st_bb[0] - 4), 2, min(st_sz[0] - 2, st_bb[2] + 4), st_bb[3]), "collage", anchor="bottom"
    )

    sit_tail_src = apply_mask(sit_raw, poly_mask(sit_raw.shape[:2], recipe.sit_tail_poly, feather=0.9))
    sw_sz, sw_bb = nuomi_part_info["0:817"]
    parts["0:817"], _ = fit_rgba_into_target_bbox(sit_tail_src, sw_sz, sw_bb, "collage", anchor="bottom")

    # 5. Extract original accessories (`NeckAccessoryImg` & optional `HeadAccessoryImg`)
    neck_acc_src = extract_neck_accessory_clean(sit_raw, recipe)
    nw, nh = ACCESSORY_NECK_SIZE
    parts[ACCESSORY_NECK_ID], _ = fit_rgba_into_target_bbox(
        neck_acc_src, ACCESSORY_NECK_SIZE, (2, 2, nw - 2, nh - 2), "collage", anchor="top"
    )
    if recipe.head_acc_poly is not None:
        head_acc_src = extract_head_accessory_clean(sit_raw, recipe)
        hw, hh = ACCESSORY_HEAD_SIZE
        parts[ACCESSORY_HEAD_ID], _ = fit_rgba_into_target_bbox(
            head_acc_src, ACCESSORY_HEAD_SIZE, (4, 2, hw - 4, hh - 2), "collage", anchor="bottom"
        )
    else:
        parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

    # 6. Extract de-stickered original `pose_sleep` (0:812)
    sl_sz, sl_bb = nuomi_part_info["0:812"]
    parts["0:812"], _ = fit_rgba_into_target_bbox(sleep_raw, sl_sz, sl_bb, "collage", anchor="bottom")

    # 7. Extract torn-paper walking parts (`torso`, `leg_fl`, `leg_bl`, `tail`) from the 2x2 Nano Banana sheet!
    walk_sheet_path = BRAIN_DIR / recipe.walk_sheet_name
    walk_img = Image.open(walk_sheet_path).convert("RGB")
    ww, wh = walk_img.size
    hw_mid, hh_mid = ww // 2, wh // 2

    quads = {
        "0:804": walk_img.crop((0, 0, hw_mid, hh_mid)),           # Top-Left: torso
        "0:806": walk_img.crop((hw_mid, 0, ww, hh_mid)),          # Top-Right: leg_fl
        "0:807": walk_img.crop((0, hh_mid, hw_mid, wh)),          # Bottom-Left: leg_bl
        "0:805": walk_img.crop((hw_mid, hh_mid, ww, wh)),         # Bottom-Right: tail
    }
    for aid, cell in quads.items():
        keyed = chroma_key_universal(cell, "collage", keep_all_components=False)
        t_sz, t_bb = nuomi_part_info[aid]
        if aid in ("0:806", "0:807"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="bottom")
            aligned = feather_leg_top(aligned, fade_frac=0.14)
        elif aid == "0:805":
            # Pin tail root flush to bottom-right of `tail.webp` bbox so ZERO tail-root gap appears!
            sx0, sy0, sx1, sy1 = get_tight_bbox(keyed, thresh=14)
            crop = Image.fromarray(keyed[sy0:sy1, sx0:sx1], mode="RGBA")
            c_w, c_h = crop.size
            tx0, ty0, tx1, ty1 = t_bb
            tw, th = tx1 - tx0, ty1 - ty0
            sc = min(tw / max(1, c_w), th / max(1, c_h))
            nw_t, nh_t = max(1, int(round(c_w * sc))), max(1, int(round(c_h * sc)))
            resized = crop.resize((nw_t, nh_t), Image.Resampling.LANCZOS)
            dx = max(0, min(t_sz[0] - nw_t, tx1 - nw_t))
            dy = max(0, min(t_sz[1] - nh_t, ty1 - nh_t))
            out_t = Image.new("RGBA", t_sz, (0, 0, 0, 0))
            out_t.paste(resized, (dx, dy))
            aligned = np.asarray(out_t, dtype=np.uint8)
        else:
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="center")
        parts[aid] = aligned

    # 8. Derive far legs (`leg_fr`, `leg_br`) and feathered `chest_ruff` from the new walking torso
    parts["0:808"] = make_far_leg(parts["0:806"], recipe.far_leg_tint, "collage")
    parts["0:809"] = make_far_leg(parts["0:807"], recipe.far_leg_tint, "collage")
    parts["0:815"] = extract_chest_ruff_from_torso(parts["0:804"], nuomi_part_info["0:815"][0])
    parts["__shadow_0:250"] = shadow_arr

    # 9. Pack into lossless 512x576 WebP atlas with 3px extruded borders
    atlas_arr = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
    for aid, (ax, ay, tw, th) in atlas_rects.items():
        part = parts[aid]
        assert part.shape[1] == tw and part.shape[0] == th, f"{recipe.code} {aid} shape {part.shape} != {(th, tw)}"
        paste_with_extrude(atlas_arr, part, ax, ay, SPRITE_EXTRUDE)

    out_path = ATLASES_DIR / f"{recipe.code}.webp"
    Image.fromarray(atlas_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"  Built {out_path.relative_to(REPO)} ({kb:.1f} KB) [original sit/happy/sleep + {recipe.walk_sheet_name}]")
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
        (ACCESSORY_NECK_ID, "neck_acc"),
        (ACCESSORY_HEAD_ID, "head_acc"),
        ("0:812", "sleep"),
    ]
    cw, ch = 128, 128
    sheet = Image.new("RGBA", (110 + cw * len(keys), 28 + ch * len(all_parts)), (215, 228, 212, 255))
    draw = ImageDraw.Draw(sheet)
    for ci, (_, label) in enumerate(keys):
        draw.text((110 + ci * cw + 14, 8), label, fill=(40, 45, 40, 255))
    for ri, (code, parts) in enumerate(all_parts):
        y0 = 28 + ri * ch
        draw.text((8, y0 + 50), code.replace("collage_", ""), fill=(35, 35, 35, 255))
        for ci, (aid, _) in enumerate(keys):
            im = Image.fromarray(parts[aid], mode="RGBA")
            im.thumbnail((cw - 8, ch - 8), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (110 + ci * cw + (cw - im.width) // 2, y0 + (ch - im.height) // 2))
    DEBUG_PARTS_OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(DEBUG_PARTS_OUT, "PNG")
    print(f"Saved collage extracted parts debug sheet: {DEBUG_PARTS_OUT}")


def main() -> None:
    rig_data = build_collage_rig_json()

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
        _, parts = build_collage_atlas(recipe, rig_data, nuomi_part_info, shadow_arr)
        all_parts.append((recipe.code, parts))

    save_debug_parts_sheet(all_parts)


if __name__ == "__main__":
    main()
