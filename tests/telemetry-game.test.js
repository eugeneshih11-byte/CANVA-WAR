const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const plain = value => JSON.parse(JSON.stringify(value));

// Exercise the production game hooks in an isolated browser-shaped context.
// This deliberately does not load the optional presentation adapter.
function loadGame(search = "", options = {}) {
  const listeners = {}, elements = {}, storage = new Map(), writes = [], warnings = [];
  let randomCalls = 0, randomState = 751;
  let document;
  const element = id => {
    let textContent = "";
    const node = {
      id, hidden: id !== "hubView", style: {}, className: "", dataset: {},
      attributes: {}, children: [], eventListeners: {},
      clientWidth: 0, clientHeight: 0,
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      get textContent() { return textContent; },
      set textContent(value) {
        textContent = String(value ?? "");
        if (textContent === "") node.children.length = 0;
      },
      focus() { document.activeElement = node; },
      setAttribute(name, value) { node.attributes[name] = String(value); },
      append(...children) { node.children.push(...children); },
      appendChild(child) { node.children.push(child); return child; },
      replaceChildren(...children) { node.children.splice(0, node.children.length, ...children); },
      getBoundingClientRect() {
        return { left: 0, top: 0, width: node.clientWidth, height: node.clientHeight };
      },
      addEventListener(type, callback) {
        node.eventListeners[type] = callback;
        if (id) listeners[`${id}:${type}`] = callback;
      }
    };
    return node;
  };
  elements.gameCanvas = {
    ...element("canvas"), width: 800, height: 600,
    getContext() { return { clearRect() {}, fillRect() {}, fillText() {}, save() {}, restore() {} }; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
  };
  for (const id of ["arenaRegion", "canvasStage", "intermissionBanner",
    "intermissionTitle", "intermissionDetail", "intermissionCountdown", "enemyIntroduction",
    "enemyIntroductionIcon", "enemyIntroductionName", "enemyIntroductionRole", "enemyIntroductionDescription",
    "enemyIntroductionCounterplay", "enemyIntroductionContinue"]) {
    elements[id] = element(id);
  }
  elements.arenaRegion.clientWidth = 1000;
  elements.arenaRegion.clientHeight = 760;
  elements.canvasStage.clientWidth = 800;
  elements.canvasStage.clientHeight = 600;
  document = {
    activeElement: null,
    getElementById(id) { return elements[id] ||= element(id); },
    createElement(tagName) { return element(""); },
    addEventListener(type, callback) { listeners[type] = callback; }
  };
  const context = {
    Date, URLSearchParams,
    location: { search, hash: options.hash || "", pathname: "/CANVA-WAR/" },
    history: { state: null, replaceState() {} },
    opener: options.opener || null,
    crypto: { randomUUID() { return "00000000-0000-4000-8000-000000000001"; } },
    innerWidth: 1000, innerHeight: 800, devicePixelRatio: 1,
    console: { log() {}, warn(...args) { warnings.push(args); } },
    Math: Object.assign(Object.create(Math), { random() {
      randomCalls++;
      randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
      return randomState / 4294967296;
    } }),
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, String(value)); writes.push([key, String(value)]); }
    },
    document,
    addEventListener(type, callback) { listeners[`window:${type}`] = callback; },
    ResizeObserver: class ResizeObserver {
      constructor(callback) { this.callback = callback; }
      observe(target) { this.target = target; }
      disconnect() { this.target = null; }
    },
    requestAnimationFrame() {}
  };
  context.globalThis = context;
  context.window = context;
  vm.createContext(context);
  for (const file of ["settlement.js", "battlefields.js", "encounters.js", "continuous-encounter.js", "behaviors.js", "weapons.js", "build.js", "equipment.js", "layout.js", "audio.js", "enemy-discovery.js", "telemetry.js", "playtest-bridge.js", "pilot.js", "arena-art.js", "touch-controls.js", "campaign-roster.js", "campaign-boss.js", "campaign.js", "campaign-ui.js", "campaign-projectiles.js", "sector-layout.js", "field-kit.js", "field-art.js", "field-kit-art.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  }
  options.beforeGame?.(context);
  vm.runInContext(fs.readFileSync(path.join(root, "game.js"), "utf8") + `
    globalThis.__testGame = {
      player, enemies, bullets, hazards, keys,
      resetGame, update, startWave, startBossEncounter, completeBossEncounter,
      handleLogicalWaveComplete, updateContinuousEncounter,
      spawnEnemy, updateEnemies, handleDenierHazardDamage, canEnemyAct,
      beginEnemyIntroductions, showNextEnemyIntroduction, dismissEnemyIntroduction, updateArenaPresentation,
      enterIntermission, openAbandon, closeAbandon, abandonRun,
      handleBulletEnemyCollisions, handlePlayerEnemyCollisions,
      handleBulletBossCollisions, handleBossPlayerCollision,
      chooseUpgrade, updateLevel, takeDamage, settleRun, observeTelemetry,
      advancePilot(seconds) { Pilot.tick(pilot, seconds); },
      fireWeaponAttack, beginAttack, endAttack, updateWeaponRuntime, configureWeaponLoadout, activateWeaponSlot,
      get weaponEffects() { return weaponEffects; },
      get equipmentRuntime() { return equipmentRuntime; },
      get equipmentFeedback() { return equipmentFeedback; },
      get pendingLauncherEffects() { return pendingLauncherEffects; },
      get battlefieldRuntime() { return battlefieldRuntime; },
      get telemetry() { return playtestTelemetry; },
      get discovery() { return enemyDiscovery; },
      get weapon() { return weapon; },
      get build() { return buildState; },
      get choices() { return currentUpgradeChoices; },
      get weaponRuntime() { return weaponRuntime; },
      setEquipment(selection) { equipmentRuntime = CanvaWarEquipment.createRuntime(selection); },
      setMouse(x, y) { mouse.x = x; mouse.y = y; },
      prepareEquipment(selection) {
        saveData.unlocks.equipment = Object.values(selection).filter(Boolean);
        preparationEquipment = { armor: "", boots: "", core: "", ...selection };
      },
      get state() {
        return { score, level, xp, isGameStarted, isChoosingUpgrade, isGameOver, isVictory,
          isAbandoned, isAbandonConfirmOpen, runPhase, stageIndex, stageRuntime, currentWave,
          waveRuntime, bossRuntime, encounterController, boss, intermissionTimer, stageClearTimer,
          currentEnemyIntroduction, pendingWaveIndex,
          introducedEnemyTypes: [...introducedEnemyTypes], denierHazardDamageRuntime,
          runSettlementState, lastSettlement, saveData, xpToNextLevel };
      },
      setState(values) {
        if ("xp" in values) xp = values.xp;
        if ("level" in values) level = values.level;
        if ("isChoosingUpgrade" in values) isChoosingUpgrade = values.isChoosingUpgrade;
        if ("boss" in values) boss = values.boss;
        if ("runPhase" in values) runPhase = values.runPhase;
        if ("currentWave" in values) currentWave = values.currentWave;
        if ("waveRuntime" in values) waveRuntime = values.waveRuntime;
      },
      presentUpgradeChoices(ids) {
        currentUpgradeChoices = ids.map(id => RunBuild.REWARDS[id]);
        isChoosingUpgrade = true;
        renderUpgradeChoices();
      },
      setUpgradeRng(rng) {
        upgradeRng = rng;
      },
      setBuild(value) {
        buildState = RunBuild.createBuildState(value);
        weapon = RunBuild.resolveWeaponStats(Weapons.DEFINITIONS[weaponSlots[activeWeaponSlotIndex].weaponId], buildState);
        playerStats = RunBuild.resolvePlayerStats(RunBuild.PLAYER_BASE_STATS, buildState);
      }
    };
  `, context, { filename: "game.js" });
  return Object.assign(context.__testGame, {
    context, listeners, elements, storage, writes, warnings,
    getRandomCalls: () => randomCalls,
    start({ discoverAll = true } = {}) {
      listeners["playButton:click"]();
      listeners["deployButton:click"]();
      for (let guard = 0; guard < 12; guard++) {
        if (context.__testGame.state.runPhase === "INTRODUCTION_PENDING") context.__testGame.update(0);
        else if (context.__testGame.state.runPhase === "INTRODUCTION_ACTIVE") context.__testGame.dismissEnemyIntroduction();
        else break;
      }
      if (discoverAll) Object.keys(context.Encounters.ENEMIES).forEach(type =>
        context.__testGame.discovery.discover(type));
    }
  });
}

function enemy(game, overrides = {}) {
  return {
    type: "normal", waveId: game.state.currentWave.id,
    x: 100, y: 100, width: 20, height: 20,
    visualWidth: 20, visualHeight: 20, lifecycle: "ACTIVE", hasEnteredViewport: true,
    hp: 1, maxHp: 1, speed: 0, damage: 1, ...overrides
  };
}

function bullet(overrides = {}) {
  return { x: 100, y: 100, width: 10, height: 10,
    directionX: 0, directionY: 0, speed: 0, damage: 1, ...overrides };
}

function finishWave(game) {
  game.handleLogicalWaveComplete({ projectedFill: 0.45 });
}

function finishByAbandon(game) {
  game.openAbandon();
  game.abandonRun();
}

function primaryAttack(game, clientX = 700, clientY = 300) {
  game.listeners["canvas:pointerdown"]({
    button: 0, clientX, clientY, preventDefault() {}
  });
  game.listeners.pointerup({ button: 0 });
}

function current(game) { return game.telemetry.getCurrentRun(); }
function session(game) { return game.telemetry.getSessionReport(); }
function lastRun(game) { return session(game).runs.at(-1); }
function currentEncounter(game) { return current(game).encounters.at(-1); }

test("production Counter and Phase transitions emit exact Equipment telemetry and feedback", () => {
  const counter = loadGame("?playtest=1");
  counter.prepareEquipment({ armor: "counter-plate" }); counter.start();
  const obstacle = counter.battlefieldRuntime.definition.obstacles[0];
  counter.player.x = obstacle.x - 120; counter.player.y = obstacle.y + obstacle.height / 2;
  const wallEnemy = enemy(counter, { x: obstacle.x - 28, y: counter.player.y, hp: 5, maxHp: 5 });
  const upperEnemy = enemy(counter, { x: counter.player.x + 36, y: counter.player.y - 54, hp: 5, maxHp: 5 });
  const lowerEnemy = enemy(counter, { x: counter.player.x + 28, y: counter.player.y + 54, hp: 5, maxHp: 5 });
  counter.enemies.push(wallEnemy, upperEnemy, lowerEnemy);
  const beforePositions = counter.enemies.map(target => ({ x: target.x, y: target.y, hp: target.hp }));
  const boss = { x: counter.player.x + 20, y: counter.player.y, width: 90, height: 90, hp: 100, maxHp: 100 };
  counter.setState({ boss }); const bossPosition = { x: boss.x, y: boss.y };
  counter.takeDamage(1, "normal"); counter.takeDamage(1, "normal");
  assert.equal(counter.equipmentFeedback.text, "COUNTER READY");
  counter.setMouse(counter.player.x + 300, counter.player.y); counter.fireWeaponAttack();
  const counterMetrics = currentEncounter(counter).equipment;
  assert.equal(counterMetrics.counterArmed, 1); assert.equal(counterMetrics.counterConsumed, 1);
  assert.equal(counterMetrics.counterEnemiesAffected, 3);
  assert.equal(counterMetrics.counterStaggeredEnemies, 3);
  assert.equal(counterMetrics.counterDisplacementTotal > 150, true);
  assert.deepEqual({ x: boss.x, y: boss.y }, bossPosition);
  assert.equal(wallEnemy.x + wallEnemy.width <= obstacle.x, true);
  counter.enemies.forEach((target, index) => {
    assert.equal(target.hp, beforePositions[index].hp);
    assert.equal(target.equipmentStaggerRemaining, counter.context.CanvaWarEquipment.CALIBRATION.counterStaggerDuration);
    assert.equal(counter.canEnemyAct(target), false);
  });
  counter.updateEnemies(0.1); assert.equal(counter.enemies.every(target => target.equipmentStaggerRemaining > 0), true);
  counter.updateEnemies(0.2); assert.equal(counter.enemies.every(target => target.equipmentStaggerRemaining === 0), true);
  assert.equal(counter.weaponEffects.some(effect => effect.kind === "equipment-counter"), true);

  const phase = loadGame("?playtest=1");
  phase.prepareEquipment({ boots: "phase-boots" }); phase.start();
  phase.equipmentRuntime.phase.moving = 1.49; phase.keys.d = true; phase.update(0.05); phase.keys.d = false;
  assert.equal(phase.equipmentFeedback.text, "PHASE READY");
  phase.enemies.push(enemy(phase, { x: phase.player.x, y: phase.player.y, hp: 5, maxHp: 5 }));
  phase.handlePlayerEnemyCollisions();
  const phaseMetrics = currentEncounter(phase).equipment;
  assert.equal(phaseMetrics.phaseArmed, 1); assert.equal(phaseMetrics.phaseConsumed, 1);
  assert.equal(phaseMetrics.phaseCrosses, 1); assert.equal(phaseMetrics.phaseCooldownStarts, 1);
  assert.equal(phase.weaponEffects.some(effect => effect.kind === "equipment-phase"), true);
  assert.equal(phase.equipmentRuntime.phase.cooldown > 0, true);

  phase.equipmentRuntime.phase.ready = true;
  const beforeBoss = { ...phaseMetrics };
  phase.setState({
    boss: { x: phase.player.x, y: phase.player.y, width: phase.player.width,
      height: phase.player.height, damage: 1 },
    runPhase: "BOSS_ACTIVE"
  });
  phase.handleBossPlayerCollision();
  assert.equal(phase.equipmentRuntime.phase.ready, true);
  assert.equal(phaseMetrics.phaseConsumed, beforeBoss.phaseConsumed);
  assert.equal(phaseMetrics.phaseCrosses, beforeBoss.phaseCrosses);
  assert.equal(phaseMetrics.phaseCooldownStarts, beforeBoss.phaseCooldownStarts);
});

test("production Kinetic and Relay effects report waves, impacts, bolts, and hits without Weapon duplication", () => {
  const kinetic = loadGame("?playtest=1");
  kinetic.prepareEquipment({ boots: "kinetic-boots" }); kinetic.start();
  kinetic.equipmentRuntime.kinetic.charge = 200;
  kinetic.setMouse(kinetic.player.x + 300, kinetic.player.y); kinetic.fireWeaponAttack();
  const storedCharge = kinetic.equipmentRuntime.kinetic.charge;
  kinetic.keys.d = true; kinetic.update(0.5); kinetic.keys.d = false;
  assert.equal(kinetic.equipmentRuntime.kinetic.charge, storedCharge);
  kinetic.weaponRuntime.timeUntilNextShot = 0; kinetic.fireWeaponAttack();
  assert.equal(kinetic.equipmentRuntime.kinetic.charge, storedCharge);
  kinetic.update(0.9);
  kinetic.equipmentRuntime.kinetic.charge = 419; kinetic.keys.d = true; kinetic.update(0.05); kinetic.keys.d = false;
  kinetic.enemies.length = 0;
  const kineticTargets = [
    enemy(kinetic, { x: kinetic.player.x + 80, y: kinetic.player.y, hp: 5, maxHp: 5 }),
    enemy(kinetic, { x: kinetic.player.x + 145, y: kinetic.player.y + 18, hp: 5, maxHp: 5 }),
    enemy(kinetic, { x: kinetic.player.x + 215, y: kinetic.player.y - 22, hp: 5, maxHp: 5 })
  ];
  kinetic.enemies.push(...kineticTargets);
  const kineticStarts = kineticTargets.map(target => ({ x: target.x, y: target.y }));
  const boss = { x: kinetic.player.x + 120, y: kinetic.player.y, width: 90, height: 90,
    hp: 100, maxHp: 100 };
  kinetic.setState({ boss });
  const bossStart = { x: boss.x, y: boss.y };
  kinetic.setMouse(kinetic.player.x + 300, kinetic.player.y); kinetic.fireWeaponAttack();
  const kineticMetrics = currentEncounter(kinetic).equipment;
  assert.equal(kineticMetrics.kineticChargePausedByAttack, 2);
  assert.equal(kineticMetrics.kineticChargeEligible, 1);
  assert.equal(kineticMetrics.kineticChargeFull, 1); assert.equal(kineticMetrics.kineticConsumed, 1);
  assert.equal(kineticMetrics.kineticWaves, 1); assert.equal(kineticMetrics.kineticEnemiesAffected, 3);
  assert.equal(currentEncounter(kinetic).attackEvents, 3);
  assert.equal(currentEncounter(kinetic).shotsFired, 3);
  assert.equal(kinetic.weaponEffects.some(effect => effect.kind === "equipment-kinetic"), true);
  kineticTargets.forEach((target, index) => {
    assert.deepEqual({ x: target.x, y: target.y }, kineticStarts[index]);
    assert.ok(target.equipmentKineticPush);
  });
  assert.deepEqual({ x: boss.x, y: boss.y }, bossStart);

  const primaryTarget = kineticTargets[0];
  kinetic.updateEnemies(primaryTarget.equipmentKineticPush.delay);
  assert.deepEqual({ x: primaryTarget.x, y: primaryTarget.y }, kineticStarts[0]);
  const pushStep = primaryTarget.equipmentKineticPush.duration / 4;
  const stepDistances = [];
  let previousPosition = { x: primaryTarget.x, y: primaryTarget.y };
  for (let step = 0; step < 4; step++) {
    kinetic.updateEnemies(pushStep);
    stepDistances.push(Math.hypot(primaryTarget.x - previousPosition.x,
      primaryTarget.y - previousPosition.y));
    previousPosition = { x: primaryTarget.x, y: primaryTarget.y };
  }
  assert.equal(stepDistances.every(distance => distance > 0), true);
  assert.equal(stepDistances.every((distance, index) => index === 0 || distance < stepDistances[index - 1]), true);
  const totalPushDistance = Math.hypot(primaryTarget.x - kineticStarts[0].x,
    primaryTarget.y - kineticStarts[0].y);
  assert.equal(totalPushDistance <= kinetic.context.CanvaWarEquipment.CALIBRATION.kineticKnockback + 1e-6, true);
  assert.equal(totalPushDistance > kinetic.context.CanvaWarEquipment.CALIBRATION.kineticKnockback * 0.95, true);
  assert.equal(primaryTarget.equipmentKineticPush, undefined);
  assert.equal(kineticMetrics.kineticEnemiesAffected, 3);
  assert.equal(currentEncounter(kinetic).shotsFired, 3);
  assert.deepEqual({ x: boss.x, y: boss.y }, bossStart);
  const pushedX = primaryTarget.x;
  primaryTarget.speed = 60;
  kinetic.updateEnemies(0.1);
  assert.equal(primaryTarget.x < pushedX, true);

  const blockedKinetic = loadGame("?playtest=1");
  blockedKinetic.prepareEquipment({ boots: "kinetic-boots" }); blockedKinetic.start();
  const obstacle = blockedKinetic.battlefieldRuntime.definition.obstacles[0];
  blockedKinetic.player.x = obstacle.x - 120;
  blockedKinetic.player.y = obstacle.y + obstacle.height / 2;
  const blockedTarget = enemy(blockedKinetic, { x: obstacle.x - 28,
    y: blockedKinetic.player.y, hp: 5, maxHp: 5 });
  blockedKinetic.enemies.push(blockedTarget);
  blockedKinetic.equipmentRuntime.kinetic.ready = true;
  blockedKinetic.setMouse(blockedKinetic.player.x + 300, blockedKinetic.player.y);
  blockedKinetic.fireWeaponAttack();
  for (let frame = 0; frame < 10; frame++) blockedKinetic.updateEnemies(0.05);
  assert.equal(blockedTarget.x + blockedTarget.width <= obstacle.x + 1e-6, true);
  assert.equal(blockedTarget.x - (obstacle.x - 28) <= 8 + 1e-6, true);
  assert.equal(blockedTarget.equipmentKineticPush, undefined);

  const relay = loadGame("?playtest=1");
  relay.prepareEquipment({ core: "relay-core" }); relay.start();
  relay.configureWeaponLoadout(["starter", "scatter"]);
  relay.activateWeaponSlot(1); relay.activateWeaponSlot(0);
  assert.equal(currentEncounter(relay).equipment.relayArmed, 0);
  relay.setMouse(relay.player.x + 300, relay.player.y); relay.fireWeaponAttack();
  relay.activateWeaponSlot(1); relay.weaponRuntime.timeUntilNextShot = 0;
  relay.enemies.push(
    enemy(relay, { x: relay.player.x + 90, y: relay.player.y, hp: 5, maxHp: 5 }),
    enemy(relay, { x: relay.player.x + 175, y: relay.player.y + 8, hp: 5, maxHp: 5 }),
    enemy(relay, { x: relay.player.x + 260, y: relay.player.y - 10, hp: 5, maxHp: 5 })
  );
  relay.fireWeaponAttack();
  const relayMetrics = currentEncounter(relay).equipment;
  assert.equal(relayMetrics.relayArmed, 1); assert.equal(relayMetrics.relayConsumed, 1);
  assert.equal(relayMetrics.relayBolts, 1); assert.equal(relayMetrics.relayHits, 3);
  assert.equal(relayMetrics.relayDistinctTargetsAffected, 3);
  assert.equal(relayMetrics.relayMaxTargetsOnePulse, 3);
  assert.equal(relay.enemies.every(target => target.hp === 4), true);
  assert.equal(currentEncounter(relay).shotsFired, 1 + relay.weapon.projectileCount);
  assert.equal(relay.weaponEffects.some(effect => effect.kind === "equipment-relay"), true);
  assert.equal(current(relay).startingEquipment.core, "relay-core");
});

test("production Continuous Encounter exposes the same ten per-spawn types independently from Playtest Mode", () => {
  const normal = loadGame(); normal.start(); normal.startWave(2);
  const playtest = loadGame("?playtest=1"); playtest.start(); playtest.startWave(2);
  const prototype = loadGame("?prototype=combat-variety-v1"); prototype.start(); prototype.startWave(2);
  const both = loadGame("?playtest=1&prototype=combat-variety-v1"); both.start(); both.startWave(4);
  for (const game of [normal, playtest, prototype, both]) {
    assert.equal(game.state.currentWave.templateId, "continuous");
    assert.equal(game.state.currentWave.spawnGroups.length, 0);
    assert.equal(game.state.stageRuntime.definition.continuousEnemyTypes.length, 10);
  }
  assert.equal(normal.state.stageRuntime.definition, normal.context.Encounters.STAGES[0]);
  assert.equal(prototype.state.stageRuntime.definition, prototype.context.Encounters.PROTOTYPE_STAGES[0]);
  assert.equal(prototype.telemetry?.enabled ?? false, false);
  assert.equal(both.telemetry.enabled, true);
});

test("terminal telemetry observation relays exactly the newly completed Run after Settlement", () => {
  const opener = { closed: false, messages: [], postMessage(message, origin) {
    this.messages.push([plain(message), origin]);
  } };
  const game = loadGame("?playtest=1", { opener,
    hash: "#session=CW-0123456789ABCDEF0123&testPlan=CW-GENERAL-MVP-01&build=0123456789abcdef0123456789abcdef01234567" });
  game.start();
  game.takeDamage(5);
  assert.equal(opener.messages.length, 1);
  const [message, origin] = opener.messages[0];
  assert.equal(origin, game.context.PlaytestBridge.PORTAL_ORIGIN);
  assert.equal(message.type, "canva-war:telemetry");
  assert.equal(message.payload.uploadReason, "run-death");
  assert.equal(message.payload.runs.length, 1);
  assert.equal(message.payload.runs[0].completed, true);
  assert.deepEqual(message.payload.runs[0].settlement.result, plain(game.state.lastSettlement));
});

test("production behavior hooks pause with gameplay and feed exact encounter telemetry", () => {
  const game = loadGame("?playtest=1&prototype=combat-variety-v1");
  game.start();
  game.startWave(2);
  game.spawnEnemy("interceptor");
  const interceptor = game.enemies[0];
  interceptor.x = 100;
  interceptor.y = 100;
  interceptor.speed = 0;
  game.updateEnemies(0.9);
  assert.equal(interceptor.behaviorRuntime.behaviorState, "TELEGRAPH");
  const frozen = JSON.stringify(interceptor.behaviorRuntime);
  game.setState({ isChoosingUpgrade: true });
  game.update(60);
  assert.equal(JSON.stringify(interceptor.behaviorRuntime), frozen);
  game.setState({ isChoosingUpgrade: false });
  game.updateEnemies(0.65);
  assert.equal(interceptor.behaviorRuntime.behaviorState, "CHARGE");
  interceptor.x = game.player.x;
  interceptor.y = game.player.y;
  game.handlePlayerEnemyCollisions();
  const metrics = currentEncounter(game).interceptor;
  assert.deepEqual(plain(metrics), { attempts: 1, chargeCommits: 1, chargeContacts: 1,
    missedCharges: 0, interruptedTelegraphs: 0 });
});

test.skip("legacy Wave-planned Introduction flow (superseded by per-spawn reservation gating)", () => {
  const game = loadGame("?playtest=1&prototype=combat-variety-v1");
  const intermission = game.context.Encounters.CONFIG.intermission;
  game.start();

  finishWave(game);
  game.update(intermission);
  assert.equal(game.state.currentWave.waveIndex, 1);
  finishWave(game);
  const frozenRuntime = plain(game.state.waveRuntime);
  const frozenPlayer = plain(game.player);
  const activeTime = current(game).totalActiveTime;
  const intermissionTime = current(game).intermissionTime;
  game.weaponRuntime.attackHeld = true;
  game.weaponRuntime.timeUntilNextShot = 0.2;
  game.update(intermission);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  assert.equal(game.state.currentWave.waveIndex, 1);
  assert.equal(game.state.currentEnemyIntroduction, null);
  assert.equal(game.weaponRuntime.attackHeld, false);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 0.2);
  game.update(0);
  assert.equal(game.state.runPhase, "INTRODUCTION_ACTIVE");
  assert.equal(game.state.currentEnemyIntroduction.type, "interceptor");
  game.updateArenaPresentation();
  assert.equal(game.elements.enemyIntroduction.hidden, false);
  assert.equal(game.elements.enemyIntroductionName.textContent, "INTERCEPTOR");
  assert.equal(game.elements.enemyIntroductionRole.textContent, "Predictive Attacker");
  assert.match(game.elements.enemyIntroductionDescription.textContent, /commits to a long charge/);
  assert.match(game.elements.enemyIntroductionCounterplay.textContent, /Change direction/);
  assert.equal(game.context.document.activeElement, game.elements.enemyIntroductionContinue);
  assert.equal(game.state.isChoosingUpgrade, false);
  assert.equal(game.elements.upgradeOverlay.hidden, true);
  assert.equal(game.elements.abandonOverlay.hidden, true);

  game.spawnEnemy("interceptor");
  const frozenEnemy = plain(game.enemies[0]);
  game.bullets.push(bullet({ directionX: 1, speed: 100 }));
  game.hazards.push({ phase: "ACTIVE", x: 100, y: 100, radius: 10, remaining: 5 });
  game.listeners.keydown({ key: "d", repeat: false, preventDefault() {} });
  primaryAttack(game);
  game.update(999);
  assert.equal(game.state.runPhase, "INTRODUCTION_ACTIVE");
  assert.deepEqual(plain(game.state.waveRuntime), frozenRuntime);
  assert.deepEqual(plain(game.player), frozenPlayer);
  assert.deepEqual(plain(game.enemies[0]), frozenEnemy);
  assert.equal(game.bullets[0].x, 100);
  assert.equal(game.hazards[0].remaining, 5);
  assert.equal(game.keys.d, false);
  assert.equal(game.weaponRuntime.attackHeld, false);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 0.2);
  assert.equal(current(game).totalActiveTime, activeTime);
  assert.equal(current(game).intermissionTime, intermissionTime);
  assert.equal(game.openAbandon(), false);
  assert.equal(game.state.isAbandonConfirmOpen, false);

  game.listeners.keydown({ key: "Enter", repeat: true, preventDefault() {} });
  assert.equal(game.state.runPhase, "INTRODUCTION_ACTIVE");
  game.enemies.length = 0;
  game.bullets.length = 0;
  game.hazards.length = 0;
  game.listeners.keydown({ key: "Enter", repeat: false, preventDefault() {} });
  assert.equal(game.state.runPhase, "WAVE_ACTIVE");
  assert.equal(game.state.currentWave.waveIndex, 2);
  assert.equal(game.state.waveRuntime.elapsedTime, 0);
  assert.equal(game.state.waveRuntime.nextSpawnGroupIndex, 0);
  assert.equal(game.weaponRuntime.attackHeld, false);
  game.update(0);
  assert.equal(game.bullets.length, 0);
});

