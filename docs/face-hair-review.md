# Veer V43 face and hair review

The source character is the 34-joint, single skinned mesh in the V43 asset parts.
Restore it with `python3 scripts/restore-assets.py`. Its original SHA-256 is
`dd6e4049a4862963c5b66b96a0f79c941a9229eb0179cbdb6618d96e12123b51`.
The game still loads that GLB and uses its original texture atlas and clips.

## Reproducing the geometry

Run `python3 scripts/build-expression-mesh.py` with NumPy and Pillow installed
to regenerate the checked-in binary. The cuts and the atlas mask are specific
to this model. Recheck them if the bind pose, topology or UVs change.

The binary stores four little-endian uint32 counts (base vertices, added
vertices, retained triangles, new triangles), then 17 floats per new vertex
(position in mm, normal, UV, four joint indices, four weights and region ID),
uint16 retained triangle IDs, uint16 new triangle indices and one byte per
original vertex for the hair mask.

The game applies this data once. Gaze uses the atlas on curved eye surfaces.
The lids roll over those surfaces. Jaw and lip controls separate the lip edges
around a recessed mouth with two dental arches. Hair motion uses one damped
spring in head space with a weighted response across the curls. The movement
is bounded and has no strand-level collision solver.

## Checking the build

With Playwright and Chromium available, run these from the repository root.
Set CHROMIUM_PATH if using system Chromium.

    node scripts/test-expression.cjs
    node scripts/test-gameplay.cjs
    node scripts/test-heavy-combo.cjs

The first test runs the game simulation at fixed intervals. It reports mean CPU
milliseconds per update and the expression portion of that time. Rendering,
Android WebView scheduling and GPU time are excluded. Compare frame times on
the same phone and in the same scene against V43. Check the front and profile
at rest, the jaw during both sword combos and the back curls during a running
jump and landing. The debug camera used for external portraits is not shipped.
