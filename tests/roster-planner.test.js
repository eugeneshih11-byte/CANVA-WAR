const assert = require("node:assert/strict");
const test = require("node:test");
require("../encounters.js");
const Continuous = require("../continuous-encounter.js");
const { RosterPlanError, generateAttemptRosterPlan: generate } = require("../roster-planner.js");

const catalog = globalThis.Encounters.ARCADE_ENEMIES;
const allIds = Object.keys(catalog);
const threeStage = {
  catalog,
  run: { id: "run-1-candidate", eligibleEnemyIds: allIds, rosterSize: 7 },
  stages: [
    { id: "stage-1", eligibleEnemyIds: allIds.slice(0, 8), minRosterSize: 3, maxRosterSize: 4,
      waveCount: 5, progressiveWaves: true, minimumWaveRosterSize: 2 },
    { id: "stage-2", eligibleEnemyIds: allIds, minRosterSize: 3, maxRosterSize: 4,
      waveCount: 4, progressiveWaves: true },
    { id: "stage-3", eligibleEnemyIds: allIds.slice(2), minRosterSize: 3, maxRosterSize: 4,
      waveCount: 3, progressiveWaves: true }
  ],
  seed: 47
};
const technicalTwoStage = {
  catalog,
  run: { id: "run-1-technical-fixture", eligibleEnemyIds: allIds.slice(0, 8), rosterSize: 5 },
  stages: [
    { id: "stage-a", eligibleEnemyIds: allIds.slice(0, 6), minRosterSize: 3, maxRosterSize: 3,
      waveCount: 2, progressiveWaves: true },
    { id: "stage-b", eligibleEnemyIds: allIds.slice(2, 8), minRosterSize: 3, maxRosterSize: 3,
      waveCount: 2, progressiveWaves: true }
  ],
  seed: 8
};
// A configuration candidate only; this does not add Run 2 or enemy content to production.
const runTwoCandidate = {
  catalog,
  run: { id: "run-2-candidate", eligibleEnemyIds: allIds.slice(1), rosterSize: 6 },
  stages: [
    { id: "run-2-stage-a", eligibleEnemyIds: allIds.slice(1, 7), minRosterSize: 3, maxRosterSize: 4 },
    { id: "run-2-stage-b", eligibleEnemyIds: allIds.slice(3), minRosterSize: 3, maxRosterSize: 4 }
  ],
  seed: 19
};

function errorCode(code, rule) {
  return error => error instanceof RosterPlanError && error.code === code &&
    (rule === undefined || error.details.rule === rule);
}

function assertValid(plan, config) {
  const run = new Set(plan.runRoster);
  assert.equal(run.size, config.run.rosterSize);
  assert.ok(plan.runRoster.every(id => config.run.eligibleEnemyIds.includes(id)));
  assert.ok(run.size < Object.keys(config.catalog).length);
  const covered = new Set();
  plan.stages.forEach((stage, index) => {
    const definition = config.stages[index];
    assert.equal(stage.stageId, definition.id);
    assert.ok(stage.roster.length >= definition.minRosterSize);
    assert.ok(stage.roster.length <= definition.maxRosterSize);
    assert.ok(stage.roster.length < run.size);
    assert.ok(stage.roster.every(id => run.has(id) && definition.eligibleEnemyIds.includes(id)));
    stage.roster.forEach(id => covered.add(id));
    if (definition.progressiveWaves) {
      assert.equal(stage.waveEligibility.length, definition.waveCount);
      const seen = new Set();
      stage.waveEligibility.forEach(wave => {
        assert.ok(wave.length > 0);
        assert.ok(wave.length >= (definition.minimumWaveRosterSize || 1));
        assert.ok(wave.every(id => stage.roster.includes(id)));
        seen.forEach(id => assert.ok(wave.includes(id)));
        wave.forEach(id => seen.add(id));
      });
      assert.deepEqual([...seen].sort(), stage.roster);
    } else assert.equal(stage.waveEligibility, null);
  });
  assert.deepEqual([...covered].sort(), plan.runRoster);
}

test("real enemy definitions support deterministic three-stage, two-stage, and distinct Run 2 candidate fixtures", () => {
  for (const fixture of [threeStage, technicalTwoStage, runTwoCandidate]) {
    const plan = generate(fixture);
    assertValid(plan, fixture);
    assert.deepEqual(generate(fixture), plan);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
    assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.runRoster) && Object.isFrozen(plan.stages));
  }
});

test("catalog insertion order and equivalent metadata arrays do not change a plan", () => {
  const reversed = Object.fromEntries(Object.entries(catalog).reverse());
  const array = Object.entries(reversed).map(([id, metadata]) => ({ ...metadata, id }));
  const expected = generate(threeStage);
  assert.deepEqual(generate({ ...threeStage, catalog: reversed }), expected);
  assert.deepEqual(generate({ ...threeStage, catalog: array }), expected);
  assert.deepEqual(generate({ ...threeStage, run: { ...threeStage.run,
    eligibleEnemyIds: [...threeStage.run.eligibleEnemyIds].reverse() },
    stages: threeStage.stages.map(stage => ({ ...stage, eligibleEnemyIds: [...stage.eligibleEnemyIds].reverse() })) }), expected);
});