test.skip("legacy three-Type prototype Introduction sequence (superseded by ten production Types)", () => {
  const game = loadGame("?playtest=1&prototype=combat-variety-v1");
  const intermission = game.context.Encounters.CONFIG.intermission;
  game.start();
  finishWave(game);
  game.update(intermission);
  finishWave(game);
  game.update(intermission);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.state.currentEnemyIntroduction.type, "interceptor");
  game.elements.enemyIntroductionContinue.eventListeners.click();
  assert.equal(game.state.currentWave.waveIndex, 2);

  finishWave(game);
  game.update(intermission);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.state.currentEnemyIntroduction.type, "denier");
  game.listeners.keydown({ key: " ", repeat: false, preventDefault() {} });
  assert.equal(game.state.currentWave.waveIndex, 3);
  finishWave(game);
  game.update(intermission);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.state.currentEnemyIntroduction.type, "support");
  game.dismissEnemyIntroduction();
  assert.equal(game.state.currentWave.waveIndex, 4);
  assert.deepEqual(plain(game.state.introducedEnemyTypes), ["interceptor", "denier", "support"]);
  assert.deepEqual(plain(game.telemetry.getCurrentRun().enemyIntroductionsShown),
    ["interceptor", "denier", "support"]);

  assert.equal(game.beginEnemyIntroductions(2), false);
  assert.equal(game.state.runPhase, "WAVE_ACTIVE");
  game.resetGame();
  assert.deepEqual(plain(game.state.introducedEnemyTypes), []);
  assert.equal(game.state.currentEnemyIntroduction, null);
  assert.equal(game.elements.enemyIntroduction.hidden, true);
});

