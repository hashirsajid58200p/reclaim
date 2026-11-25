import fs from "fs";
import path from "path";

const ROOT_DIR = path.resolve(__dirname, "../..");
const KIT_DIR = path.join(ROOT_DIR, "brand");
const ASSETS_DIR = path.join(ROOT_DIR, "assets/brand");
const ANDROID_RES_DIR = path.join(ROOT_DIR, "android/app/src/main/res");

describe("Reclaim Branding & Logo Kit Integration", () => {
  test("master brand kit is intact and contains required assets", () => {
    expect(fs.existsSync(KIT_DIR)).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "USAGE-GUIDE.md"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "asset-manifest.json"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "svg/reclaim-symbol.svg"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "svg/reclaim-lockup-horizontal.svg"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "png/reclaim-google-play-512.png"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "png/reclaim-adaptive-foreground-432.png"))).toBe(true);
    expect(fs.existsSync(path.join(KIT_DIR, "png/reclaim-monochrome-432.png"))).toBe(true);
  });

  test("runtime assets directory contains all approved outputs", () => {
    const requiredAssets = [
      "icon.png",
      "adaptive-icon.png",
      "reclaim-monochrome.png",
      "splash-icon.png",
      "favicon.png",
    ];

    requiredAssets.forEach((asset) => {
      const p = path.join(ASSETS_DIR, asset);
      expect(fs.existsSync(p)).toBe(true);
      const stat = fs.statSync(p);
      expect(stat.size).toBeGreaterThan(500);
    });
  });

  test("android res drawables and XML adaptive descriptors exist and match specifications", () => {
    const drawables = [
      "reclaim_background.xml",
      "reclaim_foreground.xml",
      "reclaim_monochrome.xml",
      "reclaim_notification.xml",
    ];
    drawables.forEach((file) => {
      const p = path.join(ANDROID_RES_DIR, "drawable", file);
      expect(fs.existsSync(p)).toBe(true);
    });

    // API 26 adaptive descriptor
    const v26Launcher = path.join(ANDROID_RES_DIR, "mipmap-anydpi-v26/ic_launcher.xml");
    expect(fs.existsSync(v26Launcher)).toBe(true);
    const v26Content = fs.readFileSync(v26Launcher, "utf-8");
    expect(v26Content).toContain("@drawable/reclaim_background");
    expect(v26Content).toContain("@drawable/reclaim_foreground");

    // API 33 monochrome themed icon descriptor
    const v33Launcher = path.join(ANDROID_RES_DIR, "mipmap-anydpi-v33/ic_launcher.xml");
    expect(fs.existsSync(v33Launcher)).toBe(true);
    const v33Content = fs.readFileSync(v33Launcher, "utf-8");
    expect(v33Content).toContain("@drawable/reclaim_background");
    expect(v33Content).toContain("@drawable/reclaim_foreground");
    expect(v33Content).toContain("@drawable/reclaim_monochrome");
  });

  test("obsolete TimeCell and legacy files are eradicated from res/drawable", () => {
    const obsolete = [
      "time_cell_master_logo.png",
      "time_cell_master_logo_light.png",
      "time_cell_master_logo_dark.png",
      "blackout_background.xml",
      "blackout_foreground.xml",
      "blackout_monochrome.xml",
      "blackout_notification.xml",
    ];
    obsolete.forEach((file) => {
      const p = path.join(ANDROID_RES_DIR, "drawable", file);
      expect(fs.existsSync(p)).toBe(false);
    });
  });

  test("app.json Expo configuration references approved brand colors and assets", () => {
    const appJsonPath = path.join(ROOT_DIR, "app.json");
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf-8"));
    const expo = appJson.expo;

    expect(expo.name).toBe("Reclaim");
    expect(expo.android.package).toBe("com.reclaim.app");
    expect(expo.icon).toBe("./assets/brand/icon.png");
    expect(expo.splash.image).toBe("./assets/brand/splash-icon.png");
    expect(expo.splash.backgroundColor).toBe("#EEF4FB");
    expect(expo.android.adaptiveIcon.backgroundColor).toBe("#EEF4FB");
    expect(expo.android.adaptiveIcon.foregroundImage).toBe("./assets/brand/adaptive-icon.png");
    expect(expo.android.adaptiveIcon.monochromeImage).toBe("./assets/brand/reclaim-monochrome.png");
    expect(expo.web.favicon).toBe("./assets/brand/favicon.png");
  });

  test("colors.xml contains approved splashscreen and launcher background colors", () => {
    const colorsXmlPath = path.join(ANDROID_RES_DIR, "values/colors.xml");
    const colorsXml = fs.readFileSync(colorsXmlPath, "utf-8");

    expect(colorsXml).toContain('<color name="splashscreen_background">#EEF4FB</color>');
    expect(colorsXml).toContain('<color name="iconBackground">#EEF4FB</color>');
    expect(colorsXml).toContain('<color name="colorPrimary">#9CBFF0</color>');
  });
});
