"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const CampaignRoster = require("../campaign-roster.js");

const INITIAL = [
  "normal", "tank", "fast", "ranged", "charger",
  "splitter", "flanker", "swarm", "denier", "support"
];

const UNLOCKS = {
  lancer: 4,
  helix: 9,
  bomber: 16,
  sentry: 24,
  prowler: 33,
  mortar: 46,
  warden: 61,
  reaper: 81
};

const FUTURE = {
  futureScout: 2,
  futureGuard: 14,
  futureHeavy: 29,
  futureCaster: 52,
  futureHunter: 73,
  futureElite: 97,
  futureFinal: 100,
  futureLocked: 101
};

function catalog(extra = {}) {
  const result = Object.create(null);
  for (const id of INITIAL) result[id] = Object.freeze({ id });
  for (const [id, campaignStage] of Object.entries({ ...UNLOCKS, ...extra })) {
    result[id] = Object.freeze({ id, campaignStage });
  }
  return Object.freeze(result);
}

function unlock(definitions, id) {
  return definitions[id].campaignStage ?? 1;
}

function assertFrozen(value) {
  if (value === null || typeof value !== "object") return;
  assert.ok(Object.isFrozen(value));
  for (const child of Object.values(value)) assertFrozen(child);
}

function assertSelection(ids, allowed, maximum) {
  assert.ok(Array.isArray(ids));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length <= maximum);
  assert.ok(ids.includes("normal"));
  assert.ok(ids.includes("tank"));
  for (const id of ids) assert.ok(allowed.has(id), "Unexpected enemy " + id);
  if (ids.includes("support")) {
    assert.ok(ids.includes("denier"), "Support requires a link partner");
  }
}

function checkPlan(result, seed, firstStage, definitions, seen) {
  assert.equal(result.seed, seed);
  assert.equal(result.stages.length, 5);
  const eligible = new Set(Object.keys(definitions).filter(function (id) {
    return unlock(definitions, id) <= firstStage + 4;
  }));
  assertSelection(result.roster, eligible, 7);
  assert.ok(result.roster.length < eligible.size);
  const chapter = new Set(result.roster);

  for (let index = 0; index < result.stages.length; index += 1) {
    const stage = result.stages[index];
    assert.equal(stage.number, firstStage + index);
    assert.equal(stage.waves.length, [2, 2, 2, 3, 4][index]);
    assertSelection(stage.roster, chapter, 5);
    assert.ok(stage.roster.length < chapter.size);
    const stageIds = new Set(stage.roster);
    for (const id of stageIds) {
      assert.ok(unlock(definitions, id) <= stage.number, "Premature unlock " + id);
    }

    let previous = [];
    for (const wave of stage.waves) {
      assertSelection(wave, stageIds, 5);
      for (const id of previous) assert.ok(wave.includes(id));
      for (const id of wave) seen.add(id);
      previous = wave;
    }
    assert.deepEqual(previous, stage.roster);
    assert.ok(stage.waves[0].length <= 3);
    if (stage.number === 1) {
      assert.deepEqual(stage.waves[0], ["normal", "tank"]);
      assert.ok(stage.roster.length <= 3);
      assert.ok(!stage.roster.includes("support"));
    }
    if (stageIds.has("support")) {
      const denierWave = stage.waves.findIndex(wave => wave.includes("denier"));
      const supportWave = stage.waves.findIndex(wave => wave.includes("support"));
      assert.ok(denierWave >= 0 && denierWave <= supportWave);
    }
  }
}

test("100 seeds across all 20 chapters preserve eligibility and cover future definitions", () => {
  const definitions = catalog(FUTURE);
  const seen = new Set();
  const chapterVariants = new Map();
  const stageVariants = new Map();

  for (let firstStage = 1; firstStage <= 96; firstStage += 5) {
    const variants = new Set();
    chapterVariants.set(firstStage, variants);
    for (let seed = 0; seed < 100; seed += 1) {
      const result = CampaignRoster.plan(seed, firstStage, definitions);
      checkPlan(result, seed, firstStage, definitions, seen);
      assertFrozen(result);
      variants.add(result.roster.slice().sort().join(","));
      for (const stage of result.stages) {
        if (!stageVariants.has(stage.number)) stageVariants.set(stage.number, new Set());
        stageVariants.get(stage.number).add(stage.roster.slice().sort().join(","));
      }
    }
  }

  for (const [firstStage, variants] of chapterVariants) {
    assert.ok(variants.size > 1, "No chapter variation at " + firstStage);
  }
  for (const [number, variants] of stageVariants) {
    assert.ok(variants.size > 1, "No stage variation at " + number);
  }
  assert.deepEqual(
    [...seen].sort(),
    Object.keys(definitions).filter(id => unlock(definitions, id) <= 100).sort()
  );
  assert.ok(!seen.has("futureLocked"));
});

