"""Compile `rive/study-cat/scene.rml` + `assets/*.webp` into a compact first-party
WebGL2 skinned-mesh rig bundle (`public/nook/rig/study-cat-rig.json` +
`public/nook/rig/atlases/journal_nuomi.webp`).

Zero Rive runtime / WASM / splash dependency: `scene.rml` remains the single source
of truth for skeleton hierarchy, LBS meshes, 16 animations, 3-layer state machine,
and gaze bindings.
"""

from __future__ import annotations

import base64
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO = Path(__file__).resolve().parent.parent
RIVE_DIR = REPO / "rive" / "study-cat"
SCENE_RML = RIVE_DIR / "scene.rml"
OUT_DIR = REPO / "public" / "nook" / "rig"
OUT_JSON = OUT_DIR / "study-cat-rig.json"
OUT_ATLAS = OUT_DIR / "atlases" / "journal_nuomi.webp"
ATLAS_PUBLIC_URL = "/nook/rig/atlases/journal_nuomi.webp"

ATLAS_W = 512
ATLAS_H = 576
SPRITE_EXTRUDE = 3
SPRITE_GUTTER = 1
SPRITE_PAD = SPRITE_EXTRUDE + SPRITE_GUTTER  # 4 px on each side

ACCESSORY_HEAD_ID = "__accessory_head"
ACCESSORY_NECK_ID = "__accessory_neck"
ACCESSORY_HEAD_SIZE = (64, 48)
ACCESSORY_NECK_SIZE = (76, 52)


def decode_varuints(b64: str) -> list[int]:
    raw = base64.b64decode(b64)
    out: list[int] = []
    val = 0
    shift = 0
    for byte in raw:
        val |= (byte & 0x7F) << shift
        if not (byte & 0x80):
            out.append(val)
            val = 0
            shift = 0
        else:
            shift += 7
    return out


def unpack_weights(values_int: int, indices_int: int) -> list[tuple[int, float]]:
    pairs: list[tuple[int, float]] = []
    for k in range(4):
        idx = (indices_int >> (8 * k)) & 0xFF
        w = (values_int >> (8 * k)) & 0xFF
        if idx > 0 and w > 0:
            pairs.append((idx - 1, w / 255.0))
    total = sum(w for _, w in pairs)
    if total <= 0:
        return [(0, 1.0)]
    return [(i, w / total) for i, w in pairs]


