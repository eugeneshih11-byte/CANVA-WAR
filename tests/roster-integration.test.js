const assert = require("node:assert/strict");
const test = require("node:test");
require("../encounters.js");
require("../battlefields.js");
const Continuous = require("../continuous-encounter.js");
const Planner = require("../roster-planner.js");
const RunDefinitions = require("../run-definitions.js");
const Integration = require("../roster-integration.js");

const catalog = globalThis.Encounters.ENEMIES;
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
