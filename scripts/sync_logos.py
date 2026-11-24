#!/usr/bin/env python3
"""
Sync approved Reclaim branding assets from `reclaim-logo-kit/` into `assets/`,
`android/app/src/main/res/`, and `ios/` (if present).

Approved Direction: Storybook Ink Hourglass (Glacier default + 5 themed variants).
Authoritative geometry source: `reclaim-logo-kit/`.
"""

import os
import sys
import shutil
from PIL import Image, ImageDraw

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
KIT_DIR = os.path.join(ROOT_DIR, "reclaim-logo-kit")
ASSETS_DIR = os.path.join(ROOT_DIR, "assets")
ANDROID_RES_DIR = os.path.join(ROOT_DIR, "android", "app", "src", "main", "res")
IOS_DIR = os.path.join(ROOT_DIR, "ios")

REQUIRED_KIT_FILES = [
    os.path.join(KIT_DIR, "png", "reclaim-google-play-512.png"),
    os.path.join(KIT_DIR, "png", "reclaim-adaptive-foreground-432.png"),
    os.path.join(KIT_DIR, "png", "reclaim-adaptive-background-432.png"),
    os.path.join(KIT_DIR, "png", "reclaim-monochrome-432.png"),
    os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-1024.png"),
    os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-512.png"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "reclaim_background.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "reclaim_foreground.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "reclaim_monochrome.xml"),
    os.path.join(KIT_DIR, "android", "res", "drawable", "reclaim_notification.xml"),
    os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v26", "ic_reclaim.xml"),
    os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v33", "ic_reclaim.xml"),
]


def validate_kit():
    if not os.path.isdir(KIT_DIR):
        print(f"ERROR: Approved logo kit not found at: {KIT_DIR}", file=sys.stderr)
        sys.exit(1)

    for req in REQUIRED_KIT_FILES:
        if not os.path.isfile(req):
            rel = os.path.relpath(req, ROOT_DIR)
            print(f"ERROR: Missing required logo kit input: {rel}", file=sys.stderr)
            sys.exit(1)
    print("✓ Verified approved reclaim-logo-kit master assets.")


