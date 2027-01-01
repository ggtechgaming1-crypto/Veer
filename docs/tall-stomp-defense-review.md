# Tall guarded stomp and upright hero recoil

Extends the tested loading-screen review (cfb094a). Stomp rise increased
from 2.25 to 6.0 world units, with 1.28 s flight after a 0.70 s warning;
landing occurs at 1.98 s. The regular gameplay camera stays focused on
Veer, so Danav can rise beyond the top of the screen. The ground warning
remains visible. The original wave timing, 9.2 radius and 22 damage are
unchanged. The neutral sword parry is still ineffective against the
ground wave; timed analog dodge or jump avoids the hit.

Danav blocks all incoming hits from preparation through landing and
the wave. A blocked hit does not change HP, damage count or posture,
does not interrupt the stomp, and gives a short guarded feedback effect.
After the wave the normal recovery window permits counters.

On a genuine stomp hit, Veer remains standing and plays a short backward
step/recoil using the original walking motion. Collision-limited pushback
targets 2.15 world units in 0.62 seconds. Other enemy attacks, successful
dodges/jumps and the original death behavior are unchanged. No knockdown
or fall animation is introduced.

Tests: scripts/test-enemy-stomp.cjs verifies 15/30/60 Hz, height, guard
against every attack class, counter window, once-only damage and upright
pushback; existing gameplay, body collision, parry, heavy combo and
expression suites remain part of the review. Actual phone test pending.
