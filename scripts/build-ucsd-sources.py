#!/usr/bin/env python3
"""Ingest real USGS 3DEP 1m DTM, USGS LiDAR Point Clouds (EPT), Esri z18 Orthoimagery,
and full OpenStreetMap vectors for UC San Diego, producing:
  - public/data/terrain.bin   (Int16 binary 5m-resolution bare-earth DEM)
  - public/data/terrain.json  (grid metadata)
  - public/data/campus.json   (buildings w/ courtyard holes & LiDAR heights, fixed routes, LiDAR trees, landmarks)
  - public/data/campus-aerial.webp (4096x4096 reprojected ground orthoimagery w/ cleaned building pads)
  - public/data/sources.json  (exact counts & source manifest)
"""

from __future__ import annotations

import concurrent.futures
import hashlib
import io
import json
import math
import os
import re
import time
from pathlib import Path
from typing import Any

import laspy
import numpy as np
import requests
import tifffile
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.ops import unary_union

# ---------------------------------------------------------------------------
# Coordinate system (must stay identical to scripts/fetch-campus.mjs & client)
# ---------------------------------------------------------------------------
ORIGIN_LAT = 32.881116
ORIGIN_LON = -117.237586
COS_LAT = math.cos(math.radians(ORIGIN_LAT))
METERS_PER_LON = 111320.0 * COS_LAT
METERS_PER_LAT = 110540.0

# World terrain & orthoimagery bounds (meters relative to Geisel)
TERRAIN_MIN_X = -1650.0
TERRAIN_MAX_X = 1150.0
TERRAIN_MIN_Z = -1150.0
TERRAIN_MAX_Z = 1250.0
TERRAIN_COLS = 561  # 5.0m spacing across 2800m
TERRAIN_ROWS = 481  # 5.0m spacing across 2400m
TERRAIN_SCALE = 0.02

# Expanded OSM campus fetch bounds (covers all 8 colleges, Gliderport, Scripps edge, Trolley, I-5 edge)
OSM_MIN_LAT = 32.8700
OSM_MAX_LAT = 32.8915
OSM_MIN_LON = -117.2520
OSM_MAX_LON = -117.2255

# 1m LiDAR raster bounds covering campus + bluffs
LIDAR_MIN_X = -1100
LIDAR_MAX_X = 950
LIDAR_MIN_Z = -1100
LIDAR_MAX_Z = 1200
LIDAR_W = LIDAR_MAX_X - LIDAR_MIN_X
LIDAR_H = LIDAR_MAX_Z - LIDAR_MIN_Z

AERIAL_SIZE = 4096

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "public" / "data"
CACHE_DIR = ROOT_DIR / ".cache" / "ucsd-sources"
EPT_CACHE = CACHE_DIR / "ept"
ORTHO_CACHE = CACHE_DIR / "ortho"
OSM_CACHE = CACHE_DIR / "osm"
DEM_CACHE = CACHE_DIR / "dem"
WIKI_CACHE = CACHE_DIR / "wikimedia"

EPT_BASE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_SanDiegoQL2_2014"


def project(lat: float, lon: float) -> tuple[float, float]:
    return (
        (lon - ORIGIN_LON) * METERS_PER_LON,
        -(lat - ORIGIN_LAT) * METERS_PER_LAT,
    )


def unproject(x: float, z: float) -> tuple[float, float]:
    return (
        ORIGIN_LAT - z / METERS_PER_LAT,
        ORIGIN_LON + x / METERS_PER_LON,
    )


