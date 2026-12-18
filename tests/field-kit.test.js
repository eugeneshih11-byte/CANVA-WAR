"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const FieldKit = require("../field-kit.js");

function makeWorld() {
  const hits = [];
  const announcements = [];
  return {
    player: { x: 0, y: 0, width: 20, height: 20, hp: 5, maxHp: 5 },
    pilot: { drops: [], shield: false },
    enemies: [],
    boss: null,
    hits,
    announcements,
    hit(target, damage, source) {
      hits.push({ target, damage, source });
      target.hp -= damage;
      return false;
    },
    clearLine() { return true; },
    announce(name) { announcements.push(name); }
  };
}

function drop(state, kind, x = 10, y = 10, life = 14) {
  state.drops.push({ x, y, kind, life });
}

function deploy(state, world, kind) {
  drop(state, kind);
  FieldKit.update(state, 0, world);
  assert.equal(FieldKit.place(state, world.player), true);
  return state.devices.at(-1);
}

test("credited kills drop the fixed seven-kill rotation without consuming RNG", () => {
  const originalRandom = Math.random;
  Math.random = () => { throw new Error("FieldKit consumed RNG"); };
  try {
    const state = FieldKit.create();
    const world = makeWorld();
    const enemy = { x: 200, y: 100, width: 30, height: 10, hp: 0 };

    for (const kind of ["turret", "magnet", "beacon", "haste", "mine", "barrier", "turret"]) {
      const before = state.drops.length;
      for (let i = 0; i < 6; i++) FieldKit.kill(state, enemy);
      assert.equal(state.drops.length, before);
      FieldKit.kill(state, enemy);
      assert.deepEqual(state.drops.at(-1), { x: 215, y: 105, kind, life: 14 });
      FieldKit.update(state, 0.1, world);
    }

    const turret = deploy(state, world, "turret");
    world.enemies.push({ x: 80, y: 0, width: 20, height: 20, hp: 10 });
    assert.equal(FieldKit.update(state, 0.1, world), false);
    assert.equal(turret.beam.x, 90);
    assert.equal(world.hits.length, 1);
  } finally {
    Math.random = originalRandom;
  }
});

test("a full slot leaves the device pickup until a live player places the carried device", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  drop(state, "turret");
  drop(state, "beacon");
  drop(state, "barrier");
  FieldKit.update(state, 0, world);
  assert.equal(state.slot, "turret");
  assert.deepEqual(state.drops.map(({ kind }) => kind), ["beacon"]);
  assert.equal(world.pilot.shield, true);
  assert.deepEqual(world.announcements, ["Turret", "Barrier"]);

  world.player.hp = 0;
  assert.equal(FieldKit.place(state, world.player), false);
  assert.equal(state.slot, "turret");
  assert.equal(state.devices.length, 0);
  world.player.hp = 1;
  assert.equal(FieldKit.place(state, world.player), true);
  assert.equal(FieldKit.place(state, world.player), false);
  assert.deepEqual(
    state.devices.map(({ x, y, kind }) => ({ x, y, kind })),
    [{ x: 10, y: 10, kind: "turret" }]
  );

  FieldKit.update(state, 0, world);
  assert.equal(state.slot, "beacon");
  assert.equal(state.drops.length, 0);
});

test("drop and device caps discard the oldest entries", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  for (let i = 1; i <= 13 * 7; i++) FieldKit.kill(state, { x: i, y: 100 });
  assert.equal(state.drops.length, 12);
  assert.equal(state.drops[0].x, 14);
  assert.equal(state.drops.at(-1).x, 91);
  FieldKit.clearDrops(state);

  const first = deploy(state, world, "turret");
  const second = deploy(state, world, "beacon");
  const third = deploy(state, world, "mine");
  const fourth = deploy(state, world, "turret");
  assert.equal(state.devices.length, 3);
  assert.equal(state.devices.includes(first), false);
  assert.equal(state.devices[0], second);
  assert.equal(state.devices[1], third);
  assert.equal(state.devices[2], fourth);
});

test("haste refreshes, magnet moves only existing pilot pickups, and drops expire", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  const pilotDrop = { x: 400, y: 300, kind: "repair", life: 8 };
  world.pilot.drops.push(pilotDrop);
  drop(state, "magnet");
  drop(state, "haste");
  drop(state, "turret", 200, 200, 1);
  drop(state, "barrier", 10, 10, 0.5);

  assert.equal(FieldKit.multiplier(state), 1);
  FieldKit.update(state, 0.5, world);
  assert.deepEqual(pilotDrop, { x: 10, y: 10, kind: "repair", life: 8 });
  assert.equal(world.pilot.shield, false);
  assert.deepEqual(state.drops, [{ x: 200, y: 200, kind: "turret", life: 0.5 }]);
  assert.equal(FieldKit.multiplier(state), 1.25);

  FieldKit.update(state, 5, world);
  assert.equal(state.drops.length, 0);
  drop(state, "haste");
  FieldKit.update(state, 0, world);
  assert.equal(FieldKit.multiplier(state), 1.25);
  FieldKit.update(state, 5, world);
  assert.equal(FieldKit.multiplier(state), 1.25);
  FieldKit.update(state, 1, world);
  assert.equal(FieldKit.multiplier(state), 1);
});

