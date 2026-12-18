const assert = require("node:assert/strict");
const test = require("node:test");
require("../encounters.js");
require("../battlefields.js");
const Continuous = require("../continuous-encounter.js");
const Planner = require("../roster-planner.js");
const RunDefinitions = require("../run-definitions.js");
const Integration = require("../roster-integration.js");

const catalog = globalThis.Encounters.ARCADE_ENEMIES;
const stage = globalThis.Encounters.STAGES[0];
const create = (seed = 785540978, overrides = {}) => Integration.createAttemptPlan({
  catalog, stageDefinition: stage, continuous: Continuous, planner: Planner, seed, ...overrides
});

test("roster integration requires both explicit Playtest flags", () => {
  assert.equal(Integration.isEnabled(""), false);
  assert.equal(Integration.isEnabled("?playtest=1"), false);
  assert.equal(Integration.isEnabled("?rosterPlan=1"), false);
  assert.equal(Integration.isEnabled("?playtest=1&rosterPlan=1"), true);
  assert.equal(Integration.isEnabled("?rosterPlan=1&playtest=1"), true);
  assert.equal(Integration.isMultiStageEnabled("?playtest=1&rosterPlan=1"), false);
  assert.equal(Integration.isMultiStageEnabled("?playtest=1&multiStage=1"), false);
  assert.equal(Integration.isMultiStageEnabled("?playtest=1&rosterPlan=1&multiStage=1"), true);
  assert.equal(Integration.isStageRewardEnabled("?playtest=1&rosterPlan=1&multiStage=1"), false);
  assert.equal(Integration.isStageRewardEnabled("?playtest=1&rosterPlan=1&stageReward=1"), false);
  assert.equal(Integration.isStageRewardEnabled(
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1"), true);
  for (const search of ["", "?playtest=1", "?playtest=1&rosterPlan=1",
    "?playtest=1&rosterPlan=1&multiStage=1"]) {
    assert.equal(Integration.isSurvivabilityEnabled(search), false);
  }
  assert.equal(Integration.isSurvivabilityEnabled(
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1"), true);
  for (const search of ["", "?playtest=1", "?playtest=1&rosterPlan=1",
      "?playtest=1&rosterPlan=1&multiStage=1"]) {
    assert.equal(Integration.isThreeStageEnabled(`${search}&threeStage=1`), false);
  }
  assert.equal(Integration.isThreeStageEnabled(
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1"), false);
  assert.equal(Integration.isThreeStageEnabled(
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&threeStage=1"), true);
  const stageTwoSearch = "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&threeStage=1";
  assert.equal(Integration.isStageTwoCombatEnabled(stageTwoSearch), false);
  assert.equal(Integration.isStageTwoCombatEnabled(`${stageTwoSearch}&stage2Combat=1`), true);
  assert.equal(Integration.isStageTwoCombatEnabled("?playtest=1&stage2Combat=1"), false);
  assert.equal(Integration.isStageTwoBossEnabled(stageTwoSearch), false);
  assert.equal(Integration.isStageTwoBossEnabled(`${stageTwoSearch}&stage2Boss=1`), false);
  assert.equal(Integration.isStageTwoBossEnabled(`${stageTwoSearch}&stage2Combat=1&stage2Boss=1`), true);
  assert.equal(Integration.isStageTwoBossEnabled("?stage2Boss=1"), false);
});

test("Relay Marshal fixture changes only the Stage 2 Boss and validates its live runtime", () => {
  const baseline = Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
    { stageTwoCombat: true });
  const fixture = Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
    { stageTwoCombat: true, stageTwoBoss: true });
  assert.deepEqual(fixture.runtimeStages.map(entry => entry.boss),
    ["boss-1", "boss-2-relay-marshal", "boss-1"]);
  assert.deepEqual(fixture.runtimeStages.map(entry => entry.id),
    baseline.runtimeStages.map(entry => entry.id));
  assert.deepEqual(fixture.registry.stages["stage-2-technical"].eligibleEnemyIds,
    baseline.registry.stages["stage-2-technical"].eligibleEnemyIds);
  assert.equal(fixture.registry.stages["stage-2-technical"].bossId, "boss-2-relay-marshal");
  const options = { catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner,
    runDefinitions: RunDefinitions, seed: 785540978 };
  const prior = Integration.createThreeStageTechnicalPlan({ ...options, fixture: baseline });
  const plan = Integration.createThreeStageTechnicalPlan({ ...options, fixture });
  assert.deepEqual(plan.runRoster, prior.runRoster);
  assert.deepEqual(plan.stages, prior.stages);
  assert.equal(plan.definitionVersion, "stage2-combat-boss2-v1");
  assert.notEqual(plan.planId, prior.planId);
  const incompatibleBosses = { ...options.bosses,
    "boss-2-relay-marshal": { ...options.bosses["boss-2-relay-marshal"],
      relayCycle: { ...options.bosses["boss-2-relay-marshal"].relayCycle, shotSpacing: 0 } } };
  assert.throws(() => Integration.createThreeStageTechnicalPlan({ ...options,
    fixture, bosses: incompatibleBosses }), error => error.code === "UNSUPPORTED_BOSS_RUNTIME");
  assert.throws(() => Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
    { stageTwoBoss: true }), error => error.code === "INVALID_STAGE_TWO_BOSS_CONFIG");
});

test("capacity Stage 1 adapter replays the existing 4/4/5 fixture for the manual A/B seeds", () => {
  for (const seed of [785540978, 6, 8]) {
    const options = { stageDefinition: stage, catalog,
      battlefields: globalThis.Battlefields.DEFINITIONS, bosses: globalThis.Encounters.BOSSES,
      continuous: Continuous, planner: Planner, runDefinitions: RunDefinitions, seed };
    const first = Integration.createCapacityStageOnePlan(options);
    const replay = Integration.createCapacityStageOnePlan(options);
    assert.deepEqual(first, replay);
    assert.equal(first.seed, seed);
    assert.equal(first.policyVersion, Planner.CAPACITY_ROSTER_POLICY);
    assert.equal(first.stages[0].stageId, stage.id);
    assert.deepEqual(first.stages.map(item => item.roster.length), [4, 4, 5]);
    assert.deepEqual(first.stages.map(item => item.waveEligibility.map(types => types.length)),
      [[2, 2, 3, 4, 4], [2, 2, 3, 4, 4], [3, 3, 4, 5, 5]]);
  }
});

test("three-Stage technical fixture uses formal registry and preflights every live Stage", () => {
  const fixture = Integration.createThreeStageTechnicalFixture(stage, RunDefinitions);
  const options = { fixture, catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner,
    runDefinitions: RunDefinitions, seed: 785540978 };
  const plan = Integration.createThreeStageTechnicalPlan(options);
  assert.deepEqual(Integration.createThreeStageTechnicalPlan(options), plan);
  assert.equal(fixture.registry.runs[fixture.runId].stageIds.length, 3);
  assert.deepEqual(plan.stages.map(entry => entry.stageId),
    fixture.runtimeStages.map(definition => definition.id));
  assert.equal(plan.definitionVersion, "1");
  assert.ok(plan.planId.startsWith(`${fixture.runId}@1-`));
  assert.ok(Object.isFrozen(plan));
  plan.stages.forEach((entry, index) => {
    assert.equal(entry.waveEligibility.length, fixture.runtimeStages[index].waveCount);
    entry.waveEligibility.forEach(types => assert.ok(types.every(type => entry.roster.includes(type))));
  });
  const incompatibleBosses = { ...options.bosses,
    "boss-1": { ...options.bosses["boss-1"], adds: ["normal"] } };
  assert.throws(() => Integration.createThreeStageTechnicalPlan({ ...options,
    bosses: incompatibleBosses }), error => error.code === "UNSUPPORTED_BOSS_RUNTIME");
});

test("opt-in Stage 2 combat schedule preserves the seeded Stage 1 and 3 technical plans", () => {
  const options = { catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner,
    runDefinitions: RunDefinitions, seed: 785540978 };
  const baseline = Integration.createThreeStageTechnicalPlan({ ...options,
    fixture: Integration.createThreeStageTechnicalFixture(stage, RunDefinitions) });
  const fixture = Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
    { stageTwoCombat: true });
  const authored = Integration.createThreeStageTechnicalPlan({ ...options, fixture });
  assert.deepEqual(Integration.createThreeStageTechnicalPlan({ ...options, fixture }), authored);
  assert.deepEqual(authored.runRoster, baseline.runRoster);
  assert.deepEqual(authored.stages[0], baseline.stages[0]);
  assert.deepEqual(authored.stages[2], baseline.stages[2]);
  assert.deepEqual(authored.stages[1].waveEligibility, [
    ["normal", "gunner"],
    ["normal", "gunner", "denier"],
    ["normal", "gunner", "denier", "support"],
    ["normal", "gunner", "denier", "support", "fast"],
    ["normal", "gunner", "denier", "support", "fast"]
  ]);
  assert.notEqual(authored.planId, baseline.planId);
  assert.equal(authored.experimentId, "stage2-combat-v1");
  assert.equal(Object.isFrozen(authored.stages[1].waveEligibility[0]), true);
  assert.equal(authored.stages[1].waveEligibility[1].includes("support"), false);
  assert.equal(authored.stages[1].waveEligibility[2].includes("denier"), true);
  const alternative = Integration.createThreeStageTechnicalPlan({ ...options,
    fixture, seed: 7 });
  assert.ok(alternative.runRoster.includes("denier"));
  assert.deepEqual(alternative.stages[1].waveEligibility, authored.stages[1].waveEligibility);
  assert.deepEqual(Integration.createThreeStageTechnicalPlan({ ...options,
    fixture, seed: 7 }), alternative);
});

test("authored Stage 2 fallback covers its Run roster and retains Stage 3 Fill preflight", () => {
  const fixture = Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
    { stageTwoCombat: true });
  const options = { fixture, catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner,
    runDefinitions: RunDefinitions };
  for (const seed of [0, 7, 14, 785540978]) {
    const plan = Integration.createThreeStageTechnicalPlan({ ...options, seed });
    assert.deepEqual(plan.stages[1].waveEligibility.map(types => types.length),
      [2, 3, 4, 5, 5], `seed ${seed}`);
    assert.ok(plan.stages[1].roster.every(type => plan.runRoster.includes(type)), `seed ${seed}`);
    const covered = new Set(plan.stages.flatMap(stage => stage.roster));
    assert.ok(plan.runRoster.every(type => covered.has(type)), `seed ${seed}`);
  }
  assert.throws(() => Integration.createThreeStageTechnicalPlan({ ...options,
    seed: 15 }), error => error.code === "INSUFFICIENT_FILL_CAPACITY" &&
      error.details.stageId === "stage-3-technical");
});

test("technical two-Stage planning validates both runtime Stages and derives stable Stage seeds", () => {
  const stages = Integration.createTechnicalStages(stage);
  const options = { catalog, stageDefinitions: stages, continuous: Continuous, planner: Planner,
    seed: 785540978, experiment: Integration.MULTI_STAGE_EXPERIMENT };
  const first = Integration.createAttemptPlan(options);
  const second = Integration.createAttemptPlan(options);
  assert.deepEqual(first, second);
  assert.equal(first.stageOne, first.stages[0]);
  assert.equal(first.stageTwo, first.stages[1]);
  assert.notDeepEqual(first.stageOne.roster, first.stageTwo.roster);
  assert.equal(first.stageTwo.waveEligibility.length, stages[1].waveCount);
  first.stageTwo.waveEligibility.forEach(types => {
    assert.ok(types.every(type => first.stageTwo.roster.includes(type)));
  });
  assert.equal(Integration.deriveStageSeed(first.seed, stages[0].id, 0), first.seed);
  assert.equal(Integration.deriveStageSeed(first.seed, stages[1].id, 1), 1828864364);
});

test("fixed seed produces one stable, spawn-compatible Stage 1 plan", () => {
  const first = create();
  const second = create();
  assert.deepEqual(first, second);
  assert.equal(first.planId, second.planId);
  assert.equal(first.seed, 785540978);
  assert.equal(first.stageOne.stageId, "stage-1");
  assert.equal(first.stageOne.waveEligibility.length, stage.waveCount);
  const roster = new Set(first.stageOne.roster);
  first.stageOne.waveEligibility.forEach((types, waveIndex) => {
    assert.ok(types.length >= 2);
    assert.ok(types.every(type => roster.has(type) && catalog[type]));
    const legal = Continuous.legalTypes({ definitions: catalog, types, enemies: [], projectedFill: 0 });
    assert.deepEqual(legal, types);
    if (waveIndex > 0) {
      assert.ok(first.stageOne.waveEligibility[waveIndex - 1].every(type => types.includes(type)));
    }
  });
});

test("planning consumes none of the Continuous Encounter RNG streams", () => {
  const planned = Continuous.createController({ waveCount: 5, seed: 91 });
  const untouched = Continuous.createController({ waveCount: 5, seed: 91 });
  create(91);
  Integration.createThreeStageTechnicalPlan({
    fixture: Integration.createThreeStageTechnicalFixture(stage, RunDefinitions,
      { stageTwoCombat: true }), catalog,
    battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous,
    planner: Planner, runDefinitions: RunDefinitions, seed: 7
  });
  assert.equal(planned.typeRng(), untouched.typeRng());
  assert.equal(planned.positionRng(), untouched.positionRng());
  assert.equal(planned.comingRng(), untouched.comingRng());
});

test("invalid plans fail explicitly without a catalog fallback", () => {
  const invalidExperiment = {
    id: "invalid-fill",
    run: { id: "invalid", rosterSize: 3, strictGlobalSubset: true },
    stages: [
      { id: "stage-1", eligibleEnemyIds: ["artillery"], minRosterSize: 1, maxRosterSize: 1,
        waveCount: 5, progressiveWaves: true },
      { id: "stage-2", minRosterSize: 1, maxRosterSize: 1 },
      { id: "stage-3", minRosterSize: 1, maxRosterSize: 1 }
    ]
  };
  assert.throws(() => create(1, { experiment: invalidExperiment }), error =>
    error instanceof Integration.RosterIntegrationError && error.code === "INSUFFICIENT_FILL_CAPACITY" &&
    Array.isArray(error.details.types) && error.details.types.length === 1);
});

test("technical Wave pools that cannot reach Continuous Encounter Fill fail before play", () => {
  const stages = Integration.createTechnicalStages(stage);
  const experiment = { ...Integration.MULTI_STAGE_EXPERIMENT, stages:
    Integration.MULTI_STAGE_EXPERIMENT.stages.map((definition, index) => ({ ...definition,
      ...(index === 1 ? { minimumWaveRosterSize: 2 } : {}) })) };
  assert.throws(() => create(785540978, { stageDefinitions: stages, experiment }), error =>
    error instanceof Integration.RosterIntegrationError &&
    error.code === "INSUFFICIENT_FILL_CAPACITY" &&
    error.details.stageId === "stage-2-technical" &&
    Array.isArray(error.details.types) &&
    Number.isFinite(error.details.maximumFill));
});

test("live legality keeps mechanic caps inside the planned pool", () => {
  const plan = create(47);
  const types = Integration.waveEligibility(plan, "stage-1", 4);
  const cappedType = types.find(type => Number.isFinite(Continuous.CALIBRATION.mechanicCaps[type]));
  if (!cappedType) return;
  const definition = catalog[cappedType];
  const enemies = Array.from({ length: Continuous.CALIBRATION.mechanicCaps[cappedType] }, () => ({
    type: cappedType, hp: 1, lifecycle: Continuous.LIFECYCLES.ACTIVE,
    width: definition.stats.width, height: definition.stats.height
  }));
  const legal = Continuous.legalTypes({ definitions: catalog, types, enemies, projectedFill: 0 });
  assert.equal(legal.includes(cappedType), false);
  assert.ok(legal.every(type => types.includes(type)));
});
