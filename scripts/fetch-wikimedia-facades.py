#!/usr/bin/env python3
"""
Fetches real ground-level architectural Wikimedia Commons thumbnails for all 18 UCSD
campus districts/viewpoints and builds a manifest at:
  .cache/ucsd-sources/wikimedia/facades/manifest.json
"""

import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FACADE_DIR = ROOT / ".cache" / "ucsd-sources" / "wikimedia" / "facades"
MANIFEST_PATH = FACADE_DIR / "manifest.json"
UA = "UCSDWalkthroughVerifier/1.0 (https://github.com/ucsd-walkthrough)"

SKIP_WORDS = (
    "protest",
    "strike",
    "uaw",
    "palestine",
    "genocide",
    "divest",
    "graffiti",
    "logo",
    "seal",
    "emblem",
    "bird",
    "flower",
    "squirrel",
    "portrait",
    "keynote",
    "parade",
    "scan",
    "plaque",
    "map",
    "diagram",
    "chart",
    "interior",
    "auditorium_inside",
    "classroom",
    "lab_bench",
    "microscope",
    "stormdrain",
    "stormwater",
    "erosion",
    "swale",
    "concert",
    "graduation",
    "commencement",
    "1704",
    "award",
    "basketball",
    "volleyball",
    "soccer_match",
    "pool_underwater",
    "construction_worker",
    "aerial_plan",
    "floorplan",
    "uci",
    "pisano",
    "dahomean",
    "völkerschau",
    "volkerschau",
    "festival",
    "robot",
    "ceiling",
    "from geisel",
    "san francisco",
    "1894",
    ".pdf",
    ".svg",
    ".webm",
    ".ogv",
)

