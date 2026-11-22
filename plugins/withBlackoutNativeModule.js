const { withAndroidManifest, withDangerousMod, withMainApplication } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const withBlackoutNativeModule = (config) => {
  // 1. Android Manifest changes
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    if (!manifest["uses-permission"]) {
      manifest["uses-permission"] = [];
    }

    const permissionsToAdd = [
      "android.permission.PACKAGE_USAGE_STATS",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.BIND_ACCESSIBILITY_SERVICE",
      "android.permission.QUERY_ALL_PACKAGES",
      "android.permission.SCHEDULE_EXACT_ALARM",
      "android.permission.RECEIVE_BOOT_COMPLETED",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
      "android.permission.VIBRATE",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
    ];

    for (const perm of permissionsToAdd) {
      if (!manifest["uses-permission"].some((p) => p["$"]["android:name"] === perm)) {
        manifest["uses-permission"].push({
          $: { "android:name": perm },
        });
      }
    }

    if (!manifest["queries"]) {
      manifest["queries"] = [];
    }
    if (!manifest["queries"].some((q) => q.intent)) {
      manifest["queries"].push({
        intent: [
          {
            action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
            category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
          },
        ],
      });
    }

    const mainApplication = config.modResults.manifest.application[0];

    // Ensure accessibility service is declared
    if (!mainApplication["service"]) {
      mainApplication["service"] = [];
    }

    const serviceName = "com.blackout.app.BlackoutAccessibilityService";
    const existingService = mainApplication["service"].find(
      (s) => s["$"]["android:name"] === serviceName
    );

    if (!existingService) {
      mainApplication["service"].push({
        $: {
          "android:name": serviceName,
          "android:permission": "android.permission.BIND_ACCESSIBILITY_SERVICE",
          "android:exported": "true",
          "android:stopWithTask": "false",
          "android:foregroundServiceType": "specialUse",
          "android:label": "Blackout Accessibility Service",
        },
        property: [
          {
            $: {
              "android:name": "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE",
              "android:value": "accessibility_app_limit_enforcement",
            },
          },
        ],
        "intent-filter": [
          {
            action: [
              {
                $: {
                  "android:name": "android.accessibilityservice.AccessibilityService",
                },
              },
            ],
          },
        ],
        "meta-data": [
          {
            $: {
              "android:name": "android.accessibilityservice",
              "android:resource": "@xml/accessibility_service_config",
            },
          },
        ],
      });
    } else {
      existingService["$"]["android:stopWithTask"] = "false";
      existingService["$"]["android:foregroundServiceType"] = "specialUse";
      existingService["property"] = existingService["property"] || [];
      if (
        !existingService["property"].some(
          (p) => p["$"]["android:name"] === "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
        )
      ) {
        existingService["property"].push({
          $: {
            "android:name": "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE",
            "android:value": "accessibility_app_limit_enforcement",
          },
        });
      }
    }

    if (!mainApplication["receiver"]) {
      mainApplication["receiver"] = [];
    }

    const receiverActions = [
      "android.intent.action.BOOT_COMPLETED",
      "android.intent.action.QUICKBOOT_POWERON",
      "android.intent.action.MY_PACKAGE_REPLACED",
    ];

    for (const receiverName of [
      "com.blackout.app.MidnightResetReceiver",
      "com.blackout.app.WeeklySummaryReceiver",
    ]) {
      const existingReceiver = mainApplication["receiver"].find(
        (r) =>
          r["$"]["android:name"] === receiverName ||
          r["$"]["android:name"] === `.${receiverName.split(".").pop()}`
      );

      if (!existingReceiver) {
        mainApplication["receiver"].push({
          $: {
            "android:name": receiverName,
            "android:exported": "false",
          },
          "intent-filter": [
            {
              action: receiverActions.map((act) => ({
                $: { "android:name": act },
              })),
            },
          ],
        });
      } else {
        if (!existingReceiver["intent-filter"] || existingReceiver["intent-filter"].length === 0) {
          existingReceiver["intent-filter"] = [{ action: [] }];
        }
        const actions = existingReceiver["intent-filter"][0].action || [];
        for (const act of receiverActions) {
          if (!actions.some((a) => a["$"]["android:name"] === act)) {
            actions.push({ $: { "android:name": act } });
          }
        }
        existingReceiver["intent-filter"][0].action = actions;
      }
    }

    if (!mainApplication["activity"]) {
      mainApplication["activity"] = [];
    }
    const blockedActivityName = ".BlockedAppActivity";
    const existingBlockedActivity = mainApplication["activity"].find(
      (a) =>
        a["$"]["android:name"] === blockedActivityName ||
        a["$"]["android:name"] === "com.blackout.app.BlockedAppActivity"
    );
    const blockedActivityAttrs = {
      "android:name": blockedActivityName,
      "android:exported": "false",
      "android:excludeFromRecents": "true",
      "android:noHistory": "true",
      "android:launchMode": "singleTop",
      "android:taskAffinity": "",
      "android:screenOrientation": "portrait",
      "android:theme": "@style/Theme.AppCompat.DayNight.NoActionBar",
    };
    if (!existingBlockedActivity) {
      mainApplication["activity"].push({ $: blockedActivityAttrs });
    } else {
      Object.assign(existingBlockedActivity["$"], blockedActivityAttrs);
    }

    return config;
  });

  // 2. Add native Kotlin source files and xml configs
  config = withDangerousMod(config, [
    "android",
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const fontDir = path.join(projectRoot, "android/app/src/main/assets/fonts");
      fs.mkdirSync(fontDir, { recursive: true });
      for (const weight of ["Regular", "Medium", "SemiBold", "Bold"]) {
        const filename = `Inter-${weight}.otf`;
        fs.copyFileSync(path.join(projectRoot, "assets/fonts", filename), path.join(fontDir, filename));
      }
      const resXmlDir = path.join(
        projectRoot,
        "android",
        "app",
        "src",
        "main",
        "res",
        "xml"
      );
      const resValuesDir = path.join(
        projectRoot,
        "android",
        "app",
        "src",
        "main",
        "res",
        "values"
      );

      fs.mkdirSync(resXmlDir, { recursive: true });
      fs.mkdirSync(resValuesDir, { recursive: true });

      // Ensure accessibility_service_description string exists in strings.xml
      const stringsXmlPath = path.join(resValuesDir, "strings.xml");
      const descString = `<string name="accessibility_service_description">Used by Blackout to detect foreground app launches and enforce app lock limits.</string>`;
      if (fs.existsSync(stringsXmlPath)) {
        let existingContent = fs.readFileSync(stringsXmlPath, "utf8");
        if (!existingContent.includes("accessibility_service_description")) {
          existingContent = existingContent.replace(
            "</resources>",
            `    ${descString}\n</resources>`
          );
          fs.writeFileSync(stringsXmlPath, existingContent);
        }
      } else {
        fs.writeFileSync(
          stringsXmlPath,
          `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">Blackout</string>\n    ${descString}\n</resources>`
        );
      }

      // Create accessibility_service_config.xml
      const xmlContent = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="0" />
`;
      fs.writeFileSync(
        path.join(resXmlDir, "accessibility_service_config.xml"),
        xmlContent
      );

      // Create device_admin.xml
      const deviceAdminXmlContent = `<?xml version="1.0" encoding="utf-8"?>
<device-admin xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-policies>
        <force-lock />
    </uses-policies>
</device-admin>
`;
      fs.writeFileSync(
        path.join(resXmlDir, "device_admin.xml"),
        deviceAdminXmlContent
      );

      return config;
    },
  ]);

  // 3. MainApplication changes to register BlackoutPackage
  config = withMainApplication(config, (config) => {
    let contents = config.modResults.contents;
    if (!contents.includes("BlackoutPackage()")) {
      contents = contents.replace(
        "val packages = PackageList(this).packages",
        "val packages = PackageList(this).packages.toMutableList()\n            packages.add(BlackoutPackage())"
      );
      config.modResults.contents = contents;
    }
    return config;
  });

  return config;
};

module.exports = withBlackoutNativeModule;