def webmercator_to_local_vec(mx: np.ndarray, my: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    lon = (mx / 20037508.342789244) * 180.0
    lat = np.degrees(2.0 * np.arctan(np.exp((my / 20037508.342789244) * math.pi)) - math.pi / 2.0)
    x = (lon - ORIGIN_LON) * METERS_PER_LON
    z = -(lat - ORIGIN_LAT) * METERS_PER_LAT
    return x, z


def local_to_webmercator(x: float, z: float) -> tuple[float, float]:
    lat, lon = unproject(x, z)
    mx = lon * 20037508.342789244 / 180.0
    my = (
        math.log(math.tan((90.0 + lat) * math.pi / 360.0))
        / (math.pi / 180.0)
        * 20037508.342789244
        / 180.0
    )
    return mx, my


def fetch_bytes(url: str, cache_path: Path | None = None, headers: dict[str, str] | None = None, retries: int = 4) -> bytes:
    if cache_path and cache_path.exists() and cache_path.stat().st_size > 0:
        return cache_path.read_bytes()
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            r = requests.get(url, headers=headers or {}, timeout=45)
            if r.status_code == 200:
                data = r.content
                if cache_path:
                    cache_path.parent.mkdir(parents=True, exist_ok=True)
                    cache_path.write_bytes(data)
                return data
            last_err = RuntimeError(f"HTTP {r.status_code} for {url}")
        except Exception as exc:  # noqa: BLE001
            last_err = exc
        time.sleep(0.8 * (attempt + 1))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


# ---------------------------------------------------------------------------
# 1A. USGS 3DEP 1m Bare-Earth DEM -> 5m Int16 binary terrain
# ---------------------------------------------------------------------------
def build_terrain() -> tuple[np.ndarray, float]:
    print("[1/5] Building 5m USGS 3DEP bare-earth terrain...")
    lat_s, lon_w = unproject(TERRAIN_MIN_X, TERRAIN_MAX_Z)
    lat_n, lon_e = unproject(TERRAIN_MAX_X, TERRAIN_MIN_Z)
    pad = 0.002
    min_lon = lon_w - pad
    max_lon = lon_e + pad
    min_lat = lat_s - pad
    max_lat = lat_n + pad

    dem_url = (
        "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
        f"?bbox={min_lon:.6f},{min_lat:.6f},{max_lon:.6f},{max_lat:.6f}"
        "&bboxSR=4326&size=1400,1200&imageSR=4326&format=tiff&pixelType=F32&f=image"
    )
    tif_path = DEM_CACHE / "ucsd_3dep_1400x1200.tif"
    raw_tif = fetch_bytes(dem_url, cache_path=tif_path)
    arr = tifffile.imread(io.BytesIO(raw_tif)).astype(np.float64)
    arr = np.where(np.isfinite(arr) & (arr > -100.0) & (arr < 2000.0), arr, 0.0)
    arr = np.maximum(0.0, arr)

    h_src, w_src = arr.shape[:2]
    xs = np.linspace(TERRAIN_MIN_X, TERRAIN_MAX_X, TERRAIN_COLS)
    zs = np.linspace(TERRAIN_MIN_Z, TERRAIN_MAX_Z, TERRAIN_ROWS)
    gx, gz = np.meshgrid(xs, zs)

    lats = ORIGIN_LAT - gz / METERS_PER_LAT
    lons = ORIGIN_LON + gx / METERS_PER_LON
    fx = np.clip(((lons - min_lon) / (max_lon - min_lon)) * (w_src - 1), 0.0, w_src - 1.0001)
    fy = np.clip(((max_lat - lats) / (max_lat - min_lat)) * (h_src - 1), 0.0, h_src - 1.0001)

    x0 = np.floor(fx).astype(np.int32)
    y0 = np.floor(fy).astype(np.int32)
    x1 = np.minimum(w_src - 1, x0 + 1)
    y1 = np.minimum(h_src - 1, y0 + 1)
    wx = fx - x0
    wy = fy - y0

    elev = (
        (arr[y0, x0] * (1.0 - wx) + arr[y0, x1] * wx) * (1.0 - wy)
        + (arr[y1, x0] * (1.0 - wx) + arr[y1, x1] * wx) * wy
    )
    # Zero out ocean pixels below 0.35m for crisp surf line
    elev = np.where(elev < 0.35, 0.0, elev)

    # Bilinear origin elevation at (0, 0)
    gc = ((0.0 - TERRAIN_MIN_X) / (TERRAIN_MAX_X - TERRAIN_MIN_X)) * (TERRAIN_COLS - 1)
    gr = ((0.0 - TERRAIN_MIN_Z) / (TERRAIN_MAX_Z - TERRAIN_MIN_Z)) * (TERRAIN_ROWS - 1)
    c0, r0 = int(math.floor(gc)), int(math.floor(gr))
    ox, oz = gc - c0, gr - r0
    origin_elev = float(
        round(
            (elev[r0, c0] * (1 - ox) + elev[r0, c0 + 1] * ox) * (1 - oz)
            + (elev[r0 + 1, c0] * (1 - ox) + elev[r0 + 1, c0 + 1] * ox) * oz,
            2,
        )
    )

    rel = elev - origin_elev
    q = np.clip(np.round(rel / TERRAIN_SCALE), -32767, 32767).astype("<i2")
    (OUT_DIR / "terrain.bin").write_bytes(q.tobytes())
    terrain_meta = {
        "cols": TERRAIN_COLS,
        "rows": TERRAIN_ROWS,
        "minX": TERRAIN_MIN_X,
        "maxX": TERRAIN_MAX_X,
        "minZ": TERRAIN_MIN_Z,
        "maxZ": TERRAIN_MAX_Z,
        "originElev": origin_elev,
        "scale": TERRAIN_SCALE,
        "format": "int16-bin",
    }
    (OUT_DIR / "terrain.json").write_text(json.dumps(terrain_meta))
    print(
        f"  Terrain saved: {TERRAIN_COLS}x{TERRAIN_ROWS} (5m grid), originElev={origin_elev}m, "
        f"min={rel.min():.1f}m, max={rel.max():.1f}m"
    )
    return elev, origin_elev


def sample_dtm_grid(dtm_abs: np.ndarray, x: np.ndarray | float, z: np.ndarray | float) -> np.ndarray | float:
    fx = np.clip(((np.asarray(x) - TERRAIN_MIN_X) / (TERRAIN_MAX_X - TERRAIN_MIN_X)) * (TERRAIN_COLS - 1), 0.0, TERRAIN_COLS - 1.0001)
    fz = np.clip(((np.asarray(z) - TERRAIN_MIN_Z) / (TERRAIN_MAX_Z - TERRAIN_MIN_Z)) * (TERRAIN_ROWS - 1), 0.0, TERRAIN_ROWS - 1.0001)
    c0 = np.floor(fx).astype(np.int32)
    r0 = np.floor(fz).astype(np.int32)
    c1 = np.minimum(TERRAIN_COLS - 1, c0 + 1)
    r1 = np.minimum(TERRAIN_ROWS - 1, r0 + 1)
    wx = fx - c0
    wz = fz - r0
    return (
        (dtm_abs[r0, c0] * (1.0 - wx) + dtm_abs[r0, c1] * wx) * (1.0 - wz)
        + (dtm_abs[r1, c0] * (1.0 - wx) + dtm_abs[r1, c1] * wx) * wz
    )


# ---------------------------------------------------------------------------
# 1B. USGS LiDAR Point Clouds (CA_SanDiegoQL2_2014 EPT on S3)
# ---------------------------------------------------------------------------
def ingest_lidar(dtm_abs: np.ndarray) -> dict[str, Any]:
    print("[2/5] Ingesting USGS LiDAR Point Clouds (CA_SanDiegoQL2_2014 EPT)...")
    ept = json.loads(fetch_bytes(f"{EPT_BASE}/ept.json", EPT_CACHE / "ept.json").decode("utf-8"))
    bounds = ept["bounds"]

    x0_3857, y0_3857 = local_to_webmercator(float(LIDAR_MIN_X), float(LIDAR_MAX_Z))
    x1_3857, y1_3857 = local_to_webmercator(float(LIDAR_MAX_X), float(LIDAR_MIN_Z))

    def node_box(d: int, ix: int, iy: int, iz: int) -> tuple[float, float, float, float]:
        sz = (bounds[3] - bounds[0]) / (2**d)
        return (bounds[0] + ix * sz, bounds[1] + iy * sz, bounds[0] + (ix + 1) * sz, bounds[1] + (iy + 1) * sz)

    def hits_campus(d: int, ix: int, iy: int, iz: int) -> bool:
        nx0, ny0, nx1, ny1 = node_box(d, ix, iy, iz)
        return nx1 >= x0_3857 and nx0 <= x1_3857 and ny1 >= y0_3857 and ny0 <= y1_3857

    root_h = json.loads(
        fetch_bytes(f"{EPT_BASE}/ept-hierarchy/0-0-0-0.json", EPT_CACHE / "hier_0-0-0-0.json").decode("utf-8")
    )
    all_h: dict[str, int] = dict(root_h)
    queue = [k for k, v in root_h.items() if v == -1]
    while queue:
        k = queue.pop(0)
        d, ix, iy, iz = map(int, k.split("-"))
        if d > 9 or not hits_campus(d, ix, iy, iz):
            continue
        sub = json.loads(
            fetch_bytes(f"{EPT_BASE}/ept-hierarchy/{k}.json", EPT_CACHE / f"hier_{k}.json").decode("utf-8")
        )
        all_h.update(sub)
        for sk, sv in sub.items():
            if sv == -1:
                sd, six, siy, siz = map(int, sk.split("-"))
                if sd <= 9 and hits_campus(sd, six, siy, siz):
                    queue.append(sk)

    # Collect all nodes depth 0..9 intersecting campus (~14M laser returns at ~1.8m resolution)
    nodes: list[str] = []
    for k, v in all_h.items():
        if v <= 0:
            continue
        d, ix, iy, iz = map(int, k.split("-"))
        if d <= 9 and hits_campus(d, ix, iy, iz):
            nodes.append(k)

    nodes.sort()
    print(f"  Fetching {len(nodes)} EPT LAZ tiles (depths 0..9)...")

    def download_node(key: str) -> Path:
        out_p = EPT_CACHE / f"{key}.laz"
        if not out_p.exists() or out_p.stat().st_size == 0:
            fetch_bytes(f"{EPT_BASE}/ept-data/{key}.laz", out_p)
        return out_p

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        laz_paths = list(pool.map(download_node, nodes))

    # Build 1m rasters:
    # - single_max_hag: max height-above-ground of single/first returns (buildings/bridges)
    # - veg_max_hag: max height-above-ground of non-ground returns (vegetation CHM)
    single_max_hag = np.full((LIDAR_H, LIDAR_W), -1.0, dtype=np.float32)
    all_max_hag = np.full((LIDAR_H, LIDAR_W), -1.0, dtype=np.float32)
    veg_max_hag = np.full((LIDAR_H, LIDAR_W), 0.0, dtype=np.float32)

    total_returns = 0
    for lp in laz_paths:
        las = laspy.read(lp)
        n_pts = len(las.points)
        if n_pts == 0:
            continue
        total_returns += n_pts

        cls = np.asarray(las.classification)
        # Filter out noise (class 7)
        valid = cls != 7
        if not np.any(valid):
            continue

        px_3857 = np.asarray(las.x)[valid]
        py_3857 = np.asarray(las.y)[valid]
        pz = np.asarray(las.z)[valid]
        pcls = cls[valid]
        pret = np.asarray(las.return_number)[valid]
        pnret = np.asarray(las.number_of_returns)[valid]

        lx, lz = webmercator_to_local_vec(px_3857, py_3857)
        in_bounds = (
            (lx >= LIDAR_MIN_X)
            & (lx < LIDAR_MAX_X)
            & (lz >= LIDAR_MIN_Z)
            & (lz < LIDAR_MAX_Z)
        )
        if not np.any(in_bounds):
            continue

        lx = lx[in_bounds]
        lz = lz[in_bounds]
        pz = pz[in_bounds]
        pcls = pcls[in_bounds]
        pret = pret[in_bounds]
        pnret = pnret[in_bounds]

        dtm_z = sample_dtm_grid(dtm_abs, lx, lz)
        hag = (pz - dtm_z).astype(np.float32)

        # Clamp insane atmospheric outliers
        ok = (hag > -3.0) & (hag < 110.0)
        if not np.any(ok):
            continue

        ix = np.floor(lx[ok] - LIDAR_MIN_X).astype(np.int32)
        iz = np.floor(lz[ok] - LIDAR_MIN_Z).astype(np.int32)
        hag = hag[ok]
        pcls = pcls[ok]
        pret = pret[ok]
        pnret = pnret[ok]

        np.maximum.at(all_max_hag, (iz, ix), hag)

        # Single returns (building roofs, solid bridge decks)
        is_single = (pnret == 1) & (pret == 1) & (pcls != 2)
        if np.any(is_single):
            np.maximum.at(single_max_hag, (iz[is_single], ix[is_single]), hag[is_single])

        # Vegetation canopy candidates: non-ground returns (trees often have multiple returns or classes 1/21)
        is_veg = (pcls != 2) & (hag >= 2.8) & (hag <= 46.0)
        if np.any(is_veg):
            np.maximum.at(veg_max_hag, (iz[is_veg], ix[is_veg]), hag[is_veg])

    print(f"  Processed {total_returns:,} real USGS LiDAR laser returns across {len(laz_paths)} EPT nodes")
    return {
        "total_returns": total_returns,
        "nodes_count": len(laz_paths),
        "single_max_hag": single_max_hag,
        "all_max_hag": all_max_hag,
        "veg_max_hag": veg_max_hag,
    }


# ---------------------------------------------------------------------------
# 1C. OpenStreetMap Fetch & Stitching + LiDAR Fusion
# ---------------------------------------------------------------------------
def fetch_osm_elements() -> tuple[dict[int, Any], dict[int, Any], dict[int, Any], int]:
    print("[3/5] Fetching & parsing OpenStreetMap data for expanded UCSD bounds...")
    rows, cols = 4, 4
    nodes: dict[int, Any] = {}
    ways: dict[int, Any] = {}
    rels: dict[int, Any] = {}
    raw_count = 0

    for r in range(rows):
        for c in range(cols):
            b_min_lat = OSM_MIN_LAT + (r / rows) * (OSM_MAX_LAT - OSM_MIN_LAT)
            b_max_lat = OSM_MIN_LAT + ((r + 1) / rows) * (OSM_MAX_LAT - OSM_MIN_LAT)
            b_min_lon = OSM_MIN_LON + (c / cols) * (OSM_MAX_LON - OSM_MIN_LON)
            b_max_lon = OSM_MIN_LON + ((c + 1) / cols) * (OSM_MAX_LON - OSM_MIN_LON)
            cache_file = OSM_CACHE / f"tile_{r}_{c}.json"
            url = (
                "https://api.openstreetmap.org/api/0.6/map.json"
                f"?bbox={b_min_lon:.5f},{b_min_lat:.5f},{b_max_lon:.5f},{b_max_lat:.5f}"
            )
            was_cached = cache_file.exists()
            raw = fetch_bytes(url, cache_file, headers={"User-Agent": "UCSD-Walkthrough-Builder/2.0"})
            data = json.loads(raw.decode("utf-8"))
            els = data.get("elements", [])
            raw_count += len(els)
            for el in els:
                t = el["type"]
                if t == "node":
                    nodes[el["id"]] = el
                elif t == "way":
                    ways[el["id"]] = el
                elif t == "relation":
                    rels[el["id"]] = el
            if not was_cached:
                time.sleep(0.35)

    print(f"  OSM deduplicated: {len(nodes):,} nodes, {len(ways):,} ways, {len(rels):,} relations")
    return nodes, ways, rels, raw_count


def simplify_ring(pts: list[tuple[float, float]], tol: float, closed: bool) -> list[tuple[float, float]]:
    if len(pts) <= (4 if closed else 2):
        return pts
    arr = LineString(pts + [pts[0]] if closed else pts).simplify(tol, preserve_topology=True)
    coords = list(arr.coords)
    if closed and len(coords) >= 4:
        coords.pop()
    return [(round(p[0], 2), round(p[1], 2)) for p in coords]


def stitch_way_segments(segments: list[list[tuple[float, float]]], closed_rings: bool = True, tol: float = 0.25) -> list[list[tuple[float, float]]]:
    """Stitches unordered open/closed polyline segments into continuous rings or chains."""
    pool = [list(seg) for seg in segments if len(seg) >= 2]
    results: list[list[tuple[float, float]]] = []

    def dist(a: tuple[float, float], b: tuple[float, float]) -> float:
        return math.hypot(a[0] - b[0], a[1] - b[1])

    while pool:
        cur = pool.pop(0)
        if closed_rings and len(cur) >= 4 and dist(cur[0], cur[-1]) < tol:
            cur.pop()
            results.append(cur)
            continue

        changed = True
        while changed and pool:
            changed = False
            if closed_rings and len(cur) >= 3 and dist(cur[0], cur[-1]) < tol:
                break
            best_idx = -1
            best_mode = ""
            best_d = tol
            for idx, seg in enumerate(pool):
                d_end_start = dist(cur[-1], seg[0])
                d_end_end = dist(cur[-1], seg[-1])
                d_start_end = dist(cur[0], seg[-1])
                d_start_start = dist(cur[0], seg[0])
                for mode, d in (
                    ("es", d_end_start),
                    ("ee", d_end_end),
                    ("se", d_start_end),
                    ("ss", d_start_start),
                ):
                    if d < best_d:
                        best_d = d
                        best_idx = idx
                        best_mode = mode
            if best_idx >= 0:
                seg = pool.pop(best_idx)
                if best_mode == "es":
                    cur.extend(seg[1:])
                elif best_mode == "ee":
                    cur.extend(reversed(seg[:-1]))
                elif best_mode == "se":
                    cur = seg[:-1] + cur
                elif best_mode == "ss":
                    cur = list(reversed(seg[1:])) + cur
                changed = True

        if closed_rings:
            if len(cur) >= 4 and dist(cur[0], cur[-1]) < max(tol, 1.0):
                cur.pop()
            if len(cur) >= 3:
                results.append(cur)
        else:
            if len(cur) >= 2:
                results.append(cur)
    return results


def poly_area(pts: list[tuple[float, float]]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % n]
        a += x1 * z2 - x2 * z1
    return abs(a) * 0.5


WIKI_UA = "UCSDWalkthroughBuilder/1.0 (https://github.com/ucsd-walkthrough)"


def _hex_to_rgb01(hx: str) -> tuple[float, float, float]:
    h = hx.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0


def _rgb01_to_hex(r: float, g: float, b: float) -> str:
    ri = int(max(0, min(255, round(r * 255.0))))
    gi = int(max(0, min(255, round(g * 255.0))))
    bi = int(max(0, min(255, round(b * 255.0))))
    return f"#{ri:02x}{gi:02x}{bi:02x}"


def _blend_hex(a: str, b: str, t: float) -> str:
    ar, ag, ab = _hex_to_rgb01(a)
    br, bg, bb = _hex_to_rgb01(b)
    return _rgb01_to_hex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t)


def _scale_hex(hx: str, factor: float) -> str:
    r, g, b = _hex_to_rgb01(hx)
    return _rgb01_to_hex(r * factor, g * factor, b * factor)


def _clamp_building_albedo(r: float, g: float, b: float, lum_min: float = 0.62, lum_max: float = 0.85, max_sat: float = 0.25) -> str:
    # Desaturate overly chromatic sky/sunset pixels so facades remain realistic architectural materials
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    mx = max(r, g, b)
    mn = min(r, g, b)
    sat = (mx - mn) / mx if mx > 1e-4 else 0.0
    if sat > max_sat and sat > 1e-4:
        k = max_sat / sat
        r = lum + (r - lum) * k
        g = lum + (g - lum) * k
        b = lum + (b - lum) * k
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if lum < lum_min and lum > 1e-3:
        s = lum_min / lum
        r, g, b = r * s, g * s, b * s
    elif lum > lum_max and lum > 1e-3:
        s = lum_max / lum
        r, g, b = r * s, g * s, b * s
    return _rgb01_to_hex(r, g, b)


def _extract_photo_wall_color(raw_bytes: bytes) -> str | None:
    try:
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except Exception:
        return None
    arr = np.asarray(img, dtype=np.float32) / 255.0
    h, w, _ = arr.shape
    if h < 16 or w < 16:
        return None
    roi = arr[int(h * 0.18) : int(h * 0.78), int(w * 0.10) : int(w * 0.90)].reshape(-1, 3)
    mx = roi.max(axis=1)
    mn = roi.min(axis=1)
    r_, g_, b_ = roi[:, 0], roi[:, 1], roi[:, 2]
    is_sky = (b_ > r_ + 0.08) & (b_ > g_ + 0.02) & (mx > 0.45)
    is_foliage = (g_ > r_ + 0.03) & (g_ > b_ + 0.03)
    is_dark = mx < 0.22
    is_clipped = mn > 0.94
    px = roi[~(is_sky | is_foliage | is_dark | is_clipped)]
    if len(px) < 40:
        return None
    lum = 0.299 * px[:, 0] + 0.587 * px[:, 1] + 0.114 * px[:, 2]
    lo, hi = np.percentile(lum, [45, 88])
    wall_px = px[(lum >= lo) & (lum <= hi)]
    if len(wall_px) < 15:
        wall_px = px
    med = np.median(wall_px, axis=0)
    return _clamp_building_albedo(float(med[0]), float(med[1]), float(med[2]))


