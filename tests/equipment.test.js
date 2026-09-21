const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const context = {}; context.globalThis = context; vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "equipment.js"), "utf8"), context);
const Equipment = context.CanvaWarEquipment;

test("selection permits owned slot items and normalizes locked or wrong-slot entries", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.normalizeSelection({ armor: "counter-plate", boots: "relay-core" }, ["counter-plate", "relay-core"]))), { armor: "counter-plate", boots: "", core: "" });
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.normalizeSelection({ armor: "counter-plate" }, []))), { armor: "", boots: "", core: "" });
});

test("counter arms only from actual loss and consumes once on a committed attack", () => {
  const runtime = Equipment.createRuntime({ armor: "counter-plate" });
  assert.equal(Equipment.onDamage(runtime, 0), null);
  assert.equal(Equipment.onDamage(runtime, 1).kind, "counter-armed");
  assert.equal(Equipment.onDamage(runtime, 1), null);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 0))), [{ kind: "counter" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 0))), []);
});

test("phase needs sustained movement, only consumes on regular contact, and observes cooldown", () => {
  const runtime = Equipment.createRuntime({ boots: "phase-boots" });
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 1.49, 30))), []); assert.equal(runtime.phase.ready, false);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 0.02, 1))), [{ kind: "phase-armed" }]); assert.equal(runtime.phase.ready, true);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 2, 10))), []);
  assert.equal(Equipment.onRegularContact(runtime), true); assert.equal(runtime.phase.active > 0, true);
  assert.equal(Equipment.onRegularContact(runtime), false);
  Equipment.update(runtime, 3.1, 0); assert.equal(runtime.phase.cooldown, 0);
});

test("kinetic preserves charge while attacks restart qualification and only eligible travel charges", () => {
  const runtime = Equipment.createRuntime({ boots: "kinetic-boots" });
  Equipment.update(runtime, 0, 100); assert.equal(runtime.kinetic.charge, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 0))), [{ kind: "kinetic-charge-paused" }]);
  assert.equal(runtime.kinetic.charge, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 0.5, 120))), []);
  assert.equal(runtime.kinetic.charge, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 1))), [{ kind: "kinetic-charge-paused" }]);
  assert.equal(runtime.kinetic.noFireRemaining, Equipment.CALIBRATION.kineticNoFireDelay);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 0.9, 180))), [{ kind: "kinetic-charge-eligible" }]);
  assert.equal(runtime.kinetic.charge, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 0.5, 320))), [
    { kind: "kinetic-charge-eligible-time", amount: 0.5 }, { kind: "kinetic-charge-full" }
  ]);
  assert.equal(runtime.kinetic.charge, 420); assert.equal(runtime.kinetic.ready, true);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.update(runtime, 1, 999))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 0))), [{ kind: "kinetic" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 0))), [{ kind: "kinetic-charge-paused" }]);
});

test("relay requires attack then switch then new-slot attack; switching alone cannot arm or duplicate", () => {
  const runtime = Equipment.createRuntime({ core: "relay-core" });
  assert.equal(Equipment.onSwitch(runtime, 0, 1), null);
  Equipment.onAttack(runtime, 0); assert.equal(Equipment.onSwitch(runtime, 0, 1).kind, "relay-armed");
  assert.equal(Equipment.onSwitch(runtime, 1, 0), null);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 1))), [{ kind: "relay" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.onAttack(runtime, 1))), []);

  const expired = Equipment.createRuntime({ core: "relay-core" });
  Equipment.onAttack(expired, 0); Equipment.update(expired, Equipment.CALIBRATION.relayWindow + 0.01, 0);
  assert.equal(Equipment.onSwitch(expired, 0, 1), null);
});

test("runtime snapshots and Build Detail labels expose concise state without timers", () => {
  const runtime = Equipment.createRuntime({ armor: "counter-plate", boots: "kinetic-boots", core: "relay-core" });
  assert.equal(Equipment.statusLabel(runtime, "counter-plate"), "IDLE");
  Equipment.onDamage(runtime, 1); Equipment.update(runtime, 0, 210);
  assert.equal(Equipment.statusLabel(runtime, "counter-plate"), "READY");
  assert.equal(Equipment.statusLabel(runtime, "kinetic-boots"), "CHARGING 50%");
  runtime.kinetic.noFireRemaining = Equipment.CALIBRATION.kineticNoFireDelay;
  assert.equal(Equipment.statusLabel(runtime, "kinetic-boots"), "PAUSED 50%");
  assert.deepEqual(JSON.parse(JSON.stringify(Equipment.stateSnapshot(runtime))), {
    equipped: { armor: "counter-plate", boots: "kinetic-boots", core: "relay-core" },
    counterReady: true, phaseReady: false, phaseActive: false, phaseCooldown: false,
    kineticReady: false, kineticChargePaused: true, kineticChargePercent: 50,
    relayReady: false, relayReadyForSlot: null
  });
});
