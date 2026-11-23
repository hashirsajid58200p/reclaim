#!/usr/bin/env python3
"""
Generate themed redesign cat illustrations and user avatars from source RGBA PNGs.

Outputs:
- assets/redesign/cats/<period>-<theme>.png (4 periods x 5 themes = 20 files)
- assets/redesign/avatars/<id>-<theme>.png (10 avatars x 5 themes = 50 files)

Theme target colors match `src/theme/tokens.ts`:
- coral:   #E8A08F (original coral preserved)
- ocean:   #8ED3CC
- glacier: #9CBFF0
- mint:    #A9D8B2
- apricot: #EDB075
"""

import argparse
import colorsys
from concurrent.futures import ProcessPoolExecutor
import os
import sys
from typing import Dict, List, Optional, Tuple
from PIL import Image

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_SOURCE_DIR = "/home/hashirsajid58200p/Downloads/assets"
CATS_OUT_DIR = os.path.join(ROOT_DIR, "assets", "redesign", "cats")
AVATARS_OUT_DIR = os.path.join(ROOT_DIR, "assets", "redesign", "avatars")

THEMES: Dict[str, Optional[Tuple[float, float]]] = {
    "coral": None,  # Keep original coral art
    "ocean": (173.9 / 360.0, 0.85),
    "glacier": (215.0 / 360.0, 0.90),
    "mint": (131.5 / 360.0, 0.76),
    "apricot": (29.5 / 360.0, 0.95),
}

CAT_SOURCES: List[Tuple[str, str]] = [
    ("morning", "cat1_good_morning_full_hd.png"),
    ("afternoon", "Curious Cat’s Cozy Book Nook.png"),
    ("evening", "Kawaii Cat with Teacup at Sunset.png"),
    ("night", "Sleeping Pink Cat Under Crescent Moon.png"),
]

# Avatar specs: (id, filename, mode_config)
# mode_config:
#   {"type": "below_y", "y_cut": float, "h_full": float, "h_max": float, "earrings": [(cx, cy, r), ...]}
#   {"type": "outside_ellipse", "cx": float, "cy": float, "rx": float, "ry": float, "h_full": float, "h_max": float}
AVATAR_SPECS: List[Tuple[str, str, Dict]] = [
    (
        "male_1",
        "Clay-Style Bearded Man Portrait.png",
        {"type": "below_y", "y_cut": 0.58, "h_full": 13.5, "h_max": 16.0, "earrings": []},
    ),
    (
        "male_2",
        "Clay-Style Portrait with Coral Drawstrings.png",
        {"type": "below_y", "y_cut": 0.65, "h_full": 15.5, "h_max": 18.0, "earrings": []},
    ),
    (
        "male_3",
        "Friendly Bearded Man in Coral-Collared Sweater.png",
        {"type": "below_y", "y_cut": 0.57, "h_full": 14.5, "h_max": 16.5, "earrings": []},
    ),
    (
        "male_4",
        "Friendly Clay-Style Portrait with Coral Details.png",
        {"type": "below_y", "y_cut": 0.62, "h_full": 14.5, "h_max": 16.5, "earrings": []},
    ),
    (
        "male_5",
        "Smiling 3D Portrait in Coral and Charcoal.png",
        {"type": "below_y", "y_cut": 0.62, "h_full": 13.5, "h_max": 15.8, "earrings": []},
    ),
    (
        "female_1",
        "Cheerful Twin Afro Puff Avatar.png",
        {
            "type": "below_y",
            "y_cut": 0.60,
            "h_full": 13.5,
            "h_max": 15.5,
            "earrings": [(0.339, 0.451, 0.020), (0.659, 0.451, 0.020)],
        },
    ),
    (
        "female_2",
        "Friendly 3D Portrait with Coral Blazer.png",
        {
            "type": "below_y",
            "y_cut": 0.60,
            "h_full": 13.5,
            "h_max": 16.0,
            "earrings": [(0.357, 0.427, 0.016), (0.672, 0.421, 0.016)],
        },
    ),
    (
        "female_3",
        "Smiling Woman in Coral Cardigan.png",
        {
            "type": "below_y",
            "y_cut": 0.60,
            "h_full": 13.5,
            "h_max": 16.0,
            "earrings": [(0.360, 0.426, 0.014), (0.671, 0.423, 0.014)],
        },
    ),
    (
        "female_4",
        "Smiling Woman in Coral Hijab.png",
        {
            "type": "outside_ellipse",
            "cx": 0.506,
            "cy": 0.340,
            "rx": 0.125,
            "ry": 0.175,
            "h_full": 13.0,
            "h_max": 15.0,
        },
    ),
    (
        "female_5",
        "Warm Smiling Woman Portrait.png",
        {
            "type": "below_y",
            "y_cut": 0.62,
            "h_full": 14.0,
            "h_max": 16.5,
            "earrings": [(0.350, 0.434, 0.015), (0.671, 0.425, 0.015)],
        },
    ),
]


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if x <= edge0:
        return 0.0
    if x >= edge1:
        return 1.0
    t = (x - edge0) / (edge1 - edge0)
    return t * t * (3.0 - 2.0 * t)


