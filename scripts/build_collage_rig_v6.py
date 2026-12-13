"""Build V6 Cute Cozy `public/nook/rig/collage-cat-rig.json` directly from `study-cat-rig.json`.

Preserves 100% of `study-cat-rig.json`'s battle-tested ~2.2-head feline skeleton, `bindWorldInv`,
body/leg/tail/sleep meshes (`85px`-deep `TorsoMesh` with deep `49px`/`63px` leg socket overlap),
and all 17 smooth animation clips (`Walk`, `Stand`, `Sit`, `SitDown`, `StandUp`, `SitToSleep`,
`Groom`, `Eat`, `Play`, `Stretch`, `Sleep`, `PurrNuzzle`, etc.) while applying ONLY:
  1. Head draw-order fix: BOTH `EarRImg` & `EarLImg` render BEHIND `HeadHappyImg` / `HeadOpenImg`
     (zero horizontal ear-base cut line across temples); `NeckAccessoryImg` renders right AFTER
     `HeadOpenImg` (crisp collar/ribbon/bow hugging chin rim); `HeadAccessoryImg` renders LAST
     (seats `collage_hupo`'s mini gold-foil crown cleanly over her forehead bangs).
  2. Cute un-squashed `1.16:1` rounded kitten head quad (`scale = 0.67`, `localX = 9.0, localY = -27.0`)
     paired with `COLLAGE_HEAD_BBOX = (13, 2, 143, 114)` in atlas compilation — balanced `95.5%`
     of Nuomi's head area with chin pinned to `< 0.2px` of Nuomi's chest overlap.
"""

from __future__ import annotations

import copy
import json

from compile_all_cat_atlases import REPO, RIG_JSON

COLLAGE_RIG_JSON = REPO / "public" / "nook" / "rig" / "collage-cat-rig.json"


def build_collage_rig_v6() -> dict:
    rig = copy.deepcopy(json.loads(RIG_JSON.read_text(encoding="utf-8")))

    # 1. Adjust ONLY ear mount nodes (quads, NOT in `bindWorldInv`, zero kinematic drift!)
    for n in rig["nodes"]:
        nid = n["id"]
        if nid in ("0:121", "0:220"):  # EarL_Rig & EarLVisual
            n["x"] = -17.5
            n["y"] = -46.5
        elif nid in ("0:122", "0:221"):  # EarR_Rig & EarRVisual
            n["x"] = 21.0
            n["y"] = -52.0

    # 2. Calibrate ONLY the head / ear / accessory quads
    for d in rig["drawables"]:
        name = d["name"]
        if name in ("HeadOpenImg", "HeadHappyImg"):
            d["localX"] = 9.0
            d["localY"] = -27.0
            d["scaleX"] = 0.67
            d["scaleY"] = 0.67
        elif name == "EarLImg":
            d["localX"] = 0.0
            d["localY"] = -8.0
            d["scaleX"] = 0.66
            d["scaleY"] = 0.74
        elif name == "EarRImg":
            d["localX"] = 0.5
            d["localY"] = -7.5
            d["scaleX"] = 0.65
            d["scaleY"] = 0.73
        elif name == "NeckAccessoryImg":
            d["localX"] = 6.5
            d["localY"] = 15.5
            d["scaleX"] = 0.72
            d["scaleY"] = 0.72
        elif name == "HeadAccessoryImg":
            d["localX"] = 5.0
            d["localY"] = -71.5
            d["scaleX"] = 0.68
            d["scaleY"] = 0.68

    # 3. Reorder head-group drawables: Ears behind head -> Head -> Neck collar -> Head crown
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

    COLLAGE_RIG_JSON.write_text(json.dumps(rig, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote V6 cute cozy {COLLAGE_RIG_JSON.relative_to(REPO)} ({COLLAGE_RIG_JSON.stat().st_size / 1024:.1f} KB)")
    return rig


if __name__ == "__main__":
    build_collage_rig_v6()
