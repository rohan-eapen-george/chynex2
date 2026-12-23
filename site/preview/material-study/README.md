# Graphite material study

Open `/preview/material-study/` on the local site server. Switch between **Graphite study** and **Current look**, inspect the hand, full assembly or actuator, adjust flexion, and toggle the outer envelope. Drag horizontally to turn the model.

This is an isolated appearance experiment. `model.js` is a snapshot of the cinematic adapter from 23 September 2026, extended with reversible material and lighting controls. It shares the existing full-detail asset files and retains the fitted geometry, routing and joint motion. It does not change the homepage, cinematic sequence or tendon inspector.

The graphite treatment uses a #55585A matte body, #929492 satin caps, #292C2E motors, muted but distinct cable colors, neutral transparent skin, and lower fill lighting. No texture maps, extra geometry, post-processing, shadows or additional rendering passes were introduced. The current-look switch restores the original materials, shader and lights within the same renderer. Rendering occurs only when controls, dimensions or camera angle change.

This preview still uses the original large assets. It is for judging appearance, not a production performance solution. If adopted, move the approved appearance into a shared module rather than maintaining this adapter snapshot indefinitely.
