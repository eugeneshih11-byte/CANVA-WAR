const assert = require("node:assert/strict");
const test = require("node:test");
require("../battlefields.js");
require("../encounters.js");
const Continuous = require("../continuous-encounter.js");
const Planner = require("../roster-planner.js");
const Definitions = require("../run-definitions.js");
const Integration = require("../roster-integration.js");

const catalog = globalThis.Encounters.ARCADE_ENEMIES;
const allIds = Object.keys(catalog);
const stageOne = globalThis.Encounters.STAGES[0];
const waveCounts = [[2, 2, 3, 4, 4], [2, 2, 3, 4, 4], [3, 3, 4, 5, 5]];
const stages = [4, 4, 5].map((size, index) => ({
  id: `capacity-fixture-stage-${index + 1}`,
  battlefieldId: stageOne.battlefieldId, bossId: stageOne.boss,
  waveCount: 5,
  eligibleEnemyIds: index === 0
    ? ["normal", "fast", "tank", "interceptor", "gunner", "denier"] : allIds,
  minRosterSize: size, maxRosterSize: size, progressiveWaves: true,
  minimumWaveRosterSize: 2, waveEligibleCounts: waveCounts[index],
  mechanics: stageOne.mechanics, enemyScaling: stageOne.enemyScaling
}));
const run = {
  id: "capacity-fixture-run", version: "technical-1", stageIds: stages.map(stage => stage.id),
  eligibleEnemyIds: allIds, rosterSize: 7, strictGlobalSubset: true, requireCoverage: true,
  rosterPolicy: { id: Planner.CAPACITY_ROSTER_POLICY, minimumWaveCapacityFill: 0.20 }
};
const registryOf = (selectedRun = run, selectedStages = stages) =>
  Definitions.createRegistry({ runs: [selectedRun], stages: selectedStages });
const preflight = (seed, options = {}) => Definitions.preflightAttempt({
  registry: registryOf(), runId: run.id, catalog,
  battlefields: globalThis.Battlefields.DEFINITIONS, bosses: globalThis.Encounters.BOSSES,
  continuous: Continuous, planner: Planner, seed, ...options
});
const cause = code => error => error instanceof Definitions.RunDefinitionError &&
  error.code === "PLANNING_FAILED" && error.details.causeCode === code;

test("the shared optimistic capacity uses visual areas, per-Type caps and the managed limit", () => {
  const area = type => Continuous.visualArea(catalog[type]);
  const capacity = Continuous.capacityArea();
  assert.equal(Continuous.maximumPoolFill(["gunner"], catalog), 8 * area("gunner") / capacity);
  assert.equal(Continuous.maximumPoolFill(["normal"], catalog), 40 * area("normal") / capacity);
  assert.equal(Continuous.maximumPoolFill(["tank", "normal"], catalog), 40 * area("tank") / capacity);
  const altered = { ...catalog, gunner: { ...catalog.gunner, visualWidth: 100, visualHeight: 75 } };
  assert.equal(Continuous.maximumPoolFill(["gunner"], altered), 8 * 7500 / capacity);
});

test("capacity policy replay preserves original seed, plan identity, coverage and authored unlocks", () => {
  const first = preflight(785540978).plan;
  assert.deepEqual(preflight(785540978).plan, first);
  assert.equal(first.seed, 785540978);
  assert.equal(first.policyVersion, Planner.CAPACITY_ROSTER_POLICY);
  assert.ok(first.proposalIndex >= 0 && first.proposalIndex < Planner.CAPACITY_PROPOSAL_LIMIT);
  assert.match(first.planId, /^capacity-fixture-run@technical-1\+capacity-roster-v1-s2ed26772-p\d+-[0-9a-f]{8}$/);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.stages) &&
    first.stages.every(stage => Object.isFrozen(stage) && Object.isFrozen(stage.roster) &&
      stage.waveEligibility.every(Object.isFrozen)));
  assert.equal(first.runRoster.length, 7);
  assert.deepEqual([...new Set(first.stages.flatMap(stage => stage.roster))].sort(), first.runRoster);
  first.stages.forEach((stage, index) => {
    assert.equal(stage.roster.length, stages[index].minRosterSize);
    assert.ok(stage.roster.every(type => first.runRoster.includes(type) &&
      stages[index].eligibleEnemyIds.includes(type)));
    assert.deepEqual(stage.waveEligibility.map(pool => pool.length), waveCounts[index]);
    stage.waveEligibility.forEach(pool => {
      assert.ok(Continuous.maximumPoolFill(pool, catalog) + 1e-9 >= 0.20);
    });
  });
  const reversed = Object.fromEntries(Object.entries(catalog).reverse());
  assert.deepEqual(preflight(785540978, { catalog: reversed }).plan, first);
  assert.notEqual(preflight(785540978, { registry: registryOf({ ...run, version: "technical-2" }) }).plan.planId,
    first.planId);
  assert.notEqual(preflight(785540978, { registry: registryOf({ ...run,
    rosterPolicy: { ...run.rosterPolicy, minimumWaveCapacityFill: 0.19 } }) }).plan.planId, first.planId);
  assert.equal(Integration.deriveStageSeed(first.seed, stages[1].id, 1),
    Integration.deriveStageSeed(785540978, stages[1].id, 1));
});

