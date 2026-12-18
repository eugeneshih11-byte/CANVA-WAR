const test = require("node:test");
const assert = require("node:assert/strict");
const Battlefields = require("../battlefields.js");
require("../encounters.js");
require("../behaviors.js");

const { Encounters, EnemyBehaviors } = globalThis;
const unlocks = {
  lancer: 4, helix: 9, bomber: 16, sentry: 24,
  prowler: 33, mortar: 46, warden: 61, reaper: 81
};

function simulation(type, playerX) {
  const definition = Encounters.ENEMIES[type];
  const stats = definition.stats;
  const enemy = { ...stats, type, x: 350 - stats.width / 2, y: 300 - stats.height / 2, runtimeId: 1 };
  const player = { x: playerX - 10, y: 290, width: 20, height: 20 };
  const hazards = [], damage = [], moves = [];
  let hasLos = true;
  const options = {
    definitions: Encounters.ENEMIES, enemies: [enemy], isActive: item => item.hp > 0,
    player, arena: { width: 1200, height: 900 }, playerVelocity: { x: 0, y: 0 }, hazards,
    hasLineOfSight: () => hasLos,
    moveChase() {},
    moveCharge(entity, x, y, speed, dt) {
      moves.push({ x, y });
      entity.x += x * speed * dt;
      entity.y += y * speed * dt;
    },
    overlaps(a, b) {
      return a.x < b.x + b.width && a.x + a.width > b.x &&
        a.y < b.y + b.height && a.y + a.height > b.y;
    },
    damagePlayer(amount, source) { damage.push({ amount, source }); }
  };
  return {
    enemy, player, hazards, damage, moves, options,
    get config() { return definition.behavior; },
    step(deltaTime) { EnemyBehaviors.updateEnemies({ ...options, deltaTime }); },
    blockSight() { hasLos = false; }
  };
}

test("campaign definitions register unlocks, introductions and bounded living caps", () => {
  const { ENEMIES, COMBAT_VARIETY_V1, STAGES, PROTOTYPE_STAGES } = Encounters;
  assert.deepEqual(Object.fromEntries(Object.entries(ENEMIES)
    .filter(([, definition]) => Number.isInteger(definition.campaignStage))
    .map(([type, definition]) => [type, definition.campaignStage])), unlocks);

  for (const type of Object.keys(unlocks)) {
    const definition = ENEMIES[type];
    const intro = COMBAT_VARIETY_V1.introductions[type];
    assert.ok(intro.role && intro.description && intro.counterplay && intro.preview.shape);
    assert.ok(definition.mechanicSafetyCap >= 2 && definition.mechanicSafetyCap <= 4);
    assert.equal(definition.stats.hp, definition.stats.maxHp);
    assert.equal(typeof EnemyBehaviors.PROFILE_HANDLERS[definition.behavior.profile], "function");
    assert.equal(Object.hasOwn(COMBAT_VARIETY_V1.enemies, type), false);
    for (const stage of [...STAGES, ...PROTOTYPE_STAGES]) {
      assert.equal(stage.enemyPool.includes(type), false);
      assert.equal(stage.continuousEligibility.flat().includes(type), false);
    }
  }
});

test("Lancer locks its aim and can be interrupted by cover during the warning", () => {
  const game = simulation("lancer", 560);
  game.step(game.config.initialCooldown);
  assert.equal(game.enemy.behaviorRuntime.behaviorState, "TELEGRAPH");
  assert.equal(game.hazards.length, 0);
  game.player.y += 50;
  game.step(game.config.telegraphDuration);
  assert.equal(game.hazards.length, 1);
  assert.equal(game.hazards[0].directionY, 0);
  assert.equal(game.hazards[0].sourceEnemyType, "lancer");
  game.player.y -= 50;
  while (game.hazards.length && !game.damage.length) game.step(0.02);
  assert.deepEqual(game.damage, [{ amount: 1, source: "lancer" }]);

  const blocked = simulation("lancer", 560);
  blocked.step(blocked.config.initialCooldown);
  blocked.blockSight();
  blocked.step(blocked.config.telegraphDuration);
  assert.equal(blocked.hazards.length, 0);
  assert.equal(blocked.enemy.behaviorRuntime.attackCooldown, blocked.config.cooldown);
});

