// World-space artwork driven by the current field kit snapshot.
(function (global) {
  "use strict";

  const ink = "#080e20", white = "#fffbdf";
  const tau = 2 * Math.PI;
  const amber = "#ffc451", mint = "#65ffd1", coral = "#ff8261";
  const crate = [0,-17, 4,-17, 17,-4, 17,4, 4,17, -4,17, -17,4, -17,-4];
  const capsule = [-8,-14, 8,-14, 14,-8, 14,8, 8,14, -8,14, -14,8, -14,-8];

  function plate(ctx, color, points, outline = 0) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = outline;
      ctx.stroke();
    }
  }

  function box(ctx, color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }

  function disc(ctx, color, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ring(ctx, color, x, y, radius, width) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function shadow(ctx, width, y, height) {
    ctx.beginPath();
    ctx.ellipse(0, y, width, height, 0, 0, tau);
    ctx.fillStyle = "#030819a8";
    ctx.fill();
  }

  function cross(ctx, color, x, y, reach, width) {
    box(ctx, color, x - reach, y - width / 2, 2 * reach, width);
    box(ctx, color, x - width / 2, y - reach, width, 2 * reach);
  }

  function turretGlyph(ctx) {
    plate(ctx, amber, [-9,-4, -6,-7, 2,-7, 5,-4, 10,-4, 10,2, 3,2, 1,5, -2,5,
      -4,9, -8,9, -6,3, -9,2], 1.5);
    box(ctx, ink, 4, -2, 6, 2);
    box(ctx, white, -6, -5, 7, 2);
  }

  function beaconGlyph(ctx) {
    box(ctx, mint, -4, -8, 8, 3);
    box(ctx, ink, -2, -7, 4, 2);
    plate(ctx, mint, [-8,-5, 8,-5, 10,-3, 10,6, 8,8, -8,8, -10,6, -10,-3], 1.4);
    cross(ctx, "#0d5a50", 0, 1, 5, 3);
    box(ctx, white, -8, -3, 4, 1.5);
  }

  function mineGlyph(ctx) {
    plate(ctx, coral, [-10,3, -7,-4, -4,-4, -3,-7, 3,-7, 4,-4, 7,-4, 10,3,
      7,7, -7,7], 1.5);
    box(ctx, "#8b2b49", -6, 3, 12, 2);
    disc(ctx, white, 0, -2, 2.4);
  }

  function hasteGlyph(ctx) {
    plate(ctx, "#dfff70", [2,-11, -8,2, -2,2, -4,11, 8,-3, 2,-3, 5,-11], 1.5);
    plate(ctx, white, [2,-9, -5,0, -2,0, 4,-9]);
  }

  function magnetGlyph(ctx) {
    plate(ctx, "#d99aff", [-9,-8, -3,-8, -3,1, -1,4, 1,4, 3,1, 3,-8, 9,-8,
      9,2, 6,7, 3,9, -3,9, -6,7, -9,2], 1.5);
    box(ctx, white, -8, -7, 4, 4);
    box(ctx, "#aef8ff", 4, -7, 4, 4);
  }

  function barrierGlyph(ctx) {
    plate(ctx, "#73e9ff", [0,-10, 9,-7, 8,2, 5,7, 0,11, -5,7, -8,2, -9,-7], 1.5);
    plate(ctx, "#2972bc", [0,-7, 6,-5, 5,2, 0,7, -5,2, -6,-5]);
    plate(ctx, white, [0,-6, 3,0, 0,6, -3,0]);
  }

  const pickups = Object.assign(Object.create(null), {
    turret: { tint: amber, shade: "#5f381a", kit: true, glyph: turretGlyph },
    beacon: { tint: mint, shade: "#12554f", kit: true, glyph: beaconGlyph },
    mine: { tint: coral, shade: "#66283d", kit: true, glyph: mineGlyph },
    haste: { tint: "#dfff70", shade: "#3a5522", glyph: hasteGlyph },
    magnet: { tint: "#d99aff", shade: "#49265f", glyph: magnetGlyph },
    barrier: { tint: "#73e9ff", shade: "#194b79", glyph: barrierGlyph }
  });

  function drawDrop(ctx, drop, time) {
    const art = pickups[drop.kind];
    if (!art || !(drop.life > 0)) return;

    const bob = Math.sin(time * 4 + drop.x * 0.05 + drop.y * 0.08);
    ctx.save();
    ctx.translate(drop.x, drop.y);
    ctx.globalAlpha *= Math.min(1, drop.life / 1.25);
    shadow(ctx, art.kit ? 13 : 10, 17, 3);
    ctx.translate(0, -2 + 2 * bob);
    if (art.kit) {
      plate(ctx, art.shade, crate, 2.5);
      plate(ctx, art.tint, [0,-17, 4,-17, 17,-4, 17,4, 4,17, -4,17, 13,1, 13,-2, 1,-14,
        -13,-2, -17,1, -17,-4]);
      plate(ctx, white, [-15,-4, -5,-14, -1,-14, -11,-5]);
      box(ctx, art.tint, -17, -2, 4, 5);
    } else {
      plate(ctx, art.tint, capsule, 2.5);
      plate(ctx, art.shade, [-7,-11, 7,-11, 11,-7, 11,7, 7,11, -7,11, -11,7, -11,-7]);
      box(ctx, white, -6, -14, 9, 2);
    }
    art.glyph(ctx);
    ctx.restore();
  }

  function drawArea(ctx, device, time) {
    const { kind, x, y, radius } = device;
    if (!(device.life > 0 && Number.isFinite(radius) && radius > 0)) return;

    if (kind === "beacon") {
      const phase = (time * 0.8 + 0.01 * (x + y)) % 1;
      disc(ctx, "#65ffd112", x, y, radius);
      ring(ctx, "#65ffd18f", x, y, radius, 1.5);
      ctx.save();
      ctx.globalAlpha *= 0.48 * (1 - phase);
      ring(ctx, mint, x, y, radius * (0.3 + 0.7 * phase), 1.5);
      ctx.restore();
    } else if (kind === "mine") {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ring(ctx, "#ff8261a6", x, y, radius, 1.5);
      ctx.restore();
    }
  }

  function drawTurret(ctx, device, time) {
    const { x, y, beam } = device;
    const firing = beam && beam.life > 0 && Number.isFinite(beam.x) && Number.isFinite(beam.y);
    const dx = firing ? beam.x - x : 0;
    const dy = firing ? beam.y - y + 5 : 0;
    const aim = firing ? Math.atan2(dy, dx) : -0.35 + 0.36 * Math.sin(time * 2 + x * 0.08);

    shadow(ctx, 15, 10, 5);
    plate(ctx, "#647b98", [-3,-2, 3,-2, 4,9, 7,13, -7,13, -4,9], 2);
    plate(ctx, "#768ba2", [-4,0, -9,2, -14,9, -9,10, 0,4,
      9,10, 14,9, 9,2, 4,0], 2);
    box(ctx, amber, -13, 7, 5, 2);
    box(ctx, amber, 8, 7, 5, 2);
    box(ctx, "#a5b8cd", -2, 7, 4, 3);

    ctx.translate(0, -5);
    ctx.rotate(aim);
    if (firing) {
      const length = Math.hypot(dx, dy);
      if (length > 17) {
        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.lineTo(length, 0);
        ctx.strokeStyle = "#ff913a76";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = "#fff7b2";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    plate(ctx, "#81504a", [-11,-4, -7,-7, 4,-7, 8,-4, 8,4, 4,7, -7,7, -11,4], 2);
    plate(ctx, amber, [-10,-3, -6,-6, 3,-6, 7,-3, 2,0, -10,0]);
    box(ctx, ink, 2, -5, 15, 10);
    box(ctx, "#c9d8df", 3, -4, 12, 2.5);
    box(ctx, "#7890aa", 3, 1.5, 12, 2.5);
    box(ctx, "#596b83", 12, -5, 3, 10);
    box(ctx, "#5cecff", -8, 1, 4, 2);
    if (firing) {
      plate(ctx, amber, [15,0, 19,-4, 20,-1, 24,0, 20,1, 19,4]);
      box(ctx, white, 16, -1, 4, 2);
    }
  }

  function drawBeacon(ctx, time, phase) {
    shadow(ctx, 14, 11, 4);
    plate(ctx, "#23696f", [-12,5, -7,1, 7,1, 12,5, 12,10, 8,13, -8,13, -12,10], 2);
    box(ctx, mint, -9, 8, 4, 2);
    box(ctx, mint, 5, 8, 4, 2);
    plate(ctx, "#158d83", [-8,5, -7,-7, -4,-11, 4,-11, 7,-7, 8,5, 4,9, -4,9], 2);
    plate(ctx, "#48dbb7", [-6,-6, -3,-9, 3,-9, 6,-6, 4,5, -4,5]);
    cross(ctx, "#eaffed", 0, -1, 4, 2.5);
    const beat = 0.5 + 0.5 * Math.sin(time * 6 + phase);
    disc(ctx, "#65ffd135", 0, -12, 4 + 2 * beat);
    disc(ctx, white, 0, -12, 1.5 + beat);
  }

  function drawMine(ctx, time, phase) {
    shadow(ctx, 14, 8, 4);
    plate(ctx, "#98415c", [-13,1, -8,-7, 8,-7, 13,1, 13,6, 8,10, -8,10, -13,6], 2);
    plate(ctx, coral, [-12,2, -7,-6, 7,-6, 12,2, 7,5, -7,5]);
    box(ctx, ink, -10, 1, 4, 3);
    box(ctx, ink, 6, 1, 4, 3);
    disc(ctx, ink, 0, 0, 5.5);
    disc(ctx, Math.sin(time * 7 + phase) >= 0 ? "#fff2af" : "#ff5e68", 0, 0, 3);
  }

  function drawDevice(ctx, device, time) {
    if (!(device.life > 0)) return;
    const { kind, x, y } = device;
    ctx.save();
    ctx.translate(x, y);
    const phase = x * 0.05 + y * 0.08;
    if (kind === "turret") drawTurret(ctx, device, time);
    else if (kind === "beacon") drawBeacon(ctx, time, phase);
    else if (kind === "mine") drawMine(ctx, time, phase);
    ctx.restore();
  }

  function draw(ctx, state, elapsed = state.elapsed ?? 0) {
    const { drops = [], devices = [] } = state;
    if (!drops.length && !devices.length) return;

    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.setLineDash([]);
    for (const device of devices) drawArea(ctx, device, elapsed);
    for (const device of devices) drawDevice(ctx, device, elapsed);
    for (const drop of drops) drawDrop(ctx, drop, elapsed);
    ctx.restore();
  }

  const FieldKitArt = Object.freeze({ draw });
  global.FieldKitArt = FieldKitArt;
  if (typeof module !== "undefined" && module.exports) module.exports = FieldKitArt;
})(globalThis);