test("policy search leaves gameplay RNG streams and the existing technical fixture untouched", () => {
  const before = Continuous.createController({ waveCount: 5, seed: 42 });
  const untouched = Continuous.createController({ waveCount: 5, seed: 42 });
  const fixture = Integration.createThreeStageTechnicalFixture(stageOne, Definitions);
  const technicalOptions = { fixture, catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner,
    runDefinitions: Definitions, seed: 785540978 };
  const technicalBefore = Integration.createThreeStageTechnicalPlan(technicalOptions);
  const oldRandom = Math.random;
  Math.random = () => { throw new Error("capacity planning used global RNG"); };
  try { preflight(42); } finally { Math.random = oldRandom; }
  assert.equal(before.typeRng(), untouched.typeRng());
  assert.equal(before.positionRng(), untouched.positionRng());
  assert.equal(before.comingRng(), untouched.comingRng());
  const technicalAfter = Integration.createThreeStageTechnicalPlan(technicalOptions);
  assert.equal(technicalAfter.planId, technicalBefore.planId);
});

test("invalid authored counts and an exhausted 256-proposal search fail explicitly", () => {
  const bad = counts => registryOf(run, [{ ...stages[0], waveEligibleCounts: counts }, ...stages.slice(1)]);
  for (const counts of [[2, 2, 4], [2, 1, 3, 4, 4], [2, 2, 3, 5, 5],
    [2, 2, 3, 4, 3], [0, 2, 3, 4, 4], [2, 2, 3, 3, 3]]) {
    assert.throws(() => bad(counts), error => error.code === "INVALID_WAVE_ELIGIBILITY");
  }
  assert.throws(() => registryOf({ ...run, rosterPolicy: { id: "unknown", minimumWaveCapacityFill: 0.20 } }),
    error => error.code === "INVALID_POLICY");
  assert.throws(() => preflight(1, { registry: registryOf({ ...run,
    rosterPolicy: { ...run.rosterPolicy, minimumWaveCapacityFill: 1 } }) }), error => {
    assert.ok(cause("CAPACITY_SEARCH_EXHAUSTED")(error));
    assert.equal(error.details.causeDetails.proposalsTried, 256);
    assert.equal(error.details.causeDetails.seed, 1);
    assert.ok(error.details.causeDetails.bestMinimumFill < 1);
    assert.ok(error.details.causeDetails.failuresByStage[stages[0].id] > 0);
    return true;
  });
});

test("the preexisting formal fixture keeps its exact legacy Plan ID", () => {
  const legacyStages = [
    { ...stages[0], id: "fixture-stage-1", eligibleEnemyIds: ["normal", "fast", "tank", "gunner"],
      minRosterSize: 3, maxRosterSize: 3, waveEligibleCounts: undefined },
    { ...stages[1], id: "fixture-stage-2", minimumWaveRosterSize: 4, waveEligibleCounts: undefined },
    { ...stages[1], id: "fixture-stage-3", minimumWaveRosterSize: 4, waveEligibleCounts: undefined }
  ];
  const legacyRun = { ...run, id: "fixture-run-1", version: "1",
    stageIds: legacyStages.map(stage => stage.id), rosterPolicy: undefined };
  const result = Definitions.preflightAttempt({ registry: registryOf(legacyRun, legacyStages),
    runId: legacyRun.id, catalog, battlefields: globalThis.Battlefields.DEFINITIONS,
    bosses: globalThis.Encounters.BOSSES, continuous: Continuous, planner: Planner, seed: 785540978 });
  assert.equal(result.plan.planId, "fixture-run-1@1-abd05c3f");
  assert.equal(result.plan.policyVersion, undefined);
});

test("1,000 deterministic Attempt seeds retain bounded success, legal coverage and roster diversity", () => {
  const proposals = [];
  const rosters = new Set();
  const failures = {};
  for (let seed = 0; seed < 1000; seed++) {
    try {
      const plan = preflight(seed).plan;
      proposals.push(plan.proposalIndex + 1);
      rosters.add(plan.runRoster.join(","));
      assert.deepEqual([...new Set(plan.stages.flatMap(stage => stage.roster))].sort(), plan.runRoster);
    } catch (error) {
      const code = error.details?.causeCode || error.code;
      failures[code] = (failures[code] || 0) + 1;
    }
  }
  console.log(JSON.stringify({ seeds: 1000, successes: proposals.length, failures,
    meanProposals: proposals.reduce((sum, count) => sum + count, 0) / proposals.length,
    maxProposals: Math.max(...proposals), distinctRunRosters: rosters.size }));
  assert.equal(proposals.length, 1000);
  assert.ok(rosters.size > 1);
});
