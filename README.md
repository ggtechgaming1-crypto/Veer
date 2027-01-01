# Veer – Android action game

Current source: V43 heavy-combo review. The game includes the four-hit sword combo, heavy charged slash, aerial ground pound and separate standing and running jumps with a 3.075-unit rise and speed-based travel (walk 5.8, jog 8.8, sprint 11.2 world units on clear terrain). The original character, enemy, weapons and arena assets are preserved. The heavy attack button has an independent four-tap combo, and the existing normal combo, charge and aerial attack remain separate. The review APK uses `com.ggtech.kingdom.previewx.ci.heavyreview` so it can be tested alongside the previous CI and original signed games.

## Build

Push or manually run **Build Veer Android APK** in GitHub Actions. The workflow builds and verifies an offline APK, then stores it as an artifact. The CI package (`com.ggtech.kingdom.previewx.ci`) intentionally installs separately from the original signed test game. CI uses a disposable signing certificate, so successive CI runs may not update each other. The existing private-signed installation is unaffected.

For local development, install Android SDK platform 34, Build Tools 34.0.0 and JDK 17, then run `bash scripts/build-apk.sh`. To sign an update to the original package, supply the original private keystore and password file via `VEER_KEYSTORE`, `VEER_KEY_PASSWORD_FILE` (and optionally `VEER_KEY_ALIAS`) in a private environment. Never commit signing material.

The normal jumps use original full-body poses in `www/veer-jump.js`. Sword donor animation: KinemIQ / Quaternius Universal Animation Library, CC0 1.0. Three.js licence is included in `www/THREE-LICENSE.txt`. Original supplied game assets are part of this project.

## Large assets

The three largest GLBs are stored as contiguous binary parts to fit the repository upload transport. `python3 scripts/restore-assets.py` restores their original, SHA-256-verified bytes into `www/assets/`; the APK build invokes this automatically. Run this once before opening the web game locally.
