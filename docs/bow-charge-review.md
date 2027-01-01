# Veer bow charge review — local, not pushed

Base checkpoint: 4c3d9c1 (tall stomp guard and upright hero pushback).
The user's approved game model, map, loading art and existing projectile
flight/Level 3 glow are unchanged.

Exact release tiers for a body hit:
- Below 1.0 s: 50 damage.
- At least 1.0 s and below 2.0 s: 100 damage.
- At least 2.0 s: 200 damage (existing Level 3 projectile and carry).
The tier is frozen on release, not on the subsequent draw animation
completion. Aim assist completes on a quick release so a targeted body hit
does not accidentally miss merely because the held button was released early.

A real 3D emissive orb grows gradually until full charge; subtle red tint
begins after 2 seconds. Eight curved, variable-width feathered ribbons and
56 particles flow inward from physically positioned ground anchors and
actual nearby instanced tree/grass positions where available. The charge
visuals disappear on release/cancel; no new trail is used for the launched arrow.

Level 3 camera tracks the first 0.32 s of flight only, blends back to the
normal hero view, and does not chase the arrow/landing across the arena.

Tests: scripts/test-bow-charge-review.cjs verifies 30/60 Hz, 0.18, 0.98,
1.00, 1.50, 1.98, 2.00 and 2.50 s release timings, exact damage, HUD,
charge orb growth/color, ground/tree anchors, camera decay and charge
cleanup. Other regression suites cover stomp, wall/body collision, parry,
heavy combo and expression.

### Visual review refinement
- The charge orb uses a luminous translucent white-to-pale-gold-to-gold core, with a gentle red-gold tint only after two seconds. Animated glowing gold filaments move around its edge instead of a dim opaque shell.
- Inward ground/vegetation currents fade in from the first draw frames, initially short and thin, growing smoothly over two seconds. Before the arrow is drawn they converge on the draw hand, then blend onto the arrow tip. Full-charge ribbon opacity (0.84), ribbon width, particle opacity (0.80), particle size (0.29), paths and source colors are unchanged. Cached environment sources avoid per-frame rescanning.
- Existing arrow damage, release trail and camera behavior are unchanged. Bow checks include early current visibility, continuous ramp, original full-charge ceiling and white-to-gold-to-red color progression, plus exact 50/100/200 damage at 30/60 Hz.
