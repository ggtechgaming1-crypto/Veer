# Smooth roll-to-bow review
Based on reviewed combat checkpoint b99afdc6528d47d0542fa770cb6987a9aa0f74a7 (Build 22).
- Arrow tap or hold during any directional roll queues bow draw without interrupting the authored lower-body roll or its travel.
- Upper body blends into bow grip during natural recovery; bow moves from back to hand along an outward arc, arrow nocks before standing. Hand clearance is enforced near torso.
- Tap releases once after natural recovery and aiming; hold clock retains existing 1/2-second charge thresholds and 50/100/200 damage. The already-approved ordinary roll, shot effects, and aiming behavior are unchanged.
- 24 deterministic 30/60 Hz directional and charge cases passed, with nocking before standing and measured equipped hand clearance above 0.67 game units. Existing bow charge and directional dodge regressions passed. Real browser touch input tested separately.
- Gameplay capture is an actual in-engine rendering of all four directional transitions. Phone performance and user visual acceptance remain pending.
- Local review only. No new GitHub push or APK.
