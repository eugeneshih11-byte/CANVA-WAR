const test = require("node:test");
const assert = require("node:assert/strict");
const Weapons = require("../weapons.js");
const Projectiles = require("../campaign-projectiles.js");

function close(actual, expected, epsilon = 1e-7) {
  assert.ok(Math.abs(actual - expected) < epsilon, actual + " expected " + expected);
}

function target(x, y = 180, width = 10, height = 40) {
  return { x, y, width, height, hp: 100 };
}

// Isolate ballistics. The integration tests in game.test.js cover live damage,
// Focusing Core, equipment activation, telemetry, relay and cleanup boundaries.
function launch(id, { effects, targets = [], obstacles = [], angle = 0, origin = { x: 100, y: 200 } } = {}) {
  const base = Weapons.DEFINITIONS[id];
  const weapon = { ...base, campaignEffects: { ...base.campaignEffects, ...effects } };
  const shots = [], hits = [], flashes = [], penetrations = [];
  const world = {
    targets, obstacles, bounds: { width: 1600, height: 1200 },
    spawn(shot) { shots.push(shot); },
    remove(shot) {
      const index = shots.indexOf(shot);
      assert.ok(index >= 0, "each projectile is removed once");
      shots.splice(index, 1);
    },
    flash(x, y, radius) { flashes.push({ x, y, radius }); },
    pierce(shot) { penetrations.push(shot.distance); },
    hit(body, damage, shot) {
      hits.push({ body, damage, distance: shot.distance, part: shot.campaignPart });
      body.hp -= damage;
      return false;
    }
  };
  Projectiles.fire(weapon, angle, 1, (direction, stats, attackId, metadata, offset) => {
    const width = stats.bulletSize;
    shots.push({ x: origin.x + offset.x - width / 2, y: origin.y + offset.y - width / 2,
      width, height: width, weaponId: stats.id, attackId, damage: stats.damage, speed: stats.bulletSpeed,
      directionX: direction.x, directionY: direction.y, hitTargets: new Set(), pierceRemaining: stats.pierce,
      remainingRange: stats.maxRange, ...metadata });
  });
  return { shots, hits, flashes, penetrations, world, weapon, step(seconds) {
    for (const shot of shots.slice().reverse()) {
      if (Projectiles.advance(shot, seconds, world)) break;
    }
  } };
}

test("Twin lanes rotate with aim, snapshot effects, and amplify only the second same-target hit", () => {
  const same = launch("twin", { angle: Math.PI / 2, targets: [target(80, 250, 40)],
    effects: { pairedHitMultiplier: 1.35 } });
  same.weapon.campaignEffects.pairedHitMultiplier = 99;
  assert.deepEqual(same.shots.map(s => s.x + 4), [112, 88]);
  same.step(.5);
  assert.deepEqual(same.hits.map(h => h.damage), [1.1, 1.1 * 1.35]);
  const split = launch("twin", { effects: { pairedHitMultiplier: 1.35 },
    targets: [target(150, 183, 10, 10), target(150, 207, 10, 10)] });
  split.step(.5);
  assert.deepEqual(split.hits.map(h => h.damage), [1.1, 1.1]);
});

test("Needle charges at each first contact, traverses in distance order and spends bonus pierce only when charged", () => {
  const targets = [target(170), target(443), target(480), target(525), target(550)];
  const sim = launch("needle", { targets: [...targets].reverse(), effects: { chargedBonusPierce: 2 } });
  sim.step(.08);
  sim.step(.62);
  close(sim.hits[0].damage, 2.1 * (1 + .7 * 67 / 340));
  assert.deepEqual(sim.hits.map(h => h.body), targets.slice(0, 4));
  assert.deepEqual(sim.hits.slice(1).map(h => h.damage), Array(3).fill(2.1 * 1.7));
  assert.equal(sim.penetrations.length, 3);
  assert.equal(sim.shots.length, 0);
  const near = launch("needle", { targets: [target(110), target(130), target(450)],
    effects: { chargedBonusPierce: 2 } });
  near.step(1);
  assert.equal(near.hits.length, 2);
});

test("Flak carrier and both offset rings deliver a single shard hit per target per ring", () => {
  const sim = launch("flak", { targets: [target(180)], effects: {
    secondaryRingDelay: .16, secondaryRingDamageMultiplier: .5, shardCount: 10 } });
  sim.step(75 / 410);
  assert.equal(sim.shots.filter(s => s.campaignPart === "shard").length, 10);
  assert.equal(sim.hits.length, 0);
  sim.step(.16);
  assert.equal(sim.hits.length, 1);
  const secondary = sim.shots.filter(s => s.campaignPart === "shard" && s.damage === Weapons.DEFINITIONS.flak.damage * .5);
  assert.equal(secondary.length, 10);
  close(secondary[0].angle, Math.PI / 10);
  sim.step(.4);
  assert.deepEqual(sim.hits.map(h => [h.part, h.damage]), [["shard", 2.6], ["shard", 1.3]]);
  assert.equal(sim.shots.length, 0);
});