test("Denier hazard damage repeats periodically, never bursts on overlap, and clears on teardown", () => {
  const game = loadGame("?playtest=1&prototype=combat-variety-v1");
  game.start();
  game.player.x = 100;
  game.player.y = 100;
  game.hazards.push(
    { id: 1, phase: "ACTIVE", x: 120, y: 120, radius: 55, damage: 1, damageInterval: 1, remaining: 3 },
    { id: 2, phase: "ACTIVE", x: 120, y: 120, radius: 55, damage: 1, damageInterval: 1, remaining: 3 }
  );
  game.handleDenierHazardDamage(0);
  assert.equal(game.player.hp, 4);
  game.advancePilot(0.25);
  game.handleDenierHazardDamage(0.25);
  assert.equal(game.player.hp, 4);
  game.advancePilot(0.75);
  game.handleDenierHazardDamage(0.75);
  assert.equal(game.player.hp, 3);
  const metrics = currentEncounter(game).denier;
  assert.equal(metrics.hazardContacts, 1);
  assert.equal(metrics.hazardDamageEvents, 2);
  game.enterIntermission();
  assert.equal(game.hazards.length, 0);
  assert.deepEqual(plain(game.state.denierHazardDamageRuntime), { cooldown: 0, inside: false, entrySequence: 0 });
});

