"""Compile V6 Cute Cozy atlases for:
  - 3 Collage cats on V6 `collage-cat-rig.json` (Nuomi's proven ~2.2-head cute skeleton & gait,
    BOTH ears tucked behind head, crisp collar/crown draw order):
      * `collage_zhituan.webp` (recompiled from cute V4 sheet + cream upper-thigh cleanup on `leg_bl`,
        preserving user-approved V4 `pose_sleep` & floral stamp collar!)
      * `collage_yunduo.webp` (new V6 cute tuxedo torn-paper sheet + sky-blue ribbon & cloud charm)
      * `collage_hupo.webp` (new V6 cute UR royal washi sheet + mini gold crown & crimson origami bow)
  - 2 Remaining Pixel cats on `pixel-cat-rig.json` (`112x109 -> 672x656` 6x hard-edge supersampled):
      * `pixel_youtiao.webp` (new V6 binder-crisp golden-ginger tabby sheet)
      * `pixel_zhishi.webp` (new V6 binder-crisp asymmetric tri-color calico sheet)

Leaves `journal_nuomi.webp`, `pixel_mantou.webp`, `pixel_meiqiu.webp`, `study-cat-rig.json`,
and `pixel-cat-rig.json` 100% untouched.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from build_prototype_atlases import (
    GRID_11_SLOTS,
    compile_pixel_cat,
    extract_feathered_chest_ruff,
    fit_tail_bottom_right,
    pack_atlas,
    remove_tiny_specks,
)
from compile_all_cat_atlases import (
    BRAIN_DIR,
    NUOMI_ASSETS,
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
    build_shadow_sprite,
)

COLLAGE_RIG_JSON = Path(__file__).resolve().parents[1] / "public" / "nook" / "rig" / "collage-cat-rig.json"
PIXEL_RIG_JSON = Path(__file__).resolve().parents[1] / "public" / "nook" / "rig" / "pixel-cat-rig.json"

ZHITUAN_V4_SHEET = BRAIN_DIR / "collage_zhituan_spritesheet_4x3_v2_1797181110016.jpg"
DEBUG_PARTS_OUT = BRAIN_DIR / "scratch" / "v6_compiled_parts_debug.png"

# Paired with V6 `collage-cat-rig.json` (`HeadOpenImg` scale=0.67, localY=-27.0) -> crisp 1.16:1 cute head!
COLLAGE_HEAD_BBOX = (13, 2, 143, 114)

YOUTIAO_PALETTE = np.array(
    [
        [255, 255, 255],  # pure white catchlight
        [255, 245, 225],  # milk-cream muzzle / bib / socks / tail-tip (#FFF5E1)
        [236, 214, 184],  # soft cream shade
        [221, 188, 155],  # warm biscuit-cream shade (#DDBC9B)
        [244, 198, 135],  # golden-ginger main coat (#F4C687)
        [223, 148, 72],   # mid-ginger fur shade (#DF9448)
        [200, 118, 52],   # rust-orange tabby stripes / ears (#C87634)
        [168, 93, 36],    # deep rust tabby shade (#A85D24)
        [240, 149, 154],  # pink nose & rosy blush (#F0959A)
        [124, 72, 42],    # warm roasted-brown inner contour
        [43, 29, 18],     # dark roasted-brown eyes & outline (#2B1D12)
    ],
    dtype=np.float32,
)

ZHISHI_PALETTE = np.array(
    [
        [255, 255, 255],  # pure white catchlight
        [255, 247, 226],  # cheese-cream main coat (#FFF7E2)
        [240, 226, 196],  # soft cream belly/paw shade (#F0E2C4)
        [218, 196, 166],  # warm tan leg contour shade
        [235, 160, 88],   # light cheddar highlight
        [224, 135, 59],   # cheddar-orange calico patch (#E0873B)
        [201, 111, 40],   # deep cheddar shade (#C96F28)
        [106, 98, 92],    # soft charcoal highlight
        [82, 75, 69],     # charcoal-slate calico patch (#524B45)
        [60, 54, 50],     # deep charcoal-slate shade (#3C3632)
        [246, 138, 153],  # rose-pink nose & blush (#F68A99)
        [35, 31, 29],     # dark ink eyes & outline (#231F1D)
    ],
    dtype=np.float32,
)


def soften_zhituan_hind_thigh_top(leg_bl_rgba: np.ndarray) -> np.ndarray:
    """Replace the dark-brown kraft upper-thigh triangle in the top 30% of Zhituan's `leg_bl`
    with warm cream washi paper so hip rotation during `Walk` or `Groom` never protrudes a
    detached brown lump outside `TorsoMesh` under the white die-cut sticker shader."""
    arr = leg_bl_rgba.astype(np.float32)
    ys = np.where(arr[..., 3] > 20)[0]
    if len(ys) == 0:
        return leg_bl_rgba
    y0, y1 = int(ys.min()), int(ys.max())
    h = max(1, y1 - y0)
    yy = np.arange(arr.shape[0], dtype=np.float32)[:, None]
    # Smooth blend zone across top 32% of leg height
    t_top = np.clip((y0 + h * 0.34 - yy) / max(4.0, h * 0.14), 0.0, 1.0)
    t_top = t_top * t_top * (3.0 - 2.0 * t_top)
    # Detect brown kraft pixels (noticeably darker/warmer than cream washi ~ (242, 232, 212))
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    is_brown = np.clip((218.0 - lum) / 40.0, 0.0, 1.0)
    w = (t_top * is_brown)[..., None]
    # Preserve subtle paper fiber luminance variation while shifting brown -> exact warm cream washi of torso
    cream = np.array([234.0, 222.0, 198.0], dtype=np.float32)[None, None, :]
    fiber = (lum - np.median(lum[arr[..., 3] > 20])) * 0.14
    target_rgb = np.clip(cream + fiber[..., None], 212.0, 242.0)
    arr[..., :3] = arr[..., :3] * (1.0 - w) + target_rgb * w
    # Also softly feather the top-left 10px rump corner so it tucks cleanly inside TorsoMesh
    x0 = int(np.where(arr[..., 3] > 20)[1].min())
    xx = np.arange(arr.shape[1], dtype=np.float32)[None, :]
    top_corner = (yy < y0 + h * 0.26) & (xx < x0 + 18.0)
    corner_fade = np.clip((yy - (y0 + h * 0.08)) / max(4.0, h * 0.18), 0.0, 1.0)
    arr[..., 3] = np.where(top_corner, arr[..., 3] * corner_fade, arr[..., 3])
    return np.clip(np.round(arr), 0, 255).astype(np.uint8)


def split_hupo_dual_accessories(cell_rgba: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Split Hupo's Cell `(3, 2)` vertically into upper mini gold crown (`__accessory_head`)
    and lower vermilion origami bow tie (`__accessory_neck`) using connected components."""
    fg = cell_rgba[..., 3] > 32
    lbl, n = ndimage.label(fg)
    if n >= 2:
        comps: list[tuple[float, int, int]] = []
        for idx in range(1, n + 1):
            m = lbl == idx
            sz = int(m.sum())
            if sz < 40:
                continue
            cy = float(np.mean(np.where(m)[0]))
            comps.append((cy, idx, sz))
        comps.sort(key=lambda x: x[0])
        if len(comps) >= 2:
            # Find biggest vertical gap between consecutive components to group crown pieces vs bow pieces
            gaps = [(comps[i + 1][0] - comps[i][0], i) for i in range(len(comps) - 1)]
            split_i = max(gaps, key=lambda x: x[0])[1]
            top_ids = {c[1] for c in comps[: split_i + 1]}
            bot_ids = {c[1] for c in comps[split_i + 1 :]}
            top_rgba = cell_rgba.copy()
            bot_rgba = cell_rgba.copy()
            top_rgba[~np.isin(lbl, list(top_ids)), 3] = 0
            bot_rgba[~np.isin(lbl, list(bot_ids)), 3] = 0
            return top_rgba, bot_rgba

    # Fallback: clean horizontal split at vertical midpoint of tight bbox
    _, y0, _, y1 = get_tight_bbox(cell_rgba, thresh=24)
    ymid = (y0 + y1) // 2
    top_rgba = cell_rgba.copy()
    bot_rgba = cell_rgba.copy()
    top_rgba[ymid:, :, 3] = 0
    bot_rgba[:ymid, :, 3] = 0
    return top_rgba, bot_rgba


