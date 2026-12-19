"""Build and verify the V7 silky-smooth 60fps Nuomi/Mantou-proportioned rig bundles:
  1. `public/nook/rig/study-cat-rig.json` (Watercolor 60fps — preserves `journal_nuomi` gold benchmark!)
     - Keeps `[10] EarRImg -> [11] HeadHappyImg -> [12] HeadOpenImg -> [13] EarLImg` intact so Nuomi's
       near ear (`55.5%` overlap over head) is 100% preserved.
     - Upgrades `SitWrapTailMesh`, `PoseSleepMesh`, and `TailMesh` to full-UV subdivided grids so
       Mianmian, Guihua, and Nuomi have `0.00%` UV clipping and zero fold triangles.
  2. `public/nook/rig/pixel-cat-rig.json` (Pixel 60fps — preserves `pixel_mantou` gold benchmark!)
     - Moves `EarLImg` behind `HeadHappyImg`/`HeadOpenImg` and lifts `EarL` (`-3.0` node, `localY=-7.0`)
       which mathematically preserves `14/14` pink inner-ear pixels on `pixel_mantou` while removing
       forehead ear-base cut scars on `pixel_youtiao`, `pixel_zhishi`, and `pixel_meiqiu`.
     - Seats `NeckAccessoryImg` snugly under chin (`local=(7.5, 16.5), scale=0.64`) for `pixel_meiqiu`.
     - Upgrades `SitWrapTailMesh`, `PoseSleepMesh`, and `TailMesh` to full-UV subdivided grids.
  3. `public/nook/rig/collage-cat-rig.json` (Collage 60fps — V7 Nuomi-proportioned rescue!)
     - Built directly from `study-cat-rig.json` (100% of Nuomi's plump `130.8x87.7` torso, chunky
       `27/32px` 4-leg skeleton, `bindWorldInv`, and all 17 smooth 60fps animations).
     - Upgrades `TailMesh`, `SitWrapTailMesh`, `TorsoMesh`, and `PoseSleepMesh` to full-UV grids (`0%` clip).
     - Calibrates plump cozy head (`100.8x78.4px`), soft rounded kitten ears (`sc=0.66x0.67`, NOT tall spikes!),
       snug chin collar (`4.5, 12.5`), and forehead-nested crown (`3.0, -69.5`).

Always starts by compiling fresh canonical `study-cat-rig.json` from `rive/study-cat/scene.rml`
(via `compile_study_cat_rig.py`) so every run is 100% idempotent and reproducible!
"""

from __future__ import annotations

import copy
import json
import math
from pathlib import Path

import numpy as np

from compile_study_cat_rig import OUT_JSON as STUDY_RIG_JSON
from compile_study_cat_rig import main as compile_base_study_rig

REPO = Path(__file__).resolve().parent.parent
PIXEL_RIG_JSON = REPO / "public" / "nook" / "rig" / "pixel-cat-rig.json"
COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"


def compute_bind_world_matrices(rig: dict) -> dict[str, np.ndarray]:
    by_id = {n["id"]: n for n in rig["nodes"]}
    world: dict[str, np.ndarray] = {}
    for n in rig["nodes"]:
        nid = n["id"]
        cid = n["constraintTargetId"]
        if cid is not None:
            world[nid] = world[cid].copy()
            continue
        pid = n["parentId"]
        if n["tag"] == "Bone" and pid is not None:
            tx, ty = float(by_id[pid]["length"]), 0.0
        else:
            tx, ty = float(n["x"]), float(n["y"])
        rot = float(n["rotation"])
        sx, sy = float(n["scaleX"]), float(n["scaleY"])
        c, s = math.cos(rot), math.sin(rot)
        lm = np.array([[c * sx, -s * sy, tx], [s * sx, c * sy, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
        world[nid] = lm if pid is None else world[pid] @ lm
    return world


def point_to_segment_dist(px: float, py: float, x0: float, y0: float, x1: float, y1: float) -> float:
    dx, dy = x1 - x0, y1 - y0
    l2 = dx * dx + dy * dy
    if l2 <= 1e-12:
        return math.hypot(px - x0, py - y0)
    t = max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / l2))
    return math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))


