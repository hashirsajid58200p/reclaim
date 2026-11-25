describe("NativeBridge Contract & Android Fallbacks (Phase 2)", () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  const loadBridge = (platformOS: "android" | "ios", moduleImpl: Record<string, any> = {}) => {
    jest.resetModules();
    jest.doMock("react-native", () => ({
      NativeModules: {
        ReclaimModule: moduleImpl,
      },
      Platform: {
        OS: platformOS,
        select: (obj: any) => obj[platformOS] || obj.default,
      },
      AppState: { currentState: "active", addEventListener: jest.fn() },
      Share: { share: jest.fn(), sharedAction: "sharedAction" },
    }));
    const { NativeBridge } = require("../services/nativeBridge") as typeof import("../services/nativeBridge");
    const IntentLauncher = require("expo-intent-launcher");
    return { NativeBridge, IntentLauncher };
  };

  it("never returns fake true when ReclaimModule methods are missing on Android", async () => {
    const { NativeBridge } = loadBridge("android", {});

    expect((NativeBridge as any).uninstallPackage).toBeUndefined();
    expect(await NativeBridge.isDeviceAdminActive()).toBe(false);
    expect(await NativeBridge.requestDeviceAdmin()).toBe(false);
    expect(await NativeBridge.removeDeviceAdmin()).toBe(false);
    expect(await NativeBridge.checkUsageStatsPermission()).toBe(false);
    expect(await NativeBridge.checkOverlayPermission()).toBe(false);
    expect(await NativeBridge.checkAccessibilityPermission()).toBe(false);
    expect(await NativeBridge.canScheduleExactAlarms()).toBe(false);
    expect(await NativeBridge.unlockPackage("com.test")).toBe(false);
    expect(await NativeBridge.syncBankingExclusions(["com.bank"])).toBe(false);
    expect(await NativeBridge.pauseEnforcement()).toBe(false);
    expect(await NativeBridge.resumeEnforcement()).toBe(false);
    expect(await NativeBridge.hasNotificationPermission()).toBe(false);
    expect(await NativeBridge.requestNotificationPermission()).toBe(false);
    expect(await NativeBridge.isBatteryOptimizationIgnored()).toBe(false);
    expect(await NativeBridge.requestIgnoreBatteryOptimization()).toBe(false);
    expect(await NativeBridge.setAppIcon("glacier_light")).toBe(false);
    expect(await NativeBridge.stopFocusSession()).toBe(false);
    expect(await NativeBridge.clearLogs()).toBe(false);
    expect(await NativeBridge.restoreNativePrefsSnapshot("{}")).toBe(false);
    await expect(NativeBridge.startFocusSession(25)).rejects.toThrow();

    const diagnostics = await NativeBridge.getDiagnostics();
    expect(diagnostics.isAccessibilityActive).toBe(false);
    expect(diagnostics.accessibilityState).toBe("DISABLED");
    expect(diagnostics.isMonitorServiceRunning).toBe(false);
    expect(diagnostics.canScheduleExactAlarms).toBe(false);
    expect(diagnostics.isBatteryIgnored).toBe(false);
    expect(diagnostics.isNotificationGranted).toBe(false);
    expect(diagnostics.isDeviceAdminActive).toBe(false);
  });

  it("never returns fake true when ReclaimModule methods reject on Android", async () => {
    const err = new Error("Native error");
    const { NativeBridge } = loadBridge("android", {
      isDeviceAdminActive: jest.fn().mockRejectedValue(err),
      requestDeviceAdmin: jest.fn().mockRejectedValue(err),
      removeDeviceAdmin: jest.fn().mockRejectedValue(err),
      hasUsageStatsPermission: jest.fn().mockRejectedValue(err),
      hasOverlayPermission: jest.fn().mockRejectedValue(err),
      hasAccessibilityPermission: jest.fn().mockRejectedValue(err),
      canScheduleExactAlarms: jest.fn().mockRejectedValue(err),
      unlockPackage: jest.fn().mockRejectedValue(err),
      syncBankingExclusions: jest.fn(() => { throw err; }),
      pauseEnforcement: jest.fn().mockRejectedValue(err),
      resumeEnforcement: jest.fn().mockRejectedValue(err),
      hasNotificationPermission: jest.fn().mockRejectedValue(err),
      requestNotificationPermission: jest.fn().mockRejectedValue(err),
      isBatteryOptimizationIgnored: jest.fn().mockRejectedValue(err),
      requestIgnoreBatteryOptimization: jest.fn().mockRejectedValue(err),
      setAppIcon: jest.fn().mockRejectedValue(err),
      stopFocusSession: jest.fn().mockRejectedValue(err),
      clearLogs: jest.fn().mockRejectedValue(err),
      restoreNativePrefsSnapshot: jest.fn().mockRejectedValue(err),
      getDiagnostics: jest.fn().mockRejectedValue(err),
      rearmDiagnostics: jest.fn().mockRejectedValue(err),
      getTodayUsage: jest.fn().mockRejectedValue(new Error("USAGE_STATS_ERROR")),
      startFocusSession: jest.fn().mockRejectedValue(new Error("FOCUS_SESSION_ERROR")),
    });

    expect(await NativeBridge.isDeviceAdminActive()).toBe(false);
    expect(await NativeBridge.requestDeviceAdmin()).toBe(false);
    expect(await NativeBridge.removeDeviceAdmin()).toBe(false);
    expect(await NativeBridge.checkUsageStatsPermission()).toBe(false);
    expect(await NativeBridge.checkOverlayPermission()).toBe(false);
    expect(await NativeBridge.checkAccessibilityPermission()).toBe(false);
    expect(await NativeBridge.canScheduleExactAlarms()).toBe(false);
    expect(await NativeBridge.unlockPackage("com.test")).toBe(false);
    expect(await NativeBridge.syncBankingExclusions(["com.bank"])).toBe(false);
    expect(await NativeBridge.pauseEnforcement()).toBe(false);
    expect(await NativeBridge.resumeEnforcement()).toBe(false);
    expect(await NativeBridge.hasNotificationPermission()).toBe(false);
    expect(await NativeBridge.requestNotificationPermission()).toBe(false);
    expect(await NativeBridge.isBatteryOptimizationIgnored()).toBe(false);
    expect(await NativeBridge.requestIgnoreBatteryOptimization()).toBe(false);
    expect(await NativeBridge.setAppIcon("glacier_light")).toBe(false);
    expect(await NativeBridge.stopFocusSession()).toBe(false);
    expect(await NativeBridge.clearLogs()).toBe(false);
    expect(await NativeBridge.restoreNativePrefsSnapshot("{}")).toBe(false);
    await expect(NativeBridge.getTodayUsageStats("com.test")).rejects.toThrow("USAGE_STATS_ERROR");
    await expect(NativeBridge.startFocusSession(25)).rejects.toThrow("FOCUS_SESSION_ERROR");

    const diag = await NativeBridge.rearmDiagnostics();
    expect(diag.isAccessibilityActive).toBe(false);
    expect(diag.isBatteryIgnored).toBe(false);
    expect(diag.isNotificationGranted).toBe(false);
    expect(diag.isDeviceAdminActive).toBe(false);
  });

  it("delegates openNotificationSettings and removeDeviceAdmin cleanly on Android, and no-ops on non-Android", async () => {
    const openNotificationSettings = jest.fn();
    const removeDeviceAdmin = jest.fn().mockResolvedValue(true);
    const { NativeBridge: androidBridge } = loadBridge("android", {
      openNotificationSettings,
      removeDeviceAdmin,
    });

    androidBridge.openNotificationSettings();
    expect(openNotificationSettings).toHaveBeenCalledTimes(1);
    expect(await androidBridge.removeDeviceAdmin()).toBe(true);
    expect(removeDeviceAdmin).toHaveBeenCalledTimes(1);

    const { NativeBridge: iosBridge } = loadBridge("ios", {
      openNotificationSettings,
      removeDeviceAdmin,
    });
    iosBridge.openNotificationSettings();
    expect(openNotificationSettings).toHaveBeenCalledTimes(1);
  });
});