test("death clears Denier and introduction transients; restart begins clean", () => {
  const game = loadGame("?prototype=combat-variety-v1");
  game.start({ discoverAll: false });
  game.hazards.push({ id: 1, phase: "ACTIVE", x: 120, y: 120, radius: 55,
    damage: 1, damageInterval: 1, remaining: 3 });
  game.beginEnemyIntroductions(2);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.state.runPhase, "INTRODUCTION_ACTIVE");
  game.takeDamage(game.player.hp, "denier-hazard");
  assert.equal(game.state.runPhase, "RUN_DEAD");
  assert.equal(game.hazards.length, 0);
  assert.equal(game.state.currentEnemyIntroduction, null);
  assert.equal(game.elements.enemyIntroduction.hidden, true);
  game.resetGame();
  assert.equal(game.state.runPhase, "WAVE_ACTIVE");
  assert.deepEqual(plain(game.state.introducedEnemyTypes), []);
  assert.deepEqual(plain(game.state.denierHazardDamageRuntime), { cooldown: 0, inside: false, entrySequence: 0 });
});

test("Victory cleanup cannot leave an active introduction overlay behind", () => {
  const game = loadGame("?prototype=combat-variety-v1");
  game.start({ discoverAll: false });
  game.beginEnemyIntroductions(2);
  game.update(0);
  game.updateArenaPresentation();
  assert.equal(game.elements.enemyIntroduction.hidden, false);
  game.setState({ runPhase: "STAGE_REWARD" });
  game.update(0);
  assert.equal(game.state.runPhase, "RUN_VICTORY");
  assert.equal(game.state.isVictory, true);
  assert.equal(game.state.currentEnemyIntroduction, null);
  assert.equal(game.elements.enemyIntroduction.hidden, true);
});

test("game telemetry is opt-in, does not initialize a Run on page load, and consumes no RNG", () => {
  const normal = loadGame(), enabled = loadGame("?playtest=1");
  assert.equal(normal.telemetry?.enabled ?? false, false);
  assert.equal(enabled.telemetry, null);
  assert.equal(enabled.state.isGameStarted, false);
  let detailsRead = false;
  normal.observeTelemetry("recordDamage", () => { detailsRead = true; throw new Error("disabled details"); });
  assert.equal(detailsRead, false);
  assert.equal(enabled.getRandomCalls(), 0);
  normal.start(); enabled.start();
  assert.equal(enabled.telemetry.enabled, true);
  assert.equal(enabled.getRandomCalls(), normal.getRandomCalls());
  assert.equal(current(enabled).runSequence, 1);
  assert.equal(current(enabled).encounters.length, 1);
  assert.equal(session(enabled).runs.length, 0);
});

test("Wave start snapshots exact definition, analysis, resolved Player and full Starter Weapon state", () => {
  const game = loadGame("?playtest=1"); game.start();
  const encounter = currentEncounter(game), wave = game.state.currentWave;
  assert.equal(encounter.type, "wave");
  assert.equal(encounter.battlefieldId, "stage-1-field-a");
  assert.equal(encounter.worldWidth, 1600);
  assert.equal(encounter.worldHeight, 1200);
  assert.ok(Number.isInteger(encounter.battlefieldSeed));
  assert.ok(encounter.obstacleCount >= 4);
  assert.equal(current(game).battlefieldSeed, encounter.battlefieldSeed);
  for (const key of ["stageId", "waveIndex", "templateId", "threatBudget", "maxActiveThreat"]) {
    assert.equal(encounter[key], wave[key]);
  }
  assert.equal(encounter.waveId, wave.id);
  assert.equal(encounter.generatedThreat, wave.analysis.threat);
  assert.deepEqual(plain(encounter.analysis), plain(wave.analysis));
  assert.equal(encounter.startHp, 5);
  assert.equal(encounter.playerLevelStart, 1);
  assert.deepEqual(plain(encounter.playerStart.weapon), {
    id: "starter", name: "Starter", attackKind: "projectile",
    supportedWeaponUpgrades: ["rapid-fire", "heavy-shot", "split-shot"], damage: 2, fireRate: 4,
    buildTags: ["Projectile"], playerDamage: 2,
    bulletSpeed: 480, bulletSize: 10, projectileCount: 1,
    spreadDegrees: 0, pierce: 0
  });
  assert.equal(encounter.playerStart.playerXp, 0);
  assert.equal(encounter.playerStart.playerSpeed, 240);
  assert.equal(encounter.playerStart.playerMaxHp, 5);
  assert.deepEqual(plain(encounter.playerStart.build), {
    sharedUpgrades: { "rapid-fire": 0, "heavy-shot": 0, "split-shot": 0 },
    weaponModsByWeaponId: {}, weaponEvolutionByWeaponId: {}, passives: {}, discoveredCombos: []
  });
  assert.deepEqual(plain(current(game).startingLoadout), plain(encounter.playerStart.loadout));
  assert.equal(encounter.spawnGroups.length, wave.spawnGroups.length);
  assert.equal(encounter.configuredSpawnFloor, wave.spawnGroups.reduce((sum, group) => sum + group.delay, 0));
  assert.equal(Object.isFrozen(wave), true);
});