def recolor_cat_image(img: Image.Image, target_h: float, sat_scale: float) -> Image.Image:
    w, h = img.size
    src = img.tobytes()
    out = bytearray(src)
    hsv_to_rgb = colorsys.hsv_to_rgb
    rgb_to_hsv = colorsys.rgb_to_hsv

    for i in range(0, len(src), 4):
        a = src[i + 3]
        if a == 0:
            continue
        r = src[i]
        g = src[i + 1]
        b = src[i + 2]
        # Quick reject near-greyscale / black
        mx = r if r >= g and r >= b else (g if g >= b else b)
        mn = r if r <= g and r <= b else (g if g <= b else b)
        if mx < 64 or (mx - mn) < 12:
            continue

        hh, ss, vv = rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        hd = hh * 360.0
        # Only recolor pink/coral/salmon/peach hues
        if 32.0 < hd < 330.0:
            continue

        w_s = smoothstep(0.09, 0.14, ss)
        w_v = smoothstep(0.26, 0.38, vv)
        w_h = 1.0 if (hd <= 24.0 or hd >= 340.0) else (1.0 - smoothstep(24.0, 32.0, hd) if hd < 180.0 else smoothstep(330.0, 340.0, hd))
        weight = w_s * w_v * w_h
        if weight <= 0.001:
            continue

        nr, ng, nb = hsv_to_rgb(target_h, min(1.0, ss * sat_scale), vv)
        out[i] = int(r + (nr * 255.0 - r) * weight + 0.5)
        out[i + 1] = int(g + (ng * 255.0 - g) * weight + 0.5)
        out[i + 2] = int(b + (nb * 255.0 - b) * weight + 0.5)

    return Image.frombytes("RGBA", (w, h), bytes(out))


def recolor_avatar_image(img: Image.Image, spec: Dict, target_h: float, sat_scale: float) -> Image.Image:
    w, h = img.size
    src = img.tobytes()
    out = bytearray(src)
    hsv_to_rgb = colorsys.hsv_to_rgb
    rgb_to_hsv = colorsys.rgb_to_hsv

    mode = spec["type"]
    h_full = spec["h_full"]
    h_max = spec["h_max"]

    if mode == "below_y":
        y_cut_px = int(spec["y_cut"] * h)
        earrings = [(cx * w, cy * h, (r * w) ** 2) for (cx, cy, r) in spec["earrings"]]

        # Build list of y-ranges to scan: earring bands + below y_cut
        y_bands = [(y_cut_px, h)]
        for _, cy_px, _ in earrings:
            r_px = int(0.03 * h)
            y_bands.append((max(0, int(cy_px) - r_px), min(y_cut_px, int(cy_px) + r_px)))

        for y0, y1 in y_bands:
            is_earring_band = y0 < y_cut_px
            for y in range(y0, y1):
                row_off = y * w * 4
                for x in range(w):
                    if is_earring_band:
                        inside_ear = False
                        for ecx, ecy, er2 in earrings:
                            dx = x - ecx
                            dy = y - ecy
                            if dx * dx + dy * dy <= er2:
                                inside_ear = True
                                break
                        if not inside_ear:
                            continue

                    idx = row_off + x * 4
                    a = src[idx + 3]
                    if a == 0:
                        continue
                    r = src[idx]
                    g = src[idx + 1]
                    b = src[idx + 2]
                    mx = r if r >= g and r >= b else (g if g >= b else b)
                    mn = r if r <= g and r <= b else (g if g <= b else b)
                    if mx < 64 or (mx - mn) < 20:
                        continue

                    hh, ss, vv = rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                    hd = hh * 360.0
                    if h_max < hd < 340.0:
                        continue

                    w_h = 1.0 if (hd <= h_full or hd >= 348.0) else (
                        1.0 - smoothstep(h_full, h_max, hd) if hd < 180.0 else smoothstep(340.0, 348.0, hd)
                    )
                    w_s = smoothstep(0.22, 0.34, ss)
                    w_v = smoothstep(0.25, 0.36, vv)
                    weight = w_h * w_s * w_v
                    if weight <= 0.001:
                        continue

                    nr, ng, nb = hsv_to_rgb(target_h, min(1.0, ss * sat_scale), vv)
                    out[idx] = int(r + (nr * 255.0 - r) * weight + 0.5)
                    out[idx + 1] = int(g + (ng * 255.0 - g) * weight + 0.5)
                    out[idx + 2] = int(b + (nb * 255.0 - b) * weight + 0.5)

    elif mode == "outside_ellipse":
        cx = spec["cx"] * w
        cy = spec["cy"] * h
        rx = spec["rx"] * w
        ry = spec["ry"] * h
        inv_rx2 = 1.0 / (rx * rx)
        inv_ry2 = 1.0 / (ry * ry)

        for y in range(h):
            dy = y - cy
            dy_term = dy * dy * inv_ry2
            row_off = y * w * 4
            for x in range(w):
                dx = x - cx
                if dx * dx * inv_rx2 + dy_term <= 1.0:
                    continue

                idx = row_off + x * 4
                a = src[idx + 3]
                if a == 0:
                    continue
                r = src[idx]
                g = src[idx + 1]
                b = src[idx + 2]
                mx = r if r >= g and r >= b else (g if g >= b else b)
                mn = r if r <= g and r <= b else (g if g <= b else b)
                if mx < 64 or (mx - mn) < 20:
                    continue

                hh, ss, vv = rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                hd = hh * 360.0
                if h_max < hd < 340.0:
                    continue

                w_h = 1.0 if (hd <= h_full or hd >= 348.0) else (
                    1.0 - smoothstep(h_full, h_max, hd) if hd < 180.0 else smoothstep(340.0, 348.0, hd)
                )
                w_s = smoothstep(0.22, 0.34, ss)
                w_v = smoothstep(0.25, 0.36, vv)
                weight = w_h * w_s * w_v
                if weight <= 0.001:
                    continue

                nr, ng, nb = hsv_to_rgb(target_h, min(1.0, ss * sat_scale), vv)
                out[idx] = int(r + (nr * 255.0 - r) * weight + 0.5)
                out[idx + 1] = int(g + (ng * 255.0 - g) * weight + 0.5)
                out[idx + 2] = int(b + (nb * 255.0 - b) * weight + 0.5)

    return Image.frombytes("RGBA", (w, h), bytes(out))