test("Flak opens at exact range or on the open side of cover without tunneling", () => {
  const range = launch("flak");
  range.step(1);
  close(range.flashes[0].x, 310);
  const wall = launch("flak", { obstacles: [target(205, 25, 1, 350)], targets: [target(210)] });
  wall.step(1);
  close(wall.flashes[0].x, 200);
  assert.equal(wall.hits.length, 0);
  assert.equal(wall.shots.length, 0);
});

test("Helix follows each mirrored crest even within a single long frame and uses forward range", () => {
  const effects = { waveAmplitude: 24, crestOffset: 16, crestDamageMultiplier: 1.4 };
  const sim = launch("helix", { effects, targets: [target(135, 220, 3, 4), target(135, 175, 3, 4)] });
  sim.step(145 / 415);
  assert.deepEqual(sim.hits.map(h => h.damage), [1.35 * 1.4, 1.35 * 1.4]);
  const cover = launch("helix", { effects, obstacles: [target(135, 220, 3, 4)] });
  cover.step(359 / 415);
  assert.equal(cover.shots.length, 1);
  close(cover.shots[0].x + 4, 459);
  close(cover.shots[0].remainingRange, 1);
  cover.step(1 / 415);
  assert.equal(cover.shots.length, 0);
});

test("a level-up during a Comet blast defers other targets without adding new ones", () => {
  const a = target(205, 222), b = target(209, 230), c = target(208, 220);
  const sim = launch("comet-cannon", { targets: [a, b] });
  const hit = sim.world.hit;
  sim.world.hit = (...args) => { hit(...args); return true; };
  sim.step(.8);
  assert.deepEqual(sim.hits.map(h => h.body), [a]);
  sim.world.targets.push(c);
  sim.step(.001);
  assert.deepEqual(sim.hits.map(h => h.body), [a, b]);
  assert.equal(sim.flashes.length, 1);
});

test("Comet drops all crossed nodes at exact intervals and delays each independently of the carrier", () => {
  const sim = launch("comet-cannon", { targets: [target(350), target(205, 225), target(310, 225)] });
  sim.step(.8);
  assert.equal(sim.flashes.length, 1);
  close(sim.flashes[0].x, 205);
  const node = sim.shots.find(s => s.campaignPart === "node");
  close(node.x, 310);
  close(node.delayRemaining, .12);
  sim.step(.03);
  assert.equal(sim.shots.length, 1);
  sim.step(.09);
  assert.deepEqual(sim.hits.map(h => h.damage), [1.5, 3, 1.5]);
  assert.equal(sim.shots.length, 0);
});

test("Prism spends range through bank shots and forks once into the open half-plane", () => {
  const sim = launch("prism", { obstacles: [target(204, 0, 1, 400)],
    effects: { ricochetCount: 3, forkAngleDegrees: 24, forkDamageMultiplier: .55 } });
  sim.step(130 / 590);
  const [main, fork] = sim.shots;
  close(main.x + 4, 170);
  close(main.directionX, -1);
  close(main.remainingRange, 540);
  close(main.damage, 3 * .85);
  close(fork.remainingRange, 540);
  close(fork.damage, 3 * .85 * .55);
  assert.ok(fork.directionX < 0 && fork.x < 200);
  sim.step(225 / 590);
  assert.equal(sim.shots.length, 1);
  close(main.damage, 3 * .85 ** 2);
  close(main.directionX, 1);
  close(main.remainingRange, 315);
  sim.step(315 / 590);
  assert.equal(sim.shots.length, 0);
});

test("Prism glancing forks favor the surface normal and never hit through a wall", () => {
  const sim = launch("prism", { obstacles: [target(160, 0, 1, 600)], angle: Math.PI / 3,
    targets: [target(166, 290, 40, 60)], effects: { forkAngleDegrees: 24, forkDamageMultiplier: .55 } });
  sim.step(120 / 590);
  const [main, fork] = sim.shots;
  assert.ok(fork.directionX < main.directionX && main.directionX < 0);
  sim.step(2);
  assert.equal(sim.hits.length, 0);
  assert.equal(sim.shots.length, 0);
});