def compile_collage_cat_v6(
    cat_code: str,
    sheet_path: Path,
    far_leg_tint: tuple[float, float, float],
    rig_data: dict,
    nuomi_info: dict[str, tuple[tuple[int, int], tuple[int, int, int, int]]],
    shadow_arr: np.ndarray,
    soften_hind_top: bool = False,
    dual_accessories: bool = False,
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
        keyed = chroma_key_universal(cell, "collage", keep_all_components=False)
        t_sz, t_bb = nuomi_info[aid]
        if aid == "0:800":
            aligned, head_scale = fit_rgba_into_target_bbox(
                keyed, t_sz, COLLAGE_HEAD_BBOX, "collage", anchor="bottom"
            )
            parts[aid] = remove_tiny_specks(aligned, min_pixels=20)
        elif aid == "0:801":
            aligned, _ = fit_rgba_into_target_bbox(
                keyed, t_sz, COLLAGE_HEAD_BBOX, "collage", anchor="bottom", uniform_scale_override=head_scale
            )
            parts[aid] = remove_tiny_specks(aligned, min_pixels=20)
        elif aid in ("0:802", "0:803"):
            parts[aid], _ = fit_rgba_into_target_bbox(
                keyed, t_sz, (3, 2, t_sz[0] - 3, t_sz[1] - 1), "collage", anchor="bottom"
            )
        elif aid in ("0:806", "0:807"):
            aligned, _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="bottom")
            if soften_hind_top and aid == "0:807":
                aligned = soften_zhituan_hind_thigh_top(aligned)
                parts[aid] = feather_leg_top(aligned, fade_frac=0.24)
            else:
                parts[aid] = feather_leg_top(aligned, fade_frac=0.18)
        elif aid == "0:805":
            parts[aid] = fit_tail_bottom_right(keyed, t_sz, t_bb, "collage")
        elif aid in ("0:816", "0:812"):
            parts[aid], _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="bottom")
        else:
            parts[aid], _ = fit_rgba_into_target_bbox(keyed, t_sz, t_bb, "collage", anchor="center")

    parts["0:808"] = make_far_leg(parts["0:806"], far_leg_tint, "collage")
    parts["0:809"] = make_far_leg(parts["0:807"], far_leg_tint, "collage")
    parts["0:815"] = extract_feathered_chest_ruff(parts["0:804"], nuomi_info["0:815"][0], "collage")
    parts["__shadow_0:250"] = shadow_arr

    acc_cell = sheet_img.crop((int(round(3 * cw)), int(round(2 * ch)), sw, sh))
    keyed_acc = chroma_key_universal(acc_cell, "collage", keep_all_components=True)
    keyed_acc = remove_tiny_specks(keyed_acc, min_pixels=18)
    nw, nh = ACCESSORY_NECK_SIZE
    hw, hh = ACCESSORY_HEAD_SIZE

    if dual_accessories:
        crown_rgba, bow_rgba = split_hupo_dual_accessories(keyed_acc)
        parts[ACCESSORY_HEAD_ID], _ = fit_rgba_into_target_bbox(
            crown_rgba, ACCESSORY_HEAD_SIZE, (4, 2, hw - 4, hh - 2), "collage", anchor="bottom"
        )
        parts[ACCESSORY_NECK_ID], _ = fit_rgba_into_target_bbox(
            bow_rgba, ACCESSORY_NECK_SIZE, (6, 2, nw - 6, nh - 2), "collage", anchor="top"
        )
    else:
        parts[ACCESSORY_HEAD_ID] = np.zeros((hh, hw, 4), dtype=np.uint8)
        parts[ACCESSORY_NECK_ID], _ = fit_rgba_into_target_bbox(
            keyed_acc, ACCESSORY_NECK_SIZE, (2, 2, nw - 2, nh - 2), "collage", anchor="top"
        )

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
        (ACCESSORY_HEAD_ID, "head_acc"),
        ("0:812", "sleep"),
    ]
    cw, ch = 112, 112
    sheet = Image.new("RGBA", (125 + cw * len(keys), 26 + ch * len(rows)), (208, 224, 206, 255))
    draw = ImageDraw.Draw(sheet)
    for ci, (_, label) in enumerate(keys):
        draw.text((125 + ci * cw + 10, 6), label, fill=(38, 42, 38, 255))
    for ri, (code, parts) in enumerate(rows):
        y0 = 26 + ri * ch
        draw.text((8, y0 + 46), code, fill=(32, 32, 32, 255))
        for ci, (aid, _) in enumerate(keys):
            im = Image.fromarray(parts[aid], mode="RGBA")
            im.thumbnail((cw - 8, ch - 8), Image.Resampling.NEAREST if "pixel" in code else Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (125 + ci * cw + (cw - im.width) // 2, y0 + (ch - im.height) // 2))
    DEBUG_PARTS_OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(DEBUG_PARTS_OUT, "PNG")
    print(f"Saved V6 compiled parts debug strip: {DEBUG_PARTS_OUT}")


def main() -> None:
    collage_rig = json.loads(COLLAGE_RIG_JSON.read_text(encoding="utf-8"))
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

    yunduo_sheet = resolve_latest_sheet("collage_yunduo_v6_sheet_4x3*.jpg")
    hupo_sheet = resolve_latest_sheet("collage_hupo_v6_sheet_4x3*.jpg")
    youtiao_sheet = resolve_latest_sheet("pixel_youtiao_v6_sheet_4x3*.jpg")
    zhishi_sheet = resolve_latest_sheet("pixel_zhishi_v6_sheet_4x3*.jpg")

    p_zhituan = compile_collage_cat_v6(
        "collage_zhituan",
        ZHITUAN_V4_SHEET,
        far_leg_tint=(0.905, 0.865, 0.805),
        rig_data=collage_rig,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
        soften_hind_top=True,
        dual_accessories=False,
    )
    p_yunduo = compile_collage_cat_v6(
        "collage_yunduo",
        yunduo_sheet,
        far_leg_tint=(0.900, 0.895, 0.885),
        rig_data=collage_rig,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
        soften_hind_top=False,
        dual_accessories=False,
    )
    p_hupo = compile_collage_cat_v6(
        "collage_hupo",
        hupo_sheet,
        far_leg_tint=(0.915, 0.880, 0.815),
        rig_data=collage_rig,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
        soften_hind_top=False,
        dual_accessories=True,
    )
    p_youtiao = compile_pixel_cat(
        "pixel_youtiao",
        youtiao_sheet,
        YOUTIAO_PALETTE,
        dark_lum_thresh=68.0,
        body_fill=(244, 198, 135, 255),
        leg_contour=(200, 118, 52, 255),
        far_leg_tint=(0.885, 0.845, 0.790),
        has_neck_acc=False,
        dark_coat=False,
        rig_data=pixel_rig,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
    )
    p_zhishi = compile_pixel_cat(
        "pixel_zhishi",
        zhishi_sheet,
        ZHISHI_PALETTE,
        dark_lum_thresh=42.0,
        body_fill=(255, 247, 226, 255),
        leg_contour=(218, 196, 166, 255),
        far_leg_tint=(0.895, 0.865, 0.815),
        has_neck_acc=False,
        dark_coat=False,
        rig_data=pixel_rig,
        nuomi_info=nuomi_info,
        shadow_arr=shadow_arr,
    )
    save_debug_strip(
        [
            ("collage_zhituan", p_zhituan),
            ("collage_yunduo", p_yunduo),
            ("collage_hupo", p_hupo),
            ("pixel_youtiao", p_youtiao),
            ("pixel_zhishi", p_zhishi),
        ]
    )


if __name__ == "__main__":
    main()
