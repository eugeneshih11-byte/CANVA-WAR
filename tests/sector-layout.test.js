"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Battlefields = require("../battlefields.js");
const SectorLayout = require("../sector-layout.js");

const source = {
  id: "custom-campaign-field",
  viewport: { width: 800, height: 600 },
  bounds: { width: 1600, height: 1200 },
  playerSpawnRatio: { x: 0.5, y: 0.5 }
};

const actors = [
  { id: "player", width: 40, height: 40 },
  { id: "small", width: 24, height: 24 },
  { id: "wide", width: 76, height: 44 },
  { id: "tall", width: 52, height: 84 },
  { id: "large", width: 100, height: 100 },
  { id: "clearance", width: 120, height: 120 }
];

function runtimeFor(definition) {
  return {
    id: definition.id,
    definition,
    sourceDefinition: source,
    navigationCache: new Map()
  };
}

function geometry(definition) {
  return definition.obstacles
    .map(({ x, y, width, height }) => [x, y, width, height].join(","))
    .sort()
    .join("|");
}

function assertFrozen(value) {
  if (!value || typeof value !== "object") return;
  assert.ok(Object.isFrozen(value));
  for (const child of Object.values(value)) assertFrozen(child);
}

function separation(a, b) {
  return {
    x: Math.max(a.x - b.x - b.width, b.x - a.x - a.width, 0),
    y: Math.max(a.y - b.y - b.height, b.y - a.y - a.height, 0)
  };
}

function docked(a, b) {
  const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return (overlapX === 0 && overlapY > 0) || (overlapY === 0 && overlapX > 0);
}

function connectedGroups(obstacles) {
  const remaining = new Set(obstacles);
  const groups = [];
  while (remaining.size) {
    const first = remaining.values().next().value;
    const group = [first];
    remaining.delete(first);
    for (const current of group) {
      for (const candidate of remaining) {
        if (!docked(current, candidate)) continue;
        remaining.delete(candidate);
        group.push(candidate);
      }
    }
    groups.push(group);
  }
  return groups;
}

test("sector API produces frozen custom definitions without mutating source", () => {
  const definition = SectorLayout.create(1, 42, source, actors);
  assert.equal(globalThis.SectorLayout, SectorLayout);
  assert.deepEqual(Object.keys(definition).sort(), [
    "bounds", "id", "obstacles", "playerSpawn", "playerSpawnRatio", "viewport"
  ]);
  assert.equal(definition.id, source.id);
  assert.deepEqual(definition.viewport, source.viewport);
  assert.deepEqual(definition.bounds, source.bounds);
  assert.deepEqual(definition.playerSpawnRatio, source.playerSpawnRatio);
  assert.deepEqual(definition.playerSpawn, { x: 780, y: 580 });
  assertFrozen(definition);
  assert.equal(Object.isFrozen(source.bounds), false);
  assert.equal(Object.isFrozen(source.viewport), false);
  assert.equal(Object.isFrozen(source.playerSpawnRatio), false);
  assert.throws(() => { definition.obstacles[0].x = 0; }, TypeError);
});

test("stage selection and geometry are deterministic and independent of actor order", () => {
  const layouts = new Set();
  for (let stage = 1; stage <= 6; stage++) {
    const original = SectorLayout.create(stage, "campaign-seed", source, actors);
    layouts.add(geometry(original));
    assert.deepEqual(
      SectorLayout.create(`stage-${stage}`, "campaign-seed", source, [...actors].reverse()),
      original
    );
    assert.deepEqual(
      SectorLayout.create({ id: `stage-${stage}` }, "campaign-seed", source, []),
      original
    );
    const quarters = new Set();
    for (let seed = 0; seed < 4; seed++) {
      quarters.add(geometry(SectorLayout.create(stage, seed, source, actors)));
    }
    assert.equal(quarters.size, 4, `stage ${stage} mirror variants`);
  }
  assert.equal(layouts.size, 6);
});