test("boss intermission clears pickups only and stage transition retains the slot and kill progress", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  const turret = deploy(state, world, "turret");
  drop(state, "mine");
  drop(state, "haste");
  FieldKit.update(state, 0, world);

  const enemy = { x: 300, y: 200 };
  for (let i = 0; i < 8; i++) FieldKit.kill(state, enemy);
  assert.equal(state.drops[0].kind, "turret");
  FieldKit.clearDrops(state);
  assert.equal(state.drops.length, 0);
  assert.equal(state.devices[0], turret);
  assert.equal(state.slot, "mine");
  assert.equal(FieldKit.multiplier(state), 1.25);

  drop(state, "beacon");
  FieldKit.clearArena(state);
  assert.equal(state.drops.length, 0);
  assert.equal(state.devices.length, 0);
  assert.equal(state.slot, "mine");
  assert.equal(FieldKit.multiplier(state), 1);
  for (let i = 0; i < 5; i++) FieldKit.kill(state, enemy);
  assert.equal(state.drops.length, 0);
  FieldKit.kill(state, enemy);
  assert.equal(state.drops[0].kind, "magnet");
});

test("turret checks range and LOS, targets boss centers, and respects beam and shot timers", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  const turret = deploy(state, world, "turret");
  const blocked = { x: 28, y: 0, width: 4, height: 20, hp: 20 };
  const far = { x: 500, y: 0, width: 20, height: 20, hp: 20 };
  const dead = { x: 0, y: 0, width: 10, height: 10, hp: 0 };
  const boss = { x: 60, y: 0, width: 40, height: 20, hp: 30 };
  world.enemies.push(blocked, far, dead);
  world.boss = boss;
  const checked = [];
  world.clearLine = (from, to) => {
    assert.equal(from, turret);
    checked.push(to.x);
    return to.x !== 30;
  };

  FieldKit.update(state, 0, world);
  assert.deepEqual(checked, [30, 80]);
  assert.deepEqual(world.hits, [{ target: boss, damage: 2, source: "field-kit" }]);
  assert.deepEqual(turret.beam, { x: 80, y: 10, life: 0.12 });
  FieldKit.update(state, 0.2, world);
  assert.equal(turret.beam, undefined);
  assert.equal(world.hits.length, 1);
  FieldKit.update(state, 0.7, world);
  assert.equal(world.hits.length, 2);
  FieldKit.update(state, 9, world);
  assert.equal(state.devices.length, 0);
  assert.equal(world.hits.length, 2);
});

test("beacon pulses only while the player is in range and clamps healing", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  deploy(state, world, "beacon");
  world.player.hp = 2;
  world.player.x = 200;
  FieldKit.update(state, 1.25, world);
  assert.equal(world.player.hp, 2);

  world.player.x = 0;
  FieldKit.update(state, 0, world);
  assert.equal(world.player.hp, 3);
  FieldKit.update(state, 0.5, world);
  assert.equal(world.player.hp, 3);
  FieldKit.update(state, 0.75, world);
  assert.equal(world.player.hp, 4);

  world.player.hp = 4.5;
  FieldKit.update(state, 1.25, world);
  assert.equal(world.player.hp, 5);
  FieldKit.update(state, 7, world);
  assert.equal(state.devices.length, 0);
});

test("mine arms, triggers on the boss, and damages visible targets in the blast once", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  const mine = deploy(state, world, "mine");
  const near = { x: 75, y: 10, hp: 20 };
  const blocked = { x: 25, y: 10, hp: 20 };
  const far = { x: 100, y: 10, hp: 20 };
  world.enemies.push(near, blocked, far);
  world.clearLine = (_from, to) => to.x !== 25;

  FieldKit.update(state, 0.2, world);
  world.boss = { x: 40, y: 10, hp: 20 };
  FieldKit.update(state, 0.1, world);
  assert.equal(state.devices[0], mine);
  assert.equal(world.hits.length, 0);

  world.boss.x = 55;
  FieldKit.update(state, 0.1, world);
  assert.equal(state.devices[0], mine);
  assert.equal(world.hits.length, 0);

  world.boss.x = 40;
  world.enemies.push(world.boss);
  FieldKit.update(state, 0, world);
  assert.equal(state.devices.length, 0);
  assert.deepEqual(world.hits.map(({ target }) => target), [near, world.boss]);
  assert.deepEqual([near.hp, world.boss.hp, blocked.hp, far.hp], [12, 12, 20, 20]);
  FieldKit.update(state, 0.5, world);
  assert.equal(world.hits.length, 2);
});

test("a turret hit interrupts before any later device acts", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  const turret = deploy(state, world, "turret");
  const second = deploy(state, world, "turret");
  world.enemies.push({ x: 30, y: 10, hp: 10 });
  let hits = 0;
  world.hit = () => { hits++; return true; };

  assert.equal(FieldKit.update(state, 0, world), true);
  assert.equal(hits, 1);
  assert.ok(turret.beam);
  assert.equal(second.beam, undefined);
  assert.equal(FieldKit.update(state, 0, world), true);
  assert.equal(hits, 2);
  assert.ok(second.beam);
});

test("an interrupted mine blast resumes its captured targets without hitting a new spawn", () => {
  const state = FieldKit.create();
  const world = makeWorld();
  deploy(state, world, "mine");
  const first = { x: 30, y: 10, hp: 10 };
  const second = { x: 40, y: 10, hp: 10 };
  world.enemies.push(first, second);
  const hits = [];
  world.hit = (target) => {
    assert.equal(state.devices.length, 0);
    hits.push(target);
    return true;
  };

  assert.equal(FieldKit.update(state, 0.4, world), true);
  assert.deepEqual(hits, [first]);
  world.enemies.push({ x: 40, y: 10, hp: 10 });
  assert.equal(FieldKit.update(state, 1, world), true);
  assert.equal(FieldKit.update(state, 1, world), false);
  assert.deepEqual(hits, [first, second]);
});
