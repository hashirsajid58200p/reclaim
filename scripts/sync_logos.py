#!/usr/bin/env python3
"""
Sync branding assets from `Logos/` into `assets/` and `android/app/src/main/res/`.
Light version is kept as the default. Generates both Light and Dark density variants
for Android adaptive launcher icons, notification monochrome icons, splash screen marks,
and React Native in-app logos.
"""

import os
import shutil
import base64
import io
import re
from PIL import Image, ImageDraw

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_DIR = os.path.join(ROOT_DIR, "Logos")
RES_DIR = os.path.join(ROOT_DIR, "android", "app", "src", "main", "res")
ASSETS_DIR = os.path.join(ROOT_DIR, "assets")

def run():
    print(f"Syncing logos from: {SRC_DIR}")
    
    # 1. Master Logo (1024x1024) - Light and Dark
    master_light_src = os.path.join(SRC_DIR, "master_logo (1024 x 1024 px)", "master_logo_light.png")
    master_dark_src = os.path.join(SRC_DIR, "master_logo (1024 x 1024 px)", "master_logo_dark.png")
    
    # Defaults (Light)
    shutil.copy2(master_light_src, os.path.join(ASSETS_DIR, "master-logo.png"))
    shutil.copy2(master_light_src, os.path.join(RES_DIR, "drawable", "blackout_master_logo.png"))
    shutil.copy2(master_light_src, os.path.join(RES_DIR, "drawable", "time_cell_master_logo.png"))
    
    # Both variants for explicit access
    shutil.copy2(master_light_src, os.path.join(ASSETS_DIR, "master_logo_light.png"))
    shutil.copy2(master_dark_src, os.path.join(ASSETS_DIR, "master_logo_dark.png"))
    shutil.copy2(master_light_src, os.path.join(RES_DIR, "drawable", "blackout_master_logo_light.png"))
    shutil.copy2(master_dark_src, os.path.join(RES_DIR, "drawable", "blackout_master_logo_dark.png"))
    shutil.copy2(master_light_src, os.path.join(RES_DIR, "drawable", "time_cell_master_logo_light.png"))
    shutil.copy2(master_dark_src, os.path.join(RES_DIR, "drawable", "time_cell_master_logo_dark.png"))
    print("✓ Master logos (Light default + Dark) synced to assets/ and android drawable/")

    # 2. Play Store (512x512) & Favicon (512x512)
    playstore_light_src = os.path.join(SRC_DIR, "google_playstore (512 x 512 px)", "google_playstore_logo_light.png")
    playstore_dark_src = os.path.join(SRC_DIR, "google_playstore (512 x 512 px)", "google_playstore_logo_dark.png")
    shutil.copy2(playstore_light_src, os.path.join(ASSETS_DIR, "playstore-icon.png"))
    shutil.copy2(playstore_light_src, os.path.join(ASSETS_DIR, "playstore_logo_light.png"))
    shutil.copy2(playstore_dark_src, os.path.join(ASSETS_DIR, "playstore_logo_dark.png"))
    
    favicon_light_src = os.path.join(SRC_DIR, "favicon (512 x 512 px)", "favico_logo_light.png")
    favicon_dark_src = os.path.join(SRC_DIR, "favicon (512 x 512 px)", "favico_logo_dark.png")
    shutil.copy2(favicon_light_src, os.path.join(ASSETS_DIR, "favicon.png"))
    shutil.copy2(favicon_light_src, os.path.join(ASSETS_DIR, "icon.png"))
    shutil.copy2(favicon_light_src, os.path.join(ASSETS_DIR, "favico_logo_light.png"))
    shutil.copy2(favicon_dark_src, os.path.join(ASSETS_DIR, "favico_logo_dark.png"))
    print("✓ Play Store and Favicon logos synced to assets/")

    # 3. Adaptive Foreground and Background (Light & Dark)
    fg_light_src = os.path.join(SRC_DIR, "Adaptive Icon Foreground (432 x 432 px)", "master_logo_light.png.png")
    fg_dark_src = os.path.join(SRC_DIR, "Adaptive Icon Foreground (432 x 432 px)", "master_logo_dark.png.png")
    bg_light_src = os.path.join(SRC_DIR, "Adaptive Icon Background (432 x 432 px)", "background_logo_light.png")
    bg_dark_src = os.path.join(SRC_DIR, "Adaptive Icon Background (432 x 432 px)", "background_logo_dark.png")
    
    shutil.copy2(fg_light_src, os.path.join(ASSETS_DIR, "adaptive-icon.png"))
    shutil.copy2(fg_light_src, os.path.join(ASSETS_DIR, "adaptive_icon_light.png"))
    shutil.copy2(fg_dark_src, os.path.join(ASSETS_DIR, "adaptive_icon_dark.png"))
    print("✓ Adaptive icon foregrounds synced to assets/")

    img_fg_light = Image.open(fg_light_src).convert("RGBA")
    img_bg_light = Image.open(bg_light_src).convert("RGBA")
    img_fg_dark = Image.open(fg_dark_src).convert("RGBA")
    img_bg_dark = Image.open(bg_dark_src).convert("RGBA")

    # Android density mappings
    densities = {
        "mdpi": {"adaptive": 108, "legacy": 48, "splash": 288, "notif": 24},
        "hdpi": {"adaptive": 162, "legacy": 72, "splash": 432, "notif": 36},
        "xhdpi": {"adaptive": 216, "legacy": 96, "splash": 576, "notif": 48},
        "xxhdpi": {"adaptive": 324, "legacy": 144, "splash": 864, "notif": 72},
        "xxxhdpi": {"adaptive": 432, "legacy": 192, "splash": 1152, "notif": 96}
    }

    # Generate Mipmap densities for BOTH Light (default) and Dark
    for density, sizes in densities.items():
        mipmap_folder = os.path.join(RES_DIR, f"mipmap-{density}")
        os.makedirs(mipmap_folder, exist_ok=True)

        # --- A. LIGHT (Default ic_launcher) ---
        fg_l_resized = img_fg_light.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        fg_l_resized.save(os.path.join(mipmap_folder, "ic_launcher_foreground.webp"), "WEBP", lossless=True)

        bg_l_resized = img_bg_light.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        bg_l_resized.save(os.path.join(mipmap_folder, "ic_launcher_background.webp"), "WEBP", lossless=True)

        combined_l = Image.alpha_composite(bg_l_resized, fg_l_resized)
        combined_legacy_l = combined_l.resize((sizes["legacy"], sizes["legacy"]), Image.Resampling.LANCZOS)
        combined_legacy_l.save(os.path.join(mipmap_folder, "ic_launcher.webp"), "WEBP", lossless=True)

        circle_mask = Image.new("L", (sizes["legacy"], sizes["legacy"]), 0)
        draw = ImageDraw.Draw(circle_mask)
        draw.ellipse((0, 0, sizes["legacy"] - 1, sizes["legacy"] - 1), fill=255)
        round_l = Image.new("RGBA", (sizes["legacy"], sizes["legacy"]), (0, 0, 0, 0))
        round_l.paste(combined_legacy_l, (0, 0), mask=circle_mask)
        round_l.save(os.path.join(mipmap_folder, "ic_launcher_round.webp"), "WEBP", lossless=True)

        # --- B. DARK (ic_launcher_dark) ---
        fg_d_resized = img_fg_dark.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        fg_d_resized.save(os.path.join(mipmap_folder, "ic_launcher_foreground_dark.webp"), "WEBP", lossless=True)

        bg_d_resized = img_bg_dark.resize((sizes["adaptive"], sizes["adaptive"]), Image.Resampling.LANCZOS)
        bg_d_resized.save(os.path.join(mipmap_folder, "ic_launcher_background_dark.webp"), "WEBP", lossless=True)

        combined_d = Image.alpha_composite(bg_d_resized, fg_d_resized)
        combined_legacy_d = combined_d.resize((sizes["legacy"], sizes["legacy"]), Image.Resampling.LANCZOS)
        combined_legacy_d.save(os.path.join(mipmap_folder, "ic_launcher_dark.webp"), "WEBP", lossless=True)

        round_d = Image.new("RGBA", (sizes["legacy"], sizes["legacy"]), (0, 0, 0, 0))
        round_d.paste(combined_legacy_d, (0, 0), mask=circle_mask)
        round_d.save(os.path.join(mipmap_folder, "ic_launcher_round_dark.webp"), "WEBP", lossless=True)

        # Clean any conflicting PNGs with the same basenames
        conflicts = [
            "ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png", "ic_launcher_background.png",
            "ic_launcher_dark.png", "ic_launcher_round_dark.png", "ic_launcher_foreground_dark.png", "ic_launcher_background_dark.png"
        ]
        for conflict in conflicts:
            p = os.path.join(mipmap_folder, conflict)
            if os.path.exists(p):
                os.remove(p)

    print("✓ Adaptive and legacy WebP mipmaps (Light default + Dark) generated across all densities.")

    # 4. Generate Adaptive XMLs in mipmap-anydpi-v26
    anydpi_folder = os.path.join(RES_DIR, "mipmap-anydpi-v26")
    os.makedirs(anydpi_folder, exist_ok=True)
    
    # Default (Light) XMLs
    with open(os.path.join(anydpi_folder, "ic_launcher.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background"/>\n'
                '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
                '</adaptive-icon>\n')
                
    with open(os.path.join(anydpi_folder, "ic_launcher_round.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background"/>\n'
                '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
                '</adaptive-icon>\n')

    # Dark XMLs
    with open(os.path.join(anydpi_folder, "ic_launcher_dark.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background_dark"/>\n'
                '    <foreground android:drawable="@mipmap/ic_launcher_foreground_dark"/>\n'
                '</adaptive-icon>\n')
                
    with open(os.path.join(anydpi_folder, "ic_launcher_round_dark.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background_dark"/>\n'
                '    <foreground android:drawable="@mipmap/ic_launcher_foreground_dark"/>\n'
                '</adaptive-icon>\n')
    print("✓ Adaptive icon XML descriptors written to mipmap-anydpi-v26/")

    # 5. Monochrome Notification Icon (Android System Status & Lock Alerts)
    notif_svg_src = os.path.join(SRC_DIR, "notification (512 x 512 px)", "notification_logo_light.svg")
    with open(notif_svg_src, "r", encoding="utf-8") as f:
        svg_content = f.read()

    matches = re.findall(r"data:image/([a-zA-Z]+);base64,([^\"]+)", svg_content)
    if not matches:
        raise RuntimeError("No embedded images found in notification_logo_light.svg")

    mask_data = base64.b64decode(matches[0][1])
    mask_img = Image.open(io.BytesIO(mask_data)).convert("L")
    bbox = mask_img.getbbox()
    cropped_mask = mask_img.crop(bbox)

    for density, sizes in densities.items():
        notif_size = sizes["notif"]
        drawable_folder = os.path.join(RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_folder, exist_ok=True)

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

    # 6. Splash Screen Mark (Reverted: Light mark on Dark canvas)
    # The splash canvas background is dark (#121110). Using the light foreground mark (img_fg_dark)
    # ensures high contrast against the dark background without blending.
    for density, sizes in densities.items():
        splash_size = sizes["splash"]
        drawable_folder = os.path.join(RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_folder, exist_ok=True)

        splash_canvas = Image.new("RGBA", (splash_size, splash_size), (0, 0, 0, 0))
        mark_size = int(splash_size * 0.5)
        scaled_mark = img_fg_dark.resize((mark_size, mark_size), Image.Resampling.LANCZOS)
        offset = (splash_size - mark_size) // 2
        splash_canvas.paste(scaled_mark, (offset, offset), mask=scaled_mark)

        out_path = os.path.join(drawable_folder, "splashscreen_logo.png")
        splash_canvas.save(out_path, "PNG")

    # assets/splash-icon.png (512x512 with 256px centered mark)
    splash_assets = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    scaled_mark_512 = img_fg_dark.resize((256, 256), Image.Resampling.LANCZOS)
    splash_assets.paste(scaled_mark_512, (128, 128), mask=scaled_mark_512)
    splash_assets.save(os.path.join(ASSETS_DIR, "splash-icon.png"), "PNG")

    print("✓ Splash screen icons generated across all densities and assets/ (using Light mark on Dark background).")
    print("All branding assets successfully updated from Logos/ (Light default + Dark supported)!")

if __name__ == "__main__":
    run()
