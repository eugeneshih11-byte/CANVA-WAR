// Run-local field pickups and devices. All timers use active combat seconds.
(function (global) {
  "use strict";

  const dropCycle = ["turret", "magnet", "beacon", "haste", "mine", "barrier"];
  const pickupNames = {
    turret: "Turret", magnet: "Magnet", beacon: "Beacon",
    haste: "Haste", mine: "Mine", barrier: "Barrier"
  };
  const deviceTuning = {
    turret: { life: 9, radius: 220, cooldown: 0, interval: 0.8, damage: 2, beamLife: 0.12 },
    beacon: { life: 7, radius: 64, cooldown: 1.25, interval: 1.25, heal: 1 },
    mine: { life: 18, radius: 80, cooldown: 0.35, triggerRadius: 42, damage: 8 }
  };
  const killsPerDrop = 7;
  const dropLife = 14;
  const pickupRadius = 56;
  const maxDrops = 12;
  const maxDevices = 3;
  const hasteDuration = 6;

  function create() {
    return {
      drops: [],
      devices: [],
      pendingBlast: [],
      slot: null,
      hasteTime: 0,
      killsUntilDrop: killsPerDrop,
      nextDrop: 0
    };
  }

  function center(entity) {
    return {
      x: entity.x + (entity.width ?? 0) / 2,
      y: entity.y + (entity.height ?? 0) / 2
    };
  }

  function distance(from, to) {
    return Math.hypot(from.x - to.x, from.y - to.y);
  }

  function kill(state, enemy) {
    if (--state.killsUntilDrop > 0) return;
    state.killsUntilDrop = killsPerDrop;
    const kind = dropCycle[state.nextDrop];
    state.nextDrop = (state.nextDrop + 1) % dropCycle.length;
    if (state.drops.length >= maxDrops) state.drops.shift();
    state.drops.push({ ...center(enemy), kind, life: dropLife });
  }

  function place(state, player) {
    if (state.slot === null || !(player?.hp > 0)) return false;
    const kind = state.slot;
    const { life, radius, cooldown } = deviceTuning[kind];
    if (state.devices.length >= maxDevices) state.devices.shift();
    state.devices.push({ ...center(player), kind, life, radius, cooldown });
    state.slot = null;
    return true;
  }

  function multiplier(state) {
    return state.hasteTime > 0 ? 1.25 : 1;
  }

  function clearDrops(state) {
    state.drops.length = 0;
  }

  function clearArena(state) {
    clearDrops(state);
    state.devices.length = 0;
    state.pendingBlast.length = 0;
    state.hasteTime = 0;
  }

  function age(items, dt) {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      item.life -= dt;
      if (item.life <= 0) items.splice(i, 1);
    }
  }

  function collect(state, playerCenter, world) {
    for (let i = 0; i < state.drops.length;) {
      const drop = state.drops[i];
      const carried = Object.hasOwn(deviceTuning, drop.kind);
      if (distance(playerCenter, drop) > pickupRadius || (carried && state.slot !== null)) {
        i++;
        continue;
      }

      if (carried) {
        state.slot = drop.kind;
      } else if (drop.kind === "haste") {
        state.hasteTime = hasteDuration;
      } else if (drop.kind === "magnet") {
        for (const pilotDrop of world.pilot.drops) {
          pilotDrop.x = playerCenter.x;
          pilotDrop.y = playerCenter.y;
        }
      } else if (drop.kind === "barrier") {
        world.pilot.shield = true;
      }

      state.drops.splice(i, 1);
      world.announce(pickupNames[drop.kind]);
    }
  }

  function nearestVisible(device, targets, radius, world) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const target of targets) {
      if (!(target.hp > 0)) continue;
      const endpoint = center(target);
      const range = distance(device, endpoint);
      if (range > radius || range >= nearestDistance || !world.clearLine(device, endpoint)) continue;
      nearest = { target, endpoint };
      nearestDistance = range;
    }
    return nearest;
  }

  function fireTurret(device, targets, world) {
    const aim = nearestVisible(device, targets, device.radius, world);
    if (!aim) return false;
    const tuning = deviceTuning.turret;
    device.cooldown = tuning.interval;
    device.beam = { ...aim.endpoint, life: tuning.beamLife };
    return world.hit(aim.target, tuning.damage, "field-kit");
  }

  function healAtBeacon(device, player, playerCenter) {
    if (player.hp >= player.maxHp || distance(device, playerCenter) > device.radius) return;
    const tuning = deviceTuning.beacon;
    player.hp = Math.min(player.maxHp, player.hp + tuning.heal);
    device.cooldown = tuning.interval;
  }

  function finishBlast(state, targets, world) {
    while (state.pendingBlast.length) {
      const target = state.pendingBlast.shift();
      if (target.hp <= 0 || !targets.includes(target)) continue;
      if (world.hit(target, deviceTuning.mine.damage, "field-kit")) return true;
    }
    return false;
  }

  function update(state, dt, world) {
    state.hasteTime = Math.max(0, state.hasteTime - dt);
    age(state.drops, dt);
    age(state.devices, dt);
    for (const device of state.devices) {
      device.cooldown = Math.max(0, device.cooldown - dt);
      if (device.beam) {
        device.beam.life -= dt;
        if (device.beam.life <= 0) delete device.beam;
      }
    }

    const { player, enemies, boss } = world;
    if (!(player.hp > 0)) return false;
    const playerCenter = center(player);
    collect(state, playerCenter, world);
    if (!state.devices.length && !state.pendingBlast.length) return false;

    // Snapshot membership because a hit can remove or replace enemies.
    const targets = enemies.slice();
    if (boss && !targets.includes(boss)) targets.push(boss);
    if (finishBlast(state, targets, world)) return true;

    for (let i = 0; i < state.devices.length;) {
      const device = state.devices[i];
      if (device.cooldown === 0) {
        if (device.kind === "turret" && fireTurret(device, targets, world)) return true;
        if (device.kind === "beacon") healAtBeacon(device, player, playerCenter);
        if (device.kind === "mine" &&
            nearestVisible(device, targets, deviceTuning.mine.triggerRadius, world)) {
          // Consume before damage so an interrupted blast cannot replay.
          state.devices.splice(i, 1);
          state.pendingBlast = targets.filter(target => {
            const endpoint = center(target);
            return target.hp > 0 && distance(device, endpoint) <= device.radius && world.clearLine(device, endpoint);
          });
          world.blast?.(device);
          if (finishBlast(state, targets, world)) return true;
          continue;
        }
      }
      i++;
    }
    return false;
  }

  const fieldKit = Object.freeze({ create, kill, place, update, multiplier, clearDrops, clearArena });
  if (typeof module === "object" && module.exports) module.exports = fieldKit;
  else global.FieldKit = fieldKit;
})(globalThis);
