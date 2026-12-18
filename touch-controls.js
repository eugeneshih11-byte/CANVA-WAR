// One thumb steers. A second thumb can use the action buttons independently.
(function (global) {
  "use strict";

  function bind(canvas, { active, move, dash, swap, power, pause, deploy }) {
    const doc = canvas?.ownerDocument;
    const stage = canvas?.parentElement;
    const pad = doc?.getElementById?.("flightPad");
    let pointerId = null, surface = canvas, originX = 0, originY = 0;
    const controls = { clear, get held() { return pointerId !== null; } };
    if (!stage || !doc?.createElement) return controls;

    // CSS pixels keep thumb travel independent of world size and camera zoom.
    const radius = 30, deadZone = 6;
    const ring = doc.createElement("span");
    const knob = doc.createElement("span");
    ring.hidden = true;
    ring.setAttribute("aria-hidden", "true");
    ring.style.cssText = "position:absolute;z-index:1;pointer-events:none;left:0;top:0;" +
      "width:72px;height:72px;box-sizing:border-box;border-radius:50%;" +
      "border:2px solid #bef4ffad;background:#0a142f6b;box-shadow:0 0 0 2px #06112a88";
    knob.style.cssText = "position:absolute;left:50%;top:50%;width:24px;height:24px;" +
      "margin:-12px;border-radius:50%;background:#fff0a9;border:2px solid #fff;" +
      "box-sizing:border-box;box-shadow:0 1px 6px #06112abb";
    ring.append(knob);
    stage.append(ring);

    function clear() {
      if (pointerId === null) return;
      const previous = pointerId;
      pointerId = null;
      ring.hidden = true;
      move(0, 0, false);
      try { surface.releasePointerCapture?.(previous); } catch { /* Already released. */ }
    }

    function steer(event) {
      const dx = event.clientX - originX, dy = event.clientY - originY;
      const length = Math.hypot(dx, dy);
      const x = length > deadZone ? dx / length : 0;
      const y = length > deadZone ? dy / length : 0;
      // Follow long drags so a direction reversal needs only a short movement.
      if (length > radius) {
        originX = event.clientX - x * radius;
        originY = event.clientY - y * radius;
      }
      const rect = ring.parentElement?.getBoundingClientRect() ?? stage.getBoundingClientRect();
      ring.style.transform = `translate(${originX - rect.left - 36}px,${originY - rect.top - 36}px)`;
      const reach = Math.min(radius, length);
      knob.style.transform = `translate(${x * reach}px,${y * reach}px)`;
      move(x, y, true);
    }

    function onTouch(event) {
      if (event.pointerType !== "touch") return;
      // Suppress compatibility mouse events and leave pen/mouse aiming alone.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!active()) return clear();
      if (event.type === "pointerdown" && pointerId === null) {
        pointerId = event.pointerId;
        surface = event.currentTarget;
        (surface === pad ? pad : stage).append(ring);
        originX = event.clientX;
        originY = event.clientY;
        ring.hidden = false;
        try { surface.setPointerCapture?.(pointerId); } catch { /* The document still handles release. */ }
      }
      if (event.pointerId === pointerId) steer(event);
    }

    function release(event) {
      if (event.pointerId === pointerId) clear();
    }
    for (const target of [canvas, pad]) {
      target?.addEventListener("pointerdown", onTouch, true);
      target?.addEventListener("pointermove", onTouch, true);
      target?.addEventListener("lostpointercapture", release);
    }
    doc.addEventListener("pointerup", release, true);
    doc.addEventListener("pointercancel", release, true);
    doc.addEventListener("visibilitychange", () => { if (doc.hidden) clear(); });

    for (const [id, action] of [["touchKit", deploy], ["touchDash", dash], ["touchSwap", swap], ["touchPower", power], ["touchPause", pause]]) {
      if (!action) continue;
      const button = doc.getElementById(id);
      button?.addEventListener("pointerdown", event => {
        if (event.pointerType !== "touch" || button.disabled || !active()) return;
        event.preventDefault();
        if (id === "touchPause") clear();
        action();
      });
      // Narrow windows and keyboard navigation also expose the compact controls.
      button?.addEventListener("click", event => {
        if (event.pointerType !== "touch" && !button.disabled && active()) action();
      });
    }
    return controls;
  }

  global.TouchControls = Object.freeze({ bind });
  if (typeof module !== "undefined" && module.exports) module.exports = global.TouchControls;
})(globalThis);
