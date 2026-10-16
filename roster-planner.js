// Pure attempt roster planning. This module never reads or advances gameplay RNG.
(function (global) {
  const CAPACITY_ROSTER_POLICY = "capacity-roster-v1";
  const CAPACITY_PROPOSAL_LIMIT = 256;
  class RosterPlanError extends Error {
    constructor(code, reason, details = {}) {
      super(reason);
      this.name = "RosterPlanError";
      this.code = code;
      this.details = details;
    }
  }

  function fail(code, reason, details) {
    throw new RosterPlanError(code, reason, details);
  }

  function id(value, label) {
    if (typeof value !== "string" || !value.trim() || value !== value.trim()) {
      fail("INVALID_ID", `${label} must be a nonempty, trimmed string`, { label, value });
    }
    return value;
  }

  function ids(values, label) {
    if (!Array.isArray(values)) fail("INVALID_IDS", `${label} must be an array`, { label });
    const result = values.map(value => id(value, label));
    if (new Set(result).size !== result.length) fail("DUPLICATE_ID", `${label} contains duplicate IDs`, { label });
    if (!result.length) fail("EMPTY_POOL", `${label} is empty`, { label });
    return result.sort();
  }

  function size(value, label) {
    if (!Number.isInteger(value) || value < 1) {
      fail("INVALID_SIZE", `${label} must be a positive integer`, { label, value });
    }
    return value;
  }

  function catalogMap(catalog) {
    const entries = Array.isArray(catalog)
      ? catalog.map(entry => [entry?.id, entry])
      : catalog && typeof catalog === "object" ? Object.entries(catalog) : null;
    if (!entries || !entries.length) fail("EMPTY_POOL", "catalog is empty", { label: "catalog" });
    const map = new Map();
    for (const [key, metadata] of entries) {
      const enemyId = id(key, "catalog ID");
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
        fail("INVALID_CATALOG", `catalog metadata is invalid for ${enemyId}`, { enemyId });
      }
      if (metadata.id !== undefined && metadata.id !== enemyId) {
        fail("INVALID_CATALOG", `catalog ID disagrees with metadata for ${enemyId}`, { enemyId });
      }
      if (map.has(enemyId)) fail("DUPLICATE_ID", `duplicate catalog ID: ${enemyId}`, { enemyId });
      map.set(enemyId, metadata);
    }
    return map;
  }

  function validatePool(pool, catalog, label) {
    for (const enemyId of pool) {
      if (!catalog.has(enemyId)) fail("UNKNOWN_ENEMY", `${label} contains unknown enemy: ${enemyId}`, { label, enemyId });
      if (catalog.get(enemyId).contentEligible === false) {
        fail("INELIGIBLE_ENEMY", `${label} contains content-ineligible enemy: ${enemyId}`, { label, enemyId });
      }
    }
  }

  // Deliberately local and distinct from ContinuousEncounter's type/position streams.
  function localRng(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x9e3779b9) >>> 0;
      let value = state;
      value = Math.imul(value ^ value >>> 16, 0x21f0aaad);
      value = Math.imul(value ^ value >>> 15, 0x735a2d97);
      return ((value ^ value >>> 15) >>> 0) / 4294967296;
    };
  }

  function shuffled(values, rng) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function combinations(values, count) {
    const result = [];
    function visit(start, chosen) {
      if (chosen.length === count) { result.push(chosen.slice().sort()); return; }
      for (let index = start; index <= values.length - (count - chosen.length); index++) {
        chosen.push(values[index]);
        visit(index + 1, chosen);
        chosen.pop();
      }
    }
    visit(0, []);
    return result;
  }

  function stageOptions(runRoster, stage, rng) {
    const allowed = runRoster.filter(enemyId => stage.eligible.has(enemyId));
    const options = [];
    for (let count = stage.min; count <= Math.min(stage.max, runRoster.length - 1, allowed.length); count++) {
      if (stage.waveEligibleCounts && count !== stage.waveEligibleCounts.at(-1)) continue;
      options.push(...combinations(allowed, count));
    }
    return shuffled(options, rng);
  }

  function allocateStages(runRoster, stages, requireCoverage, rng) {
    const options = stages.map(stage => stageOptions(runRoster, stage, rng));
    if (options.some(list => !list.length)) return null;
    const choices = [];
    function visit(index, covered) {
      if (index === stages.length) return !requireCoverage || covered.size === runRoster.length ? choices.slice() : null;
      const remainingCapacity = stages.slice(index).reduce((sum, stage) => sum + Math.min(stage.max, runRoster.length - 1), 0);
      if (requireCoverage && runRoster.length - covered.size > remainingCapacity) return null;
      const remainingEligible = new Set(stages.slice(index).flatMap(stage => [...stage.eligible]));
      if (requireCoverage && runRoster.some(enemyId => !covered.has(enemyId) && !remainingEligible.has(enemyId))) return null;
      // Prefer a different mix from the preceding Stage; eligibility and coverage still decide legality.
      const previous = new Set(choices.at(-1) || []);
      const overlap = option => option.filter(enemyId => previous.has(enemyId)).length;
      const ordered = options[index].slice().sort((a, b) => overlap(a) - overlap(b));
      for (const option of ordered) {
        choices.push(option);
        const next = new Set([...covered, ...option]);
        const answer = visit(index + 1, next);
        if (answer) return answer;
        choices.pop();
      }
      return null;
    }
    return visit(0, new Set());
  }

  function waveEligibility(roster, waveCount, rng, minimumWaveRosterSize = 1, eligibleCounts = null) {
    const order = shuffled(roster, rng);
    const waves = [];
    for (let index = 0; index < waveCount; index++) {
      const count = eligibleCounts ? eligibleCounts[index] : Math.min(roster.length,
        Math.max(minimumWaveRosterSize, Math.ceil((index + 1) * roster.length / waveCount)));
      waves.push(Object.freeze(order.slice(0, count).sort()));
    }
    return Object.freeze(waves);
  }

  // run: { id, eligibleEnemyIds, rosterSize, strictGlobalSubset? }
  // stage: { id, eligibleEnemyIds, minRosterSize, maxRosterSize, waveCount?, progressiveWaves? }
  function generateAttemptRosterPlan({ catalog, run, stages, seed, requireCoverage = true,
      policy = null, maximumPoolFill = null } = {}) {
    const registry = catalogMap(catalog);
    if (!run || typeof run !== "object") fail("INVALID_RUN", "run definition is required");
    const runId = id(run.id, "run ID");
    const runPool = ids(run.eligibleEnemyIds, "run eligibleEnemyIds");
    validatePool(runPool, registry, "run eligibleEnemyIds");
    const runSize = size(run.rosterSize, "run rosterSize");
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      fail("INVALID_SEED", "seed must be an unsigned 32-bit integer", { seed });
    }
    if (policy !== null) {
      if (policy?.id !== CAPACITY_ROSTER_POLICY ||
          !Number.isFinite(policy.minimumWaveCapacityFill) ||
          policy.minimumWaveCapacityFill <= 0 || policy.minimumWaveCapacityFill > 1 ||
          typeof maximumPoolFill !== "function") {
        fail("INVALID_POLICY", "capacity policy requires a supported ID, threshold and shared Fill calculator",
          { policyId: policy?.id });
      }
    }
    if (typeof requireCoverage !== "boolean" ||
        (run.strictGlobalSubset !== undefined && typeof run.strictGlobalSubset !== "boolean")) {
      fail("INVALID_CONFIG", "subset and coverage flags must be boolean");
    }
    if (runSize > runPool.length) {
      fail("IMPOSSIBLE_CONFIGURATION", "run roster exceeds its eligible pool", { rule: "RUN_CAPACITY", runSize, poolSize: runPool.length });
    }
    const globalEligibleSize = [...registry.values()].filter(metadata => metadata.contentEligible !== false).length;
    if (run.strictGlobalSubset !== false && runSize >= globalEligibleSize) {
      fail("IMPOSSIBLE_CONFIGURATION", "run roster must be a proper subset of the global eligible catalog",
        { rule: "RUN_SUBSET", runSize, globalEligibleSize });
    }
    if (!Array.isArray(stages) || !stages.length) fail("EMPTY_POOL", "stages are empty", { label: "stages" });
    const stageIds = new Set();
    const normalized = stages.map(stage => {
      if (!stage || typeof stage !== "object") fail("INVALID_STAGE", "stage definition is required");
      const stageId = id(stage.id, "stage ID");
      if (stageIds.has(stageId)) fail("DUPLICATE_ID", `duplicate stage ID: ${stageId}`, { stageId });
      stageIds.add(stageId);
      const pool = ids(stage.eligibleEnemyIds, `${stageId} eligibleEnemyIds`);
      validatePool(pool, registry, `${stageId} eligibleEnemyIds`);
      const min = size(stage.minRosterSize, `${stageId} minRosterSize`);
      const max = size(stage.maxRosterSize, `${stageId} maxRosterSize`);
      if (min > max) fail("INVALID_SIZE", `${stageId} minimum exceeds maximum`, { stageId, min, max });
      if (stage.progressiveWaves !== undefined && typeof stage.progressiveWaves !== "boolean") {
        fail("INVALID_CONFIG", `${stageId} progressiveWaves must be boolean`, { stageId });
      }
      if (stage.waveCount !== undefined) size(stage.waveCount, `${stageId} waveCount`);
      if (stage.progressiveWaves && stage.waveCount === undefined) {
        fail("INVALID_SIZE", `${stageId} progressive waves require waveCount`, { stageId });
      }
      if (policy && stage.progressiveWaves !== true) {
        fail("INVALID_POLICY", "capacity planning requires explicit progressive Waves", { stageId });
      }
      const minimumWaveRosterSize = stage.minimumWaveRosterSize === undefined
        ? 1 : size(stage.minimumWaveRosterSize, `${stageId} minimumWaveRosterSize`);
      if (minimumWaveRosterSize > min) {
        fail("INVALID_SIZE", `${stageId} minimum Wave roster exceeds the Stage minimum`,
          { stageId, minimumWaveRosterSize, min });
      }
      let waveEligibleCounts = null;
      if (stage.waveEligibleCounts !== undefined) {
        const counts = stage.waveEligibleCounts;
        if (!stage.progressiveWaves || !Array.isArray(counts) || counts.length !== stage.waveCount ||
            counts.some((count, index) => !Number.isInteger(count) || count < 1 ||
              count > max || count < minimumWaveRosterSize || (index > 0 && count < counts[index - 1])) ||
            counts.at(-1) < min || counts.at(-1) > max) {
          fail("INVALID_WAVE_ELIGIBILITY", `${stageId} waveEligibleCounts must be progressive and end at its Stage roster size`,
            { stageId, counts });
        }
        waveEligibleCounts = counts.slice();
      }
      if (min >= runSize) {
        fail("IMPOSSIBLE_CONFIGURATION", `${stageId} cannot be a proper subset of the run roster`,
          { rule: "STAGE_SUBSET", stageId, min, runSize });
      }
      const eligible = new Set(pool.filter(enemyId => runPool.includes(enemyId)));
      if (eligible.size < min) {
        fail("IMPOSSIBLE_CONFIGURATION", `${stageId} has too few run-eligible enemies`,
          { rule: "STAGE_ELIGIBILITY", stageId, available: eligible.size, min });
      }
      return { id: stageId, eligible, min, max, waveCount: stage.waveCount,
        progressiveWaves: stage.progressiveWaves === true, minimumWaveRosterSize, waveEligibleCounts };
    });
    if (requireCoverage && normalized.reduce((sum, stage) => sum + Math.min(stage.max, runSize - 1), 0) < runSize) {
      fail("IMPOSSIBLE_CONFIGURATION", "stage capacities cannot cover the run roster",
        { rule: "COVERAGE_CAPACITY", runSize });
    }
    function propose(proposalSeed) {
      const rng = localRng(proposalSeed);
      const candidates = combinations(shuffled(runPool, rng), runSize);
      for (const runRoster of candidates) {
        const allocated = allocateStages(runRoster, normalized, requireCoverage, rng);
        if (!allocated) continue;
        const plannedStages = normalized.map((stage, index) => {
          const roster = Object.freeze(allocated[index].slice());
          return Object.freeze({ stageId: stage.id, roster,
            waveEligibility: stage.progressiveWaves
              ? waveEligibility(roster, stage.waveCount, rng, stage.minimumWaveRosterSize,
                stage.waveEligibleCounts) : null });
        });
        return Object.freeze({ runId, seed, runRoster: Object.freeze(runRoster.slice()),
          stages: Object.freeze(plannedStages) });
      }
      fail("IMPOSSIBLE_CONFIGURATION", "no run roster can satisfy all stage eligibility, subset, and coverage rules",
        { rule: "ALLOCATION", runSize, stageIds: normalized.map(stage => stage.id) });
    }
    if (!policy) return propose(seed);
    const failuresByStage = Object.fromEntries(normalized.map(stage => [stage.id, 0]));
    let bestMinimumFill = -Infinity;
    for (let proposalIndex = 0; proposalIndex < CAPACITY_PROPOSAL_LIMIT; proposalIndex++) {
      // Derive each proposal only from the original Attempt seed; no gameplay RNG is read.
      const proposalSeed = (seed + Math.imul(proposalIndex, 0x9e3779b9)) >>> 0;
      const candidate = propose(proposalSeed);
      let minimumFill = Infinity;
      let failed = false;
      candidate.stages.forEach(stage => stage.waveEligibility?.forEach(types => {
        const fill = maximumPoolFill(types);
        if (!Number.isFinite(fill) || fill < 0) {
          fail("INVALID_CAPACITY", "shared Fill calculator returned an invalid capacity", { stageId: stage.stageId, fill });
        }
        minimumFill = Math.min(minimumFill, fill);
        if (fill + 1e-9 < policy.minimumWaveCapacityFill) {
          failuresByStage[stage.stageId]++;
          failed = true;
        }
      }));
      bestMinimumFill = Math.max(bestMinimumFill, minimumFill);
      if (!failed) return Object.freeze({ ...candidate, policyVersion: CAPACITY_ROSTER_POLICY,
        proposalIndex });
    }
    fail("CAPACITY_SEARCH_EXHAUSTED", "no capacity-qualified roster plan in the bounded search",
      { seed, policyVersion: CAPACITY_ROSTER_POLICY, proposalsTried: CAPACITY_PROPOSAL_LIMIT,
        requiredFill: policy.minimumWaveCapacityFill, bestMinimumFill, failuresByStage });
  }

  const api = Object.freeze({ RosterPlanError, CAPACITY_ROSTER_POLICY, CAPACITY_PROPOSAL_LIMIT,
    generateAttemptRosterPlan });
  global.RosterPlanner = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
