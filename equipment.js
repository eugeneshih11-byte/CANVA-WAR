(function (global) {
  "use strict";

  const SLOTS = Object.freeze(["armor", "boots", "core"]);
  const EQUIPMENT = Object.freeze({
    "counter-plate": Object.freeze({ id: "counter-plate", name: "Counter Plate", slot: "armor",
      identity: "Turn a hit into one deliberate close-range control response.", trigger: "Actually lose HP.",
      behavior: "Arms Counter Ready. Your next committed Weapon attack creates a strong radial space-reset that pushes and briefly staggers regular enemies.",
      reset: "Consumes on attack or expires after 2.5 seconds. Does not stack.", practicalUse: "Take a hit, then spend the pulse when you need room to recover." }),
    "phase-boots": Object.freeze({ id: "phase-boots", name: "Phase Boots", slot: "boots",
      identity: "Keep moving to create one bounded escape through a regular enemy.", trigger: "Move continuously for 1.5 seconds.",
      behavior: "Arms Phase Ready. The next regular-enemy contact grants a 0.35 second body phase.",
      reset: "Consumes on regular contact, then has a 3 second cooldown. Walls and Boss remain solid.", practicalUse: "Maintain motion, save the ready state, and cross a dangerous line." }),
    "kinetic-boots": Object.freeze({ id: "kinetic-boots", name: "Kinetic Boots", slot: "boots",
      identity: "Trade continuous fire for a stronger directional control attack.", trigger: "Keep moving after briefly refraining from committed Weapon attacks.",
      behavior: "Eligible travel builds charge. Attacking pauses further charge without erasing it; Kinetic Ready releases a broad control wave on your next attack.",
      reset: "Charge caps at full and consumes once on the next committed attack.", practicalUse: "Stop firing while repositioning, then line up a group and spend the stored wave." }),
    "relay-core": Object.freeze({ id: "relay-core", name: "Relay Core", slot: "core",
      identity: "Reward intentional attack-and-switch Weapon rhythm.", trigger: "Commit an attack, then switch to the other Weapon within 1.25 seconds.",
      behavior: "The first committed attack from the new slot emits one piercing multi-target Relay Pulse.",
      reset: "Consumes on that attack. Repeated switching alone cannot arm it.", practicalUse: "Attack with A, switch promptly, then line up a group before attacking with B." })
  });
  const BY_SLOT = Object.freeze(SLOTS.reduce((result, slot) => {
    result[slot] = Object.values(EQUIPMENT).filter(item => item.slot === slot); return result;
  }, {}));
  const CALIBRATION = Object.freeze({ counterReadyDuration: 2.5, counterRadius: 115,
    counterKnockback: 96, counterStaggerDuration: 0.25, phaseMoveDuration: 1.5,
    phaseDuration: 0.35, phaseCooldown: 3, kineticChargeDistance: 420,
    kineticNoFireDelay: 0.9, kineticRange: 280, kineticHalfWidth: 95, kineticKnockback: 125,
    kineticWaveTravelDuration: 0.12, kineticPushDuration: 0.28,
    relayWindow: 1.25, relayRange: 360, relayHalfWidth: 30, relayKnockback: 54,
    relayDamage: 1 });

  function normalizeOwned(ids) { return [...new Set(Array.isArray(ids) ? ids : [])].filter(id => EQUIPMENT[id]); }
  function normalizeSelection(selection, ownedIds) {
    const owned = new Set(normalizeOwned(ownedIds)); const value = selection && typeof selection === "object" ? selection : {};
    return Object.fromEntries(SLOTS.map(slot => {
      const id = typeof value[slot] === "string" ? value[slot] : "";
      return [slot, owned.has(id) && EQUIPMENT[id].slot === slot ? id : ""];
    }));
  }
  function createRuntime(selection) {
    return { equipped: normalizeSelection(selection, Object.keys(EQUIPMENT)), counter: { ready: false, remaining: 0 },
      phase: { ready: false, moving: 0, cooldown: 0, active: 0 },
      kinetic: { charge: 0, ready: false, noFireRemaining: 0 },
      relay: { sourceSlot: null, remaining: 0, readyForSlot: null } };
  }
  function equipped(runtime, id) { return runtime?.equipped?.[EQUIPMENT[id].slot] === id; }
  function update(runtime, deltaTime, movementDistance) {
    if (!runtime) return []; const events = [], dt = Math.max(0, Number(deltaTime) || 0); const distance = Math.max(0, Number(movementDistance) || 0);
    runtime.counter.remaining = Math.max(0, runtime.counter.remaining - dt); if (!runtime.counter.remaining) runtime.counter.ready = false;
    runtime.phase.cooldown = Math.max(0, runtime.phase.cooldown - dt); runtime.phase.active = Math.max(0, runtime.phase.active - dt);
    runtime.relay.remaining = Math.max(0, runtime.relay.remaining - dt); if (!runtime.relay.remaining) { runtime.relay.sourceSlot = null; runtime.relay.readyForSlot = null; }
    if (equipped(runtime, "phase-boots") && runtime.phase.cooldown <= 0 && runtime.phase.active <= 0) {
      runtime.phase.moving = distance > 0 ? runtime.phase.moving + dt : 0;
      if (!runtime.phase.ready && runtime.phase.moving >= CALIBRATION.phaseMoveDuration) {
        runtime.phase.ready = true; events.push({ kind: "phase-armed" });
      }
    }
    const kineticDelayBefore = Math.max(0, Number(runtime.kinetic.noFireRemaining) || 0);
    runtime.kinetic.noFireRemaining = Math.max(0, kineticDelayBefore - dt);
    if (equipped(runtime, "kinetic-boots") && !runtime.kinetic.ready) {
      if (kineticDelayBefore > 0 && runtime.kinetic.noFireRemaining === 0) {
        events.push({ kind: "kinetic-charge-eligible" });
      }
      const eligibleTime = distance > 0 && runtime.kinetic.noFireRemaining === 0
        ? (dt > 0 ? Math.max(0, dt - Math.min(dt, kineticDelayBefore)) : 0) : 0;
      const eligibleFraction = dt > 0 ? eligibleTime / dt : kineticDelayBefore <= 0 ? 1 : 0;
      const eligibleDistance = distance * eligibleFraction;
      const addedDistance = Math.min(CALIBRATION.kineticChargeDistance - runtime.kinetic.charge, eligibleDistance);
      runtime.kinetic.charge += addedDistance;
      const chargedTime = eligibleDistance > 0 ? eligibleTime * addedDistance / eligibleDistance : 0;
      if (chargedTime > 0) events.push({ kind: "kinetic-charge-eligible-time", amount: chargedTime });
      if (runtime.kinetic.charge >= CALIBRATION.kineticChargeDistance) {
        runtime.kinetic.ready = true; events.push({ kind: "kinetic-charge-full" });
      }
    }
    return events;
  }
  function onDamage(runtime, actualLoss) { if (equipped(runtime, "counter-plate") && actualLoss > 0 && !runtime.counter.ready) { runtime.counter.ready = true; runtime.counter.remaining = CALIBRATION.counterReadyDuration; return { kind: "counter-armed" }; } return null; }
  function onSwitch(runtime, fromSlot, toSlot) {
    if (!equipped(runtime, "relay-core") || runtime.relay.readyForSlot || runtime.relay.sourceSlot !== fromSlot || runtime.relay.remaining <= 0) return null;
    runtime.relay.readyForSlot = toSlot; return { kind: "relay-armed", slot: toSlot };
  }
  function onAttack(runtime, slot) {
    if (!runtime) return [];
    const effects = [];
    if (equipped(runtime, "counter-plate") && runtime.counter.ready) { runtime.counter.ready = false; runtime.counter.remaining = 0; effects.push({ kind: "counter" }); }
    if (equipped(runtime, "kinetic-boots")) {
      if (runtime.kinetic.ready) {
        runtime.kinetic.ready = false; runtime.kinetic.charge = 0; effects.push({ kind: "kinetic" });
      } else effects.push({ kind: "kinetic-charge-paused" });
      runtime.kinetic.noFireRemaining = CALIBRATION.kineticNoFireDelay;
    }
    if (equipped(runtime, "relay-core")) {
      if (runtime.relay.readyForSlot === slot) { effects.push({ kind: "relay" }); runtime.relay.readyForSlot = null; runtime.relay.sourceSlot = null; runtime.relay.remaining = 0; }
      else { runtime.relay.sourceSlot = slot; runtime.relay.remaining = CALIBRATION.relayWindow; }
    }
    return effects;
  }
  function onRegularContact(runtime) {
    if (!equipped(runtime, "phase-boots") || !runtime.phase.ready || runtime.phase.cooldown > 0) return false;
    runtime.phase.ready = false; runtime.phase.moving = 0; runtime.phase.active = CALIBRATION.phaseDuration;
    runtime.phase.cooldown = CALIBRATION.phaseCooldown; return true;
  }
  function stateSnapshot(runtime) {
    if (!runtime) return null;
    return { equipped: { ...runtime.equipped }, counterReady: runtime.counter.ready,
      phaseReady: runtime.phase.ready, phaseActive: runtime.phase.active > 0,
      phaseCooldown: runtime.phase.cooldown > 0,
      kineticReady: runtime.kinetic.ready,
      kineticChargePaused: runtime.kinetic.noFireRemaining > 0,
      kineticChargePercent: Math.round(Math.min(1, runtime.kinetic.charge / CALIBRATION.kineticChargeDistance) * 100),
      relayReady: runtime.relay.readyForSlot !== null, relayReadyForSlot: runtime.relay.readyForSlot };
  }
  function statusLabel(runtime, id) {
    if (!equipped(runtime, id)) return "EMPTY";
    if (id === "counter-plate") return runtime.counter.ready ? "READY" : "IDLE";
    if (id === "phase-boots") return runtime.phase.ready ? "READY" : runtime.phase.active > 0 ? "PHASING" : runtime.phase.cooldown > 0 ? "COOLDOWN" : "CHARGING";
    if (id === "kinetic-boots") {
      const percent = stateSnapshot(runtime).kineticChargePercent;
      return runtime.kinetic.ready ? "READY" : runtime.kinetic.noFireRemaining > 0 ? `PAUSED ${percent}%` : `CHARGING ${percent}%`;
    }
    return runtime.relay.readyForSlot !== null ? "READY" : runtime.relay.sourceSlot !== null ? "LINK WINDOW" : "IDLE";
  }
  global.CanvaWarEquipment = Object.freeze({ SLOTS, EQUIPMENT, BY_SLOT, CALIBRATION, normalizeOwned,
    normalizeSelection, createRuntime, update, onDamage, onSwitch, onAttack, onRegularContact,
    stateSnapshot, statusLabel });
})(globalThis);
