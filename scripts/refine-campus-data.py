#!/usr/bin/env python3
"""
Refines public/data/campus.json in-place using stdlib only:
1. Populates exact 1:1 OSM coordinates for all UCSD landmarks & Stuart Collection pieces.
2. Reclassifies buildings across all 22 architectural BuildingStyles and applies
   Wikimedia-ground-photo-verified per-building UCSD architectural palettes across
   every district (Salk, Price Center, Muir, Revelle, Warren/Jacobs, Sixth NTPLLN,
   Marshall RWNLLN, Seventh Village, Eighth TDLLN, ERC, RIMAC/Rady, DIB, Prebys/Playhouse,
   School of Medicine/BRF II, and East Campus Health).
"""

import json
from collections import Counter
from pathlib import Path

CAMPUS_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "campus.json"


def _centroid(poly: list[list[float]]) -> tuple[float, float]:
    n = len(poly)
    return sum(p[0] for p in poly) / n, sum(p[1] for p in poly) / n


def _set_palette(
    b: dict,
    style: str,
    wall: str,
    trim: str,
    accent: str,
    glass: str,
    ground_lobby: bool | None = None,
) -> None:
    b["style"] = style
    b["wallColor"] = wall
    b["trimColor"] = trim
    b["accentColor"] = accent
    b["glassColor"] = glass
    if ground_lobby is not None:
        b["groundLobby"] = ground_lobby


