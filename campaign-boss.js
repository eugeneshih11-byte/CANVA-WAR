// Supplemental attacks only. The existing Boss runtime owns motion, contact,
// damage, checkpoints and teardown. All positions here stay in world space.
(function (global) {
  "use strict";

  const TAU = 2 * Math.PI;
  const families = [
    ["Sun Lancer",   ["fan", "fan", "split"], "Sidestep the fan"],
    ["Moon Weaver",  ["mines", "orbit", "mines"], "Leave marked circles"],
    ["Prism Guard",  ["ring", "split", "ring"], "Find the ring gap"],
    ["Rail Serpent", ["rail", "rail", "fan"], "Dodge the rail"],
    ["Flare Knight", ["fan", "mines", "ring"], "Keep moving"],
    ["Frost Twins",  ["split", "orbit", "split"], "Watch the center gap"],
    ["Dusk Harrier", ["orbit", "fan", "mines"], "Stay between mines"],
    ["Storm Oracle", ["cross", "mines", "rail"], "Move diagonally"],
    ["Solar Warden", ["ring", "rail", "split", "cross"], "Find the ring gap"],
    ["Void Regent",  ["cross", "ring", "orbit", "split", "mines"], "Dodge the cross"]
  ];
  const finale = [
    ["fan", "orbit", "cross"],
    ["corona", "mines", "split", "rail"],
    ["eclipse", "corona", "cross", "eclipse", "split"]
  ];
  const clampStage = n => Math.max(1, Math.min(100, Math.trunc(n) || 1));
  const family = n => families[(clampStage(n) - 1) % families.length];
  const title = n => clampStage(n) === 100 ? "Eclipse Crown" : family(n)[0];
  const tip = n => clampStage(n) === 100 ? "Three phases" : family(n)[2];
  function create(stageNumber) {
    const stage = clampStage(stageNumber);
    return { stage, title: title(stage), phase: 1, turn: 0, cycle: 0,
      delay: stage === 100 ? .75 : stage === 1 ? 4.5 : 2.6, pattern: null, projectiles: [] };
  }

  function inside(view, x, y, margin = 0) {
    return x >= view.x + margin && x <= view.x + view.width - margin &&
      y >= view.y + margin && y <= view.y + view.height - margin;
  }

  function overlaps(zone, body) {
    if (zone.r) {
      const dx = Math.max(body.x - zone.x, 0, zone.x - body.x - body.width);
      const dy = Math.max(body.y - zone.y, 0, zone.y - body.y - body.height);
      return dx * dx + dy * dy < zone.r * zone.r;
    }
    return body.x < zone.x + zone.width && body.x + body.width > zone.x &&
      body.y < zone.y + zone.height && body.y + body.height > zone.y;
  }

  // Only commit if a baseline ship can steer clear on foot. At 240 px/s
  // the longest probe takes half a second, well inside the warning.
  function escapeExists(pattern, { boss, player, viewport, canStep }) {
    const { zones, angles, x, y } = pattern;
    // Use a conservative circumscribed ship radius for a marked shot lane.
    const clearance = Math.hypot(player.width, player.height) / 2 + 9;
    for (const distance of [90, 120]) {
      for (let i = 0; i < 16; i++) {
        const dx = Math.cos(i * TAU / 16) * distance;
        const dy = Math.sin(i * TAU / 16) * distance;
        const end = { x: player.x + dx, y: player.y + dy,
          width: player.width, height: player.height };
        const cx = end.x + end.width / 2, cy = end.y + end.height / 2;
        if (!inside(viewport, cx, cy, 22) || overlaps(boss, end) ||
            zones.some(zone => overlaps(zone, end))) continue;
        if (angles.some(angle =>
          Math.abs((cx - x) * Math.sin(angle) - (cy - y) * Math.cos(angle)) < clearance)) continue;
        if (!canStep || canStep(dx, dy)) return true;
      }
    }
    return false;
  }

  function prepare(state, context) {
    const { boss, player, viewport } = context;
    const x = boss.x + boss.width / 2, y = boss.y + boss.height / 2;
    const px = player.x + player.width / 2, py = player.y + player.height / 2;
    const aim = Math.atan2(py - y, px - x);
    const sequence = state.stage === 100 ? finale[state.phase - 1] : family(state.stage)[1];
    const kind = sequence[state.turn % sequence.length];
    const tier = Math.floor((state.stage - 1) / 25);
    const warning = 1.24 - tier * .09;
    const angles = [], zones = [];
    const sign = state.cycle % 2 ? -1 : 1;
    const mine = (cx, cy, r) => zones.push({ x: cx, y: cy, r });
    const rail = vertical => zones.push(vertical
      ? { x: px - 19, y: viewport.y, width: 38, height: viewport.height }
      : { x: viewport.x, y: py - 19, width: viewport.width, height: 38 });
    switch (kind) {
      case "fan": {
        // The rays lock here. A 40px ship has room to sidestep between them.
        const count = tier >= 2 ? 2 : 1;
        for (let i = -count; i <= count; i++) angles.push(aim + i * .52);
        break;
      }
      case "split":
        for (const side of [-1, 1]) {
          for (const offset of [.43, .87, 1.31]) angles.push(aim + side * offset);
        }
        break;
      case "ring":
      case "corona": {
        const spokes = kind === "corona" ? 14 : 8 + 2 * tier;
        // A missing pair of spokes creates a broad opening on alternating sides.
        for (let i = 0; i < spokes; i++) {
          if (i !== 1 && i !== 2) angles.push(aim + sign * TAU * i / spokes);
        }
        if (kind === "corona") {
          // Two slower sentries follow behind, leaving the same escape sector.
          angles.push(aim, aim + Math.PI);
        }
        break;
      }
      case "rail":
        rail(sign > 0);
        break;
      case "cross":
        rail(true);
        rail(false);
        break;
      case "mines": {
        mine(px, py, 49);
        const axis = aim + sign * Math.PI / 2;
        for (const side of [-1, 1]) {
          mine(px + side * Math.cos(axis) * 158, py + side * Math.sin(axis) * 158, 40);
        }
        break;
      }
      case "orbit":
      case "eclipse": {
        const crown = kind === "eclipse";
        const count = crown ? 8 : 5;
        // Orbit leaves a central refuge. In the finale the center also erupts,
        // with a clear inner lane and a larger opening toward one flank.
        if (crown) mine(px, py, 43);
        for (let i = 1; i < count; i++) {
          const a = aim + sign * Math.PI / 2 + i * TAU / count;
          const radius = crown ? 195 : 122;
          mine(px + Math.cos(a) * radius, py + Math.sin(a) * radius, crown ? 44 : 46);
        }
        break;
      }
    }
    if (angles.length && Math.hypot(px - x, py - y) < 170) return null;
    const pattern = { kind, x, y, angles, zones, warning, remaining: warning, fired: false };
    return escapeExists(pattern, context) ? pattern : null;
  }

  function fire(state, pattern, { player, damage, play }) {
    pattern.fired = true;
    pattern.remaining = .22;
    state.turn++;
    state.cycle++;
    const speed = 165 + .6 * state.stage;
    pattern.angles.forEach((angle, i) => {
      const slow = pattern.kind === "corona" && i >= pattern.angles.length - 2;
      const velocity = speed * (slow ? .56 : 1);
      state.projectiles.push({ x: pattern.x - 6, y: pattern.y - 6, width: 12, height: 12,
        vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, life: 3.5 });
    });
    play?.(pattern.zones.length ? "tankSlamImpact" : "gunnerBurst");
    // Ground attacks are one instantaneous pulse, including at a rail crossing.
    if (pattern.zones.some(zone => overlaps(zone, player))) damage(1);
  }

  function stepProjectiles(state, dt, { player, viewport, moveProjectile, damage }) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      if ((p.life -= dt) <= 0 || !inside(viewport, p.x + 6, p.y + 6)) {
        state.projectiles.splice(i, 1);
        continue;
      }
      const movement = moveProjectile(p, p.vx * dt, p.vy * dt);
      if (movement.blocked || !inside(viewport, p.x + 6, p.y + 6)) {
        state.projectiles.splice(i, 1);
      } else if (overlaps(p, player)) {
        state.projectiles.splice(i, 1);
        damage(1);
        if (player.hp <= 0) return;
      }
    }
  }

  function update(state, dt, context) {
    const { boss, player, viewport, busy, play } = context;
    if (!boss || boss.hp <= 0 || player.hp <= 0) {
      state.projectiles.length = 0;
      state.pattern = null;
      return;
    }
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Match the live frame cap. A background-tab hitch cannot skip a warning.
    dt = Math.min(dt, .05);
    if (state.stage === 100) {
      const fraction = boss.hp / boss.maxHp;
      const phase = fraction <= 1 / 3 ? 3 : fraction <= 2 / 3 ? 2 : 1;
      if (phase > state.phase) {
        state.phase = phase;
        state.turn = 0;
        state.pattern = null;
        state.projectiles.length = 0;
        // Get the new motif on screen early. Its full warning still runs before impact.
        state.delay = .55;
        play?.("bossIncoming");
        return;
      }
    }
    stepProjectiles(state, dt, context);
    if (player.hp <= 0) return;
    const pattern = state.pattern;
    if (!pattern) {
      state.delay = Math.max(0, state.delay - dt);
      if (state.delay > 1e-8 || busy || state.projectiles.length ||
          !inside(viewport, boss.x + boss.width / 2, boss.y + boss.height / 2, 30)) return;
      state.pattern = prepare(state, context);
      if (state.pattern) play?.(state.pattern.zones.length ? "denierCast" : "interceptorTelegraph");
      else {
        // A close-range or cornered pilot should not be forced into a pattern.
        state.turn++;
        state.delay = .65;
      }
      return;
    }
    pattern.remaining -= dt;
    if (pattern.fired) {
      if (pattern.remaining <= 1e-8) {
        state.pattern = null;
        state.delay = 4.1 - .019 * state.stage - .25 * (state.phase - 1);
      }
      return;
    }
    // Suppress the supplemental strike if the base Boss begins a charge, if
    // its marked emitter went off screen, or if a shot could spawn on a ship.
    if (busy || !inside(viewport, pattern.x, pattern.y, 24) ||
        !inside(viewport, boss.x + boss.width / 2, boss.y + boss.height / 2) ||
        (pattern.angles.length && Math.hypot(player.x + player.width / 2 - pattern.x,
          player.y + player.height / 2 - pattern.y) < 110)) {
      state.pattern = null;
      state.delay = .45;
      return;
    }
    if (pattern.remaining <= 1e-8) fire(state, pattern, context);
  }

  function draw(ctx, state, viewport) {
    const p = state.pattern;
    if (!p && !state.projectiles.length) return;
    ctx.save();
    if (p) {
      const progress = p.fired ? 1 : 1 - p.remaining / p.warning;
      const color = p.fired ? "#fff6cd" : progress > .7 ? "#ff535f" : "#ffb15c";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.fillStyle = p.fired ? "rgba(255,105,82,.58)" : "rgba(255,86,96,.18)";
      ctx.setLineDash(p.fired ? [] : [10, 6]);
      for (const zone of p.zones) {
        ctx.beginPath();
        if (zone.r) ctx.arc(zone.x, zone.y, zone.r, 0, TAU);
        else ctx.rect(zone.x, zone.y, zone.width, zone.height);
        ctx.fill();
        ctx.stroke();
        if (!p.fired && zone.r) {
          ctx.beginPath();
          ctx.arc(zone.x, zone.y, zone.r * progress, 0, TAU);
          ctx.stroke();
        }
      }
      if (p.angles.length) {
        if (!p.fired) {
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 10]);
          ctx.beginPath();
          const reach = Math.min(Math.hypot(viewport.width, viewport.height), 3.5 * (165 + .6 * state.stage));
          for (const angle of p.angles) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + Math.cos(angle) * reach, p.y + Math.sin(angle) * reach);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 60, -Math.PI / 2, TAU * progress - Math.PI / 2);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#420d34";
    for (const shot of state.projectiles) {
      ctx.fillStyle = "#ff465a";
      ctx.beginPath();
      ctx.arc(shot.x + 6, shot.y + 6, 7, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff7b0";
      ctx.fillRect(shot.x + 3, shot.y + 3, 6, 6);
    }
    ctx.restore();
  }

  const api = Object.freeze({ create, update, draw, title, tip });
  global.CampaignBoss = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