test("all campaign layouts retain compound cover, clearance and safe spawn", () => {
  const court = { x: 610, y: 410, width: 380, height: 380 };
  for (let stage = 1; stage <= 6; stage++) {
    for (let seed = 0; seed < 32; seed++) {
      const definition = SectorLayout.create(stage, seed, source, actors);
      const obstacles = definition.obstacles;
      const label = `stage ${stage}, seed ${seed}`;
      assert.ok(obstacles.length >= 10 && obstacles.length <= 16, label);
      assert.equal(new Set(obstacles.map(item => item.id)).size, obstacles.length);
      for (const [i, obstacle] of obstacles.entries()) {
        assert.equal(typeof obstacle.id, "string");
        assert.equal(obstacle.solid, true);
        assert.equal(obstacle.blocksProjectiles, true);
        assert.ok(Battlefields.isInsideBounds(obstacle, definition), label);
        assert.equal(Battlefields.overlaps(obstacle, court), false, label);
        for (const size of [obstacle.width, obstacle.height]) {
          assert.ok(size >= 40 && size <= 240, label);
        }
        for (const value of [obstacle.x, obstacle.y, obstacle.width, obstacle.height]) {
          assert.equal(value % Battlefields.GRID_CELL_SIZE, 0, label);
        }
        for (const other of obstacles.slice(i + 1)) {
          assert.equal(Battlefields.overlaps(obstacle, other), false, label);
        }
      }

      const groups = connectedGroups(obstacles);
      assert.ok(groups.filter(group => group.length >= 2).length >= 4, label);
      for (const [i, group] of groups.entries()) {
        for (const other of groups.slice(i + 1)) {
          for (const first of group) {
            for (const second of other) {
              const gap = separation(first, second);
              assert.ok(Math.hypot(gap.x, gap.y) >= 140,
                `${label}, ${first.id} and ${second.id}`);
            }
          }
        }
      }

      const density = Battlefields.analyzeLocalDensity(runtimeFor(definition), actors);
      assert.ok(density.worldOpenAreaRatio >= 0.85, label);
      assert.equal(density.emptySampleCount, 0, label);
    }
  }
});

test("production validation accepts campaign routes for mixed actor footprints", () => {
  for (let stage = 1; stage <= 6; stage++) {
    const visited = new Set();
    for (let seed = 0; seed < 64; seed++) {
      const definition = SectorLayout.create(stage, seed, source, actors);
      const key = geometry(definition);
      if (visited.has(key)) continue;
      visited.add(key);
      const runtime = runtimeFor(definition);
      const result = Battlefields.validateGeneratedBattlefield(runtime, actors);
      assert.equal(result.valid, true,
        `stage ${stage}, seed ${seed}: ${result.errors.join(", ")}`);
    }
    assert.ok(visited.size >= 4);
  }
});

test("pads are reachable and occupied warp exits never consume the gate", () => {
  for (let stage = 1; stage <= 100; stage++) {
    const definition = SectorLayout.create(stage, stage * 19, source, actors);
    const pads = SectorLayout.pads(stage, stage * 19, definition, Battlefields);
    assert.equal(pads.length, 4);
    const [start, end] = pads.filter(pad => pad.kind === "gate");
    const player = { x: start.x - 20, y: start.y - 20, width: 40, height: 40 };
    const blocked = { ...player, x: end.x - 20, y: end.y - 20, hp: 1 };
    const step = (dash, enemies) => SectorLayout.traverse(pads, 0.05, player, dash, definition, Battlefields, enemies);
    assert.equal(step(false, []), null);
    assert.equal(step(true, [blocked]), null);
    assert.equal(start.cooldown, 0);
    assert.equal(step(true, []), "gate");
    assert.equal(player.x, end.x - 20);
    assert.equal(player.y, end.y - 20);
    assert.equal(step(true, []), null);
    const cyan = pads.find(pad => pad.kind === "boost");
    Object.assign(player, { x: cyan.x - 20, y: cyan.y - 20 });
    assert.equal(step(false, []), "boost");
    assert.equal(step(false, []), null);
  }
});

test("cover blocks movement and projectiles in every arena", () => {
  for (let stage = 1; stage <= 6; stage++) {
    const definition = SectorLayout.create(stage, 7, source, actors);
    const runtime = runtimeFor(definition);
    assert.deepEqual(Battlefields.blockingProjectileObstacles(runtime), definition.obstacles);
    const leftmost = definition.obstacles.reduce((a, b) => a.x <= b.x ? a : b);
    const body = { x: leftmost.x - 60, y: leftmost.y, width: 40, height: 40 };
    assert.ok(Battlefields.isStaticPositionValid(body, runtime));
    const movement = Battlefields.traceMovement(body, 80, 0, runtime);
    assert.equal(movement.collided, true);
    assert.equal(movement.collision.id, leftmost.id);
    assert.equal(movement.x + body.width, leftmost.x);
  }
});
