#!/usr/bin/env python3
"""
Sync branding assets from `new_logos/` into `assets/` and `android/app/src/main/res/`.
Ensures 100% compliance with Android adaptive icons, notification monochrome guidelines,
splash screen densities, and React Native / Expo assets.
"""

import os
import shutil
import base64
import io
import re
from PIL import Image, ImageDraw

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_DIR = os.path.join(ROOT_DIR, "new_logos")
RES_DIR = os.path.join(ROOT_DIR, "android", "app", "src", "main", "res")
ASSETS_DIR = os.path.join(ROOT_DIR, "assets")

def run():
    print(f"Syncing new logos from: {SRC_DIR}")
    
    # 1. Master Logo (1024x1024)
    master_src = os.path.join(SRC_DIR, "master_logo (1024 x 1024 px).png")
    master_dest_assets = os.path.join(ASSETS_DIR, "master-logo.png")
    master_dest_res = os.path.join(RES_DIR, "drawable", "time_cell_master_logo.png")
    shutil.copy2(master_src, master_dest_assets)
    shutil.copy2(master_src, master_dest_res)
    print("✓ Master logo copied to assets/ and android drawable/")

    # 2. Play Store (512x512) & Favicon (512x512)
    playstore_src = os.path.join(SRC_DIR, "google_playstore (512 x 512 px).png")
    shutil.copy2(playstore_src, os.path.join(ASSETS_DIR, "playstore-icon.png"))
    
    favicon_src = os.path.join(SRC_DIR, "Favicon 512×512.png")
    shutil.copy2(favicon_src, os.path.join(ASSETS_DIR, "favicon.png"))
    shutil.copy2(favicon_src, os.path.join(ASSETS_DIR, "icon.png"))
    print("✓ Play Store, Favicon, and default Icon copied to assets/")

    # 3. Adaptive Foreground and Background
    fg_src = os.path.join(SRC_DIR, "Adaptive Icon Foreground (432 x 432 px).png")
    bg_src = os.path.join(SRC_DIR, "Adaptive Icon Background (432 x 432 px).png")
    
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive-icon.png"))
    print("✓ Adaptive icon foreground copied to assets/adaptive-icon.png")

    img_fg = Image.open(fg_src).convert("RGBA")
    img_bg = Image.open(bg_src).convert("RGBA")

    # Android density mappings
    densities = {
        "mdpi": {"adaptive": 108, "legacy": 48, "splash": 288, "notif": 24},
        "hdpi": {"adaptive": 162, "legacy": 72, "splash": 432, "notif": 36},
        "xhdpi": {"adaptive": 216, "legacy": 96, "splash": 576, "notif": 48},
        "xxhdpi": {"adaptive": 324, "legacy": 144, "splash": 864, "notif": 72},
        "xxxhdpi": {"adaptive": 432, "legacy": 192, "splash": 1152, "notif": 96}
    }

    # Generate Mipmap densities (Adaptive WebP + Legacy WebP)
    for density, sizes in densities.items():
        mipmap_folder = os.path.join(RES_DIR, f"mipmap-{density}")
        os.makedirs(mipmap_folder, exist_ok=True)

        # Foreground WebP
        fg_resized = img_fg.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        fg_resized.save(os.path.join(mipmap_folder, "ic_launcher_foreground.webp"), "WEBP", lossless=True)

        # Background WebP
        bg_resized = img_bg.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        bg_resized.save(os.path.join(mipmap_folder, "ic_launcher_background.webp"), "WEBP", lossless=True)

        # Legacy Square Launcher Icon (ic_launcher.webp)
        combined = Image.alpha_composite(bg_resized, fg_resized)
        combined_legacy = combined.resize((sizes["legacy"], sizes["legacy"]), Image.Resampling.LANCZOS)
        combined_legacy.save(os.path.join(mipmap_folder, "ic_launcher.webp"), "WEBP", lossless=True)

        # Legacy Round Launcher Icon (ic_launcher_round.webp)
        circle_mask = Image.new("L", (sizes["legacy"], sizes["legacy"]), 0)
        draw = ImageDraw.Draw(circle_mask)
        draw.ellipse((0, 0, sizes["legacy"] - 1, sizes["legacy"] - 1), fill=255)
        round_img = Image.new("RGBA", (sizes["legacy"], sizes["legacy"]), (0, 0, 0, 0))
        round_img.paste(combined_legacy, (0, 0), mask=circle_mask)
        round_img.save(os.path.join(mipmap_folder, "ic_launcher_round.webp"), "WEBP", lossless=True)

        # Clean any conflicting PNGs with the same basenames
        for conflict in ["ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png", "ic_launcher_background.png"]:
            p = os.path.join(mipmap_folder, conflict)
            if os.path.exists(p):
                os.remove(p)
                print(f"Removed AAPT2 conflict: {p}")

    print("✓ Adaptive and legacy WebP mipmaps generated across all densities.")

    # 4. Monochrome Notification Icon (Android System Status & Lock Alerts)
    notif_svg_src = os.path.join(SRC_DIR, "Notification.svg")
    with open(notif_svg_src, "r", encoding="utf-8") as f:
        svg_content = f.read()

    matches = re.findall(r"data:image/([a-zA-Z]+);base64,([^\"]+)", svg_content)
    if not matches:
        raise RuntimeError("No embedded images found in Notification.svg")

    mask_data = base64.b64decode(matches[0][1])
    mask_img = Image.open(io.BytesIO(mask_data)).convert("L")
    bbox = mask_img.getbbox()
    cropped_mask = mask_img.crop(bbox)

    for density, sizes in densities.items():
        notif_size = sizes["notif"]
        drawable_folder = os.path.join(RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_folder, exist_ok=True)

        # Padding 15% (canvas size * 0.85) to meet Android status bar aesthetic
        inner_size = int(notif_size * 0.85)
        w, h = cropped_mask.size
        ratio = min(inner_size / w, inner_size / h)
        new_w, new_h = max(1, int(w * ratio)), max(1, int(h * ratio))

        scaled_mask = cropped_mask.resize((new_w, new_h), Image.Resampling.LANCZOS)
        
        notif_canvas = Image.new("RGBA", (notif_size, notif_size), (255, 255, 255, 0))
        offset_x = (notif_size - new_w) // 2
        offset_y = (notif_size - new_h) // 2

        white_shape = Image.new("RGBA", (new_w, new_h), (255, 255, 255, 255))
        white_shape.putalpha(scaled_mask)
        notif_canvas.paste(white_shape, (offset_x, offset_y), mask=white_shape)

        out_path = os.path.join(drawable_folder, "ic_notification.png")
        notif_canvas.save(out_path, "PNG")

    print("✓ Monochrome notification drawables generated across all densities.")

    # 5. Splash Screen Mark
    for density, sizes in densities.items():
        splash_size = sizes["splash"]
        drawable_folder = os.path.join(RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_folder, exist_ok=True)

        splash_canvas = Image.new("RGBA", (splash_size, splash_size), (0, 0, 0, 0))
        mark_size = int(splash_size * 0.5)
        scaled_mark = img_fg.resize((mark_size, mark_size), Image.Resampling.LANCZOS)
        offset = (splash_size - mark_size) // 2
        splash_canvas.paste(scaled_mark, (offset, offset), mask=scaled_mark)

        out_path = os.path.join(drawable_folder, "splashscreen_logo.png")
        splash_canvas.save(out_path, "PNG")

    # assets/splash-icon.png (512x512 with 256px centered mark)
    splash_assets = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    scaled_mark_512 = img_fg.resize((256, 256), Image.Resampling.LANCZOS)
    splash_assets.paste(scaled_mark_512, (128, 128), mask=scaled_mark_512)
    splash_assets.save(os.path.join(ASSETS_DIR, "splash-icon.png"), "PNG")

    print("✓ Splash screen icons generated across all densities and assets/.")
    print("All branding assets successfully updated from new_logos/!")

if __name__ == "__main__":
    run()
