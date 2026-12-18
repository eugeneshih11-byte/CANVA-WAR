(function (root, factory) {
  "use strict";

  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CampaignRoster = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CHAPTER_LENGTH = 5;
  const WAVE_COUNTS = [2, 2, 2, 3, 4];
  const CORE = ["normal", "tank"];
  const CHAPTER_SPECIALISTS = 5;
  const STAGE_SPECIALISTS = 3;

  // Planning owns a private random stream. No combat or placement RNG is used.
  function createRandom(seed, firstStage) {
    const key = JSON.stringify([seed, firstStage]);
    let state = 2166136261;
    for (let i = 0; i < key.length; i += 1) {
      state = Math.imul(state ^ key.charCodeAt(i), 16777619);
    }

    return function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(values, random) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const previous = result[i];
      result[i] = result[j];
      result[j] = previous;
    }
    return result;
  }

  function deepFreeze(value) {
    if (value !== null && typeof value === "object") {
      Object.keys(value).forEach(function (key) {
        deepFreeze(value[key]);
      });
      Object.freeze(value);
    }
    return value;
  }

  function unlockStage(definition) {
    return definition.campaignStage === undefined ? 1 : definition.campaignStage;
  }

  // A support selection consumes a specialist slot for its link partner too.
  // Resolve dependencies before checking capacity so a partial selection cannot leak.
  function addSpecialist(selected, id, available, limit) {
    if (selected.includes(id)) return true;
    if (!available.has(id)) return false;

    const additions = [];
    if (id === "support" && !selected.includes("denier")) {
      if (!available.has("denier")) return false;
      additions.push("denier");
    }
    additions.push(id);
    if (selected.length + additions.length > limit) return false;
    selected.push(...additions);
    return true;
  }

  function selectChapter(ids, unlocks, firstStage, random) {
    const lastStage = firstStage + CHAPTER_LENGTH - 1;
    const candidates = ids.filter(function (id) {
      return !CORE.includes(id) && unlocks.get(id) <= lastStage;
    });
    const available = new Set(candidates);
    const selected = [];
    const limit = Math.min(CHAPTER_SPECIALISTS, candidates.length - 1);

    // Reserve opening variety even if many future definitions unlock together.
    const opening = candidates.filter(function (id) {
      return unlocks.get(id) <= firstStage;
    });
    const openingAvailable = new Set(opening);
    const openingLimit = Math.min(2, limit);
    for (const id of shuffle(opening, random)) {
      if (selected.length >= openingLimit) break;
      addSpecialist(selected, id, openingAvailable, openingLimit);
    }

    // New definitions use exactly the same admission rules as existing ones.
    // Stage 1 defaults are the initial catalog, not a batch of introductions.
    const introductions = candidates.filter(function (id) {
      const stage = unlocks.get(id);
      return stage > 1 && stage >= firstStage;
    });
    for (const id of shuffle(introductions, random)) {
      addSpecialist(selected, id, available, limit);
    }
    for (const id of shuffle(candidates, random)) {
      if (selected.length >= limit) break;
      addSpecialist(selected, id, available, limit);
    }
    return selected;
  }

  function selectStage(chapter, unlocks, number, usage, random) {
    const eligible = chapter.filter(function (id) {
      return unlocks.get(id) <= number;
    });
    const available = new Set(eligible);
    const selected = [];
    const desired = number === 1 ? 1 : 2 + Math.floor(random() * 2);
    const limit = Math.min(desired, STAGE_SPECIALISTS, chapter.length - 1);

    // Prefer a selected enemy's debut, then rotate less-used chapter members.
    // Shuffle before the stable sort to break ties independently for each stage.
    const ordered = shuffle(eligible, random);
    ordered.sort(function (a, b) {
      const debutA = number > 1 && unlocks.get(a) === number;
      const debutB = number > 1 && unlocks.get(b) === number;
      return Number(debutB) - Number(debutA) || usage.get(a) - usage.get(b);
    });

    for (const id of ordered) {
      if (selected.length >= limit) break;
      addSpecialist(selected, id, available, limit);
    }
    for (const id of selected) {
      usage.set(id, usage.get(id) + 1);
    }
    return selected;
  }

  function buildWaves(specialists, count, number, random) {
    const ordered = shuffle(specialists, random);
    const supportIndex = ordered.indexOf("support");
    const denierIndex = ordered.indexOf("denier");
    if (supportIndex !== -1 && supportIndex < denierIndex) {
      ordered[supportIndex] = "denier";
      ordered[denierIndex] = "support";
    }

    // Keep a dense opening option alongside normal enemies under the active cap.
    // Later waves extend eligibility without scheduling individual spawns.
    const openingCount = number === 1 ? 0 : Math.min(1, ordered.length);
    const waves = [];
    for (let wave = 0; wave < count; wave += 1) {
      const introduced = openingCount + Math.floor(
        ((ordered.length - openingCount) * wave) / (count - 1)
      );
      waves.push(CORE.concat(ordered.slice(0, introduced)));
    }
    return waves;
  }

  function plan(seed, firstStage, definitions) {
    if (!Number.isInteger(firstStage) || firstStage < 1 ||
        firstStage > 96 || (firstStage - 1) % CHAPTER_LENGTH !== 0) {
      throw new RangeError("firstStage must be a chapter start from 1 through 96");
    }
    if (typeof seed !== "string" && !Number.isFinite(seed)) {
      throw new TypeError("seed must be a string or finite number");
    }
    if (!definitions || typeof definitions !== "object" || Array.isArray(definitions)) {
      throw new TypeError("definitions must be an enemy dictionary");
    }

    // Canonical ordering makes the result independent of dictionary insertion order.
    const ids = Object.keys(definitions).sort();
    const unlocks = new Map();
    for (const id of ids) {
      const definition = definitions[id];
      if (!definition || typeof definition !== "object") {
        throw new TypeError("Invalid enemy definition for " + id);
      }
      const stage = unlockStage(definition);
      if (!Number.isInteger(stage) || stage < 1) {
        throw new RangeError("Invalid campaignStage for " + id);
      }
      unlocks.set(id, stage);
    }
    for (const id of CORE) {
      if (!unlocks.has(id) || unlocks.get(id) > firstStage) {
        throw new RangeError("Missing opening enemy " + id);
      }
    }

    const random = createRandom(seed, firstStage);
    const chapter = selectChapter(ids, unlocks, firstStage, random);
    if (chapter.length < 2) {
      throw new RangeError("Insufficient eligible enemies for chapter and stage subsets");
    }
    const usage = new Map(chapter.map(function (id) {
      return [id, 0];
    }));
    const stages = WAVE_COUNTS.map(function (count, index) {
      const number = firstStage + index;
      const specialists = selectStage(chapter, unlocks, number, usage, random);
      const waves = buildWaves(specialists, count, number, random);
      return {
        number,
        roster: waves[waves.length - 1].slice(),
        waves
      };
    });

    return deepFreeze({
      seed,
      roster: CORE.concat(chapter),
      stages
    });
  }

  return Object.freeze({ plan, waveCounts: Object.freeze(WAVE_COUNTS) });
});