test("production movement reports path requests and Player obstacle contacts", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.enemies.length = 0;
  game.player.x = 200;
  game.player.y = 240;
  game.enemies.push(enemy(game, { runtimeId: 1, x: 200, y: 40,
    width: 40, height: 40, speed: 120, hp: 3, maxHp: 3 }));
  game.updateEnemies(0.1);
  assert.equal(currentEncounter(game).pathRequests, 1);
  assert.equal(currentEncounter(game).pathFailures, 0);

  game.enemies.length = 0;
  game.player.x = 20;
  game.player.y = 130;
  game.keys.d = true;
  game.update(5);
  assert.ok(currentEncounter(game).playerObstacleContacts >= 1);
});

test("telemetry configuration snapshots immutable Weapon, Upgrade and Player balance data as plain JSON", () => {
  const game = loadGame("?playtest=1");
  game.start();
  const configuration = session(game).configuration;

  assert.deepEqual(plain(configuration.starterWeapon), {
    id: "starter", name: "Starter", attackKind: "projectile",
    supportedWeaponUpgrades: ["rapid-fire", "heavy-shot", "split-shot"], damage: 2, fireRate: 4,
    buildTags: ["Projectile"],
    bulletSpeed: 480, bulletSize: 10, projectileCount: 1,
    spreadDegrees: 0, pierce: 0
  });
  assert.deepEqual(plain(configuration.playerBaseStats), { maxHp: 5, speed: 240, damage: 2 });
  assert.equal(configuration.technicalFireRateCap, 12);
  assert.deepEqual(Object.keys(configuration.buildContent.rewards).sort(),
    ["accelerator", "afterburst", "bench-rest", "cluster-shell", "cyclone-blade", "deep-bore",
      "dense-trail", "duplex", "execution-protocol", "heavy-shot", "overlapping-wake", "packed-canister",
      "polished-faces", "rail-array", "rapid-fire", "resonant-crests", "saturation-volley", "siege-bloom",
      "spectrum-fork", "split-shot", "swift-feet", "throughline", "tight-cadence", "vitality", "wide-arc",
      "wide-pattern", "wide-winding"]);
  assert.equal(configuration.buildContent.rewards["cyclone-blade"].category, "weapon-evolution");
  assert.equal(configuration.buildContent.rewards["wide-arc"].weaponId, "arc-blade");
  assert.equal(configuration.buildContent.rewards["cluster-shell"].weaponId, "launcher");
  assert.equal(configuration.buildContent.rewards["siege-bloom"].category, "weapon-evolution");
  assert.equal(configuration.buildContent.combos["blade-dance"].hidden, true);
  assert.equal(configuration.buildContent.combos["chain-reaction"].hidden, true);
  assert.equal(configuration.buildContent.rewards["tight-cadence"].weaponId, "burst");
  assert.equal(configuration.buildContent.rewards["execution-protocol"].category, "weapon-evolution");
  assert.equal(configuration.buildContent.combos["double-tap"].hidden, true);
  assert.equal(configuration.buildContent.rewards["deep-bore"].weaponId, "piercer");
  assert.equal(configuration.buildContent.rewards["rail-array"].category, "weapon-evolution");
  assert.equal(configuration.buildContent.combos["kinetic-cascade"].hidden, true);
  assert.equal(configuration.buildContent.rewards["wide-pattern"].weaponId, "scatter");
  assert.equal(configuration.buildContent.rewards["saturation-volley"].category, "weapon-evolution");
  assert.equal(configuration.buildContent.combos.crossfire.hidden, true);
  assert.equal(JSON.stringify(configuration).includes("function"), false);
});

test("production Launcher hooks report primary, cluster, bloom, and Chain Reaction aggregates", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.configureWeaponLoadout(["launcher"]);
  game.setBuild({ sharedUpgrades: { "heavy-shot": 2 },
    weaponModsByWeaponId: { launcher: { "cluster-shell": 2 } },
    weaponEvolutionByWeaponId: { launcher: "siege-bloom" },
    passives: { vitality: 2 }, discoveredCombos: ["chain-reaction"] });
  primaryAttack(game);
  const rocket = game.bullets[0];
  Object.assign(rocket, { x: 100, y: 100 });
  game.enemies.push(enemy(game, { x: 100, y: 100, hp: 100, maxHp: 100 }));
  game.handleBulletEnemyCollisions();
  let metrics = currentEncounter(game).launcherEffects;
  assert.deepEqual(plain(metrics), { primaryAttacks: 1, primaryExplosions: 1,
    primaryExplosionTargets: 1, clusterExplosions: 3, clusterExplosionTargets: 3,
    siegeBloomBlasts: 0, siegeBloomTargets: 0,
    chainReactionCommittedAttacks: 1, chainReactionClusterExplosions: 3 });
  assert.equal(game.pendingLauncherEffects.length, 1);
  game.updateWeaponRuntime(0.45);
  metrics = currentEncounter(game).launcherEffects;
  assert.equal(metrics.siegeBloomBlasts, 1);
  assert.equal(metrics.siegeBloomTargets, 1);
  assert.equal(game.pendingLauncherEffects.length, 0);
});

test("production Piercer hooks report parallel projectiles and per-projectile Kinetic traversal", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.configureWeaponLoadout(["piercer"]);
  game.setBuild({ sharedUpgrades: { "heavy-shot": 2, "split-shot": 2 },
    weaponModsByWeaponId: { piercer: { "deep-bore": 2 } },
    weaponEvolutionByWeaponId: { piercer: "rail-array" },
    discoveredCombos: ["kinetic-cascade"] });
  const randomCallsBefore = game.getRandomCalls();
  primaryAttack(game);
  game.bullets.splice(1);
  const projectile = game.bullets[0];
  game.enemies.push(...[1, 2, 3].map(index => enemy(game, {
    runtimeId: 8800 + index, x: projectile.x, y: projectile.y,
    hp: 100, maxHp: 100
  })));
  game.handleBulletEnemyCollisions();

  const encounter = currentEncounter(game);
  assert.equal(encounter.attackEvents, 1);
  assert.equal(encounter.shotsFired, 3);
  assert.equal(encounter.weaponMetrics.piercer.projectiles, 3);
  assert.equal(encounter.weaponMetrics.piercer.hits, 3);
  assert.equal(encounter.piercerEffects.railArrayAttacks, 1);
  assert.equal(encounter.piercerEffects.railArrayProjectiles, 3);
  assert.equal(encounter.piercerEffects.kineticCascadeAmplifiedHits, 2);
  assert.ok(Math.abs(encounter.piercerEffects.kineticCascadeBonusDamage - 1.56) < 1e-12);
  assert.equal(encounter.piercerEffects.maxDistinctTargetsHitBySingleProjectile, 3);
  assert.deepEqual(plain(encounter.piercerEffects.recentTraversal.map(entry => entry.multiplier)),
    [1, 1.2, 1.4]);
  assert.equal(game.getRandomCalls(), randomCallsBefore);
});

test("production Scatter hooks preserve one attack event while recording Saturation and Crossfire accounting", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.configureWeaponLoadout(["scatter"]);
  game.setBuild({ sharedUpgrades: { "rapid-fire": 2, "split-shot": 2 },
    weaponModsByWeaponId: { scatter: { "wide-pattern": 2 } },
    weaponEvolutionByWeaponId: { scatter: "saturation-volley" }, discoveredCombos: ["crossfire"] });
  const randomCallsBefore = game.getRandomCalls();
  primaryAttack(game);
  const ordinary = game.bullets.slice(0, 4);
  game.bullets.splice(4);
  const targets = ordinary.map((bullet, index) => enemy(game, {
    runtimeId: 9400 + index, x: 100 + index * 80, y: 120, hp: 100, maxHp: 100
  }));
  ordinary.forEach((bullet, index) => Object.assign(bullet, { x: targets[index].x, y: targets[index].y }));
  game.enemies.push(...targets);
  game.handleBulletEnemyCollisions();
  game.weaponRuntime.timeUntilNextShot = 0;
  primaryAttack(game);

  const encounter = currentEncounter(game), metrics = encounter.scatterEffects;
  assert.equal(encounter.attackEvents, 2);
  assert.equal(encounter.shotsFired, 21);
  assert.equal(encounter.weaponMetrics.scatter.attacks, 2);
  assert.equal(encounter.weaponMetrics.scatter.projectiles, 21);
  assert.equal(metrics.saturationVolleyAttacks, 2);
  assert.equal(metrics.crossfireArmed, 1);
  assert.equal(metrics.crossfireConsumed, 1);
  assert.equal(metrics.crossfireAttacks, 1);
  assert.equal(metrics.normalFanProjectiles, 14);
  assert.equal(metrics.interleavedFanProjectiles, 7);
  assert.equal(metrics.lastResolvedSpacing, 18);
  assert.equal(metrics.recentAttacks[0].distinctTargetCount, 4);
  assert.equal(game.getRandomCalls(), randomCallsBefore);
});

