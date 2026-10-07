#!/usr/bin/env python3
"""
Sync approved Blackout branding assets from `blackout-logo-kit/` into `assets/`,
`android/app/src/main/res/`, and `ios/` (if present).

Approved Direction: B — Balanced eclipse (Prepared 7 October 2026).
Authoritative geometry source: `blackout-logo-kit/`.

This script:
- Reads exclusively from `blackout-logo-kit/` (fails clearly if missing).
- Generates high-resolution square Coral launcher/store icon (1024x1024).
- Generates adaptive icon foreground (432x432) and monochrome silhouette (432x432).
- Generates splash screen branding (Coral symbol on #151515 canvas).
- Generates web favicon (512x512).
- Generates Android adaptive XMLs for API 26+ and API 33+ (themed icons).
- Generates Android legacy and notification density drawables.
- Maintains compatibility aliases while actively pointing references to Blackout assets.
- Removes obsolete TimeCell / old logo files.
"""

import os
import sys
import shutil
from PIL import Image, ImageDraw

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
KIT_DIR = os.path.join(ROOT_DIR, "blackout-logo-kit")
ASSETS_DIR = os.path.join(ROOT_DIR, "assets")
ANDROID_RES_DIR = os.path.join(ROOT_DIR, "android", "app", "src", "main", "res")
IOS_DIR = os.path.join(ROOT_DIR, "ios")

# Required inputs from the approved logo kit
REQUIRED_KIT_FILES = [
    os.path.join(KIT_DIR, "png", "blackout-google-play-512.png"),
    os.path.join(KIT_DIR, "png", "blackout-adaptive-foreground-432.png"),
    os.path.join(KIT_DIR, "png", "blackout-adaptive-background-432.png"),
    os.path.join(KIT_DIR, "png", "blackout-monochrome-432.png"),
    os.path.join(KIT_DIR, "png", "blackout-symbol-coral-1024.png"),
    os.path.join(KIT_DIR, "png", "blackout-symbol-coral-512.png"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "blackout_background.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "blackout_foreground.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "blackout_monochrome.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "blackout_notification.xml"),
    os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v26", "ic_blackout.xml"),
    os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v33", "ic_blackout.xml"),
]

def validate_kit():
    if not os.path.isdir(KIT_DIR):
        print(f"ERROR: Approved logo kit not found at: {KIT_DIR}", file=sys.stderr)
        print("Please extract or place 'blackout-logo-kit/' in the repository root.", file=sys.stderr)
        sys.exit(1)

    for req in REQUIRED_KIT_FILES:
        if not os.path.isfile(req):
            rel = os.path.relpath(req, ROOT_DIR)
            print(f"ERROR: Missing required logo kit input: {rel}", file=sys.stderr)
            sys.exit(1)
    print("✓ Verified approved blackout-logo-kit master assets.")

def sync_expo_assets():
    os.makedirs(ASSETS_DIR, exist_ok=True)

    # 1. Standard App Icon (1024x1024 opaque Coral #E8A08F with dark #2A1714 mark)
    play_512 = Image.open(os.path.join(KIT_DIR, "png", "blackout-google-play-512.png")).convert("RGBA")
    icon_1024 = play_512.resize((1024, 1024), Image.Resampling.LANCZOS)
    icon_1024_opaque = Image.new("RGB", (1024, 1024), (232, 160, 143))
    icon_1024_opaque.paste(icon_1024, (0, 0), mask=icon_1024)
    icon_path = os.path.join(ASSETS_DIR, "icon.png")
    icon_1024_opaque.save(icon_path, "PNG")

    # 2. Adaptive Icon Foreground (432x432 transparent)
    fg_src = os.path.join(KIT_DIR, "png", "blackout-adaptive-foreground-432.png")
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive-icon.png"))
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive_icon_light.png"))
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive_icon_dark.png"))

    # 3. Android Themed Monochrome Silhouette (432x432 transparent)
    mono_src = os.path.join(KIT_DIR, "png", "blackout-monochrome-432.png")
    shutil.copy2(mono_src, os.path.join(ASSETS_DIR, "blackout-monochrome.png"))

    # 4. Splash Screen Icon (512x512 transparent with centered Coral mark)
    # Scaled to 256x256 inside 512x512 so it safely fits within Android circular splash masking
    coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "blackout-symbol-coral-1024.png")).convert("RGBA")
    splash_mark = coral_1024.resize((256, 256), Image.Resampling.LANCZOS)
    splash_canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    splash_canvas.paste(splash_mark, (128, 128), mask=splash_mark)
    splash_canvas.save(os.path.join(ASSETS_DIR, "splash-icon.png"), "PNG")

    # 5. Web Favicon (512x512 transparent)
    coral_512_src = os.path.join(KIT_DIR, "png", "blackout-symbol-coral-512.png")
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favicon.png"))
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favico_logo_light.png"))
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favico_logo_dark.png"))

    # 6. Compatibility Master & Playstore Aliases
    shutil.copy2(os.path.join(KIT_DIR, "png", "blackout-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore-icon.png"))
    shutil.copy2(os.path.join(KIT_DIR, "png", "blackout-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore_logo_light.png"))
    shutil.copy2(os.path.join(KIT_DIR, "png", "blackout-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore_logo_dark.png"))
    icon_1024_opaque.save(os.path.join(ASSETS_DIR, "master-logo.png"), "PNG")
    icon_1024_opaque.save(os.path.join(ASSETS_DIR, "master_logo_light.png"), "PNG")
    icon_1024_opaque.save(os.path.join(ASSETS_DIR, "master_logo_dark.png"), "PNG")

    print("✓ Synced Expo assets/ (icon, adaptive-icon, splash-icon, favicon, monochrome, and aliases).")

