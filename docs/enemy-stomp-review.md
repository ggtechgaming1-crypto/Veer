# Danav ground stomp review

A distinct fifth-attack cadence in the duel, leaving all existing sword,
mace, bow, charge, jump and parry sequences intact. No new model assets.
The enemy bends both legs, jumps approximately 2.25 world units, tucks,
lands with planted feet, and releases a single 360-degree shockwave.

- Telegraph: 0.70 s crouch, landing at 1.34 s, warning radius visible.
- Shockwave: expands to radius 9.2 over 0.62 s, heavy dust and instanced
  earth fragments; two terrain-following pressure rings, impact sound/shake.
- A correctly timed analog directional dodge or a jump above the front avoids
  damage. The neutral sword-parry button **does not** avoid the ground wave.
  No extra immunity or automatic roll. Outside the range or blocked by a
  wall, no hit. A single wave can deal damage only once (22 normal difficulty).
- Recovery provides a counter window. A heavy attack can interrupt the crouch,
  but not the already committed airborne section.
- Original bodies, arena, animation assets and collision/parry checkpoint
  remain unchanged. Only one additional instanced draw for small debris.

Test: scripts/test-enemy-stomp.cjs using the actual game loop at 15, 30, 60 Hz:
standing and neutral sword parry receive 22 HP damage once, timed analog
roll and jump receive zero, wave/range/wall checks and visual phases pass.
Hardware and subjective phone test remain pending.
