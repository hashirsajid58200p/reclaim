## Summary

<!-- Briefly describe what this pull request changes and why. -->

## Related Issues

<!-- Closes #... -->

## Verification Checklist

- [ ] `npm run tsc` passes with zero errors
- [ ] `npm test -- --watchAll=false --ci` passes
- [ ] `python3 scripts/sync_logos.py --check` passes
- [ ] `cd android && ./gradlew testDebugUnitTest assembleDebug --no-daemon` passes
- [ ] No `INTERNET` permission added to `main` or `release` manifests, and no secrets, keystores, or local machine paths included
- [ ] Manifest `ComponentName` classes under `com.reclaim.app` remain unchanged