def main() -> None:
    data = json.loads(CAMPUS_PATH.read_text())

    lm = data["landmarks"]
    lm.update(
        {
            "revelleFountain": [-299.1, 716.4],
            "kingTriton": [134.9, 199.7],
            "laJollaProject": [-246.6, 925.4],
            "vicesVirtues": [247.1, 49.0],
            "whatHathGodWrought": [-294.9, 610.7],
            "redShoe": [-469.9, 1122.9],
            "greenTable": [-420.8, 283.0],
            "singingTree": [-113.5, 136.3],
            "talkingTree": [-41.3, 143.3],
            "standing": [174.3, 632.0],
            "unda": [-348.0, -585.0],
            "kahnop": [438.2, 258.2],
            "sojournerTruth": [-284.8, -34.9],
            "revelleAnchor": [-421.9, 753.8],
            "salkPlaza": [-809.5, -660.7],
            "tritonTrack": [-187.8, -966.3],
        }
    )

    revelle_cerulean = ("urey hall", "bonner hall")
    revelle_modern_neutral = ("galbraith hall", "mayer hall", "york hall", "pacific hall", "natural science building", "revelle")
    revelle_fleet = (
        "argo hall",
        "blake hall",
        "beagle hall",
        "discovery hall",
        "challenger hall",
        "atlantis hall",
        "galathea hall",
        "meteor hall",
        "64 degrees",
    )
    muir_names = (
        "applied physics and mathematics",
        "humanities & social sciences",
        "humanities and social",
        "tioga hall",
        "tenaya hall",
        "biology",
        "mcgill hall",
        "mandler hall",
        "tamarack apartments",
        "tuolumne apartments",
        "peterson hall",
        "solis hall",
        "stewart commons",
        "student center",
        "social sciences research",
        "stage room at the pub",
        "print labs",
        "biomedical sciences building",
    )
    sixth_ntplln_names = (
        "catalyst",
        "tapestry",
        "kaleidoscope",
        "mosaic",
        "arts and humanities",
        "social sciences public engagement",
        "the jeannie",
        "keeling apartments",
        "housing dining and hospitality",
    )
    eighth_tdlln_names = ("sankofa", "pulse", "azad", "survivance", "podemos")
    performing_arts_names = (
        "conrad prebys music",
        "mandeville center",
        "potiker theatre",
        "mandell weiss",
        "wagner dance",
        "shank theatre",
    )
    erc_names = (
        "africa hall",
        "asia hall",
        "europe hall",
        "latin america hall",
        "north america hall",
        "earth hall",
        "oceania hall",
        "cuzco hall",
        "geneva hall",
        "kathmandu hall",
        "middle east hall",
        "mesa verde hall",
        "asante hall",
        "great hall",
        "café ventanas",
        "cafe ventanas",
        "erc administration",
        "institute of the americas",
        "gildred latin american",
        "robinson auditorium",
        "copley international",
        "middle earth lounge",
        "erc laundry",
    )
    residential_names = (
        "brennan hall",
        "douglas hall",
        "black hall",
        "frankfurter hall",
        "bates hall",
        "brown hall",
        "goldberg hall",
        "stewart hall",
        "harlan hall",
        "rita atkinson",
        "oceanview terrace",
        "canyon vista",
        "warren student activity",
        "warren administrative",
        "pepper canyon assistant",
        "pepper canyon market",
        "foodworx",
        "peace",
        "quest",
        "opportunity",
        "revolutionary",
        "solidarity",
        "narrative",
        "liberation",
        "unity",
        "movement",
        "guava",
        "holly",
        "magnolia",
        "laurel",
        "jacaranda",
        "kalmia",
        "lodge",
    )
    mesa_num_names = {"100", "200", "300", "500", "600", "700", "900", "1000", "1200", "1300", "1400", "1500", "1600", "1700"}
    seventh_village_names = ("village east", "village west", "the bistro at the strand")
    lab_curtain_names = (
        "atkinson hall",
        "san diego supercomputer",
        "sanford consortium",
        "altman clinical",
        "moores cancer",
        "shiley eye",
        "skaggs school",
        "leichtag",
        "science and engineering research",
        "biomedical sciences",
        "stein clinical",
        "medical education",
        "cellular and molecular",
        "central research services",
        "medical teaching",
        "medical genetics",
    )
    hospital_names = (
        "jacobs medical center",
        "thornton hospital",
        "thornton pavilion",
        "sulpizio cardiovascular",
        "va medical center",
    )

    updated = 0
    for idx, b in enumerate(data["buildings"]):
        cx, cz = _centroid(b["poly"])
        name_raw = (b.get("name") or "").strip()
        name = name_raw.lower()

        # Salk Institute twin wings (North & South laboratories flanking the River of Life plaza)
        if (not name or "salk institute" in name) and -865 <= cx <= -745 and -725 <= cz <= -600 and b.get("height", 0) > 12:
            b["name"] = "Salk Institute for Biological Studies"
            _set_palette(b, "salk_kahn", "#d8d0c2", "#c4baa8", "#9c7146", "#2d3c47", False)
            updated += 1
            continue

        if any(k in name for k in revelle_cerulean):
            _set_palette(b, "revelle_modern", "#dedad0", "#eceae4", "#4d94a8", "#345269")
            updated += 1
        elif any(k in name for k in revelle_fleet):
            _set_palette(b, "revelle_fleet_dorm", "#e4e0d6", "#d2cec4", "#8c7c6a", "#334b61")
            updated += 1
        elif any(k in name for k in sixth_ntplln_names):
            # Vary warm coastal white/sand stucco slightly across Sixth NTPLLN buildings
            tint = ("#ebe5db", "#e4dccf", "#dcd5c8")[idx % 3]
            _set_palette(b, "sixth_ntplln", tint, "#cfc6b8", "#b0714d", "#375870", True)
            updated += 1
        elif any(k in name for k in eighth_tdlln_names):
            _set_palette(b, "eighth_tdlln", "#e4e0d8", "#d4d0c8", "#8c949c", "#35536b", True)
            updated += 1
        elif "umoja" in name:
            _set_palette(b, "marshall_rwn", "#d99f80", "#e8e1d6", "#a36246", "#334d63", True)
            updated += 1
        elif "brian c. malk" in name:
            _set_palette(b, "marshall_rwn", "#9a4e32", "#c4b8aa", "#7c3d26", "#2b3e4f", True)
            updated += 1
        elif "alianza" in name:
            _set_palette(b, "marshall_rwn", "#adbdb6", "#e4e2dc", "#7e948c", "#35536b", True)
            updated += 1
        elif "coalition" in name:
            _set_palette(b, "marshall_rwn", "#e4ddd0", "#d4cdc0", "#9e6b4f", "#334d63", True)
            updated += 1
        elif any(k in name for k in seventh_village_names):
            _set_palette(b, "seventh_village", "#ebe7dc", "#d6d2c8", "#7a5a44", "#35566e", True)
            updated += 1
        elif any(k in name for k in performing_arts_names):
            _set_palette(b, "performing_arts", "#dad4c8", "#4e555e", "#9a7452", "#334c63", True)
            updated += 1
        elif "price center" in name:
            _set_palette(b, "price_stucco", "#dfd2bc", "#ece4d6", "#b86649", "#385f78", True)
            updated += 1
        elif "design & innovation" in name:
            _set_palette(b, "glass_pavilion", "#e4e6e8", "#cfd4d8", "#b88450", "#3b5f7a", True)
            updated += 1
        elif "franklin antonio" in name:
            _set_palette(b, "glass_pavilion", "#dfd9ce", "#c8c2b6", "#ad7d4c", "#385c77", True)
            updated += 1
        elif "tata hall" in name:
            _set_palette(b, "glass_pavilion", "#dcd7ce", "#c2beb5", "#9e704c", "#385c77", True)
            updated += 1
        elif "otterson hall" in name or "wells fargo hall" in name:
            _set_palette(b, "glass_pavilion", "#dfd8cc", "#cbc4b8", "#725a4c", "#35686d", True)
            updated += 1
        elif "biomedical research facility" in name or "brf ii" in name:
            _set_palette(b, "brf_louver_lab", "#e8ebee", "#d4d9de", "#f2f4f6", "#365d78", True)
            updated += 1
        elif "rimac" in name:
            _set_palette(b, "athletic_arena", "#d6d3cc", "#e6e4de", "#4a99ad", "#3c6478")
            updated += 1
        elif "central utilities" in name:
            _set_palette(b, "athletic_arena", "#c8c4bc", "#b5b0a8", "#7f868e", "#314556")
            updated += 1
        elif "charles lee powell" in name:
            _set_palette(b, "engineering_concrete", "#c9c3b8", "#b5afa4", "#9e4d3a", "#2d3f4f")
            updated += 1
        elif "computer science & engineering" in name:
            _set_palette(b, "engineering_concrete", "#e0d9cc", "#ece7dc", "#9ca8b0", "#3a6b73")
            updated += 1
        elif "jacobs hall" in name:
            _set_palette(b, "engineering_concrete", "#cfc8bc", "#ddd7cc", "#8e887e", "#385b70")
            updated += 1
        elif any(k in name for k in ("engineering ii", "powell-focht", "structural and materials", "high bay physics", "center for magnetic recording")):
            _set_palette(b, "engineering_concrete", "#d6cfc2", "#c4bdb0", "#9c7258", "#35536b")
            updated += 1
        elif "cognitive science" in name:
            _set_palette(b, "plaza_stucco_glass", "#dcd4c4", "#c8c0b0", "#9c856e", "#355066")
            updated += 1
        elif any(k in name for k in muir_names):
            _set_palette(b, "brutalist_fins", "#cbc5ba", "#bab4a8", "#969084", "#2c3d4b")
            updated += 1
        elif any(k in name for k in revelle_modern_neutral) or b.get("style") == "revelle_modern":
            _set_palette(b, "revelle_modern", "#e2ddd2", "#ebe7dd", "#c7bfb2", "#345269")
            updated += 1
        elif any(k in name for k in erc_names):
            # Moshe Safdie Mediterranean sand/cream/ochre stucco variation across ERC
            erc_wall = ("#dfd2bc", "#e2d6c2", "#d9c5a6")[idx % 3]
            _set_palette(b, "erc_coastal_stucco", erc_wall, "#ece4d6", "#b87654", "#364f63")
            updated += 1
        elif any(k in name for k in hospital_names):
            _set_palette(b, "hospital_tower", "#eef1f4", "#d4dae0", "#a8b4be", "#45738c")
            updated += 1
        elif "atkinson hall" in name:
            _set_palette(b, "lab_curtainwall", "#dce0e4", "#c2c8ce", "#5d6670", "#395c78", True)
            updated += 1
        elif "skaggs school" in name:
            _set_palette(b, "lab_curtainwall", "#dedad2", "#7d8288", "#9ea4aa", "#3b607a", True)
            updated += 1
        elif any(k in name for k in lab_curtain_names):
            _set_palette(b, "lab_curtainwall", "#d9d6ce", "#c0c3c7", "#8e98a2", "#395d78")
            updated += 1
        elif (
            name in mesa_num_names
            or name in {"a", "b", "d", "e"}
            or any(k in name for k in residential_names)
        ):
            res_wall = ("#dfd5c5", "#d8ccba", "#e2d9c9")[idx % 3]
            _set_palette(b, "campus_residential", res_wall, "#ebe4d8", "#9c7054", "#354d61")
            updated += 1
        elif b.get("style") == "lln_modern":
            # Any remaining unnamed/auxiliary LLN buildings get light warm coastal tones instead of dark slate
            _set_palette(b, "sixth_ntplln", "#e2dbd0", "#cbc4b6", "#a8744a", "#36566e")
            updated += 1

    CAMPUS_PATH.write_text(json.dumps(data, separators=(",", ":")))
    styles = Counter(b["style"] for b in data["buildings"])
    print(f"Updated campus.json: {updated} buildings refined, {len(lm)} landmark keys.")
    print("Style distribution:", dict(styles))


if __name__ == "__main__":
    main()
