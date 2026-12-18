const test = require("node:test");
const assert = require("node:assert/strict");
const Boss = require("../campaign-boss.js");
const Battlefields = require("../battlefields.js");

function fight(stage, obstacles = []) {
  const state = Boss.create(stage);
  const field = { bounds: { width: 1600, height: 1200 }, obstacles };
  const hits = [], sounds = [];
  const player = { x: 950, y: 580, width: 40, height: 40, hp: 5 };
  const boss = { x: 600, y: 550, width: 100, height: 100, hp: 300, maxHp: 300 };
  const viewport = { x: 400, y: 300, width: 800, height: 600 };
  const context = { boss, player, viewport, damage: amount => hits.push(amount), play: cue => sounds.push(cue),
    canStep: (dx, dy) => !Battlefields.traceMovement(player, dx, dy, field).collided,
    moveProjectile(p, dx, dy) {
      const motion = Battlefields.traceMovement(p, dx, dy, field);
      p.x = motion.x;
      p.y = motion.y;
      return { blocked: motion.reachedBoundary || !!motion.collision?.blocksProjectiles };
    } };
  function tick(frames = 1) {
    for (let i = 0; i < frames; i++) Boss.update(state, .05, context);
  }
  function until(predicate) {
    for (let i = 0; i < 180 && !predicate(); i++) tick();
    assert.ok(predicate(), `Stage ${stage} did not reach the expected attack state`);
  }
  return { state, context, hits, sounds, tick, until, boss, player, viewport };
}

test("the opening fan telegraphs its locked aim, and a walking sidestep clears the volley", () => {
  const idle = fight(1), dodge = fight(1);
  for (const run of [idle, dodge]) {
    run.tick(80);
    assert.equal(run.state.pattern, null);
    run.until(() => run.state.pattern !== null);
    assert.equal(run.state.pattern.kind, "fan");
    assert.equal(run.state.projectiles.length, 0);
    assert.equal(run.hits.length, 0);
    assert.equal(run.state.pattern.angles.length, 3);
  }
  for (let i = 0; i < 8; i++) {
    dodge.player.y += 12;
    dodge.tick();
    idle.tick();
  }
  assert.equal(dodge.state.pattern.remaining, idle.state.pattern.remaining);
  assert.deepEqual(dodge.state.pattern.angles, idle.state.pattern.angles);
  assert.equal(dodge.state.projectiles.length, 0);
  idle.tick(85);
  dodge.tick(85);
  assert.deepEqual(idle.hits, [1]);
  assert.deepEqual(dodge.hits, []);
});

test("cover blocks aimed bullets and a boxed-in player never receives a forced ground strike", () => {
  const wall = { x: 786, y: 350, width: 18, height: 500, solid: true, blocksProjectiles: true };
  const covered = fight(1, [wall]);
  covered.until(() => covered.state.projectiles.length > 0);
  covered.tick(50);
  assert.equal(covered.state.projectiles.length, 0);
  assert.deepEqual(covered.hits, []);
  const trapped = fight(8, [
    { x: 934, y: 560, width: 12, height: 80, solid: true },
    { x: 994, y: 560, width: 12, height: 80, solid: true },
    { x: 930, y: 564, width: 80, height: 12, solid: true },
    { x: 930, y: 624, width: 80, height: 12, solid: true }
  ]);
  trapped.tick(350);
  assert.equal(trapped.state.cycle, 0);
  assert.deepEqual(trapped.hits, []);
  assert.deepEqual(trapped.sounds, []);
});

test("an overlapping cross hits once at activation and cannot tick inside the impact flash", () => {
  const run = fight(8);
  run.until(() => !!run.state.pattern);
  assert.equal(run.state.pattern.kind, "cross");
  assert.deepEqual(run.hits, []);
  run.until(() => run.state.pattern?.fired);
  assert.deepEqual(run.hits, [1]);
  run.tick(15);
  assert.deepEqual(run.hits, [1]);
  assert.equal(run.state.pattern, null);
});

test("offscreen emitters, base charge and long frames cannot deliver surprise attacks", () => {
  const run = fight(4);
  run.boss.x = 50;
  run.tick(200);
  assert.equal(run.state.pattern, null);
  run.boss.x = 600;
  run.context.busy = true;
  run.tick(50);
  assert.equal(run.state.pattern, null);
  run.context.busy = false;
  run.tick();
  Boss.update(run.state, 60, run.context);
  assert.ok(run.state.pattern.remaining > .8);
  run.context.busy = true;
  run.tick();
  assert.equal(run.state.pattern, null);
  assert.deepEqual(run.hits, []);
  run.context.busy = false;
  run.until(() => !!run.state.pattern);
  run.viewport.x = 670;
  run.tick(40);
  assert.equal(run.state.pattern, null);
  assert.deepEqual(run.hits, []);

  const volley = fight(3);
  volley.until(() => volley.state.projectiles.length > 0);
  volley.viewport.x += 400;
  volley.tick();
  assert.equal(volley.state.projectiles.length, 0);
  volley.viewport.x -= 400;
  volley.tick(30);
  assert.deepEqual(volley.hits, []);
});

test("Eclipse Crown can show all three attacks in a fast fight while keeping full warnings", () => {
  const run = fight(100);
  for (const [hp, kind] of [[300, "fan"], [200, "corona"], [100, "eclipse"]]) {
    run.boss.hp = hp;
    run.tick(17);
    assert.equal(run.state.pattern?.kind, kind);
    assert.ok(run.state.pattern.warning >= .95);
    assert.equal(run.state.pattern.fired, false);
    run.tick(19);
    assert.equal(run.state.pattern?.fired, true);
  }
});

test("Eclipse Crown clears the previous attack at each health gate and unlocks unique patterns", () => {
  const run = fight(100);
  assert.equal(Boss.title(100), "Eclipse Crown");
  run.until(() => run.state.projectiles.length > 0);
  assert.equal(run.state.phase, 1);
  run.boss.hp = 200;
  run.tick();
  assert.equal(run.state.phase, 2);
  assert.deepEqual(run.state.projectiles, []);
  assert.equal(run.state.pattern, null);
  run.until(() => run.state.pattern?.kind === "corona");
  run.boss.hp = 100;
  run.tick();
  assert.equal(run.state.phase, 3);
  assert.equal(run.state.pattern, null);
  run.until(() => run.state.pattern?.kind === "eclipse");
  assert.equal(run.state.pattern.zones.length, 8);
  run.boss.hp = 0;
  run.tick();
  assert.equal(run.state.pattern, null);
  assert.deepEqual(run.hits, []);
});

test("all 100 campaign levels cycle distinct, bounded attacks and replay identically", () => {
  const names = new Set(), kinds = new Set();
  for (let stage = 1; stage <= 100; stage++) {
    const first = fight(stage), replay = fight(stage);
    names.add(Boss.title(stage));
    for (let frame = 0; frame < 480; frame++) {
      first.tick();
      replay.tick();
      const { pattern, projectiles } = first.state;
      assert.ok(projectiles.length <= 14);
      if (pattern) {
        kinds.add(pattern.kind);
        assert.ok(pattern.zones.length <= 8);
        assert.ok(pattern.warning >= .95);
      }
    }
    assert.ok(first.state.cycle >= 3, `stage ${stage} stalled`);
    assert.deepEqual(first.state, replay.state);
    assert.deepEqual(first.hits, replay.hits);
    assert.deepEqual(first.sounds, replay.sounds);
  }
  assert.equal(names.size, 11);
  assert.deepEqual([...kinds].sort(), ["cross", "fan", "mines", "orbit", "rail", "ring", "split"]);
});