def sync_expo_assets():
    os.makedirs(ASSETS_DIR, exist_ok=True)

    # 1. Standard App Icon (1024x1024 opaque Glacier Light canvas #EEF4FB)
    play_512 = Image.open(os.path.join(KIT_DIR, "png", "reclaim-google-play-512.png")).convert("RGBA")
    icon_1024 = play_512.resize((1024, 1024), Image.Resampling.LANCZOS)
    icon_1024_opaque = Image.new("RGB", (1024, 1024), (238, 244, 251))
    icon_1024_opaque.paste(icon_1024, (0, 0), mask=icon_1024)
    icon_1024_opaque.save(os.path.join(ASSETS_DIR, "icon.png"), "PNG")

    # 2. Adaptive Icon Foreground (432x432 transparent)
    fg_src = os.path.join(KIT_DIR, "png", "reclaim-adaptive-foreground-432.png")
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive-icon.png"))
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive_icon_light.png"))
    shutil.copy2(fg_src, os.path.join(ASSETS_DIR, "adaptive_icon_dark.png"))

    # 3. Android Themed Monochrome Silhouette (432x432 transparent)
    mono_src = os.path.join(KIT_DIR, "png", "reclaim-monochrome-432.png")
    shutil.copy2(mono_src, os.path.join(ASSETS_DIR, "reclaim-monochrome.png"))
    old_mono = os.path.join(ASSETS_DIR, "blackout-monochrome.png")
    if os.path.exists(old_mono):
        os.remove(old_mono)

    # 4. Splash Screen Icon (512x512 transparent with centered Coral mark)
    coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-1024.png")).convert("RGBA")
    splash_mark = coral_1024.resize((256, 256), Image.Resampling.LANCZOS)
    splash_canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    splash_canvas.paste(splash_mark, (128, 128), mask=splash_mark)
    splash_canvas.save(os.path.join(ASSETS_DIR, "splash-icon.png"), "PNG")

    # 5. Web Favicon (512x512 transparent)
    coral_512_src = os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-512.png")
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favicon.png"))
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favico_logo_light.png"))
    shutil.copy2(coral_512_src, os.path.join(ASSETS_DIR, "favico_logo_dark.png"))

    # 6. Compatibility Master & Playstore Aliases
    shutil.copy2(os.path.join(KIT_DIR, "png", "reclaim-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore-icon.png"))
    shutil.copy2(os.path.join(KIT_DIR, "png", "reclaim-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore_logo_light.png"))
    shutil.copy2(os.path.join(KIT_DIR, "png", "reclaim-google-play-512.png"), os.path.join(ASSETS_DIR, "playstore_logo_dark.png"))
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

    # 1. Copy base + themed XML drawables
    xml_drawables = [
        "reclaim_background.xml",
        "reclaim_foreground.xml",
        "reclaim_monochrome.xml",
        "reclaim_notification.xml",
    ]
    theme_keys = ["glacier", "coral", "ocean", "mint", "apricot"]
    for tk in theme_keys:
        for mode in ("light", "dark"):
            xml_drawables.append(f"reclaim_background_{tk}_{mode}.xml")
            xml_drawables.append(f"reclaim_foreground_{tk}_{mode}.xml")
    for x in xml_drawables:
        src = os.path.join(KIT_DIR, "android", "res", "drawable", x)
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(drawable_dir, x))

    # Remove obsolete TimeCell / Blackout drawables
    obsolete_drawables = [
        "time_cell_master_logo.png",
        "time_cell_master_logo_light.png",
        "time_cell_master_logo_dark.png",
        "blackout_master_logo.png",
        "blackout_master_logo_light.png",
        "blackout_master_logo_dark.png",
        "blackout_background.xml",
        "blackout_foreground.xml",
        "blackout_monochrome.xml",
        "blackout_notification.xml",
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

    coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-1024.png")).convert("RGBA")

    for density, sizes in densities.items():
        # A. Notification bitmaps
        drawable_density_dir = os.path.join(ANDROID_RES_DIR, f"drawable-{density}")
        os.makedirs(drawable_density_dir, exist_ok=True)
        kit_notif_src = os.path.join(KIT_DIR, "android", "res", f"drawable-{density}", "reclaim_notification_bitmap.png")
        if os.path.isfile(kit_notif_src):
            shutil.copy2(kit_notif_src, os.path.join(drawable_density_dir, "reclaim_notification.png"))
            shutil.copy2(kit_notif_src, os.path.join(drawable_density_dir, "ic_notification.png"))
        old_notif = os.path.join(drawable_density_dir, "blackout_notification.png")
        if os.path.exists(old_notif):
            os.remove(old_notif)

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
        kit_icon_src = os.path.join(KIT_DIR, "android", "res", f"mipmap-{density}", "ic_reclaim.png")
        if os.path.isfile(kit_icon_src):
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_reclaim.png"))
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_launcher.png"))
            shutil.copy2(kit_icon_src, os.path.join(mipmap_density_dir, "ic_launcher_dark.png"))

            legacy_size = sizes["legacy"]
            icon_img = Image.open(kit_icon_src).convert("RGBA")
            circle_mask = Image.new("L", (legacy_size, legacy_size), 0)
            draw = ImageDraw.Draw(circle_mask)
            draw.ellipse((0, 0, legacy_size - 1, legacy_size - 1), fill=255)
            round_icon = Image.new("RGBA", (legacy_size, legacy_size), (0, 0, 0, 0))
            round_icon.paste(icon_img, (0, 0), mask=circle_mask)
            round_icon.save(os.path.join(mipmap_density_dir, "ic_reclaim_round.png"), "PNG")
            round_icon.save(os.path.join(mipmap_density_dir, "ic_launcher_round.png"), "PNG")

        # Sync themed legacy launcher bitmaps (including ic_launcher_dark -> glacier_dark)
        for tk in theme_keys:
            for mode in ("light", "dark"):
                t_src = os.path.join(KIT_DIR, "android", "res", f"mipmap-{density}", f"ic_launcher_{tk}_{mode}.png")
                if os.path.isfile(t_src):
                    t_img = Image.open(t_src).convert("RGBA")
                    t_round = Image.new("RGBA", (legacy_size, legacy_size), (0, 0, 0, 0))
                    c_mask = Image.new("L", (legacy_size, legacy_size), 0)
                    ImageDraw.Draw(c_mask).ellipse((0, 0, legacy_size - 1, legacy_size - 1), fill=255)
                    t_round.paste(t_img, (0, 0), mask=c_mask)

                    shutil.copy2(t_src, os.path.join(mipmap_density_dir, f"ic_launcher_{tk}_{mode}.png"))
                    t_round.save(os.path.join(mipmap_density_dir, f"ic_launcher_round_{tk}_{mode}.png"), "PNG")
                    if tk == "glacier" and mode == "dark":
                        shutil.copy2(t_src, os.path.join(mipmap_density_dir, "ic_launcher_dark.png"))
                        t_round.save(os.path.join(mipmap_density_dir, "ic_launcher_round_dark.png"), "PNG")

        for old_ic in ["ic_blackout.png", "ic_blackout_round.png"]:
            p = os.path.join(mipmap_density_dir, old_ic)
            if os.path.exists(p):
                os.remove(p)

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
    shutil.copy2(
        os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v26", "ic_reclaim.xml"),
        os.path.join(v26_dir, "ic_reclaim.xml"),
    )
    old_v26 = os.path.join(v26_dir, "ic_blackout.xml")
    if os.path.exists(old_v26):
        os.remove(old_v26)

    def write_adaptive_pair(api_dir: str, include_mono: bool):
        def make_xml(bg_name: str, fg_name: str) -> str:
            mono_line = '    <monochrome android:drawable="@drawable/reclaim_monochrome"/>\n' if include_mono else ""
            return (
                '<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                f'    <background android:drawable="@drawable/{bg_name}"/>\n'
                f'    <foreground android:drawable="@drawable/{fg_name}"/>\n'
                f'{mono_line}'
                '</adaptive-icon>\n'
            )

        # Default Light (MainActivityLight) -> glacier light
        for name in ["ic_launcher.xml", "ic_launcher_round.xml"]:
            with open(os.path.join(api_dir, name), "w", encoding="utf-8") as f:
                f.write(make_xml("reclaim_background", "reclaim_foreground"))
        # Default Dark (MainActivityDark) -> glacier dark
        for name in ["ic_launcher_dark.xml", "ic_launcher_round_dark.xml"]:
            with open(os.path.join(api_dir, name), "w", encoding="utf-8") as f:
                f.write(make_xml("reclaim_background_glacier_dark", "reclaim_foreground_glacier_dark"))
        # All 5 theme × light/dark descriptors
        for tk in theme_keys:
            for mode in ("light", "dark"):
                xml_str = make_xml(f"reclaim_background_{tk}_{mode}", f"reclaim_foreground_{tk}_{mode}")
                for prefix in ("ic_launcher", "ic_launcher_round"):
                    with open(os.path.join(api_dir, f"{prefix}_{tk}_{mode}.xml"), "w", encoding="utf-8") as f:
                        f.write(xml_str)

    write_adaptive_pair(v26_dir, include_mono=False)

    # 4. Adaptive XML descriptors in mipmap-anydpi-v33 (with monochrome for themed icons)
    v33_dir = os.path.join(ANDROID_RES_DIR, "mipmap-anydpi-v33")
    os.makedirs(v33_dir, exist_ok=True)
    shutil.copy2(
        os.path.join(KIT_DIR, "android", "res", "mipmap-anydpi-v33", "ic_reclaim.xml"),
        os.path.join(v33_dir, "ic_reclaim.xml"),
    )
    old_v33 = os.path.join(v33_dir, "ic_blackout.xml")
    if os.path.exists(old_v33):
        os.remove(old_v33)

    write_adaptive_pair(v33_dir, include_mono=True)

    print("✓ Synced Android native drawables, mipmaps (API 26+ adaptive & API 33+ themed monochrome), and notification drawables.")


def sync_ios_resources():
    if not os.path.isdir(IOS_DIR):
        return

    ios_app_dir = "Reclaim" if os.path.isdir(os.path.join(IOS_DIR, "Reclaim")) else "Blackout"
    appicon_dir = os.path.join(IOS_DIR, ios_app_dir, "Images.xcassets", "AppIcon.appiconset")
    if os.path.isdir(appicon_dir):
        shutil.copy2(os.path.join(ASSETS_DIR, "icon.png"), os.path.join(appicon_dir, "App-Icon-1024x1024@1x.png"))
        print("✓ Synced iOS AppIcon 1024x1024 opaque asset.")

    splash_logo_dir = os.path.join(IOS_DIR, ios_app_dir, "Images.xcassets", "SplashScreenLogo.imageset")
    if os.path.isdir(splash_logo_dir):
        coral_1024 = Image.open(os.path.join(KIT_DIR, "png", "reclaim-symbol-coral-1024.png")).convert("RGBA")
        for scale, filename in [(1, "image.png"), (2, "image@2x.png"), (3, "image@3x.png")]:
            dim = 64 * scale
            scaled = coral_1024.resize((dim, dim), Image.Resampling.LANCZOS)
            scaled.save(os.path.join(splash_logo_dir, filename), "PNG")
        print("✓ Synced iOS SplashScreenLogo imageset.")


def run():
    print("==================================================")
    print("RECLAIM — BRAND ASSET SYNC PIPELINE")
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