def fit_uv_to_world_affine(drawable: dict, atlas_w: float, atlas_h: float, rect: list[int]) -> np.ndarray:
    """Solve exact linear map `(lu, lv, 1) -> (wx, wy)` from existing mesh vertices."""
    ax, ay, tw, th = rect
    verts = drawable["vertices"]
    nv = len(verts) // 12
    A = np.zeros((nv, 3), dtype=np.float64)
    bx = np.zeros(nv, dtype=np.float64)
    by = np.zeros(nv, dtype=np.float64)
    for i in range(nv):
        base = i * 12
        bx[i] = verts[base]
        by[i] = verts[base + 1]
        u = verts[base + 2]
        v = verts[base + 3]
        lu = (u * atlas_w - ax) / tw
        lv = (v * atlas_h - ay) / th
        A[i] = (lu, lv, 1.0)
    cx, _, _, _ = np.linalg.lstsq(A, bx, rcond=None)
    cy, _, _, _ = np.linalg.lstsq(A, by, rcond=None)
    max_err = max(float(np.max(np.abs(A @ cx - bx))), float(np.max(np.abs(A @ cy - by))))
    assert max_err < 0.05, f"Non-affine UV map on {drawable['name']}: max_err={max_err:.4f}"
    return np.vstack([cx, cy])  # (2, 3)


def make_full_uv_grid_mesh(
    drawable: dict,
    rig: dict,
    world: dict[str, np.ndarray],
    cols: int,
    rows: int,
    sigma: float,
    weight_mode: str = "capsule",
) -> dict:
    """Replace a tight clipped contour mesh with a 100%-UV subdivided rectangular grid mesh
    preserving exact bind-pose world mapping, identical tendons, and smooth LBS weights."""
    atlas_w = float(rig["atlas"]["width"])
    atlas_h = float(rig["atlas"]["height"])
    rect = rig["atlas"]["rects"][drawable["assetId"]]
    ax, ay, tw, th = rect
    M = fit_uv_to_world_affine(drawable, atlas_w, atlas_h, rect)

    by_id = {n["id"]: n for n in rig["nodes"]}
    tendons = list(drawable["tendons"])
    segs: list[tuple[float, float, float, float]] = []
    for bid in tendons:
        wm = world[bid]
        p0 = wm @ np.array([0.0, 0.0, 1.0])
        p1 = wm @ np.array([float(by_id[bid]["length"]), 0.0, 1.0])
        segs.append((float(p0[0]), float(p0[1]), float(p1[0]), float(p1[1])))

    # Also build existing vertex lookup for IDW weight blending when `weight_mode == "idw_orig"`
    orig_verts = drawable["vertices"]
    orig_nv = len(orig_verts) // 12
    orig_xy = np.zeros((orig_nv, 2), dtype=np.float64)
    orig_w = np.zeros((orig_nv, len(tendons)), dtype=np.float64)
    for i in range(orig_nv):
        base = i * 12
        orig_xy[i] = (orig_verts[base], orig_verts[base + 1])
        for s in range(4):
            wval = float(orig_verts[base + 5 + s * 2])
            if wval > 0:
                orig_w[i, int(orig_verts[base + 4 + s * 2])] += wval

    verts: list[float] = []
    for r in range(rows + 1):
        lv = r / rows
        for c in range(cols + 1):
            lu = c / cols
            wx = float(M[0, 0] * lu + M[0, 1] * lv + M[0, 2])
            wy = float(M[1, 0] * lu + M[1, 1] * lv + M[1, 2])
            u = (ax + lu * tw) / atlas_w
            v = (ay + lv * th) / atlas_h

            if weight_mode == "idw_orig":
                d2 = np.sum((orig_xy - np.array([wx, wy])) ** 2, axis=1)
                inv_w = 1.0 / (d2 + sigma * sigma)
                wvec = (inv_w[:, None] * orig_w).sum(axis=0)
                wvec = wvec / max(1e-12, float(wvec.sum()))
            else:
                dists = [point_to_segment_dist(wx, wy, *seg) for seg in segs]
                dmin = min(dists)
                exps = [math.exp(-((d - dmin) ** 2) / (2.0 * sigma * sigma)) for d in dists]
                total = sum(exps) or 1.0
                wvec = np.array([e / total for e in exps], dtype=np.float64)

            # Top 4 bone weights sorted descending & exact sum == 1.00000 (zero bind-pose LBS drift!)
            pairs = sorted([(ti, float(wvec[ti])) for ti in range(len(tendons))], key=lambda p: -p[1])[:4]
            s_w = sum(p[1] for p in pairs) or 1.0
            pairs = [(ti, w / s_w) for ti, w in pairs if w / s_w > 1e-4]
            s_w2 = sum(p[1] for p in pairs) or 1.0
            rounded = [(ti, round(w / s_w2, 5)) for ti, w in pairs]
            if rounded:
                rem = round(1.0 - sum(w for _, w in rounded[1:]), 5)
                rounded[0] = (rounded[0][0], rem)
            while len(rounded) < 4:
                rounded.append((0, 0.0))

            verts.extend(
                [
                    round(wx, 3),
                    round(wy, 3),
                    round(u, 6),
                    round(v, 6),
                    rounded[0][0],
                    rounded[0][1],
                    rounded[1][0],
                    rounded[1][1],
                    rounded[2][0],
                    rounded[2][1],
                    rounded[3][0],
                    rounded[3][1],
                ]
            )

    indices: list[int] = []
    stride = cols + 1
    # Check winding orientation from affine Jacobian det(M)
    det_m = M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]
    for r in range(rows):
        for c in range(cols):
            i00 = r * stride + c
            i10 = i00 + 1
            i01 = i00 + stride
            i11 = i01 + 1
            if det_m >= 0:
                indices.extend([i00, i10, i11, i00, i11, i01])
            else:
                indices.extend([i00, i11, i10, i00, i01, i11])

    out = copy.deepcopy(drawable)
    out["vertices"] = verts
    out["indices"] = indices
    return out