test("Helix releases a simultaneous fan while Sentry releases four fixed-lane shots", () => {
  const helix = simulation("helix", 620);
  helix.step(helix.config.initialCooldown);
  helix.step(helix.config.telegraphDuration);
  assert.equal(helix.hazards.length, 5);
  assert.deepEqual(helix.hazards.map(shot => Math.sign(shot.directionY)), [-1, -1, 0, 1, 1]);
  assert.equal(new Set(helix.hazards.map(shot => shot.directionY)).size, 5);

  const sentry = simulation("sentry", 690);
  sentry.step(sentry.config.initialCooldown);
  sentry.step(sentry.config.telegraphDuration);
  assert.equal(sentry.hazards.length, 1);
  sentry.player.y += 80;
  for (let count = 2; count <= 4; count++) {
    sentry.step(sentry.config.shotSpacing);
    assert.equal(sentry.hazards.length, count);
  }
  assert.ok(sentry.hazards.every(shot => shot.directionY === 0));
  assert.equal(sentry.enemy.behaviorRuntime.behaviorState, "CHASE");
});

test("Bomber marks its feet, deals one impact, and gives the player time to leave", () => {
  const game = simulation("bomber", 445);
  game.step(game.config.initialCooldown);
  assert.equal(game.hazards[0].x, 350);
  assert.equal(game.hazards[0].phase, "TELEGRAPH");
  game.step(game.config.telegraphDuration / 2);
  assert.deepEqual(game.damage, []);
  game.step(game.config.telegraphDuration / 2);
  game.step(0.15);
  assert.deepEqual(game.damage, [{ amount: 1, source: "bomber" }]);

  const dodge = simulation("bomber", 445);
  dodge.step(dodge.config.initialCooldown);
  dodge.player.x += 100;
  dodge.step(dodge.config.telegraphDuration);
  assert.deepEqual(dodge.damage, []);
});

test("Prowler flanks during cooldown and caps the lead on a locked strike", () => {
  const game = simulation("prowler", 470);
  game.step(0.2);
  assert.deepEqual(game.moves.map(move => [Math.abs(move.x), move.y]), [[0, 1]]);
  game.options.playerVelocity.x = 500;
  game.step(game.config.initialCooldown - 0.2);
  assert.equal(game.hazards[0].x, 470 + game.config.maxTargetLead);
  assert.equal(game.hazards[0].y, 300);
  game.options.playerVelocity.x = -500;
  // Velocity predicts the mark. The game moves the player before updating enemy behavior.
  game.player.x += game.options.playerVelocity.x * 0.05;
  game.step(0.05);
  assert.equal(game.hazards[0].x, 470 + game.config.maxTargetLead);
  game.step(game.config.telegraphDuration - 0.05);
  assert.deepEqual(game.damage, []);

  // Simply stopping leaves the near edge 45 units from the mark, inside its radius.
  const stopped = simulation("prowler", 470);
  stopped.options.playerVelocity.x = 500;
  stopped.step(stopped.config.initialCooldown);
  stopped.options.playerVelocity.x = 0;
  stopped.step(stopped.config.telegraphDuration);
  assert.deepEqual(stopped.damage, [{ amount: 1, source: "prowler" }]);
});

test("Mortar staggers three world-space impacts and removes pending warnings on defeat", () => {
  const game = simulation("mortar", 730);
  game.step(game.config.initialCooldown);
  assert.deepEqual(game.hazards.map(item => item.x), [730, 614, 498]);
  assert.ok(game.hazards.every(item => item.countsTowardEncounterProgress === false));
  game.step(game.config.telegraphDuration);
  assert.deepEqual(game.hazards.map(item => item.phase), ["ACTIVE", "TELEGRAPH", "TELEGRAPH"]);
  assert.deepEqual(game.damage, [{ amount: 1, source: "mortar" }]);
  game.player.x = 604;
  game.step(game.config.impactDelay);
  assert.deepEqual(game.hazards.map(item => item.phase), ["ACTIVE", "TELEGRAPH"]);
  assert.deepEqual(game.damage, [{ amount: 1, source: "mortar" }, { amount: 1, source: "mortar" }]);
  EnemyBehaviors.recordEnemyDefeat(game.enemy, game.hazards, game.options);
  assert.deepEqual(game.hazards.map(item => item.phase), ["ACTIVE"]);
});

test("Warden's safe center and exterior surround a damaging ring", () => {
  for (const [impactX, shouldHit] of [[405, false], [430, true], [480, true], [550, false]]) {
    const game = simulation("warden", 480);
    game.step(game.config.initialCooldown);
    assert.equal(game.hazards[0].innerRadius, game.config.innerRadius);
    game.player.x = impactX - game.player.width / 2;
    game.step(game.config.telegraphDuration);
    assert.equal(game.damage.length, Number(shouldHit));
  }
});

