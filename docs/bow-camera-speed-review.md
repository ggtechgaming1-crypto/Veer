# Build 23 bow camera speed correction
Base: 6dea16a6f9c81b2b54fc6fbd1968c179c17cbdf6 (Build 23).
- Restore the original 1.05-second smoothstep camera orbit and 2.1 rad/s subsequent camera tracking.
- Keep Veer's body and head turn at the existing 0.22-second duration; locked character aim follows the enemy directly, not the lagging presentation camera.
- Arrow draw/release readiness no longer waits for the slow camera. Quick tap fires at 0.317–0.333 seconds, as in Build 23. Camera completes its original orbit even after quick release. Manual camera drag still cancels auto-turn.
- Eight starting angles at 30 and 60 Hz: body settled at 0.233 seconds; camera followed the original smoothstep curve and settled at 1.05–1.067 seconds; arrow direction remained direct to the locked target.
- Scope: camera rotation correction only, no damage/charge, projectile effects, roll or map changes.
- Local review, no GitHub push or APK build without approval.
- Existing 14 bow-charge boundary cases (50/100/200 damage, level-III flight camera and environmental energy) passed. All 24 smooth roll-to-bow transition cases at 30/60 Hz passed.
