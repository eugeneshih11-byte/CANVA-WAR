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
      reset: "Consumes on that attack. Repeated switching alone cannot arm it.", practicalUse: "Attack with A, switch promptly, then line up a group before attacking with B." }),
    "impact-liner": Object.freeze({ id: "impact-liner", name: "Impact Liner", slot: "armor", campaignStage: 2,
      identity: "Soften an occasional heavy hit.",
      trigger: "A single hit has damage of at least 12% of maximum HP after shields.",
      behavior: "Reduces the damage from that hit by 25%.",
      reset: "Starts an 8 second cooldown when it reduces damage.",
      practicalUse: "Equip it for enemies with heavy attacks. Small hits leave the protection available." }),
    "slipstream-boots": Object.freeze({ id: "slipstream-boots", name: "Slipstream Boots", slot: "boots", campaignStage: 6,
      identity: "Use a dash to start a short burst of running speed.",
      trigger: "Complete the activation of a dash while the boots are ready.",
      behavior: "Increases ordinary movement speed by 15% for 1.25 seconds.",
      reset: "Starts a 7 second cooldown when the speed boost starts.",
      practicalUse: "Dash out of a crowd, then use the speed boost to keep opening distance." }),
    "deflection-harness": Object.freeze({ id: "deflection-harness", name: "Deflection Harness", slot: "armor", campaignStage: 11,
      identity: "Time a dash to protect the landing.",
      trigger: "Dash while the harness is ready to open a 0.8 second protection window.",
      behavior: "Reduces the first positive damage after shields during the window by 35% and ends the window.",
      reset: "Starts a 10 second cooldown on dash, even if the window expires unused.",
      practicalUse: "Time your dash so the protection is still active when a follow-up hit lands." }),
    "recycler-core": Object.freeze({ id: "recycler-core", name: "Recycler Core", slot: "core", campaignStage: 18,
      identity: "Turn a kill into a faster return of your dash.",
      trigger: "Defeat an enemy while your dash is on cooldown and the core is ready.",
      behavior: "Removes up to 1 second from the remaining dash cooldown.",
      reset: "Starts a 5 second cooldown when it shortens the dash cooldown.",
      practicalUse: "Dash before finishing an enemy to get the cooldown reduction." }),
    "anchor-shell": Object.freeze({ id: "anchor-shell", name: "Anchor Shell", slot: "armor", campaignStage: 30,
      identity: "Hold position to prepare for one hit.",
      trigger: "Stay still for 1.4 seconds while the shell is off cooldown.",
      behavior: "Reduces the next positive damage after shields by 30%. Moving clears any progress and removes the protection.",
      reset: "Starts a 12 second cooldown when it reduces damage. Standing still builds charge again after cooldown.",
      practicalUse: "Hold a firing position when you have room to stand still, then move once the hit is absorbed." }),
    "strider-boots": Object.freeze({ id: "strider-boots", name: "Strider Boots", slot: "boots", campaignStage: 39,
      identity: "Build up a faster dash recovery by traveling.",
      trigger: "Travel 300 world units while the boots are off cooldown. Progress is retained while stationary.",
      behavior: "Shortens the cooldown assigned by your next successful dash by 30%.",
      reset: "Spending the charge starts a 10 second cooldown. Travel during cooldown earns no charge.",
      practicalUse: "Build a charge while circling, then spend it before a stretch where you may need two dashes." }),
    "focusing-core": Object.freeze({ id: "focusing-core", name: "Focusing Core", slot: "core", campaignStage: 53,
      identity: "Follow a Skill with one stronger Weapon attack.",
      trigger: "Activate your Skill while the core is ready.",
      behavior: "Increases the direct Weapon damage of the next committed attack within 3 seconds by 20%.",
      reset: "Starts a 9 second cooldown on Skill activation. An unused charge expires after 3 seconds.",
      practicalUse: "Use your Skill before committing a Weapon attack you can land." }),
    "reprisal-mesh": Object.freeze({ id: "reprisal-mesh", name: "Reprisal Mesh", slot: "armor", campaignStage: 72,
      identity: "Limit the damage of a rapid follow-up hit.",
      trigger: "Lose HP while the mesh is ready to open a 2 second protection window.",
      behavior: "Reduces the next positive damage after shields by 45% and ends the window.",
      reset: "Starts a 14 second cooldown on the initial HP loss, even if the window expires unused.",
      practicalUse: "Equip it against enemies that land several hits in quick succession." }),
    "salvage-core": Object.freeze({ id: "salvage-core", name: "Salvage Core", slot: "core", campaignStage: 93,
      identity: "Recover a small amount of HP by collecting arena pickups.",
      trigger: "Collect an arena pickup while missing HP after the pickup's own effects resolve.",
      behavior: "Restores up to 5% of maximum HP, capped by missing HP.",
      reset: "Starts a 16 second cooldown when it restores HP.",
      practicalUse: "Route toward a pickup when wounded. Collecting at full HP leaves the core ready." })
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
    relayDamage: 1,
    impactThreshold: 0.12, impactReduction: 0.25, impactCooldown: 8,
    slipstreamMultiplier: 1.15, slipstreamDuration: 1.25, slipstreamCooldown: 7,
    deflectionDuration: 0.8, deflectionReduction: 0.35, deflectionCooldown: 10,
    recyclerRecovery: 1, recyclerCooldown: 5,
    anchorChargeTime: 1.4, anchorReduction: 0.30, anchorCooldown: 12,
    striderChargeDistance: 300, striderCooldownMultiplier: 0.70, striderCooldown: 10,
    focusingDuration: 3, focusingDamageMultiplier: 1.20, focusingCooldown: 9,
    reprisalDuration: 2, reprisalReduction: 0.45, reprisalCooldown: 14,
    salvageHealFraction: 0.05, salvageCooldown: 16 });

  function normalizeOwned(ids) { return [...new Set(Array.isArray(ids) ? ids : [])].filter(id => EQUIPMENT[id]); }
  function normalizeSelection(selection, ownedIds) {
    const owned = new Set(normalizeOwned(ownedIds)); const value = selection && typeof selection === "object" ? selection : {};
    return Object.fromEntries(SLOTS.map(slot => {
      const id = typeof value[slot] === "string" ? value[slot] : "";
      return [slot, owned.has(id) && EQUIPMENT[id].slot === slot ? id : ""];
    }));
  }
  function createRuntime(selection) {
    const selected = normalizeSelection(selection, Object.keys(EQUIPMENT));
    const campaign = {};
    for (const id of Object.values(selected)) {
      if (EQUIPMENT[id]?.campaignStage) {
        campaign[id] = { cooldown: 0, remaining: 0, progress: 0, ready: false };
      }
    }
    return { equipped: selected, counter: { ready: false, remaining: 0 },
      phase: { ready: false, moving: 0, cooldown: 0, active: 0 },
      kinetic: { charge: 0, ready: false, noFireRemaining: 0 },
      relay: { sourceSlot: null, remaining: 0, readyForSlot: null },
      ...(Object.keys(campaign).length ? { campaign, campaignFeedback: {} } : {}) };
  }
  function equipped(runtime, id) {
    const item = EQUIPMENT[id];
    return Boolean(item && runtime?.equipped?.[item.slot] === id);
  }

  function recordCampaignFeedback(runtime, itemId, phase, amount) {
    // Keep the latest event per slot item until the presentation layer drains it.
    runtime.campaignFeedback[itemId] = { kind: "campaign-equipment", itemId, phase, amount };
  }

  function drainCampaignFeedback(runtime) {
    if (!runtime?.campaignFeedback) return [];
    const events = Object.values(runtime.campaignFeedback);
    runtime.campaignFeedback = {};
    return events;
  }

  function updateCampaign(runtime, dt, distance) {
    for (const [id, state] of Object.entries(runtime.campaign ?? {})) {
      const cooldownBefore = state.cooldown;
      const eligibleTime = Math.max(0, dt - cooldownBefore);
      const wasTimed = state.remaining > 0;
      state.cooldown = Math.max(0, cooldownBefore - dt);
      state.remaining = Math.max(0, state.remaining - dt);
      if (wasTimed && state.remaining === 0) state.ready = false;

      if (id === "anchor-shell" && distance > 0) {
        state.ready = false;
        state.progress = 0;
      }
      if (state.ready || state.cooldown > 0) continue;

      if (id === "anchor-shell" && distance === 0) {
        state.progress = Math.min(CALIBRATION.anchorChargeTime, state.progress + eligibleTime);
        state.ready = state.progress >= CALIBRATION.anchorChargeTime;
      }
      if (id === "strider-boots") {
        const eligibleDistance = cooldownBefore > 0 && dt > 0 ? distance * (eligibleTime / dt) : distance;
        state.progress = Math.min(CALIBRATION.striderChargeDistance, state.progress + eligibleDistance);
        state.ready = state.progress >= CALIBRATION.striderChargeDistance;
      }
      if (state.ready) recordCampaignFeedback(runtime, id, "ready");
    }
  }

  function onBeforeDamage(runtime, amount, maxHp) {
    if (!Number.isFinite(amount) || amount <= 0) return amount;
    const campaign = runtime?.campaign;
    const impact = campaign?.["impact-liner"];
    if (impact && impact.cooldown === 0 && Number.isFinite(maxHp) && maxHp > 0 &&
        amount >= maxHp * CALIBRATION.impactThreshold) {
      impact.cooldown = CALIBRATION.impactCooldown;
      recordCampaignFeedback(runtime, "impact-liner", "triggered", amount * CALIBRATION.impactReduction);
      return amount * (1 - CALIBRATION.impactReduction);
    }
    const id = runtime?.equipped?.armor;
    const armor = campaign?.[id];
    if (!armor?.ready) return amount;

    // These are the three armor items that can hold a damage reduction ready.
    const reduction = id === "anchor-shell" ? CALIBRATION.anchorReduction
      : id === "deflection-harness" ? CALIBRATION.deflectionReduction : CALIBRATION.reprisalReduction;
    armor.ready = false;
    armor.remaining = 0;
    armor.progress = 0;
    if (id === "anchor-shell") armor.cooldown = CALIBRATION.anchorCooldown;
    recordCampaignFeedback(runtime, id, "triggered", amount * reduction);
    return amount * (1 - reduction);
  }

  function onDash(runtime, dashCooldown) {
    const campaign = runtime?.campaign;
    const slipstream = campaign?.["slipstream-boots"];
    if (slipstream && slipstream.cooldown === 0) {
      slipstream.remaining = CALIBRATION.slipstreamDuration;
      slipstream.cooldown = CALIBRATION.slipstreamCooldown;
      recordCampaignFeedback(runtime, "slipstream-boots", "triggered");
    }
    const deflection = campaign?.["deflection-harness"];
    if (deflection && deflection.cooldown === 0) {
      deflection.ready = true;
      deflection.remaining = CALIBRATION.deflectionDuration;
      deflection.cooldown = CALIBRATION.deflectionCooldown;
      recordCampaignFeedback(runtime, "deflection-harness", "ready");
    }
    const strider = campaign?.["strider-boots"];
    if (!strider?.ready || !Number.isFinite(dashCooldown) || dashCooldown <= 0) return dashCooldown;
    const adjusted = dashCooldown * CALIBRATION.striderCooldownMultiplier;
    strider.ready = false;
    strider.progress = 0;
    strider.cooldown = CALIBRATION.striderCooldown;
    recordCampaignFeedback(runtime, "strider-boots", "triggered", dashCooldown - adjusted);
    return adjusted;
  }

  function getMoveSpeedMultiplier(runtime) {
    return runtime?.campaign?.["slipstream-boots"]?.remaining > 0 ? CALIBRATION.slipstreamMultiplier : 1;
  }

  function onKill(runtime, skillCooldown) {
    const recycler = runtime?.campaign?.["recycler-core"];
    if (!recycler || recycler.cooldown > 0 || !Number.isFinite(skillCooldown) || skillCooldown <= 0) {
      return skillCooldown;
    }
    const recovered = Math.min(skillCooldown, CALIBRATION.recyclerRecovery);
    recycler.cooldown = CALIBRATION.recyclerCooldown;
    recordCampaignFeedback(runtime, "recycler-core", "triggered", recovered);
    return skillCooldown - recovered;
  }

  function onSkill(runtime) {
    const focusing = runtime?.campaign?.["focusing-core"];
    if (!focusing || focusing.cooldown > 0) return;
    focusing.ready = true;
    focusing.remaining = CALIBRATION.focusingDuration;
    focusing.cooldown = CALIBRATION.focusingCooldown;
    recordCampaignFeedback(runtime, "focusing-core", "ready");
  }

  function onPickup(runtime, hp, maxHp) {
    const salvage = runtime?.campaign?.["salvage-core"];
    if (!salvage || salvage.cooldown > 0 || !Number.isFinite(hp) || !Number.isFinite(maxHp) ||
        hp <= 0 || hp >= maxHp) return 0;
    const heal = Math.min(maxHp - hp, maxHp * CALIBRATION.salvageHealFraction);
    salvage.cooldown = CALIBRATION.salvageCooldown;
    recordCampaignFeedback(runtime, "salvage-core", "triggered", heal);
    return heal;
  }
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
    updateCampaign(runtime, dt, distance);
    return events;
  }
  function onDamage(runtime, actualLoss) {
    const reprisal = runtime?.campaign?.["reprisal-mesh"];
    if (reprisal && actualLoss > 0 && reprisal.cooldown === 0) {
      reprisal.ready = true;
      reprisal.remaining = CALIBRATION.reprisalDuration;
      reprisal.cooldown = CALIBRATION.reprisalCooldown;
      recordCampaignFeedback(runtime, "reprisal-mesh", "ready");
    }
    if (equipped(runtime, "counter-plate") && actualLoss > 0 && !runtime.counter.ready) {
      runtime.counter.ready = true;
      runtime.counter.remaining = CALIBRATION.counterReadyDuration;
      return { kind: "counter-armed" };
    }
    return null;
  }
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
    const focusing = runtime.campaign?.["focusing-core"];
    if (focusing?.ready) {
      focusing.ready = false;
      focusing.remaining = 0;
      effects.push({ kind: "campaign-attack-boost", damageMultiplier: CALIBRATION.focusingDamageMultiplier });
      recordCampaignFeedback(runtime, "focusing-core", "triggered");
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
      relayReady: runtime.relay.readyForSlot !== null, relayReadyForSlot: runtime.relay.readyForSlot,
      ...(Object.keys(runtime.campaign ?? {}).length ? {
        campaign: Object.fromEntries(Object.entries(runtime.campaign).map(([id, state]) => [id, { ...state }]))
      } : {}) };
  }
  function statusLabel(runtime, id) {
    if (!equipped(runtime, id)) return "EMPTY";
    if (id === "counter-plate") return runtime.counter.ready ? "READY" : "IDLE";
    if (id === "phase-boots") return runtime.phase.ready ? "READY" : runtime.phase.active > 0 ? "PHASING" : runtime.phase.cooldown > 0 ? "COOLDOWN" : "CHARGING";
    if (id === "kinetic-boots") {
      const percent = stateSnapshot(runtime).kineticChargePercent;
      return runtime.kinetic.ready ? "READY" : runtime.kinetic.noFireRemaining > 0 ? `PAUSED ${percent}%` : `CHARGING ${percent}%`;
    }
    const campaign = runtime.campaign?.[id];
    if (campaign) {
      if (campaign.ready) return "READY";
      if (campaign.remaining > 0) return "ACTIVE";
      if (campaign.cooldown > 0) return `COOLDOWN ${Math.ceil(campaign.cooldown)}s`;
      if (id === "anchor-shell") {
        return `CHARGING ${Math.floor(campaign.progress / CALIBRATION.anchorChargeTime * 100)}%`;
      }
      if (id === "strider-boots") {
        return `CHARGING ${Math.floor(campaign.progress / CALIBRATION.striderChargeDistance * 100)}%`;
      }
      return "READY";
    }
    if (id !== "relay-core") return "EMPTY";
    return runtime.relay.readyForSlot !== null ? "READY" : runtime.relay.sourceSlot !== null ? "LINK WINDOW" : "IDLE";
  }
  global.CanvaWarEquipment = Object.freeze({ SLOTS, EQUIPMENT, BY_SLOT, CALIBRATION, normalizeOwned,
    normalizeSelection, createRuntime, update, onBeforeDamage, onDamage, onDash, getMoveSpeedMultiplier,
    onKill, onSkill, onPickup, onSwitch, onAttack, onRegularContact, drainCampaignFeedback,
    stateSnapshot, statusLabel });
})(globalThis);