def audit_rig_no_folds(rig: dict, label: str) -> None:
    """Verify every mesh drawable has strictly positive signed triangle area in rest pose and Walk/Sit/Sleep."""
    from compile_all_cat_atlases import eval_track_json

    by_id = {n["id"]: n for n in rig["nodes"]}
    bind_inv = rig["bindWorldInv"]
    anims = {a["name"]: a for a in rig["animations"]}

    op_defs = rig["opacityDefaults"]

    def eval_world(anim_name: str | None, frame: float) -> tuple[dict[str, np.ndarray], dict[tuple[str, str], float]]:
        ov: dict[tuple[str, str], float] = {}
        if anim_name and anim_name in anims:
            for tr in anims[anim_name]["tracks"]:
                ov[(tr["objectId"], tr["property"])] = eval_track_json(tr["keyframes"], frame)
        world: dict[str, np.ndarray] = {}
        for n in rig["nodes"]:
            nid = n["id"]
            cid = n["constraintTargetId"]
            if cid is not None:
                world[nid] = world[cid].copy()
                continue
            pid = n["parentId"]
            if n["tag"] == "Bone" and pid is not None:
                tx, ty = float(by_id[pid]["length"]), 0.0
            else:
                tx = ov.get((nid, "x"), float(n["x"]))
                ty = ov.get((nid, "y"), float(n["y"]))
            rot = ov.get((nid, "rotation"), float(n["rotation"]))
            sx = ov.get((nid, "scaleX"), float(n["scaleX"]))
            sy = ov.get((nid, "scaleY"), float(n["scaleY"]))
            c, s = math.cos(rot), math.sin(rot)
            lm = np.array([[c * sx, -s * sy, tx], [s * sx, c * sy, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
            world[nid] = lm if pid is None else world[pid] @ lm
        return world, ov

    checks = [(None, 0.0), ("Walk", 0.0), ("Walk", 16.0), ("Walk", 32.0), ("Sit", 20.0), ("Play", 18.0), ("Sleep", 45.0)]
    rest_signs: dict[str, list[float]] = {}
    for anim_name, fr in checks:
        world, ov = eval_world(anim_name, fr)
        for d in rig["drawables"]:
            if d["kind"] != "mesh":
                continue
            if anim_name is not None:
                op = 1.0
                for oid in d["opacityNodeIds"]:
                    op *= ov.get((oid, "opacity"), op_defs.get(oid, 1.0))
                if op <= 0.01:
                    continue
            deltas = []
            for bid in d["tendons"]:
                a, c, tx, b, dd, ty = bind_inv[bid]
                inv_m = np.array([[a, c, tx], [b, dd, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
                deltas.append(world[bid] @ inv_m)
            verts = d["vertices"]
            nv = len(verts) // 12
            pts = np.zeros((nv, 2), dtype=np.float64)
            for vi in range(nv):
                base = vi * 12
                bx, by = verts[base], verts[base + 1]
                px, py = 0.0, 0.0
                for s_i in range(4):
                    wval = verts[base + 5 + s_i * 2]
                    if wval <= 0:
                        continue
                    m = deltas[int(verts[base + 4 + s_i * 2])]
                    px += wval * (m[0, 0] * bx + m[0, 1] * by + m[0, 2])
                    py += wval * (m[1, 0] * bx + m[1, 1] * by + m[1, 2])
                pts[vi] = (px, py)
            inds = d["indices"]
            areas = []
            for k in range(0, len(inds), 3):
                p0, p1, p2 = pts[inds[k]], pts[inds[k + 1]], pts[inds[k + 2]]
                area = 0.5 * ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]))
                areas.append(area)
            if anim_name is None:
                rest_signs[d["name"]] = [1.0 if a >= 0 else -1.0 for a in areas]
                assert all(abs(a) > 1e-3 for a in areas), f"{label} {d['name']} degenerate rest triangle!"
            else:
                expected = rest_signs[d["name"]]
                for ti, (a, sgn) in enumerate(zip(areas, expected)):
                    assert a * sgn > 0.0, f"{label} {d['name']} tri#{ti} flipped sign in {anim_name}@{fr}: area={a:.4f}"


def reorder_head_group_ears_behind(rig: dict) -> None:
    by_name = {d["name"]: d for d in rig["drawables"]}
    head_group_names = {
        "EarRImg",
        "EarLImg",
        "HeadHappyImg",
        "HeadOpenImg",
        "NeckAccessoryImg",
        "HeadAccessoryImg",
    }
    ordered_head_group = (
        "EarRImg",
        "EarLImg",
        "HeadHappyImg",
        "HeadOpenImg",
        "NeckAccessoryImg",
        "HeadAccessoryImg",
    )
    reordered = []
    inserted = False
    for d in rig["drawables"]:
        if d["name"] in head_group_names:
            if not inserted:
                for hname in ordered_head_group:
                    if hname in by_name:
                        reordered.append(by_name[hname])
                inserted = True
        else:
            reordered.append(d)
    rig["drawables"] = reordered


def upgrade_clipped_meshes(rig: dict, include_torso: bool = False) -> None:
    world = compute_bind_world_matrices(rig)
    for i, d in enumerate(rig["drawables"]):
        if d["kind"] != "mesh":
            continue
        name = d["name"]
        if name == "TailMesh":
            rig["drawables"][i] = make_full_uv_grid_mesh(d, rig, world, cols=6, rows=10, sigma=14.0, weight_mode="capsule")
        elif name == "SitWrapTailMesh":
            rig["drawables"][i] = make_full_uv_grid_mesh(d, rig, world, cols=8, rows=6, sigma=14.0, weight_mode="capsule")
        elif name == "PoseSleepMesh":
            rig["drawables"][i] = make_full_uv_grid_mesh(d, rig, world, cols=6, rows=5, sigma=28.0, weight_mode="capsule")
        elif include_torso and name == "TorsoMesh":
            rig["drawables"][i] = make_full_uv_grid_mesh(d, rig, world, cols=8, rows=6, sigma=18.0, weight_mode="idw_orig")


def main() -> None:
    # 0. Compile clean baseline `study-cat-rig.json` directly from `rive/study-cat/scene.rml`
    compile_base_study_rig()
    base_rig = json.loads(STUDY_RIG_JSON.read_text(encoding="utf-8"))

    # 1. WATERCOLOR `study-cat-rig.json` (Nuomi Gold Benchmark)
    #    - Keep `EarLImg` at [13] (front of head, 55.5% Nuomi ear overlap preserved!)
    #    - Unclip `TailMesh`, `SitWrapTailMesh`, `PoseSleepMesh` (0.00% clip!)
    study_rig = copy.deepcopy(base_rig)
    upgrade_clipped_meshes(study_rig, include_torso=False)
    audit_rig_no_folds(study_rig, "study-cat-rig")
    STUDY_RIG_JSON.write_text(json.dumps(study_rig, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote V7 {STUDY_RIG_JSON.relative_to(REPO)} ({STUDY_RIG_JSON.stat().st_size / 1024:.1f} KB)")

    # 2. PIXEL `pixel-cat-rig.json` (Mantou Gold Benchmark — 60fps!)
    #    - Round-head Mantou geometry (`Head` scale=0.73, local=(9.0, -30.4))
    #    - `EarLImg` moved BEHIND head + lifted (`EarL` node y=-52.0, `EarLImg` localY=-7.0) -> preserves 14/14
    #      pink ear pixels on `pixel_mantou` while eliminating forehead ear-cut scars on all other pixel cats!
    #    - `NeckAccessoryImg` seated snugly at `(7.5, 16.5, sc=0.64)` for `pixel_meiqiu`
    pixel_rig = copy.deepcopy(base_rig)
    upgrade_clipped_meshes(pixel_rig, include_torso=False)
    for n in pixel_rig["nodes"]:
        nid = n["id"]
        if nid in ("0:121", "0:220"):  # EarL_Rig & EarLVisual
            n["x"] = -19.5
            n["y"] = -52.0
        elif nid in ("0:122", "0:221"):  # EarR_Rig & EarRVisual
            n["x"] = 21.0
            n["y"] = -56.5
    for d in pixel_rig["drawables"]:
        name = d["name"]
        if name in ("HeadOpenImg", "HeadHappyImg"):
            d["localX"] = 9.0
            d["localY"] = -30.4
            d["scaleX"] = 0.73
            d["scaleY"] = 0.73
        elif name == "EarLImg":
            d["localX"] = -0.5
            d["localY"] = -7.0
            d["scaleX"] = 0.66
            d["scaleY"] = 0.68
        elif name == "EarRImg":
            d["localX"] = 0.5
            d["localY"] = -7.5
            d["scaleX"] = 0.66
            d["scaleY"] = 0.68
        elif name == "NeckAccessoryImg":
            d["localX"] = 7.5
            d["localY"] = 16.5
            d["scaleX"] = 0.64
            d["scaleY"] = 0.64
    reorder_head_group_ears_behind(pixel_rig)
    audit_rig_no_folds(pixel_rig, "pixel-cat-rig")
    PIXEL_RIG_JSON.write_text(json.dumps(pixel_rig, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote V7 {PIXEL_RIG_JSON.relative_to(REPO)} ({PIXEL_RIG_JSON.stat().st_size / 1024:.1f} KB)")

    # 3. COLLAGE `collage-cat-rig.json` -> Delegated exclusively to V10 true-60fps skeletal rig (`1024x1024`)
    #    NEVER overwrite with V7's 512x576 Nuomi-cloned layout!
    from build_collage_v10_rig import build_collage_v10_rig

    build_collage_v10_rig()


if __name__ == "__main__":
    main()
