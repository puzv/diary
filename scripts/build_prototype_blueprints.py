"""Emit plump `1.12:1` round-head rig JSONs (`public/nook/rig/pixel-cat-rig.json` and
`public/nook/rig/collage-cat-rig.json`, keeping `study-cat-rig.json` untouched for Nuomi)
AND build 3 neutral flat-grey 12-slot (4x3, 1024x768) mannequin blueprints on `#00FF00`:
  - `collage_mannequin_4x3.png`
  - `pixel_mannequin_4x3.png`
  - `pixel_accessory_mannequin_4x3.png` (with collar + bell silhouette in Row 3 Col 4 for Meiqiu)

Crucial fix over V3: `head_open` & `head_happy` use a bespoke plump `1.12:1` rounded feline
cranial dome (`192x172` inside the 256x256 cell, with subtle lower-cheek fluff ruffs and a
generous rounded forehead above the eyes) instead of Nuomi's flat `1.364:1` oval!
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

import os

REPO = Path(__file__).resolve().parent.parent
NUOMI_ASSETS = REPO / "rive" / "study-cat" / "assets"
RIG_JSON = REPO / "public" / "nook" / "rig" / "study-cat-rig.json"
PIXEL_RIG_JSON = REPO / "public" / "nook" / "rig" / "pixel-cat-rig.json"
COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"
OUT_DIR = Path(os.environ.get("CAT_ASSETS_DIR", str(REPO / "tmp" / "cat-assets"))) / "scratch" / "cat_factory" / "mannequins"

CELL = 256
SIL_RGB = (202, 198, 192)
GUIDE_RGB = (154, 148, 140)
BORDER_RGB = (174, 169, 162)

SLOTS_11 = [
    (0, 0, "head_open", "head_open.webp"),
    (1, 0, "head_happy", "head_happy.webp"),
    (2, 0, "ear_L", "ear_L.webp"),
    (3, 0, "ear_R", "ear_R.webp"),
    (0, 1, "torso", "torso.webp"),
    (1, 1, "leg_fl", "leg_fl.webp"),
    (2, 1, "leg_bl", "leg_bl.webp"),
    (3, 1, "tail", "tail.webp"),
    (0, 2, "sit_torso_b", "sit_torso_b.webp"),
    (1, 2, "sit_tail_b", "sit_tail_b.webp"),
    (2, 2, "pose_sleep", "pose_sleep.webp"),
]


def emit_round_head_rig_jsons() -> None:
    """Emit `pixel-cat-rig.json` and `collage-cat-rig.json` with a plump `1.12:1` rounded
    head quad (`scale=0.73, localY=-30.4` -> chin stays pinned at `+11.94`, cranial dome rises
    `+18%` taller!) and correspondingly raised ear mounts."""
    base_rig = json.loads(RIG_JSON.read_text(encoding="utf-8"))

    # 1. `pixel-cat-rig.json` (used by pixel cats, keeping cozy cat ear proportions on round crown)
    pix_rig = copy.deepcopy(base_rig)
    pix_nodes = {
        "0:121": (-19.5, -49.0),  # EarL_Rig
        "0:220": (-19.5, -49.0),  # EarLVisual
        "0:122": (21.0, -56.5),   # EarR_Rig
        "0:221": (21.0, -56.5),   # EarRVisual
    }
    for n in pix_rig["nodes"]:
        if n["id"] in pix_nodes:
            n["x"], n["y"] = pix_nodes[n["id"]]
    for d in pix_rig["drawables"]:
        name = d["name"]
        if name in ("HeadOpenImg", "HeadHappyImg"):
            d["localX"] = 9.0
            d["localY"] = -30.4
            d["scaleX"] = 0.73
            d["scaleY"] = 0.73
        elif name == "EarLImg":
            d["localX"] = -0.5
            d["localY"] = -5.5
            d["scaleX"] = 0.66
            d["scaleY"] = 0.68
        elif name == "EarRImg":
            d["localX"] = 0.5
            d["localY"] = -7.5
            d["scaleX"] = 0.66
            d["scaleY"] = 0.68
        elif name == "NeckAccessoryImg":
            d["localX"] = 5.0
            d["localY"] = 13.5
            d["scaleX"] = 0.70
            d["scaleY"] = 0.70

    PIXEL_RIG_JSON.write_text(json.dumps(pix_rig, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {PIXEL_RIG_JSON.relative_to(REPO)} ({PIXEL_RIG_JSON.stat().st_size / 1024:.1f} KB)")

    # 2. `collage-cat-rig.json` (same plump 1.12:1 round crown + pointed origami ear proportions)
    col_rig = copy.deepcopy(base_rig)
    col_nodes = {
        "0:121": (-19.0, -49.5),  # EarL_Rig
        "0:220": (-19.0, -49.5),  # EarLVisual
        "0:122": (21.5, -56.0),   # EarR_Rig
        "0:221": (21.5, -56.0),   # EarRVisual
    }
    for n in col_rig["nodes"]:
        if n["id"] in col_nodes:
            n["x"], n["y"] = col_nodes[n["id"]]
    for d in col_rig["drawables"]:
        name = d["name"]
        if name in ("HeadOpenImg", "HeadHappyImg"):
            d["localX"] = 9.0
            d["localY"] = -30.4
            d["scaleX"] = 0.73
            d["scaleY"] = 0.73
        elif name == "EarLImg":
            d["localX"] = -0.5
            d["localY"] = -8.5
            d["scaleX"] = 0.68
            d["scaleY"] = 0.76
        elif name == "EarRImg":
            d["localX"] = 0.8
            d["localY"] = -9.5
            d["scaleX"] = 0.66
            d["scaleY"] = 0.75
        elif name == "NeckAccessoryImg":
            d["localX"] = 5.5
            d["localY"] = 13.5
            d["scaleX"] = 0.74
            d["scaleY"] = 0.74
        elif name == "HeadAccessoryImg":
            d["localX"] = 4.5
            d["localY"] = -66.0
            d["scaleX"] = 0.72
            d["scaleY"] = 0.72

    COLLAGE_RIG_JSON.write_text(json.dumps(col_rig, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {COLLAGE_RIG_JSON.relative_to(REPO)} ({COLLAGE_RIG_JSON.stat().st_size / 1024:.1f} KB)")


def draw_plump_round_head_mannequin(happy: bool) -> Image.Image:
    """Draw a genuinely plump `1.12:1` (`192x172`) rounded cat-head silhouette with a full
    arched cranial dome on top and subtle fluffy lower-cheek contours — NEVER a flat pancake!"""
    w, h = 192, 172
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Main spherical cranial dome centered slightly high (`cy=84, rx=84, ry=80`)
    dome = ((xx - 94.0) / 84.0) ** 2 + ((yy - 86.0) / 80.0) ** 2 <= 1.0
    # Lower fluffy cheek ruffs (`腮毛`) widening gently below the eye line (`y=112`)
    cheek_l = ((xx - 44.0) / 40.0) ** 2 + ((yy - 114.0) / 36.0) ** 2 <= 1.0
    cheek_r = ((xx - 150.0) / 38.0) ** 2 + ((yy - 114.0) / 34.0) ** 2 <= 1.0
    # Soft rounded chin bottom (`y <= 168`)
    chin = ((xx - 102.0) / 68.0) ** 2 + ((yy - 126.0) / 42.0) ** 2 <= 1.0

    fg = dome | cheek_l | cheek_r | chin
    fg = ndimage.binary_closing(fg, iterations=4)
    fg = ndimage.binary_fill_holes(fg)
    smooth = ndimage.gaussian_filter(fg.astype(np.float32), sigma=2.2)
    fg = smooth >= 0.48
    inner = ndimage.binary_erosion(fg, iterations=2)
    rim = fg & ~inner

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[fg, :3] = SIL_RGB
    rgba[rim, :3] = BORDER_RGB
    rgba[fg, 3] = 255
    im = Image.fromarray(rgba, mode="RGBA")

    # Minimal 3/4 right-facing landmark eye & nose guides positioned at y=0.58h so the
    # rounded forehead dome above the eyes stays generously tall and plump!
    draw = ImageDraw.Draw(im)
    ex1, ex2 = int(w * 0.48), int(w * 0.77)
    ey = int(h * 0.58)
    nx, ny = int(w * 0.65), int(h * 0.68)
    r = 8
    if happy:
        draw.arc([ex1 - 13, ey - 8, ex1 + 13, ey + 14], 200, 340, fill=GUIDE_RGB, width=3)
        draw.arc([ex2 - 13, ey - 8, ex2 + 13, ey + 14], 200, 340, fill=GUIDE_RGB, width=3)
    else:
        draw.ellipse([ex1 - r, ey - r, ex1 + r, ey + r], outline=GUIDE_RGB, width=2)
        draw.ellipse([ex2 - r, ey - r, ex2 + r, ey + r], outline=GUIDE_RGB, width=2)
    draw.polygon([(nx - 5, ny - 2), (nx + 5, ny - 2), (nx, ny + 5)], fill=GUIDE_RGB)
    return im


def mask_to_flat_silhouette(img_path: Path, max_dim: int = 204) -> Image.Image:
    arr = np.asarray(Image.open(img_path).convert("RGBA"), dtype=np.uint8)
    ys, xs = np.where(arr[..., 3] > 28)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop_a = arr[y0:y1, x0:x1, 3]
    h, w = crop_a.shape
    scale = min(max_dim / max(1, w), max_dim / max(1, h))
    nw = max(4, int(round(w * scale)))
    nh = max(4, int(round(h * scale)))
    resized_a = np.asarray(Image.fromarray(crop_a, mode="L").resize((nw, nh), Image.Resampling.LANCZOS))
    solid = ndimage.binary_fill_holes(resized_a >= 115)
    fg = ndimage.gaussian_filter(solid.astype(np.float32), sigma=0.7) >= 0.48
    rim = fg & ~ndimage.binary_erosion(fg, iterations=2)
    rgba = np.zeros((nh, nw, 4), dtype=np.uint8)
    rgba[fg, :3] = SIL_RGB
    rgba[rim, :3] = BORDER_RGB
    rgba[fg, 3] = 255
    return Image.fromarray(rgba, mode="RGBA")


def draw_pointed_ear_mannequin(is_right: bool) -> Image.Image:
    im = Image.new("RGBA", (176, 196), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    if not is_right:
        pts = [(26, 178), (34, 18), (156, 128), (112, 166)]
        crease = [(36, 26), (86, 152)]
    else:
        pts = [(18, 146), (138, 16), (154, 176), (76, 174)]
        crease = [(134, 24), (108, 162)]
    draw.polygon(pts, fill=SIL_RGB + (255,), outline=BORDER_RGB + (255,), width=2)
    draw.line(crease, fill=GUIDE_RGB + (255,), width=2)
    return im


def draw_collar_stamp_mannequin() -> Image.Image:
    im = Image.new("RGBA", (200, 176), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    draw.polygon([(18, 36), (182, 34), (176, 68), (24, 70)], fill=SIL_RGB + (255,), outline=BORDER_RGB + (255,), width=2)
    draw.rectangle([92, 64, 156, 138], fill=SIL_RGB + (255,), outline=BORDER_RGB + (255,), width=2)
    return im


def draw_collar_bell_mannequin() -> Image.Image:
    """Curved collar strap + hanging round bell silhouette for `pixel_meiqiu` slot (3, 2)."""
    im = Image.new("RGBA", (200, 148), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    draw.polygon([(18, 34), (182, 32), (176, 64), (24, 66)], fill=SIL_RGB + (255,), outline=BORDER_RGB + (255,), width=2)
    draw.ellipse([96, 56, 146, 106], fill=SIL_RGB + (255,), outline=BORDER_RGB + (255,), width=2)
    return im


def build_mannequin(kind: str) -> Path:
    bg = Image.new("RGBA", (CELL * 4, CELL * 3), (0, 255, 0, 255))

    for col, row, key, fname in SLOTS_11:
        if key == "head_open":
            sil = draw_plump_round_head_mannequin(happy=False)
        elif key == "head_happy":
            sil = draw_plump_round_head_mannequin(happy=True)
        elif kind == "collage" and key == "ear_L":
            sil = draw_pointed_ear_mannequin(is_right=False)
        elif kind == "collage" and key == "ear_R":
            sil = draw_pointed_ear_mannequin(is_right=True)
        else:
            max_d = 212 if key == "pose_sleep" else 204
            sil = mask_to_flat_silhouette(NUOMI_ASSETS / fname, max_dim=max_d)

        px = col * CELL + (CELL - sil.width) // 2
        py = row * CELL + (CELL - sil.height) // 2
        bg.alpha_composite(sil, (px, py))

    if kind == "collage":
        acc = draw_collar_stamp_mannequin()
        bg.alpha_composite(acc, (3 * CELL + (CELL - acc.width) // 2, 2 * CELL + (CELL - acc.height) // 2))
    elif kind == "pixel_accessory":
        acc = draw_collar_bell_mannequin()
        bg.alpha_composite(acc, (3 * CELL + (CELL - acc.width) // 2, 2 * CELL + (CELL - acc.height) // 2))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{kind}_mannequin_4x3.png"
    bg.convert("RGB").save(out_path, "PNG")
    print(f"Saved plump round-head mannequin blueprint: {out_path} ({bg.size})")
    return out_path


def main() -> None:
    emit_round_head_rig_jsons()
    build_mannequin("collage")
    build_mannequin("pixel")
    build_mannequin("pixel_accessory")


if __name__ == "__main__":
    main()