test("production Burst hooks separate committed attacks, shots, Execution, Double Tap, and switching", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.configureWeaponLoadout(["burst", "launcher"]);
  game.setBuild({ sharedUpgrades: { "heavy-shot": 2, "rapid-fire": 2 },
    weaponModsByWeaponId: { burst: { "tight-cadence": 2 } },
    weaponEvolutionByWeaponId: { burst: "execution-protocol" },
    discoveredCombos: ["double-tap"] });
  const target = enemy(game, { runtimeId: 7001, hp: 100, maxHp: 100 });
  game.enemies.push(target);
  primaryAttack(game);
  game.activateWeaponSlot(1);
  for (let shot = 1; shot <= 3; shot++) {
    if (shot > 1) game.updateWeaponRuntime(0.06);
    const projectile = game.bullets.find(candidate => candidate.burstShotIndex === shot);
    Object.assign(projectile, { x: target.x, y: target.y });
    game.handleBulletEnemyCollisions();
  }
  let metrics = currentEncounter(game).burstEffects;
  assert.equal(currentEncounter(game).attackEvents, 1);
  assert.equal(currentEncounter(game).shotsFired, 3);
  assert.equal(metrics.burstAttacksInitiated, 1);
  assert.equal(metrics.burstShotsScheduled, 3);
  assert.equal(metrics.burstShotsFired, 3);
  assert.equal(metrics.executionRounds, 1);
  assert.equal(metrics.executionBonusDamage, 4);
  assert.equal(metrics.executionFollowupsScheduled, 1);
  assert.equal(metrics.weaponSwitchDuringCommittedBurst, 1);
  assert.equal(target.hp, 84);

  game.updateWeaponRuntime(0.06);
  const followup = game.bullets.find(candidate => candidate.burstFollowup);
  Object.assign(followup, { x: target.x, y: target.y });
  game.handleBulletEnemyCollisions();
  metrics = currentEncounter(game).burstEffects;
  assert.equal(currentEncounter(game).attackEvents, 1);
  assert.equal(currentEncounter(game).shotsFired, 4);
  assert.equal(currentEncounter(game).weaponMetrics.burst.projectiles, 4);
  assert.equal(metrics.executionFollowupsFired, 1);
  assert.equal(metrics.doubleTapHits, 1);
  assert.equal(metrics.doubleTapDamage, 4);
  assert.equal(metrics.doubleTapKills, 0);
  assert.equal(target.hp, 80);
});

test.skip("legacy generated-Wave deterministic integration fixture (generator retained as historical coverage)", () => {
  function exercise(game) {
    game.start();
    const waves = [], checkpoints = [];
    for (let index = 0; index < 5; index++) {
      waves.push(plain(game.state.currentWave));
      game.listeners.keydown({ key: "d" });
      game.update(0.05);
      game.listeners.keyup({ key: "d" });
      game.listeners["canvas:mousemove"]({ clientX: 10, clientY: 10 });
      primaryAttack(game, 10, 10);
      game.update(0.025);
      game.enemies.length = 0;
      game.bullets.length = 0;
      game.enemies.push(enemy(game));
      game.bullets.push(bullet());
      game.handleBulletEnemyCollisions();
      if (game.state.isChoosingUpgrade) game.chooseUpgrade("2");
      finishWave(game);
      checkpoints.push(plain(game.state.runSettlementState.securedCheckpoint));
      game.update(4);
    }
    assert.equal(game.state.runPhase, "BOSS_ACTIVE");
    game.state.boss.x = 100; game.state.boss.y = 100;
    game.bullets.push(bullet({ damage: 100 }));
    game.handleBulletBossCollisions();
    game.completeBossEncounter();
    game.update(1.25); game.update(0);
    return plain({ player: game.player, weapon: game.weapon, state: game.state,
      enemies: game.enemies, bullets: game.bullets, keys: game.keys,
      waves, checkpoints, writes: game.writes, rngCalls: game.getRandomCalls() });
  }
  const normal = loadGame(), enabled = loadGame("?playtest=1");
  assert.deepEqual(exercise(enabled), exercise(normal));
  const run = lastRun(enabled);
  assert.equal(run.victory, true);
  assert.equal(run.encounters.length, 6);
  assert.equal(run.encounters.every(encounter => encounter.outcome === "clear"), true);
  for (const encounter of run.encounters) {
    assert.equal(typeof encounter.encounterElapsedTime, "number");
    assert.equal(encounter.actualClearTime, encounter.encounterElapsedTime);
    assert.equal(typeof encounter.clearTimeRatio, "number");
    assert.equal(encounter.clearTimeRatio,
      encounter.actualClearTime / encounter.analysis.expectedClearTime);
  }
});

test.skip("legacy regular Intermission timing telemetry (regular Intermission is superseded)", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.player.hp = 1;
  game.update(0.1);
  const before = plain(currentEncounter(game));
  assert.equal(before.minimumHpRatio, 0.2);
  assert.equal(before.timeAtOrBelow30PercentHp, 0.1);
  assert.equal(game.state.score, 0);
  game.setState({ isChoosingUpgrade: true }); game.update(60);
  assert.deepEqual(plain(currentEncounter(game)), before);
  game.setState({ isChoosingUpgrade: false });
  game.openAbandon(); game.update(120);
  assert.deepEqual(plain(currentEncounter(game)), before);
  game.closeAbandon();
  finishWave(game);
  const combatTime = current(game).totalActiveCombatTime;
  game.update(1.5);
  assert.equal(current(game).totalActiveCombatTime, combatTime);
  assert.equal(current(game).totalIntermissionTime, 1.5);
  game.openAbandon(); game.update(50);
  assert.equal(current(game).totalIntermissionTime, 1.5);
});

test.skip("legacy production Spawn Group telemetry (Spawn Groups are no longer production authority)", () => {
  const game = loadGame("?playtest=1"); game.start(); game.update(0);
  game.enemies.forEach(value => { value.speed = 0; });
  const runtime = game.state.waveRuntime;
  const nextIndex = runtime.nextSpawnGroupIndex;
  const delay = game.state.currentWave.spawnGroups[nextIndex].delay;
  game.update(delay - 0.25);
  assert.equal(currentEncounter(game).pressureBlockedTime, 0);
  assert.equal(currentEncounter(game).pressureBlockedEvents, 0);
  game.update(0.5); game.update(0.5);
  assert.equal(runtime.nextSpawnGroupIndex, nextIndex);
  assert.equal(currentEncounter(game).pressureBlockedTime, 0.75);
  assert.equal(currentEncounter(game).pressureBlockedEvents, 1);
  game.openAbandon(); game.update(30); game.closeAbandon();
  assert.equal(currentEncounter(game).pressureBlockedTime, 0.75);
  // The calibrated cap allows the atomic 4-Threat second Group to release while
  // exactly 2 Threat remains from the first Group.
  game.enemies.splice(0, 2);
  game.update(0);
  assert.equal(runtime.nextSpawnGroupIndex, nextIndex + 1);
  assert.equal(game.enemies.length, 6);
  const encounter = currentEncounter(game);
  assert.equal(encounter.actualLastGroupReleaseTime, runtime.elapsedTime);
  assert.equal(encounter.groupReleaseTimes.at(-1).groupIndex, nextIndex);
  assert.equal(encounter.peakActiveEnemyCount, 6);
  assert.equal(encounter.peakActiveThreat, 6);
  assert.equal(encounter.averageActiveEnemyCount, 4);
  assert.equal(encounter.averageActiveThreat, 4);
});

test("shot and successful hit hooks preserve collision results, kill credits and contact removals", () => {
  const game = loadGame("?playtest=1"); game.start();
  primaryAttack(game);
  assert.equal(game.bullets.length, 1);
  game.bullets.length = 0;
  game.enemies.push(enemy(game, { hp: 2 }));
  game.bullets.push(bullet()); game.handleBulletEnemyCollisions();
  assert.equal(game.enemies[0].hp, 1);
  assert.equal(game.state.score, 0);
  game.bullets.push(bullet()); game.handleBulletEnemyCollisions();
  assert.equal(game.enemies.length, 0);
  game.enemies.push(enemy(game, { type: "normal", x: game.player.x, y: game.player.y }));
  game.handlePlayerEnemyCollisions();
  const encounter = currentEncounter(game);
  assert.equal(encounter.attackEvents, 1);
  assert.equal(encounter.shotsFired, 1);
  assert.equal(encounter.bulletHits, 2);
  assert.equal(encounter.killsByEnemyType.normal, 1);
  assert.equal(encounter.nonKillRemovalsByEnemyType.normal, 1);
  assert.equal(encounter.damageTaken, 1);
  assert.equal(encounter.minimumHp, 4);
  assert.equal(encounter.minimumHpRatio, 0.8);
  assert.equal(game.state.score, 1);
  assert.equal(game.state.xp, 1);
  assert.equal(game.state.saveData.statistics.totalKills, 1);
});

