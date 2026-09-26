// Playtest-only adapter between the pure roster planner and Stage eligibility.
(function (global) {
  class RosterIntegrationError extends Error {
    constructor(code, reason, details = {}) {
      super(reason);
      this.name = "RosterIntegrationError";
      this.code = code;
      this.details = details;
    }
  }

  const fail = (code, reason, details) => { throw new RosterIntegrationError(code, reason, details); };
  const freeze = value => {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };

  // Temporary Phase B1 fixture. Its later Stages remain planner-only in roster-only mode.
  const EXPERIMENT = freeze({
    id: "run-1-roster-plan-v1",
    run: { id: "run-1-playtest", rosterSize: 7, strictGlobalSubset: true },
    stages: [
      { id: "stage-1", eligibleEnemyIds: ["normal", "fast", "tank", "gunner"],
        minRosterSize: 3, maxRosterSize: 3, waveCount: 5,
        progressiveWaves: true, minimumWaveRosterSize: 2 },
      { id: "stage-2-planning-fixture", minRosterSize: 4, maxRosterSize: 4 },
      { id: "stage-3-planning-fixture", minRosterSize: 4, maxRosterSize: 4 }
    ]
  });

  const MULTI_STAGE_EXPERIMENT = freeze({
    id: "run-1-two-stage-technical-v1",
    run: { ...EXPERIMENT.run },
    stages: [
      { ...EXPERIMENT.stages[0] },
      { ...EXPERIMENT.stages[1], id: "stage-2-technical", waveCount: 5, progressiveWaves: true,
        minimumWaveRosterSize: 4 },
      { ...EXPERIMENT.stages[2] }
    ]
  });

  // Explicitly test-only content. The live game still has one authored Stage and Boss.
  const THREE_STAGE_TECHNICAL_ENEMIES = freeze(["normal", "fast", "tank", "interceptor",
    "denier", "support", "gunner", "artillery", "trapper", "tether"]);
  const THREE_STAGE_TECHNICAL_RUN_ID = "run-1-three-stage-technical";

  function isEnabled(search = "") {
    try {
      const params = new URLSearchParams(search);
      return params.get("playtest") === "1" && params.get("rosterPlan") === "1";
    } catch { return false; }
  }

  function isMultiStageEnabled(search = "") {
    try {
      const params = new URLSearchParams(search);
      return isEnabled(search) && params.get("multiStage") === "1";
    } catch { return false; }
  }

  function isStageRewardEnabled(search = "") {
    try {
      const params = new URLSearchParams(search);
      return isMultiStageEnabled(search) && params.get("stageReward") === "1";
    } catch { return false; }
  }

  function isThreeStageEnabled(search = "") {
    try {
      return isStageRewardEnabled(search) &&
        new URLSearchParams(search).get("threeStage") === "1";
    } catch { return false; }
  }

  function isSurvivabilityEnabled(search = "") {
    return isStageRewardEnabled(search);
  }

  function stableHash(value) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index++) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  }

  function deriveStageSeed(attemptSeed, stageId, stageIndex) {
    if (!Number.isInteger(attemptSeed) || attemptSeed < 0 || attemptSeed > 0xffffffff ||
        typeof stageId !== "string" || !stageId || !Number.isInteger(stageIndex) || stageIndex < 0) {
      fail("INVALID_STAGE_SEED", "Stage seed inputs are invalid", { attemptSeed, stageId, stageIndex });
    }
    if (stageIndex === 0) return attemptSeed >>> 0;
    return Number.parseInt(stableHash(`${attemptSeed}:${stageIndex}:${stageId}`), 16) >>> 0;
  }

  function createTechnicalStages(stageOneDefinition) {
    if (!stageOneDefinition || typeof stageOneDefinition !== "object") {
      fail("INVALID_STAGE_DEFINITION", "Stage 1 definition is required for the technical Run");
    }
    const stageTwoId = MULTI_STAGE_EXPERIMENT.stages[1].id;
    return freeze([stageOneDefinition, {
      ...stageOneDefinition,
      id: stageTwoId,
      technicalOnly: true
    }]);
  }

  function createThreeStageTechnicalFixture(stageOneDefinition, runDefinitions) {
    if (!stageOneDefinition || !runDefinitions?.createRegistry) {
      fail("MISSING_THREE_STAGE_DEFINITION", "three-Stage technical definitions are unavailable");
    }
    const runtimeStages = freeze([stageOneDefinition,
      { ...stageOneDefinition, id: "stage-2-technical", technicalOnly: true },
      { ...stageOneDefinition, id: "stage-3-technical", technicalOnly: true }]);
    const stages = runtimeStages.map((definition, index) => ({
      id: definition.id, battlefieldId: definition.battlefieldId, bossId: definition.boss,
      waveCount: definition.waveCount, enemyScaling: definition.enemyScaling,
      mechanics: definition.mechanics,
      eligibleEnemyIds: index === 0 ? EXPERIMENT.stages[0].eligibleEnemyIds
        : THREE_STAGE_TECHNICAL_ENEMIES,
      minRosterSize: index === 0 ? 3 : 4, maxRosterSize: index === 0 ? 3 : 4,
      progressiveWaves: true, minimumWaveRosterSize: index === 0 ? 2 : 4
    }));
    const registry = runDefinitions.createRegistry({
      runs: [{ id: THREE_STAGE_TECHNICAL_RUN_ID, version: "1",
        stageIds: stages.map(stage => stage.id), eligibleEnemyIds: THREE_STAGE_TECHNICAL_ENEMIES,
        rosterSize: 7, strictGlobalSubset: true, requireCoverage: true }],
      stages
    });
    return freeze({ runId: THREE_STAGE_TECHNICAL_RUN_ID, registry, runtimeStages });
  }

  function createThreeStageTechnicalPlan({ fixture, catalog, battlefields, bosses,
      continuous, planner, runDefinitions, seed } = {}) {
    if (!fixture || !runDefinitions?.preflightAttempt) {
      fail("MISSING_THREE_STAGE_DEFINITION", "three-Stage technical preflight is unavailable");
    }
    const { plan } = runDefinitions.preflightAttempt({ registry: fixture.registry,
      runId: fixture.runId, catalog, battlefields, bosses, continuous, planner, seed });
    fixture.runtimeStages.forEach(definition =>
      validatePlannedStage(plan, definition, catalog, continuous));
    return plan;
  }

  function validateDefinition(type, definition, continuous) {
    if (!definition || definition.contentEligible === false) {
      fail("INVALID_ENEMY_DEFINITION", `planned enemy is unavailable: ${type}`, { type });
    }
    if (!definition.stats || !Number.isFinite(definition.stats.width) || definition.stats.width <= 0 ||
        !Number.isFinite(definition.stats.height) || definition.stats.height <= 0 ||
        !definition.spawnProfile || !definition.collision || !definition.navigation) {
      fail("INVALID_ENEMY_DEFINITION", `planned enemy lacks spawn metadata: ${type}`, { type });
    }
    const area = continuous.visualArea(definition);
    if (!Number.isFinite(area) || area <= 0 || !continuous.candidateFits(0, area)) {
      fail("INVALID_ENEMY_DEFINITION", `planned enemy cannot fit the encounter Fill ceiling: ${type}`,
        { type, area });
    }
  }

  function maximumPoolFill(types, catalog, continuous) {
    const candidates = [];
    for (const type of types) {
      const area = continuous.visualArea(catalog[type]);
      const configuredCap = continuous.CALIBRATION.mechanicCaps[type];
      const cap = Number.isFinite(configuredCap)
        ? Math.max(0, Math.trunc(configuredCap)) : continuous.CALIBRATION.maxManagedRegularEnemies;
      for (let count = 0; count < cap; count++) candidates.push(area);
    }
    candidates.sort((first, second) => second - first);
    return candidates.slice(0, continuous.CALIBRATION.maxManagedRegularEnemies)
      .reduce((sum, area) => sum + area, 0) / continuous.capacityArea();
  }

  function validatePlannedStage(plan, stageDefinition, catalog, continuous) {
    const stage = plan.stages.find(entry => entry.stageId === stageDefinition.id);
    if (!stage || !Array.isArray(stage.waveEligibility) ||
        stage.waveEligibility.length !== stageDefinition.waveCount) {
      fail("INVALID_STAGE_PLAN", "planned Stage Wave eligibility does not match its runtime Wave count",
        { stageId: stageDefinition.id, waveCount: stageDefinition.waveCount });
    }
    const roster = new Set(stage.roster);
    let previous = new Set();
    stage.waveEligibility.forEach((types, waveIndex) => {
      if (!Array.isArray(types) || !types.length || types.some(type => !roster.has(type))) {
        fail("INVALID_WAVE_ELIGIBILITY", "planned Wave escapes or empties its Stage roster",
          { stageId: stage.stageId, waveIndex, types });
      }
      if ([...previous].some(type => !types.includes(type))) {
        fail("INVALID_WAVE_ELIGIBILITY", "planned Wave eligibility is not progressive",
          { stageId: stage.stageId, waveIndex, types });
      }
      types.forEach(type => validateDefinition(type, catalog[type], continuous));
      const initiallyLegal = continuous.legalTypes({ definitions: catalog, types,
        enemies: [], projectedFill: 0, capacity: continuous.capacityArea() });
      if (!initiallyLegal.length) {
        fail("NO_INITIAL_LEGAL_TYPE", "planned Wave has no initially legal enemy type",
          { stageId: stage.stageId, waveIndex, types });
      }
      const maximumFill = maximumPoolFill(types, catalog, continuous);
      if (maximumFill + 1e-9 < continuous.STRUCTURE.normalFillMinimum) {
        fail("INSUFFICIENT_FILL_CAPACITY", "planned Wave cannot reach the encounter readiness floor",
          { stageId: stage.stageId, waveIndex, types, maximumFill,
            requiredFill: continuous.STRUCTURE.normalFillMinimum });
      }
      previous = new Set(types);
    });
    return stage;
  }

  function createAttemptPlan({ catalog, stageDefinition, continuous, planner, seed,
      stageDefinitions = null, experiment = EXPERIMENT } = {}) {
    if (!planner?.generateAttemptRosterPlan) fail("MISSING_PLANNER", "roster planner is unavailable");
    if (!continuous?.legalTypes) fail("MISSING_ENCOUNTER", "Continuous Encounter validation is unavailable");
    const eligibleEnemyIds = Object.keys(catalog || {}).sort();
    const runtimeStages = Array.isArray(stageDefinitions) && stageDefinitions.length
      ? stageDefinitions : [stageDefinition];
    const stages = experiment.stages.map((stage, index) => ({ ...stage,
      eligibleEnemyIds: stage.eligibleEnemyIds || eligibleEnemyIds,
      ...(runtimeStages[index]
        ? { id: runtimeStages[index]?.id, waveCount: runtimeStages[index]?.waveCount } : {})
    }));
    let plan;
    try {
      plan = planner.generateAttemptRosterPlan({ catalog,
        run: { ...experiment.run, eligibleEnemyIds }, stages, seed, requireCoverage: true });
    } catch (error) {
      fail("PLANNING_FAILED", error?.message || "roster planning failed",
        { causeCode: error?.code || null, causeDetails: error?.details || null });
    }
    const validatedStages = runtimeStages.map(definition =>
      validatePlannedStage(plan, definition, catalog, continuous));
    const identitySource = JSON.stringify({ experiment: experiment.id, seed,
      runRoster: plan.runRoster, stages: plan.stages });
    return freeze({ ...plan, planId: `${experiment.id}-${stableHash(identitySource)}`,
      experimentId: experiment.id, stageOne: validatedStages[0],
      ...(validatedStages[1] ? { stageTwo: validatedStages[1] } : {}) });
  }

  function stagePlan(plan, stageId) {
    const stage = plan?.stages?.find(entry => entry.stageId === stageId);
    if (!stage) fail("MISSING_STAGE_PLAN", `roster plan has no Stage: ${stageId}`, { stageId });
    return stage;
  }

  function waveEligibility(plan, stageId, waveIndex) {
    const stage = stagePlan(plan, stageId);
    const types = stage.waveEligibility?.[waveIndex];
    if (!Array.isArray(types) || !types.length || types.some(type => !stage.roster.includes(type))) {
      fail("INVALID_WAVE_ELIGIBILITY", "requested Wave has no valid planned eligibility",
        { stageId, waveIndex });
    }
    return types.slice();
  }

  const api = Object.freeze({ EXPERIMENT, MULTI_STAGE_EXPERIMENT, RosterIntegrationError,
    isEnabled, isMultiStageEnabled, isStageRewardEnabled, isThreeStageEnabled,
    isSurvivabilityEnabled, deriveStageSeed, createTechnicalStages,
    createThreeStageTechnicalFixture, createThreeStageTechnicalPlan,
    createAttemptPlan, stagePlan, waveEligibility });
  global.RosterIntegration = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