# 18 verification districts matching scripts/verify-facades.mjs
DISTRICTS = [
    {
        "id": "01-geisel-library",
        "label": "Geisel Library & Library Walk",
        "categories": ["Category:Geisel Library"],
        "queries": ["Geisel Library 1 2019", "Geisel Library 2024", "Geisel Library UC San Diego"],
        "prefer": ["geisel library 1", "geisel library 2024", "geisel library", "library walk"],
    },
    {
        "id": "02-price-center",
        "label": "Price Center & Plaza",
        "categories": ["Category:University of California, San Diego, University Center"],
        "queries": ["Price Center UCSD", "Price Center East UCSD"],
        "prefer": ["price center", "university center"],
    },
    {
        "id": "03-muir-college",
        "label": "John Muir College (APM, HSS, Tioga, Sun God)",
        "categories": ["Category:John Muir College"],
        "queries": ["Applied Physics and Mathematics UCSD", "John Muir College UCSD", "Peterson Hall UC San Diego"],
        "prefer": ["applied physics", "tioga", "tenaya", "john muir college", "sun god"],
    },
    {
        "id": "04-revelle-plaza",
        "label": "Revelle Plaza (Urey, Bonner, Galbraith, Fountain)",
        "categories": ["Category:Revelle College"],
        "queries": ["Urey Hall UCSD", "Galbraith Hall UCSD", "Revelle College UCSD", "Bonner Hall UCSD"],
        "prefer": ["urey hall, ucsd", "urey hall ucsd", "galbraith", "bonner", "revelle"],
    },
    {
        "id": "05-jacobs-fallen-star",
        "label": "Warren Mall (Jacobs Hall & Fallen Star)",
        "categories": ["Category:Jacobs School of Engineering", "Category:Earl Warren College"],
        "queries": ["Fallen Star UCSD", "Earl Warren College UCSD", "Engineering Building Unit 1 UCSD", "Jacobs Hall UC San Diego"],
        "prefer": ["fallen star", "earl warren", "jacobs hall", "ebu"],
    },
    {
        "id": "06-cse-warren",
        "label": "CSE Building, Powell-Focht & Bear",
        "categories": ["Category:Jacobs School of Engineering"],
        "queries": ["Computer Science and Engineering UCSD", "EBU II UCSD", "Charles Lee Powell Structural Systems Laboratory"],
        "prefer": ["computer science", "powell", "ebu ii", "bear"],
    },
    {
        "id": "07-franklin-antonio-atkinson",
        "label": "Franklin Antonio Hall & Atkinson Hall (Calit2)",
        "categories": ["Category:California Institute for Telecommunications and Information Technology"],
        "queries": ["Atkinson Hall UC San Diego", "Calit2 UCSD building", "Qualcomm Institute UCSD", "Franklin Antonio Hall"],
        "prefer": ["atkinson", "qualcomm institute", "franklin antonio", "calit2"],
    },
    {
        "id": "08-salk-institute",
        "label": "Salk Institute Travertine Plaza & Wings",
        "categories": ["Category:Salk Institute for Biological Studies"],
        "queries": ["Salk Institute plaza", "2019 Salk Institute north building", "Salk Institute fountain"],
        "prefer": ["salk institute", "plaza", "north building", "south building", "fountain"],
    },
    {
        "id": "09-sixth-ntplln",
        "label": "Sixth College (NTPLLN: Catalyst, Tapestry, Arts & Humanities)",
        "categories": ["Category:Sixth College"],
        "queries": ["North Torrey Pines Living Learning Neighborhood UCSD", "Sixth College 2024"],
        "prefer": ["sixth college 2024", "north torrey pines", "ntplln", "sixth"],
    },
    {
        "id": "10-marshall-rwn",
        "label": "Marshall College & Ridge Walk North (RWNLLN)",
        "categories": ["Category:Thurgood Marshall College"],
        "queries": ["UCSD RWNLLN", "Peterson Hall UC San Diego", "Thurgood Marshall College UCSD"],
        "prefer": ["rwnlln", "umoja", "peterson", "marshall"],
    },
    {
        "id": "11-seventh-village",
        "label": "Seventh College (The Village East & West)",
        "categories": ["Category:Seventh College", "Category:Village West dormitories"],
        "queries": ["UCSD Village West", "Seventh College at UC San Diego", "The Village at Torrey Pines UCSD"],
        "prefer": ["ucsd village", "seventh college at uc san diego", "village west"],
    },
    {
        "id": "12-rimac-rady-sdsc",
        "label": "RIMAC Arena, Rady School & SDSC",
        "categories": [
            "Category:University of California, San Diego sports venues",
            "Category:University of California, San Diego, Supercomputer Center",
        ],
        "queries": ["RIMAC Arena UCSD", "Rady School of Management UCSD", "San Diego Supercomputer Center"],
        "prefer": ["rimac", "rady", "otterson", "wells fargo", "supercomputer"],
    },
    {
        "id": "13-erc-college",
        "label": "Eleanor Roosevelt College (ERC)",
        "categories": ["Category:Eleanor Roosevelt College"],
        "queries": ["Eleanor Roosevelt College UCSD", "Cafe Ventanas UCSD", "School of Global Policy and Strategy UCSD"],
        "prefer": ["roosevelt", "erc", "global policy", "ventanas"],
    },
    {
        "id": "14-eighth-theatre",
        "label": "Eighth College (TDLLN) & La Jolla Playhouse",
        "categories": ["Category:Eighth College", "Category:La Jolla Playhouse"],
        "queries": ["Eighth Bldg 5 UCSD", "Eighth College UCSD", "La Jolla Playhouse UCSD", "Potiker Theatre UCSD"],
        "prefer": ["eighth", "playhouse", "potiker", "mandell weiss", "wagner"],
    },
    {
        "id": "15-dib-trolley-epstein",
        "label": "Central Campus Trolley, DIB & Epstein Amphitheater",
        "categories": ["Category:UC San Diego Central Campus station"],
        "queries": ["UCSD Central Campus Station", "Design and Innovation Building UCSD", "Epstein Family Amphitheater UCSD"],
        "prefer": ["central campus station", "design", "epstein", "trolley"],
    },
    {
        "id": "16-sme-prebys-center",
        "label": "SME, Conrad Prebys Music Center & Center Hall",
        "categories": [],
        "queries": ["Conrad Prebys Music Center UCSD", "Center Hall UCSD", "Structural and Materials Engineering UCSD"],
        "prefer": ["prebys", "music center", "center hall", "structural"],
    },
    {
        "id": "17-med-brf2-tata",
        "label": "School of Medicine, BRF II & Tata Hall",
        "categories": ["Category:UCSD School of Medicine"],
        "queries": ["Biomedical Sciences Building UCSD", "Biomedical Research Facility UCSD", "Tata Hall UCSD", "Skaggs School of Pharmacy UCSD"],
        "prefer": ["biomedical", "brf", "tata", "skaggs", "pharmacy", "leichtag"],
    },
    {
        "id": "18-east-health-jacobs-med",
        "label": "Jacobs Medical Center, Thornton & ACTRI",
        "categories": ["Category:Jacobs Medical Center", "Category:UC San Diego Health"],
        "queries": ["Jacobs Medical Center UCSD", "Altman Clinical and Translational Research Institute", "Thornton Pavilion UCSD"],
        "prefer": ["jacobs medical", "altman", "thornton", "sulpizio", "moores"],
    },
]


