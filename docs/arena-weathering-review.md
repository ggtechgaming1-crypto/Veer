# Arena weathering review

Base: approved main `142f290a7bf692a5429326aa32be53a4b3b1dd06`.

- Existing village GLB geometry, original carved textures, baked light, height grid, collision, character and combat code are unchanged. Weathering is layered on the village material only via a small deterministic seamless 128x128 packed texture. Independently varying world-space masks produce rough erosion, polished floor zones, and irregular granular moss. Moss is strongest in damp lower areas, sparse on the floor, and many areas remain unaltered sandstone.
- Static growth is attached by actual terrain/stone triangle raycasts. Five separated vines, 254 shaped green leaves with raised central veins and curled outward tips, and 129 scattered short grass tufts. The entire new growth uses three merged meshes (4878 triangles total), independent of the village collision/raycast hierarchy, with no per-frame vegetation processing. Tall vine branches follow the stone rather than bridge gaps; some leaves project outward slightly.
- Original map is still 10,000 triangles. Test `scripts/probe-arena-weather.cjs` checks the geometry budget, original arena triangle count and separate scene hierarchy, catches page/shader errors, captures regular gameplay and three close-up views for visual review. Actual mobile performance requires phone testing.
- No APK or GitHub push for this version until user approval of the visual review.