def sync_android_resources():
    if not os.path.isdir(ANDROID_RES_DIR):
        print("Note: Android res directory not found, skipping Android native resources.")
        return

    drawable_dir = os.path.join(ANDROID_RES_DIR, "drawable")
    os.makedirs(drawable_dir, exist_ok=True)

    # 1. Copy XML drawables
    xml_drawables = [
        "blackout_background.xml",
        "blackout_foreground.xml",
        "blackout_monochrome.xml",
        "blackout_notification.xml",
    ]
    for x in xml_drawables:
        src = os.path.join(KIT_DIR, "android", "res", "drawable", x)
        shutil.copy2(src, os.path.join(drawable_dir, x))

    # Remove obsolete time_cell and old master logo drawables
    obsolete_drawables = [
        "time_cell_master_logo.png",
        "time_cell_master_logo_light.png",
        "time_cell_master_logo_dark.png",
        "blackout_master_logo.png",
        "blackout_master_logo_light.png",
        "blackout_master_logo_dark.png",
    ]
    for obs in obsolete_drawables:
        p = os.path.join(drawable_dir, obs)
        if os.path.exists(p):
            os.remove(p)

    # 2. Android density mappings
    densities = {
        "mdpi": {"legacy": 48, "splash": 288},
        "hdpi": {"legacy": 72, "splash": 432},
        "xhdpi": {"legacy": 96, "splash": 576},
        "xxhdpi": {"legacy": 144, "splash": 864},
        "xxxhdpi": {"legacy": 192, "splash": 1152},
    }

    coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "blackout-symbol-coral-1024.png")).convert("RGBA")

    for density, sizes in densities.items():
        # A. Notification bitmaps
        drawable_density_dir = os.path.join(ANDROID_RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_density_dir, exist_ok=True)
        kit_notif_src = os.path.join(KIT_DIR, "android", "res", f"drawable-{density}", "blackout_notification_bitmap.png")
        if os.path.isfile(kit_notif_src):
            shutil.copy2(kit_notif_src, os.path.join(drawable_density_dir, "blackout_notification.png"))
            shutil.copy2(kit_notif_src, os.path.join(drawable_density_dir, "ic_notification.png"))

        # B. Splash screen logo (centered Coral mark on transparent)
        splash_size = sizes["splash"]
        mark_size = int(splash_size * 0.5)
        scaled_splash_mark = coral_1024.resize((mark_size, mark_size), Image.Resampling.LANCZOS)
        splash_canvas = Image.new("RGBA", (splash_size, splash_size), (0, 0, 0, 0))
        offset = (splash_size - mark_size) // 2
        splash_canvas.paste(scaled_splash_mark, (offset, offset), mask=scaled_splash_mark)
        splash_canvas.save(os.path.join(drawable_density_dir, "splashscreen_logo.png"), "PNG")

        # C. Mipmap launcher icons
        mipmap_density_dir = os.path.join(ANDROID_RES_DIR, f"mipmap-{density}")
        os.makedirs(mipmap_density_dir, exist_ok=True)
        kit_icon_src = os.path.join(KIT_DIR, "android", "res", f"mipmap-{density}", "ic_blackout.png")
        if os.path.isfile(kit_icon_src):
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_blackout.png"))
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_launcher.png"))
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_launcher_dark.png"))

            # Circular mask for round variants
            legacy_size = sizes["legacy"]
            icon_img = Image.open(kit_icon_src).convert("RGBA")
            circle_mask = Image.new("L", (legacy_size, legacy_size), 0)
            draw = ImageDraw.Draw(circle_mask)
            draw.ellipse((0, 0, legacy_size - 1, legacy_size - 1), fill=255)
            round_icon = Image.new("RGBA", (legacy_size, legacy_size), (0, 0, 0, 0))
            round_icon.paste(icon_img, (0, 0), mask=circle_mask)
            round_icon.save(os.path.join(mipmap_density_dir, "ic_blackout_round.png"), "PNG")
            round_icon.save(os.path.join(mipmap_density_dir, "ic_launcher_round.png"), "PNG")
            round_icon.save(os.path.join(mipmap_density_dir, "ic_launcher_round_dark.png"), "PNG")

        # Clean old WebP launcher files to avoid shadowing PNGs
        webp_conflicts = [
            "ic_launcher.webp",
            "ic_launcher_round.webp",
            "ic_launcher_dark.webp",
            "ic_launcher_round_dark.webp",
            "ic_launcher_foreground.webp",
            "ic_launcher_foreground_dark.webp",
            "ic_launcher_background.webp",
            "ic_launcher_background_dark.webp",
        ]
        for w in webp_conflicts:
            p = os.path.join(mipmap_density_dir, w)
            if os.path.exists(p):
                os.remove(p)

    # 3. Adaptive XML descriptors in mipmap-anydpi-v26
    v26_dir = os.path.join(ANDROID_RES_DIR, "mipmap-anydpi-v26")
    os.makedirs(v26_dir, exist_ok=True)
    shutil.copy2(os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v26", "ic_blackout.xml"),
                 os.path.join(v26_dir, "ic_blackout.xml"))

    v26_xml_content = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@drawable/blackout_background"/>\n'
        '    <foreground android:drawable="@drawable/blackout_foreground"/>\n'
        '</adaptive-icon>\n'
    )
    for name in ["ic_launcher.xml", "ic_launcher_round.xml", "ic_launcher_dark.xml", "ic_launcher_round_dark.xml"]:
        with open(os.path.join(v26_dir, name), "w", encoding="utf-8") as f:
            f.write(v26_xml_content)

    # 4. Adaptive XML descriptors in mipmap-anydpi-v33 (with monochrome for themed icons)
    v33_dir = os.path.join(ANDROID_RES_DIR, "mipmap-anydpi-v33")
    os.makedirs(v33_dir, exist_ok=True)
    shutil.copy2(os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v33", "ic_blackout.xml"),
                 os.path.join(v33_dir, "ic_blackout.xml"))

    v33_xml_content = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@drawable/blackout_background"/>\n'
        '    <foreground android:drawable="@drawable/blackout_foreground"/>\n'
        '    <monochrome android:drawable="@drawable/blackout_monochrome"/>\n'
        '</adaptive-icon>\n'
    )
    for name in ["ic_launcher.xml", "ic_launcher_round.xml", "ic_launcher_dark.xml", "ic_launcher_round_dark.xml"]:
        with open(os.path.join(v33_dir, name), "w", encoding="utf-8") as f:
            f.write(v33_xml_content)

    print("✓ Synced Android native drawables, mipmaps (API 26+ adaptive & API 33+ themed monochrome), and notification drawables.")

