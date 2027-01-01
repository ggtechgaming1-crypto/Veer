# Bow fix 1: fast initial aim

Base: test Build 21, review commit 123b83c4be0dbddf232d5de1129af235a1c4e6ec. Scope: first bow bug only; no APK/push. Shortest root and camera turn now 0.22 s rather than 1.05 s; visible nocked arrow starts directly toward the locked enemy rather than interpolating laterally until 0.9 s. Initial draw blend is shortened, draw clip accelerated, and quick release waits for turn and draw readiness; hold elapsed remains independent. Existing manual aim cancellation, charge thresholds of 1/2 seconds, 50/100/200 damage and released arrow trail/camera unchanged. No change to repeated bow stow or movement/dodge.

Actual game update tests: eight target directions × 30/60 Hz, shortest turn 0.2333 s, front aim 0.25–0.2667 s, quick tap release 0.3167–0.3333 s, arrow aim dot product approximately 1.0 from first visible frame. Existing 14 charge boundary cases and short camera/energy tests passed.
