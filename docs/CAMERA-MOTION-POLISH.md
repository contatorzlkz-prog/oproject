# RONIN — Integer Pixel Camera & Motion Pass

## Root cause found

The 270px logical canvas was styled to fill 100vw × 100vh. Common viewport heights therefore scaled the art fractionally (for example, 614 / 270 = 2.274x). Nearest-neighbour scaling kept edges sharp but made logical pixels alternate between different CSS-pixel widths; camera movement then appeared uneven even when the camera math was smooth.

## Changes

- Canvas display uses the largest integer scale that fits the viewport and is centered 1:1 in CSS pixels with intentional letterboxing.
- Canvas backing dimensions match that integer display scale.
- Parallax layers are rendered into a buffer at the same density.
- Camera/parallax positions quantize to whole backing pixels, allowing half-logical-pixel steps at 2x.
- Gameplay props, platforms, slash effects, player and weather share that quantization.
- Mist and rain use the same backing-pixel grid.
- Existing art, HUD, menu transition, rain simulation and gameplay physics are preserved.

## Validation

- JavaScript syntax checks passed for title-screen.js, gameplay-runtime.js and parallax-engine.js.
- Static integration checks confirm that CSS no longer stretches the canvas to 100vw/100vh and that backing dimensions and transforms use a single scale.
- Browser visual confirmation is required at the user's target resolution. Letterboxing is intentional and should not be replaced by fractional stretching.


## Cloud movement and clean ground effects

- Split the original sky art into a stationary sky plane (moon/stars) and a dedicated moving cloud plane. Cloud motion combines a small camera-parallax factor with continuous ambient wind drift.
- Added temporal sub-pixel blending to wrapped parallax layers: two crisp positions one backing pixel apart are alpha-weighted, avoiding multi-frame holds in slow layers.
- Increased the speed of distant planes slightly while preserving 1:1 movement for the ground-attached near/foreground planes.
- Removed random airborne one-pixel splashes from rock and dry-flagstone rain collisions. Roof drips only create a ripple when they land in a real puddle.
- Replaced 16 isolated ripple dots with a short connected pixel-art water ring.