def process_cat_job(args: Tuple[str, str]) -> str:
    period, src_path = args
    im = Image.open(src_path).convert("RGBA")
    if im.width > 960:
        new_h = round(im.height * 960 / im.width)
        im = im.resize((960, new_h), Image.Resampling.LANCZOS)

    for theme, transform in THEMES.items():
        out_path = os.path.join(CATS_OUT_DIR, f"{period}-{theme}.png")
        if transform is None:
            im.save(out_path, "PNG", optimize=True)
        else:
            recolored = recolor_cat_image(im, transform[0], transform[1])
            recolored.save(out_path, "PNG", optimize=True)
    return f"cat:{period} ({im.size[0]}x{im.size[1]})"


def process_avatar_job(args: Tuple[str, str, Dict]) -> str:
    avatar_id, src_path, spec = args
    im = Image.open(src_path).convert("RGBA")
    if im.size != (1080, 1080):
        im = im.resize((1080, 1080), Image.Resampling.LANCZOS)

    for theme, transform in THEMES.items():
        out_path = os.path.join(AVATARS_OUT_DIR, f"{avatar_id}-{theme}.png")
        if transform is None:
            im.save(out_path, "PNG", optimize=True)
        else:
            recolored = recolor_avatar_image(im, spec, transform[0], transform[1])
            recolored.save(out_path, "PNG", optimize=True)
    return f"avatar:{avatar_id} ({im.size[0]}x{im.size[1]})"


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Blackout redesign cat & avatar assets.")
    parser.add_argument("--source-dir", default=DEFAULT_SOURCE_DIR, help="Directory containing source PNGs.")
    args = parser.parse_args()

    source_dir = os.path.abspath(args.source_dir)
    if not os.path.isdir(source_dir):
        print(f"ERROR: Source directory not found: {source_dir}", file=sys.stderr)
        return 1

    cat_jobs = []
    for period, filename in CAT_SOURCES:
        path = os.path.join(source_dir, filename)
        if not os.path.isfile(path):
            print(f"ERROR: Missing cat source file: {path}", file=sys.stderr)
            return 1
        cat_jobs.append((period, path))

    avatar_jobs = []
    for avatar_id, filename, spec in AVATAR_SPECS:
        path = os.path.join(source_dir, filename)
        if not os.path.isfile(path):
            print(f"ERROR: Missing avatar source file: {path}", file=sys.stderr)
            return 1
        avatar_jobs.append((avatar_id, path, spec))

    os.makedirs(CATS_OUT_DIR, exist_ok=True)
    os.makedirs(AVATARS_OUT_DIR, exist_ok=True)

    with ProcessPoolExecutor() as pool:
        for res in pool.map(process_cat_job, cat_jobs):
            print(f"✓ Generated {res} x 5 themes")
        for res in pool.map(process_avatar_job, avatar_jobs):
            print(f"✓ Generated {res} x 5 themes")

    print("Done! Generated 20 cat assets and 50 avatar assets.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
