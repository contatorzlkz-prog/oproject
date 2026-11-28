(function () {
  "use strict";

  const canvas = document.getElementById("parallax-viewport");
  const ctx = canvas.getContext("2d", { alpha: false });
  const camReadout = document.getElementById("cam-readout");
  const timeReadout = document.getElementById("time-readout");
  const bg = window.RoninParallaxBackground;
  if (!canvas || !ctx || !bg) return;

  const keys = { left: false, right: false };
  const MAX_SPEED = 240;
  const ACCEL = 1400;
  const FRICTION = 1100;
  let velocityX = 0;

  let activePointer = null;
  let dragStartX = 0;
  let dragStartCameraX = 0;
  let lastPointerX = 0;
  let lastPointerTime = 0;
  let dragVelocity = 0;

  function handleResize() {
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

    canvas.style.width = cssWidth + "px";
    canvas.style.height = cssHeight + "px";
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.imageSmoothingEnabled = false;
    bg.resize(canvas.width, canvas.height);
  }

  function resetCamera() {
    velocityX = 0;
    dragVelocity = 0;
    bg.setCameraX(0);
  }

  function isTypingTarget(target) {
    return target && (
      target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
    );
  }

  window.addEventListener("resize", handleResize, { passive: true });
  handleResize();

  window.addEventListener("keydown", (event) => {
    if (isTypingTarget(event.target)) return;
    switch (event.code) {
      case "KeyA":
      case "ArrowLeft":
        keys.left = true;
        event.preventDefault();
        break;
      case "KeyD":
      case "ArrowRight":
        keys.right = true;
        event.preventDefault();
        break;
      case "KeyR":
        resetCamera();
        break;
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "KeyA" || event.code === "ArrowLeft") keys.left = false;
    if (event.code === "KeyD" || event.code === "ArrowRight") keys.right = false;
  });

  // Prevent a held key from leaving the camera moving after focus is lost.
  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    activePointer = null;
  });

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  // Pointer events unify mouse and touch. Capture keeps dragging reliable
  // when the pointer temporarily leaves the canvas bounds.
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    activePointer = event.pointerId;
    dragStartX = event.clientX;
    lastPointerX = event.clientX;
    lastPointerTime = performance.now();
    dragStartCameraX = bg.getCameraX();
    dragVelocity = 0;
    velocityX = 0;
    try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
    event.preventDefault();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (activePointer !== event.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    const scale = rect.height / 270;
    const dx = event.clientX - dragStartX;
    const now = performance.now();
    const dt = Math.max(1 / 120, (now - lastPointerTime) / 1000);
    const frameDx = event.clientX - lastPointerX;
    const measuredVelocity = -(frameDx / Math.max(0.001, scale)) / dt;

    dragVelocity = dragVelocity * 0.35 + measuredVelocity * 0.65;
    dragVelocity = Math.max(-MAX_SPEED * 1.6, Math.min(MAX_SPEED * 1.6, dragVelocity));
    bg.setCameraX(dragStartCameraX - dx / Math.max(0.001, scale));

    lastPointerX = event.clientX;
    lastPointerTime = now;
    event.preventDefault();
  });

  function finishPointer(event) {
    if (activePointer !== event.pointerId) return;
    activePointer = null;
    velocityX = dragVelocity;
    try { canvas.releasePointerCapture(event.pointerId); } catch (_) {}
  }
  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);
  canvas.addEventListener("lostpointercapture", () => { activePointer = null; });

  let lastTimestamp = performance.now();
  let lastShownCamX = null;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
    lastTimestamp = now;

    if (activePointer === null) {
      const direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (direction !== 0) {
        velocityX += direction * ACCEL * dt;
        velocityX = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, velocityX));
      } else if (Math.abs(velocityX) > 0.5) {
        const deceleration = FRICTION * dt;
        velocityX = Math.abs(velocityX) <= deceleration
          ? 0
          : velocityX - Math.sign(velocityX) * deceleration;
      } else {
        velocityX = 0;
      }
      if (velocityX !== 0) bg.setCameraX(bg.getCameraX() + velocityX * dt);
    }

    bg.update(dt);
    bg.render(ctx, canvas.width, canvas.height);

    const rounded = Math.round(bg.getCameraX());
    if (rounded !== lastShownCamX) {
      camReadout.textContent = "CÂMERA X: " + rounded;
      lastShownCamX = rounded;
    }
    const timeState = bg.getTimeState?.();
    if (timeReadout && timeState) timeReadout.textContent = timeState.label;
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();