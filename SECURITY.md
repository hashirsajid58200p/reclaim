# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.x | Supported |
| < 1.0 | Not supported |

## Reporting a Vulnerability

If you discover a security or privacy vulnerability in Reclaim, please report it privately through **GitHub Private Vulnerability Reporting** (Security Advisories) in the repository's **Security** tab. Please do not open a public GitHub issue for security reports.

- Target acknowledgment window: within **72 hours**.
- Please include reproduction steps, affected Android version/OEM if device-specific, and any relevant build configuration details.

## Security & Privacy Guarantees

Reclaim is engineered as a 100% offline, local-only Android utility:

1. **Zero Network Egress in Release Builds:** Release builds strip `android.permission.INTERNET` at manifest merge time (`tools:node="remove"`), preventing network access even from transitive dependencies. You can verify this on any release APK with `aapt2 dump permissions app-release.apk`.
2. **Encrypted Local Native State:** Enforcement lock states, category limits, downtime schedules, and focus session metadata are stored locally using Android `EncryptedSharedPreferences` backed by Android Keystore (`AES256-GCM` / `AES256-SIV`), alongside local React Native `AsyncStorage`.
3. **Minimal Accessibility Scope & Banking Compatibility:**
   - The default `banking_safe` mode enforces limits via `AppMonitorService` (`specialUse` foreground service) and incremental `UsageEvents`, keeping `ReclaimAccessibilityService` inactive/unscoped for banking apps.
   - `ReclaimAccessibilityService` declares `android:canRetrieveWindowContent="false"`, avoids `flagRetrieveInteractiveWindows`, never logs keystrokes or scrapes window hierarchies, uses `FLAG_NOT_FOCUSABLE` overlays, and excludes detected/user-selected banking, wallet, and 2FA apps.
4. **No Hardcoded Release Secrets:** Debug keystores are restricted to debug builds. Release signing reads credentials solely from environment variables or untracked local Gradle properties.
