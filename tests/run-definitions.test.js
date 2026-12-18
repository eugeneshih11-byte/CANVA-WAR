const assert = require("node:assert/strict");
const test = require("node:test");
require("../battlefields.js");
require("../encounters.js");
const Continuous = require("../continuous-encounter.js");
const Planner = require("../roster-planner.js");
const Integration = require("../roster-integration.js");
const Definitions = require("../run-definitions.js");

const catalog = globalThis.Encounters.ARCADE_ENEMIES;
const battlefields = globalThis.Battlefields.DEFINITIONS;
const bosses = globalThis.Encounters.BOSSES;
const allIds = Object.keys(catalog);
const stageOne = globalThis.Encounters.STAGES[0];

// Test content only. The repository has no authored Stage 2/3 or Boss 2/3 yet.
const stage = (id, eligibleEnemyIds, size, minimumWaveRosterSize) => ({
  id, battlefieldId: stageOne.battlefieldId, bossId: stageOne.boss,
  waveCount: stageOne.waveCount, eligibleEnemyIds,
  minRosterSize: size, maxRosterSize: size, progressiveWaves: true,
  minimumWaveRosterSize, mechanics: stageOne.mechanics,
  enemyScaling: stageOne.enemyScaling
});
const stages = [
  stage("fixture-stage-1", ["normal", "fast", "tank", "gunner"], 3, 2),
  stage("fixture-stage-2", allIds, 4, 4),
  stage("fixture-stage-3", allIds, 4, 4)
];
const run = {
  id: "fixture-run-1", version: "1", stageIds: stages.map(item => item.id),
  eligibleEnemyIds: allIds, rosterSize: 7,
  strictGlobalSubset: true, requireCoverage: true
};
const registryOf = (selectedRun = run, selectedStages = stages) =>
  Definitions.createRegistry({ runs: [selectedRun], stages: selectedStages });
const planFor = (registry = registryOf(), seed = 785540978, overrides = {}) =>
  Definitions.preflightAttempt({ registry, runId: run.id, catalog, battlefields,
    bosses, continuous: Continuous, planner: Planner, seed, ...overrides });
const hasCode = (code, rule) => error => error instanceof Definitions.RunDefinitionError &&
  error.code === code && (rule === undefined || error.details.rule === rule ||
    error.details.causeDetails?.rule === rule);

test("three-Stage test definitions preflight into one immutable versioned Attempt plan", () => {
  const registry = registryOf();
  const result = planFor(registry);
  const { plan } = result;
  assert.ok(Object.isFrozen(registry) && Object.isFrozen(registry.runs[run.id]));
  assert.ok(Object.isFrozen(result) && Object.isFrozen(plan) && Object.isFrozen(plan.stages));
  assert.equal(plan.runId, run.id);
  assert.equal(plan.definitionVersion, "1");
  assert.match(plan.planId, /^fixture-run-1@1-[0-9a-f]{8}$/);
  assert.equal(result.stages.length, 3);
  assert.deepEqual(result.stages.map(item => item.id), run.stageIds);
  assert.equal(result.stages.at(-1).id, "fixture-stage-3");
  assert.equal(plan.runRoster.length, run.rosterSize);
  assert.ok(plan.runRoster.length < allIds.length);
  const covered = new Set();
  plan.stages.forEach((entry, index) => {
    assert.equal(entry.stageId, stages[index].id);
    assert.equal(entry.roster.length, stages[index].minRosterSize);
    assert.ok(entry.roster.length < plan.runRoster.length);
    assert.ok(entry.roster.every(id => plan.runRoster.includes(id) &&
      stages[index].eligibleEnemyIds.includes(id)));
    entry.roster.forEach(id => covered.add(id));
    assert.equal(entry.waveEligibility.length, stages[index].waveCount);
    assert.deepEqual(entry.waveEligibility.at(-1), entry.roster.slice().sort());
    entry.waveEligibility.forEach((pool, waveIndex) => {
      assert.ok(pool.every(id => entry.roster.includes(id)));
      if (waveIndex) assert.ok(entry.waveEligibility[waveIndex - 1]
        .every(id => pool.includes(id)));
    });
  });
  assert.deepEqual([...covered].sort(), plan.runRoster.slice().sort());
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
});

