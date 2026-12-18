// Authored Run/Stage definitions and pure preflight. Not loaded by the game yet.
(function (global) {
  class RunDefinitionError extends Error {
    constructor(code, reason, details = {}) {
      super(reason);
      this.name = "RunDefinitionError";
      this.code = code;
      this.details = details;
    }
  }

  const fail = (code, reason, details) => { throw new RunDefinitionError(code, reason, details); };
  const freeze = value => {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  // game.js implements these Boss runtimes; authored stages may reference only these IDs.
  const SUPPORTED_BOSS_RUNTIME_IDS = Object.freeze(["boss-1", "boss-2-relay-marshal"]);
  const SUPPORTED_STAGE_MECHANIC_IDS = Object.freeze(["combat-variety-v1"]);

  function id(value, label) {
    if (typeof value !== "string" || !value.trim() || value !== value.trim()) {
      fail("INVALID_ID", `${label} must be a nonempty, trimmed string`, { label, value });
    }
    return value;
  }

  function ids(values, label, { sort = false, allowEmpty = false } = {}) {
    if (!Array.isArray(values) || (!allowEmpty && !values.length)) {
      fail("EMPTY_POOL", `${label} must be ${allowEmpty ? "an" : "a nonempty"} array`, { label });
    }
    const result = values.map(value => id(value, label));
    if (new Set(result).size !== result.length) {
      fail("DUPLICATE_ID", `${label} contains duplicate IDs`, { label });
    }
    return sort ? result.sort() : result;
  }

  function positiveInteger(value, label) {
    if (!Number.isInteger(value) || value < 1) {
      fail("INVALID_SIZE", `${label} must be a positive integer`, { label, value });
    }
    return value;
  }

  function normalizeRun(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      fail("INVALID_RUN", "Run definition must be an object");
    }
    const run = {
      id: id(source.id, "Run ID"),
      version: id(source.version, "Run version"),
      stageIds: ids(source.stageIds, "Run stageIds"),
      eligibleEnemyIds: ids(source.eligibleEnemyIds, "Run eligibleEnemyIds", { sort: true }),
      rosterSize: positiveInteger(source.rosterSize, "Run rosterSize"),
      strictGlobalSubset: source.strictGlobalSubset,
      requireCoverage: source.requireCoverage
    };
    if (typeof run.strictGlobalSubset !== "boolean" || typeof run.requireCoverage !== "boolean") {
      fail("INVALID_CONFIG", "Run subset and coverage rules must be explicit booleans", { runId: run.id });
    }
    if (run.rosterSize > run.eligibleEnemyIds.length) {
      fail("IMPOSSIBLE_CONFIGURATION", "Run roster exceeds its eligible pool",
        { rule: "RUN_CAPACITY", runId: run.id });
    }
    if (source.rosterPolicy !== undefined) {
      if (source.rosterPolicy?.id !== "capacity-roster-v1" ||
          !Number.isFinite(source.rosterPolicy.minimumWaveCapacityFill) ||
          source.rosterPolicy.minimumWaveCapacityFill <= 0 ||
          source.rosterPolicy.minimumWaveCapacityFill > 1) {
        fail("INVALID_POLICY", "Run rosterPolicy requires capacity-roster-v1 and a Fill threshold in (0, 1]",
          { runId: run.id });
      }
      run.rosterPolicy = { id: source.rosterPolicy.id,
        minimumWaveCapacityFill: source.rosterPolicy.minimumWaveCapacityFill };
    }
    return freeze(run);
  }

  function normalizeStage(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      fail("INVALID_STAGE", "Stage definition must be an object");
    }
    const stage = {
      id: id(source.id, "Stage ID"),
      battlefieldId: id(source.battlefieldId, "Stage battlefieldId"),
      bossId: id(source.bossId, "Stage bossId"),
      waveCount: positiveInteger(source.waveCount, "Stage waveCount"),
      eligibleEnemyIds: ids(source.eligibleEnemyIds, "Stage eligibleEnemyIds", { sort: true }),
      minRosterSize: positiveInteger(source.minRosterSize, "Stage minRosterSize"),
      maxRosterSize: positiveInteger(source.maxRosterSize, "Stage maxRosterSize"),
      progressiveWaves: source.progressiveWaves,
      minimumWaveRosterSize: positiveInteger(source.minimumWaveRosterSize, "Stage minimumWaveRosterSize"),
      mechanics: ids(source.mechanics, "Stage mechanics", { sort: true, allowEmpty: true }),
      enemyScaling: {}
    };
    if (stage.minRosterSize > stage.maxRosterSize ||
        stage.minimumWaveRosterSize > stage.minRosterSize ||
        stage.maxRosterSize > stage.eligibleEnemyIds.length) {
      fail("INVALID_SIZE", "Stage roster limits are inconsistent", { stageId: stage.id });
    }
    if (stage.progressiveWaves !== true) {
      fail("INVALID_WAVE_ELIGIBILITY", "Formal Stages require progressive Wave eligibility",
        { stageId: stage.id });
    }
    if (source.waveEligibleCounts !== undefined) {
      const counts = source.waveEligibleCounts;
      if (!Array.isArray(counts) || counts.length !== stage.waveCount ||
          counts.some((count, index) => !Number.isInteger(count) || count < 1 ||
            count > stage.maxRosterSize || count < stage.minimumWaveRosterSize ||
            (index > 0 && count < counts[index - 1])) ||
          counts.at(-1) < stage.minRosterSize || counts.at(-1) > stage.maxRosterSize) {
        fail("INVALID_WAVE_ELIGIBILITY", "Wave counts must be progressive and end at the selected Stage roster size",
          { stageId: stage.id, counts });
      }
      stage.waveEligibleCounts = counts.slice();
    }
    for (const key of ["hpMultiplier", "damageMultiplier", "speedMultiplier"]) {
      const value = source.enemyScaling?.[key];
      if (!Number.isFinite(value) || value <= 0) {
        fail("INVALID_SCALING", `Stage enemyScaling.${key} must be positive`, { stageId: stage.id, key });
      }
      stage.enemyScaling[key] = value;
    }
    return freeze(stage);
  }

  function createRegistry({ runs, stages } = {}) {
    if (!Array.isArray(runs) || !Array.isArray(stages)) {
      fail("INVALID_REGISTRY", "Run and Stage definitions must be arrays");
    }
    const indexed = (items, normalize, kind) => {
      const entries = items.map(normalize);
      const result = Object.create(null);
      for (const entry of entries) {
        if (Object.hasOwn(result, entry.id)) {
          fail("DUPLICATE_ID", `duplicate ${kind} ID: ${entry.id}`, { id: entry.id });
        }
        result[entry.id] = entry;
      }
      return freeze(result);
    };
    const stageMap = indexed(stages, normalizeStage, "Stage");
    const runMap = indexed(runs, normalizeRun, "Run");
    for (const run of Object.values(runMap)) {
      for (const stageId of run.stageIds) {
        if (!Object.hasOwn(stageMap, stageId)) {
          fail("UNKNOWN_STAGE", `Run references unknown Stage: ${stageId}`,
            { runId: run.id, stageId });
        }
        const stage = stageMap[stageId];
        const outside = stage.eligibleEnemyIds.find(enemyId => !run.eligibleEnemyIds.includes(enemyId));
        if (outside) {
          fail("STAGE_OUTSIDE_RUN", "Stage eligible pool must be within its Run pool",
            { runId: run.id, stageId, enemyId: outside });
        }
        if (stage.minRosterSize >= run.rosterSize) {
          fail("IMPOSSIBLE_CONFIGURATION", "Stage roster cannot be a proper Run subset",
            { rule: "STAGE_SUBSET", runId: run.id, stageId });
        }
      }
      if (run.requireCoverage && run.stageIds.reduce((sum, stageId) =>
          sum + Math.min(stageMap[stageId].maxRosterSize, run.rosterSize - 1), 0) < run.rosterSize) {
        fail("IMPOSSIBLE_CONFIGURATION", "Stage capacities cannot cover the Run roster",
          { rule: "COVERAGE_CAPACITY", runId: run.id });
      }
    }
    return freeze({ runs: runMap, stages: stageMap });
  }

  function runAndStages(registry, runId) {
    const run = registry?.runs?.[runId];
    if (!run || run.id !== runId) fail("UNKNOWN_RUN", `unknown Run: ${runId}`, { runId });
    return { run, stages: run.stageIds.map(stageId => registry.stages[stageId]) };
  }

  // This is the only mapping to RosterPlanner; it neither creates nor advances RNG.
  function toPlannerInput({ registry, runId, catalog, seed }) {
    const { run, stages } = runAndStages(registry, runId);
    return { catalog,
      run: { id: run.id, eligibleEnemyIds: [...run.eligibleEnemyIds],
        rosterSize: run.rosterSize, strictGlobalSubset: run.strictGlobalSubset },
      stages: stages.map(stage => ({ id: stage.id,
        eligibleEnemyIds: [...stage.eligibleEnemyIds], minRosterSize: stage.minRosterSize,
        maxRosterSize: stage.maxRosterSize, waveCount: stage.waveCount,
        progressiveWaves: stage.progressiveWaves,
        minimumWaveRosterSize: stage.minimumWaveRosterSize,
        ...(stage.waveEligibleCounts ? { waveEligibleCounts: [...stage.waveEligibleCounts] } : {}) })),
      seed, requireCoverage: run.requireCoverage,
      ...(run.rosterPolicy ? { policy: { ...run.rosterPolicy } } : {}) };
  }

  function validateBoss(stage, bosses) {
    const boss = bosses?.[stage.bossId];
    if (!boss || boss.id !== stage.bossId) {
      fail("UNKNOWN_BOSS", `Stage references unknown Boss: ${stage.bossId}`,
        { stageId: stage.id, bossId: stage.bossId });
    }
    const cycle = boss.chargeCycle;
    const commonCompatible = SUPPORTED_BOSS_RUNTIME_IDS.includes(stage.bossId) &&
      Array.isArray(boss.adds) && boss.adds.length === 0 &&
      Array.isArray(boss.supportEnemies) && boss.supportEnemies.length === 0 &&
      ["width", "height", "speed", "hp", "maxHp"].every(key =>
        Number.isFinite(boss.stats?.[key]) && boss.stats[key] > 0) &&
      Number.isFinite(boss.stats?.damage) && boss.stats.damage >= 0 &&
      Number.isFinite(boss.contactCooldown) && boss.contactCooldown > 0 &&
      Number.isFinite(boss.analysis?.expectedClearTime);
    const chargeCompatible = stage.bossId === "boss-1" &&
      Array.isArray(boss.mechanics) && boss.mechanics.length === 1 &&
      boss.mechanics[0] === "charge-cycle" &&
      Array.isArray(boss.phases) && boss.phases.length === 4 &&
      ["chase", "telegraph", "charge", "recovery"].every((phase, index) => boss.phases[index] === phase) &&
      ["initialChaseDuration", "chaseDuration", "telegraphDuration", "chargeDuration",
        "chargeSpeed", "recoveryDuration"].every(key => Number.isFinite(cycle?.[key]) && cycle[key] > 0);
    const relayCycle = boss.relayCycle;
    const relayCompatible = stage.bossId === "boss-2-relay-marshal" &&
      Array.isArray(boss.mechanics) && boss.mechanics.length === 1 &&
      boss.mechanics[0] === "relay-marshal-cycle" &&
      Array.isArray(boss.phases) && boss.phases.length === 5 &&
      ["approach", "ground-warning", "burst-telegraph", "burst", "recovery"]
        .every((phase, index) => boss.phases[index] === phase) &&
      ["approachDuration", "groundWarningDuration", "burstTelegraphDuration", "shotSpacing",
        "recoveryDuration", "preferredRange", "projectileSpeed", "projectileLifetime",
        "projectileSize", "hazardRadius", "hazardActiveDuration", "hazardDamageInterval",
        "relayWidth", "relayHeight", "relayHp"].every(key =>
        Number.isFinite(relayCycle?.[key]) && relayCycle[key] > 0) &&
      Number.isFinite(relayCycle?.hazardDamage) && relayCycle.hazardDamage > 0;
    const compatible = commonCompatible && (chargeCompatible || relayCompatible);
    if (!compatible) {
      fail("UNSUPPORTED_BOSS_RUNTIME", `Boss has no compatible live runtime: ${stage.bossId}`,
        { stageId: stage.id, bossId: stage.bossId });
    }
  }

  function validateReferences(run, stages, catalog, battlefields, bosses, continuous) {
    if (!catalog || !battlefields || !bosses || !continuous?.legalTypes ||
        !continuous?.visualArea || !continuous?.capacityArea) {
      fail("MISSING_DEPENDENCY", "Preflight requires enemy, Battlefield, Boss and Continuous Encounter definitions");
    }
    for (const enemyId of run.eligibleEnemyIds) {
      const enemy = catalog[enemyId];
      if (!enemy || enemy.contentEligible === false) {
        fail("UNKNOWN_ENEMY", `Run enemy is unavailable: ${enemyId}`, { runId: run.id, enemyId });
      }
      if (!enemy.stats || !Number.isFinite(enemy.stats.width) || enemy.stats.width <= 0 ||
          !Number.isFinite(enemy.stats.height) || enemy.stats.height <= 0 ||
          !enemy.spawnProfile || !enemy.collision || !enemy.navigation ||
          !Number.isFinite(continuous.visualArea(enemy)) || continuous.visualArea(enemy) <= 0) {
        fail("INVALID_ENEMY_DEFINITION", `Run enemy lacks spawn metadata: ${enemyId}`,
          { runId: run.id, enemyId });
      }
    }
    for (const stage of stages) {
      const unsupportedMechanic = stage.mechanics.find(id =>
        !SUPPORTED_STAGE_MECHANIC_IDS.includes(id));
      if (unsupportedMechanic) {
        fail("UNSUPPORTED_STAGE_MECHANIC", `Stage mechanic has no live runtime: ${unsupportedMechanic}`,
          { stageId: stage.id, mechanicId: unsupportedMechanic });
      }
      if (!battlefields[stage.battlefieldId] ||
          battlefields[stage.battlefieldId].id !== stage.battlefieldId) {
        fail("UNKNOWN_BATTLEFIELD", `Stage references unknown Battlefield: ${stage.battlefieldId}`,
          { stageId: stage.id, battlefieldId: stage.battlefieldId });
      }
      validateBoss(stage, bosses);
    }
  }

  function validatePlan(plan, run, stages, catalog, continuous) {
    if (plan?.runId !== run.id || !Array.isArray(plan.runRoster) ||
        plan.runRoster.length !== run.rosterSize ||
        new Set(plan.runRoster).size !== plan.runRoster.length ||
        plan.runRoster.some(id => !run.eligibleEnemyIds.includes(id)) ||
        (run.strictGlobalSubset && plan.runRoster.length >= Object.values(catalog)
          .filter(enemy => enemy && enemy.contentEligible !== false).length)) {
      fail("INVALID_PLAN", "Planner returned an invalid Run roster", { runId: run.id });
    }
    if (!Array.isArray(plan.stages) || plan.stages.length !== stages.length) {
      fail("INVALID_PLAN", "Planner returned an incomplete Stage plan");
    }
    const covered = new Set();
    stages.forEach((stage, index) => {
      const planned = plan.stages[index];
      if (planned?.stageId !== stage.id || !Array.isArray(planned.roster) ||
          !Array.isArray(planned.waveEligibility) || planned.waveEligibility.length !== stage.waveCount) {
        fail("INVALID_WAVE_ELIGIBILITY", "Planner Wave eligibility does not match Stage order or count",
          { stageId: stage.id });
      }
      const roster = new Set(planned.roster);
      if (roster.size !== planned.roster.length || roster.size < stage.minRosterSize ||
          roster.size > stage.maxRosterSize || roster.size >= plan.runRoster.length ||
          planned.roster.some(type => !plan.runRoster.includes(type) ||
            !stage.eligibleEnemyIds.includes(type))) {
        fail("INVALID_PLAN", "Planner returned an invalid Stage roster", { stageId: stage.id });
      }
      planned.roster.forEach(type => covered.add(type));
      if (stage.waveEligibleCounts && stage.waveEligibleCounts.at(-1) !== roster.size) {
        fail("INVALID_WAVE_ELIGIBILITY", "Wave counts do not end at the selected Stage roster size",
          { stageId: stage.id });
      }
      let previous = new Set();
      planned.waveEligibility.forEach((types, waveIndex) => {
        if (!Array.isArray(types) || types.length < stage.minimumWaveRosterSize ||
            (stage.waveEligibleCounts && types.length !== stage.waveEligibleCounts[waveIndex]) ||
            new Set(types).size !== types.length ||
            types.some(type => !roster.has(type)) ||
            [...previous].some(type => !types.includes(type))) {
          fail("INVALID_WAVE_ELIGIBILITY", "Wave pool is empty, nonprogressive or outside its Stage",
            { stageId: stage.id, waveIndex });
        }
        const legal = continuous.legalTypes({ definitions: catalog, types, enemies: [],
          projectedFill: 0, capacity: continuous.capacityArea() });
        if (legal.length !== types.length || types.some(type => !legal.includes(type))) {
          fail("NO_INITIAL_LEGAL_TYPE", "Wave contains a type that is initially illegal",
            { stageId: stage.id, waveIndex, types, legal });
        }
        if (run.rosterPolicy) {
          const maximumFill = continuous.maximumPoolFill(types, catalog);
          if (!Number.isFinite(maximumFill) ||
              maximumFill + 1e-9 < run.rosterPolicy.minimumWaveCapacityFill) {
            fail("INSUFFICIENT_FILL_CAPACITY", "Wave fails the authored theoretical Fill threshold",
              { stageId: stage.id, waveIndex, maximumFill,
                requiredFill: run.rosterPolicy.minimumWaveCapacityFill });
          }
        }
        previous = new Set(types);
      });
      if (previous.size !== roster.size || [...roster].some(type => !previous.has(type))) {
        fail("INVALID_WAVE_ELIGIBILITY", "Final Wave does not expose the complete Stage roster",
          { stageId: stage.id });
      }
    });
    if (run.requireCoverage && (covered.size !== plan.runRoster.length ||
        plan.runRoster.some(type => !covered.has(type)))) {
      fail("INVALID_PLAN", "Stage rosters do not cover the Run roster", { runId: run.id });
    }
  }

  function stableHash(value) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index++) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  }

  function preflightAttempt({ registry, runId, catalog, battlefields, bosses,
      continuous, planner, seed } = {}) {
    const { run, stages } = runAndStages(registry, runId);
    validateReferences(run, stages, catalog, battlefields, bosses, continuous);
    if (typeof planner?.generateAttemptRosterPlan !== "function") {
      fail("MISSING_PLANNER", "RosterPlanner is unavailable");
    }
    if (run.rosterPolicy && typeof continuous.maximumPoolFill !== "function") {
      fail("MISSING_DEPENDENCY", "Capacity planning requires the shared Continuous Fill calculation");
    }
    let plan;
    try {
      plan = planner.generateAttemptRosterPlan({
        ...toPlannerInput({ registry, runId, catalog, seed }),
        ...(run.rosterPolicy ? { maximumPoolFill: types => continuous.maximumPoolFill(types, catalog) } : {})
      });
    } catch (error) {
      fail("PLANNING_FAILED", error?.message || "roster planning failed",
        { runId, causeCode: error?.code || null, causeDetails: error?.details || null });
    }
    validatePlan(plan, run, stages, catalog, continuous);
    if (run.rosterPolicy && (plan.seed !== seed ||
        plan.policyVersion !== run.rosterPolicy.id ||
        planner.CAPACITY_PROPOSAL_LIMIT !== 256 ||
        !Number.isInteger(plan.proposalIndex) || plan.proposalIndex < 0 ||
        plan.proposalIndex >= planner.CAPACITY_PROPOSAL_LIMIT)) {
      fail("INVALID_PLAN", "Capacity plan lost its original seed or selected proposal identity");
    }
    const identity = run.rosterPolicy
      ? JSON.stringify({ runId: run.id, definitionVersion: run.version,
        policyVersion: plan.policyVersion, policy: run.rosterPolicy,
        proposalLimit: planner.CAPACITY_PROPOSAL_LIMIT, seed,
        proposalIndex: plan.proposalIndex, stages, runRoster: plan.runRoster,
        plannedStages: plan.stages,
        catalog: run.eligibleEnemyIds.map(type => ({ type,
          visualArea: continuous.visualArea(catalog[type]),
          cap: continuous.CALIBRATION.mechanicCaps[type] ??
            continuous.CALIBRATION.maxManagedRegularEnemies })),
        capacityArea: continuous.capacityArea(),
        maxManagedRegularEnemies: continuous.CALIBRATION.maxManagedRegularEnemies })
      : JSON.stringify({ runId: run.id, version: run.version,
        stages, seed, runRoster: plan.runRoster, plannedStages: plan.stages });
    const attemptPlan = freeze({ ...plan, definitionVersion: run.version,
      planId: run.rosterPolicy
        ? `${run.id}@${run.version}+${plan.policyVersion}-s${seed.toString(16).padStart(8, "0")}-p${plan.proposalIndex}-${stableHash(identity)}`
        : `${run.id}@${run.version}-${stableHash(identity)}` });
    return freeze({ run, stages: stages.slice(), plan: attemptPlan });
  }

  const api = Object.freeze({ RunDefinitionError, SUPPORTED_BOSS_RUNTIME_IDS,
    SUPPORTED_STAGE_MECHANIC_IDS,
    createRegistry, toPlannerInput, preflightAttempt });
  global.RunDefinitions = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