def sync_ios_resources():
    if not os.path.isdir(IOS_DIR):
        return

    # App icon catalog
    appicon_dir = os.path.join(IOS_DIR, "Blackout", "Images.xcassets", "AppIcon.appiconset")
    if os.path.isdir(appicon_dir):
        shutil.copy2(os.path.join(ASSETS_DIR, "icon.png"), os.path.join(appicon_dir, "App-Icon-1024x1024@1x.png"))
        print("✓ Synced iOS AppIcon 1024x1024 opaque asset.")

    # Splash screen logo catalog
    splash_logo_dir = os.path.join(IOS_DIR, "Blackout", "Images.xcassets", "SplashScreenLogo.imageset")
    if os.path.isdir(splash_logo_dir):
        coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "blackout-symbol-coral-1024.png")).convert("RGBA")
        for scale, filename in [(1, "image.png"), (2, "image@2x.png"), (3, "image@3x.png")]:
            dim = 64 * scale
            scaled = coral_1024.resize((dim, dim), Image.Resampling.LANCZOS)
            scaled.save(os.path.join(splash_logo_dir, filename), "PNG")
        print("✓ Synced iOS SplashScreenLogo imageset.")

def run():
    print("==================================================")
    print("BLACKOUT — BRAND ASSET SYNC PIPELINE")
    print("==================================================")
    validate_kit()
    sync_expo_assets()
    sync_android_resources()
    sync_ios_resources()
    print("==================================================")
    print("✓ All branding assets successfully synchronized!")
    print("==================================================")

if __name__ == "__main__":
    run()