test("planning is deterministic, insensitive to catalog order, and changes identity with version", () => {
  const registry = registryOf();
  const first = planFor(registry);
  assert.deepEqual(planFor(registry).plan, first.plan);
  const reversedCatalog = Object.fromEntries(Object.entries(catalog).reverse());
  assert.deepEqual(planFor(registry, 785540978, { catalog: reversedCatalog }).plan, first.plan);
  const reversedPools = registryOf({ ...run, eligibleEnemyIds: [...allIds].reverse() },
    stages.map(item => ({ ...item, eligibleEnemyIds: [...item.eligibleEnemyIds].reverse() })));
  assert.deepEqual(planFor(reversedPools).plan, first.plan);
  const revised = planFor(registryOf({ ...run, version: "2" })).plan;
  assert.deepEqual(revised.stages, first.plan.stages);
  assert.deepEqual(revised.runRoster, first.plan.runRoster);
  assert.notEqual(revised.planId, first.plan.planId);
});

test("planner mapping does not mutate inputs or consume any gameplay RNG", () => {
  const before = JSON.stringify({ run, stages, catalog });
  const registry = registryOf();
  const original = Continuous.createController({ waveCount: 5, seed: 42 });
  const untouched = Continuous.createController({ waveCount: 5, seed: 42 });
  const oldRandom = Math.random;
  Math.random = () => { throw new Error("preflight must not use global RNG"); };
  try {
    const input = Definitions.toPlannerInput({ registry, runId: run.id, catalog, seed: 42 });
    assert.equal(input.requireCoverage, true);
    assert.deepEqual(input.stages.map(item => item.id), run.stageIds);
    planFor(registry, 42);
  } finally { Math.random = oldRandom; }
  assert.equal(JSON.stringify({ run, stages, catalog }), before);
  assert.equal(original.typeRng(), untouched.typeRng());
  assert.equal(original.positionRng(), untouched.positionRng());
  assert.equal(original.comingRng(), untouched.comingRng());
  const experimentalBefore = Integration.createAttemptPlan({ catalog,
    stageDefinition: stageOne, continuous: Continuous, planner: Planner, seed: 785540978 });
  planFor(registry);
  const experimentalAfter = Integration.createAttemptPlan({ catalog,
    stageDefinition: stageOne, continuous: Continuous, planner: Planner, seed: 785540978 });
  assert.equal(experimentalAfter.planId, experimentalBefore.planId);
});

test("registry rejects duplicate, unknown and malformed ordered Stage references", () => {
  assert.throws(() => registryOf({ ...run, stageIds: [] }), hasCode("EMPTY_POOL"));
  assert.throws(() => registryOf({ ...run, stageIds: [stages[0].id, stages[0].id] }),
    hasCode("DUPLICATE_ID"));
  assert.throws(() => registryOf({ ...run, stageIds: [stages[0].id, "missing"] }),
    hasCode("UNKNOWN_STAGE"));
  assert.throws(() => registryOf(run, [...stages, stages[0]]), hasCode("DUPLICATE_ID"));
  assert.throws(() => Definitions.createRegistry({ runs: [run, run], stages }),
    hasCode("DUPLICATE_ID"));
  assert.throws(() => planFor(registryOf(), 1, { runId: "missing" }), hasCode("UNKNOWN_RUN"));
});

test("explicit pools, sizes, subset and coverage are validated before play", () => {
  assert.throws(() => registryOf({ ...run, eligibleEnemyIds: undefined }), hasCode("EMPTY_POOL"));
  assert.throws(() => registryOf(run, [{ ...stages[0], eligibleEnemyIds: undefined },
    ...stages.slice(1)]), hasCode("EMPTY_POOL"));
  assert.throws(() => registryOf(run, [{ ...stages[0], eligibleEnemyIds: ["normal", "fast", "unknown"] },
    ...stages.slice(1)]), hasCode("STAGE_OUTSIDE_RUN"));
  assert.throws(() => registryOf({ ...run, rosterSize: 3 }),
    hasCode("IMPOSSIBLE_CONFIGURATION", "STAGE_SUBSET"));
  assert.throws(() => registryOf({ ...run, rosterSize: 9 },
    stages.map(item => ({ ...item, minRosterSize: 2, maxRosterSize: 2,
      minimumWaveRosterSize: 2 }))),
  hasCode("IMPOSSIBLE_CONFIGURATION", "COVERAGE_CAPACITY"));
  assert.throws(() => registryOf(run, [{ ...stages[0], minRosterSize: 4, maxRosterSize: 3 },
    ...stages.slice(1)]), hasCode("INVALID_SIZE"));
  assert.throws(() => registryOf(run, [{ ...stages[0], progressiveWaves: false },
    ...stages.slice(1)]), hasCode("INVALID_WAVE_ELIGIBILITY"));
  assert.throws(() => planFor(registryOf(), 1, { catalog: { ...catalog, normal: undefined } }),
    hasCode("UNKNOWN_ENEMY"));
  assert.throws(() => planFor(registryOf({ ...run, rosterSize: allIds.length })),
    hasCode("PLANNING_FAILED", "RUN_SUBSET"));
});

