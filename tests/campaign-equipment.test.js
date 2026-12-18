"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../equipment.js");

const equipment = globalThis.CanvaWarEquipment;
const { CALIBRATION } = equipment;

function assertClose(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `Expected ${expected}, received ${actual}`);
}

test("campaign equipment is indexed by slot and available through the ownership APIs", () => {
  const campaign = Object.values(equipment.EQUIPMENT).filter(item => item.campaignStage !== undefined);
  assert.deepEqual(campaign.map(item => item.campaignStage).sort((a, b) => a - b),
    [2, 6, 11, 18, 30, 39, 53, 72, 93]);
  for (const [slot, count] of Object.entries({ armor: 4, boots: 2, core: 3 })) {
    assert.equal(campaign.filter(item => item.slot === slot).length, count);
  }
  for (const item of campaign) {
    assert.ok(Object.isFrozen(item));
    assert.ok(equipment.BY_SLOT[item.slot].includes(item));
    for (const field of ["identity", "trigger", "behavior", "reset", "practicalUse"]) {
      assert.ok(item[field].length > 0);
    }
    assert.deepEqual(equipment.normalizeOwned([item.id, "missing-item", item.id]), [item.id]);
    const selection = { [item.slot]: item.id };
    assert.equal(equipment.normalizeSelection(selection, [item.id])[item.slot], item.id);
    assert.equal(equipment.normalizeSelection(selection, [])[item.slot], "");
  }
});

test("Impact Liner checks post-shield damage against maximum HP and spends only on a heavy hit", () => {
  const runtime = equipment.createRuntime({ armor: "impact-liner" });
  assert.equal(equipment.onBeforeDamage(runtime, 0, 100), 0);
  assert.equal(equipment.onBeforeDamage(runtime, 12), 12);
  assert.equal(equipment.onBeforeDamage(runtime, 11, 100), 11);
  assert.equal(equipment.onBeforeDamage(runtime, 12, 100), 9);
  assert.equal(equipment.onBeforeDamage(runtime, 20, 100), 20);
  assert.deepEqual(equipment.drainCampaignFeedback(runtime), [
    { kind: "campaign-equipment", itemId: "impact-liner", phase: "triggered", amount: 3 }
  ]);
  assert.deepEqual(equipment.drainCampaignFeedback(runtime), []);
  equipment.update(runtime, CALIBRATION.impactCooldown, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 16, 100), 12);
});

test("a committed dash can activate Slipstream Boots and Deflection Harness together", () => {
  const runtime = equipment.createRuntime({ armor: "deflection-harness", boots: "slipstream-boots" });
  assert.equal(equipment.onDash(runtime, 4), 4);
  assert.equal(equipment.getMoveSpeedMultiplier(runtime), 1.15);
  assert.equal(equipment.statusLabel(runtime, "slipstream-boots"), "ACTIVE");
  assert.equal(equipment.onBeforeDamage(runtime, 0, 100), 0);
  assert.equal(equipment.statusLabel(runtime, "deflection-harness"), "READY");
  assertClose(equipment.onBeforeDamage(runtime, 10, 100), 6.5);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.update(runtime, CALIBRATION.slipstreamDuration, 0);
  assert.equal(equipment.getMoveSpeedMultiplier(runtime), 1);
  equipment.onDash(runtime, 4);
  assert.equal(equipment.getMoveSpeedMultiplier(runtime), 1);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);

  equipment.update(runtime, CALIBRATION.deflectionCooldown, 0);
  equipment.onDash(runtime, 4);
  equipment.update(runtime, CALIBRATION.deflectionDuration, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  assert.match(equipment.statusLabel(runtime, "deflection-harness"), /^COOLDOWN/);
});