def _mw_get(params: dict[str, Any]) -> dict[str, Any]:
    for attempt in range(4):
        time.sleep(0.32 * (attempt + 1))
        resp = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params={**params, "format": "json"},
            headers={"User-Agent": WIKI_UA},
            timeout=25,
        )
        if resp.status_code == 429 or resp.status_code >= 500:
            time.sleep(1.5 * (attempt + 1))
            continue
        resp.raise_for_status()
        return resp.json()
    return {}


def fetch_ucsd_reference_photos() -> dict[str, Any]:
    """Fetches & caches real Wikimedia Commons UCSD building photos & sampled exterior wall colors."""
    print("[3.5/5] Indexing Wikimedia Commons UCSD reference photos & sampling real wall colors...")
    WIKI_CACHE.mkdir(parents=True, exist_ok=True)
    thumbs_dir = WIKI_CACHE / "thumbs"
    thumbs_dir.mkdir(parents=True, exist_ok=True)
    index_path = WIKI_CACHE / "index.json"

    if index_path.exists():
        data = json.loads(index_path.read_text())
        print(
            f"  Loaded cached Wikimedia index: {data['total_images']} reference images, "
            f"{data['total_urls']} source URLs, {len(data['geotagged'])} geo-sampled photos"
        )
        return data

    files_meta: dict[str, dict[str, Any]] = {}
    valid_ext = (".jpg", ".jpeg", ".png", ".webp")

    def add_title(title: str, lat: float | None = None, lon: float | None = None) -> None:
        if not title.lower().endswith(valid_ext):
            return
        low = title.lower()
        if "logo" in low or "seal" in low or "map" in low or "diagram" in low or "poster" in low:
            return
        cur = files_meta.get(title) or {"title": title}
        if lat is not None and lon is not None:
            cur["lat"] = lat
            cur["lon"] = lon
        files_meta[title] = cur

    # 1) Geotagged Wikimedia Commons photos covering all UCSD sectors
    geo_centers = [
        (32.8811, -117.2376, 1800),
        (32.8745, -117.2410, 1000),
        (32.8780, -117.2260, 1000),
        (32.8865, -117.2420, 1000),
    ]
    for glat, glon, grad in geo_centers:
        try:
            res = _mw_get(
                {
                    "action": "query",
                    "list": "geosearch",
                    "gscoord": f"{glat}|{glon}",
                    "gsradius": grad,
                    "gsnamespace": 6,
                    "gslimit": 500,
                }
            )
            for item in res.get("query", {}).get("geosearch", []):
                add_title(item["title"], item.get("lat"), item.get("lon"))
        except Exception as e:
            print(f"  WARN geosearch ({glat},{glon}): {e}")

    # 2) Categorized UCSD building & 8-college Commons photos
    cats = [
        "Category:University of California, San Diego buildings",
        "Category:Geisel Library",
        "Category:University of California, San Diego, University Center",
        "Category:University of California, San Diego sports venues",
        "Category:University of California, San Diego, Supercomputer Center",
        "Category:Jacobs Medical Center",
        "Category:California Institute for Telecommunications and Information Technology",
        "Category:Franklin Antonio Hall",
        "Category:Earl Warren College",
        "Category:Eighth College",
        "Category:Eleanor Roosevelt College",
        "Category:John Muir College",
        "Category:Revelle College",
        "Category:Seventh College",
        "Category:Sixth College",
        "Category:Thurgood Marshall College",
        "Category:UCSD School of Medicine",
        "Category:Scripps Institution of Oceanography",
    ]
    for cat in cats:
        try:
            res = _mw_get(
                {
                    "action": "query",
                    "list": "categorymembers",
                    "cmtitle": cat,
                    "cmtype": "file",
                    "cmlimit": 120,
                }
            )
            for m in res.get("query", {}).get("categorymembers", []):
                add_title(m["title"])
        except Exception as e:
            print(f"  WARN category {cat}: {e}")

    # 3) Batch-fetch thumbnail URLs for indexed files
    titles_list = sorted(files_meta.keys())
    urls_set: set[str] = set()
    for i in range(0, len(titles_list), 45):
        batch = titles_list[i : i + 45]
        try:
            res = _mw_get(
                {
                    "action": "query",
                    "titles": "|".join(batch),
                    "prop": "imageinfo",
                    "iiprop": "url",
                    "iiurlwidth": 240,
                }
            )
            for page in res.get("query", {}).get("pages", {}).values():
                t = page.get("title")
                ii = page.get("imageinfo")
                if not t or not ii or t not in files_meta:
                    continue
                turl = ii[0].get("thumburl") or ii[0].get("url")
                furl = ii[0].get("descriptionurl") or ii[0].get("url") or turl
                if turl:
                    files_meta[t]["thumburl"] = turl
                if furl:
                    files_meta[t]["sourceurl"] = furl
                    urls_set.add(furl)
        except Exception as e:
            print(f"  WARN imageinfo batch {i}: {e}")

    # 4) Download & color-sample geotagged + named building thumbnails (prioritized up to 240 files)
    def priority_key(item: dict[str, Any]) -> tuple[int, str]:
        has_geo = 0 if ("lat" in item and "lon" in item) else 1
        return (has_geo, item["title"])

    candidates = [m for m in sorted(files_meta.values(), key=priority_key) if m.get("thumburl")][:240]
    geotagged_samples: list[dict[str, Any]] = []
    named_samples: dict[str, str] = {}

    def download_and_sample(meta: dict[str, Any]) -> dict[str, Any] | None:
        h = hashlib.md5(meta["title"].encode("utf-8")).hexdigest()[:16]
        cp = thumbs_dir / f"{h}.jpg"
        raw: bytes | None = None
        if cp.exists():
            raw = cp.read_bytes()
        else:
            try:
                time.sleep(0.18)
                r = requests.get(meta["thumburl"], headers={"User-Agent": WIKI_UA}, timeout=15)
                if r.status_code == 200 and len(r.content) > 512:
                    raw = r.content
                    cp.write_bytes(raw)
            except Exception:
                return None
        if not raw:
            return None
        wall_hex = _extract_photo_wall_color(raw)
        if not wall_hex:
            return None
        out = {"title": meta["title"], "wall": wall_hex}
        if "lat" in meta and "lon" in meta:
            wx, wz = project(float(meta["lat"]), float(meta["lon"]))
            out["x"] = round(wx, 1)
            out["z"] = round(wz, 1)
        return out

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for res in pool.map(download_and_sample, candidates):
            if not res:
                continue
            named_samples[res["title"]] = res["wall"]
            if "x" in res and "z" in res:
                geotagged_samples.append(res)

    result = {
        "total_images": len(files_meta),
        "total_urls": len(urls_set) if urls_set else len(files_meta),
        "sampled_count": len(named_samples),
        "geotagged": geotagged_samples,
        "named": named_samples,
    }
    index_path.write_text(json.dumps(result, indent=2))
    print(
        f"  Indexed {result['total_images']} Wikimedia UCSD photos "
        f"({result['sampled_count']} sampled, {len(geotagged_samples)} geotagged)"
    )
    return result


OSM_COLOR_MAP: dict[str, str] = {
    "beige": "#d4c4a8",
    "white": "#e2dfd7",
    "grey": "#bcb9b2",
    "gray": "#bcb9b2",
    "lightgrey": "#cfcdc6",
    "lightgray": "#cfcdc6",
    "darkgrey": "#98948d",
    "darkgray": "#98948d",
    "tan": "#cfb99a",
    "sand": "#d9ccb4",
    "cream": "#dfd7c6",
    "brown": "#9e8670",
    "yellow": "#dcc9a4",
    "red": "#b4735c",
    "orange": "#c98b68",
    "silver": "#c5cad0",
    "black": "#5c6268",
}


def parse_osm_color(val: str | None) -> str | None:
    if not val:
        return None
    low = str(val).strip().lower().split(";")[0]
    if low in OSM_COLOR_MAP:
        return OSM_COLOR_MAP[low]
    if re.fullmatch(r"#[0-9a-f]{6}", low):
        r, g, b = _hex_to_rgb01(low)
        return _clamp_building_albedo(r, g, b, lum_min=0.55, lum_max=0.88, max_sat=0.30)
    return None


def _make_appearance(
    style: str,
    wall: str,
    trim: str | None = None,
    accent: str | None = None,
    glass: str = "#202c36",
    ground_lobby: bool = True,
) -> dict[str, Any]:
    return {
        "style": style,
        "wallColor": wall,
        "trimColor": trim or _scale_hex(wall, 0.90),
        "accentColor": accent or _scale_hex(wall, 0.78),
        "glassColor": glass,
        "groundLobby": ground_lobby,
    }


def _nearest_wiki_wall(cx: float, cz: float, wiki_geo: list[dict[str, Any]], max_dist: float = 55.0) -> str | None:
    best_d = max_dist * max_dist
    best_hex = None
    for s in wiki_geo:
        dx = s["x"] - cx
        dz = s["z"] - cz
        d2 = dx * dx + dz * dz
        if d2 < best_d:
            best_d = d2
            best_hex = s["wall"]
    return best_hex


LA_JOLLA_STUCCO_PALETTE = [
    ("#e6dfd3", "#d4cab9", "#8c745c"),
    ("#ddd3c1", "#ebe4d6", "#7a6450"),
    ("#d4cab9", "#c2b6a3", "#846d58"),
    ("#e2dcd1", "#cfc8bc", "#6e685e"),
    ("#d5d6cb", "#c2c4b8", "#787262"),
    ("#decbb6", "#ece0d1", "#8c6952"),
]