test("incomplete Battlefield and Boss references fail, including unsupported Boss behavior", () => {
  const unknownMechanic = registryOf(run, [{ ...stages[0], mechanics: ["future-mechanic"] },
    ...stages.slice(1)]);
  assert.throws(() => planFor(unknownMechanic), hasCode("UNSUPPORTED_STAGE_MECHANIC"));
  const missingField = registryOf(run, [{ ...stages[0], battlefieldId: "missing-field" },
    ...stages.slice(1)]);
  assert.throws(() => planFor(missingField), hasCode("UNKNOWN_BATTLEFIELD"));
  const missingBoss = registryOf(run, [{ ...stages[0], bossId: "boss-2" },
    ...stages.slice(1)]);
  assert.throws(() => planFor(missingBoss), hasCode("UNKNOWN_BOSS"));
  const listedButUnsupported = { ...bosses, "boss-2": { ...bosses["boss-1"], id: "boss-2" } };
  assert.throws(() => planFor(missingBoss, 1, { bosses: listedButUnsupported }),
    hasCode("UNSUPPORTED_BOSS_RUNTIME"));
  assert.throws(() => planFor(registryOf(), 1, { bosses: {
    ...bosses, "boss-1": { ...bosses["boss-1"], chargeCycle: null } } }),
  hasCode("UNSUPPORTED_BOSS_RUNTIME"));
  assert.throws(() => planFor(registryOf(), 1, { bosses: {
    ...bosses, "boss-1": { ...bosses["boss-1"], adds: ["normal"] } } }),
  hasCode("UNSUPPORTED_BOSS_RUNTIME"));
});

test("malformed planner Wave output and initially illegal pools never pass preflight", () => {
  const normal = planFor().plan;
  const badPlanner = mutate => ({ generateAttemptRosterPlan: () => {
    const plan = JSON.parse(JSON.stringify(normal));
    mutate(plan);
    return plan;
  } });
  assert.throws(() => planFor(registryOf(), 1, { planner: badPlanner(plan => {
    plan.stages[0].waveEligibility[0] = ["artillery"];
  }) }), hasCode("INVALID_WAVE_ELIGIBILITY"));
  assert.throws(() => planFor(registryOf(), 1, { planner: badPlanner(plan => {
    plan.stages.reverse();
  }) }), hasCode("INVALID_WAVE_ELIGIBILITY"));
  assert.throws(() => planFor(registryOf(), 1, { planner: badPlanner(plan => {
    plan.stages[0].waveEligibility[4] = ["normal"];
  }) }), hasCode("INVALID_WAVE_ELIGIBILITY"));
  const noLegalTypes = { ...Continuous, legalTypes: () => [] };
  assert.throws(() => planFor(registryOf(), 1, { continuous: noLegalTypes }),
    hasCode("NO_INITIAL_LEGAL_TYPE"));
});

test("a distinct future Run can use the same registry and lifecycle-neutral planner API", () => {
  const runTwo = { ...run, id: "fixture-run-2", version: "candidate-1",
    stageIds: [stages[1].id, stages[2].id], rosterSize: 6 };
  const registry = Definitions.createRegistry({ runs: [run, runTwo], stages });
  const first = planFor(registry);
  const second = planFor(registry, 785540978, { runId: runTwo.id });
  assert.equal(first.plan.runId, run.id);
  assert.equal(second.plan.runId, runTwo.id);
  assert.equal(second.stages.length, 2);
  assert.deepEqual(second.stages.map(item => item.id), runTwo.stageIds);
  assert.notEqual(first.plan.planId, second.plan.planId);
});
