// Active combat time only. A Run owns one pilot. No Save, Score or RNG access.
(function (global) {
  "use strict";
  const tuning = Object.freeze({
    dashDistance: 136, dashDuration: 0.15, dashCooldown: 2.1,
    recovery: 0.95, chainWindow: 2.4, killsPerShield: 8
  });

  const ships = Object.freeze({
    comet: Object.freeze({ name: "Comet", power: "Overdrive", duration: 4 }),
    nova: Object.freeze({ name: "Nova", power: "Starburst", duration: 0.65 }),
    aegis: Object.freeze({ name: "Aegis", power: "Sanctuary", duration: 2.4 })
  });
  function create(shipId = "comet") {
    return { shipId: Object.hasOwn(ships, shipId) ? shipId : "comet",
      energy: 50, powerTime: 0, casts: 0, kills: 0, weaponKills: 0, collected: 0, drops: [],
      cooldown: 0, dashTime: 0, dx: 0, dy: 0, recovery: 0, shield: false,
      chain: 0, chainTime: 0, bestChain: 0, auto: false, elapsed: 0 };
  }

  function activate(state, player) {
    if (state.energy < 100 || state.powerTime > 0 || player.hp <= 0) return false;
    state.energy = 0;
    state.casts++;
    state.powerTime = ships[state.shipId].duration;
    if (state.shipId === "comet") state.cooldown = 0;
    if (state.shipId === "aegis") player.hp = Math.min(player.maxHp, player.hp + 1);
    return true;
  }

  function charge(state, amount) {
    if (state.powerTime > 0) return;
    state.energy = Math.min(100, state.energy + amount * (state.chargeMultiplier ?? 1));
  }

  function collect(state, player) {
    const picked = [];
    for (let i = state.drops.length - 1; i >= 0; i--) {
      const drop = state.drops[i];
      if (Math.hypot(player.x + player.width / 2 - drop.x, player.y + player.height / 2 - drop.y) > 56) continue;
      const repair = drop.kind === "repair" && player.hp < player.maxHp;
      if (repair) player.hp = Math.min(player.maxHp, player.hp + 1);
      else if (state.energy < 100 && !state.powerTime) charge(state, 20);
      else continue; // Leave it in the field until there's room.
      state.collected++;
      picked.push(repair ? "repair" : "energy");
      state.drops.splice(i, 1);
    }
    return picked;
  }

  function dash(state, dx, dy) {
    const length = Math.hypot(dx, dy);
    if (state.cooldown > 0 || !Number.isFinite(length) || !length) return false;
    state.dx = dx / length;
    state.dy = dy / length;
    state.dashTime = tuning.dashDuration;
    state.cooldown = tuning.dashCooldown;
    return true;
  }

  function tick(state, dt, bossActive = false) {
    const step = Math.min(dt, state.dashTime);
    const wasCooling = state.cooldown > 0;
    state.elapsed += dt;
    if (bossActive) charge(state, dt * 3);
    const before = state.powerTime;
    state.powerTime = Math.max(0, before - dt);
    for (let i = state.drops.length - 1; i >= 0; i--) {
      if ((state.drops[i].life -= dt) <= 0) state.drops.splice(i, 1);
    }
    state.dashTime -= step;
    state.cooldown = Math.max(0, state.cooldown - dt);
    state.recovery = Math.max(0, state.recovery - dt);
    state.chainTime = Math.max(0, state.chainTime - dt);
    if (!state.chainTime) state.chain = 0;
    return { step, distance: tuning.dashDistance * step / tuning.dashDuration,
      echo: state.shipId === "nova" && before > 0.35 && state.powerTime <= 0.35,
      ready: wasCooling && !state.cooldown };
  }

  function recordKill(state, enemy, weaponId) {
    state.kills++;
    // Starburst kills still chain and award XP, but can't fund the next burst.
    const weaponKill = weaponId !== "nova" && weaponId !== "field-kit";
    if (weaponKill) {
      state.weaponKills++;
      charge(state, 3);
    }
    if (weaponKill && state.weaponKills % 5 === 0 && enemy) {
      if (state.drops.length === 12) state.drops.shift();
      state.drops.push({ kind: state.weaponKills % 15 === 0 ? "repair" : "energy",
        x: enemy.x + enemy.width / 2, y: enemy.y + enemy.height / 2, life: 10 });
    }
    state.chainTime = tuning.chainWindow;
    state.chain++;
    state.bestChain = Math.max(state.bestChain, state.chain);
    if (state.shield || state.chain % tuning.killsPerShield) return false;
    state.shield = true;
    return true;
  }

  // A dash and the post-hit window take priority over the single stored charge.
  function hit(state) {
    if (state.dashTime > 0 || state.recovery > 0 ||
        (state.shipId === "aegis" && state.powerTime > 0)) return "evade";
    state.recovery = tuning.recovery;
    if (state.shield) {
      state.shield = false;
      return "block";
    }
    state.chain = state.chainTime = 0;
    charge(state, 10);
    return "damage";
  }

  global.Pilot = Object.freeze({ tuning, ships, create, activate, collect, dash, tick, recordKill, hit });
})(globalThis);
