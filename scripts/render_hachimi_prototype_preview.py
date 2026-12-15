"""Render `prototype_v4_hachimi_preview.png`:
Simulates the EXACT `/hachimi` Study Nook GPU compositing pipeline (including `.standeeAnchor`
`will-change: transform; scale(1.95)` BILINEAR GPU layer scaling!) on top of the real Study
Nook wood floor, kilim rug, armchair, side table, and cat cushion for ALL 3 V4 round-head
prototypes:
  1. `pixel_mantou` (`112x109` logical FBO -> `672x656` 6x hard-edge supersampled!)
  2. `pixel_meiqiu` (`112x109` logical FBO -> `672x656` 6x hard-edge supersampled!)
  3. `collage_zhituan` (`672x656` 4x HiDPI + delicate `1.12px` die-cut sticker border!)
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from compile_all_cat_atlases import ATLASES_DIR, BRAIN_DIR, CATS_DIR, REPO, eval_track_json

PIXEL_RIG_JSON = REPO / "public" / "nook" / "rig" / "pixel-cat-rig.json"
COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"
ITEMS_DIR = REPO / "public" / "nook" / "items"
PREVIEW_V4_OUT = BRAIN_DIR / "prototype_v4_hachimi_preview.png"


def _rasterize_mesh_into_canvas(
    canvas: np.ndarray,
    atlas_f: np.ndarray,
    pts_stage: np.ndarray,
    uvs: np.ndarray,
    tris: list[tuple[int, int, int]],
    op: float,
    pixelated: bool,
) -> None:
    out_h, out_w = canvas.shape[:2]
    ah, aw = atlas_f.shape[:2]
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


def rasterize_rig_exact(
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
    flip_x: float = 1.0,
    look_x: float = 0.0,
    look_y: float = 0.0,
) -> np.ndarray:
    atlas_f = atlas_arr.astype(np.float32)
    art_w = float(rig_data["artboard"]["width"])
    art_h = float(rig_data["artboard"]["height"])
    pivot_x, pivot_y = 168.0, 256.0
    sx_canvas = out_w / art_w
    sy_canvas = out_h / art_h
    canvas = np.zeros((out_h, out_w, 4), dtype=np.float32)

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
    pixelated = style == "pixel"

    head_snap_delta: np.ndarray | None = None
    if pixelated and "0:200" in world:
        raw_h = world["0:200"]
        det = float(raw_h[0, 0] * raw_h[1, 1] - raw_h[0, 1] * raw_h[1, 0])
        if abs(det) > 1e-6:
            rot = math.atan2(raw_h[1, 0], raw_h[0, 0])
            abs_rot = abs(rot)
            snapped_rot = 0.0 if abs_rot < 0.09 else math.copysign(abs_rot - 0.09, rot)
            sx_l = math.hypot(raw_h[0, 0], raw_h[1, 0]) or 1.0
            sy_l = math.hypot(raw_h[0, 1], raw_h[1, 1]) or 1.0
            cr, sr = math.cos(snapped_rot), math.sin(snapped_rot)
            snap_h = np.array(
                [
                    [cr * sx_l, -sr * sy_l, round(raw_h[0, 2] * 0.5) * 2.0],
                    [sr * sx_l, cr * sy_l, round(raw_h[1, 2] * 0.5) * 2.0],
                    [0.0, 0.0, 1.0],
                ],
                dtype=np.float64,
            )
            head_snap_delta = snap_h @ np.linalg.inv(raw_h)

    for d in rig_data["drawables"]:
        if d["assetId"] == "__shadow_0:250" and style in ("pixel", "collage"):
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
            pm = world[d["parentNodeId"]].copy()
            if head_snap_delta is not None and d["name"] in (
                "HeadOpenImg",
                "HeadHappyImg",
                "EarLImg",
                "EarRImg",
                "NeckAccessoryImg",
                "HeadAccessoryImg",
            ):
                pm = head_snap_delta @ pm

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

        pts_stage = np.empty_like(pts)
        pts_stage[:, 0] = ((pts[:, 0] - pivot_x) * stage_scale * flip_x + pivot_x) * sx_canvas
        pts_stage[:, 1] = ((pts[:, 1] - pivot_y) * stage_scale + pivot_y) * sy_canvas
        _rasterize_mesh_into_canvas(canvas, atlas_f, pts_stage, uvs, tris, op, pixelated)

    return canvas


def collage_postpass_thin(pass1: np.ndarray, px_per_css: float) -> Image.Image:
    h, w = pass1.shape[:2]
    a = pass1[..., 3]
    r_px = 0.90 * px_per_css
    dist_out = ndimage.distance_transform_edt(a < 0.50)
    sticker_a = np.clip((r_px + 0.45 - dist_out) / 0.95, 0.0, 1.0)
    sticker_a = np.maximum(a, sticker_a)

    paper = np.array([251.0, 247.0, 239.0], dtype=np.float32)
    fg_rgb = pass1[..., :3] * a[..., None] + paper[None, None, :] * (1.0 - a[..., None])
    fg_a = sticker_a

    dx = max(1, int(round(0.75 * px_per_css)))
    dy = max(1, int(round(1.30 * px_per_css)))
    shifted = np.zeros_like(sticker_a)
    shifted[dy:, dx:] = sticker_a[: h - dy, : w - dx]
    shadow_a = ndimage.gaussian_filter(shifted, sigma=0.65 * px_per_css) * 0.24
    shadow_rgb = np.array([40.0, 30.0, 20.0], dtype=np.float32)

    out_a = fg_a + shadow_a * (1.0 - fg_a)
    safe_a = np.maximum(out_a, 1e-6)
    out_rgb = (fg_rgb * fg_a[..., None] + shadow_rgb[None, None, :] * (shadow_a * (1.0 - fg_a))[..., None]) / safe_a[..., None]
    rgba_u8 = np.zeros((h, w, 4), dtype=np.uint8)
    rgba_u8[..., :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    rgba_u8[..., 3] = np.clip(np.round(out_a * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba_u8, mode="RGBA")


def pixel_postpass_112_to_672(pass1: np.ndarray, outline_rgb: tuple[int, int, int]) -> Image.Image:
    h, w = pass1.shape[:2]  # 109, 112
    solid = pass1[..., 3] > 0.5
    out = np.zeros_like(pass1)
    out[solid] = pass1[solid]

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

    yy, xx = np.mgrid[0:h, 0:w]
    sh_bar = (
        (out[..., 3] < 0.5)
        & (
            ((yy == 85) & (np.abs(xx - 55.5) <= 11.5))
            | ((yy == 86) & (np.abs(xx - 55.5) <= 8.5))
        )
    )
    out[sh_bar, :3] = np.array([46.0, 36.0, 28.0], dtype=np.float32)
    out[sh_bar, 3] = 0.22

    rgba_u8 = np.zeros((h, w, 4), dtype=np.uint8)
    rgba_u8[..., :3] = np.clip(np.round(out[..., :3]), 0, 255).astype(np.uint8)
    rgba_u8[..., 3] = np.clip(np.round(out[..., 3] * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba_u8, mode="RGBA").resize((672, 656), Image.Resampling.NEAREST)


def make_wood_floor_bg(w: int, h: int, with_rug: bool = False, with_cushion: bool = False) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = yy / max(1.0, h)
    r = 218.0 - 16.0 * t + 4.0 * np.sin(yy * 0.14)
    g = 178.0 - 20.0 * t + 3.0 * np.sin(yy * 0.14)
    b = 128.0 - 20.0 * t + 2.0 * np.sin(yy * 0.14)
    plank = (np.abs((yy % 38.0) - 0.5) < 1.0).astype(np.float32)
    r -= plank * 10.0
    g -= plank * 9.0
    b -= plank * 8.0
    bg = np.stack([np.clip(r, 0, 255), np.clip(g, 0, 255), np.clip(b, 0, 255), np.full((h, w), 255.0)], axis=-1).astype(np.uint8)
    im = Image.fromarray(bg, mode="RGBA")
    if with_rug and (ITEMS_DIR / "rug_kilim.webp").exists():
        rug = Image.open(ITEMS_DIR / "rug_kilim.webp").convert("RGBA")
        rw = int(w * 1.15)
        rug = rug.resize((rw, int(rug.height * (rw / rug.width))), Image.Resampling.LANCZOS)
        im.alpha_composite(rug, (-int(w * 0.35), int(h * 0.42)))
    if with_cushion and (ITEMS_DIR / "cat_cushion.webp").exists():
        cush = Image.open(ITEMS_DIR / "cat_cushion.webp").convert("RGBA")
        cw = int(w * 0.80)
        cush = cush.resize((cw, int(cush.height * (cw / cush.width))), Image.Resampling.LANCZOS)
        im.alpha_composite(cush, ((w - cw) // 2, int(h * 0.52)))
    return im


def render_with_hachimi_gpu_scale(
    rig_data: dict,
    atlas_arr: np.ndarray,
    style: str,
    stage_scale: float,
    anim_name: str,
    frame: float,
    gpu_scale: float = 1.95,
    pet_frame: float | None = None,
    happy: bool = False,
    flip_x: float = 1.0,
    outline_rgb: tuple[int, int, int] = (43, 32, 26),
) -> Image.Image:
    if style == "pixel":
        p1 = rasterize_rig_exact(
            rig_data, atlas_arr, anim_name, frame, "pixel", stage_scale, 112, 109, pet_frame=pet_frame, happy=happy, flip_x=flip_x
        )
        canvas_672 = pixel_postpass_112_to_672(p1, outline_rgb)
    else:
        p1 = rasterize_rig_exact(
            rig_data, atlas_arr, anim_name, frame, "collage", stage_scale, 672, 656, pet_frame=pet_frame, happy=happy, flip_x=flip_x
        )
        canvas_672 = collage_postpass_thin(p1, px_per_css=4.0)
    out_w = int(round(168 * gpu_scale))
    out_h = int(round(164 * gpu_scale))
    # Simulate Chromium `.standeeAnchor` `will-change: transform; scale(gpu_scale)` BILINEAR GPU compositing!
    return canvas_672.resize((out_w, out_h), Image.Resampling.BILINEAR)


def build_hero_in_room(
    pix_rig: dict,
    col_rig: dict,
    mantou_atl: np.ndarray,
    meiqiu_atl: np.ndarray,
    zhituan_atl: np.ndarray,
) -> Image.Image:
    W, H = 540, 380
    scene = make_wood_floor_bg(W, H)
    draw = ImageDraw.Draw(scene)
    draw.rectangle([0, 0, W, 112], fill=(208, 220, 194, 255))
    draw.rectangle([0, 106, W, 120], fill=(238, 232, 218, 255))
    draw.line([(0, 120), (W, 120)], fill=(182, 162, 134, 255), width=2)

    if (ITEMS_DIR / "side_table.webp").exists():
        scene.alpha_composite(
            Image.open(ITEMS_DIR / "side_table.webp").convert("RGBA").resize((132, 112), Image.Resampling.LANCZOS),
            (12, 56),
        )
    if (ITEMS_DIR / "armchair.webp").exists():
        scene.alpha_composite(
            Image.open(ITEMS_DIR / "armchair.webp").convert("RGBA").resize((172, 148), Image.Resampling.LANCZOS),
            (178, 20),
        )
    if (ITEMS_DIR / "rug_kilim.webp").exists():
        scene.alpha_composite(
            Image.open(ITEMS_DIR / "rug_kilim.webp").convert("RGBA").resize((320, 210), Image.Resampling.LANCZOS),
            (-110, 198),
        )
    if (ITEMS_DIR / "cat_cushion.webp").exists():
        scene.alpha_composite(
            Image.open(ITEMS_DIR / "cat_cushion.webp").convert("RGBA").resize((156, 98), Image.Resampling.LANCZOS),
            (220, 178),
        )

    mantou_im = render_with_hachimi_gpu_scale(
        pix_rig, mantou_atl, "pixel", 0.74, "Walk", 18.0, gpu_scale=1.95, flip_x=1.0, outline_rgb=(43, 32, 26)
    )
    meiqiu_im = render_with_hachimi_gpu_scale(
        pix_rig, meiqiu_atl, "pixel", 0.74, "Sit", 20.0, gpu_scale=1.95, flip_x=1.0, outline_rgb=(17, 16, 23)
    )
    zhituan_im = render_with_hachimi_gpu_scale(
        col_rig, zhituan_atl, "collage", 0.72, "Sit", 20.0, gpu_scale=1.95, flip_x=1.0
    )

    scene.alpha_composite(mantou_im, (-8, -16))
    scene.alpha_composite(meiqiu_im, (132, 42))
    scene.alpha_composite(zhituan_im, (278, 62))
    return scene.convert("RGB")


def main() -> None:
    pix_rig = json.loads(PIXEL_RIG_JSON.read_text(encoding="utf-8"))
    col_rig = json.loads(COLLAGE_RIG_JSON.read_text(encoding="utf-8"))
    mantou_atl = np.asarray(Image.open(ATLASES_DIR / "pixel_mantou.webp").convert("RGBA"), dtype=np.uint8)
    meiqiu_atl = np.asarray(Image.open(ATLASES_DIR / "pixel_meiqiu.webp").convert("RGBA"), dtype=np.uint8)
    zhituan_atl = np.asarray(Image.open(ATLASES_DIR / "collage_zhituan.webp").convert("RGBA"), dtype=np.uint8)

    tile_w, tile_h = 220, 220
    label_w = 165
    header_h = 34
    grid_w = label_w + tile_w * 4
    grid_h = header_h + tile_h * 3
    hero_h = 420

    out = Image.new("RGB", (grid_w, grid_h + hero_h), (245, 238, 224))
    draw = ImageDraw.Draw(out)

    cols = ["Walk (GPU-Zoom 1.95x)", "Sit (GPU-Zoom 1.95x)", "Sit + Pet Happy", "Sleep (On Cushion)"]
    for ci, t in enumerate(cols):
        draw.text((label_w + ci * tile_w + 34, 10), t, fill=(65, 48, 34))

    rows = [
        ("pixel_mantou\n(Round 1.12:1\n6x Supersampled)", pix_rig, mantou_atl, "pixel", 0.74, (43, 32, 26)),
        ("pixel_meiqiu\n(Round 1.12:1\nBinder Benchmark)", pix_rig, meiqiu_atl, "pixel", 0.74, (17, 16, 23)),
        ("collage_zhituan\n(V10 60fps Skeletal\n4x HiDPI Thin Edge)", col_rig, zhituan_atl, "collage", 0.72, (43, 32, 26)),
    ]
    poses = [
        ("Walk", 18.0, None, False, True, False),
        ("Sit", 20.0, None, False, False, False),
        ("Sit", 20.0, 26.0, True, False, False),
        ("Sleep", 45.0, None, False, False, True),
    ]

    for ri, (label, rig_d, atl, style, sc, out_rgb) in enumerate(rows):
        y0 = header_h + ri * tile_h
        draw.line([(0, y0), (grid_w, y0)], fill=(220, 210, 194), width=1)
        draw.text((12, y0 + 78), label, fill=(58, 42, 30))
        for ci, (aname, fr, pfr, hap, use_rug, use_cush) in enumerate(poses):
            bg = make_wood_floor_bg(tile_w, tile_h, with_rug=use_rug, with_cushion=use_cush)
            standee = render_with_hachimi_gpu_scale(
                rig_d, atl, style, sc, aname, fr, gpu_scale=1.95, pet_frame=pfr, happy=hap, outline_rgb=out_rgb
            )
            cx = (standee.width - tile_w) // 2
            cy = int(round(128 * 1.95)) - 182
            cropped = standee.crop((cx, cy, cx + tile_w, cy + tile_h))
            bg.alpha_composite(cropped, (0, 0))
            out.paste(bg.convert("RGB"), (label_w + ci * tile_w, y0))

    y_bot = grid_h + 12
    draw.line([(0, grid_h), (grid_w, grid_h)], fill=(205, 194, 178), width=2)
    draw.text((20, y_bot), "ALL 3 V4 Prototypes in /hachimi Study Nook (Simulated Chromium GPU Bilinear Scale 1.95x):", fill=(62, 46, 32))
    hero = build_hero_in_room(pix_rig, col_rig, mantou_atl, meiqiu_atl, zhituan_atl)
    out.paste(hero, (20, y_bot + 24))

    rx = 584
    draw.text((rx, y_bot), "Binder Card Benchmarks (Style & Round-Head Target):", fill=(62, 46, 32))
    refs = [
        ("pixel_meiqiu/card.webp", CATS_DIR / "pixel_meiqiu" / "card.webp", True),
        ("collage_zhituan/card.webp", CATS_DIR / "collage_zhituan" / "card.webp", False),
    ]
    for idx, (rlabel, rpath, is_p) in enumerate(refs):
        bx = rx + idx * 225
        by = y_bot + 30
        card = Image.new("RGBA", (212, 350), (36, 48, 62, 255) if is_p else (250, 246, 239, 255))
        im = Image.open(rpath).convert("RGBA")
        s = min(186 / im.width, 280 / im.height)
        im = im.resize((int(round(im.width * s)), int(round(im.height * s))), Image.Resampling.NEAREST if is_p else Image.Resampling.LANCZOS)
        card.alpha_composite(im, ((212 - im.width) // 2, 24 + (280 - im.height) // 2))
        cd = ImageDraw.Draw(card)
        cd.text((14, 322), rlabel, fill=(235, 240, 246, 255) if is_p else (75, 58, 42, 255))
        out.paste(card.convert("RGB"), (bx, by))

    out.save(PREVIEW_V4_OUT, "PNG")
    print(f"Saved V4 GPU-zoom prototype preview: {PREVIEW_V4_OUT}")


if __name__ == "__main__":
    main()
