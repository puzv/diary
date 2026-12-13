"""Compile the 3 Phase-1 V4 round-head prototype atlases:
  - `public/nook/rig/atlases/collage_zhituan.webp` (plump 1.12:1 round head + torn-paper craft + matching sleep)
  - `public/nook/rig/atlases/pixel_mantou.webp` (plump 1.12:1 round head + binder-style crisp pixel art)
  - `public/nook/rig/atlases/pixel_meiqiu.webp` (plump 1.12:1 round head + exact SSR binder-card benchmark)

CRITICAL FIX over V3:
  `head_open` (0:800) and `head_happy` (0:801) fit into the dedicated round-head target bbox
  `(12, 1, 144, 115)` (`132x114`) inside `(156, 116)` paired with `scale=0.73, localY=-30.4`
  in `pixel-cat-rig.json` and `collage-cat-rig.json`, preserving the full plump `1.12:1`
  arched cranial dome and cheek ruffs with ZERO horizontal pancake flattening!
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from compile_all_cat_atlases import (
    ATLASES_DIR,
    BRAIN_DIR,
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

ZHITUAN_V4_SHEET = BRAIN_DIR / "collage_zhituan_spritesheet_4x3_v2_1797181110016.jpg"
MANTOU_V4_SHEET = BRAIN_DIR / "pixel_mantou_sheet_4x3_v2_1797181124793.jpg"
MEIQIU_V4_SHEET = BRAIN_DIR / "pixel_meiqiu_rig_sheet_1797181078030.jpg"
DEBUG_PARTS_OUT = BRAIN_DIR / "scratch" / "prototype_v4_parts_debug.png"

GRID_11_SLOTS = [
    (0, 0, "0:800"),  # head_open
    (1, 0, "0:801"),  # head_happy
    (2, 0, "0:802"),  # ear_L
    (3, 0, "0:803"),  # ear_R
    (0, 1, "0:804"),  # torso
    (1, 1, "0:806"),  # leg_fl
    (2, 1, "0:807"),  # leg_bl
    (3, 1, "0:805"),  # tail
    (0, 2, "0:816"),  # sit_torso_b
    (1, 2, "0:817"),  # sit_tail_b
    (2, 2, "0:812"),  # pose_sleep
]

# Dedicated plump round-head bbox inside 156x116 (uniformly fits 1.12:1 heads without squashing!)
ROUND_HEAD_BBOX = (10, 1, 146, 115)

MANTOU_PALETTE = np.array(
    [
        [255, 255, 255],  # pure white highlight
        [252, 247, 238],  # marshmallow white fur
        [238, 221, 196],  # warm biscuit-cream shade
        [218, 194, 162],  # deeper oatmeal belly/ruff shade
        [198, 168, 132],  # warm taupe ear / tail tip light
        [164, 132, 98],   # warm taupe ear / tail tip shade
        [130, 100, 74],   # darker taupe ear fold / warm leg contour
        [247, 178, 166],  # peach-pink inner ear & rosy blush
        [236, 142, 138],  # nose & deeper blush pink
        [110, 80, 62],    # warm medium brown eye rim / toe
        [43, 32, 26],     # deep espresso outline & eyes (#2B201A)
    ],
    dtype=np.float32,
)

MEIQIU_PALETTE = np.array(
    [
        [20, 19, 26],     # midnight outline (#14131A)
        [37, 36, 46],     # charcoal black main coat (#25242E)
        [54, 52, 68],     # dark slate mid-tone
        [78, 75, 104],    # cool slate-violet fur tuft highlight (#4E4B68)
        [104, 100, 134],  # bright slate rim highlight
        [214, 138, 152],  # dusty rose inner ear (#D68A98)
        [234, 174, 186],  # pale rose ear & nose highlight
        [142, 59, 86],    # crimson-berry collar (#8E3B56)
        [184, 84, 114],   # crimson collar highlight
        [217, 119, 6],    # deep amber gold eye/bell shade
        [251, 191, 36],   # luminous golden-amber eye & bell (#FBBF24)
        [254, 240, 138],  # bright lemon-gold eye/bell shine (#FEF08A)
        [255, 255, 255],  # crisp eye white catchlight
    ],
    dtype=np.float32,
)


def remove_tiny_specks(rgba: np.ndarray, min_pixels: int = 24) -> np.ndarray:
    out = rgba.copy()
    fg = out[..., 3] > 24
    lbl, n = ndimage.label(fg)
    if n <= 1:
        return out
    sizes = ndimage.sum(fg, lbl, range(1, n + 1))
    keep_ids = [i + 1 for i, sz in enumerate(sizes) if sz >= min_pixels]
    if not keep_ids:
        return out
    keep_m = ndimage.binary_dilation(np.isin(lbl, keep_ids), iterations=1)
    out[~keep_m, 3] = 0
    return out


def extract_feathered_chest_ruff(torso_rgba: np.ndarray, target_size: tuple[int, int], style: str, dark_coat: bool = False) -> np.ndarray:
    tx0, ty0, tx1, ty1 = get_tight_bbox(torso_rgba, thresh=24)
    tw, th = tx1 - tx0, ty1 - ty0
    cx0 = int(round(tx0 + tw * 0.58))
    cy0 = int(round(ty0 + th * 0.22))
    cx1 = tx1
    cy1 = int(round(ty0 + th * 0.86))
    crop = torso_rgba[cy0:cy1, cx0:cx1].copy().astype(np.float32)
    ch, cw = crop.shape[:2]
    yy, xx = np.mgrid[0:ch, 0:cw]
    r2 = ((xx - cw * 0.54) / max(1.0, cw * 0.46)) ** 2 + ((yy - ch * 0.50) / max(1.0, ch * 0.44)) ** 2
    if style == "pixel":
        keep = (r2 <= 0.85) & (crop[..., 3] >= 128.0)
        lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
        keep = keep & (lum >= (26.0 if dark_coat else 175.0))
        crop[..., 3] = np.where(keep, 255.0, 0.0)
    else:
        fade = np.clip((1.0 - r2) / 0.48, 0.0, 1.0)
        fade = fade * fade * (3.0 - 2.0 * fade)
        crop[..., 3] *= fade
    crop_u8 = np.clip(np.round(crop), 0, 255).astype(np.uint8)
    fitted, _ = fit_rgba_into_target_bbox(
        crop_u8,
        target_size,
        (4, 4, target_size[0] - 4, target_size[1] - 4),
        "pixel" if style == "pixel" else "collage",
        anchor="center",
    )
    return fitted


def fit_tail_bottom_right(keyed: np.ndarray, target_size: tuple[int, int], target_bbox: tuple[int, int, int, int], style: str) -> np.ndarray:
    sx0, sy0, sx1, sy1 = get_tight_bbox(keyed, thresh=16)
    crop = Image.fromarray(keyed[sy0:sy1, sx0:sx1], mode="RGBA")
    cw, ch = crop.size
    tx0, ty0, tx1, ty1 = target_bbox
    tw, th = tx1 - tx0, ty1 - ty0
    sc = min(tw / max(1, cw), th / max(1, ch))
    nw, nh = max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))
    resamp = Image.Resampling.NEAREST if style == "pixel" else Image.Resampling.LANCZOS
    resized = crop.resize((nw, nh), resamp)
    dx = max(0, min(target_size[0] - nw, tx1 - nw))
    dy = max(0, min(target_size[1] - nh, ty1 - nh))
    out = Image.new("RGBA", target_size, (0, 0, 0, 0))
    out.paste(resized, (dx, dy))
    return np.asarray(out, dtype=np.uint8)


def quantize_to_palette(rgba: np.ndarray, palette: np.ndarray) -> np.ndarray:
    out = rgba.copy()
    fg = out[..., 3] >= 128
    out[~fg] = (0, 0, 0, 0)
    if not np.any(fg):
        return out
    pts = out[fg, :3].astype(np.float32)
    diff = pts[:, None, :] - palette[None, :, :]
    d2 = (diff[..., 0] ** 2) * 1.1 + (diff[..., 1] ** 2) * 1.2 + (diff[..., 2] ** 2) * 1.0
    nearest_idx = np.argmin(d2, axis=1)
    out[fg, :3] = np.round(palette[nearest_idx]).astype(np.uint8)
    out[fg, 3] = 255
    return out


def strip_exterior_outline_pixel(rgba: np.ndarray, max_ring_px: int, dark_lum_thresh: float) -> np.ndarray:
    """Strip ONLY the exterior-facing outline (`lum < dark_lum_thresh`) around the outer edge
    so WebGL2 Pass 2 at `112x109 -> 672x656` draws ONE exact crisp 1-logical-pixel outer outline!"""
    out = rgba.copy()
    fg = out[..., 3] >= 128
    if not np.any(fg):
        return out
    padded_bg = np.pad(~fg, 1, mode="constant", constant_values=True)
    lbl, _ = ndimage.label(padded_bg)
    ext_bg = (lbl == lbl[0, 0])[1:-1, 1:-1]
    dist_from_bg = ndimage.distance_transform_edt(~ext_bg)
    lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
    is_dark_rim = fg & (dist_from_bg <= max_ring_px) & (lum < dark_lum_thresh)
    out[is_dark_rim] = (0, 0, 0, 0)
    return out


def clean_pixel_head_chin(head_rgba: np.ndarray, fill_rgba: tuple[int, int, int, int], dark_lum_thresh: float) -> np.ndarray:
    out = head_rgba.copy()
    x0, y0, x1, y1 = get_tight_bbox(out, thresh=128)
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    yy, xx = np.mgrid[0 : out.shape[0], 0 : out.shape[1]]
    fg = out[..., 3] >= 128
    lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
    chin_zone = (
        fg
        & (yy >= y1 - int(round(h * 0.20)))
        & (xx >= x0 + int(round(w * 0.22)))
        & (xx <= x1 - int(round(w * 0.22)))
        & (lum < dark_lum_thresh)
    )
    out[chin_zone] = fill_rgba
    return out


def clean_pixel_leg_socket(
    leg_rgba: np.ndarray,
    fill_rgba: tuple[int, int, int, int],
    contour_rgba: tuple[int, int, int, int],
    dark_lum_thresh: float,
) -> np.ndarray:
    out = leg_rgba.copy()
    x0, y0, x1, y1 = get_tight_bbox(out, thresh=128)
    h = max(1, y1 - y0)
    yy = np.arange(out.shape[0])[:, None]
    fg = out[..., 3] >= 128
    lum = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]

    top_socket = fg & (yy <= y0 + int(round(h * 0.30))) & (lum < dark_lum_thresh)
    out[top_socket] = fill_rgba

    padded_bg = np.pad(~fg, 1, mode="constant", constant_values=True)
    lbl, _ = ndimage.label(padded_bg)
    ext_bg = (lbl == lbl[0, 0])[1:-1, 1:-1]
    dist_from_bg = ndimage.distance_transform_edt(~ext_bg)
    mid_outer_dark = (
        fg
        & (yy > y0 + int(round(h * 0.30)))
        & (yy < y1 - int(round(h * 0.12)))
        & (dist_from_bg <= 2.8)
        & (lum < dark_lum_thresh)
    )
    out[mid_outer_dark] = contour_rgba
    bottom_outer_dark = fg & (yy >= y1 - int(round(h * 0.12))) & (dist_from_bg <= 2.2) & (lum < dark_lum_thresh)
    out[bottom_outer_dark] = (0, 0, 0, 0)
    return out


def pack_atlas(cat_code: str, parts: dict[str, np.ndarray], rig_data: dict) -> Path:
    atlas_w, atlas_h = int(rig_data["atlas"]["width"]), int(rig_data["atlas"]["height"])
    atlas_arr = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
    for aid, (ax, ay, tw, th) in rig_data["atlas"]["rects"].items():
        part = parts[aid]
        assert part.shape[1] == tw and part.shape[0] == th, f"{cat_code} {aid} {part.shape} != {(th, tw)}"
        paste_with_extrude(atlas_arr, part, ax, ay, SPRITE_EXTRUDE)
    out_path = ATLASES_DIR / f"{cat_code}.webp"
    Image.fromarray(atlas_arr, mode="RGBA").save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    print(f"  Built V4 prototype {out_path.relative_to(REPO)} ({out_path.stat().st_size / 1024:.1f} KB)")
    return out_path


def compile_collage_zhituan(
    rig_data: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
) -> dict[str, np.ndarray]:
    sheet_img = Image.open(ZHITUAN_V4_SHEET).convert("RGB")
    sw, sh = sheet_img.size
    cw, ch = sw / 4.0, sh / 3.0

    parts: dict[str, np.ndarray] = {}
    head_scale: float | None = None
    for col, row, aid in GRID_11_SLOTS:
        cell = sheet_img.crop((int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch))))
        keyed = chroma_key_universal(cell, "collage", keep_all_components=False)
        t_sz, t_bb = nuomi_info[aid]
        if aid == "0:800":
            aligned, head_scale = fit_rgba_into_target_bbox(keyed, t_sz, ROUND_HEAD_BBOX, "collage", anchor="bottom")
            parts[aid] = remove_tiny_specks(aligned, min_pixels=24)
        elif aid == "0:801":
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, ROUND_HEAD_BBOX, "collage", anchor="bottom", uniform_scale_override=head_scale
            )
            parts[aid] = remove_tiny_specks(aligned, min_pixels=24)
        elif aid in ("0:802", "0:803"):
            parts[aid], _ = fit_rgba_into_target_bbox(
                keyed, t_sz, (3, 2, t_sz[0] - 3, t_sz[1] - 1), "collage", anchor="bottom"
            )
        elif aid in ("0:806", "0:807"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="bottom")
            parts[aid] = feather_leg_top(aligned, fade_frac=0.16)
        elif aid == "0:805":
            parts[aid] = fit_tail_bottom_right(keyed, t_sz, t_bb, "collage")
        elif aid in ("0:816", "0:812"):
            parts[aid], _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="bottom")
        else:
            parts[aid], _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="center")

    parts["0:808"] = make_far_leg(parts["0:806"], (0.905, 0.865, 0.805), "collage")
    parts["0:809"] = make_far_leg(parts["0:807"], (0.905, 0.865, 0.805), "collage")
    parts["0:815"] = extract_feathered_chest_ruff(parts["0:804"], nuomi_info["0:815"][0], "collage")
    parts["__shadow_0:250"] = shadow_arr
    parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

    acc_cell = sheet_img.crop((int(round(3 * cw)), int(round(2 * ch)), sw, sh))
    keyed_acc = chroma_key_universal(acc_cell, "collage", keep_all_components=True)
    nw, nh = ACCESSORY_NECK_SIZE
    parts[ACCESSORY_NECK_ID], _ = fit_rgba_into_target_bbox(
        keyed_acc, ACCESSORY_NECK_SIZE, (2, 2, nw - 2, nh - 2), "collage", anchor="top"
    )
    pack_atlas("collage_zhituan", parts, rig_data)
    return parts


def compile_pixel_cat(
    cat_code: str,
    sheet_path: Path,
    palette: np.ndarray,
    dark_lum_thresh: float,
    body_fill: tuple[int, int, int, int],
    leg_contour: tuple[int, int, int, int],
    far_leg_tint: tuple[float, float, float],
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
        cell = sheet_img.crop((int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch))))
        keyed = chroma_key_universal(cell, "pixel", keep_all_components=False)
        keyed = quantize_to_palette(keyed, palette)

        t_sz, t_bb = nuomi_info[aid]
        if aid == "0:800":
            aligned, head_scale = fit_rgba_into_target_bbox(keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom")
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=4, dark_lum_thresh=dark_lum_thresh)
            aligned = clean_pixel_head_chin(aligned, body_fill, dark_lum_thresh)
        elif aid == "0:801":
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, ROUND_HEAD_BBOX, "pixel", anchor="bottom", uniform_scale_override=head_scale
            )
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=4, dark_lum_thresh=dark_lum_thresh)
            aligned = clean_pixel_head_chin(aligned, body_fill, dark_lum_thresh)
        elif aid in ("0:802", "0:803"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="bottom")
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=3, dark_lum_thresh=dark_lum_thresh)
        elif aid in ("0:806", "0:807"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="bottom")
            aligned = clean_pixel_leg_socket(aligned, body_fill, leg_contour, dark_lum_thresh)
        elif aid == "0:805":
            aligned = fit_tail_bottom_right(keyed, t_sz, t_bb, "pixel")
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=4, dark_lum_thresh=dark_lum_thresh)
        elif aid in ("0:816", "0:812"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="bottom")
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=5 if aid == "0:812" else 4, dark_lum_thresh=dark_lum_thresh)
        else:
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "pixel", anchor="center")
            aligned = strip_exterior_outline_pixel(aligned, max_ring_px=5 if aid == "0:804" else 3, dark_lum_thresh=dark_lum_thresh)

        parts[aid] = aligned

    parts["0:808"] = make_far_leg(parts["0:806"], far_leg_tint, "pixel")
    parts["0:809"] = make_far_leg(parts["0:807"], far_leg_tint, "pixel")
    parts["0:815"] = extract_feathered_chest_ruff(parts["0:804"], nuomi_info["0:815"][0], "pixel", dark_coat=dark_coat)
    parts["__shadow_0:250"] = shadow_arr
    parts[ACCESSORY_HEAD_ID] = np.zeros((ACCESSORY_HEAD_SIZE[1], ACCESSORY_HEAD_SIZE[0], 4), dtype=np.uint8)

    if has_neck_acc:
        acc_cell = sheet_img.crop((int(round(3 * cw)), int(round(2 * ch)), sw, sh))
        keyed_acc = chroma_key_universal(acc_cell, "pixel", keep_all_components=True)
        keyed_acc = quantize_to_palette(keyed_acc, palette)
        nw, nh = ACCESSORY_NECK_SIZE
        parts[ACCESSORY_NECK_ID], _ = fit_rgba_into_target_bbox(
            keyed_acc, ACCESSORY_NECK_SIZE, (4, 2, nw - 4, nh - 2), "pixel", anchor="top"
        )
    else:
        parts[ACCESSORY_NECK_ID] = np.zeros((ACCESSORY_NECK_SIZE[1], ACCESSORY_NECK_SIZE[0], 4), dtype=np.uint8)

    pack_atlas(cat_code, parts, rig_data)
    return parts


def save_debug_strip(rows: list[tuple[str, dict[str, np.ndarray]]]) -> None:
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
        ("0:812", "sleep"),
    ]
    cw, ch = 124, 124
    sheet = Image.new("RGBA", (120 + cw * len(keys), 26 + ch * len(rows)), (208, 224, 206, 255))
    draw = ImageDraw.Draw(sheet)
    for ci, (_, label) in enumerate(keys):
        draw.text((120 + ci * cw + 12, 7), label, fill=(38, 42, 38, 255))
    for ri, (code, parts) in enumerate(rows):
        y0 = 26 + ri * ch
        draw.text((8, y0 + 50), code, fill=(32, 32, 32, 255))
        for ci, (aid, _) in enumerate(keys):
            im = Image.fromarray(parts[aid], mode="RGBA")
            im.thumbnail((cw - 8, ch - 8), Image.Resampling.NEAREST if "pixel" in code else Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (120 + ci * cw + (cw - im.width) // 2, y0 + (ch - im.height) // 2))
    DEBUG_PARTS_OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(DEBUG_PARTS_OUT, "PNG")
    print(f"Saved V4 parts debug strip: {DEBUG_PARTS_OUT}")


def main() -> None:
    rig_data = json.loads(RIG_JSON.read_text(encoding="utf-8"))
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
    p_zhituan = compile_collage_zhituan(rig_data, nuomi_info, shadow_arr)
    p_mantou = compile_pixel_cat(
        "pixel_mantou",
        MANTOU_V4_SHEET,
        MANTOU_PALETTE,
        dark_lum_thresh=118.0,
        body_fill=(252, 247, 238, 255),
        leg_contour=(164, 132, 98, 255),
        far_leg_tint=(0.905, 0.865, 0.810),
        has_neck_acc=False,
        dark_coat=False,
        rig_data=rig_data,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
    )
    p_meiqiu = compile_pixel_cat(
        "pixel_meiqiu",
        MEIQIU_V4_SHEET,
        MEIQIU_PALETTE,
        dark_lum_thresh=28.0,  # strip ONLY #14131A midnight outline, keep #25242E charcoal fur!
        body_fill=(37, 36, 46, 255),
        leg_contour=(78, 75, 104, 255),  # cool slate-violet leg edge separation!
        far_leg_tint=(0.82, 0.81, 0.87),
        has_neck_acc=True,
        dark_coat=True,
        rig_data=rig_data,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
    )
    save_debug_strip([("collage_zhituan", p_zhituan), ("pixel_mantou", p_mantou), ("pixel_meiqiu", p_meiqiu)])


if __name__ == "__main__":
    main()
