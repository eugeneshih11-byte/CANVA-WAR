const assert = require("node:assert/strict");
const test = require("node:test");
const Weapons = require("../weapons.js");
const Build = require("../build.js");

const campaign = [
  { id: "twin", stage: 3, mod: "bench-rest", evolution: "duplex", shared: "rapid-fire",
    field: "laneSpacing", values: [24, 18, 12], evolved: { pairedHitMultiplier: 1.35 } },
  { id: "needle", stage: 12, mod: "accelerator", evolution: "throughline", shared: "heavy-shot",
    field: "fullChargeDistance", values: [340, 285, 230], evolved: { chargedBonusPierce: 2 } },
  { id: "flak", stage: 27, mod: "packed-canister", evolution: "afterburst", shared: "rapid-fire",
    field: "shardCount", values: [6, 8, 10],
    evolved: { secondaryRingDelay: 0.16, secondaryRingDamageMultiplier: 0.5 } },
  { id: "helix", stage: 44, mod: "wide-winding", evolution: "resonant-crests", shared: "heavy-shot",
    field: "waveAmplitude", values: [12, 18, 24],
    evolved: { crestOffset: 16, crestDamageMultiplier: 1.4 } },
  { id: "comet-cannon", stage: 66, mod: "dense-trail", evolution: "overlapping-wake", shared: "rapid-fire",
    field: "nodeSpacing", values: [105, 90, 75], evolved: { nodeRadius: 48 } },
  { id: "prism", stage: 89, mod: "polished-faces", evolution: "spectrum-fork", shared: "heavy-shot",
    field: "ricochetCount", values: [1, 2, 3], evolved: { forkAngleDegrees: 24, forkDamageMultiplier: 0.55 } }
];

test("campaign unlock definitions are frozen projectile weapons with Armory references", () => {
  assert.deepEqual(Weapons.WEAPON_LIST.filter(weapon => Number.isInteger(weapon.campaignStage))
    .map(weapon => [weapon.id, weapon.campaignStage]), campaign.map(({ id, stage }) => [id, stage]));
  const state = Build.createBuildState();
  for (const { id } of campaign) {
    const weapon = Weapons.DEFINITIONS[id];
    const resolved = Build.resolveWeaponStats(weapon, state);
    const reference = Weapons.WEAPON_REFERENCES[id];
    assert.ok(Object.isFrozen(weapon.campaignEffects));
    assert.equal(weapon.attackKind, "projectile");
    assert.equal(resolved.damage, weapon.damage);
    assert.equal(resolved.evolutionId, null);
    assert.deepEqual(resolved.campaignEffects, weapon.campaignEffects);
    assert.notStrictEqual(resolved.campaignEffects, weapon.campaignEffects);
    assert.ok(reference.mechanics.length > 0);
    for (const field of reference.statFields) assert.ok(Number.isFinite(resolved[field]), `${id}.${field}`);
    for (const upgradeId of weapon.supportedWeaponUpgrades) {
      assert.ok(Build.isUpgradeCompatible(weapon, upgradeId));
      assert.ok(reference.sharedInteractions[upgradeId]);
    }
    assert.equal(Build.isUpgradeCompatible(weapon, "split-shot"), false);
  }
});

for (const { id, mod, evolution, shared, field, values, evolved } of campaign) {
  test(`${id} progression requires its loadout and both evolution prerequisites`, () => {
    const weapon = Weapons.DEFINITIONS[id];
    const loadout = ["starter", id];
    const offers = (state, equipped) => Build.generateRewardChoices(state, 100, undefined, equipped)
      .map(reward => reward.id);
    let state = Build.createBuildState();
    const apply = rewardId => {
      const result = Build.applyReward(state, rewardId, { loadout });
      assert.ok(result.applied, rewardId);
      state = result.buildState;
    };

    assert.ok(offers(state, loadout).includes(mod));
    assert.ok(!offers(state, ["starter"]).includes(mod));
    assert.equal(Build.applyReward(state, mod, { loadout: ["starter"] }).applied, false);
    assert.equal(Build.resolveWeaponStats(weapon, state).campaignEffects[field], values[0]);

    apply(shared);
    apply(shared);
    assert.ok(!offers(state, loadout).includes(evolution));
    for (const expected of values.slice(1)) {
      const nextLines = Build.getNextRewardEffectLines(state, mod);
      assert.ok(nextLines.length > 0);
      apply(mod);
      assert.deepEqual(Build.getCurrentRewardEffectLines(state, mod), nextLines);
      assert.equal(Build.resolveWeaponStats(weapon, state).campaignEffects[field], expected);
    }
    assert.ok(!offers(state, loadout).includes(mod));
    const modOnly = Build.createBuildState({ weaponModsByWeaponId: { [id]: { [mod]: 2 } } });
    assert.ok(!offers(modOnly, loadout).includes(evolution));
    assert.ok(offers(state, loadout).includes(evolution));
    assert.ok(!offers(state, ["starter"]).includes(evolution));
    assert.equal(Build.applyReward(state, evolution, { loadout: ["starter"] }).applied, false);

    apply(evolution);
    const resolved = Build.resolveWeaponStats(weapon, Build.createBuildState(state));
    assert.equal(resolved.evolutionId, evolution);
    assert.equal(resolved.campaignEffects[field], values[2]);
    for (const [key, value] of Object.entries(evolved)) assert.equal(resolved.campaignEffects[key], value);
    assert.equal(weapon.campaignEffects[field], values[0]);
    assert.ok(!offers(state, loadout).includes(evolution));

    const unrelated = campaign.filter(entry => entry.id !== id);
    const currentOffers = offers(state, loadout);
    assert.ok(unrelated.every(entry => !currentOffers.includes(entry.mod) && !currentOffers.includes(entry.evolution)));
  });
}

test("campaign scaling composes with Heavy Shot, and the shared fire cap still applies", () => {
  const state = Build.createBuildState({ sharedUpgrades: { "rapid-fire": 4, "heavy-shot": 2, "split-shot": 2 } });
  const twin = Weapons.DEFINITIONS.twin;
  const resolved = Build.resolveWeaponStats({ ...twin, fireRate: 10 }, state);
  assert.equal(resolved.playerDamage, 4);
  assert.equal(resolved.damage, twin.damage * 2);
  assert.equal(resolved.projectileCount, twin.projectileCount);
  assert.equal(resolved.bulletSize, twin.bulletSize + 2);
  assert.equal(resolved.fireRate, 12);
  assert.equal(resolved.fireRate, Weapons.MAX_FIRE_RATE);

  const starter = Build.resolveWeaponStats(Weapons.STARTER, state);
  assert.equal(starter.damage, 4 * 0.65);
  assert.equal(starter.projectileCount, 3);
  assert.equal(starter.spreadDegrees, 12);
  assert.equal(starter.campaignEffects, undefined);
});

test("Starter reward pool keeps its previous order and excludes campaign rewards", () => {
  const state = Build.createBuildState();
  const choices = Build.generateRewardChoices(state, 100, undefined, ["starter"]);
  assert.deepEqual(choices.map(reward => reward.id), [
    "rapid-fire", "heavy-shot", "split-shot", "vitality", "swift-feet"
  ]);
});
