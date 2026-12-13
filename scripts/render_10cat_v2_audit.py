"""Render the complete 10-cat v2 visual QA audit sheet (`all_10_cats_v2_audit.png`)
comparing Original `sit.webp` & `walk1.webp` directly against the live skinned-rig
`Sit`, `Walk`, `Sit + Pet`, and `Sleep` frames passed through the EXACT Python
equivalent of each cat's WebGL2 style pipeline:
  - `journal`: HiDPI watercolor + `WalkGroundShadow`
  - `collage`: HiDPI `collage-cat-rig.json` + 2-pass `#FBF7EF` die-cut sticker border & craft shadow
  - `pixel`:   Exact 84x82 logical-pixel integer quantizer + 4-neighbor 1px `outlineColor` + 2-row pixel shadow
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from compile_all_cat_atlases import (
    ATLASES_DIR,
    BRAIN_DIR,
    CATS_DIR,
    REPO,
    RIG_JSON,
    eval_track_json,
)

COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"
AUDIT_V2_OUT = BRAIN_DIR / "all_10_cats_v2_audit.png"

CAT_CONFIGS: list[tuple[str, str, str, float, tuple[int, int, int] | None]] = [
    ("journal_nuomi", "journal", "study-cat-rig.json", 0.72, None),
    ("journal_mianmian", "journal", "study-cat-rig.json", 0.72, None),
    ("journal_guihua", "journal", "study-cat-rig.json", 0.72, None),
    ("collage_zhituan", "collage", "collage-cat-rig.json", 0.72, None),
    ("collage_yunduo", "collage", "collage-cat-rig.json", 0.72, None),
    ("collage_hupo", "collage", "collage-cat-rig.json", 0.72, None),
    ("pixel_mantou", "pixel", "study-cat-rig.json", 0.80, (43, 32, 26)),
    ("pixel_youtiao", "pixel", "study-cat-rig.json", 0.80, (43, 29, 18)),
    ("pixel_zhishi", "pixel", "study-cat-rig.json", 0.80, (35, 31, 29)),
    ("pixel_meiqiu", "pixel", "study-cat-rig.json", 0.80, (17, 16, 23)),
]


def rasterize_rig_rgba(
    rig_data: dict,
    atlas_arr: np.ndarray,
    anim_name: str,
    frame: float,
    style: str,
    stage_scale: float,
    out_w: int,
    out_h: int,
    pet_frame: float | None = None,
    happy: bool = False,
) -> np.ndarray:
    anims = {a["name"]: a for a in rig_data["animations"]}
    overrides: dict[tuple[str, str], float] = {}
    for tr in anims[anim_name]["tracks"]:
        overrides[(tr["objectId"], tr["property"])] = eval_track_json(tr["keyframes"], frame)
    if pet_frame is not None:
        for tr in anims["PurrNuzzle"]["tracks"]:
            overrides[(tr["objectId"], tr["property"])] = eval_track_json(tr["keyframes"], pet_frame)
    overrides[("0:211", "opacity")] = 0.0 if happy else 1.0
    overrides[("0:212", "opacity")] = 1.0 if happy else 0.0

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

    art_w = float(rig_data["artboard"]["width"])
    art_h = float(rig_data["artboard"]["height"])
    pivot_x, pivot_y = 168.0, 256.0
    sx_canvas = out_w / art_w
    sy_canvas = out_h / art_h

    canvas = np.zeros((out_h, out_w, 4), dtype=np.float32)
    skip_shadow = style in ("pixel", "collage")
    pixelated = style == "pixel"

    for d in rig_data["drawables"]:
        if skip_shadow and d["assetId"] == "__shadow_0:250":
            continue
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

        # Apply exact in-shader stageTransform pivoting around (168, 256)
        pts_stage = np.empty_like(pts)
        pts_stage[:, 0] = ((pts[:, 0] - pivot_x) * stage_scale + pivot_x) * sx_canvas
        pts_stage[:, 1] = ((pts[:, 1] - pivot_y) * stage_scale + pivot_y) * sy_canvas

        for ia, ib, ic in tris:
            p0, p1, p2 = pts_stage[ia], pts_stage[ib], pts_stage[ic]
            area = 0.5 * ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]))
            if abs(area) < 1e-6:
                continue
            x0 = max(0, int(math.floor(min(p0[0], p1[0], p2[0]))))
            x1 = min(out_w - 1, int(math.ceil(max(p0[0], p1[0], p2[0]))))
            y0 = max(0, int(math.floor(min(p0[1], p1[1], p2[1]))))
            y1 = min(out_h - 1, int(math.ceil(max(p0[1], p1[1], p2[1]))))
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
            sy_i, sx_i = ys[inside], xs[inside]

            if pixelated:
                ix = np.clip(np.round(uu).astype(np.int32), 0, aw - 1)
                iy = np.clip(np.round(vv).astype(np.int32), 0, ah - 1)
                samp = atlas_f[iy, ix]
                keep = (samp[:, 3] / 255.0) * op >= 0.5
                if np.any(keep):
                    canvas[sy_i[keep], sx_i[keep], :3] = samp[keep, :3]
                    canvas[sy_i[keep], sx_i[keep], 3] = 1.0
            else:
                ix = np.clip(np.floor(uu).astype(np.int32), 0, aw - 2)
                iy = np.clip(np.floor(vv).astype(np.int32), 0, ah - 2)
                fx = np.clip(uu - ix, 0.0, 1.0)[:, None]
                fy = np.clip(vv - iy, 0.0, 1.0)[:, None]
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
                dst = canvas[sy_i, sx_i]
                out_a = sa + dst[:, 3] * (1.0 - sa)
                safe_a = np.maximum(out_a, 1e-6)
                out_rgb = (samp[:, :3] * sa[:, None] + dst[:, :3] * (dst[:, 3] * (1.0 - sa))[:, None]) / safe_a[:, None]
                canvas[sy_i, sx_i, :3] = out_rgb
                canvas[sy_i, sx_i, 3] = out_a

    return canvas


def apply_pixel_postpass(pass1: np.ndarray, outline_rgb: tuple[int, int, int]) -> np.ndarray:
    """Exact Python replica of `PIXEL_OUTLINE_FRAG_SRC` on 84x82 logical grid."""
    h, w = pass1.shape[:2]
    solid = pass1[..., 3] > 0.5
    out = np.zeros_like(pass1)
    # 1. Interior pixels pass through unchanged
    out[solid] = pass1[solid]
    # 2. Exact 4-neighbor outer 1-logical-pixel outline
    n_up = np.zeros_like(solid)
    n_dn = np.zeros_like(solid)
    n_lt = np.zeros_like(solid)
    n_rt = np.zeros_like(solid)
    n_up[1:, :] = solid[:-1, :]
    n_dn[:-1, :] = solid[1:, :]
    n_lt[:, 1:] = solid[:, :-1]
    n_rt[:, :-1] = solid[:, 1:]
    ring = ~solid & (n_up | n_dn | n_lt | n_rt)
    out[ring, :3] = np.array(outline_rgb, dtype=np.float32)
    out[ring, 3] = 1.0
    # 3. Crisp 2-row flat pixel ground shadow right below paw baseline (`y = 64..65` in 84x82!)
    yy, xx = np.mgrid[0:h, 0:w]
    sh_bar = (
        (out[..., 3] < 0.5)
        & ((yy == 64) | (yy == 65))
        & (np.abs(xx - 41.5) <= np.where(yy == 64, 15.0, 11.0))
    )
    out[sh_bar, :3] = np.array([58.0, 44.0, 32.0], dtype=np.float32)
    out[sh_bar, 3] = 0.22
    return out


def apply_collage_postpass(pass1: np.ndarray, px_per_css: float) -> np.ndarray:
    """Exact Python replica of `COLLAGE_STICKER_FRAG_SRC`:
    16-angle x 2-ring 2.65 CSS px `#FBF7EF` die-cut white border + down-right craft drop shadow."""
    from scipy import ndimage

    h, w = pass1.shape[:2]
    a = pass1[..., 3]
    r_px = 2.65 * px_per_css
    # Distance outside opaque cat silhouette (exact Euclidean dilation matches 16-angle x 2-ring smoothstep)
    dist_out = ndimage.distance_transform_edt(a < 0.45)
    sticker_a = np.clip((r_px + 0.6 - dist_out) / 1.1, 0.0, 1.0)
    sticker_a = np.maximum(a, sticker_a)

    # Sticker body: cat over `#FBF7EF` paper white
    paper = np.array([251.0, 247.0, 239.0], dtype=np.float32)
    fg_rgb = pass1[..., :3] * a[..., None] + paper[None, None, :] * (1.0 - a[..., None])
    fg_a = sticker_a

    # Down-right craft drop shadow shifted (+1.7, +2.7) CSS px
    dx = int(round(1.7 * px_per_css))
    dy = int(round(2.7 * px_per_css))
    shifted_a = np.zeros_like(sticker_a)
    shifted_a[dy:, dx:] = sticker_a[: h - dy, : w - dx]
    shadow_a = ndimage.gaussian_filter(shifted_a, sigma=1.1 * px_per_css) * 0.34
    shadow_rgb = np.array([40.0, 30.0, 20.0], dtype=np.float32)

    out_a = fg_a + shadow_a * (1.0 - fg_a)
    safe_a = np.maximum(out_a, 1e-6)
    out_rgb = (fg_rgb * fg_a[..., None] + shadow_rgb[None, None, :] * (shadow_a * (1.0 - fg_a))[..., None]) / safe_a[..., None]
    out = np.zeros((h, w, 4), dtype=np.float32)
    out[..., :3] = out_rgb
    out[..., 3] = out_a
    return out


def composite_on_cream(rgba_f: np.ndarray) -> Image.Image:
    bg = np.array([245.0, 238.0, 224.0], dtype=np.float32)
    a = rgba_f[..., 3:4]
    rgb = rgba_f[..., :3] * a + bg[None, None, :] * (1.0 - a)
    return Image.fromarray(np.clip(np.round(rgb), 0, 255).astype(np.uint8), mode="RGB")


def render_ref_tile(img_path: Path, tile_w: int, tile_h: int, pixelated: bool) -> Image.Image:
    bg = Image.new("RGBA", (tile_w, tile_h), (245, 238, 224, 255))
    im = Image.open(img_path).convert("RGBA")
    max_w, max_h = int(tile_w * 0.78), int(tile_h * 0.78)
    sc = min(max_w / im.width, max_h / im.height)
    nw, nh = max(1, int(round(im.width * sc))), max(1, int(round(im.height * sc)))
    resamp = Image.Resampling.NEAREST if pixelated else Image.Resampling.LANCZOS
    im = im.resize((nw, nh), resamp)
    bg.alpha_composite(im, ((tile_w - nw) // 2, int(tile_h * 0.84) - nh))
    return bg.convert("RGB")


def main() -> None:
    study_rig = json.loads(RIG_JSON.read_text(encoding="utf-8"))
    collage_rig = json.loads(COLLAGE_RIG_JSON.read_text(encoding="utf-8"))
    rigs = {"study-cat-rig.json": study_rig, "collage-cat-rig.json": collage_rig}

    # Output tile size: 252 x 246 (exact 3x of 84x82 pixel grid, 1.5x of 168x164 CSS box!)
    tile_w, tile_h = 252, 246
    label_w = 175
    header_h = 34
    cols = [
        "ORIG sit.webp",
        "ORIG walk1.webp",
        "LIVE Sit (Rig)",
        "LIVE Walk (Rig)",
        "LIVE Sit + Pet",
        "LIVE Sleep (Rig)",
    ]
    sheet = Image.new("RGB", (label_w + tile_w * len(cols), header_h + tile_h * len(CAT_CONFIGS)), (245, 238, 224))
    draw = ImageDraw.Draw(sheet)
    for ci, title in enumerate(cols):
        draw.text((label_w + ci * tile_w + 58, 10), title, fill=(75, 58, 42))

    poses = [
        ("Sit", 20.0, None, False),
        ("Walk", 18.0, None, False),
        ("Sit", 20.0, 26.0, True),
        ("Sleep", 45.0, None, False),
    ]

    for ri, (code, style, rig_file, st_scale, outline_rgb) in enumerate(CAT_CONFIGS):
        y0 = header_h + ri * tile_h
        draw.line([(0, y0), (sheet.width, y0)], fill=(224, 214, 198), width=1)
        draw.text((14, y0 + 100), f"{code}\n({style})", fill=(62, 46, 32))

        # Col 0 & 1: Original reference static sprites
        sheet.paste(render_ref_tile(CATS_DIR / code / "sit.webp", tile_w, tile_h, style == "pixel"), (label_w, y0))
        sheet.paste(render_ref_tile(CATS_DIR / code / "walk1.webp", tile_w, tile_h, style == "pixel"), (label_w + tile_w, y0))

        # Col 2..5: Live skinned-rig render through exact WebGL2 style pass
        atlas_arr = np.asarray(Image.open(ATLASES_DIR / f"{code}.webp").convert("RGBA"), dtype=np.uint8)
        rig_data = rigs[rig_file]
        for ci, (aname, fr, pfr, hap) in enumerate(poses):
            if style == "pixel":
                p1 = rasterize_rig_rgba(rig_data, atlas_arr, aname, fr, style, st_scale, 84, 82, pet_frame=pfr, happy=hap)
                p2 = apply_pixel_postpass(p1, outline_rgb or (43, 32, 26))
                tile_small = composite_on_cream(p2)
                tile = tile_small.resize((tile_w, tile_h), Image.Resampling.NEAREST)
            elif style == "collage":
                p1 = rasterize_rig_rgba(rig_data, atlas_arr, aname, fr, style, st_scale, tile_w, tile_h, pet_frame=pfr, happy=hap)
                p2 = apply_collage_postpass(p1, px_per_css=tile_w / 168.0)
                tile = composite_on_cream(p2)
            else:
                p1 = rasterize_rig_rgba(rig_data, atlas_arr, aname, fr, style, st_scale, tile_w, tile_h, pet_frame=pfr, happy=hap)
                tile = composite_on_cream(p1)
            sheet.paste(tile, (label_w + (ci + 2) * tile_w, y0))
        print(f"  Rendered v2 audit row: {code} ({style})")

    sheet.save(AUDIT_V2_OUT, "PNG")
    print(f"Saved full 10-cat v2 comparison audit sheet: {AUDIT_V2_OUT}")


if __name__ == "__main__":
    main()