def resolve_building_appearance(
    tags: dict[str, str],
    cx: float,
    cz: float,
    area: float,
    height: float,
    wiki_geo: list[dict[str, Any]],
) -> dict[str, Any]:
    """Resolves real-world calibrated UCSD style + wall/trim/accent/glass colors & ground-lobby flag."""
    name = (tags.get("name") or "").lower()
    btype = (tags.get("building") or "").lower()
    osm_wall = parse_osm_color(tags.get("building:colour") or tags.get("building:facade:colour") or tags.get("colour"))
    osm_mat = (tags.get("building:material") or "").lower()
    h_seed = abs(int(round(cx * 13.7 + cz * 29.3))) % 100

    # --- 1. Parking & Athletics ---
    if btype == "parking" or "parking" in name:
        return _make_appearance("parking_deck", "#c7c2b8", "#b4afa5", "#999389", "#171c22", False)
    if "rimac annex" in name:
        return _make_appearance("athletic_arena", "#c8ccd1", "#ccc7bd", "#9e5342", "#202e3a", True)
    if any(k in name for k in ("rimac", "liontree", "gym", "canyonview", "natatorium", "spanos", "arena", "rec")):
        return _make_appearance("athletic_arena", "#c7cbd0", "#ccc7bd", "#8f969e", "#21303d", True)

    # --- 2. Coastal La Jolla Neighborhood West of N Torrey Pines Rd ---
    if cx < -560 and area < 1600 and not any(
        k in name for k in ("noaa", "salk", "sanford", "estancia", "torrey pines center", "scripps")
    ):
        w, tr, ac = LA_JOLLA_STUCCO_PALETTE[h_seed % len(LA_JOLLA_STUCCO_PALETTE)]
        return _make_appearance("la_jolla_home", w, tr, ac, "#232e38", False)

    # --- 3. Photo-Verified Specific UCSD Campus Icons ---
    if not name and -860 <= cx <= -750 and -725 <= cz <= -600 and height > 12:
        return _make_appearance("brutalist_fins", "#d6cec0", "#bfb5a4", "#8c6544", "#24313d", False)
    if "price center" in name:
        return _make_appearance("plaza_stucco_glass", "#d8c6a8", "#c4b092", "#9e6248", "#25394c", True)
    if "design & innovation" in name:
        return _make_appearance("lln_modern", "#4c5259", "#343940", "#b67c46", "#294154", True)
    if "student services" in name:
        return _make_appearance("plaza_stucco_glass", "#cac7c0", "#b4b1aa", "#8c8578", "#212d38", True)
    if "center hall" in name:
        return _make_appearance("plaza_stucco_glass", "#d2c9b8", "#b8afa0", "#a37b66", "#222e38", True)
    if "warren lecture" in name or "pepper canyon hall" in name:
        return _make_appearance("plaza_stucco_glass", "#cfc5b4", "#b9ae9d", "#9b7e68", "#222d37", True)
    if "music center" in name:
        return _make_appearance("plaza_stucco_glass", "#cbc5ba", "#b5afa4", "#9c744c", "#1d2730", True)
    if "wonga" in name or "student success" in name or "faculty club" in name or "international center" in name:
        return _make_appearance("plaza_stucco_glass", "#d0c8ba", "#b5aea0", "#8f877b", "#202b35", True)

    if "jacobs hall" in name:
        return _make_appearance("engineering_concrete", "#d4c8b2", "#bfb29b", "#a86b4c", "#1e2a36", True)
    if "engineering ii" in name or "magnetic recording" in name:
        return _make_appearance("engineering_concrete", "#d4c8b2", "#bfb29b", "#a86b4c", "#1e2a36", True)
    if "computer science" in name:
        return _make_appearance("engineering_concrete", "#d4c8b2", "#bfb29b", "#a86b4c", "#1e2a36", True)
    if "structural" in name or "high bay" in name:
        return _make_appearance("engineering_concrete", "#d4c8b2", "#bfb29b", "#a86b4c", "#1e2a36", True)
    if "bioengineering" in name:
        return _make_appearance("engineering_concrete", "#d4c8b2", "#bfb29b", "#a86b4c", "#1e2a36", True)

    if "franklin antonio" in name:
        return _make_appearance("lab_curtainwall", "#dcd3c6", "#c7bdb0", "#b89c78", "#22313e", True)
    if "tata" in name:
        return _make_appearance("lab_curtainwall", "#d9d4ca", "#c4bfb5", "#b8bec4", "#223240", True)
    if "atkinson hall" in name or "calit2" in name:
        return _make_appearance("lab_curtainwall", "#cbc8c0", "#b3b1aa", "#969ea6", "#233240", True)
    if "supercomputer" in name:
        return _make_appearance("lab_curtainwall", "#c2c6c5", "#a7acac", "#8c9498", "#202e3a", True)

    if "jacobs medical" in name:
        return _make_appearance("hospital_tower", "#dfe2e5", "#c8cdd2", "#99a5b2", "#2c425a", True)
    if "va medical" in name or "thornton" in name or "hyatt" in name or "sulpizio" in name or "shiley" in name:
        w = "#d4c8ba" if "hyatt" in name else "#d8d4ca"
        return _make_appearance("hospital_tower", w, _scale_hex(w, 0.89), "#9ca2a8", "#243342", True)

    # --- 4. College & Neighborhood Architectural Archetypes ---
    # Eleanor Roosevelt College & Estancia
    if (
        "estancia" in name
        or "international house" in name
        or "ventanas" in name
        or "cuzco" in name
        or "geneva" in name
        or "kathmandu" in name
        or "mesa verde" in name
        or "great hall" in name
        or "middle earth" in name
        or any(k in name for k in ("africa hall", "asante", "asia hall", "europe hall", "latin america", "middle east", "north america", "earth hall", "oceania"))
        or (-565 <= cx <= -255 and -640 <= cz <= -340 and "pangea" not in name and "supercomputer" not in name and "rimac" not in name)
    ):
        w = osm_wall if osm_wall else "#d3c4ae"
        return _make_appearance("erc_coastal_stucco", w if osm_wall else "#d9c2a3", "#ece1cf", "#b56a49", "#232f3a", True)

    # Ridge Walk North / Marshall LLN & Pepper Canyon West
    if any(k in name for k in ("alianza", "umoja", "coalition", "ridge walk", "pepper canyon west")) or (-320 <= cx <= -185 and -230 <= cz <= -20):
        return _make_appearance("lln_modern", "#d5c3b6", "#5a5552", "#b38270", "#202d38", True)

    # Eighth College & Theatre District LLN
    if any(k in name for k in ("sankofa", "pulse", "azad", "survivance", "eighth", "theatre district", "potiker", "mandell weiss", "wagner dance", "pod")) or (-540 <= cx <= -200 and 860 <= cz <= 1180):
        return _make_appearance("lln_modern", "#d8d3cb", "#4e5358", "#b07c62", "#1f2c38", True)

    # Sixth College NTPLLN & Design/Innovation
    if (
        any(k in name for k in ("sixth", "mosaic", "catalyst", "tapestry", "kaleidoscope", "north torrey pines", "craft center", "design & innovation", "social sciences public"))
        or (-560 <= cx <= -315 and -40 <= cz <= 185)
        or (340 <= cx <= 520 and 220 <= cz <= 420)
    ):
        return _make_appearance("lln_modern", "#dad5cb", "#52565c", "#a87a4e", "#1f2d38", True)

    # Muir College Brutalist Concrete Icons
    if (
        any(k in name for k in ("applied physics", "peterson", "mandeville", "solis", "tioga", "tenaya", "tamarack", "tuolumne", "muir", "sequoyah", "humanities and social", "humanities & social", "student center", "biology"))
        or (-560 <= cx <= -170 and 185 <= cz <= 465 and "gym" not in name and "sun god" not in name)
    ):
        return _make_appearance("brutalist_fins", "#c8c2b7", "#b0a99d", "#8e877c", "#1f2933", True)

    # Revelle College Mid-Century Modern Concrete & Cognitive Science
    if (
        any(k in name for k in ("revelle", "york", "urey", "mayer", "bonner", "pacific hall", "galbraith", "argo", "blake", "fleet", "atlantis", "galileo", "kepler", "challenger", "discovery", "beagle", "cognitive", "social sciences research"))
        or (-530 <= cx <= -175 and 500 <= cz <= 860)
    ):
        return _make_appearance("revelle_modern", "#dbd6cb", "#c2bdb2", "#3b8fa3", "#223444", True)

    # Seventh College & Village West
    if "seventh" in name or "village west" in name or (-560 <= cx <= -260 and -960 <= cz <= -640):
        return _make_appearance("campus_residential", "#c9c8be", "#b0b0a6", "#9c967a", "#212e38", True)

    # Research / Medical / Scripps Lab Curtain Walls
    if (
        any(k in name for k in ("clinical", "natural science", "biomed", "halicioglu", "scripp", "lewin", "keck", "cellular", "medical", "hospital", "sanford", "noaa", "salk", "qualcomm", "spinal cord", "stein", "leichtag", "skaggs", "pharmacy", "biotech"))
        or (cx > 580 and area > 1200)
    ):
        w = "#d5d2ca" if (h_seed % 2 == 0) else "#cbd0d4"
        return _make_appearance("lab_curtainwall", w, _scale_hex(w, 0.88), "#9ca4ab", "#223242", True)

    # Marshall / Warren Apartments / Mesa / Miramar / Rita Atkinson / Keeling Residential
    if (
        btype in ("apartments", "dormitory", "residential", "house")
        or any(k in name for k in ("hall", "house", "village", "mesa", "miramar", "arbor", "oceanview", "college", "residence", "apartments", "rita atkinson", "keeling", "brennan", "black", "douglas", "harlan", "goldberg", "stewart", "frankfurter", "matthews", "rya", "vela", "viento"))
        or (-550 <= cx <= -270 and -340 <= cz <= -40)
        or (280 <= cx <= 640 and -380 <= cz <= 120)
    ):
        if osm_wall:
            w = osm_wall
        elif "marshall" in name:
            w = "#c5c1b8"
        elif cz < 150 and cx > 250:
            w = "#d4c9b8"
        else:
            w = "#ccc6bc"
        lobby = "keeling" in name or "rya" in name or "vela" in name or "viento" in name
        return _make_appearance("campus_residential", w, _scale_hex(w, 0.87), "#8d8579", "#212d38", lobby)

    # --- 5. Remaining Institutional Buildings: OSM Tags -> Nearest Geotagged Photo Blend -> Sector Default ---
    if "glass" in osm_mat:
        base_style, base_wall, base_acc, base_glass = "lab_curtainwall", "#cfd3d6", "#969ea6", "#223242"
    elif "stucco" in osm_mat:
        base_style, base_wall, base_acc, base_glass = "erc_coastal_stucco", "#d4cab8", "#9e856c", "#222f3a"
    elif "concrete" in osm_mat:
        base_style, base_wall, base_acc, base_glass = "engineering_concrete", "#ccc6b9", "#989185", "#202b35"
    elif cx > 120:
        base_style, base_wall, base_acc, base_glass = ("lab_curtainwall" if area > 1400 else "engineering_concrete"), "#d0ccc2", "#9ca0a4", "#21303d"
    elif cz > 450:
        base_style, base_wall, base_acc, base_glass = "revelle_modern", "#d4d0c6", "#8c8f92", "#1f2b35"
    elif cz < -200:
        base_style, base_wall, base_acc, base_glass = "campus_residential", "#cec7ba", "#91887c", "#212d38"
    else:
        base_style, base_wall, base_acc, base_glass = "plaza_stucco_glass", "#d2cab8", "#99897a", "#202c36"

    if osm_wall:
        base_wall = osm_wall
    else:
        photo_hex = _nearest_wiki_wall(cx, cz, wiki_geo, 55.0)
        if photo_hex:
            base_wall = _blend_hex(base_wall, photo_hex, 0.45)

    # Subtle +/-3.5% natural tonal diversity across adjacent unnamed halls
    shift = 0.965 + (h_seed / 100.0) * 0.07
    base_wall = _scale_hex(base_wall, shift)
    return _make_appearance(base_style, base_wall, _scale_hex(base_wall, 0.88), base_acc, base_glass, area > 450 and height >= 7.0)


def parse_osm_height(tags: dict[str, str]) -> float | None:
    if tags.get("height"):
        import re
        m = re.search(r"[\d.]+", str(tags["height"]))
        if m:
            val = float(m.group(0))
            if 2.0 <= val <= 140.0:
                return val
    if tags.get("building:levels"):
        try:
            lvl = float(str(tags["building:levels"]).split(";")[0])
            if 0.5 <= lvl <= 45:
                return round(lvl * 3.7 + 1.2, 1)
        except ValueError:
            pass
    return None


def parse_osm_min_height(tags: dict[str, str]) -> float | None:
    if tags.get("min_height"):
        import re
        m = re.search(r"[\d.]+", str(tags["min_height"]))
        if m:
            val = float(m.group(0))
            if 0.5 <= val <= 80.0:
                return round(val, 1)
    if tags.get("building:min_level"):
        try:
            lvl = float(str(tags["building:min_level"]).split(";")[0])
            if lvl >= 1.0:
                return round(lvl * 3.7, 1)
        except ValueError:
            pass
    return None


def lidar_building_profile(
    poly: list[tuple[float, float]],
    holes: list[list[tuple[float, float]]],
    single_hag: np.ndarray,
    all_hag: np.ndarray,
    allow_upper_tier: bool,
) -> dict[str, Any]:
    try:
        shp = Polygon(poly, holes)
        if not shp.is_valid:
            shp = shp.buffer(0)
        if shp.is_empty:
            return {"h": None, "px": 0}
    except Exception:
        return {"h": None, "px": 0}

    eroded = shp.buffer(-1.0) if shp.area > 65.0 else shp.buffer(-0.35)
    if eroded.is_empty:
        eroded = shp

    minx, minz, maxx, maxz = eroded.bounds
    ix0 = max(0, int(math.floor(minx)) - LIDAR_MIN_X)
    ix1 = min(LIDAR_W - 1, int(math.ceil(maxx)) - LIDAR_MIN_X)
    iz0 = max(0, int(math.floor(minz)) - LIDAR_MIN_Z)
    iz1 = min(LIDAR_H - 1, int(math.ceil(maxz)) - LIDAR_MIN_Z)
    if ix1 < ix0 or iz1 < iz0:
        return {"h": None, "px": 0}

    bw = ix1 - ix0 + 1
    bh = iz1 - iz0 + 1
    img = Image.new("L", (bw, bh), 0)
    draw = ImageDraw.Draw(img)

    def draw_geom(g: Any) -> None:
        if isinstance(g, MultiPolygon):
            for sub in g.geoms:
                draw_geom(sub)
        elif isinstance(g, Polygon):
            ext = [(x - LIDAR_MIN_X - ix0, z - LIDAR_MIN_Z - iz0) for x, z in g.exterior.coords]
            if len(ext) >= 3:
                draw.polygon(ext, fill=1)
            for hole in g.interiors:
                hc = [(x - LIDAR_MIN_X - ix0, z - LIDAR_MIN_Z - iz0) for x, z in hole.coords]
                if len(hc) >= 3:
                    draw.polygon(hc, fill=0)

    draw_geom(eroded)
    mask = np.asarray(img, dtype=bool)
    if not np.any(mask):
        return {"h": None, "px": 0}

    grid = single_hag[iz0 : iz1 + 1, ix0 : ix1 + 1]
    vals = grid[mask & (grid >= 2.6)]
    if len(vals) < 5:
        grid = all_hag[iz0 : iz1 + 1, ix0 : ix1 + 1]
        vals = grid[mask & (grid >= 2.6)]
    if len(vals) < 4:
        return {"h": None, "px": int(len(vals))}

    p25, p55, p65, p85, p92 = [float(x) for x in np.percentile(vals, [25, 55, 65, 85, 92])]
    pitch_span = max(0.0, p92 - p25)

    upper_tier = None
    if allow_upper_tier and shp.area >= 900.0 and (p92 - p55) >= 3.2 and len(vals) >= 80:
        high_mask = mask & (grid >= p55 + 2.4)
        high_mask = ndimage.binary_opening(high_mask, structure=np.ones((3, 3)))
        high_mask = ndimage.binary_closing(high_mask, structure=np.ones((3, 3)))
        labeled, n_comp = ndimage.label(high_mask)
        if n_comp >= 1:
            sizes = np.bincount(labeled.ravel())[1:]
            best_lbl = int(np.argmax(sizes)) + 1
            comp_area = int(sizes[best_lbl - 1])
            if 120 <= comp_area <= 0.65 * float(np.sum(mask)):
                cy_idx, cx_idx = np.where(labeled == best_lbl)
                pts_local = [(float(x + ix0 + LIDAR_MIN_X) + 0.5, float(z + iz0 + LIDAR_MIN_Z) + 0.5) for z, x in zip(cy_idx, cx_idx)]
                try:
                    from shapely.geometry import MultiPoint
                    hull = MultiPoint(pts_local).convex_hull
                    mrr = hull.minimum_rotated_rectangle.intersection(shp.buffer(-0.2))
                    if isinstance(mrr, MultiPolygon):
                        mrr = max(mrr.geoms, key=lambda g: g.area)
                    if isinstance(mrr, Polygon) and mrr.area >= 90.0:
                        u_coords = [[round(p[0], 1), round(p[1], 1)] for p in list(mrr.exterior.coords)[:-1]]
                        if len(u_coords) >= 3:
                            upper_h = float(np.percentile(grid[labeled == best_lbl], 80))
                            upper_tier = {"poly": u_coords, "height": round(min(95.0, upper_h), 1)}
                except Exception:
                    pass

    main_h = p65 if upper_tier is not None else p85
    return {
        "h": round(min(95.0, max(3.2, main_h)), 1),
        "px": int(len(vals)),
        "pitch": round(pitch_span, 2),
        "upperTier": upper_tier,
    }