test("Reaper retreats through the movement hook without dragging the warning", () => {
  const game = simulation("reaper", 485);
  const startX = game.enemy.x;
  game.step(game.config.initialCooldown);
  assert.equal(game.hazards[0].x, 485);
  game.player.x += 100;
  game.step(0.3);
  assert.ok(game.enemy.x < startX);
  assert.equal(game.hazards[0].x, 485);
  game.step(game.config.telegraphDuration - 0.3);
  assert.ok(Math.abs(game.enemy.x - (startX - game.config.retreatSpeed * game.config.retreatDuration)) < 1e-9);
  assert.deepEqual(game.damage, []);
});

test("every campaign attacker approaches, telegraphs, deals damage and attacks again at 60 Hz", () => {
  for (const type of Object.keys(unlocks)) {
    const game = simulation(type, 875);
    const field = { bounds: game.options.arena, obstacles: [] };
    const move = (entity, dx, dy) => {
      const movement = Battlefields.traceMovement(entity, dx, dy, field);
      entity.x = movement.x;
      entity.y = movement.y;
      return { blocked: movement.collided };
    };
    game.options.hasLineOfSight = (from, to) => Battlefields.hasLineOfTravel(from, to, field);
    game.options.resolvePlayablePoint = point => Battlefields.nearestPlayablePoint(point, field);
    game.options.moveEnemyProjectile = move;
    game.options.moveCharge = (enemy, x, y, speed, dt) => move(enemy, x * speed * dt, y * speed * dt);
    game.options.moveToRange = (enemy, range, dt, status) => {
      const dx = game.player.x + game.player.width / 2 - enemy.x - enemy.width / 2;
      const dy = game.player.y + game.player.height / 2 - enemy.y - enemy.height / 2;
      const step = enemy.speed * dt * (status.range < range[0] ? -1 : 1);
      move(enemy, dx * step / status.range, dy * step / status.range);
    };
    const warnings = [];
    let priorState;
    for (let frame = 0; frame < 18 * 60; frame++) {
      game.step(1 / 60);
      const state = game.enemy.behaviorRuntime.behaviorState;
      if (state === "TELEGRAPH" && priorState !== state) {
        warnings.push(frame);
        if (warnings.length === 1) assert.equal(game.damage.length, 0, type);
      }
      priorState = state;
    }
    assert.ok(warnings.length >= 2, type);
    assert.ok((warnings[1] - warnings[0]) / 60 >= game.config.cooldown + game.config.telegraphDuration - 1e-9, type);
    assert.ok(game.damage.length >= 2, type);
    assert.ok(game.damage.every(hit => hit.source === type && hit.amount === 1), type);
    EnemyBehaviors.clearTransient([game.enemy], game.hazards);
    assert.equal(game.hazards.length, 0, type);
  }
});

test("campaign warning lines cover the released lanes and the Warden leaves an empty center", () => {
  for (const [type, targetX] of [["lancer", 560], ["helix", 620], ["sentry", 690], ["warden", 480]]) {
    const game = simulation(type, targetX);
    game.step(game.config.initialCooldown);
    const lanes = [], arcs = [], fills = [];
    const ctx = {
      save() {}, restore() {}, beginPath() {}, moveTo() {}, stroke() {}, setLineDash() {},
      lineTo(x, y) { lanes.push([x, y]); },
      arc(x, y, radius) { arcs.push([x, y, radius]); },
      fill(rule) { fills.push(rule); }
    };
    EnemyBehaviors.drawArenaCues(ctx, [game.enemy], game.hazards, Encounters.ENEMIES,
      { bounds: game.options.arena, player: game.player });
    if (type === "warden") {
      assert.deepEqual(arcs, [[350, 300, game.config.impactRadius], [350, 300, game.config.innerRadius]]);
      assert.deepEqual(fills, ["evenodd"]);
    } else {
      game.step(game.config.telegraphDuration);
      assert.equal(lanes.length, game.config.shotOffsets.length);
      assert.deepEqual(lanes, game.hazards.map(shot => [
        350 + shot.directionX * (shot.speed * shot.remaining),
        300 + shot.directionY * (shot.speed * shot.remaining)
      ]));
    }
  }
});