test("different seeds can yield alternative legal allocations with stage variety", () => {
  const plans = Array.from({ length: 20 }, (_, seed) => generate({ ...threeStage, seed }));
  plans.forEach(plan => assertValid(plan, threeStage));
  assert.ok(new Set(plans.map(plan => JSON.stringify(plan.runRoster))).size > 1);
  assert.ok(new Set(plans.map(plan => JSON.stringify(plan.stages.map(stage => stage.roster)))).size > 1);
  assert.ok(plans.some(plan => plan.stages.some((stage, index) =>
    index > 0 && JSON.stringify(stage.roster) !== JSON.stringify(plan.stages[index - 1].roster))));
});

test("impossible subset, stage eligibility, coverage, and allocation report structured reasons", () => {
  assert.throws(() => generate({ ...threeStage, run: { ...threeStage.run, rosterSize: allIds.length } }),
    errorCode("IMPOSSIBLE_CONFIGURATION", "RUN_SUBSET"));
  assert.throws(() => generate({ ...threeStage, stages: [{ ...threeStage.stages[0], minRosterSize: 7,
    maxRosterSize: 7 }] }),
    errorCode("IMPOSSIBLE_CONFIGURATION", "STAGE_SUBSET"));
  assert.throws(() => generate({ ...threeStage, stages: threeStage.stages.map(stage =>
    ({ ...stage, minRosterSize: 2, maxRosterSize: 2 })) }),
    errorCode("IMPOSSIBLE_CONFIGURATION", "COVERAGE_CAPACITY"));
  assert.throws(() => generate({ ...threeStage, stages: [{ ...threeStage.stages[0],
    eligibleEnemyIds: ["normal"], minRosterSize: 2 }] }),
    errorCode("IMPOSSIBLE_CONFIGURATION", "STAGE_ELIGIBILITY"));
  const split = {
    catalog: { a: {}, b: {}, c: {}, d: {}, e: {} },
    run: { id: "split", eligibleEnemyIds: ["a", "b", "c", "d"], rosterSize: 3 },
    stages: [
      { id: "only-a", eligibleEnemyIds: ["a"], minRosterSize: 1, maxRosterSize: 2 },
      { id: "only-b", eligibleEnemyIds: ["b"], minRosterSize: 1, maxRosterSize: 2 }
    ], seed: 1
  };
  assert.throws(() => generate(split), errorCode("IMPOSSIBLE_CONFIGURATION", "ALLOCATION"));
});

test("duplicate, unknown, empty, excluded, and invalid inputs fail explicitly", () => {
  assert.throws(() => generate({ ...threeStage, catalog: [] }), errorCode("EMPTY_POOL"));
  assert.throws(() => generate({ ...threeStage, run: { ...threeStage.run, eligibleEnemyIds: [] } }), errorCode("EMPTY_POOL"));
  assert.throws(() => generate({ ...threeStage, stages: [] }), errorCode("EMPTY_POOL"));
  assert.throws(() => generate({ ...threeStage, catalog: [{ id: "a" }, { id: "a" }] }), errorCode("DUPLICATE_ID"));
  assert.throws(() => generate({ ...threeStage, run: { ...threeStage.run,
    eligibleEnemyIds: ["normal", "normal"] } }), errorCode("DUPLICATE_ID"));
  assert.throws(() => generate({ ...threeStage, stages: [threeStage.stages[0], threeStage.stages[0]] }),
    errorCode("DUPLICATE_ID"));
  assert.throws(() => generate({ ...threeStage, run: { ...threeStage.run,
    eligibleEnemyIds: ["normal", "future"] } }), errorCode("UNKNOWN_ENEMY"));
  assert.throws(() => generate({ ...threeStage, catalog: { ...catalog, normal: { contentEligible: false } } }),
    errorCode("INELIGIBLE_ENEMY"));
  assert.throws(() => generate({ ...threeStage, run: { ...threeStage.run, rosterSize: 0 } }),
    errorCode("INVALID_SIZE"));
  assert.throws(() => generate({ ...threeStage, stages: [{ ...threeStage.stages[0],
    minRosterSize: 5, maxRosterSize: 4 }] }), errorCode("INVALID_SIZE"));
  assert.throws(() => generate({ ...threeStage, seed: -1 }), errorCode("INVALID_SEED"));
  assert.throws(() => generate({ ...threeStage, stages: [{ ...threeStage.stages[0],
    waveCount: 0 }] }), errorCode("INVALID_SIZE"));
  assert.throws(() => generate({ ...threeStage, stages: [{ ...threeStage.stages[0],
    minimumWaveRosterSize: 4 }] }), errorCode("INVALID_SIZE"));
});

test("planning leaves definitions and production RNG streams unchanged", () => {
  const before = JSON.stringify({ run: threeStage.run, stages: threeStage.stages, catalog });
  const controller = Continuous.createController({ waveCount: 5, seed: 812 });
  const untouched = Continuous.createController({ waveCount: 5, seed: 812 });
  const oldRandom = Math.random;
  Math.random = () => { throw new Error("planner must not use global random"); };
  try { generate(threeStage); } finally { Math.random = oldRandom; }
  assert.equal(JSON.stringify({ run: threeStage.run, stages: threeStage.stages, catalog }), before);
  assert.equal(controller.typeRng(), untouched.typeRng());
  assert.equal(controller.positionRng(), untouched.positionRng());
  assert.equal(controller.comingRng(), untouched.comingRng());
});