def mat3(tx: float = 0.0, ty: float = 0.0, rot: float = 0.0, sx: float = 1.0, sy: float = 1.0) -> np.ndarray:
    c = math.cos(rot)
    s = math.sin(rot)
    return np.array(
        [
            [c * sx, -s * sy, tx],
            [s * sx, c * sy, ty],
            [0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )


def round_f(v: float, digits: int = 5) -> float:
    r = round(float(v), digits)
    return 0.0 if r == 0.0 else r


def build_shadow_sprite(width: int = 184, height: int = 48, ell_w: float = 156.0, ell_h: float = 19.0, feather: float = 10.0, argb_hex: str = "2E523A24") -> Image.Image:
    """Pre-bake `<Shape id="0:250">` feathered ground contact shadow at 4x supersampling."""
    argb = int(argb_hex, 16)
    alpha_max = (argb >> 24) & 0xFF
    r_col = (argb >> 16) & 0xFF
    g_col = (argb >> 8) & 0xFF
    b_col = argb & 0xFF

    ss = 4
    sw, sh = width * ss, height * ss
    mask_hi = Image.new("L", (sw, sh), 0)
    draw = ImageDraw.Draw(mask_hi)
    cx, cy = sw * 0.5, sh * 0.5
    rx, ry = (ell_w * 0.5) * ss, (ell_h * 0.5) * ss
    draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    # Rive Feather strength corresponds roughly to Gaussian blur radius ~ strength * 0.5
    sigma_hi = (feather * 0.5) * ss
    blurred = mask_hi.filter(ImageFilter.GaussianBlur(radius=sigma_hi))
    mask = blurred.resize((width, height), Image.Resampling.LANCZOS)
    mask_arr = np.asarray(mask, dtype=np.float32) / 255.0

    rgba = np.zeros((height, width, 4), dtype=np.uint8)
    rgba[:, :, 0] = r_col
    rgba[:, :, 1] = g_col
    rgba[:, :, 2] = b_col
    rgba[:, :, 3] = np.clip(np.round(mask_arr * alpha_max), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def pack_rects_maxrects(items: list[tuple[str, int, int]], bin_w: int, bin_h: int) -> dict[str, tuple[int, int]]:
    """Deterministic MaxRects Best-Short-Side-Fit packer for padded atlas rectangles."""
    # Sort descending by max(w, h) then area for tight packing
    ordered = sorted(items, key=lambda it: (-max(it[1], it[2]), -(it[1] * it[2]), it[0]))
    free_rects: list[tuple[int, int, int, int]] = [(0, 0, bin_w, bin_h)]
    placed: dict[str, tuple[int, int]] = {}

    def overlaps(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> bool:
        return not (a[0] >= b[0] + b[2] or a[0] + a[2] <= b[0] or a[1] >= b[1] + b[3] or a[1] + a[3] <= b[1])

    def contains(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> bool:
        return b[0] >= a[0] and b[1] >= a[1] and b[0] + b[2] <= a[0] + a[2] and b[1] + b[3] <= a[1] + a[3]

    for key, rw, rh in ordered:
        best_score = (10**9, 10**9)
        best_pos: tuple[int, int] | None = None
        for fx, fy, fw, fh in free_rects:
            if rw <= fw and rh <= fh:
                leftover_h = abs(fw - rw)
                leftover_v = abs(fh - rh)
                short_side = min(leftover_h, leftover_v)
                long_side = max(leftover_h, leftover_v)
                score = (short_side, long_side)
                if score < best_score:
                    best_score = score
                    best_pos = (fx, fy)
        if best_pos is None:
            raise RuntimeError(f"Atlas {bin_w}x{bin_h} overflow while packing {key} ({rw}x{rh})")

        px, py = best_pos
        placed[key] = (px, py)
        used = (px, py, rw, rh)

        next_free: list[tuple[int, int, int, int]] = []
        for fr in free_rects:
            if not overlaps(fr, used):
                next_free.append(fr)
                continue
            fx, fy, fw, fh = fr
            if px > fx:
                next_free.append((fx, fy, px - fx, fh))
            if px + rw < fx + fw:
                next_free.append((px + rw, fy, (fx + fw) - (px + rw), fh))
            if py > fy:
                next_free.append((fx, fy, fw, py - fy))
            if py + rh < fy + fh:
                next_free.append((fx, py + rh, fw, (fy + fh) - (py + rh)))

        # Prune rectangles contained inside another free rectangle
        pruned: list[tuple[int, int, int, int]] = []
        for i, r in enumerate(next_free):
            if r[2] <= 0 or r[3] <= 0:
                continue
            redundant = False
            for j, other in enumerate(next_free):
                if i != j and contains(other, r):
                    redundant = True
                    break
            if not redundant:
                pruned.append(r)
        free_rects = pruned

    return placed


def paste_with_extrude(atlas_arr: np.ndarray, sprite_arr: np.ndarray, ax: int, ay: int, extrude: int) -> None:
    """Paste sprite RGBA at (ax, ay) and clamp-extrude its 1px border outward by `extrude` pixels."""
    sh, sw = sprite_arr.shape[:2]
    atlas_arr[ay : ay + sh, ax : ax + sw] = sprite_arr

    for e in range(1, extrude + 1):
        # Top & bottom edges
        atlas_arr[ay - e, ax : ax + sw] = sprite_arr[0, :]
        atlas_arr[ay + sh - 1 + e, ax : ax + sw] = sprite_arr[sh - 1, :]
        # Left & right edges
        atlas_arr[ay : ay + sh, ax - e] = sprite_arr[:, 0]
        atlas_arr[ay : ay + sh, ax + sw - 1 + e] = sprite_arr[:, sw - 1]
    # Corners
    atlas_arr[ay - extrude : ay, ax - extrude : ax] = sprite_arr[0, 0]
    atlas_arr[ay - extrude : ay, ax + sw : ax + sw + extrude] = sprite_arr[0, sw - 1]
    atlas_arr[ay + sh : ay + sh + extrude, ax - extrude : ax] = sprite_arr[sh - 1, 0]
    atlas_arr[ay + sh : ay + sh + extrude, ax + sw : ax + sw + extrude] = sprite_arr[sh - 1, sw - 1]


def parse_viewmodel(root: ET.Element) -> tuple[dict, dict[str, dict]]:
    vm_el = root.find("ViewModel")
    assert vm_el is not None, "Missing <ViewModel> in scene.rml"
    vm_name = vm_el.attrib["name"]
    prop_by_id: dict[str, dict] = {}
    ordered_props: list[dict] = []

    for child in vm_el:
        if child.tag == "ViewModelPropertyNumber":
            p = {"id": child.attrib["id"], "name": child.attrib["name"], "kind": "number", "defaultValue": 0.0}
            prop_by_id[p["id"]] = p
            ordered_props.append(p)
        elif child.tag == "ViewModelPropertyBoolean":
            p = {"id": child.attrib["id"], "name": child.attrib["name"], "kind": "boolean", "defaultValue": False}
            prop_by_id[p["id"]] = p
            ordered_props.append(p)
        elif child.tag == "ViewModelPropertyTrigger":
            p = {"id": child.attrib["id"], "name": child.attrib["name"], "kind": "trigger", "defaultValue": None}
            prop_by_id[p["id"]] = p
            ordered_props.append(p)

    vmi_el = vm_el.find("ViewModelInstance")
    if vmi_el is not None:
        for child in vmi_el:
            pid = child.attrib.get("viewModelPropertyId")
            if pid not in prop_by_id:
                continue
            if child.tag == "ViewModelInstanceNumber":
                prop_by_id[pid]["defaultValue"] = float(child.attrib.get("propertyValue", "0"))
            elif child.tag == "ViewModelInstanceBoolean":
                prop_by_id[pid]["defaultValue"] = child.attrib.get("propertyValue", "false").lower() == "true"

    return {"name": vm_name, "properties": ordered_props}, prop_by_id


def parse_gaze_bindings(root: ET.Element, ab: ET.Element, prop_by_id: dict[str, dict]) -> dict:
    """Parse `DataConverterRangeMapper` + `DataConverterInterpolator` + `DataConverterGroup` on HeadLookOffset."""
    range_mappers: dict[str, dict] = {}
    interpolators: dict[str, dict] = {}
    groups: dict[str, list[str]] = {}

    for el in root.findall("DataConverterRangeMapper"):
        range_mappers[el.attrib["id"]] = {
            "minInput": float(el.attrib.get("minInput", "-1")),
            "maxInput": float(el.attrib.get("maxInput", "1")),
            "minOutput": float(el.attrib.get("minOutput", "0")),
            "maxOutput": float(el.attrib.get("maxOutput", "0")),
        }
    for el in root.findall("DataConverterInterpolator"):
        ce = el.find("CubicEaseInterpolator")
        interpolators[el.attrib["id"]] = {
            "durationSec": float(el.attrib.get("duration", "0.16")),
            "ease": [
                float(ce.attrib["x1"]),
                float(ce.attrib["y1"]),
                float(ce.attrib["x2"]),
                float(ce.attrib["y2"]),
            ]
            if ce is not None
            else None,
        }
    for el in root.findall("DataConverterGroup"):
        groups[el.attrib["id"]] = [it.attrib["converterId"] for it in el.findall("DataConverterGroupItem")]

    # Rive Node property keys: 13=x, 14=y, 15=rotation
    prop_key_map = {"13": "x", "14": "y", "15": "rotation"}
    bindings: list[dict] = []
    for node_el in ab.iter("Node"):
        nid = node_el.attrib.get("id")
        if not nid:
            continue
        for db in node_el.findall("DataBindContext"):
            prop_key = db.attrib.get("propertyKey")
            target_prop = prop_key_map.get(prop_key or "")
            if not target_prop:
                continue
            src_parts = db.attrib["sourcePathIds"].split("-")
            vm_prop_id = src_parts[-1]
            vm_prop = prop_by_id[vm_prop_id]["name"]
            conv_id = db.attrib["converterId"]
            chain = groups.get(conv_id, [conv_id])
            rm = next((range_mappers[cid] for cid in chain if cid in range_mappers), None)
            interp = next((interpolators[cid] for cid in chain if cid in interpolators), None)
            assert rm is not None, f"Missing range mapper for converter {conv_id}"
            bindings.append(
                {
                    "nodeId": nid,
                    "nodeProperty": target_prop,
                    "sourceProp": vm_prop,
                    "minInput": rm["minInput"],
                    "maxInput": rm["maxInput"],
                    "minOutput": rm["minOutput"],
                    "maxOutput": rm["maxOutput"],
                    "durationSec": interp["durationSec"] if interp else 0.16,
                }
            )
    return {"bindings": bindings}


def parse_state_machine(ab: ET.Element, prop_by_id: dict[str, dict]) -> dict:
    sm_el = ab.find("StateMachine")
    assert sm_el is not None, "Missing <StateMachine> in scene.rml"
    layers: list[dict] = []

    for layer_el in sm_el.findall("StateMachineLayer"):
        entry_el = layer_el.find("EntryState")
        assert entry_el is not None
        entry_tr = entry_el.find("StateTransition")
        assert entry_tr is not None
        entry_state_id = entry_tr.attrib["stateToId"]

        states: dict[str, dict] = {}
        for st_el in layer_el.findall("AnimationState"):
            sid = st_el.attrib["id"]
            aid = st_el.attrib["animationId"]
            reset = st_el.attrib.get("reset", "false").lower() == "true"
            transitions: list[dict] = []

            for tr_el in st_el.findall("StateTransition"):
                to_id = tr_el.attrib["stateToId"]
                dur_ms = int(float(tr_el.attrib.get("duration", "0")))
                enable_exit = tr_el.attrib.get("enableExitTime", "false").lower() == "true"
                exit_ms = int(float(tr_el.attrib["exitTime"])) if enable_exit and "exitTime" in tr_el.attrib else None
                ce = tr_el.find("CubicEaseInterpolator")
                ease = (
                    [
                        round_f(float(ce.attrib["x1"]), 4),
                        round_f(float(ce.attrib["y1"]), 4),
                        round_f(float(ce.attrib["x2"]), 4),
                        round_f(float(ce.attrib["y2"]), 4),
                    ]
                    if ce is not None
                    else None
                )

                conds: list[dict] = []
                for c_el in tr_el.findall("TransitionViewModelCondition"):
                    op = c_el.attrib.get("opValue", "equal")
                    dbc = c_el.find(".//DataBindContext")
                    assert dbc is not None
                    vm_prop_id = dbc.attrib["sourcePathIds"].split("-")[-1]
                    vm_prop = prop_by_id[vm_prop_id]
                    val_bool = c_el.find("TransitionValueBooleanComparator")
                    val_num = c_el.find("TransitionValueNumberComparator")
                    val_trig = c_el.find("TransitionValueTriggerComparator")
                    if val_trig is not None or vm_prop["kind"] == "trigger":
                        conds.append({"prop": vm_prop["name"], "kind": "trigger", "op": "equal"})
                    elif val_bool is not None:
                        bval = val_bool.attrib.get("value", "false").lower() == "true"
                        conds.append({"prop": vm_prop["name"], "kind": "boolean", "op": op, "value": bval})
                    elif val_num is not None:
                        nval = float(val_num.attrib["value"])
                        conds.append({"prop": vm_prop["name"], "kind": "number", "op": op, "value": nval})
                    else:
                        raise ValueError(f"Unsupported condition comparator in state {sid}")

                transitions.append(
                    {
                        "stateToId": to_id,
                        "durationMs": dur_ms,
                        "exitTimeMs": exit_ms,
                        "ease": ease,
                        "conditions": conds,
                    }
                )

            states[sid] = {
                "id": sid,
                "animationId": aid,
                "reset": reset,
                "transitions": transitions,
            }

        layers.append(
            {
                "id": layer_el.attrib["id"],
                "name": layer_el.attrib["name"],
                "entryStateId": entry_state_id,
                "states": states,
            }
        )

    return {
        "id": sm_el.attrib["id"],
        "name": sm_el.attrib["name"],
        "layers": layers,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    root = ET.fromstring(SCENE_RML.read_text(encoding="utf-8"))
    ab = root.find("Artboard")
    assert ab is not None, "Missing <Artboard> in scene.rml"

    ab_name = ab.attrib["name"]
    ab_w = int(float(ab.attrib["width"]))
    ab_h = int(float(ab.attrib["height"]))

    # 1. Load 14 ImageAssets + synthesize soft feathered WalkGroundShadow sprite
    sprites: dict[str, Image.Image] = {}
    for ia in root.findall("ImageAsset"):
        aid = ia.attrib["id"]
        fpath = RIVE_DIR / ia.attrib["file"]
        sprites[aid] = Image.open(fpath).convert("RGBA")

    shadow_el = next((el for el in ab.iter("Shape") if el.attrib.get("id") == "0:250"), None)
    assert shadow_el is not None, "Missing WalkGroundShadow <Shape id='0:250'>"
    ell_el = shadow_el.find("Ellipse")
    sc_el = shadow_el.find(".//SolidColor")
    fe_el = shadow_el.find(".//Feather")
    assert ell_el is not None and sc_el is not None and fe_el is not None
    shadow_asset_id = "__shadow_0:250"
    shadow_img = build_shadow_sprite(
        width=184,
        height=48,
        ell_w=float(ell_el.attrib["width"]),
        ell_h=float(ell_el.attrib["height"]),
        feather=float(fe_el.attrib["strength"]),
        argb_hex=sc_el.attrib["colorValue"],
    )
    sprites[shadow_asset_id] = shadow_img
    # Optional per-cat accessory slots (transparent in base Nuomi atlas, populated per-cat by compile_all_cat_atlases.py)
    sprites[ACCESSORY_HEAD_ID] = Image.new("RGBA", ACCESSORY_HEAD_SIZE, (0, 0, 0, 0))
    sprites[ACCESSORY_NECK_ID] = Image.new("RGBA", ACCESSORY_NECK_SIZE, (0, 0, 0, 0))

    # 2. Pack lossless RGBA atlas with 3px extruded border + 1px gutter
    pack_items = [(aid, im.width + 2 * SPRITE_PAD, im.height + 2 * SPRITE_PAD) for aid, im in sprites.items()]
    packed_outer = pack_rects_maxrects(pack_items, ATLAS_W, ATLAS_H)

    atlas_arr = np.zeros((ATLAS_H, ATLAS_W, 4), dtype=np.uint8)
    atlas_rects: dict[str, list[int]] = {}
    for aid, im in sprites.items():
        ox, oy = packed_outer[aid]
        ax = ox + SPRITE_PAD
        ay = oy + SPRITE_PAD
        arr = np.asarray(im, dtype=np.uint8)
        paste_with_extrude(atlas_arr, arr, ax, ay, SPRITE_EXTRUDE)
        atlas_rects[aid] = [ax, ay, im.width, im.height]

    atlas_img = Image.fromarray(atlas_arr, mode="RGBA")
    atlas_img.save(OUT_ATLAS, format="WEBP", lossless=True, quality=100, method=6)
    atlases_dir = OUT_DIR / "atlases"
    atlases_dir.mkdir(parents=True, exist_ok=True)
    atlas_img.save(atlases_dir / "journal_nuomi.webp", format="WEBP", lossless=True, quality=100, method=6)

    # 3. Parse scene hierarchy (Node, RootBone, Bone, Shape) + TransformConstraints + Opacity defaults
    raw_nodes: dict[str, dict] = {}
    opacity_defaults: dict[str, float] = {}

    def walk_nodes(el: ET.Element, parent_id: str | None) -> None:
        oid = el.attrib.get("id")
        tag = el.tag
        if oid and tag in ("Node", "RootBone", "Bone", "Shape"):
            tc = el.find("TransformConstraint")
            constraint_target = tc.attrib["targetId"] if tc is not None else None
            op = float(el.attrib.get("opacity", "1.0"))
            raw_nodes[oid] = {
                "id": oid,
                "name": el.attrib.get("name", ""),
                "tag": tag,
                "parentId": parent_id,
                "constraintTargetId": constraint_target,
                "x": round_f(float(el.attrib.get("x", "0.0")), 4),
                "y": round_f(float(el.attrib.get("y", "0.0")), 4),
                "rotation": round_f(float(el.attrib.get("rotation", "0.0")), 6),
                "scaleX": round_f(float(el.attrib.get("scaleX", "1.0")), 5),
                "scaleY": round_f(float(el.attrib.get("scaleY", "1.0")), 5),
                "opacity": round_f(op, 5),
                "length": round_f(float(el.attrib.get("length", "0.0")), 4),
            }
            opacity_defaults[oid] = round_f(op, 5)
            next_parent = oid
        else:
            if oid and tag == "Image":
                opacity_defaults[oid] = round_f(float(el.attrib.get("opacity", "1.0")), 5)
            next_parent = parent_id
        for ch in el:
            walk_nodes(ch, next_parent)

    walk_nodes(ab, None)

    # Topologically sort nodes so parentId AND constraintTargetId always precede dependent nodes
    topo_nodes: list[dict] = []
    visited: set[str] = set()
    visiting: set[str] = set()

    def topo_visit(nid: str) -> None:
        if nid in visited:
            return
        assert nid not in visiting, f"Cycle in node/constraint graph at {nid}"
        visiting.add(nid)
        n = raw_nodes[nid]
        if n["parentId"] is not None:
            topo_visit(n["parentId"])
        if n["constraintTargetId"] is not None:
            topo_visit(n["constraintTargetId"])
        visiting.remove(nid)
        visited.add(nid)
        topo_nodes.append(n)

    for nid in raw_nodes:
        topo_visit(nid)

    # Compute exact bind-pose world matrices & inverse bind matrices for all tendon bones
    bind_world: dict[str, np.ndarray] = {}
    for n in topo_nodes:
        nid = n["id"]
        pid = n["parentId"]
        if n["tag"] == "Bone" and pid is not None:
            tx = raw_nodes[pid]["length"]
            ty = 0.0
        else:
            tx = n["x"]
            ty = n["y"]
        local_m = mat3(tx, ty, n["rotation"], n["scaleX"], n["scaleY"])
        w_m = local_m if pid is None else bind_world[pid] @ local_m
        if n["constraintTargetId"] is not None:
            w_m = bind_world[n["constraintTargetId"]].copy()
        bind_world[nid] = w_m

    # 4. Derive exact BACK-TO-FRONT drawables by walking <Artboard> children in REVERSE XML order
    drawables: list[dict] = []
    tendon_bone_ids: set[str] = set()

    def collect_drawables(el: ET.Element, parent_node_id: str | None, op_chain: list[str]) -> None:
        tag = el.tag
        oid = el.attrib.get("id")

        if tag in ("Node", "RootBone", "Bone"):
            next_op = op_chain + ([oid] if oid else [])
            for ch in reversed(list(el)):
                collect_drawables(ch, oid or parent_node_id, next_op)
            return

        if tag == "Shape" and oid == "0:250":
            ax, ay, tw, th = atlas_rects[shadow_asset_id]
            drawables.append(
                {
                    "kind": "quad",
                    "id": oid,
                    "name": el.attrib.get("name", "WalkGroundShadow"),
                    "assetId": shadow_asset_id,
                    "parentNodeId": oid,
                    "opacityNodeIds": op_chain + [oid],
                    "localX": 0.0,
                    "localY": 0.0,
                    "scaleX": 1.0,
                    "scaleY": 1.0,
                    "width": tw,
                    "height": th,
                    "uvRect": [
                        round_f(ax / ATLAS_W, 6),
                        round_f(ay / ATLAS_H, 6),
                        round_f((ax + tw) / ATLAS_W, 6),
                        round_f((ay + th) / ATLAS_H, 6),
                    ],
                }
            )
            return

        if tag == "Image":
            aid = el.attrib["assetId"]
            ax, ay, tw, th = atlas_rects[aid]
            mesh_el = el.find("Mesh")
            img_op_chain = op_chain + ([oid] if oid else [])

            if mesh_el is not None:
                tris_raw = decode_varuints(mesh_el.attrib["triangleIndexBytes"])
                skin_el = mesh_el.find("Skin")
                assert skin_el is not None
                skin_tx = float(skin_el.attrib["tx"])
                skin_ty = float(skin_el.attrib["ty"])
                tendons = [t_el.attrib["boneId"] for t_el in skin_el.findall("Tendon")]
                for bid in tendons:
                    tendon_bone_ids.add(bid)

                verts_flat: list[float] = []
                for v_el in mesh_el:
                    if v_el.tag not in ("ContourMeshVertex", "MeshVertex"):
                        continue
                    bx = float(v_el.attrib["x"]) + skin_tx
                    by = float(v_el.attrib["y"]) + skin_ty
                    u_local = float(v_el.attrib["u"])
                    v_local = float(v_el.attrib["v"])
                    u_atlas = (ax + u_local * tw) / ATLAS_W
                    v_atlas = (ay + v_local * th) / ATLAS_H
                    w_el = v_el.find("Weight")
                    assert w_el is not None
                    ws = unpack_weights(int(w_el.attrib["values"]), int(w_el.attrib["indices"]))
                    # Round weights to 6 digits while preserving exact sum == 1.0
                    rounded_ws: list[tuple[int, float]] = []
                    acc_w = 0.0
                    for idx_i, (bi, wv) in enumerate(ws):
                        if idx_i == len(ws) - 1:
                            rw = round_f(1.0 - acc_w, 6)
                        else:
                            rw = round_f(wv, 6)
                            acc_w += rw
                        rounded_ws.append((bi, rw))
                    # Pad to 4 (boneSlot, weight) pairs for fast fixed-stride LBS in JS
                    padded = rounded_ws + [(0, 0.0)] * (4 - len(rounded_ws))
                    verts_flat.extend(
                        [
                            round_f(bx, 4),
                            round_f(by, 4),
                            round_f(u_atlas, 6),
                            round_f(v_atlas, 6),
                            padded[0][0],
                            padded[0][1],
                            padded[1][0],
                            padded[1][1],
                            padded[2][0],
                            padded[2][1],
                            padded[3][0],
                            padded[3][1],
                        ]
                    )

                drawables.append(
                    {
                        "kind": "mesh",
                        "id": mesh_el.attrib["id"],
                        "name": mesh_el.attrib["name"],
                        "assetId": aid,
                        "opacityNodeIds": img_op_chain,
                        "tendons": tendons,
                        "vertices": verts_flat,
                        "indices": tris_raw,
                    }
                )
            else:
                assert parent_node_id is not None, f"Rigid image {el.attrib.get('name')} missing parent node"
                drawables.append(
                    {
                        "kind": "quad",
                        "id": oid or el.attrib["name"],
                        "name": el.attrib["name"],
                        "assetId": aid,
                        "parentNodeId": parent_node_id,
                        "opacityNodeIds": img_op_chain,
                        "localX": round_f(float(el.attrib.get("x", "0.0")), 4),
                        "localY": round_f(float(el.attrib.get("y", "0.0")), 4),
                        "scaleX": round_f(float(el.attrib.get("scaleX", "1.0")), 6),
                        "scaleY": round_f(float(el.attrib.get("scaleY", "1.0")), 6),
                        "width": tw,
                        "height": th,
                        "uvRect": [
                            round_f(ax / ATLAS_W, 6),
                            round_f(ay / ATLAS_H, 6),
                            round_f((ax + tw) / ATLAS_W, 6),
                            round_f((ay + th) / ATLAS_H, 6),
                        ],
                    }
                )
            return

        # For Artboard root, walk children in reverse order
        for ch in reversed(list(el)):
            collect_drawables(ch, parent_node_id, op_chain)

    collect_drawables(ab, None, [])

    # Inject optional per-cat neck & head accessory quads right after EarLImg (above head/throat, below PoseSleepMesh!)
    ear_l_idx = next(i for i, d in enumerate(drawables) if d["name"] == "EarLImg")
    head_scale = 152.0 / 236.0
    neck_ax, neck_ay, neck_tw, neck_th = atlas_rects[ACCESSORY_NECK_ID]
    head_ax, head_ay, head_tw, head_th = atlas_rects[ACCESSORY_HEAD_ID]
    accessory_drawables = [
        {
            "kind": "quad",
            "id": ACCESSORY_NECK_ID,
            "name": "NeckAccessoryImg",
            "assetId": ACCESSORY_NECK_ID,
            "parentNodeId": "0:200",
            "opacityNodeIds": ["0:270"],
            "localX": 4.5,
            "localY": 12.0,
            "scaleX": round_f(head_scale, 6),
            "scaleY": round_f(head_scale, 6),
            "width": neck_tw,
            "height": neck_th,
            "uvRect": [
                round_f(neck_ax / ATLAS_W, 6),
                round_f(neck_ay / ATLAS_H, 6),
                round_f((neck_ax + neck_tw) / ATLAS_W, 6),
                round_f((neck_ay + neck_th) / ATLAS_H, 6),
            ],
        },
        {
            "kind": "quad",
            "id": ACCESSORY_HEAD_ID,
            "name": "HeadAccessoryImg",
            "assetId": ACCESSORY_HEAD_ID,
            "parentNodeId": "0:200",
            "opacityNodeIds": ["0:270"],
            "localX": 4.0,
            "localY": -60.0,
            "scaleX": round_f(head_scale, 6),
            "scaleY": round_f(head_scale, 6),
            "width": head_tw,
            "height": head_th,
            "uvRect": [
                round_f(head_ax / ATLAS_W, 6),
                round_f(head_ay / ATLAS_H, 6),
                round_f((head_ax + head_tw) / ATLAS_W, 6),
                round_f((head_ay + head_th) / ATLAS_H, 6),
            ],
        },
    ]
    drawables[ear_l_idx + 1 : ear_l_idx + 1] = accessory_drawables

    # Precompute inverse bind world 2x3 matrices [a, c, tx, b, d, ty]
    bind_world_inv: dict[str, list[float]] = {}
    for bid in sorted(tendon_bone_ids):
        inv_m = np.linalg.inv(bind_world[bid])
        ident_err = float(np.max(np.abs(bind_world[bid] @ inv_m - np.eye(3))))
        assert ident_err < 1e-9, f"Singular bind matrix on bone {bid}: err={ident_err}"
        bind_world_inv[bid] = [
            round_f(inv_m[0, 0], 7),
            round_f(inv_m[0, 1], 7),
            round_f(inv_m[0, 2], 7),
            round_f(inv_m[1, 0], 7),
            round_f(inv_m[1, 1], 7),
            round_f(inv_m[1, 2], 7),
        ]

    # 5. Parse all 16 LinearAnimations
    animations: list[dict] = []
    anim_by_id: dict[str, dict] = {}
    interp_code_map = {"hold": 0, "linear": 1, "cubic": 2}
    for la in ab.findall("LinearAnimation"):
        aid = la.attrib["id"]
        name = la.attrib["name"]
        dur = int(float(la.attrib["duration"]))
        loop_val = la.attrib.get("loopValue", "loop")
        fps = int(float(la.attrib.get("fps", "60")))
        tracks: list[dict] = []
        for ko in la.findall("KeyedObject"):
            oid = ko.attrib["objectId"]
            for kp in ko.findall("KeyedProperty"):
                prop = kp.attrib["property"]
                kfs: list[list[float]] = []
                for kf in kp.findall("KeyFrameDouble"):
                    fr = int(float(kf.attrib["frame"]))
                    val = round_f(float(kf.attrib["value"]), 5)
                    it = kf.attrib.get("interpolationType", "linear")
                    ce = kf.find("CubicEaseInterpolator")
                    if it == "cubic" and ce is not None:
                        kfs.append(
                            [
                                fr,
                                val,
                                2,
                                round_f(float(ce.attrib["x1"]), 4),
                                round_f(float(ce.attrib["y1"]), 4),
                                round_f(float(ce.attrib["x2"]), 4),
                                round_f(float(ce.attrib["y2"]), 4),
                            ]
                        )
                    else:
                        kfs.append([fr, val, interp_code_map.get(it, 1)])
                tracks.append({"objectId": oid, "property": prop, "keyframes": kfs})
        anim_obj = {
            "id": aid,
            "name": name,
            "fps": fps,
            "durationFrames": dur,
            "loop": "oneShot" if loop_val == "oneShot" else "loop",
            "tracks": tracks,
        }
        animations.append(anim_obj)
        anim_by_id[aid] = anim_obj

    # 6. Parse ViewModel, Gaze Bindings, and 3-Layer StateMachine
    viewmodel, prop_by_id = parse_viewmodel(root)
    gaze = parse_gaze_bindings(root, ab, prop_by_id)
    state_machine = parse_state_machine(ab, prop_by_id)

    # 7. Compile-time self-audits:
    # (a) Disjoint 3-layer property check
    layer_props: dict[str, set[tuple[str, str]]] = {}
    for layer in state_machine["layers"]:
        pset: set[tuple[str, str]] = set()
        for st in layer["states"].values():
            anim = anim_by_id[st["animationId"]]
            for tr in anim["tracks"]:
                pset.add((tr["objectId"], tr["property"]))
        layer_props[layer["name"]] = pset
    lnames = list(layer_props.keys())
    for i in range(len(lnames)):
        for j in range(i + 1, len(lnames)):
            overlap = layer_props[lnames[i]] & layer_props[lnames[j]]
            assert not overlap, f"Cross-layer conflict {lnames[i]} vs {lnames[j]}: {overlap}"

    # (b) Bind-pose LBS identity & positive triangle signed area check
    max_bind_err = 0.0
    total_verts = 0
    total_tris = 0
    for d in drawables:
        assert d["assetId"] in atlas_rects, f"Missing atlas rect for {d['assetId']}"
        if d["kind"] != "mesh":
            total_verts += 4
            total_tris += 2
            continue
        verts = d["vertices"]
        n_v = len(verts) // 12
        total_verts += n_v
        total_tris += len(d["indices"]) // 3
        bone_deltas = []
        for bid in d["tendons"]:
            a, c, tx, b, dd, ty = bind_world_inv[bid]
            inv_m = np.array([[a, c, tx], [b, dd, ty], [0.0, 0.0, 1.0]], dtype=np.float64)
            bone_deltas.append(bind_world[bid] @ inv_m)
        pts = np.zeros((n_v, 2), dtype=np.float64)
        for vi in range(n_v):
            base = vi * 12
            bx, by = verts[base], verts[base + 1]
            px, py = 0.0, 0.0
            for slot in range(4):
                ti = int(verts[base + 4 + slot * 2])
                w = float(verts[base + 5 + slot * 2])
                if w <= 0.0:
                    continue
                m = bone_deltas[ti]
                px += w * (m[0, 0] * bx + m[0, 1] * by + m[0, 2])
                py += w * (m[1, 0] * bx + m[1, 1] * by + m[1, 2])
            max_bind_err = max(max_bind_err, math.hypot(px - bx, py - by))
            pts[vi] = (px, py)
        inds = d["indices"]
        for k in range(0, len(inds), 3):
            p0, p1, p2 = pts[inds[k]], pts[inds[k + 1]], pts[inds[k + 2]]
            area = 0.5 * ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]))
            assert abs(area) > 1e-6, f"Degenerate rest triangle in {d['name']} tri {k // 3}: area={area}"
    assert max_bind_err < 1e-4, f"Rest-pose LBS identity error too large: {max_bind_err}"

    bundle = {
        "version": 1,
        "artboard": {"name": ab_name, "width": ab_w, "height": ab_h},
        "atlas": {"url": ATLAS_PUBLIC_URL, "width": ATLAS_W, "height": ATLAS_H, "rects": atlas_rects},
        "nodes": topo_nodes,
        "opacityDefaults": opacity_defaults,
        "bindWorldInv": bind_world_inv,
        "drawables": drawables,
        "animations": animations,
        "stateMachine": state_machine,
        "viewModel": viewmodel,
        "gaze": gaze,
    }

    OUT_JSON.write_text(json.dumps(bundle, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")

    json_kb = OUT_JSON.stat().st_size / 1024.0
    atlas_kb = OUT_ATLAS.stat().st_size / 1024.0
    print(f"Compiled {SCENE_RML.relative_to(REPO)} ->")
    print(f"  JSON : {OUT_JSON.relative_to(REPO)} ({json_kb:.1f} KB)")
    print(f"  Atlas: {OUT_ATLAS.relative_to(REPO)} ({atlas_kb:.1f} KB, {ATLAS_W}x{ATLAS_H} lossless WebP)")
    print(f"  Total: {json_kb + atlas_kb:.1f} KB | {len(topo_nodes)} nodes | {len(drawables)} drawables | {total_verts} verts | {total_tris} tris | {len(animations)} anims")
    print(f"  Draw order (back->front): {[d['name'] for d in drawables]}")
    print(f"  Max rest-pose LBS error: {max_bind_err:.2e} px | Disjoint layer props: { {k: len(v) for k, v in layer_props.items()} }")


if __name__ == "__main__":
    main()