test("fatal contact includes its removal before Death snapshot and finalizes only once", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.player.hp = 1;
  game.enemies.push(enemy(game, { x: game.player.x, y: game.player.y }));
  game.handlePlayerEnemyCollisions();
  const report = plain(lastRun(game)), encounter = report.encounters[0];
  assert.equal(report.endReason, "death");
  assert.equal(encounter.outcome, "death");
  assert.equal(encounter.nonKillRemovalsByEnemyType.normal, 1);
  assert.equal(encounter.killsByEnemyType.normal || 0, 0);
  assert.equal(encounter.damageTaken, 1);
  assert.equal(encounter.minimumHp, 0);
  assert.equal(encounter.endHp, 0);
  assert.equal(encounter.encounterElapsedTime, 0);
  assert.equal(encounter.actualClearTime, null);
  assert.equal(encounter.clearTimeRatio, null);
  const exported = JSON.parse(JSON.stringify(game.telemetry.getSessionReport()));
  assert.equal(exported.runs[0].encounters[0].actualClearTime, null);
  assert.equal(exported.runs[0].encounters[0].clearTimeRatio, null);
  assert.equal(game.state.score, 0);
  assert.equal(game.state.xp, 0);
  game.update(5); game.settleRun("death");
  assert.equal(session(game).runs.length, 1);
  assert.deepEqual(plain(lastRun(game)), report);
});

test.skip("legacy deferred empty-field Wave Clear integration (logical completion is immediate)", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.state.waveRuntime.nextSpawnGroupIndex = game.state.currentWave.spawnGroups.length;
  game.enemies.push(enemy(game)); game.bullets.push(bullet());
  game.setState({ xp: 4 }); game.update(0);
  assert.equal(game.state.isChoosingUpgrade, true);
  assert.notEqual(currentEncounter(game).outcome, "clear");
  game.update(45); game.listeners.keydown({ key: "1" }); game.update(0);
  const finished = plain(currentEncounter(game));
  assert.equal(finished.outcome, "clear");
  assert.equal(finished.playerLevelEnd, 2);
  assert.equal(typeof finished.encounterElapsedTime, "number");
  assert.equal(finished.actualClearTime, 0);
  assert.equal(typeof finished.clearTimeRatio, "number");
  game.update(1);
  assert.equal(current(game).encounters.length, 1);
  assert.deepEqual(plain(currentEncounter(game)), finished);
});

test("formal Upgrade choices record the selected displayed ID and resolved Weapon, Player and Build snapshots", () => {
  const game = loadGame("?playtest=1"); game.start();
  const selectedIds = [];
  let choiceRngCalls = 0;
  game.setUpgradeRng(() => { choiceRngCalls++; return 0.25; });

  for (let selection = 0; selection < 3; selection++) {
    game.setState({ xp: game.state.xpToNextLevel, isChoosingUpgrade: false });
    game.updateLevel();
    assert.equal(game.state.isChoosingUpgrade, true);
    assert.equal(game.choices.length, 3);
    assert.equal(new Set(game.choices.map(choice => choice.id)).size, 3);
    assert.equal(game.elements.upgradeChoices.children.length, 3);

    const index = selection % game.choices.length;
    const selected = game.choices[index];
    const offeredUpgradeIds = game.choices.map(choice => choice.id);
    const randomCallsBeforeSelection = game.getRandomCalls();
    const choiceRngCallsBeforeSelection = choiceRngCalls;
    selectedIds.push(selected.id);
    game.listeners.keydown({ key: String(index + 1), repeat: false });

    const entry = current(game).upgradeHistory.at(-1);
    assert.equal(entry.upgradeId, selected.id);
    assert.equal(entry.upgradeName, selected.name);
    assert.equal(entry.upgradeStack, game.context.RunBuild.getRewardRank(game.build, selected.id));
    assert.equal(entry.rewardCategory, selected.category);
    assert.deepEqual(plain(entry.weapon), plain(game.weapon));
    assert.deepEqual(plain(entry.build), plain(game.build));
    assert.deepEqual(plain(entry.player.weapon), plain(game.weapon));
    assert.deepEqual(plain(entry.player.build), plain(game.build));
    assert.equal(entry.player.playerSpeed, game.player.speed);
    assert.equal(entry.player.playerMaxHp, game.player.maxHp);
    assert.deepEqual(plain(current(game).upgradeChoiceHistory.at(-1)), {
      playerLevel: entry.playerLevel,
      offeredRewards: plain(offeredUpgradeIds.map(id => {
        const reward = game.context.RunBuild.REWARDS[id];
        return { id, category: reward.category, weaponId: reward.weaponId || null };
      })),
      selectedRewardId: selected.id,
      rewardRng: { seed: current(game).playerStart.rewardRng.seed, state: null }
    });
    assert.equal(game.getRandomCalls(), randomCallsBeforeSelection);
    assert.equal(choiceRngCalls, choiceRngCallsBeforeSelection);
  }

  const history = current(game).upgradeHistory;
  assert.equal(history.length, 3);
  assert.deepEqual(plain(history.map(entry => entry.upgradeId)), selectedIds);
  assert.equal(history.every(entry => Object.hasOwn(game.context.RunBuild.REWARDS, entry.upgradeId)), true);
  assert.equal(history.every(entry => entry.playerLevel >= 2), true);
  assert.equal(current(game).upgradeChoiceHistory.length, 3);
});

test("Split Shot records one attack event per discharge and projectile-level shots at both stacks", () => {
  const game = loadGame("?playtest=1"); game.start();

  game.presentUpgradeChoices(["split-shot", "vitality", "rapid-fire"]);
  assert.equal(game.elements.upgradeChoices.children.length, 3);
  assert.equal(game.bullets.length, 0);
  game.elements.upgradeChoices.children[0].eventListeners.click();
  assert.equal(game.bullets.length, 0);
  assert.equal(game.weapon.projectileCount, 2);
  assert.equal(game.weapon.damage, 1.5);

  primaryAttack(game);
  let encounter = currentEncounter(game);
  assert.equal(encounter.attackEvents, 1);
  assert.equal(encounter.shotsFired, 2);
  assert.equal(game.bullets.length, 2);
  assert.equal(current(game).upgradeHistory[0].upgradeId, "split-shot");
  assert.equal(current(game).upgradeHistory[0].build.sharedUpgrades["split-shot"], 1);
  assert.deepEqual(plain(current(game).upgradeHistory[0].player.weapon), plain(game.weapon));

  game.bullets.length = 0;
  game.updateWeaponRuntime(1);
  game.presentUpgradeChoices(["split-shot", "heavy-shot", "swift-feet"]);
  game.listeners.keydown({ key: "1", repeat: false });
  assert.equal(game.weapon.projectileCount, 3);
  assert.equal(game.weapon.damage, 1.3);

  primaryAttack(game);
  encounter = currentEncounter(game);
  assert.equal(encounter.attackEvents, 2);
  assert.equal(encounter.shotsFired, 5);
  assert.equal(game.bullets.length, 3);
  const secondUpgrade = current(game).upgradeHistory.at(-1);
  assert.equal(secondUpgrade.upgradeId, "split-shot");
  assert.equal(secondUpgrade.upgradeStack, 2);
  assert.equal(secondUpgrade.build.sharedUpgrades["split-shot"], 2);
  assert.deepEqual(plain(secondUpgrade.weapon), plain(game.weapon));
  assert.deepEqual(plain(secondUpgrade.player.weapon), plain(game.weapon));
});

test("Abandon records the partial current Wave while observing the exact secured-checkpoint Settlement", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.enemies.push(enemy(game)); game.bullets.push(bullet());
  game.handleBulletEnemyCollisions(); finishWave(game);
  const checkpoint = plain(game.state.runSettlementState.securedCheckpoint);
  game.enemies.push(enemy(game)); game.bullets.push(bullet());
  game.handleBulletEnemyCollisions();
  finishByAbandon(game);
  const run = lastRun(game);
  assert.equal(run.endReason, "abandon");
  assert.equal(run.encounters.length, 2);
  assert.equal(run.encounters[1].outcome, "abandon");
  assert.equal(run.encounters[1].killsByEnemyType.normal, 1);
  assert.equal(run.encounters[1].encounterElapsedTime, 0);
  assert.equal(run.encounters[1].actualClearTime, null);
  assert.equal(run.encounters[1].clearTimeRatio, null);
  assert.equal(game.state.runSettlementState.score, 2);
  assert.equal(game.state.lastSettlement.finalScore, 1);
  assert.deepEqual(plain(game.state.runSettlementState.securedCheckpoint), checkpoint);
  assert.equal(run.settlement.settlementSource, "secured-checkpoint");
  assert.deepEqual(plain(run.settlement.result), plain(game.state.lastSettlement));
  assert.deepEqual(plain(run.settlement.securedCheckpoint), checkpoint);
});

test("early Abandon has a report and preserves the absence of a secured Settlement", () => {
  const game = loadGame("?playtest=1"); game.start();
  finishByAbandon(game);
  assert.equal(game.state.lastSettlement, null);
  assert.equal(lastRun(game).endReason, "abandon");
  assert.equal(lastRun(game).encounters[0].outcome, "abandon");
  assert.equal(lastRun(game).settlement.result, null);
  assert.equal(game.state.saveData.progression.points, 0);
});

