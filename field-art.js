// Campaign terrain artwork. Coordinates and animation come from the caller.
(function (global) {
  "use strict";

  const ink = "#080e20";
  const tau = 2 * Math.PI;
  const top = -Math.PI / 2;

  // Solar Reach, Glass Frontier, Ember Expanse, Phantom Drift, Final Eclipse.
  const biomes = [
    { base: "#14283d", shade: "#20496c", face: "#367eab", rim: "#80d9eb", core: "#ffe19a", panel: "#243b79" },
    { base: "#112b38", shade: "#205768", face: "#318fa1", rim: "#9ef4ef", core: "#c9ffde", panel: "#244c88" },
    { base: "#331b29", shade: "#6d303e", face: "#aa553e", rim: "#ffb476", core: "#ffe093", panel: "#61314e" },
    { base: "#211934", shade: "#483766", face: "#795a9e", rim: "#d9a5f2", core: "#b3eff8", panel: "#34366e" },
    { base: "#28182c", shade: "#65304d", face: "#9c426b", rim: "#fa90ac", core: "#ffd290", panel: "#492c70" }
  ];

  function box(ctx, color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }

  function polygon(ctx, color, points, outline = 0) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      ctx.lineTo(points[i], points[i + 1]);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (outline > 0) {
      ctx.lineWidth = outline;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
  }

  function line(ctx, color, width, points) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      ctx.lineTo(points[i], points[i + 1]);
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function disc(ctx, color, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function arc(ctx, color, width, radius, start, end) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, start, end);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function hash(x, y) {
    let value = Math.imul(Math.round(x * 4), 0x1f123bb5) ^
      Math.imul(Math.round(y * 4), 0x5f356495);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return (value ^ (value >>> 16)) >>> 0;
  }

  // Motifs run along the long axis in local units, with 48 units across the short axis.
  function wreck(ctx, length, p, seed) {
    const middle = length * 0.48;
    const nose = length - 5;
    const torn = 8 + ((seed >>> 13) & 3);
    polygon(ctx, ink, [4, 7, middle, 4, nose, 19, nose, 31, middle + 4, 44, 5, 40]);
    polygon(ctx, p.shade, [6, 8, middle, 5, nose - 2, 20, nose - 2, 30,
      middle + 4, 41, 7, 37, 13, 31, 8, 26, torn + 5, 20, 8, 15]);
    polygon(ctx, p.face, [6, 8, middle, 5, nose - 2, 20, middle + 1, 23,
      8, 26, torn + 5, 20, 8, 15]);
    polygon(ctx, p.rim, [9, 9, middle, 6, nose - 7, 19, middle - 1, 10, torn + 3, 13]);
    polygon(ctx, ink, [middle - 3, 18, nose - 10, 21, nose - 5, 25,
      nose - 11, 28, middle - 4, 25]);
    polygon(ctx, p.panel, [middle, 20, nose - 11, 22, nose - 8, 25, middle, 23]);
    line(ctx, ink, 2.2, [middle, 6, middle - 4, 14, middle + 3, 17, middle - 6, 24,
      middle + 1, 32, middle - 4, 39]);
    line(ctx, p.rim + "a0", 1, [middle + 4, 18, middle - 4, 24, middle + 3, 32]);
    for (let x = 15; x < middle - 7; x += 8) {
      box(ctx, ink, x, 30, 4, 5);
      box(ctx, p.rim + "90", x, 30, 4, 1);
    }
  }

  function asteroids(ctx, length, p, seed) {
    const count = Math.max(1, Math.round(length / 36));
    const step = (length - 8) / count;
    for (let i = 0; i < count; i++) {
      const variant = (seed >>> ((i * 5 + 8) % 25)) & 15;
      const x = 4 + i * step;
      const y = 5 + (variant & 3);
      const span = Math.min(length - 4 - x, step + 5);
      const peak = x + span * (0.34 + (variant >>> 2) * 0.06);
      const center = x + span * 0.57;
      const right = x + span;
      const bottom = 42 - (variant & 3);
      polygon(ctx, p.shade, [x, 24, peak - 4, y + 4, peak + 4, y, right - 5, y + 7,
        right, 24, right - 5, bottom - 4, center, bottom, x + 5, bottom - 3], 2);
      polygon(ctx, p.face, [x + 1, 24, peak - 3, y + 5, peak + 4, y + 1, right - 6, y + 8,
        center, 24, x + 5, bottom - 5]);
      polygon(ctx, p.rim + "bd", [peak - 3, y + 5, peak + 4, y + 1, right - 6, y + 8,
        center, y + 13, x + 4, 21]);
      polygon(ctx, p.base, [center, 24, right - 1, 24, right - 6, bottom - 5,
        center, bottom - 1, center - 6, 33]);
      line(ctx, p.core + "aa", 1, [peak + 4, y + 3, center - 3, y + 13,
        center + 2, 21, center - 4, 28]);
      disc(ctx, p.shade, x + span * 0.25, 25, 2);
    }
  }

  function conduit(ctx, length, p) {
    for (const y of [15, 33]) {
      box(ctx, ink, 5, y - 7, length - 10, 14);
      box(ctx, p.shade, 6, y - 6, length - 12, 12);
      box(ctx, p.face, 8, y - 5, length - 16, 4);
      box(ctx, p.rim + "90", 9, y - 4, length - 18, 7);
      box(ctx, p.core, 9, y - 2, length - 18, 1.5);
    }
    const couplers = Math.max(1, Math.floor((length - 24) / 29));
    for (let i = 0; i <= couplers; i++) {
      const x = 10 + i * (length - 20) / couplers;
      polygon(ctx, p.face, [x - 5, 9, x - 2, 5, x + 3, 5, x + 6, 9,
        x + 6, 38, x + 2, 43, x - 3, 43, x - 5, 39], 1.8);
      box(ctx, p.rim, x - 3, 9, 2, 29);
      box(ctx, ink, x, 11, 4, 26);
      box(ctx, p.core, x, 22, 3, 4);
    }
  }

  function reactor(ctx, length, p, seed) {
    const count = Math.max(1, Math.round(length / 53));
    const step = (length - 10) / count;
    for (let i = 0; i < count; i++) {
      const x = 5 + i * step;
      const end = x + step - 2;
      polygon(ctx, p.shade, [x, 14, x + 8, 6, end - 8, 6, end, 14, end, 34,
        end - 8, 42, x + 8, 42, x, 34], 2);
      polygon(ctx, p.face, [x + 1, 15, x + 8, 7, end - 8, 7, end - 1, 15,
        end - 1, 24, x + 1, 24]);
      line(ctx, p.rim, 1.4, [x + 2, 16, x + 9, 8, end - 9, 8]);
      box(ctx, ink, x + 8, 15, step - 18, 18);
      box(ctx, p.face, x + 10, 17, step - 22, 14);
      box(ctx, p.rim, x + 10, 18, step - 22, 7);
      box(ctx, p.core + "da", x + 11, 19, step - 24, 2);
      for (let rib = x + 14 + ((seed >>> 19) & 3); rib < end - 10; rib += 8) {
        box(ctx, p.shade, rib, 17, 2, 14);
      }
      box(ctx, p.rim + "9b", x + 9, 36, step - 20, 1);
    }
  }

  function solar(ctx, length, p, seed) {
    polygon(ctx, p.shade, [5, 12, 12, 5, length - 7, 5, length - 4, 11,
      length - 4, 36, length - 11, 43, 8, 43, 4, 37], 1.8);
    box(ctx, ink, 8, 10, length - 16, 28);
    box(ctx, p.panel, 9, 11, length - 18, 26);
    polygon(ctx, p.face + "8f", [9, 11, length - 9, 11, length - 9, 16, 9, 31]);
    box(ctx, p.rim + "64", 9, 23, length - 18, 1);
    const ribs = Math.max(2, Math.round((length - 18) / 11));
    for (let i = 1; i < ribs; i++) {
      const x = 9 + i * (length - 18) / ribs;
      box(ctx, ink, x - 1, 10, 2.5, 28);
      box(ctx, p.rim + "a0", x + 1.5, 11, 1, 26);
    }
    line(ctx, p.rim, 1.3, [6, 14, 13, 7, length - 8, 7]);
    const damagedX = 15 + ((seed >>> 12) % Math.max(1, Math.floor(length - 35)));
    polygon(ctx, ink, [damagedX, 37, damagedX + 5, 30, damagedX + 8, 32,
      damagedX + 14, 20, damagedX + 12, 35, damagedX + 17, 37]);
  }

  const motifs = [wreck, asteroids, conduit, reactor, solar];

  function obstacle(ctx, body, stage = 1) {
    const { x, y, width, height } = body;
    const biome = Math.floor((stage - 1) / 20);
    const palette = biomes[biome] || biomes[0];
    const seed = hash(x, y);
    const motif = motifs[(seed + (biomes[biome] ? biome : 0)) % motifs.length];
    const shortSide = Math.min(width, height);
    const scale = shortSide / 48;
    const length = Math.max(width, height) / scale;

    ctx.save();
    ctx.translate(x, y);
    // The contact slab and its inset edge marks trace the entire collision rectangle.
    box(ctx, ink, 0, 0, width, height);
    box(ctx, palette.base, 1, 1, width - 2, height - 2);
    box(ctx, palette.face + "ae", 1, 1, width - 2, 1.5);
    box(ctx, palette.face + "86", 1, 2.5, 1.5, height - 4);
    box(ctx, "#030611ad", 2.5, height - 3.5, width - 4, 2.5);
    box(ctx, "#0306119e", width - 3.5, 2.5, 2.5, height - 6);
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.setLineDash([]);
    if (height > width) {
      ctx.translate(width, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.scale(scale, scale);
    if (seed & 0x80) {
      ctx.translate(length, 0);
      ctx.scale(-1, 1);
    }
    motif(ctx, length, palette, seed);
    ctx.restore();
  }

  const gateLights = { bed: "#5d164b43", rail: "#a43689", accent: "#f861ca", light: "#ffd5f4" };
  const boostLights = { bed: "#10565741", rail: "#207e80", accent: "#48dec8", light: "#bbfff0" };
  const idleLights = { bed: "#39404a45", rail: "#50565f", accent: "#80868e", light: "#bfc4ca" };

  function gate(ctx, lights, angle, pulse) {
    // The split rim and paired inner marks identify both ends of a warp link.
    for (const start of [0.25, Math.PI + 0.25]) {
      arc(ctx, lights.accent + pulse, 5, 28.5, start, start + 2.64);
      arc(ctx, lights.rail, 2.5, 28.5, start, start + 2.64);
      arc(ctx, lights.accent, 1, 27.5, start + 0.28, start + 2.36);
    }
    polygon(ctx, lights.accent, [-10, -6, -7, -10, -4, -6, -7, -2], 1.2);
    polygon(ctx, lights.accent, [4, -6, 7, -10, 10, -6, 7, -2], 1.2);
    box(ctx, "#080e20b8", -17, 1, 34, 13);
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = lights.light;
    ctx.fillText("DASH", 0, 8);

    ctx.rotate(angle);
    polygon(ctx, lights.light, [20, -4, 25, -4, 25, -8, 32, 0,
      25, 8, 25, 4, 20, 4], 1.8);
    ctx.rotate(-angle);
  }

  function boost(ctx, lights, pulse) {
    // Each arm has the same chevrons, so the surface has no preferred heading.
    polygon(ctx, lights.bed, [-8, -24, 8, -24, 8, -8, 24, -8, 24, 8, 8, 8,
      8, 24, -8, 24, -8, 8, -24, 8, -24, -8, -8, -8]);
    for (let i = 0; i < 4; i++) {
      arc(ctx, lights.rail, 2, 28, -0.23, 0.23);
      line(ctx, lights.accent + pulse, 4, [12, -5, 17, 0, 12, 5]);
      line(ctx, lights.accent, 1.7, [12, -5, 17, 0, 12, 5]);
      line(ctx, lights.light, 1.7, [19, -5, 24, 0, 19, 5]);
      ctx.rotate(Math.PI / 2);
    }
    polygon(ctx, lights.rail, [0, -5, 5, 0, 0, 5, -5, 0], 1.2);
  }

  function pad(ctx, terrain, elapsed = 0) {
    const { x, y, kind, radius = 34, cooldown = 0, angle = 0 } = terrain;
    const isGate = kind === "gate";
    const remaining = Math.max(0, Math.min(1, cooldown / 8));
    const lights = remaining > 0 ? idleLights : isGate ? gateLights : boostLights;
    const pulse = remaining > 0 ? "20" : Math.round(50 + 18 * Math.sin(elapsed * 3)).toString(16);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius / 34, radius / 34);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([]);
    disc(ctx, lights.bed, 0, 0, 33);
    arc(ctx, "#080e20c8", 2, 33, 0, tau);
    arc(ctx, lights.rail + "be", 1, 32.5, 0, tau);
    if (isGate) gate(ctx, lights, angle, pulse);
    else boost(ctx, lights, pulse);
    if (remaining > 0) {
      arc(ctx, "#222832", 3, 32.5, 0, tau);
      arc(ctx, lights.light, 2, 32.5, top, top + tau * remaining);
    }
    ctx.restore();
  }

  const FieldArt = Object.freeze({ obstacle, pad });
  global.FieldArt = FieldArt;
  if (typeof module === "object" && module.exports) module.exports = FieldArt;
})(globalThis);
