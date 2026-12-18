// World-space artwork. All animation cues read the current simulation snapshot.
(function (global) {
  "use strict";

  const ink = "#080e20", white = "#fffbdf";
  const tau = 2 * Math.PI;

  function shape(ctx, color, points, outline = 0) {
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

  function disc(ctx, color, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function sides(ctx, draw) {
    draw();
    ctx.save();
    ctx.translate(48, 0);
    ctx.scale(-1, 1);
    draw();
    ctx.restore();
  }

  const sectors = [
    { sky: "#060f24", cloud: "#235087", fog: "#513278", gas: "#285583",
      band: "#75bbce", light: "#9edff8", shade: "#0d1735", x: 0.22, y: 0.29, r: 110, tilt: -0.32 },
    { sky: "#100b25", cloud: "#703675", fog: "#273f85", gas: "#643e8e",
      band: "#e8a6d9", light: "#e7c0ff", shade: "#180f36", x: 0.8, y: 0.66, r: 126, tilt: 0.42 },
    { sky: "#150e24", cloud: "#743448", fog: "#523373", gas: "#7c384d",
      band: "#f6ac73", light: "#ffcc91", shade: "#190e26", x: 0.76, y: 0.21, r: 143, tilt: -0.46 }
  ];
  // Ordered like the campaign's five-stage chapters. These are art directions only.
  const chapters = [
    // Solar Reach: Bluehaven, Amber Belt, Twin Moons, Ion Veil
    ["#060f24", "#265ca9", "#425988", "#2976a4", "#74d4e5", "#c2f7ff", "rings", "comets"],
    ["#130e21", "#754831", "#503152", "#995536", "#f7b661", "#ffe9a9", "craters", "belt"],
    ["#080e2b", "#43628f", "#373282", "#6274a1", "#afa7e9", "#dfe3ff", "twins", "comets"],
    ["#071729", "#17667a", "#673e91", "#216171", "#5ce1c7", "#b2ffff", "rings", "curtain"],
    // Glass Frontier: Frostwake, Crystal Sea, Aurora Rift, Polar Crown
    ["#071129", "#28599b", "#236885", "#426e9e", "#afdeff", "#e4ffff", "craters", "comets"],
    ["#051929", "#258087", "#385681", "#227b93", "#8ce4cb", "#adffef", "ice", "shards"],
    ["#0d1025", "#244869", "#4a3585", "#33626d", "#68f7bc", "#d6fdf2", "twins", "curtain"],
    ["#081028", "#3f53a4", "#464995", "#386aa5", "#91d5ff", "#e1f7ff", "ice", "belt"],
    // Ember Expanse: Red Quarry, Cinderfall, Molten Core, Solar Forge
    ["#160c21", "#723544", "#412e65", "#904052", "#d98572", "#ffcea5", "craters", "belt"],
    ["#170b20", "#962f42", "#693555", "#773140", "#ff9868", "#ffcc92", "lava", "comets"],
    ["#190d23", "#833d22", "#733553", "#a44225", "#ffc061", "#fff2b9", "lava", "shards"],
    ["#170d20", "#7c352a", "#934535", "#c06935", "#ffd969", "#fff6cb", "sun", "flare"],
    // Phantom Drift: Violet Tide, Ghost Fleet, Prism Storm, Dark Mirror
    ["#0f0a23", "#693989", "#563488", "#6c468f", "#ce89e8", "#ffb9e6", "rings", "curtain"],
    ["#090c20", "#3f477f", "#426075", "#305272", "#7babc5", "#a4edf2", "twins", "fleet"],
    ["#100724", "#673ca8", "#4669b9", "#6543a6", "#ffa1de", "#d1dfff", "ice", "shards"],
    ["#0c0924", "#5c3e83", "#394c83", "#422158", "#d099ef", "#e3e8ff", "void", "curtain"],
    // Final Eclipse: Ashen Orbit, Event Horizon, Dying Sun, Black Zenith
    ["#120e20", "#6c4053", "#453d61", "#755363", "#efa581", "#ffdcc9", "rings", "fleet"],
    ["#080821", "#4a2e89", "#654090", "#362549", "#a38aff", "#ffc7fa", "void", "belt"],
    ["#180e20", "#943344", "#a8503c", "#ac4638", "#ff9c53", "#ffde90", "sun", "comets"],
    ["#09071b", "#702542", "#5b3488", "#331834", "#fc6388", "#ffd086", "eclipse", "flare"]
  ];

  // Precompute stable keys for the same single-entry, two-layer cache used by Arcade.
  const campaignSkies = Array.from({ length: chapters.length * 5 }, (_, index) => {
    const [sky, cloud, fog, gas, band, light, surface, field] = chapters[Math.floor(index/5)];
    const lane = index % 5;
    const size = surface === "twins" ? 86 : surface === "eclipse" ? 139 : 108;
    return { sky, cloud, fog, gas, band, light, surface, field, shade: sky, index,
      x: index % 2 ? 0.8 - lane * 0.02 : 0.2 + lane * 0.02,
      y: index % 4 < 2 ? 0.26 : 0.74, r: size + lane * 6,
      tilt: [-0.39, 0.24, -0.58, 0.51, -0.21][lane] + 0.09*Math.sin(index) };
  });
  let skyCache = null;

  function glow(ctx, x, y, radius, color) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    box(ctx, gradient, x-radius, y-radius, 2*radius, 2*radius);
  }

  function star(ctx, x, y, size, color) {
    shape(ctx, color, [x-size, y, x-0.7, y-0.7, x, y-size*1.35, x+0.7, y-0.7,
      x+size, y, x+0.7, y+0.7, x, y+size*1.35, x-0.7, y+0.7]);
  }

  // All scenic details are baked once per stage, never redrawn in the combat loop.
  function deepField(ctx, w, h, sector) {
    const { field, index, band, light, shade } = sector;
    ctx.save();
    ctx.translate(w/2, h/2);
    ctx.rotate(sector.tilt);
    const offset = sector.y > 0.5 ? -h * 0.31 : h * 0.31;
    if (field === "curtain") {
      for (let i = -110; i <= 110; i++) {
        const x = i*w/160, y = offset + 54*Math.sin(i*0.052 + index) + 29*Math.cos(i*0.09);
        const height = 92 + 35*Math.sin(i*0.18);
        const veil = ctx.createLinearGradient(x, y - height, x, y);
        veil.addColorStop(0, light + "00");
        veil.addColorStop(0.84, band + "29");
        veil.addColorStop(1, light + "57");
        box(ctx, veil, x, y-height, w/160, height);
      }
    } else if (field === "flare") {
      const center = (sector.x < 0.5 ? 1 : -1) * w * 0.33;
      glow(ctx, center, offset, 150, band + "7e");
      shape(ctx, light + "4b", [center-230,offset, center,offset-2, center+230,offset, center,offset+2]);
      star(ctx, center, offset, 12, light + "aa");
    } else {
      const count = field === "belt" ? 66 : field === "shards" ? 26 : 12;
      for (let i = 1; i <= count; i++) {
        ctx.save();
        const size = 4 + ((i*37 + index) % 11);
        const x = w * ((i*0.61803399 + index*0.04)%1 - 0.5);
        const y = offset + 54*Math.cos(i*0.74 + index) - offset*0.4*x*x/(w*w);
        ctx.translate(x, y);
        ctx.scale(size, size);
        if (field === "comets") {
          shape(ctx, light+"29", [-6,-1.7, 0,-0.18, 0,0.14]);
          disc(ctx, light+"8a", 0, 0, 0.13);
        } else if (field === "fleet") {
          shape(ctx, shade+"be", [-2,-0.6, -0.9,-0.4, -0.4,-0.65, 1.9,0, -0.4,0.65, -0.9,0.4, -2,0.6, -1.4,0]);
          shape(ctx, band+"65", [-0.7,-0.5, -0.4,-0.65, 1.9,0, -0.3,-0.24]);
          box(ctx, light+"62", -1.6,-0.1, 0.4,0.2);
        } else if (field === "shards") {
          ctx.rotate(Math.sin(i*2) * 0.5);
          shape(ctx, band+"55", [-0.4,0.4, 0.2,-1.9, 0.6,0.2, -0.1,1.3]);
          shape(ctx, light+"50", [-0.4,0.4, 0.2,-1.9, 0.12,0.12]);
        } else {
          ctx.rotate(i * 0.65);
          shape(ctx, shade+"ec", [-1,0, -0.4,-0.65, 0.6,-0.65, 0.89,-0.14, 0.6,0.67, -0.47,0.75]);
          shape(ctx, band+"49", [-1,0, -0.4,-0.65, 0.6,-0.65, 0,-0.13]);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function galaxy(ctx, w, h, sector) {
    box(ctx, sector.sky, 0, 0, w, h);
    glow(ctx, w * 0.8, h * 0.45, w * 0.62, sector.fog + "61");
    // A dusty galactic plane with two overlapping wisps. Position is a pure function
    // of the star index, so neither cosmetic rendering nor camera travel consumes RNG.
    ctx.save();
    ctx.translate(w/2, h/2);
    ctx.rotate(sector.tilt);
    ctx.scale(1, 0.58);
    for (let i = -12; i <= 12; i++) {
      const x = i * w/20;
      const y = 64 * Math.sin(i/3) + 50 * Math.sin(i*3.2);
      glow(ctx, x, y - 80, 200 + 70 * Math.cos(i), sector.cloud + "47");
      glow(ctx, x, y + 155, 128 + 50 * Math.sin(i), sector.fog + "57");
      glow(ctx, x-20, y + 41, 77, sector.sky + "97");
    }
    for (let i = 1; i <= 1200; i++) {
      const x = w * (i*0.61803399 % 1 - 0.5);
      const y = 70 * Math.sin(6*x/w) + 106 * (Math.sin(i*2.94) + Math.sin(i*0.41));
      box(ctx, sector.light + "35", x, y, 0.9, 1.4);
    }
    ctx.restore();
    const first = 1 + (sector.index || 0) * 173;
    for (let i = first; i < first + 940; i++) {
      const x = w * ((i * 0.75487767 + 0.017 * Math.sin(i)) % 1);
      const y = h * ((i * 0.56984029 + 0.031 * Math.sin(i*7)) % 1);
      if (i % 61 === 0) {
        glow(ctx, x, y, 10, sector.light + "38");
        star(ctx, x, y, 2.2 + i % 3, sector.light + "ab");
      } else {
        const size = 0.65 + (i % 5) * 0.23;
        box(ctx, i % 7 ? "#d1dcff4d" : sector.light + "96", x, y, size, size);
      }
    }
    if (sector.field) deepField(ctx, w, h, sector);
    // The shallow, frame-spanning orbits sit behind all play-plane warning geometry.
    ctx.save();
    ctx.translate(w*sector.x, h*sector.y);
    ctx.rotate(sector.tilt - 0.2);
    ctx.lineWidth = 1;
    for (const n of [1, 1.04, 1.7]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.54 * n, h * 0.32 * n, 0, 0, tau);
      ctx.strokeStyle = sector.light + (n === 1.04 ? "14" : "28");
      ctx.stroke();
    }
    ctx.restore();
  }

  function satellite(ctx, sector, radius) {
    const { shade, light, band } = sector;
    ctx.save();
    ctx.translate(-radius * 1.16, radius * 0.51);
    disc(ctx, shade, 0, 0, radius*0.59);
    const rim = ctx.createRadialGradient(-radius*0.41, -radius*0.43, 0,
      -radius*0.37, -radius*0.38, radius);
    rim.addColorStop(0, light);
    rim.addColorStop(0.5, band+"7b");
    rim.addColorStop(1, shade+"00");
    disc(ctx, rim, 0, 0, radius*0.59);
    disc(ctx, shade+"55", -radius*0.2, -radius*0.15, radius*0.12);
    disc(ctx, shade+"55", radius*0.03, radius*0.2, radius*0.08);
    ctx.restore();
  }

  function surfaceDetail(ctx, sector) {
    const { surface, r, band, light, shade, index } = sector;
    if (surface === "craters" || surface === "twins") {
      for (let i = 1; i <= 37; i++) {
        const x = r*Math.cos(i * 0.82) * i/34, y = r*Math.sin(i * 0.82) * i/34;
        const size = r * (0.035 + 0.075 * ((i+index)%5)/4);
        disc(ctx, light+"49", x, y+2, size);
        disc(ctx, shade+"72", x, y, size);
      }
    } else if (surface === "ice" || surface === "lava") {
      for (let i = 0; i < 12; i++) {
        const middle = r * (i/6 - 1);
        const peak = middle + r*0.4*Math.cos(i*3.4 + index);
        const x = r*0.76*Math.sin(i*3.39);
        shape(ctx, i%2 ? shade+"54" : band+"46", [-r,middle, x,peak, r,middle-15,
          r,middle+17, x,peak+23, -r,middle+16]);
        shape(ctx, surface === "lava" ? light+"ae" : light+"48",
          [-r,middle, x,peak, r,middle-15, x,peak+3]);
      }
    } else if (surface === "sun") {
      for (let i = 1; i <= 32; i++) {
        const d = r*i/35;
        glow(ctx, d*Math.sin(i*1.1), d*Math.cos(i*1.1), r*0.26, band+"77");
      }
    }
  }

  function planet(ctx, sector) {
    const { r, band, light, gas, shade, surface } = sector;
    ctx.translate(ctx.canvas.width/2, ctx.canvas.height/2);
    ctx.rotate(sector.tilt);
    glow(ctx, 0, 0, 1.49*r, light + "65");
    function rings(start, end) {
      for (const [radius, thickness, opacity] of [
        [1.25, 1, "71"], [1.4, 7, "5f"], [1.49, 2, "ad"], [1.62, 4, "65"],
        [1.72, 1, "85"], [1.81, 2, "45"], [1.97, 1, "72"]
      ]) {
        ctx.strokeStyle = band + opacity;
        ctx.lineWidth = thickness * r / 110;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius*r, radius*r*0.244, 0, start, end);
        ctx.stroke();
      }
    }
    const ringed = !surface || surface === "rings" || surface === "ice";
    if (surface === "void" || surface === "eclipse") {
      // Nearly edge-on accretion disc and the curved light that passes behind it.
      glow(ctx, 0, 0, 1.72*r, band+"b5");
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, 1.14*r+i*3, 1.04*r+i*2, 0, Math.PI, tau);
        ctx.strokeStyle = i%2 ? light+"98" : band+"6a";
        ctx.lineWidth = i%3 ? 1 : 3;
        ctx.stroke();
      }
      disc(ctx, light, 0, 0, r+3);
      disc(ctx, "#030514", 0, 0, r);
      ctx.scale(1, 0.27);
      glow(ctx, -r, 0, r*0.62, light+"da");
      for (let i = 0; i < 11; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r*1.35 + i*6, r*0.42 + i*2, 0, 0, Math.PI);
        ctx.strokeStyle = i%2 ? light : band;
        ctx.lineWidth = i%4 ? 2 : 5;
        ctx.stroke();
      }
      return;
    }
    if (ringed) rings(Math.PI, tau);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.clip();
    box(ctx, gas, -r, -r, 2*r, 2*r);
    // Curved bands wrap around the visible hemisphere. Flecks move with the sphere.
    for (let i = -20; i <= 20; i++) {
      const y = r * i/20, bow = 0.19 * r * (1 - i*i/450);
      ctx.beginPath();
      ctx.moveTo(-r, y);
      ctx.bezierCurveTo(-r*0.51, y+bow, r*0.45, y+bow+4*Math.sin(i), r, y);
      ctx.lineWidth = 1 + 5 * (Math.cos(i*3.31) + 1);
      ctx.strokeStyle = i % 3 ? band + "38" : shade + "51";
      ctx.stroke();
    }
    for (let i = 1; i < 160; i++) {
      const x = (i * 0.61803399 % 1 - 0.5) * 2*r;
      const y = (i * 0.41421356 % 1 - 0.5) * 2*r;
      box(ctx, band + "3b", x, y, 1 + (i % 9), 1.5);
    }
    if (surface) surfaceDetail(ctx, sector);
    const shadow = ctx.createRadialGradient(-r*0.68, -r*0.77, 0, -r*0.72, -r*0.76, 1.92*r);
    shadow.addColorStop(0, light + "c4");
    shadow.addColorStop(0.28, light + "18");
    shadow.addColorStop(0.62, shade + "77");
    shadow.addColorStop(0.85, shade + "f5");
    shadow.addColorStop(1, shade);
    if (surface !== "sun") box(ctx, shadow, -r, -r, 2*r, 2*r);
    const rim = ctx.createRadialGradient(0, 0, r*0.84, 0, 0, r);
    rim.addColorStop(0, light + "00");
    rim.addColorStop(0.8, light + "23");
    rim.addColorStop(1, light + "a4");
    box(ctx, rim, -r, -r, 2*r, 2*r);
    ctx.restore();
    if (ringed) rings(0, Math.PI);
    if (surface === "twins") satellite(ctx, sector, r);
    glow(ctx, -r*0.71, -r*0.71, r*0.32, light + "66");
  }

  // The chapter chart gets one static painting without touching the combat sky cache.
  function chart(ctx, firstStage) {
    const sector = campaignSkies[firstStage - 1];
    if (!sector) return;
    const { width, height } = ctx.canvas;
    const x = 0.71, y = 0.31;
    galaxy(ctx, width, height, { ...sector, x, y });
    ctx.save();
    ctx.translate(width * (x - 0.5), height * (y - 0.5));
    planet(ctx, sector);
    ctx.restore();
  }

  function sky(ctx, bounds, viewport, sector, elapsed) {
    const { x, y, width, height } = viewport;
    const document = ctx.canvas?.ownerDocument;
    if (!document || !ctx.drawImage) {
      box(ctx, sector.sky, x - 1, y - 1, width + 2, height + 2);
      return;
    }
    if (skyCache?.sector !== sector || skyCache.width !== width || skyCache.height !== height) {
      const stars = document.createElement("canvas");
      stars.width = width + 80;
      stars.height = height + 80;
      galaxy(stars.getContext("2d"), stars.width, stars.height, sector);
      const giant = document.createElement("canvas");
      giant.width = giant.height = Math.ceil(4.1 * sector.r);
      planet(giant.getContext("2d"), sector);
      skyCache = { stars, giant, sector, width, height };
    }
    const { stars, giant } = skyCache;
    // Only the two painted sky layers drift. Terrain and all hit geometry stay in world space.
    const panX = x / Math.max(1, bounds.width - width) - 0.5;
    const panY = y / Math.max(1, bounds.height - height) - 0.5;
    ctx.drawImage(stars, x-40-panX*40, y-40-panY*36);
    ctx.globalAlpha = 0.68;
    ctx.drawImage(giant, x + width * sector.x - giant.width/2 - panX*116,
      y + height * sector.y - giant.height/2 - panY*96);
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.35 + 0.25 * Math.cos(elapsed*1.45 + i*7.5);
      star(ctx, x + ((0.32+i*0.537)%1)*width - panX*180,
        y + ((0.72+i*0.173)%1)*height - panY*140, 3.2, sector.light);
    }
    ctx.globalAlpha = 1;
  }

  // A world-anchored 40 px deck grid. Only the cells touching the Camera are painted.
  function floor(ctx, bounds, viewport, { wave = 1, elapsed = 0, boss = false, stage = 0 } = {}) {
    const { x, y, width, height } = viewport;
    const right = x + width, bottom = y + height;
    ctx.save();
    const sector = campaignSkies[stage-1] || sectors[boss || wave >= 5 ? 2 : wave >= 3 ? 1 : 0];
    sky(ctx, bounds, viewport, sector, elapsed);
    const leftGrid = Math.floor(x / 160) * 160;
    const topGrid = Math.floor(y / 160) * 160;
    ctx.lineWidth = 1;
    for (const size of [40, 160]) {
      ctx.beginPath();
      for (let i = leftGrid + 0.5; i <= right; i += size) {
        ctx.moveTo(i, y); ctx.lineTo(i, bottom);
      }
      for (let j = topGrid + 0.5; j <= bottom; j += size) {
        ctx.moveTo(x, j); ctx.lineTo(right, j);
      }
      ctx.strokeStyle = size === 40 ? "#9fbce010" : "#95b6db18";
      ctx.stroke();
    }
    for (let i = leftGrid; i <= right + 8; i += 160) {
      for (let j = topGrid; j <= bottom + 8; j += 160) {
        box(ctx, sector.light + "40", i - 4, j, 9, 1);
        box(ctx, sector.light + "40", i, j - 4, 1, 9);
      }
    }
    // Deliberately straight edge marks, so they cannot be confused with a radial warning.
    ctx.strokeStyle = "#1f344b";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, bounds.width - 10, bounds.height - 10);
    ctx.strokeStyle = sector.light;
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 22]);
    ctx.strokeRect(5, 5, bounds.width - 10, bounds.height - 10);
    ctx.restore();
  }

  function obstacle(ctx, body) {
    const { x, y, width: w, height: h } = body;
    ctx.save();
    ctx.translate(x, y);
    const bevel = Math.min(6, w / 5, h / 5);
    box(ctx, "#050c1b88", 1, 5, w, h);
    box(ctx, "#070f20", 0, 0, w, h);
    shape(ctx, "#243655", [2, 2, w-2, 2, w-2, h-bevel, w-bevel, h-2, bevel, h-2, 2, h-bevel]);
    shape(ctx, "#7c97b6", [2, 2, w-2, 2, w-bevel, bevel, bevel, bevel, bevel, h-9, 2, h-6]);
    shape(ctx, "#42597a", [bevel, bevel, w-bevel, bevel, w-bevel, h-11, w-10, h-7,
      10, h-7, bevel, h-11]);
    box(ctx, "#b8cadd", bevel, 2, w - bevel * 2, 2);
    if (w > 30 && h > 30) {
      box(ctx, "#253850", 8, h-8, w-16, 2);
      // Recessed seams and a single striped service panel on the long axis.
      if (h > w) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); }
      const length = Math.max(w, h), breadth = Math.min(w, h);
      const mid = Math.round(breadth / 2);
      for (let k = 42; k < length - 24; k += 52) {
        const edge = Math.min(k+47, length-21);
        shape(ctx, "#536a89", [k,9, edge,9, edge,mid-5, edge-6,mid, k,mid]);
        shape(ctx, "#354968", [k,mid+3, edge-6,mid+3, edge,mid+8,
          edge,breadth-10, k,breadth-10]);
        box(ctx, "#172b45", k-3, 6, 2, breadth-14);
        box(ctx, "#8aa4bd", k-1, 6, 1, breadth-14);
        box(ctx, "#b2cedd", k+3, 10, 3, 2);
      }
      box(ctx, "#2b3c59", 9, mid-8, 27, 16);
      for (let k = 0; k < 3; k++) {
        const start = 12 + k * 7;
        shape(ctx, "#7896af", [start, mid+4, start+5, mid-5, start+9, mid-5, start+4, mid+4]);
      }
      box(ctx, "#24384d", length-16, mid-7, 5, 14);
      box(ctx, "#81e5ed", length-15, mid-5, 3, 9);
      box(ctx, "#d1ffff", length-15, mid-5, 2, 4);
    }
    ctx.restore();
  }

  function thruster(ctx, y, length, radius, flame, core) {
    shape(ctx, flame, [-11,y-radius, -length,y, -11,y+radius]);
    shape(ctx, core, [-12,y-radius*0.65, 5-length,y, -12,y+radius*0.65]);
    box(ctx, ink, -17, y-radius-0.5, 7, radius*2+1);
    box(ctx, core, -17, y-radius+1, 1.5, radius*2-2);
  }

  function comet(ctx, moving) {
    thruster(ctx, 0, moving ? 36 : 26, 7, "#00afda", "#a2ffff");
    // Swept-back stabilizers and a gold hull with a dark outline against bright hazards.
    shape(ctx, "#f58d13", [-18,-12, -13,-21, 8,-13, 16,0, 8,13, -13,21,
      -18,12, -13,6, -13,-6], 3);
    for (const sign of [-1, 1]) {
      shape(ctx, white, [-16,sign*11, -12,sign*19, 7,sign*12, -6,sign*10]);
      shape(ctx, "#ffcd1c", [-13,sign*12, -10,sign*17, 1,sign*13]);
      shape(ctx, "#a5510d", [-13,sign*10, -11,sign*12, -2,sign*11, -3,sign*9]);
      shape(ctx, ink, [-14,sign*14, -12,sign*18, -10,sign*17, -12,sign*13]);
    }
    shape(ctx, "#ffca16", [-15,-7, -6,-12, 9,-10, 18,-4, 18,4, 9,10, -6,12, -15,7], 2.5);
    shape(ctx, "#ffec72", [-14,-6, -5,-10, 7,-8, 15,-3, -4,-4]);
    shape(ctx, "#ed7611", [-14,5, -4,10, 9,8, 14,4, -4,7]);
    box(ctx, "#613411", -14, -5, 2, 10);
  }

  function nova(ctx, moving) {
    for (const sign of [-1, 1]) {
      thruster(ctx, sign*8, moving ? 36 : 25, 4, "#fe2372", "#ffb643");
      shape(ctx, "#c21856", [-12,sign*8, -21,sign*22, -9,sign*20,
        12,sign*11, 19,sign*4, -5,sign*3], 2.5);
      shape(ctx, "#ff4264", [-17,sign*19, -10,sign*9, 16,sign*5, 5,sign*11]);
      shape(ctx, "#fff0d0", [-16,sign*19, -7,sign*17, 7,sign*10, -6,sign*14]);
      shape(ctx, ink, [-10,sign*13, -3,sign*5, 7,sign*7]);
      shape(ctx, "#ff768e", [-14,sign*15, -11,sign*9, -6,sign*8]);
    }
    shape(ctx, "#ff3166", [-17,0, -9,-9, 4,-9, 20,0, 4,9, -9,9], 2.5);
    shape(ctx, "#ff94ad", [-14,-1, -8,-8, 3,-8, 14,-1]);
    shape(ctx, "#a50f54", [-14,1, -8,8, 3,8, 14,1]);
    shape(ctx, "#fff2dd", [-14,0, -10,-3, -4,0, -10,3]);
  }

  function aegis(ctx, moving) {
    thruster(ctx, 0, moving ? 33 : 25, 6, "#068dfb", "#6affff");
    shape(ctx, "#338ddc", [-14,-15, -4,-19, 13,-15, 20,-8, 20,8, 13,15,
      -4,19, -14,15], 3);
    for (const sign of [-1, 1]) {
      thruster(ctx, 13*sign, moving ? 29 : 21, 4, "#31c2f2", "#a3fbff");
      shape(ctx, "#2cbdec", [-16,sign*9, -16,sign*17, -11,sign*22,
        6,sign*22, 15,sign*17, 16,sign*9, 11,sign*6, -9,sign*6], 2.5);
      shape(ctx, "#beffff", [-14,sign*16, -10,sign*20, 5,sign*20, 11,sign*17,
        -6,sign*17, -9,sign*14]);
      shape(ctx, "#175698", [-14,sign*9, 11,sign*8, 14,sign*11, 8,sign*14, -14,sign*13]);
      box(ctx, "#72f6ff", -11, sign*11 - 1, 12, 2);
      box(ctx, "#0f3b79", -7, sign*11 - 1, 1.5, 2);
      shape(ctx, ink, [4,sign*16, 7,sign*16, 4,sign*20, 1,sign*20]);
    }
    shape(ctx, "#76e6ff", [-15,-5, -11,-9, 9,-9, 15,-5, 15,5, 9,9, -11,9, -15,5], 2);
    shape(ctx, "#eefcff", [-14,-4, -10,-8, 8,-8, 12,-5, -8,-5]);
    box(ctx, "#0a77bd", -13, -3, 2, 6);
  }

  function player(ctx, body, aim, weaponId, moving = false, shipId = "comet") {
    ctx.save();
    ctx.translate(body.x + body.width / 2, body.y + body.height / 2);
    ctx.rotate(aim);
    ctx.scale(body.width / 48, body.height / 48);
    ctx.lineJoin = "round";
    const airframe = shipId === "aegis" ? aegis : shipId === "nova" ? nova : comet;
    airframe(ctx, moving);
    if (weaponId === "arc-blade") {
      shape(ctx, "#70efff", [8,-18, 19,-10, 23,0, 19,10, 8,18, 14,5, 14,-5], 2.5);
      shape(ctx, white, [15,-10, 21,0, 15,10, 18,0]);
    } else {
      const barrels = weaponId === "scatter" ? 3 : weaponId === "burst" ? 2 : 1;
      const bore = weaponId === "launcher" ? 14 : barrels === 1 ? 9 : 5;
      for (let i = 0; i < barrels; i++) {
        const offset = (i - (barrels-1)/2) * 7;
        const length = weaponId === "piercer" ? 16 : offset === 0 ? 14 : 12;
        box(ctx, ink, 7, offset-bore/2-2, length+2, bore+4);
        box(ctx, weaponId === "piercer" ? "#8cebff" : white, 8, offset-bore/2, length, bore);
        box(ctx, "#607189", 8, offset+bore/2-2, length, 2);
        box(ctx, ink, 5+length, offset-bore/2, 2, bore);
      }
    }
    const armored = shipId === "aegis";
    shape(ctx, armored ? "#532047" : "#09678a", [-9,-5, -5,-8, 4,-7, 10,0, 4,7, -5,8, -9,5], 3);
    shape(ctx, armored ? "#ffb833" : "#44eaff", [-7,-4, -4,-6, 3,-5, 7,0, 2,2, -6,1]);
    shape(ctx, white, [-6,-4, -3,-5, 1,-5, -3,-1, -6,-1]);
    ctx.restore();
  }

  function eyes(ctx, y, color = white) {
    sides(ctx, () => shape(ctx, color, [11,y, 22,y+4, 22,y+8, 15,y+7, 12,y+5]));
  }

  function normal(ctx) {
    shape(ctx, "#ad2340", [2,10, 10,2, 38,2, 46,10, 46,38, 38,46, 10,46, 2,38], 3);
    shape(ctx, "#ff4756", [4,10, 10,4, 38,4, 44,10, 44,32, 38,37, 10,37, 4,32]);
    shape(ctx, "#ff9684", [5,13, 11,5, 34,5, 30,9, 12,9, 5,18]);
    shape(ctx, ink, [7,15, 24,20, 41,15, 41,26, 35,32, 13,32, 7,26]);
    eyes(ctx, 20);
    shape(ctx, ink, [16,37, 20,34, 28,34, 32,37, 30,41, 18,41]);
    box(ctx, white, 19, 35, 4, 3);
    box(ctx, white, 25, 35, 4, 3);
  }

  function fast(ctx) {
    shape(ctx, "#ef521c", [2,4, 16,10, 24,2, 32,10, 46,4, 41,25,
      35,26, 37,33, 24,46, 11,33, 13,26, 7,25], 3);
    shape(ctx, "#ff962d", [5,7, 17,14, 24,4, 31,14, 43,7, 36,26, 24,40, 12,26]);
    shape(ctx, "#ffe57a", [16,14, 24,4, 32,14, 24,19]);
    shape(ctx, ink, [6,13, 24,21, 42,13, 37,27, 24,34, 11,27]);
    eyes(ctx, 19);
  }

  function tank(ctx) {
    shape(ctx, "#7241bf", [2,9, 9,2, 39,2, 46,9, 46,39, 39,46, 9,46, 2,39], 2.5);
    shape(ctx, "#ae78fc", [3,10, 10,3, 38,3, 45,10, 40,24, 8,24]);
    shape(ctx, "#e2beff", [8,9, 11,5, 37,5, 40,9, 32,7, 16,7]);
    shape(ctx, ink, [8,13, 24,17, 40,13, 39,26, 34,30, 14,30, 9,26]);
    eyes(ctx, 17, "#ffd5f8");
    sides(ctx, () => {
      shape(ctx, "#9052da", [2,16, 9,19, 13,31, 11,44, 2,40], 2);
      box(ctx, "#bf8df6", 4, 24, 4, 9);
      box(ctx, "#4b287e", 3, 35, 7, 3);
    });
    shape(ctx, "#4c3279", [10,32, 15,26, 33,26, 38,32, 33,44, 15,44], 2);
    for (const x of [16, 22, 28]) box(ctx, "#d6aaff", x, 31, 4, 8);
  }

  function interceptor(ctx) {
    shape(ctx, "#e68719", [2,3, 17,12, 24,2, 31,12, 46,3, 43,25, 24,46, 5,25], 3);
    sides(ctx, () => {
      shape(ctx, "#ffca39", [4,6, 18,15, 22,36, 8,22]);
      shape(ctx, ink, [6,15, 14,20, 19,29, 9,22]);
    });
    shape(ctx, ink, [24,5, 35,20, 24,42, 13,20]);
    shape(ctx, "#ffd450", [17,20, 24,11, 31,20, 24,30]);
    disc(ctx, "#e63e29", 24, 20, 5);
    disc(ctx, white, 23, 19, 2.5);
  }

  function gunner(ctx) {
    sides(ctx, () => {
      box(ctx, ink, 3, 2, 16, 32);
      box(ctx, "#618cff", 6, 5, 10, 21);
      box(ctx, "#b1d5ff", 6, 5, 10, 3);
      box(ctx, ink, 6, 10, 10, 4);
    });
    shape(ctx, "#2953bd", [2,24, 10,16, 38,16, 46,24, 46,40, 39,46, 9,46, 2,40], 3);
    shape(ctx, "#478bf9", [4,25, 11,18, 37,18, 44,25, 41,35, 7,35]);
    shape(ctx, ink, [4,24, 44,24, 40,35, 8,35]);
    disc(ctx, ink, 24, 30, 12);
    disc(ctx, "#bce7ff", 24, 30, 8.5);
    disc(ctx, "#12387d", 24, 30, 6);
    disc(ctx, "#fd6359", 24, 30, 4);
    disc(ctx, white, 23, 28, 2);
  }

  function artillery(ctx) {
    shape(ctx, "#82359b", [2,22, 9,16, 39,16, 46,22, 46,41, 41,46, 7,46, 2,41], 2.5);
    sides(ctx, () => {
      shape(ctx, "#eb73f8", [4,23, 9,18, 15,22, 12,38, 4,41]);
      box(ctx, "#673176", 4, 30, 8, 3);
    });
    shape(ctx, ink, [10,12, 17,2, 31,2, 38,12, 38,35, 31,42, 17,42, 10,35]);
    disc(ctx, "#df68fc", 24, 15, 12);
    disc(ctx, ink, 24, 15, 8);
    disc(ctx, "#ff8959", 24, 15, 5);
    disc(ctx, white, 24, 15, 3);
    eyes(ctx, 28, "#ffdef9");
  }

  function denier(ctx) {
    shape(ctx, "#b81755", [2,15, 8,3, 18,11, 24,3, 30,11, 40,3, 46,15,
      41,27, 45,37, 31,46, 24,42, 17,46, 3,37, 7,27], 3);
    sides(ctx, () => {
      shape(ctx, "#ff568b", [4,15, 9,6, 18,17, 11,26]);
      shape(ctx, "#ff568b", [6,36, 12,29, 21,36, 16,43]);
    });
    disc(ctx, ink, 24, 24, 15);
    disc(ctx, "#ff548b", 24, 24, 11);
    disc(ctx, "#8f1549", 24, 24, 7.5);
    shape(ctx, white, [15,21, 24,23, 33,21, 29,27, 19,27]);
    box(ctx, ink, 22, 22, 4, 4);
  }

  function support(ctx) {
    shape(ctx, "#0f8f83", [3,8, 13,11, 19,3, 29,3, 35,11, 45,8, 45,31,
      38,37, 32,35, 26,46, 22,46, 16,35, 10,37, 3,31], 3);
    sides(ctx, () => shape(ctx, "#56efd0", [4,10, 12,14, 13,32, 5,26]));
    shape(ctx, ink, [11,15, 18,9, 30,9, 37,15, 37,30, 24,41, 11,30]);
    box(ctx, "#7bffdb", 20, 6, 8, 18);
    box(ctx, "#7bffdb", 15, 11, 18, 8);
    eyes(ctx, 24, "#aefff0");
  }

  function trapper(ctx) {
    shape(ctx, "#66a42c", [3,5, 12,12, 18,3, 24,11, 30,3, 36,12, 45,5,
      42,24, 46,37, 33,45, 24,40, 15,45, 2,37, 6,24], 3);
    shape(ctx, "#a5df39", [5,9, 12,15, 18,6, 24,14, 30,6, 36,15, 43,9,
      39,28, 24,37, 9,28]);
    shape(ctx, ink, [5,16, 24,22, 43,16, 38,35, 24,39, 10,35]);
    eyes(ctx, 20, "#edffbb");
    for (const x of [12, 21, 30]) shape(ctx, "#c6f74d", [x,37, x+3,31, x+6,37]);
  }

  function tether(ctx) {
    shape(ctx, "#0f89b7", [9,8, 19,2, 29,2, 39,8, 37,30, 24,46, 11,30], 3);
    sides(ctx, () => {
      shape(ctx, "#42d1fc", [7,5, 15,14, 9,24, 16,32, 9,42, 2,33, 2,14], 2.5);
      box(ctx, white, 5, 14, 3, 8);
    });
    shape(ctx, ink, [11,14, 24,8, 37,14, 34,30, 24,40, 14,30]);
    shape(ctx, "#8ef3ff", [24,11, 33,24, 24,36, 15,24]);
    shape(ctx, "#11517d", [24,16, 28,24, 24,31, 20,24]);
  }

  // Campaign hulls use the same local coordinate space in the Codex and combat.
  // A long lance, paired coils and ordnance pods identify the threatening end.
  function lancer(ctx) {
    sides(ctx, () => {
      shape(ctx, "#b43c20", [2,3, 15,9, 22,21, 17,38, 7,31, 2,18], 3);
      shape(ctx, "#ff8038", [4,6, 13,11, 16,19, 6,15]);
      shape(ctx, "#ffc477", [6,18, 15,23, 15,32, 8,27]);
      shape(ctx, ink, [8,22, 16,26, 16,29]);
    });
    shape(ctx, ink, [24,1, 34,12, 33,22, 24,47, 15,22, 14,12]);
    shape(ctx, "#ffb648", [24,5, 30,12, 29,23, 24,41, 19,23, 18,12]);
    shape(ctx, white, [24,6, 24,39, 20,22, 20,12]);
    shape(ctx, ink, [12,10, 24,15, 36,10, 31,21, 24,25, 17,21]);
    disc(ctx, "#ff5137", 24,18,4.8);
    disc(ctx, white, 24,17,2.4);
  }

  function helix(ctx) {
    disc(ctx, ink, 24,24,19);
    disc(ctx, "#4f257d", 24,24,16);
    for (const color of ["#ff6bd7", "#72ecff"]) {
      shape(ctx, color, [2,29, 4,14, 13,5, 28,2, 39,9, 43,20, 31,13,
        21,14, 14,20, 15,31, 22,38, 11,37], 2.5);
      shape(ctx, white, [6,15, 14,7, 27,5, 17,10, 10,18]);
      disc(ctx, ink, 10,26,5);
      disc(ctx, color, 10,26,2.6);
      ctx.translate(48,48);
      ctx.rotate(Math.PI);
    }
    disc(ctx, ink, 24,24,10);
    shape(ctx, "#fff0fb", [24,16, 31,24, 24,32, 17,24]);
    disc(ctx, "#d22a8c", 24,24,3.6);
  }

  function bomber(ctx) {
    shape(ctx, "#f9833a", [4,10, 12,3, 36,3, 44,10, 44,31, 32,45, 16,45, 4,31], 3);
    sides(ctx, () => {
      shape(ctx, ink, [2,14, 11,17, 15,36, 6,32, 2,26]);
      shape(ctx, "#ffc854", [4,19, 10,21, 10,28, 4,25]);
    });
    disc(ctx, ink, 24,27,19);
    disc(ctx, "#bf2936", 24,27,16);
    disc(ctx, "#ff5650", 24,25,13);
    shape(ctx, ink, [11,13, 16,4, 32,4, 37,13, 31,18, 17,18]);
    box(ctx, white, 17,8,14,4);
    shape(ctx, ink, [24,16, 35,35, 13,35]);
    box(ctx, "#ffef94", 22,22,4,6);
    box(ctx, "#ffef94", 22,30,4,3);
  }

  function sentry(ctx) {
    shape(ctx, "#463bb8", [5,12, 14,5, 34,5, 43,12, 43,38, 32,42, 16,42, 5,38], 3);
    sides(ctx, () => {
      shape(ctx, "#aaa9ff", [2,10, 11,10, 14,29, 9,45, 2,45, 5,30], 2.5);
      box(ctx, ink, 4,17,8,4);
      box(ctx, ink, 4,24,8,3);
    });
    shape(ctx, ink, [15,2, 33,2, 33,16, 38,25, 29,38, 19,38, 10,25, 15,16]);
    box(ctx, "#93bcff", 18,5,12,10);
    box(ctx, "#3129aa", 20,6,8,4);
    disc(ctx, "#8685ff", 24,25,10);
    disc(ctx, ink, 24,25,7);
    disc(ctx, "#ff5953", 24,25,4.5);
    disc(ctx, white, 23,23,1.8);
    box(ctx, "#bddff7", 19,37,10,3);
  }

  function prowler(ctx) {
    shape(ctx, "#56851f", [2,2, 17,10, 31,10, 46,2, 41,24, 46,34, 35,33,
      24,46, 13,33, 2,34, 7,24], 3);
    sides(ctx, () => {
      shape(ctx, "#e3ff85", [5,6, 18,15, 10,22]);
      shape(ctx, ink, [8,12, 14,16, 11,18]);
      shape(ctx, "#a9ed40", [5,31, 12,20, 19,29, 19,37, 12,29]);
    });
    shape(ctx, ink, [5,15, 24,23, 43,15, 35,29, 24,42, 13,29]);
    eyes(ctx, 20, "#e6ff7c");
    shape(ctx, "#def885", [18,12, 30,12, 24,21]);
    shape(ctx, white, [20,33, 28,33, 24,37]);
  }

  function mortar(ctx) {
    shape(ctx, "#653599", [3,11, 45,11, 46,39, 38,46, 10,46, 2,39], 3);
    sides(ctx, () => {
      shape(ctx, "#a85fe7", [2,17, 8,4, 20,4, 24,14, 21,35, 7,35], 2.5);
      disc(ctx, ink, 13,14,11);
      disc(ctx, "#dbacff", 13,14,8);
      disc(ctx, ink, 13,14,5.5);
      disc(ctx, "#ff7c3c", 13,14,3);
      box(ctx, "#dfafff", 5,28,5,10);
    });
    shape(ctx, ink, [7,24, 24,28, 41,24, 37,38, 24,44, 11,38]);
    eyes(ctx, 28, "#fff3aa");
  }

  function warden(ctx) {
    shape(ctx, "#107487", [24,2, 45,9, 46,27, 39,38, 24,46, 9,38, 2,27, 3,9], 3);
    sides(ctx, () => {
      shape(ctx, "#59d0e7", [5,11, 21,6, 14,16, 9,27, 4,23]);
      shape(ctx, "#8de4ff", [6,29, 15,34, 23,43, 11,36]);
    });
    disc(ctx, ink, 24,23,16);
    disc(ctx, "#58edff", 24,23,13);
    disc(ctx, "#093853", 24,23,9);
    shape(ctx, "#eaffff", [24,14, 29,22, 24,31, 19,22]);
    box(ctx, "#1f658f", 22.5,19,3,7);
  }

  function reaper(ctx) {
    shape(ctx, "#ae2057", [24,2, 38,9, 43,28, 34,40, 24,46, 14,40, 5,28, 10,9], 3);
    sides(ctx, () => {
      shape(ctx, "#ffcfde", [3,5, 9,17, 7,27, 15,35, 18,45, 5,36, 2,26], 2.5);
      shape(ctx, "#fa559a", [4,21, 6,30, 14,38, 8,35, 4,28]);
    });
    shape(ctx, ink, [12,14, 24,5, 36,14, 38,27, 30,36, 24,40, 18,36, 10,27]);
    shape(ctx, "#ffe9ed", [13,18, 20,12, 28,12, 35,18, 34,27, 30,29,
      30,35, 18,35, 18,29, 14,27]);
    shape(ctx, ink, [13,18, 24,23, 35,18, 33,27, 15,27]);
    shape(ctx, "#fc3163", [16,21, 22,24, 18,25]);
    shape(ctx, "#fc3163", [32,21, 26,24, 30,25]);
    box(ctx, ink, 20,31,2,5);
    box(ctx, ink, 26,31,2,5);
  }
  // Cache one high-resolution sprite per design for both combat and previews.
  const designs = { normal, fast, tank, interceptor, gunner, artillery, denier, support, trapper, tether,
    lancer, helix, bomber, sentry, prowler, mortar, warden, reaper };
  const sprites = new Map();

  function enemy(ctx, type, x, y, width, height) {
    const design = designs[type] || normal;
    let sprite = sprites.get(design);
    if (!sprite && ctx.canvas?.ownerDocument && ctx.drawImage) {
      sprite = ctx.canvas.ownerDocument.createElement("canvas");
      sprite.width = sprite.height = 160;
      const icon = sprite.getContext("2d");
      icon.scale(160/48, 160/48);
      icon.lineJoin = "round";
      design(icon);
      sprites.set(design, sprite);
    }
    if (sprite) {
      ctx.drawImage(sprite, x, y, width, height);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width/48, height/48);
    ctx.lineJoin = "round";
    design(ctx);
    ctx.restore();
  }

  function windup(ctx, unit, target, config) {
    const runtime = unit.behaviorRuntime;
    if (runtime?.behaviorState !== "TELEGRAPH" ||
        !["fast", "gunner", "tether"].includes(unit.type)) return;
    const x = unit.x + unit.width/2, y = unit.y + unit.height/2;
    const fastStrike = unit.type === "fast";
    const reach = fastStrike ? config.strikeSpeed * config.strikeDuration : 0;
    // The striker locks its vector. Gunner and Tether track the player until release.
    const dx = fastStrike ? runtime.chargeDirectionX * reach : target.x + target.width/2 - x;
    const dy = fastStrike ? runtime.chargeDirectionY * reach : target.y + target.height/2 - y;
    const progress = Math.min(1, runtime.stateElapsed / (config.telegraphDuration || config.windupDuration));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.strokeStyle = fastStrike ? "#ffab52" : unit.type === "gunner" ? "#ff8793" : "#56dfff";
    ctx.setLineDash(fastStrike ? [10, 4] : [6, 6]);
    ctx.lineWidth = fastStrike ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.hypot(dx, dy), 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, unit.width/2 + 5, -Math.PI/2, tau * progress - Math.PI/2);
    ctx.stroke();
    ctx.restore();
  }

  // Boss hulls use the same 48-unit artboard and centre as the arcade charger.
  // The silhouette identifies the attack family. Phase colors remain consistent.
  const hullColors = ["#ed7234", "#9763dc", "#2889bf", "#139586", "#ce3458",
    "#2573d1", "#a43fb5", "#614adc", "#da6242", "#8136c0", "#be295e"];

  function campaignHull(ctx, family, metal, rim, lens) {
    const plate = points => shape(ctx, metal, points, 2);
    const trim = points => shape(ctx, rim, points);
    const vent = (x, y, size) => {
      disc(ctx, ink, x, y, size);
      disc(ctx, lens, x, y, size*0.61);
      disc(ctx, white, x-size*0.16, y-size*0.16, size*0.22);
    };
    switch (family) {
      case 0: // Sun Lancer: long solar fins and a central lance.
        plate([24,1, 39,14, 38,32, 24,47, 10,32, 9,14]);
        sides(ctx, () => {
          plate([1,4, 16,11, 22,23, 12,38, 3,43, 7,26, 2,24]);
          trim([3,7, 14,13, 17,18, 6,13]);
          trim([5,39, 8,30, 14,26, 11,34]);
          vent(9,20,4);
        });
        shape(ctx, ink, [24,4, 33,21, 24,44, 15,21]);
        trim([24,7, 29,19, 24,38, 19,19]);
        vent(24,21,6);
        break;
      case 1: // Moon Weaver: nested crescents around a captive moon.
        disc(ctx, ink, 24,22,19);
        disc(ctx, metal, 24,22,17);
        sides(ctx, () => {
          plate([12,2, 9,16, 15,27, 25,32, 22,45, 11,39, 3,28, 1,15]);
          trim([10,6, 5,18, 9,28, 17,36, 10,33, 4,25, 3,15]);
          vent(10,30,3);
        });
        disc(ctx, rim, 24,20,14);
        disc(ctx, ink, 24,17,12);
        vent(24,19,8);
        shape(ctx, rim, [24,33, 30,39, 24,47, 18,39], 1.8);
        break;
      case 2: // Prism Guard: a faceted shield and staggered side plates.
        plate([24,1, 45,10, 46,26, 38,38, 24,47, 10,38, 2,26, 3,10]);
        sides(ctx, () => {
          trim([4,11, 24,3, 21,9, 12,14, 6,25]);
          shape(ctx, ink, [2,20, 9,22, 18,38, 10,34, 3,27]);
          trim([5,23, 8,25, 11,31, 6,27]);
        });
        shape(ctx, ink, [24,7, 38,22, 24,42, 10,22]);
        trim([24,11, 34,22, 24,37, 14,22]);
        shape(ctx, metal, [24,11, 34,22, 24,37, 24,22]);
        vent(24,22,6);
        break;
      case 3: // Rail Serpent: forked rails and a stack of interlocking scales.
        plate([24,2, 37,8, 42,26, 24,46, 6,26, 11,8]);
        sides(ctx, () => {
          plate([2,3, 11,8, 14,30, 8,45, 2,39]);
          trim([4,7, 8,10, 10,30, 6,37]);
          box(ctx, ink, 3,18,8,3);
          box(ctx, ink, 4,26,8,3);
        });
        for (const y of [23, 16, 9]) {
          shape(ctx, ink, [11,y, 24,y+6, 37,y, 33,y+8, 24,y+14, 15,y+8]);
          trim([14,y+2, 24,y+7, 34,y+2, 24,y+10]);
        }
        vent(24,11,5);
        break;
      case 4: // Flare Knight: flame crest and a split helm.
        plate([24,1, 32,13, 42,5, 46,20, 41,36, 24,46, 7,36, 2,20, 6,5, 16,13]);
        sides(ctx, () => {
          trim([6,9, 16,16, 20,22, 6,18]);
          shape(ctx, ink, [4,21, 22,25, 22,41, 12,36]);
          shape(ctx, lens, [8,24, 21,27, 18,31, 12,30]);
          trim([4,27, 14,39, 10,37]);
        });
        trim([24,5, 30,15, 24,39, 18,15]);
        vent(24,16,4);
        break;
      case 5: // Frost Twins: two independent cores in one armored chassis.
        plate([1,17, 8,8, 40,8, 47,17, 43,33, 24,44, 5,33]);
        sides(ctx, () => {
          plate([12,1, 23,12, 22,32, 14,46, 4,32, 2,15]);
          trim([12,4, 19,12, 12,14, 6,13]);
          trim([13,41, 7,29, 18,32]);
          shape(ctx, ink, [3,17, 21,13, 21,25, 13,32, 4,26]);
          vent(13,22,7);
        });
        box(ctx, rim, 23,17,2,14);
        break;
      case 6: // Dusk Harrier: swept wings with satellite pods.
        plate([24,2, 33,16, 46,6, 42,29, 30,39, 24,46, 18,39, 6,29, 2,6, 15,16]);
        sides(ctx, () => {
          trim([4,10, 14,18, 12,27, 8,26]);
          shape(ctx, ink, [10,32, 19,26, 21,37, 9,42]);
          disc(ctx, ink, 8,37,7);
          disc(ctx, rim, 8,37,5.5);
          vent(8,37,4);
        });
        shape(ctx, ink, [24,6, 34,25, 24,39, 14,25]);
        trim([24,12, 31,24, 24,31, 17,24]);
        vent(24,23,5.5);
        break;
      case 7: // Storm Oracle: cruciform antennae and a single watching eye.
        plate([18,1, 30,1, 36,13, 47,18, 47,30, 35,35, 30,47, 18,47,
          13,35, 1,30, 1,18, 13,13]);
        for (let i = 0; i < 4; i++) {
          trim([20,3, 28,3, 24,14]);
          shape(ctx, ink, [23,2, 25,2, 26,7, 22,7]);
          ctx.translate(48, 0);
          ctx.rotate(Math.PI/2);
        }
        disc(ctx, ink, 24,24,15);
        trim([8,24, 18,16, 30,16, 40,24, 30,32, 18,32]);
        vent(24,24,8);
        break;
      case 8: // Solar Warden: paired radiant emitters with wing shutters.
        plate([24,1, 35,9, 45,7, 47,26, 39,41, 24,47, 9,41, 1,26, 3,7, 13,9]);
        sides(ctx, () => {
          trim([5,10, 14,12, 23,5, 18,17, 7,18]);
          for (const y of [30,35]) trim([6,y, 17,y+2, 22,y+8, 11,y+4]);
          disc(ctx, rim, 13,23,10);
          vent(13,23,8);
        });
        shape(ctx, ink, [24,10, 29,24, 24,40, 19,24]);
        trim([24,16, 26,24, 24,31, 22,24]);
        break;
      case 9: // Void Regent: bifurcated crown and a dark central singularity.
        plate([2,2, 14,12, 24,4, 34,12, 46,2, 44,25, 47,36, 34,45, 24,41,
          14,45, 1,36, 4,25]);
        sides(ctx, () => {
          trim([4,6, 15,15, 10,26, 6,18]);
          trim([4,35, 15,29, 20,39, 14,42]);
        });
        disc(ctx, ink, 24,24,15);
        disc(ctx, rim, 24,24,12);
        disc(ctx, ink, 24,24,10);
        star(ctx, 24,24,6,lens);
        break;
      case 10: // Eclipse Crown, reserved for stage 100.
        plate([1,4, 11,12, 15,2, 21,9, 24,1, 27,9, 33,2, 37,12, 47,4,
          44,20, 47,29, 42,43, 33,38, 24,47, 15,38, 6,43, 1,29, 4,20]);
        sides(ctx, () => {
          shape(ctx, "#ffdb80", [4,8, 12,16, 15,7, 20,15, 15,22, 6,19]);
          shape(ctx, ink, [3,29, 10,20, 18,35, 7,40]);
          trim([5,29, 9,25, 13,34, 8,37]);
          vent(8,17,3.5);
        });
        disc(ctx, ink, 24,25,16);
        disc(ctx, "#ffd674", 24,25,13.8);
        disc(ctx, metal, 24,25,12);
        disc(ctx, ink, 24,24,10);
        shape(ctx, lens, [12,25, 24,19, 36,25, 24,30]);
        shape(ctx, ink, [24,19, 27,25, 24,30, 21,25]);
        shape(ctx, "#ffe6a3", [24,3, 29,9, 24,16, 19,9], 1.5);
        break;
    }
  }

  function boss(ctx, body, phase, stage = 0) {
    const warning = phase === "TELEGRAPH";
    const charging = phase === "CHARGE";
    const recovery = phase === "RECOVERY";
    const metal = warning ? "#fc9322" : charging ? "#ef374a" : recovery ? "#5d5186" : "#9952e7";
    const rim = warning ? "#fff795" : charging ? "#ffb079" : recovery ? "#948cbd" : "#d3a3ff";
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.scale(body.width/48, body.height/48);
    ctx.lineJoin = "round";
    const sector = campaignSkies[stage-1];
    if (sector) {
      const family = stage === 100 ? 10 : (stage-1)%10;
      const idle = !warning && !charging && !recovery;
      campaignHull(ctx, family, idle ? hullColors[family] : metal,
        idle ? sector.light : rim, recovery ? "#83788e" : warning ? white : "#ff7b65");
      ctx.restore();
      return;
    }
    shape(ctx, metal, [1,14, 11,6, 17,6, 24,1, 31,6, 37,6, 47,14, 47,36, 38,46,
      10,46, 1,36], 2);
    shape(ctx, ink, [5,21, 12,15, 24,20, 36,15, 43,21, 36,39, 24,46, 12,39]);
    sides(ctx, () => {
      shape(ctx, rim, [2,14, 10,7, 15,7, 22,17, 13,13, 5,18]);
      shape(ctx, "#ffdda0", [1.5,2, 8,10, 16,12, 14,18, 5,15], 1.8);
      shape(ctx, white, [4,7, 9,12, 14,13, 13,15, 7,13]);
      shape(ctx, metal, [2,22, 9,21, 12,34, 8,40, 2,35], 1.8);
      box(ctx, rim, 4, 25, 3, 7);
      shape(ctx, white, [11,29, 17,32, 20,44, 14,39]);
    });
    eyes(ctx, 19, recovery ? "#7b7799" : warning ? white : "#ff7156");
    shape(ctx, rim, [18,8, 24,3, 30,8, 24,16], 1.7);
    disc(ctx, ink, 24, 9, 3.2);
    disc(ctx, recovery ? "#655885" : "#ff593f", 24, 9, 1.8);
    for (const x of [20, 23, 26]) box(ctx, metal, x, 33, 2, 6);
    ctx.restore();
  }

  // Local units match the 10 × 10 projectile body. Only the exhaust extends aft.
  const campaignShots = {
    twin(ctx) {
      shape(ctx, "#2bcaff85", [-20,0, -3,-4, 1,0, -3,4]);
      shape(ctx, "#42f3ff", [-7,-5, 2,-4, 5,0, 2,4, -7,5, -3,0]);
      box(ctx, white, -4,-1.8,7.5,3.6);
    },
    needle(ctx) {
      shape(ctx, "#74ff916b", [-52,0, -4,-5, 5,0, -4,5]);
      shape(ctx, "#8cff97", [-24,0, -4,-4, 5,0, -4,4]);
      shape(ctx, white, [-19,0, -3,-2, 5,0, -3,2]);
    },
    flak(ctx, shot) {
      if (shot.campaignPart === "shard") {
        shape(ctx, "#ff7d28", [-14,0, -4,-5, 5,-3, 3,5]);
        shape(ctx, "#fff4a5", [-4,-2, 5,-3, 3,3]);
      } else {
        shape(ctx, "#ff922fb3", [-15,-4, -3,-3, -3,3, -15,4, -10,0]);
        shape(ctx, "#ff9e43", [-6,-3, -1,-5, 5,-3, 5,3, -1,5, -6,3], 1.3);
        box(ctx, ink, -2,-4,2,8);
        box(ctx, white, 1,-3,2.5,6);
      }
    },
    helix(ctx) {
      shape(ctx, "#9854ff99", [-19,-6, -3,-3, 0,3, -8,1]);
      shape(ctx, "#e85effa6", [-19,6, -3,3, 0,-3, -8,-1]);
      disc(ctx, "#dd78ff", 0,0,5);
      disc(ctx, "#fff2ff", 0,0,3);
    },
    "comet-cannon"(ctx) {
      shape(ctx, "#ff64266e", [-24,0, -8,-3, -13,-6, 2,-4, 2,4, -13,6, -8,3]);
      shape(ctx, "#ff9b30", [-16,0, -1,-4, 4,0, -1,4]);
      disc(ctx, "#ffcc48", 0,0,5);
      disc(ctx, white, 0,0,3.5);
    },
    prism(ctx, shot) {
      if (shot.campaignPart === "fork") {
        shape(ctx, "#c6fbff", [-12,-4, 5,0, -12,4, -5,0]);
        shape(ctx, "#8a8fff", [-12,4, -5,0, 5,0]);
      } else {
        shape(ctx, "#7ef5ff", [-16,-1, -2,-5, 5,0, -3,1]);
        shape(ctx, "#ea9aff", [-16,1, -2,5, 5,0, -3,-1]);
        shape(ctx, "#ffffff", [-8,0, -1,-3, 5,0, -1,3]);
      }
    }
  };

  function bullet(ctx, shot) {
    const { width: w, height: h, weaponId } = shot;
    const execution = shot.burstShotIndex === 3 && shot.burstSequence?.weaponSnapshot?.burstEffects?.executionProtocol;
    const color = shot.burstFollowup ? "#59edff" : execution ? "#fff8a1" :
      weaponId === "piercer" ? "#85ceff" : weaponId === "launcher" ? "#ff8c42" : "#ffcd39";
    const length = weaponId === "piercer" ? 3.3 : weaponId === "scatter" ? 1.1 : 1.8;
    ctx.save();
    ctx.translate(shot.x + w/2, shot.y + h/2);
    ctx.rotate(Math.atan2(shot.directionY, shot.directionX));
    const drawShot = campaignShots[weaponId];
    if (drawShot) {
      ctx.scale(w/10, h/10);
      drawShot(ctx, shot);
      ctx.restore();
      return;
    }
    if (weaponId === "nova") {
      // Slender tails leave the gaps between neighboring rounds visible.
      shape(ctx, "#ff268473", [-3.4*w,0, -0.2*w,-0.7*h, 0.6*w,0, -0.2*w,0.7*h]);
      shape(ctx, "#ff57b8", [-2.3*w,0, 0,-0.45*h, 0.58*w,0, 0,0.45*h]);
      shape(ctx, "#fff1ff", [-1.1*w,0, 0,-0.26*h, 0.43*w,0, 0,0.26*h]);
      ctx.restore();
      return;
    }
    shape(ctx, color + "70", [-w*length,0, 0,-h/2, 0,h/2]);
    if (weaponId === "launcher") {
      disc(ctx, ink, 0, 0, w/2 + 1);
      disc(ctx, color, 0, 0, w/2);
      disc(ctx, white, 1, -1, w*0.27);
    } else {
      shape(ctx, color, [-w*0.8,0, -w*0.16,-h/2, w/2,-h*0.3, w/2,h*0.3, -w*0.16,h/2]);
      box(ctx, white, -w*0.38, -h*0.22, w*0.76, h*0.44);
    }
    ctx.restore();
  }

  // Fixed-size, short-lived feedback. The simulation never reads from these buffers.
  const bursts = [], wake = [];
  const flashes = {
    hit: { life: 0.16, rays: 5, reach: 27, color: "#ffe574" },
    kill: { life: 0.32, rays: 11, reach: 55, color: "#ff8e41" },
    hurt: { life: 0.26, rays: 9, reach: 48, color: "#ff5e73" },
    shield: { life: 0.32, rays: 10, reach: 46, color: "#56faff" },
    dash: { life: 0.22, rays: 7, reach: 32, color: "#80d7ff" }
  };

  function clear() {
    bursts.length = wake.length = 0;
  }

  function hit(x, y, kind) {
    if (bursts.length === 24) bursts.shift();
    bursts.push({ x, y, kind, age: 0, config: flashes[kind] });
  }

  function tick(dt, body, state) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const effect = bursts[i];
      effect.age += dt;
      if (effect.age >= effect.config.life) bursts.splice(i, 1);
    }
    for (const mark of wake) mark.age += dt;
    while (wake.length && wake[0].age >= wake[0].life) wake.shift();
    if (!body || !state) return;
    const x = body.x + body.width / 2, y = body.y + body.height / 2;
    const last = wake.at(-1);
    if (last && Math.hypot(x-last.x, y-last.y) < 4) return;
    if (wake.length === 20) wake.shift();
    wake.push({ x, y, age: 0, life: state.dashTime > 0 ? 0.24 : 0.12, dash: state.dashTime > 0 });
  }

  function trail(ctx) {
    if (wake.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 1; i < wake.length; i++) {
      const start = wake[i-1], end = wake[i];
      const strength = 1 - start.age / start.life;
      if (strength <= 0) continue;
      ctx.globalAlpha = strength * (start.dash ? 0.86 : 0.36);
      ctx.strokeStyle = start.dash ? "#33e1ff" : "#4999de";
      ctx.lineWidth = strength * (start.dash ? 22 : 10);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
      if (start.dash) {
        ctx.lineWidth *= 0.42;
        ctx.strokeStyle = "#e0feff";
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function sparks(ctx) {
    if (!bursts.length) return;
    ctx.save();
    ctx.lineCap = "round";
    for (const { x, y, kind, age, config } of bursts) {
      const progress = age / config.life;
      const strength = 1 - progress;
      const extent = config.reach * (1 - strength * strength);
      ctx.globalAlpha = strength;
      if (kind !== "hit") {
        ctx.beginPath();
        ctx.arc(x, y, 9 + extent * 0.66, 0, tau);
        ctx.strokeStyle = config.color;
        ctx.lineWidth = 1 + strength * 3;
        ctx.stroke();
      }
      if (progress < 0.25) disc(ctx, white, x, y, (1 - 4 * progress) * (kind === "kill" ? 16 : 6));
      for (let i = 0; i < config.rays; i++) {
        const angle = i * tau / config.rays + (x+y) * 0.07;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const inner = 3 + extent * (i % 2 ? 0.62 : 1);
        const outer = inner + strength * (i % 3 ? 9 : 14);
        ctx.strokeStyle = i % 3 ? config.color : white;
        ctx.lineWidth = 1 + strength * (kind === "kill" ? 3 : 2);
        ctx.beginPath();
        ctx.moveTo(x + dx * inner, y + dy * inner);
        ctx.lineTo(x + dx * outer, y + dy * outer);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function pilotStatus(ctx, body, state, tuning) {
    ctx.save();
    ctx.translate(body.x + body.width/2, body.y + body.height/2);
    if (state.shield) {
      const radius = 26 + Math.sin(state.elapsed * 4);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = i * tau / 6;
        ctx.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
      }
      ctx.closePath();
      ctx.fillStyle = "#41e9fb20";
      ctx.fill();
      ctx.strokeStyle = "#63f8ff";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (state.recovery > 0 || state.dashTime > 0) {
      const dashing = state.dashTime > 0;
      const remaining = dashing ? 1 : state.recovery / tuning.recovery;
      ctx.strokeStyle = dashing ? "#deffff" : "#ffe5ce";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, -Math.PI/2, -Math.PI/2 + tau * remaining);
      ctx.stroke();
    }
    // Short local charge strip for the player who is watching the ship rather than the HUD.
    if (state.cooldown > 0) {
      box(ctx, ink, -16, 26, 32, 5);
      box(ctx, "#76eaff", -15, 27, 30 * (1 - state.cooldown / tuning.dashCooldown), 3);
    }
    ctx.restore();
  }

  function salvage(ctx, state) {
    for (const drop of state.drops) {
      const repair = drop.kind === "repair";
      const tint = repair ? "#59fa91" : "#49eeff";
      const beat = Math.sin(4 * state.elapsed + 0.05 * drop.x + 0.08 * drop.y);
      ctx.save();
      ctx.translate(drop.x, drop.y);
      ctx.lineJoin = "round";
      // A soft fade during the last two seconds replaces flashing expiration warnings.
      ctx.globalAlpha = Math.min(1, Math.max(0, drop.life / 2));
      glow(ctx, 0, 2, 25 + beat * 3, tint + "62");
      ctx.translate(0, beat * 1.8);
      if (repair) {
        shape(ctx, tint, [-7,-12, 7,-12, 12,-7, 12,7, 7,12, -7,12, -12,7, -12,-7], 2);
        shape(ctx, "#09704f", [-6,-9, 6,-9, 9,-6, 9,6, 6,9, -6,9, -9,6, -9,-6]);
        box(ctx, white, -2.5, -7, 5, 14);
        box(ctx, white, -7, -2.5, 14, 5);
      } else {
        shape(ctx, tint, [0,-15, 12,-3, 10,5, 0,15, -10,5, -12,-3], 2);
        shape(ctx, "#0879cb", [0,-11, 9,-2, 7,4, 0,12, -7,4, -9,-2]);
        shape(ctx, "#1152a3", [9,-2, 7,4, 0,12, -7,4, -9,-2, 0,3]);
        shape(ctx, "#f1ffff", [3,-10, -6,2, -1,2, -3,10, 6,-2, 1,-2]);
      }
      star(ctx, -8, -9, 2.6 + beat, "#ffffff");
      ctx.restore();
    }
  }

  function power(ctx, body, state) {
    if (!(state.powerTime > 0)) return;
    ctx.save();
    ctx.translate(body.x + body.width/2, body.y + body.height/2);
    const time = state.elapsed;
    if (state.shipId === "nova") {
      // Broken expanding arcs are only a discharge cue. The rounds themselves mark damage.
      const progress = 1 - Math.min(1, state.powerTime / 0.65);
      ctx.globalAlpha = (1 - progress) ** 2;
      ctx.rotate(progress * 0.3);
      for (let i = 0; i < 9; i++) {
        const radius = 25 + 315 * progress;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0.06, 0.52);
        ctx.strokeStyle = "#ff73b9";
        ctx.lineWidth = 3;
        ctx.stroke();
        star(ctx, radius, 0, 4, "#ffddeb");
        ctx.rotate(tau/9);
      }
    } else if (state.shipId === "aegis") {
      const radius = 37 + Math.sin(time*5);
      ctx.globalAlpha = Math.min(1, state.powerTime * 4);
      disc(ctx, "#2798ff25", 0, 0, radius);
      ctx.rotate(time * 0.83);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0.05, 0.99);
        ctx.strokeStyle = "#2279dd";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = "#97f4ff";
        ctx.lineWidth = 2;
        ctx.stroke();
        shape(ctx, "#e2ffff", [radius-3,0, radius,-3, radius+3,0, radius,3]);
        ctx.rotate(tau/6);
      }
    } else {
      ctx.globalAlpha = Math.min(1, state.powerTime * 4);
      ctx.rotate(time * 3.5);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0.1, 1.36);
        ctx.strokeStyle = "#ff9c2e";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        shape(ctx, "#ffeb61", [10,25, 2,30, 11,35, 8,30]);
        star(ctx, 30, 0, 3.7, "#fffaad");
        ctx.rotate(tau/3);
      }
    }
    ctx.restore();
  }

  global.ArenaArt = Object.freeze({ floor, chart, obstacle, player, enemy, windup, boss, bullet,
    clear, hit, tick, trail, sparks, pilotStatus, salvage, power });
})(globalThis);
