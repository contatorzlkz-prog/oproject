# RONIN — Camera & Motion Polish

## Changes in this pass

- Replaced the camera's frame-by-frame percentage lerp with a closed-form, critically damped follow controller that is stable across frame rates.
- Camera targets are quantized to logical pixels; the camera settles exactly at rest when both error and velocity are below a small threshold.
- The title screen camera is now anchored at X=0. Weather and ambient animation provide the motion instead of a slow camera sway.
- The runtime uses one snapped render-camera coordinate for the background, player, props, platforms, particles and rain.
- The parallax module snaps camera coordinates at its public API boundary, so its six layers cannot disagree about sub-pixel camera fractions.
- Removed the parallax module's extra mist renderer. The weather system is now the single owner of mist.
- Weather mist bands are distributed over the complete 2,304px world at a consistent per-viewport density, drift in world space, and render neighbouring wrapped copies to avoid edge popping.
- Removed the second mist source's rounded vertical bob, which caused isolated pixels to flick between rows while the camera was resting.

## Deliberately unchanged

- Rain drops, roof drips, splashes and puddle ripples.
- Existing sprite art, animation frames, palette and HUD.
- Existing parallax layer art and relative layer speeds.

## Validation

- JavaScript syntax checks passed for all changed runtime files.
- Closed-form camera spring was simulated at 15, 20, 24, 30, 60 and 120 Hz; it settles to the same integer target without residual motion.
- Mist layout uses a deterministic fixed set of world-space bands; resize calls with unchanged world width do not reshuffle them.
- Browser visual confirmation is still required on the user's machine, especially while walking, releasing movement, and crossing the background wrap boundary.