def wm_api(params: dict) -> dict:
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({**params, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_title(t: str) -> bool:
    tl = t.lower()
    if not tl.startswith("file:"):
        return False
    if not any(tl.endswith(ext) for ext in (".jpg", ".jpeg", ".png")):
        return False
    return not any(bad in tl for bad in SKIP_WORDS)


def get_cat_files(cat: str, depth: int = 1) -> list[str]:
    files: list[str] = []
    try:
        res = wm_api({
            "action": "query",
            "list": "categorymembers",
            "cmtitle": cat,
            "cmlimit": 100,
        })
    except Exception:
        return files
    for m in res.get("query", {}).get("categorymembers", []):
        title = m.get("title", "")
        ns = m.get("ns", -1)
        if ns == 6 and clean_title(title):
            files.append(title)
        elif ns == 14 and depth > 0:
            files.extend(get_cat_files(title, depth - 1))
    return files


def search_files(query: str, limit: int = 12) -> list[str]:
    try:
        res = wm_api({
            "action": "query",
            "list": "search",
            "srsearch": query,
            "srnamespace": 6,
            "srlimit": limit,
        })
    except Exception:
        return []
    return [m["title"] for m in res.get("query", {}).get("search", []) if clean_title(m.get("title", ""))]


def score_title(title: str, prefer: list[str]) -> int:
    tl = title.lower()
    score = 0
    for idx, kw in enumerate(prefer):
        if kw in tl:
            score += 20 - idx * 2
    if "panoramio" in tl:
        score -= 2
    if "2019" in tl or "2020" in tl or "202" in tl:
        score += 3
    if "under construction" in tl or "construction" in tl:
        score -= 8
    if "entrance" in tl or "facade" in tl or "plaza" in tl or "from" in tl or "exterior" in tl:
        score += 4
    return score


def fetch_imageinfo(titles: list[str]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for i in range(0, len(titles), 35):
        batch = titles[i : i + 35]
        try:
            res = wm_api({
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "url|size|mime",
                "iiurlwidth": 640,
            })
        except Exception:
            continue
        pages = res.get("query", {}).get("pages", {})
        for p in pages.values():
            title = p.get("title")
            iis = p.get("imageinfo", [])
            if not title or not iis:
                continue
            ii = iis[0]
            w = ii.get("width", 0)
            h = ii.get("height", 0)
            if w < 400 or h < 300:
                continue
            thumb = ii.get("thumburl") or ii.get("url")
            if not thumb:
                continue
            out[title] = {
                "title": title,
                "url": ii.get("url"),
                "thumburl": thumb,
                "width": w,
                "height": h,
            }
        time.sleep(0.15)
    return out


def download_thumb(thumburl: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 2000:
        return True
    for attempt in range(3):
        try:
            req = urllib.request.Request(thumburl, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                data = r.read()
            if len(data) > 2000:
                dest.write_bytes(data)
                return True
        except Exception:
            time.sleep(0.6 * (attempt + 1))
    return False


def main() -> None:
    FACADE_DIR.mkdir(parents=True, exist_ok=True)
    district_candidates: dict[str, list[str]] = {}
    all_titles: list[str] = []

    for d in DISTRICTS:
        cands: list[str] = []
        for cat in d["categories"]:
            cands.extend(get_cat_files(cat, depth=1))
            time.sleep(0.1)
        for q in d["queries"]:
            cands.extend(search_files(q, limit=12))
            time.sleep(0.1)
        # dedup preserving order
        seen = set()
        uniq = []
        for c in cands:
            if c not in seen:
                seen.add(c)
                uniq.append(c)
        uniq.sort(key=lambda t: (-score_title(t, d["prefer"]), t))
        district_candidates[d["id"]] = uniq[:14]
        all_titles.extend(uniq[:14])

    all_titles = list(dict.fromkeys(all_titles))
    print(f"Fetching imageinfo for {len(all_titles)} candidate Wikimedia files...")
    info_map = fetch_imageinfo(all_titles)
    print(f"Valid architectural photos found: {len(info_map)}")

    manifest = {}
    used_globally: set[str] = set()
    total_saved = 0

    for d in DISTRICTS:
        did = d["id"]
        chosen = []
        for title in district_candidates[did]:
            if title not in info_map:
                continue
            # prefer unique photo per district first, allow reuse only if needed
            if title in used_globally and len(chosen) >= 1:
                continue
            info = info_map[title]
            slug = re.sub(r"[^a-z0-9]+", "-", title.lower())[:48].strip("-")
            h = hashlib.sha1(title.encode()).hexdigest()[:8]
            ext = ".png" if title.lower().endswith(".png") else ".jpg"
            fname = f"{did}__{slug}_{h}{ext}"
            dest = FACADE_DIR / fname
            if download_thumb(info["thumburl"], dest):
                used_globally.add(title)
                chosen.append({
                    "title": title,
                    "file": str(dest),
                    "relFile": fname,
                    "url": info["url"],
                    "thumburl": info["thumburl"],
                    "width": info["width"],
                    "height": info["height"],
                })
                total_saved += 1
                time.sleep(0.1)
            if len(chosen) >= 3:
                break

        manifest[did] = {
            "id": did,
            "label": d["label"],
            "photos": chosen,
        }
        print(f"  {did:30s}: {len(chosen)} photos -> {[p['title'] for p in chosen]}")

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2))
    print(f"\nSaved {total_saved} Wikimedia facade photos to {FACADE_DIR}")
    print(f"Manifest written to {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