test("Boss has a separate encounter, preserves the 15-second reference, and pauses with gameplay", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.startBossEncounter();
  game.state.boss.speed = 0;
  game.update(0.5);
  const before = plain(currentEncounter(game));
  game.setState({ isChoosingUpgrade: true }); game.update(60);
  assert.deepEqual(plain(currentEncounter(game)), before);
  game.setState({ isChoosingUpgrade: false });
  game.state.boss.x = 100; game.state.boss.y = 100;
  game.bullets.push(bullet({ damage: 100 })); game.handleBulletBossCollisions();
  game.completeBossEncounter(); game.completeBossEncounter();
  const encounter = currentEncounter(game);
  assert.equal(encounter.type, "boss");
  assert.equal(encounter.battlefieldId, "stage-1-field-a");
  assert.equal(encounter.bossId, "boss-1");
  assert.equal(encounter.templateId, undefined);
  assert.equal(encounter.analysis.expectedClearTime, 15);
  assert.equal(encounter.encounterElapsedTime, 0.5);
  assert.equal(encounter.actualClearTime, 0.5);
  assert.equal(encounter.clearTimeRatio, 0.5 / 15);
  assert.equal(encounter.bulletHits, 1);
  assert.equal(encounter.outcome, "clear");
  assert.equal(current(game).encounters.length, 2);

  const abandoned = loadGame("?playtest=1"); abandoned.start();
  abandoned.startBossEncounter();
  abandoned.state.boss.speed = 0;
  abandoned.update(0.4); finishByAbandon(abandoned);
  const unfinishedBoss = lastRun(abandoned).encounters.at(-1);
  assert.equal(unfinishedBoss.type, "boss");
  assert.equal(unfinishedBoss.outcome, "abandon");
  assert.equal(unfinishedBoss.encounterElapsedTime, 0.4);
  assert.equal(unfinishedBoss.actualClearTime, null);
  assert.equal(unfinishedBoss.clearTimeRatio, null);
});

test("Boss telemetry counts entered Charges and only damaging Charge contacts", () => {
  const game = loadGame("?playtest=1"); game.start();
  game.startBossEncounter();
  game.state.boss.x = 200;
  game.state.boss.y = 200;
  game.state.boss.speed = 0;
  game.player.x = 500;
  game.player.y = 200;
  const randomCallsBeforeCycle = game.getRandomCalls();

  game.update(2.5);
  assert.equal(game.state.bossRuntime.phase, "TELEGRAPH");
  assert.equal(currentEncounter(game).chargeAttempts, 0);
  game.update(0.65);
  assert.equal(game.state.bossRuntime.phase, "CHARGE");
  assert.equal(currentEncounter(game).chargeAttempts, 1);
  assert.equal(currentEncounter(game).chargeContacts, 0);
  assert.equal(game.getRandomCalls(), randomCallsBeforeCycle);

  game.state.boss.x = game.player.x;
  game.state.boss.y = game.player.y;
  const hpBefore = game.player.hp;
  game.update(0);
  assert.equal(game.player.hp, hpBefore - 1);
  assert.equal(currentEncounter(game).chargeContacts, 1);
  game.update(0);
  assert.equal(game.player.hp, hpBefore - 1);
  assert.equal(currentEncounter(game).chargeContacts, 1);
});

test("Settlement observes the pipeline result once and telemetry never enters persistent Save", () => {
  let settlementCalls = 0;
  const game = loadGame("?playtest=1", { beforeGame(context) {
    const original = context.RunSettlement.calculateSettlement;
    context.RunSettlement = { ...context.RunSettlement,
      calculateSettlement(...args) {
        settlementCalls++;
        return { ...original(...args), observedTestMarker: "pipeline-result" };
      }
    };
  } });
  game.start(); game.takeDamage(5);
  assert.equal(settlementCalls, 1);
  const run = lastRun(game);
  assert.equal(run.settlement.result.observedTestMarker, "pipeline-result");
  assert.deepEqual(plain(run.settlement.result), plain(game.state.lastSettlement));
  game.settleRun("death");
  assert.equal(settlementCalls, 1);
  assert.equal(game.writes.every(([key]) => ["canva-war-save", "canva-war-enemy-discovery-v1"].includes(key)), true);
  for (const [key, value] of game.writes) {
    if (key !== "canva-war-save") {
      assert.deepEqual(Object.keys(JSON.parse(value)).sort(), ["discovered", "version"]);
      continue;
    }
    const save = JSON.parse(value);
    assert.deepEqual(Object.keys(save).sort(), ["progression", "statistics", "unlocks", "version"]);
    assert.equal(/telemetry|runSequence|playtest|upgradeHistory|upgradeChoiceHistory/.test(value), false);
  }
});

test("completed Run snapshots and exported JSON remain stable through New Runs", () => {
  const game = loadGame("?playtest=1"); game.start(); game.takeDamage(5);
  const first = plain(lastRun(game));
  const exported = lastRun(game);
  exported.finalPlayerHp = 999;
  exported.encounters[0].analysis.expectedClearTime = 999;
  game.listeners["resultsReturnButton:click"]();
  game.start();
  game.presentUpgradeChoices(["heavy-shot", "rapid-fire", "vitality"]);
  game.chooseUpgrade("1");
  assert.equal(game.weapon.damage, 3);
  finishByAbandon(game);
  assert.equal(session(game).runs.length, 2);
  assert.equal(current(game).completed, true);
  assert.deepEqual(plain(session(game).runs[0]), first);
  assert.equal(session(game).runs[1].runSequence, 2);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(session(game))));
});

test("telemetry observer and context-construction failures cannot stop gameplay or Settlement", () => {
  const game = loadGame("?playtest=1", { beforeGame(context) {
    const original = context.PlaytestTelemetry.createTelemetry;
    context.PlaytestTelemetry = { ...context.PlaytestTelemetry, createTelemetry(...args) {
      return { ...original(...args),
        recordEncounterFrame() { throw new Error("broken observer"); },
        finishRun() { throw new Error("broken finalizer"); }
      };
    } };
  } });
  game.start();
  assert.doesNotThrow(() => game.observeTelemetry("recordDamage", () => { throw new Error("broken context"); }));
  game.keys.d = true;
  assert.doesNotThrow(() => game.update(0.1));
  assert.equal(game.player.x, 804);
  assert.doesNotThrow(() => game.takeDamage(5));
  assert.equal(game.state.isGameOver, true);
  assert.notEqual(game.state.lastSettlement, null);
  assert.equal(JSON.parse(game.storage.get("canva-war-save")).progression.points, game.state.saveData.progression.points);
  assert.equal(game.warnings.length > 0, true);
});

test("new Wave Introduction freezes time and completes before unlocked Types can spawn", () => {
  const game = loadGame("?playtest=1"); game.start({ discoverAll: false });
  game.startWave(1);
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  assert.equal(game.state.encounterController.pendingReservations.length, 0);
  assert.equal(game.enemies.some(candidate => ["tank", "gunner"].includes(candidate.type)), false);
  game.update(0);
  assert.equal(game.state.runPhase, "INTRODUCTION_ACTIVE");
  assert.equal(game.state.currentEnemyIntroduction.type, "tank");
  const elapsed = game.state.waveRuntime.elapsedTime;
  game.update(99);
  assert.equal(game.state.waveRuntime.elapsedTime, elapsed);
  game.dismissEnemyIntroduction();
  assert.equal(game.state.runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.state.currentEnemyIntroduction.type, "gunner");
  game.dismissEnemyIntroduction();
  assert.equal(game.state.runPhase, "WAVE_ACTIVE");
  assert.equal(game.state.encounterController.pendingReservations.length, 0);
});

test("Continuous Encounter telemetry exposes Fill, placement, lifecycle, credits and immutable Progress fields", () => {
  const game = loadGame("?playtest=1"); game.start(); game.update(0.2);
  const encounter = currentEncounter(game);
  for (const key of ["visibleFill", "spawnReservedFill", "returnReservedFill", "reservedFill", "projectedFill",
    "spawnCreditNormal", "spawnCreditComing", "spawnPlacementAttempts", "spawnPlacementFailures",
    "enteringEnemyCount", "nearOffscreenEnemyCount", "returningEnemyCount", "N_ref", "K_target",
    "currentWaveProgress", "settlingDuration", "waveProgressReadinessStableTime",
    "reservedEnemyCount", "placementRetryCount", "enemyEnemyOverlapEvents",
    "enemyEnemySeparationCorrections", "maxEnemyEnemyPenetration"]) {
    assert.equal(typeof encounter[key], "number", key);
  }
  assert.ok(encounter.spawnPlacementAttempts > 0);
  assert.ok(encounter.spawnReservedFill > 0);
  assert.equal(Array.isArray(encounter.spawnTypeHistory), true);
  assert.equal(typeof encounter.spawnPlacementFailureReason, "object");
  assert.equal(typeof encounter.lifecycleCounts, "object");
  assert.equal(typeof encounter.waveProgressReadinessBlockedReason, "string");
  for (const key of ["bursts", "rangeBlockedTime", "losBlockedTime", "telegraphs", "telegraphCancels"]) {
    assert.equal(typeof encounter.gunner[key], "number", key);
  }
  assert.equal(typeof encounter.selectedType, "string");
  assert.equal(typeof encounter.preferredDistanceTag, "string");
});
