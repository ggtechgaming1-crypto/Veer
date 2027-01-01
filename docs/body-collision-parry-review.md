# Combined V43 body collision and parry reaction review

Base: 175b80a (combined face/hair and environment review). No character, model,
animation asset, terrain asset, control layout, or effect was replaced.

- Separate the hero and enemy with swept horizontal body clearance in both
  duel and practice, including root movement in sword attacks, dodges, and
  landing. Use the animated enemy body center as well as the actor pivot
  to account for the offset in the supplied Danav rig.
- Check the ground height around the actor footprint, not just the center,
  before movement. Preserve steps, vault behavior and arrow collision.
- Ease small stair height changes for grounded presentation only; collision
  remains on the original heightfield. Do not smooth combat or airborne poses.
- On a confirmed weapon clash (not an empty guard or free dodge), move the
  enemy back through the collision-checked movement path, blend original
  backward gait and a brief torso recoil, plant the lowest foot on the original
  terrain, and return to normal recovery.
  Regular/heavy target displacement 0.84/1.12 world units; walls limit travel.
  No HP or weapon attachment changes. Existing enemy is Danav; the reaction
  uses the shared enemy pose/movement adapter for compatible enemy rigs.

Validation commands after restoring assets, with Playwright and CHROMIUM_PATH:

    node scripts/test-gameplay.cjs
    node scripts/test-heavy-combo.cjs
    node scripts/test-expression.cjs
    node scripts/test-body-collision.cjs
    node scripts/test-parry-stagger.cjs

The collision and parry suites exercise 15/30/60 Hz gameplay simulation,
practice and duel, four-tap poses, walking, dodge, jump, actual animated
body spacing, a tall wall, stairs up and down, and confirmed/empty parry.
Phone rendering and subjective motion feel remain for review.