test("each scheduled campaign introduction is available on its debut stage", () => {
  const definitions = catalog();
  for (const [id, number] of Object.entries(UNLOCKS)) {
    const firstStage = number - ((number - 1) % 5);
    for (let seed = 0; seed < 100; seed += 1) {
      const result = CampaignRoster.plan(seed, firstStage, definitions);
      assert.ok(result.roster.includes(id));
      const debut = result.stages[number - firstStage];
      assert.ok(debut.roster.includes(id), id + " missing at stage " + number);
      for (const stage of result.stages) {
        if (stage.number < number) assert.ok(!stage.roster.includes(id));
      }
    }
  }
});

test("crowded future unlocks stay bounded and do not leak unselected introductions", () => {
  const additions = {};
  for (let i = 0; i < 12; i += 1) additions["newType" + i] = 5;
  const definitions = catalog(additions);
  const seen = new Set();
  for (let seed = 0; seed < 100; seed += 1) {
    const result = CampaignRoster.plan(seed, 1, definitions);
    checkPlan(result, seed, 1, definitions, seen);
    const omitted = Object.keys(additions).filter(id => !result.roster.includes(id));
    assert.ok(omitted.length > 0);
    for (const stage of result.stages) {
      for (const id of omitted) {
        assert.ok(!stage.roster.includes(id));
        for (const wave of stage.waves) assert.ok(!wave.includes(id));
      }
    }
  }
  for (const id of Object.keys(additions)) assert.ok(seen.has(id));
});

test("planning is repeatable, isolated and independent of catalog insertion order", () => {
  const definitions = catalog(FUTURE);
  const reversed = Object.fromEntries(Object.entries(definitions).reverse());
  const before = JSON.stringify(reversed);
  const expected = CampaignRoster.plan("campaign-seed", 46, definitions);
  CampaignRoster.plan(123456, 96, definitions);
  assert.deepEqual(CampaignRoster.plan("campaign-seed", 46, reversed), expected);
  assert.deepEqual(CampaignRoster.plan("campaign-seed", 46, definitions), expected);
  assert.equal(JSON.stringify(reversed), before);
  assert.ok(!Object.isFrozen(reversed));
  assertFrozen(expected);
  assert.throws(() => expected.roster.push("intruder"), TypeError);
  assert.throws(() => { expected.stages[0].waves[0][0] = "intruder"; }, TypeError);
});

test("browser global matches CommonJS without consuming ambient randomness", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "campaign-roster.js"), "utf8");
  const isolatedMath = Object.create(Math);
  isolatedMath.random = function () {
    throw new Error("Ambient randomness must not be consumed");
  };
  const context = vm.createContext({ Math: isolatedMath });
  vm.runInContext(source, context);
  const definitions = catalog();
  const browser = context.CampaignRoster.plan(42, 81, definitions);
  assert.equal(
    JSON.stringify(browser),
    JSON.stringify(CampaignRoster.plan(42, 81, definitions))
  );
});

test("support cannot enter without an eligible denier", () => {
  const definitions = { ...catalog(), denier: { campaignStage: 101 } };
  for (let seed = 0; seed < 100; seed += 1) {
    const result = CampaignRoster.plan(seed, 96, definitions);
    assert.ok(!result.roster.includes("support"));
    assert.ok(!result.roster.includes("denier"));
  }
});

test("invalid chapter starts and malformed definitions fail explicitly", () => {
  const definitions = catalog();
  for (const firstStage of [0, 2, 5, 7, 95, 97, 100, 101, 1.5, "1", NaN]) {
    assert.throws(() => CampaignRoster.plan(1, firstStage, definitions), RangeError);
  }
  assert.throws(() => CampaignRoster.plan(1, 1, null), TypeError);
  assert.throws(() => CampaignRoster.plan(NaN, 1, definitions), TypeError);
  assert.throws(
    () => CampaignRoster.plan(1, 1, { ...definitions, malformed: { campaignStage: 0 } }),
    RangeError
  );
  assert.throws(
    () => CampaignRoster.plan(1, 1, { normal: {}, tank: {}, fast: {} }),
    RangeError
  );
});