test("Anchor Shell loses charge on movement and charges only for time past cooldown", () => {
  const runtime = equipment.createRuntime({ armor: "anchor-shell" });
  equipment.update(runtime, 1, 0);
  equipment.update(runtime, 0.5, 2);
  equipment.update(runtime, 1, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.update(runtime, 0.5, 0);
  assert.equal(equipment.statusLabel(runtime, "anchor-shell"), "READY");
  equipment.update(runtime, 0.1, 1);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.update(runtime, CALIBRATION.anchorChargeTime, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 0, 100), 0);
  assertClose(equipment.onBeforeDamage(runtime, 10, 100), 7);
  equipment.update(runtime, CALIBRATION.anchorCooldown + 1, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.update(runtime, 0.5, 0);
  assertClose(equipment.onBeforeDamage(runtime, 10, 100), 7);
});

test("Strider Boots carry charge across idle time and discount exactly one dash", () => {
  const runtime = equipment.createRuntime({ boots: "strider-boots" });
  equipment.update(runtime, 1, 150);
  equipment.update(runtime, 6, 0);
  assert.equal(equipment.statusLabel(runtime, "strider-boots"), "CHARGING 50%");
  assert.equal(equipment.onDash(runtime, 4), 4);
  equipment.update(runtime, 1, 150);
  assert.equal(equipment.onDash(runtime, 0), 0);
  assert.equal(equipment.statusLabel(runtime, "strider-boots"), "READY");
  assertClose(equipment.onDash(runtime, 4), 2.8);
  assert.equal(equipment.onDash(runtime, 4), 4);
  equipment.update(runtime, CALIBRATION.striderCooldown - 1, 600);
  equipment.update(runtime, 2, 300);
  assert.equal(equipment.statusLabel(runtime, "strider-boots"), "CHARGING 50%");
});

test("Recycler Core spends cooldown only when a kill advances Skill recovery", () => {
  const runtime = equipment.createRuntime({ core: "recycler-core" });
  assert.equal(equipment.onKill(runtime, 0), 0);
  assert.equal(equipment.onKill(runtime, 0.25), 0);
  assert.equal(equipment.onKill(runtime, 4), 4);
  equipment.update(runtime, CALIBRATION.recyclerCooldown, 0);
  assert.equal(equipment.onKill(runtime, 4), 3);
});

test("Focusing Core adds one attack modifier alongside legacy equipment effects", () => {
  const runtime = equipment.createRuntime({ core: "focusing-core", armor: "counter-plate" });
  assert.deepEqual(equipment.onAttack(runtime, "A"), []);
  assert.deepEqual(equipment.onDamage(runtime, 1), { kind: "counter-armed" });
  equipment.onSkill(runtime);
  assert.deepEqual(equipment.onAttack(runtime, "A"), [
    { kind: "counter" },
    { kind: "campaign-attack-boost", damageMultiplier: 1.2 }
  ]);
  equipment.onSkill(runtime);
  assert.deepEqual(equipment.onAttack(runtime, "A"), []);
  equipment.update(runtime, CALIBRATION.focusingCooldown, 0);
  equipment.onSkill(runtime);
  equipment.update(runtime, CALIBRATION.focusingDuration, 0);
  assert.deepEqual(equipment.onAttack(runtime, "B"), []);
  assert.match(equipment.statusLabel(runtime, "focusing-core"), /^COOLDOWN/);
});

test("Reprisal Mesh arms after HP loss and protects only one follow-up within its window", () => {
  const runtime = equipment.createRuntime({ armor: "reprisal-mesh" });
  equipment.onDamage(runtime, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.onDamage(runtime, 10);
  assert.equal(equipment.onBeforeDamage(runtime, 0, 100), 0);
  assertClose(equipment.onBeforeDamage(runtime, 10, 100), 5.5);
  equipment.onDamage(runtime, 5.5);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
  equipment.update(runtime, CALIBRATION.reprisalCooldown, 0);
  equipment.onDamage(runtime, 10);
  equipment.update(runtime, CALIBRATION.reprisalDuration, 0);
  assert.equal(equipment.onBeforeDamage(runtime, 10, 100), 10);
});

test("Salvage Core caps recovery by missing HP and only spends cooldown on healing", () => {
  const runtime = equipment.createRuntime({ core: "salvage-core" });
  assert.equal(equipment.onPickup(runtime, 0, 100), 0);
  assert.equal(equipment.onPickup(runtime, 100, 100), 0);
  assert.equal(equipment.onPickup(runtime, 98, 100), 2);
  assert.equal(equipment.onPickup(runtime, 50, 100), 0);
  equipment.update(runtime, CALIBRATION.salvageCooldown, 0);
  assert.equal(equipment.onPickup(runtime, 50, 100), 5);
});

test("the same equipment runtime carries timers and charge across a stage transition", () => {
  const runtime = equipment.createRuntime({ armor: "impact-liner", boots: "strider-boots", core: "focusing-core" });
  equipment.onBeforeDamage(runtime, 12, 100);
  equipment.onSkill(runtime);
  equipment.update(runtime, 1, 150);

  const previousStage = equipment.stateSnapshot(runtime);
  equipment.update(runtime, 0, 0);
  assert.deepEqual(equipment.stateSnapshot(runtime), previousStage);

  equipment.update(runtime, 1, 150);
  assert.equal(equipment.onBeforeDamage(runtime, 12, 100), 12);
  assertClose(equipment.onDash(runtime, 4), 2.8);
  assert.equal(equipment.onAttack(runtime, "A")[0].kind, "campaign-attack-boost");
  assert.equal(previousStage.campaign["strider-boots"].progress, 150);
});

test("campaign hooks pass through cleanly with a legacy loadout", () => {
  const runtime = equipment.createRuntime({ armor: "counter-plate", boots: "phase-boots", core: "relay-core" });
  assert.equal(equipment.onBeforeDamage(runtime, 16, 100), 16);
  assert.equal(equipment.onDash(runtime, 4), 4);
  assert.equal(equipment.getMoveSpeedMultiplier(runtime), 1);
  assert.equal(equipment.onKill(runtime, 2), 2);
  equipment.onSkill(runtime);
  assert.equal(equipment.onPickup(runtime, 50, 100), 0);
  assert.deepEqual(equipment.drainCampaignFeedback(runtime), []);
  assert.deepEqual(equipment.onAttack(runtime, "A"), []);
  assert.deepEqual(equipment.onSwitch(runtime, "A", "B"), { kind: "relay-armed", slot: "B" });
  assert.deepEqual(equipment.onAttack(runtime, "B"), [{ kind: "relay" }]);
  assert.deepEqual(equipment.update(runtime, 1.5, 1), [{ kind: "phase-armed" }]);
  assert.equal(equipment.onRegularContact(runtime), true);
});