def curated_height_fallback(name: str, area: float) -> float:
    ln = name.lower()
    if "jacobs hall" in ln:
        return 28.0
    if "tioga" in ln or "tenaya" in ln:
        return 35.0
    if "catalyst" in ln or "tapestry" in ln or "kaleidoscope" in ln:
        return 30.0
    if "mosaic" in ln:
        return 27.0
    if "atkinson hall" in ln or "franklin antonio" in ln:
        return 24.5
    if "tata" in ln or "bioengineering" in ln:
        return 22.0
    if "rimac" in ln:
        return 20.5
    if "price center" in ln:
        return 17.5
    if "parking" in ln:
        return 18.5
    if "applied physics" in ln:
        return 28.0
    if area > 3500:
        return 17.5
    if area > 1400:
        return 14.0
    if area > 500:
        return 11.2
    return 8.5


def build_campus_vector_data(
    nodes: dict[int, Any],
    ways: dict[int, Any],
    rels: dict[int, Any],
    lidar: dict[str, Any],
    dtm_abs: np.ndarray,
    wiki_refs: dict[str, Any],
) -> tuple[dict[str, Any], list[Polygon], list[Polygon], list[Polygon], dict[str, int]]:
    print("[4/5] Fusing OSM geometry with USGS LiDAR heights & photo-calibrated building facades...")

    def way_coords(w: dict[str, Any]) -> list[tuple[float, float]]:
        pts: list[tuple[float, float]] = []
        for nid in w.get("nodes", []):
            nd = nodes.get(nid)
            if nd is not None:
                pts.append(project(nd["lat"], nd["lon"]))
        return pts

    # Track ways consumed by multipolygons so we don't duplicate them
    consumed_building_way_ids: set[int] = set()
    consumed_area_way_ids: set[int] = set()
    raw_buildings: list[dict[str, Any]] = []
    raw_parts: list[dict[str, Any]] = []

    def add_poly_entry(
        target: list[dict[str, Any]],
        outer: list[tuple[float, float]],
        holes: list[list[tuple[float, float]]],
        tags: dict[str, str],
        is_part: bool = False,
    ) -> None:
        simp_outer = simplify_ring(outer, 0.3, True)
        if len(simp_outer) < 3 or poly_area(simp_outer) < 12.0:
            return
        simp_holes: list[list[tuple[float, float]]] = []
        for h in holes:
            sh = simplify_ring(h, 0.3, True)
            if len(sh) >= 3 and poly_area(sh) >= 12.0:
                simp_holes.append(sh)

        # Validate & orient polygon cleanly with shapely
        try:
            shp = Polygon(simp_outer, simp_holes)
            if not shp.is_valid:
                shp = shp.buffer(0)
            if shp.is_empty or shp.area < 12.0:
                return
            if isinstance(shp, MultiPolygon):
                shp = max(shp.geoms, key=lambda g: g.area)
            ext_coords = [(round(p[0], 1), round(p[1], 1)) for p in list(shp.exterior.coords)[:-1]]
            hole_coords = [
                [(round(p[0], 1), round(p[1], 1)) for p in list(ring.coords)[:-1]]
                for ring in shp.interiors
                if len(ring.coords) >= 4
            ]
        except Exception:
            ext_coords = [(round(p[0], 1), round(p[1], 1)) for p in simp_outer]
            hole_coords = [[(round(p[0], 1), round(p[1], 1)) for p in h] for h in simp_holes]

        if len(ext_coords) < 3:
            return
        target.append(
            {
                "tags": tags,
                "poly": ext_coords,
                "holes": hole_coords,
                "area": poly_area(ext_coords),
                "is_part": is_part,
            }
        )

    # 1) Multipolygon relations (buildings, building:parts, and areas)
    areas: list[dict[str, Any]] = []
    for rel in rels.values():
        tags = rel.get("tags") or {}
        if tags.get("type") != "multipolygon":
            continue
        outer_segs: list[list[tuple[float, float]]] = []
        inner_segs: list[list[tuple[float, float]]] = []
        member_way_ids: list[int] = []
        for m in rel.get("members", []):
            if m.get("type") != "way":
                continue
            w = ways.get(m.get("ref"))
            if not w:
                continue
            pts = way_coords(w)
            if len(pts) < 2:
                continue
            member_way_ids.append(w["id"])
            if m.get("role") == "inner":
                inner_segs.append(pts)
            else:
                outer_segs.append(pts)

        if not outer_segs:
            continue
        outers = stitch_way_segments(outer_segs, closed_rings=True)
        inners = stitch_way_segments(inner_segs, closed_rings=True)

        if tags.get("building") or tags.get("building:part"):
            is_part = bool(tags.get("building:part") and not tags.get("building"))
            consumed_building_way_ids.update(member_way_ids)
            for out_ring in outers:
                out_shp = Polygon(out_ring)
                matched_holes = [
                    inr for inr in inners if len(inr) >= 3 and out_shp.contains(Polygon(inr).representative_point())
                ]
                add_poly_entry(raw_parts if is_part else raw_buildings, out_ring, matched_holes, tags, is_part=is_part)
        else:
            # Area multipolygon (lawns, forests, plazas)
            lname = (tags.get("name") or "").lower()
            akind = classify_area_kind(tags, lname)
            if akind:
                consumed_area_way_ids.update(member_way_ids)
                for out_ring in outers:
                    sr = simplify_ring(out_ring, 0.7, True)
                    if len(sr) >= 3 and poly_area(sr) >= 40.0:
                        areas.append(
                            {
                                "kind": akind,
                                "name": tags.get("name") or None,
                                "poly": [(round(p[0], 1), round(p[1], 1)) for p in sr],
                            }
                        )

    # 2) Simple building and building:part ways
    for wid, w in ways.items():
        if wid in consumed_building_way_ids:
            continue
        tags = w.get("tags") or {}
        if not (tags.get("building") or tags.get("building:part")):
            continue
        pts = way_coords(w)
        if len(pts) < 4:
            continue
        if math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.5:
            pts = pts[:-1]
        if len(pts) < 3:
            continue
        is_part = bool(tags.get("building:part") and not tags.get("building"))
        add_poly_entry(raw_parts if is_part else raw_buildings, pts, [], tags, is_part=is_part)

    # 3) Merge building:part children with parent building footprints
    part_shps = []
    for p in raw_parts:
        try:
            s = Polygon(p["poly"], p["holes"])
            if not s.is_valid:
                s = s.buffer(0)
            part_shps.append((p, s))
        except Exception:
            pass

    final_raw_buildings: list[dict[str, Any]] = []
    used_parts: set[int] = set()
    for b in raw_buildings:
        lname = (b["tags"].get("name") or "").lower()
        try:
            bshp = Polygon(b["poly"], b["holes"])
            if not bshp.is_valid:
                bshp = bshp.buffer(0)
        except Exception:
            final_raw_buildings.append(b)
            continue

        # Keep hero landmarks excluded cleanly, and consume any child building:part inside them
        if lname in ("geisel library", "fallen star") or "epstein family amphitheater" in lname:
            for idx, (_p, pshp) in enumerate(part_shps):
                if idx in used_parts or pshp.is_empty:
                    continue
                if bshp.intersects(pshp) and bshp.intersection(pshp).area > pshp.area * 0.45:
                    used_parts.add(idx)
            final_raw_buildings.append(b)
            continue

        children = []
        cover_area = 0.0
        for idx, (p, pshp) in enumerate(part_shps):
            if idx in used_parts or pshp.is_empty:
                continue
            if not bshp.intersects(pshp):
                continue
            inter_a = bshp.intersection(pshp).area
            if inter_a > pshp.area * 0.45:
                children.append((idx, p))
                cover_area += inter_a

        if len(children) >= 2 and cover_area >= bshp.area * 0.45:
            for idx, p in children:
                used_parts.add(idx)
                merged_tags = dict(b["tags"])
                merged_tags.update(p["tags"])
                p_copy = dict(p)
                p_copy["tags"] = merged_tags
                final_raw_buildings.append(p_copy)
        else:
            final_raw_buildings.append(b)

    # Also include standalone significant building:parts not inside any parent
    for idx, (p, _) in enumerate(part_shps):
        if idx not in used_parts and p["area"] >= 45.0:
            final_raw_buildings.append(p)

    # 4) Resolve LiDAR + OSM heights and photo-calibrated appearances for every building
    wiki_geo = wiki_refs.get("geotagged", [])
    buildings_out: list[dict[str, Any]] = []
    bldg_footprints: list[Polygon] = []
    lidar_height_count = 0

    for b in final_raw_buildings:
        tags = b["tags"]
        name = tags.get("name") or ""
        lname = name.lower()
        skip_hero = lname in ("geisel library", "fallen star") or "epstein family amphitheater" in lname
        if tags.get("location") == "underground" or (tags.get("layer") and int(float(tags["layer"])) < 0 and not tags.get("building")):
            continue

        cx = sum(p[0] for p in b["poly"]) / len(b["poly"])
        cz = sum(p[1] for p in b["poly"]) / len(b["poly"])
        osm_h = parse_osm_height(tags)
        min_h = parse_osm_min_height(tags)
        app = resolve_building_appearance(tags, cx, cz, b["area"], osm_h or 10.0, wiki_geo)
        style = app["style"]
        allow_upper = (
            not skip_hero
            and style not in ("parking_deck", "la_jolla_home", "erc_coastal_stucco", "athletic_arena")
            and b["area"] >= 900.0
        )
        prof = lidar_building_profile(
            b["poly"], b["holes"], lidar["single_max_hag"], lidar["all_max_hag"], allow_upper
        )
        lidar_h = prof["h"]
        px_cnt = prof["px"]

        # Fuse LiDAR & OSM height
        if tags.get("height") and osm_h is not None:
            height = lidar_h if (lidar_h is not None and px_cnt >= 10 and abs(lidar_h - osm_h) <= osm_h * 0.2) else osm_h
            if lidar_h is not None and height == lidar_h:
                lidar_height_count += 1
        elif osm_h is not None:
            # Handle post-2015 new construction where 2015 LiDAR is much shorter than OSM levels
            if lidar_h is not None and px_cnt >= 6 and 0.70 * osm_h <= lidar_h <= 1.45 * osm_h:
                height = lidar_h
                lidar_height_count += 1
            else:
                height = osm_h
        elif lidar_h is not None and px_cnt >= 5:
            height = lidar_h
            lidar_height_count += 1
        else:
            height = curated_height_fallback(name, b["area"])

        entry: dict[str, Any] = {
            "style": style,
            "wallColor": app["wallColor"],
            "trimColor": app["trimColor"],
            "accentColor": app["accentColor"],
            "glassColor": app["glassColor"],
            "groundLobby": bool(app["groundLobby"]),
            "height": round(height, 1),
            "poly": [[p[0], p[1]] for p in b["poly"]],
        }
        if name:
            entry["name"] = name
        if b["holes"]:
            entry["holes"] = [[[p[0], p[1]] for p in h] for h in b["holes"]]
        if min_h is not None:
            entry["minHeight"] = min_h
        if skip_hero:
            entry["skipHero"] = True
        if not skip_hero:
            if "rimac arena" in lname:
                entry["roof"] = "vault"
            elif style in ("la_jolla_home", "erc_coastal_stucco") or (style == "campus_residential" and b["area"] < 900.0 and height < 14.0):
                entry["roof"] = "hipped"
                pitch = float(prof.get("pitch") or 0.0)
                entry["roofRise"] = round(max(1.5, min(3.0, pitch if pitch > 0.8 else 2.1)), 1)
            elif prof.get("upperTier") and prof["upperTier"]["height"] > height + 2.4:
                entry["upperTier"] = prof["upperTier"]
        buildings_out.append(entry)

        if not skip_hero and (min_h is None or min_h < 2.0):
            try:
                fp = Polygon(b["poly"], b["holes"])
                if not fp.is_valid:
                    fp = fp.buffer(0)
                if not fp.is_empty:
                    bldg_footprints.append(fp)
            except Exception:
                pass

    # 5) Roads, pedestrian spines, walkways, stairs, cycleways, trolley, and areas
    roads_out: list[dict[str, Any]] = []
    snake_segments: list[list[tuple[float, float]]] = []
    trolley_segments: list[list[tuple[float, float]]] = []
    road_buffers: list[Polygon] = []
    clear_area_polys: list[Polygon] = []
    raw_osm_trees: list[tuple[float, float, dict[str, str]]] = []
    seen_tree_keys: set[str] = set()

    pedestrian_spine_names = (
        "library walk",
        "ridge walk",
        "rupertus lane",
        "lyman lane",
        "warren mall",
        "myers walk",
        "matthews lane",
        "scholars walk",
    )

    for wid, w in ways.items():
        tags = w.get("tags") or {}
        if tags.get("building") or tags.get("building:part"):
            continue
        pts = way_coords(w)
        if len(pts) < 2:
            continue

        # Exclude underground tunnels, indoor corridors, elevators, and proposed paths
        tunnel = (tags.get("tunnel") or "").lower()
        indoor = (tags.get("indoor") or "").lower()
        loc = (tags.get("location") or "").lower()
        layer_val = 0
        if tags.get("layer"):
            try:
                layer_val = int(float(str(tags["layer"]).split(";")[0]))
            except ValueError:
                layer_val = 0
        if tunnel in ("yes", "building_passage", "culvert") or indoor == "yes" or loc == "underground" or layer_val < 0:
            continue

        lname = (tags.get("name") or "").lower()

        if lname == "snake path" and tags.get("highway") in ("footway", "path", "pedestrian"):
            snake_segments.append(pts)
            continue

        # Blue Line Trolley tracks
        if tags.get("railway") == "light_rail":
            trolley_segments.append(pts)
            continue

        # Highways
        hw_tag = (tags.get("highway") or "").lower()
        if hw_tag:
            if hw_tag in ("corridor", "elevator", "proposed", "construction", "raceway"):
                continue

            is_closed = len(pts) >= 4 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.6
            if is_closed and (tags.get("area") == "yes" or hw_tag == "pedestrian"):
                ring = simplify_ring(pts[:-1], 0.5, True)
                if len(ring) >= 3 and poly_area(ring) > 30.0:
                    areas.append(
                        {
                            "kind": "plaza",
                            "name": tags.get("name") or None,
                            "poly": [[round(p[0], 1), round(p[1], 1)] for p in ring],
                        }
                    )
                continue

            is_bridge = (tags.get("bridge") or "").lower() in ("yes", "viaduct", "boardwalk") or layer_val > 0
            kind: str | None = None
            width = 4.0

            if hw_tag in ("trunk", "primary", "secondary"):
                kind = "arterial"
                width = parse_road_width(tags, default_w=14.0, per_lane=3.5)
            elif hw_tag in ("tertiary", "unclassified", "residential", "primary_link", "secondary_link", "tertiary_link"):
                kind = "campus_road"
                width = parse_road_width(tags, default_w=8.4, per_lane=3.3)
            elif hw_tag == "service":
                svc = (tags.get("service") or "").lower()
                if svc == "parking_aisle":
                    continue
                kind = "service"
                width = parse_road_width(tags, default_w=4.0, per_lane=3.2)
            elif hw_tag == "pedestrian" or any(sn in lname for sn in pedestrian_spine_names):
                kind = "pedestrian"
                if "library walk" in lname:
                    width = 12.2
                elif "ridge walk" in lname:
                    width = 6.8
                elif "warren mall" in lname or "rupertus" in lname or "lyman" in lname:
                    width = 6.0
                else:
                    width = parse_road_width(tags, default_w=6.2, per_lane=3.0)
            elif hw_tag == "steps":
                kind = "steps"
                width = 3.2
            elif hw_tag == "cycleway":
                kind = "cycleway"
                width = parse_road_width(tags, default_w=2.8, per_lane=2.8)
            elif hw_tag in ("footway", "path"):
                kind = "footway"
                width = 2.4

            if kind:
                simp = simplify_ring(pts, 0.45, False)
                if len(simp) >= 2:
                    r_entry: dict[str, Any] = {
                        "kind": kind,
                        "width": round(width, 1),
                        "pts": [[round(p[0], 1), round(p[1], 1)] for p in simp],
                    }
                    if tags.get("name"):
                        r_entry["name"] = tags["name"]
                    if is_bridge:
                        r_entry["bridge"] = True
                    if layer_val > 0:
                        r_entry["layer"] = layer_val
                    if kind == "steps" and tags.get("step_count"):
                        try:
                            r_entry["stepCount"] = int(tags["step_count"])
                        except ValueError:
                            pass
                    roads_out.append(r_entry)

                    if kind in ("arterial", "campus_road", "pedestrian", "cycleway", "service"):
                        try:
                            road_buffers.append(LineString(simp).buffer(width * 0.5 + 1.8))
                        except Exception:
                            pass
            continue

        # Closed area polygons (non-multipolygon ways)
        if wid in consumed_area_way_ids:
            continue
        is_closed = len(pts) >= 4 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.8
        if is_closed:
            ring = simplify_ring(pts[:-1], 0.6, True)
            if len(ring) >= 3 and poly_area(ring) >= 40.0:
                akind = classify_area_kind(tags, lname)
                if akind:
                    areas.append(
                        {
                            "kind": akind,
                            "name": tags.get("name") or None,
                            "poly": [[round(p[0], 1), round(p[1], 1)] for p in ring],
                        }
                    )
                    if akind in ("court", "track", "parking", "water", "plaza"):
                        try:
                            p = Polygon(ring)
                            if p.is_valid:
                                clear_area_polys.append(p)
                        except Exception:
                            pass

    # Clean null names from areas
    for a in areas:
        if a.get("name") is None:
            a.pop("name", None)

    # Stitch Blue Line trolley tracks into continuous polylines (tol=1.0 keeps NB & SB separate!)
    stitched_trolley = stitch_way_segments(trolley_segments, closed_rings=False, tol=1.0)
    # Keep longest continuous routes (> 120m)
    for tr in stitched_trolley:
        simp = simplify_ring(tr, 0.7, False)
        if len(simp) >= 4 and LineString(simp).length > 120.0:
            roads_out.append(
                {
                    "kind": "trolley",
                    "name": "UC San Diego Blue Line",
                    "width": 5.8,
                    "bridge": True,
                    "pts": [[round(p[0], 1), round(p[1], 1)] for p in simp],
                }
            )
            try:
                road_buffers.append(LineString(simp).buffer(4.5))
            except Exception:
                pass

    # Stitch Snake Path into ONE continuous ordered polyline from Geisel Terrace east toward Warren Mall
    stitched_snakes = stitch_way_segments(snake_segments, closed_rings=False, tol=5.0)
    if stitched_snakes:
        best_snake = max(stitched_snakes, key=lambda s: LineString(s).length)
        # Ensure starts at West (Geisel end, smaller x) and goes East (Warren end, larger x)
        if best_snake[0][0] > best_snake[-1][0]:
            best_snake = list(reversed(best_snake))
        snake_path = [[round(p[0], 1), round(p[1], 1)] for p in simplify_ring(best_snake, 0.35, False)]
    else:
        snake_path = [[34, 15], [58, 10], [82, -2], [105, -15], [128, -22], [152, -18]]

    # Collect explicit OSM trees
    for nd in nodes.values():
        t = nd.get("tags") or {}
        if t.get("natural") == "tree":
            tx, tz = project(nd["lat"], nd["lon"])
            key = f"{round(tx)}_{round(tz)}"
            if key not in seen_tree_keys:
                seen_tree_keys.add(key)
                raw_osm_trees.append((tx, tz, t))

    # 6) Extract real individual tree canopies from LiDAR Canopy Height Model (CHM)
    chm = lidar["veg_max_hag"].copy()
    mask_clear = np.zeros((LIDAR_H, LIDAR_W), dtype=bool)
    img_clear = Image.new("L", (LIDAR_W, LIDAR_H), 0)
    draw_clear = ImageDraw.Draw(img_clear)

    def paint_shapely(geom: Any) -> None:
        if isinstance(geom, MultiPolygon):
            for g in geom.geoms:
                paint_shapely(g)
        elif isinstance(geom, Polygon):
            ext = [(x - LIDAR_MIN_X, z - LIDAR_MIN_Z) for x, z in geom.exterior.coords]
            if len(ext) >= 3:
                draw_clear.polygon(ext, fill=1)

    for fp in bldg_footprints:
        paint_shapely(fp.buffer(2.2))
    for rb in road_buffers:
        paint_shapely(rb)
    for ca in clear_area_polys:
        paint_shapely(ca)
    # Keep Geisel Forum clear
    draw_clear.rectangle(
        [(-38 - LIDAR_MIN_X, -38 - LIDAR_MIN_Z), (38 - LIDAR_MIN_X, 38 - LIDAR_MIN_Z)],
        fill=1,
    )
    mask_clear = np.asarray(img_clear, dtype=bool)
    chm[mask_clear] = 0.0

    # Local maximum peak detection across 7m window for crisp individual tree crowns
    smoothed_chm = ndimage.gaussian_filter(chm, sigma=1.1)
    local_max = ndimage.maximum_filter(smoothed_chm, size=7)
    peaks = (smoothed_chm == local_max) & (chm >= 3.6) & (smoothed_chm >= 2.8)
    py_idx, px_idx = np.where(peaks)

    # Sort peaks by height descending so tallest iconic Eucalyptus/Torrey Pines are prioritized
    peak_heights = chm[py_idx, px_idx]
    order = np.argsort(-peak_heights)

    # Landmark coords needed for species assignment
    landmarks = extract_landmarks(nodes, ways, rels, way_coords, roads_out, snake_path)

    trees_out: list[list[Any]] = []
    tree_grid: set[tuple[int, int]] = set()

    def tree_blocked(tx: float, tz: float) -> bool:
        ix = int(round(tx)) - LIDAR_MIN_X
        iz = int(round(tz)) - LIDAR_MIN_Z
        if 0 <= ix < LIDAR_W and 0 <= iz < LIDAR_H and mask_clear[iz, ix]:
            return True
        return False

    def infer_species(tx: float, tz: float, h: float, tags: dict[str, str] | None = None) -> int:
        # 0 = Sugar Gum Eucalyptus, 1 = Torrey Pine / Coastal Oak, 2 = Palm, 3 = Ornamental / Jacaranda
        if tags:
            sp = (tags.get("species") or tags.get("genus") or tags.get("leaf_type") or "").lower()
            if "palm" in sp or "washingtonia" in sp or "phoenix" in sp or "syagrus" in sp:
                return 2
            if "euc" in sp:
                return 0
            if "pinus" in sp or "pine" in sp or "quercus" in sp:
                return 1
        # Check proximity to Library Walk / Price Center / Sun God / Revelle Plaza -> Palms & Ornamentals
        lw_pts = landmarks["libraryWalkPts"]
        near_lw = False
        if lw_pts:
            for i in range(len(lw_pts) - 1):
                ax, az = lw_pts[i]
                bx, bz = lw_pts[i + 1]
                dx, dz = bx - ax, bz - az
                lsq = dx * dx + dz * dz or 1.0
                t = max(0.0, min(1.0, ((tx - ax) * dx + (tz - az) * dz) / lsq))
                if math.hypot(tx - (ax + t * dx), tz - (az + t * dz)) < 36.0:
                    near_lw = True
                    break
        near_plaza = (
            math.hypot(tx - landmarks["priceCenter"][0], tz - landmarks["priceCenter"][1]) < 75.0
            or math.hypot(tx - landmarks["sunGod"][0], tz - landmarks["sunGod"][1]) < 45.0
            or math.hypot(tx - landmarks["colleges"]["revelle"][0], tz - landmarks["colleges"]["revelle"][1]) < 85.0
        )
        if h >= 16.5:
            return 0  # Tall Eucalyptus
        if (near_lw or near_plaza) and 8.5 <= h <= 16.5:
            return 2 if ((int(abs(tx * 7 + tz * 13)) % 10) < 6) else 3
        if h < 8.5:
            return 3 if ((int(abs(tx * 3 + tz * 5)) % 3) == 0) else 1
        # Coastal west / Muir / Marshall / Gliderport bluffs favor Torrey Pines
        if tx < -280:
            return 1 if ((int(abs(tx + tz)) % 10) < 7) else 0
        return 0 if ((int(abs(tx * 5 + tz * 3)) % 10) < 6) else 1

    # Include verified OSM trees first (with LiDAR height lookup)
    for tx, tz, tags in raw_osm_trees:
        if tree_blocked(tx, tz):
            continue
        ix = int(round(tx)) - LIDAR_MIN_X
        iz = int(round(tz)) - LIDAR_MIN_Z
        lh = float(chm[iz, ix]) if (0 <= ix < LIDAR_W and 0 <= iz < LIDAR_H) else 0.0
        h = round(lh if lh >= 3.5 else 10.5, 1)
        r = round(max(2.2, min(6.5, h * 0.28)), 1)
        sp = infer_species(tx, tz, h, tags)
        gk = (int(tx // 4), int(tz // 4))
        tree_grid.add(gk)
        trees_out.append([round(tx, 1), round(tz, 1), h, r, sp])

    # Add real LiDAR canopy peaks up to 3,500 total trees
    for idx in order:
        if len(trees_out) >= 3500:
            break
        px = int(px_idx[idx])
        pz = int(py_idx[idx])
        tx = float(px + LIDAR_MIN_X) + 0.5
        tz = float(pz + LIDAR_MIN_Z) + 0.5
        if math.hypot(tx, tz) > 1350.0:
            continue
        gk = (int(tx // 4), int(tz // 4))
        if gk in tree_grid:
            continue
        tree_grid.add(gk)
        h = round(float(chm[pz, px]), 1)
        r = round(max(2.0, min(7.0, h * 0.28)), 1)
        sp = infer_species(tx, tz, h)
        trees_out.append([round(tx, 1), round(tz, 1), h, r, sp])

    campus = {
        "origin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON},
        "buildings": buildings_out,
        "roads": roads_out,
        "areas": areas,
        "trees": trees_out,
        "landmarks": landmarks,
        "snakePath": snake_path,
    }
    stats = {
        "buildingsCount": len(buildings_out),
        "lidarHeightBuildingsCount": lidar_height_count,
        "routesCount": len(roads_out),
        "areasCount": len(areas),
        "treesCount": len(trees_out),
    }
    print(
        f"  Campus built: {stats['buildingsCount']} buildings ({lidar_height_count} LiDAR-measured), "
        f"{stats['routesCount']} routes, {stats['areasCount']} areas, {stats['treesCount']} LiDAR trees"
    )
    return campus, bldg_footprints, road_buffers, clear_area_polys, stats


def parse_road_width(tags: dict[str, str], default_w: float, per_lane: float) -> float:
    if tags.get("width"):
        import re
        m = re.search(r"[\d.]+", str(tags["width"]))
        if m:
            w = float(m.group(0))
            if 1.2 <= w <= 40.0:
                return w
    if tags.get("lanes"):
        try:
            lanes = float(str(tags["lanes"]).split(";")[0])
            if 1 <= lanes <= 10:
                return lanes * per_lane
        except ValueError:
            pass
    return default_w


def classify_area_kind(tags: dict[str, str], lname: str) -> str | None:
    if tags.get("natural") == "water" or tags.get("water"):
        return "water"
    if tags.get("natural") == "wood" or tags.get("landuse") == "forest":
        return "forest"
    if tags.get("leisure") == "track":
        return "track"
    if tags.get("leisure") == "pitch":
        sport = (tags.get("sport") or "").lower()
        if any(s in sport for s in ("tennis", "basketball", "volleyball", "pickleball")):
            return "court"
        return "lawn"
    if tags.get("amenity") == "parking" and not tags.get("building"):
        return "parking"
    if (
        tags.get("leisure") in ("park", "garden")
        or tags.get("landuse") in ("grass", "recreation_ground", "meadow")
        or "lawn" in lname
        or "field" in lname
    ):
        return "lawn"
    if "plaza" in lname or "mall" in lname or tags.get("place") == "square":
        return "plaza"
    return None


def extract_landmarks(
    nodes: dict[int, Any],
    ways: dict[int, Any],
    rels: dict[int, Any],
    way_coords: Any,
    roads_out: list[dict[str, Any]],
    snake_path: list[list[float]],
) -> dict[str, Any]:
    def find_centroid(match_fn: Any) -> list[float] | None:
        for n in nodes.values():
            t = n.get("tags") or {}
            nm = (t.get("name") or "").lower()
            if nm and match_fn(nm, t):
                x, z = project(n["lat"], n["lon"])
                return [round(x, 1), round(z, 1)]
        for w in ways.values():
            t = w.get("tags") or {}
            nm = (t.get("name") or "").lower()
            if nm and match_fn(nm, t):
                pts = way_coords(w)
                if pts:
                    return [round(sum(p[0] for p in pts) / len(pts), 1), round(sum(p[1] for p in pts) / len(pts), 1)]
        for rel in rels.values():
            t = rel.get("tags") or {}
            nm = (t.get("name") or "").lower()
            if nm and match_fn(nm, t):
                pts: list[tuple[float, float]] = []
                for m in rel.get("members", []):
                    if m.get("type") == "way" and m.get("ref") in ways:
                        pts.extend(way_coords(ways[m["ref"]]))
                if pts:
                    return [round(sum(p[0] for p in pts) / len(pts), 1), round(sum(p[1] for p in pts) / len(pts), 1)]
        return None

    geisel = find_centroid(lambda n, _: n == "geisel library") or [0.0, 0.0]
    trolley_raw = find_centroid(lambda n, _: "uc san diego central campus" in n) or list(project(32.8791, -117.2319))

    # Snap trolleyStation onto nearest stitched trolley track centerline + compute heading
    trolley_station = trolley_raw
    trolley_heading = 0.25
    trolley_tracks = [r["pts"] for r in roads_out if r["kind"] == "trolley" and len(r["pts"]) >= 2]
    if trolley_tracks:
        best_d = 1e9
        for tr in trolley_tracks:
            for i in range(len(tr) - 1):
                ax, az = tr[i]
                bx, bz = tr[i + 1]
                dx, dz = bx - ax, bz - az
                lsq = dx * dx + dz * dz or 1.0
                t = max(0.0, min(1.0, ((trolley_raw[0] - ax) * dx + (trolley_raw[1] - az) * dz) / lsq))
                px, pz = ax + t * dx, az + t * dz
                d = math.hypot(trolley_raw[0] - px, trolley_raw[1] - pz)
                if d < best_d:
                    best_d = d
                    trolley_station = [round(px, 1), round(pz, 1)]
                    trolley_heading = round(math.atan2(dx, dz), 4)

    # Assemble ordered Library Walk centerline from north (near Geisel) to south (Gilman/Myers)
    lw_segs = [r["pts"] for r in roads_out if r["kind"] == "pedestrian" and "library walk" in (r.get("name") or "").lower()]
    lw_stitched = stitch_way_segments([[tuple(p) for p in s] for s in lw_segs], closed_rings=False, tol=15.0)
    if lw_stitched:
        lw_best = max(lw_stitched, key=lambda s: LineString(s).length)
        if lw_best[0][1] > lw_best[-1][1]:
            lw_best = list(reversed(lw_best))
        library_walk_pts = [[round(p[0], 1), round(p[1], 1)] for p in lw_best]
        if library_walk_pts[0][1] > 60.0:
            library_walk_pts.insert(0, [1.8, 52.0])
    else:
        library_walk_pts = [[1.8, 52.0], [1.7, 96.2], [5.1, 438.2], [5.2, 461.5], [14.7, 711.7]]

    def find_building_or_area_centroid(match_fn: Any) -> list[float] | None:
        for w in ways.values():
            t = w.get("tags") or {}
            nm = (t.get("name") or "").lower()
            if nm and (t.get("building") or t.get("leisure") or t.get("amenity") or t.get("highway") == "pedestrian" or t.get("place")) and match_fn(nm, t):
                pts = way_coords(w)
                if pts:
                    return [round(sum(p[0] for p in pts) / len(pts), 1), round(sum(p[1] for p in pts) / len(pts), 1)]
        return find_centroid(match_fn)

    colleges = {
        "revelle": find_building_or_area_centroid(lambda n, _: "revelle plaza" in n or "revelle commons" in n) or [-323.5, 726.2],
        "muir": find_building_or_area_centroid(lambda n, _: "muir commons" in n or "john muir college" in n or "mom's cafe" in n) or [-341.1, 362.9],
        "marshall": find_building_or_area_centroid(lambda n, _: "oceanview terrace" in n or "thurgood marshall college" in n) or [-410.0, -217.7],
        "warren": find_building_or_area_centroid(lambda n, _: "canyon vista" in n or "warren student activity" in n) or [372.6, -129.9],
        "erc": find_building_or_area_centroid(lambda n, _: "café ventanas" in n or "cafe ventanas" in n or "eleanor roosevelt college" in n) or [-477.0, -550.0],
        "sixth": find_building_or_area_centroid(lambda n, _: n == "mosaic" or n == "catalyst" or "sixth college" in n) or [-458.3, 114.2],
        "seventh": find_building_or_area_centroid(lambda n, _: "seventh market" in n or "seventh college" in n) or [-443.5, -603.5],
        "eighth": find_building_or_area_centroid(lambda n, _: "potiker theatre" in n or "eighth college" in n or "pod" == n) or [-340.0, 990.0],
        "gliderport": find_centroid(lambda n, _: "torrey pines gliderport" in n) or [-1139.4, -983.0],
    }

    return {
        "geisel": geisel,
        "sunGod": find_centroid(lambda n, _: n == "sun god") or [round(x, 1) for x in project(32.8785722, -117.239735)],
        "fallenStar": find_centroid(lambda n, _: n == "fallen star") or [round(x, 1) for x in project(32.881399, -117.235342)],
        "jacobsHall": find_centroid(lambda n, _: n == "jacobs hall") or [round(x, 1) for x in project(32.881616, -117.235272)],
        "bear": find_centroid(lambda n, _: n == "bear") or [round(x, 1) for x in project(32.8819722, -117.234113)],
        "silentTree": find_centroid(lambda n, _: n == "silent tree") or [round(x, 1) for x in project(32.8803795, -117.2375593)],
        "violetV": find_centroid(lambda n, _: "two running violet" in n) or [round(x, 1) for x in project(32.878666, -117.238822)],
        "geiselMemorial": find_centroid(lambda n, _: "theodor seuss geisel" in n) or [round(x, 1) for x in project(32.8807855, -117.2378131)],
        "priceCenter": find_centroid(lambda n, _: n == "price center") or [round(x, 1) for x in project(32.879749, -117.236701)],
        "priceFountain": find_centroid(lambda n, _: n == "price center fountain") or [round(x, 1) for x in project(32.879514, -117.237371)],
        "rimacArena": find_centroid(lambda n, _: n in ("rimac arena", "rimac", "liontree arena")) or [round(x, 1) for x in project(32.8851, -117.2398)],
        "rimacField": find_centroid(lambda n, _: n == "rimac field") or [round(x, 1) for x in project(32.8866, -117.2397)],
        "centerHall": find_centroid(lambda n, _: n == "center hall") or [round(x, 1) for x in project(32.877638, -117.23717)],
        "epstein": find_centroid(lambda n, _: "epstein family amphitheater" in n) or [411.0, 208.0],
        "trolleyStation": trolley_station,
        "trolleyHeading": trolley_heading,
        "revelleFountain": find_centroid(lambda n, _: "revelle plaza fountain" in n) or [-299.1, 716.4],
        "kingTriton": find_centroid(lambda n, _: n == "triton") or [134.9, 199.7],
        "laJollaProject": find_centroid(lambda n, _: "la jolla project" in n) or [-246.6, 925.4],
        "vicesVirtues": find_centroid(lambda n, _: "vices and virtues" in n) or [247.1, 49.0],
        "whatHathGodWrought": find_centroid(lambda n, _: "what hath god wrought" in n) or [-294.9, 610.7],
        "redShoe": find_centroid(lambda n, _: "red shoe" in n) or [-469.9, 1122.9],
        "greenTable": find_centroid(lambda n, _: "green table" in n) or [-420.8, 283.0],
        "singingTree": find_centroid(lambda n, _: "singing tree" in n) or [-113.5, 136.3],
        "talkingTree": find_centroid(lambda n, _: "talking tree" in n) or [-41.3, 143.3],
        "standing": find_centroid(lambda n, _: n == "standing") or [174.3, 632.0],
        "unda": find_centroid(lambda n, _: n == "unda") or [-348.0, -585.0],
        "kahnop": find_centroid(lambda n, _: "kahnop" in n) or [438.2, 258.2],
        "sojournerTruth": find_centroid(lambda n, _: "sojourner truth" in n) or [-284.8, -34.9],
        "revelleAnchor": find_centroid(lambda n, _: "revelle anchor" in n) or [-421.9, 753.8],
        "salkPlaza": [-809.5, -660.7],
        "tritonTrack": find_centroid(lambda n, _: "triton track and field" in n) or [-187.8, -966.3],
        "colleges": colleges,
        "libraryWalkPts": library_walk_pts,
    }


# ---------------------------------------------------------------------------
# 1D. High-Resolution Ground Orthoimagery (Esri World Imagery z18 -> 4096x4096)
# ---------------------------------------------------------------------------
def reproject_raw_ortho() -> tuple[np.ndarray, int]:
    print("[5/5] Stitching & reprojecting z18 San Diego orthoimagery to 4096x4096...")
    zoom = 18
    n_tiles = 2**zoom

    lat_s, lon_w = unproject(TERRAIN_MIN_X, TERRAIN_MAX_Z)
    lat_n, lon_e = unproject(TERRAIN_MAX_X, TERRAIN_MIN_Z)

    def latlon_to_tile_f(lat: float, lon: float) -> tuple[float, float]:
        tx = ((lon + 180.0) / 360.0) * n_tiles
        lr = math.radians(lat)
        ty = ((1.0 - math.asinh(math.tan(lr)) / math.pi) / 2.0) * n_tiles
        return tx, ty

    fx0, fy0 = latlon_to_tile_f(lat_n, lon_w)
    fx1, fy1 = latlon_to_tile_f(lat_s, lon_e)

    tx_min = int(math.floor(fx0))
    tx_max = int(math.floor(fx1))
    ty_min = int(math.floor(fy0))
    ty_max = int(math.floor(fy1))

    tile_coords = [(tx, ty) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    print(f"  Fetching {len(tile_coords)} z18 ground ortho tiles ({tx_max - tx_min + 1}x{ty_max - ty_min + 1})...")

    def fetch_tile(coord: tuple[int, int]) -> tuple[int, int, np.ndarray]:
        tx, ty = coord
        cp = ORTHO_CACHE / f"{zoom}_{ty}_{tx}.jpg"
        url = f"https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{zoom}/{ty}/{tx}"
        raw = fetch_bytes(url, cache_path=cp, headers={"User-Agent": "UCSD-Walkthrough-Builder/2.0"})
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        return tx, ty, np.asarray(img, dtype=np.uint8)

    mosaic_w = (tx_max - tx_min + 1) * 256
    mosaic_h = (ty_max - ty_min + 1) * 256
    mosaic = np.zeros((mosaic_h, mosaic_w, 3), dtype=np.uint8)

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for tx, ty, arr in pool.map(fetch_tile, tile_coords):
            ox = (tx - tx_min) * 256
            oy = (ty - ty_min) * 256
            mosaic[oy : oy + 256, ox : ox + 256] = arr

    xs = np.linspace(TERRAIN_MIN_X, TERRAIN_MAX_X, AERIAL_SIZE, dtype=np.float64)
    zs = np.linspace(TERRAIN_MIN_Z, TERRAIN_MAX_Z, AERIAL_SIZE, dtype=np.float64)
    lons = ORIGIN_LON + xs / METERS_PER_LON
    lats = ORIGIN_LAT - zs / METERS_PER_LAT

    px_f = (((lons + 180.0) / 360.0) * n_tiles - tx_min) * 256.0 - 0.5
    lat_r = np.radians(lats)
    py_f = (((1.0 - np.arcsinh(np.tan(lat_r)) / math.pi) / 2.0) * n_tiles - ty_min) * 256.0 - 0.5

    px_f = np.clip(px_f, 0.0, mosaic_w - 1.0001)
    py_f = np.clip(py_f, 0.0, mosaic_h - 1.0001)

    x0 = np.floor(px_f).astype(np.int32)[None, :]
    y0 = np.floor(py_f).astype(np.int32)[:, None]
    x1 = np.minimum(mosaic_w - 1, x0 + 1)
    y1 = np.minimum(mosaic_h - 1, y0 + 1)
    wx = (px_f - x0[0])[None, :, None].astype(np.float32)
    wy = (py_f - y0[:, 0])[:, None, None].astype(np.float32)

    out = (
        (mosaic[y0, x0].astype(np.float32) * (1.0 - wx) + mosaic[y0, x1].astype(np.float32) * wx) * (1.0 - wy)
        + (mosaic[y1, x0].astype(np.float32) * (1.0 - wx) + mosaic[y1, x1].astype(np.float32) * wx) * wy
    )

    norm = np.clip(out / 255.0, 0.0, 1.0)
    norm = np.power(norm, 0.88) * 1.04
    reproj = np.clip(norm * 255.0, 0, 255).astype(np.uint8)
    return reproj, len(tile_coords)


def sample_building_roof_colors(reproj: np.ndarray, buildings_out: list[dict[str, Any]]) -> None:
    """Samples real median roof RGB from raw z18 orthoimagery per building before footprint inpainting."""
    scale_x = AERIAL_SIZE / (TERRAIN_MAX_X - TERRAIN_MIN_X)
    scale_z = AERIAL_SIZE / (TERRAIN_MAX_Z - TERRAIN_MIN_Z)
    sampled = 0
    for b in buildings_out:
        if b.get("skipHero"):
            continue
        pts = b["poly"]
        xs = [p[0] for p in pts]
        zs = [p[1] for p in pts]
        px0 = max(0, int(math.floor((min(xs) - TERRAIN_MIN_X) * scale_x)))
        px1 = min(AERIAL_SIZE - 1, int(math.ceil((max(xs) - TERRAIN_MIN_X) * scale_x)))
        pz0 = max(0, int(math.floor((min(zs) - TERRAIN_MIN_Z) * scale_z)))
        pz1 = min(AERIAL_SIZE - 1, int(math.ceil((max(zs) - TERRAIN_MIN_Z) * scale_z)))
        if px1 <= px0 + 2 or pz1 <= pz0 + 2:
            continue
        bw = px1 - px0 + 1
        bh = pz1 - pz0 + 1
        m_img = Image.new("L", (bw, bh), 0)
        d = ImageDraw.Draw(m_img)
        ext = [((x - TERRAIN_MIN_X) * scale_x - px0, (z - TERRAIN_MIN_Z) * scale_z - pz0) for x, z in pts]
        if len(ext) < 3:
            continue
        d.polygon(ext, fill=1)
        for h in b.get("holes") or []:
            hc = [((x - TERRAIN_MIN_X) * scale_x - px0, (z - TERRAIN_MIN_Z) * scale_z - pz0) for x, z in h]
            if len(hc) >= 3:
                d.polygon(hc, fill=0)
        mask = np.asarray(m_img, dtype=bool)
        if np.sum(mask) < 6:
            continue
        rgb = reproj[pz0 : pz1 + 1, px0 : px1 + 1][mask]
        med = np.median(rgb, axis=0)
        # Keep realistic sunlit albedo luminance (never black shadow or blown-out white)
        lum = 0.299 * med[0] + 0.587 * med[1] + 0.114 * med[2]
        if lum < 92.0 and lum > 1.0:
            med = med * (92.0 / lum)
        elif lum > 228.0:
            med = med * (228.0 / lum)
        r, g, bl = [int(max(65, min(235, round(v)))) for v in med]
        b["roofColor"] = f"#{r:02x}{g:02x}{bl:02x}"
        sampled += 1
    print(f"  Sampled real ortho roof colors for {sampled} buildings")


def finalize_orthoimagery(reproj: np.ndarray, bldg_footprints: list[Polygon], tile_count: int) -> None:
    pad_mask = Image.new("L", (AERIAL_SIZE, AERIAL_SIZE), 0)
    pad_draw = ImageDraw.Draw(pad_mask)
    scale_x = AERIAL_SIZE / (TERRAIN_MAX_X - TERRAIN_MIN_X)
    scale_z = AERIAL_SIZE / (TERRAIN_MAX_Z - TERRAIN_MIN_Z)

    def paint_pad(geom: Any) -> None:
        if isinstance(geom, MultiPolygon):
            for g in geom.geoms:
                paint_pad(g)
        elif isinstance(geom, Polygon):
            ext = [((x - TERRAIN_MIN_X) * scale_x, (z - TERRAIN_MIN_Z) * scale_z) for x, z in geom.exterior.coords]
            if len(ext) >= 3:
                pad_draw.polygon(ext, fill=255)
            for hole in geom.interiors:
                hc = [((x - TERRAIN_MIN_X) * scale_x, (z - TERRAIN_MIN_Z) * scale_z) for x, z in hole.coords]
                if len(hc) >= 3:
                    pad_draw.polygon(hc, fill=0)

    for fp in bldg_footprints:
        shrunk = fp.buffer(-0.4)
        if not shrunk.is_empty:
            paint_pad(shrunk)

    pad_alpha = np.asarray(pad_mask.filter(ImageFilter.GaussianBlur(radius=1.5)), dtype=np.float32) / 255.0
    pad_alpha = pad_alpha[:, :, None]
    pad_color = np.array([196.0, 189.0, 178.0], dtype=np.float32)[None, None, :]
    blended = np.clip(reproj.astype(np.float32) * (1.0 - pad_alpha * 0.92) + pad_color * (pad_alpha * 0.92), 0, 255).astype(np.uint8)

    out_img = Image.fromarray(blended, mode="RGB")
    out_img.save(OUT_DIR / "campus-aerial.webp", format="WEBP", quality=86, method=4)
    size_mb = (OUT_DIR / "campus-aerial.webp").stat().st_size / (1024 * 1024)
    print(f"  Saved public/data/campus-aerial.webp ({size_mb:.2f} MB) from {tile_count} z18 ground images")


def main() -> None:
    t0 = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    dtm_abs, _origin_elev = build_terrain()
    lidar = ingest_lidar(dtm_abs)
    nodes, ways, rels, osm_elements = fetch_osm_elements()
    wiki_refs = fetch_ucsd_reference_photos()
    campus, bldg_footprints, _road_buffers, _clear_areas, stats = build_campus_vector_data(
        nodes, ways, rels, lidar, dtm_abs, wiki_refs
    )

    reproj_ortho, ortho_tiles = reproject_raw_ortho()
    sample_building_roof_colors(reproj_ortho, campus["buildings"])
    finalize_orthoimagery(reproj_ortho, bldg_footprints, ortho_tiles)

    (OUT_DIR / "campus.json").write_text(json.dumps(campus, separators=(",", ":")))

    sources = {
        "lidarReturns": lidar["total_returns"],
        "lidarNodes": lidar["nodes_count"],
        "lidarDataset": "USGS 3DEP CA_SanDiegoQL2_2014 + 1m 3DEP Bare-Earth DEM",
        "groundImageTiles": ortho_tiles,
        "groundImageSource": "Esri World Imagery z18 (~0.5m San Diego Ortho)",
        "osmElements": osm_elements,
        "referenceImagesCount": wiki_refs["total_images"],
        "referenceSourceUrls": wiki_refs["total_urls"],
        "referenceImageSource": "Wikimedia Commons + OSM Appearance Tags",
        **stats,
    }
    (OUT_DIR / "sources.json").write_text(json.dumps(sources, indent=2))
    elapsed = time.time() - t0
    campus_kb = (OUT_DIR / "campus.json").stat().st_size / 1024
    print(f"\nDone in {elapsed:.1f}s! campus.json={campus_kb:.0f}KB, sources={sources}")


if __name__ == "__main__":
    main()
