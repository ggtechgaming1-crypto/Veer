# V43 environment review

This branch starts from a85761f. The V43 village mesh, arena placement,
collision data and character assets remain the originals. Only the village
material receives a shader adjustment. The separate scenery objects are
siblings of the village, outside the hierarchy queried for projectile hits.

## Lighting and geometry

The stone retains its original 4096-pixel color and tangent normal maps.
Its roughness uses the original green channel, with the final value
constrained to 0.69–0.98. Metallic response is disabled. A tiling grit map
modulates normal, color and roughness. The village UV light map combines
36 sky visibility samples and 12 samples of the existing warm sun. It is
static and does not cast moving shadows onto characters.

The outer ground approximates fully rough, non-metallic soil with diffuse
daylight computed at mesh vertices on load. The mesh uses wider spacing in
the distance. Crossed, alpha-tested tree crowns and grass share a cutout
atlas. They stop at fixed radii. The far hills are three layers of procedural
height fields baked into one cylindrical panorama. They have limited parallax
and are only meant to be viewed from the existing playable area.

## Regenerating resources

The Android build uses checked-in textures. To regenerate them from the
repository root, use Python with NumPy, SciPy, Pillow and a C++17 compiler.

    python3 scripts/restore-assets.py
    python3 scripts/landscape/bake.py
    python3 scripts/landscape/trees.py
    python3 scripts/landscape/light.py

The bake assumes the original GLB accessor layout, UVs and temple transform.
Rebake if the temple or the sunlight direction changes. Check shader chunk
names when updating Three.js.

## Regression checks

Run the following with Playwright installed and CHROMIUM_PATH set for
system Chromium.

    node scripts/test-gameplay.cjs
    node scripts/test-heavy-combo.cjs

Verify the skyline through the gate and over both side walls. Check the
courtyard during a running jump, parry and both types of attack. Use the
same device, route, resolution and thermal state for Android frame profiling.

## Cloud measurements

The comparison used the same Chromium SwiftShader renderer at 640 × 360 in
practice mode. After 40 settling updates and two warm-up renders, each
sample advances five 1/60 s simulation steps, renders the full scene and
reads one pixel to synchronize the GPU queue. Timing includes commands to
start attacks and reposition for the combat samples. It excludes JPEG
encoding, the three external inspection views and the HUD compositor.

| 20 matched gameplay samples | Main | Review |
|---|---:|---:|
| Median elapsed time (ms) | 1709 | 1435 |
| Mean elapsed time (ms) | 1781 | 1495 |
| Opening triangles | 45464 | 44244 |
| Opening draw calls | 32 | 38 |

Player positions, camera positions and clip names matched for all samples.
The software renderer is slow and timings vary with host load. The results
do not establish an Android frame rate or a speedup on hardware.
