// Optional, in-memory observations. This module has no gameplay dependencies.
(function (global) {
  const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const nonNegative = value => Number.isFinite(value) ? Math.max(0, value) : 0;
  const increment = (counts, type, amount = 1) => {
    if (typeof type === "string" && type) {
      Object.defineProperty(counts, type, { value: (Object.hasOwn(counts, type) ? counts[type] : 0) + amount,
        writable: true, enumerable: true, configurable: true });
    }
  };
  function isEnabled(search = "") {
    try { return new URLSearchParams(search).get("playtest") === "1"; }
    catch { return false; }
  }
  function createTelemetry(options = {}) {
    const enabled = options.enabled === true;
    const warn = (operation, error) => {
      if (!enabled) return;
      try { (options.warn || global.console?.warn)?.(`[Playtest telemetry] ${operation} failed`, error); }
      catch { /* Diagnostics must not interrupt gameplay either. */ }
    };
    const safe = (operation, callback, fallback = null) => (...args) => {
      if (!enabled) return fallback;
      try { return callback(...args); }
      catch (error) { warn(operation, error); return fallback; }
    };
    const timestamp = () => {
      try { return options.now ? options.now() : new Date().toISOString(); }
      catch (error) { warn("timestamp", error); return null; }
    };
    let configuration = {}, environment = {};
    if (enabled) {
      try { configuration = copy(options.configuration || {}); environment = copy(options.environment || {}); }
      catch (error) { warn("configuration snapshot", error); }
    }
    let sequence = 0, run = null, encounter = null;
    const completedRuns = [];
    const rosterPlanningFailures = [];
    const enemyMetadata = configuration.enemies || {};
    const maxActiveEnemies = configuration.maxActiveEnemies ?? configuration.config?.maxActiveEnemies ?? Infinity;

    function observeHp(hp, maxHp) {
      if (!encounter || !Number.isFinite(hp)) return;
      const data = encounter.data;
      data.endHp = hp;
      data.minimumHp = Math.min(data.minimumHp, hp);
      if (maxHp > 0) data.minimumHpRatio = Math.min(data.minimumHpRatio, hp / maxHp);
      run.finalPlayerHp = hp;
    }
    function encounterSnapshot() {
      const data = encounter.data, duration = data.encounterElapsedTime;
      const actualClearTime = data.outcome === "clear" ? duration : null;
      const weaponMetrics = Object.fromEntries(Object.entries(data.weaponMetrics).map(([id, metrics]) =>
        [id, { ...metrics, killsPerActiveCombatSecond: duration > 0 ? metrics.kills / duration : 0 }]));
      return copy({ ...data, weaponMetrics, encounterElapsedTime: duration, actualClearTime, activeCombatTime: duration,
        clearTimeRatio: actualClearTime !== null && data.analysis.expectedClearTime > 0
          ? actualClearTime / data.analysis.expectedClearTime : null,
        averageActiveEnemyCount: duration > 0 ? encounter.enemyIntegral / duration : 0,
        averageActiveThreat: duration > 0 ? encounter.threatIntegral / duration : 0,
        averageVisibleFill: data.fillSampleTime > 0 ? data.fillIntegral / data.fillSampleTime : data.visibleFill });
    }
    function runSnapshot() {
      if (!run) return copy(completedRuns.at(-1) || null);
      return copy({ ...run, encounters: [...run.encounters, ...(encounter ? [encounterSnapshot()] : [])] });
    }
    function finishEncounter({ outcome, player } = {}) {
      if (!run || !encounter) return;
      const endPlayer = copy(player || encounter.data.playerStart);
      observeHp(endPlayer.playerHp, endPlayer.playerMaxHp);
      encounter.data.playerEnd = endPlayer;
      encounter.data.playerLevelEnd = endPlayer.playerLevel;
      encounter.data.equipment.finalState = copy(endPlayer.equipment?.state || encounter.data.equipment.finalState);
      encounter.data.outcome = outcome || "run-ended-other";
      for (const interval of [...encounter.data.waveComingIntervals, ...encounter.data.settlingIntervals]) {
        if (interval.durationSeconds !== null) continue;
        interval.endedAt = timestamp();
        interval.durationSeconds = encounter.data.encounterElapsedTime - interval.startActiveSecond;
        if (Object.hasOwn(interval, "closureReason")) interval.closureReason = `interrupted-${encounter.data.outcome}`;
      }
      run.finalPlayerLevel = endPlayer.playerLevel;
      run.encounters.push(encounterSnapshot());
      run.encounterTransitions.push({ event: "ended", type: encounter.data.type,
        stageId: encounter.data.stageId, waveIndex: encounter.data.waveIndex,
        outcome: encounter.data.outcome, at: timestamp() });
      encounter = null;
    }
    function finishRun({ endReason = "run-ended-other", player, settlement = null } = {}) {
      if (!run) return;
      const settlementSnapshot = copy(settlement);
      const endPlayer = copy(player || (encounter ? { ...encounter.data.playerStart,
        playerHp: run.finalPlayerHp, playerLevel: run.finalPlayerLevel } : run.playerStart));
      finishEncounter({ outcome: ["death", "abandon"].includes(endReason) ? endReason : "run-ended-other", player: endPlayer });
      const finished = copy({ ...run, endedAt: timestamp(), endReason, completed: true,
        victory: endReason === "victory", finalPlayerHp: endPlayer.playerHp,
        finalPlayerLevel: endPlayer.playerLevel, finalBuildSummary: endPlayer.build || run.finalBuildSummary,
        settlement: settlementSnapshot });
      completedRuns.push(finished);
      if (completedRuns.length > 20) completedRuns.shift();
      run = null;
    }
    function startRun({ player, battlefieldId = null, battlefieldSeed = null,
      worldWidth = null, worldHeight = null, obstacleCount = null, rosterPlan = null } = {}) {
      const playerStart = copy(player || {});
      const rosterPlanSnapshot = copy(rosterPlan || { enabled: false });
      // A reset without a terminal game event still preserves the previous observations.
      if (run) finishRun({ endReason: "run-ended-other", player: { ...run.playerStart,
        playerHp: run.finalPlayerHp, playerLevel: run.finalPlayerLevel } });
      run = { runSequence: ++sequence, startedAt: timestamp(), endedAt: null, endReason: null,
        completed: false, stageReached: null, waveReached: 0, bossReached: false, victory: false,
        battlefieldId, battlefieldSeed, worldWidth, worldHeight, obstacleCount,
        rosterPlan: rosterPlanSnapshot,
        activeRosterPolicy: rosterPlanSnapshot.activePolicy || "default-stage-1",
        attemptSeed: rosterPlanSnapshot.attemptSeed ?? battlefieldSeed,
        encounterTransitions: [], introductionEvents: [],
        ...(rosterPlanSnapshot?.multiStage ? { stageEvents: [] } : {}),
        playerStart, startingLoadout: playerStart.loadout || null,
        startingEquipment: playerStart.equipment?.equipped || null,
        rewardRng: playerStart.rewardRng || null,
        finalBuildSummary: playerStart.build || null,
        finalPlayerHp: playerStart.playerHp, finalPlayerLevel: playerStart.playerLevel,
        totalActiveCombatTime: 0, totalIntermissionTime: 0, encounters: [], upgradeHistory: [],
        upgradeChoiceHistory: [], evolutionAcquisitions: [], comboDiscoveries: [],
        enemyIntroductionsShown: [], settlement: null };
    }
    function startEncounter({ type, definition, stageId, waveIndex, battlefieldId,
      battlefieldSeed, worldWidth, worldHeight, obstacleCount, player }) {
      if (!run) return;
      const source = copy(definition), playerStart = copy(player);
      const enemyComposition = {};
      const spawnGroups = (type === "wave" ? source.spawnGroups : []).map((group, groupIndex) => {
        let enemyCount = 0, threat = 0;
        for (const entry of group.enemies) {
          enemyCount += entry.count;
          threat += entry.count * (enemyMetadata[entry.type]?.threatCost || 0);
          increment(enemyComposition, entry.type, entry.count);
        }
        return { groupIndex, delay: group.delay, enemies: group.enemies, enemyCount, threat };
      });
      if (encounter) finishEncounter({ outcome: "run-ended-other", player: playerStart });
      const data = { type, stageId: source.stageId ?? stageId, waveIndex: source.waveIndex ?? waveIndex,
        battlefieldId: source.battlefieldId ?? battlefieldId ?? null,
        battlefieldSeed: source.battlefieldSeed ?? battlefieldSeed ?? null,
        worldWidth: source.worldWidth ?? worldWidth ?? null,
        worldHeight: source.worldHeight ?? worldHeight ?? null,
        obstacleCount: source.obstacleCount ?? obstacleCount ?? null,
        ...(type === "boss" ? { bossId: source.id, chargeAttempts: 0, chargeContacts: 0 } :
          { waveId: source.id, templateId: source.templateId,
          threatBudget: source.threatBudget, generatedThreat: source.analysis.threat,
          maxActiveThreat: source.maxActiveThreat, enemyComposition, spawnGroups }),
        analysis: source.analysis, playerStart, playerEnd: null,
        encounterElapsedTime: 0, actualClearTime: null,
        damageTaken: 0, damageEvents: 0, damageByEnemyType: {}, damageEventsByEnemyType: {},
        startHp: playerStart.playerHp, endHp: playerStart.playerHp, minimumHp: playerStart.playerHp,
        minimumHpRatio: playerStart.playerMaxHp > 0 ? playerStart.playerHp / playerStart.playerMaxHp : 0,
        timeAtOrBelow30PercentHp: 0, playerLevelStart: playerStart.playerLevel, playerLevelEnd: playerStart.playerLevel,
        killsByEnemyType: {}, nonKillRemovalsByEnemyType: {}, nonKillRemovalsByReason: {},
        attackEvents: 0, shotsFired: 0, bulletHits: 0,
        bulletHitsByEnemyType: {}, bulletDamageByEnemyType: {}, enemySecondsByType: {},
        interceptor: { attempts: 0, chargeCommits: 0, chargeContacts: 0,
          missedCharges: 0, interruptedTelegraphs: 0 },
        denier: { casts: 0, hazardsCreated: 0, hazardContacts: 0, hazardDamageEvents: 0, activeHazardTime: 0 },
        support: { activeTime: 0, affectedEnemyTime: 0, affectedSpecialActions: 0, linksCreated: 0 },
        fast: { telegraphs: 0 }, tank: { telegraphs: 0, impacts: 0 },
        gunner: { bursts: 0, rangeBlockedTime: 0, losBlockedTime: 0,
          telegraphs: 0, telegraphCancels: 0 }, artillery: { warnings: 0, impacts: 0 },
        trapper: { arms: 0, triggers: 0 }, tether: { connects: 0, breaks: 0 },
        peakActiveEnemyCount: 0, peakActiveThreat: 0, configuredSpawnFloor: spawnGroups.reduce((sum, g) => sum + g.delay, 0),
        groupReleaseTimes: [], lastSpawnGroupReleaseTime: null, actualLastGroupReleaseTime: null,
        pressureBlockedTime: 0, pressureBlockedEvents: 0, threatBlockedTime: 0, enemyCountBlockedTime: 0,
        pathRequests: 0, pathFailures: 0, navigationFallbacks: 0, playerObstacleContacts: 0,
        forcedRepaths: 0, stuckRecoveries: 0, maxNoProgressDuration: 0,
        enemyOffscreenEngagementTime: 0, bossOffscreenTime: 0,
        bossObstructionEvents: 0, cameraEmptyTerrainTime: 0,
        visibleFill: 0, spawnReservedFill: 0, returnReservedFill: 0, reservedFill: 0, projectedFill: 0,
        fillIntegral: 0, fillSampleTime: 0, minimumVisibleFill: null, maximumVisibleFill: 0,
        normalRefillEvents: 0, normalRefillRequestedArea: 0,
        weightedSelectionsByType: {}, placementAttemptsByType: {}, committedSpawnsByType: {},
        selectedTypeHistory: [], attemptedTypeHistory: [], committedTypeHistory: [],
        fillSamples: [], fillSamplesTruncated: false, readinessBandEvents: [],
        readinessBandActive: false, waveProgressArmedAtActiveSecond: null,
        openingReadinessStableTimeMax: 0, openingReadinessHeldHalfSecond: false,
        phaseTransitions: [], settlingIntervals: [], waveComingIntervals: [],
        comingRefundedArea: 0,
        configuredFillBand: { minimum: 0.15, target: 0.20, maximum: 0.25, ceiling: 0.70 },
        effectiveOpeningTarget: 0, managedRegularEnemyCount: 0, peakManagedRegularEnemyCount: 0,
        dispatchPulseCount: 0, normalDispatchCount: 0, comingDispatchCount: 0,
        reservationsCommittedByPulse: [], spawnBlockedByFill: 0,
        spawnBlockedByManagedCap: 0,
        waveComingStartFill: 0, waveComingSelectedDelta: 0, waveComingDelta: 0,
        waveComingTarget: 0, waveComingBudgetArea: 0, waveComingCommittedArea: 0,
        waveComingRemainingArea: 0, unusedComingBudget: 0,
        comingNoProgressDuration: 0, comingClosureReason: null,
        waveComingPeakProjectedFill: 0,
        eligibleEnemyTypes: source.eligibleEnemyTypes || [], newlyUnlockedTypes: [],
        newlyIntroducedTypes: [], introductionSuppressedTypes: [],
        ...(source.rosterPlan?.enabled ? { rosterPlan: copy(source.rosterPlan),
          actuallySpawnedEnemyTypes: [] } : {}),
        spawnCreditNormal: 0, spawnCreditComing: 0, spawnTypeHistory: [],
        spawnTypeRejectedByCap: {}, spawnTypeRejectedByFill: {}, spawnTypeRejectedByPlacement: {},
        spawnPlacementAttempts: 0, spawnPlacementFailures: 0, spawnPlacementFailureReason: {},
        spawnPlacementRetryCount: 0, placementRetryCount: 0, selectedType: null, preferredDistanceTag: null,
        weightedSelectedType: null, attemptedType: null, successfullyCommittedType: null,
        placementFailureReason: null,
        fallbackDistanceBandUsed: null, selectedSpawnDistanceTag: {}, fallbackSpawnDistanceBand: {},
        lifecycleTransitions: {}, lifecycleCounts: {}, reservedEnemyCount: 0,
        enteringEnemyCount: 0, nearOffscreenEnemyCount: 0, returningEnemyCount: 0,
        waveProgressArmed: false, N_ref: 0, K_target: 0, currentWaveProgress: 0,
        settlingDuration: 0, waveProgressReadinessStableTime: 0,
        waveProgressReadinessBlockedReason: "opening-ramp",
        playerEnemyOverlapEvents: 0, maxPlayerEnemyPenetration: 0,
        playerEnemySeparationCorrections: 0,
        enemyEnemyOverlapEvents: 0, maxEnemyEnemyPenetration: 0,
        enemyEnemySeparationCorrections: 0,
        weaponSlotA: playerStart.loadout?.slotA || playerStart.weapon?.id || null,
        weaponSlotB: playerStart.loadout?.slotB || null,
        activeWeapon: playerStart.loadout?.activeWeapon || playerStart.weapon?.id || null,
        weaponSwitchCount: 0, weaponMetrics: {},
        equipment: { equipped: playerStart.equipment?.equipped || {},
          counterArmed: 0, counterConsumed: 0, counterEnemiesAffected: 0,
          counterDisplacementTotal: 0, counterStaggeredEnemies: 0,
          phaseArmed: 0, phaseConsumed: 0, phaseCrosses: 0, phaseCooldownStarts: 0,
          kineticChargeEligible: 0, kineticChargeEligibleTime: 0, kineticChargePausedByAttack: 0,
          kineticChargeFull: 0, kineticConsumed: 0, kineticWaves: 0, kineticEnemiesAffected: 0,
          relayArmed: 0, relayConsumed: 0, relayBolts: 0, relayHits: 0,
          relayDistinctTargetsAffected: 0, relayMaxTargetsOnePulse: 0,
          finalState: playerStart.equipment?.state || null },
        launcherEffects: { primaryAttacks: 0, primaryExplosions: 0, primaryExplosionTargets: 0,
          clusterExplosions: 0, clusterExplosionTargets: 0,
          siegeBloomBlasts: 0, siegeBloomTargets: 0,
          chainReactionCommittedAttacks: 0, chainReactionClusterExplosions: 0 },
        piercerEffects: { railArrayAttacks: 0, railArrayProjectiles: 0,
          kineticCascadeAmplifiedHits: 0, kineticCascadeBonusDamage: 0,
          maxDistinctTargetsHitBySingleProjectile: 0, recentTraversal: [] },
        scatterEffects: { widePatternRewards: [], lastResolvedSpacing: null,
          saturationVolleyAcquisitions: 0, saturationVolleyAttacks: 0,
          ordinal2Hits: 0, ordinal3Hits: 0, ordinal4PlusHits: 0,
          saturationBonusDamage: 0, crossfireDiscoveries: 0, crossfireArmed: 0,
          crossfireConsumed: 0, crossfireAttacks: 0, normalFanProjectiles: 0,
          interleavedFanProjectiles: 0, recentAttacks: [], recentTraversal: [] },
        burstEffects: { burstAttacksInitiated: 0, burstShotsScheduled: 0,
          burstShotsFired: 0, burstShotsCanceled: 0, executionRounds: 0,
          executionBonusDamage: 0, executionFollowupsScheduled: 0,
          executionFollowupsFired: 0, doubleTapHits: 0, doubleTapDamage: 0,
          doubleTapKills: 0, weaponSwitchDuringCommittedBurst: 0,
          recentSequences: [] },
        outcome: null };
      encounter = { data, enemyIntegral: 0, threatIntegral: 0, pressureBlocked: false, released: new Set(),
        behaviorEvents: {
          interceptorAttempts: new Set(), interceptorCommits: new Set(), interceptorContacts: new Set(),
          interceptorMisses: new Set(), interceptorInterrupts: new Set(), denierCasts: new Set(),
          denierHazards: new Set(), denierContacts: new Set(), supportLinks: new Set()
        } };
      run.stageReached = data.stageId;
      if (type === "wave") run.waveReached = Math.max(run.waveReached, data.waveIndex + 1);
      if (type === "boss") run.bossReached = true;
      run.finalPlayerHp = playerStart.playerHp;
      run.finalPlayerLevel = playerStart.playerLevel;
      run.encounterTransitions.push({ event: "started", type: data.type,
        stageId: data.stageId, waveIndex: data.waveIndex, at: timestamp() });
    }
    function recordEncounterFrame({ deltaTime, activeEnemyCount, activeThreat, hp, maxHp,
      nextSpawnGroupIndex, groupDelayElapsed, enemiesByType = {}, enemyOffscreenCount = 0,
      bossOffscreen = false, cameraHasTerrain = true }) {
      if (!run || !encounter) return;
      const dt = nonNegative(deltaTime), count = nonNegative(activeEnemyCount), threat = nonNegative(activeThreat);
      const data = encounter.data;
      data.encounterElapsedTime += dt;
      run.totalActiveCombatTime += dt;
      encounter.enemyIntegral += count * dt;
      encounter.threatIntegral += threat * dt;
      data.peakActiveEnemyCount = Math.max(data.peakActiveEnemyCount, count);
      data.peakActiveThreat = Math.max(data.peakActiveThreat, threat);
      data.enemyOffscreenEngagementTime += nonNegative(enemyOffscreenCount) * dt;
      if (bossOffscreen) data.bossOffscreenTime += dt;
      if (!cameraHasTerrain) data.cameraEmptyTerrainTime += dt;
      observeHp(hp, maxHp);
      if (maxHp > 0 && hp / maxHp <= 0.3) data.timeAtOrBelow30PercentHp += dt;
      for (const [type, amount] of Object.entries(enemiesByType)) increment(data.enemySecondsByType, type, nonNegative(amount) * dt);
      const group = data.spawnGroups?.[nextSpawnGroupIndex];
      if (!group) return;
      // The frame begins with this field state. Only its portion after the relative
      // minimum delay is eligible for pressure waiting; UI pauses never call this hook.
      const readyTime = Math.max(0, dt - Math.max(0, group.delay - nonNegative(groupDelayElapsed)));
      const ready = nonNegative(groupDelayElapsed) + dt + 1e-9 >= group.delay;
      const threatBlocked = threat + group.threat > data.maxActiveThreat + 1e-9;
      const countBlocked = count + group.enemyCount > maxActiveEnemies;
      if (ready && (threatBlocked || countBlocked)) {
        data.pressureBlockedTime += readyTime;
        if (threatBlocked) data.threatBlockedTime += readyTime;
        if (countBlocked) data.enemyCountBlockedTime += readyTime;
        if (!encounter.pressureBlocked) data.pressureBlockedEvents++;
        encounter.pressureBlocked = true;
      }
    }
    function recordGroupRelease({ groupIndex, elapsedTime, activeEnemyCount, activeThreat }) {
      if (!encounter || !Number.isInteger(groupIndex) || groupIndex < 0 || encounter.released.has(groupIndex)) return;
      const data = encounter.data;
      if (!data.spawnGroups?.[groupIndex]) return;
      encounter.released.add(groupIndex);
      encounter.pressureBlocked = false;
      const time = nonNegative(elapsedTime);
      data.groupReleaseTimes.push({ groupIndex, elapsedTime: time });
      data.lastSpawnGroupReleaseTime = data.actualLastGroupReleaseTime = time;
      data.peakActiveEnemyCount = Math.max(data.peakActiveEnemyCount, nonNegative(activeEnemyCount));
      data.peakActiveThreat = Math.max(data.peakActiveThreat, nonNegative(activeThreat));
    }
    function recordDamage({ amount, hp, maxHp, enemyType }) {
      if (!encounter) return;
      const damage = nonNegative(amount), data = encounter.data;
      data.damageTaken += damage;
      if (damage > 0) {
        data.damageEvents++;
        increment(data.damageByEnemyType, enemyType, damage);
        increment(data.damageEventsByEnemyType, enemyType);
      }
      observeHp(hp, maxHp);
    }
    function recordUpgrade(details = {}) {
      if (!run) return;
      const playerLevel = details.playerLevel;
      run.upgradeHistory.push(copy({ ...details,
        encounterIndex: encounter ? run.encounters.length : null, activeCombatTime: run.totalActiveCombatTime }));
      run.finalPlayerLevel = playerLevel;
      if (details.build) run.finalBuildSummary = copy(details.build);
      if (encounter) encounter.data.playerLevelEnd = playerLevel;
    }
    function recordUpgradeChoice({ playerLevel, offeredUpgradeIds, selectedUpgradeId,
      offeredRewards, selectedRewardId, rewardRng } = {}) {
      if (!run) return;
      run.upgradeChoiceHistory.push(copy({ playerLevel,
        offeredRewards: Array.isArray(offeredRewards) ? offeredRewards :
          (Array.isArray(offeredUpgradeIds) ? offeredUpgradeIds.map(id => ({ id, category: null, weaponId: null })) : []),
        selectedRewardId: typeof selectedRewardId === "string" ? selectedRewardId :
          (typeof selectedUpgradeId === "string" ? selectedUpgradeId : null),
        rewardRng: rewardRng || null }));
      if (rewardRng) run.rewardRng = copy(rewardRng);
    }
    function recordComboDiscovery(details = {}) {
      if (!run || typeof details.comboId !== "string") return;
      if (!run.comboDiscoveries.some(entry => entry.comboId === details.comboId)) {
        run.comboDiscoveries.push(copy({ ...details, activeCombatTime: run.totalActiveCombatTime }));
      }
      if (details.build) run.finalBuildSummary = copy(details.build);
    }
    function recordEvolutionAcquisition(details = {}) {
      if (!run || typeof details.evolutionId !== "string" || typeof details.weaponId !== "string") return;
      if (!run.evolutionAcquisitions.some(entry => entry.evolutionId === details.evolutionId &&
          entry.weaponId === details.weaponId)) {
        run.evolutionAcquisitions.push(copy({ ...details, activeCombatTime: run.totalActiveCombatTime }));
      }
      if (details.build) run.finalBuildSummary = copy(details.build);
    }
    function recordAttack() {
      if (encounter) encounter.data.attackEvents++;
    }
    const EQUIPMENT_COUNTERS = new Set(["counterArmed", "counterConsumed", "counterEnemiesAffected",
      "counterDisplacementTotal", "counterStaggeredEnemies",
      "phaseArmed", "phaseConsumed", "phaseCrosses", "phaseCooldownStarts",
      "kineticChargeEligible", "kineticChargeEligibleTime", "kineticChargePausedByAttack",
      "kineticChargeFull", "kineticConsumed", "kineticWaves", "kineticEnemiesAffected",
      "relayArmed", "relayConsumed", "relayBolts", "relayHits", "relayDistinctTargetsAffected"]);
    const EQUIPMENT_MAXIMUMS = new Set(["relayMaxTargetsOnePulse"]);
    function recordEquipmentEvent({ event, amount = 1, state } = {}) {
      if (!encounter) return;
      if (EQUIPMENT_COUNTERS.has(event)) encounter.data.equipment[event] += nonNegative(amount);
      if (EQUIPMENT_MAXIMUMS.has(event)) {
        encounter.data.equipment[event] = Math.max(encounter.data.equipment[event], nonNegative(amount));
      }
      if (state) encounter.data.equipment.finalState = copy(state);
    }
    function recordStageEvent(details = {}) {
      if (!run || !Array.isArray(run.stageEvents)) return;
      run.stageEvents.push({ sequence: run.stageEvents.length + 1, recordedAt: timestamp(),
        ...copy(details) });
    }
    function uniqueBehaviorEvent(setName, id, callback) {
      if (!encounter) return;
      const events = encounter.behaviorEvents[setName];
      const key = id ?? `${setName}-${events.size}`;
      if (events.has(key)) return;
      events.add(key);
      callback(encounter.data);
    }
    const report = runs => copy({ schemaVersion: 1, generatedAt: timestamp(), environment, configuration,
      ...(rosterPlanningFailures.length ? { rosterPlanningFailures } : {}), runs });
    return Object.freeze({ enabled,
      startRun: safe("start run", startRun), startEncounter: safe("start encounter", startEncounter),
      recordEncounterFrame: safe("record frame", recordEncounterFrame),
      recordGroupRelease: safe("record group release", recordGroupRelease),
      recordPathRequest: safe("record path request", () => {
        if (encounter) encounter.data.pathRequests++;
      }),
      recordPathFailure: safe("record path failure", () => {
        if (encounter) encounter.data.pathFailures++;
      }),
      recordNavigationFallback: safe("record navigation fallback", () => {
        if (encounter) encounter.data.navigationFallbacks++;
      }),
      recordForcedRepath: safe("record forced repath", () => {
        if (encounter) encounter.data.forcedRepaths++;
      }),
      recordStuckRecovery: safe("record stuck recovery", ({ noProgressDuration } = {}) => {
        if (!encounter) return;
        encounter.data.stuckRecoveries++;
        encounter.data.maxNoProgressDuration = Math.max(
          encounter.data.maxNoProgressDuration, nonNegative(noProgressDuration));
      }),
      recordBossObstruction: safe("record Boss obstruction", () => {
        if (encounter?.data.type === "boss") encounter.data.bossObstructionEvents++;
      }),
      recordPlayerObstacleContact: safe("record Player obstacle contact", () => {
        if (encounter) encounter.data.playerObstacleContacts++;
      }),
      recordIntermission: safe("record intermission", ({ deltaTime }) => {
        if (run) run.totalIntermissionTime += nonNegative(deltaTime);
      }),
      recordAttack: safe("record attack", recordAttack),
      recordAttackEvent: safe("record attack event", recordAttack),
      recordEquipmentEvent: safe("record Equipment event", recordEquipmentEvent),
      recordEquipmentState: safe("record Equipment state", ({ state } = {}) => {
        if (encounter && state) encounter.data.equipment.finalState = copy(state);
      }),
      recordShot: safe("record shot", () => { if (encounter) encounter.data.shotsFired++; }),
      recordBulletHit: safe("record bullet hit", ({ enemyType, damage }) => {
        if (!encounter || nonNegative(damage) === 0) return;
        encounter.data.bulletHits++;
        increment(encounter.data.bulletHitsByEnemyType, enemyType);
        increment(encounter.data.bulletDamageByEnemyType, enemyType, nonNegative(damage));
      }),
      recordEnemyKill: safe("record kill", ({ enemyType }) => {
        if (encounter) increment(encounter.data.killsByEnemyType, enemyType);
      }),
      recordEnemyRemoval: safe("record removal", ({ enemyType, reason }) => {
        if (!encounter) return;
        increment(encounter.data.nonKillRemovalsByEnemyType, enemyType);
        increment(encounter.data.nonKillRemovalsByReason, reason);
      }),
      recordDamage: safe("record damage", recordDamage),
      recordBossChargeAttempt: safe("record Boss charge attempt", () => {
        if (encounter?.data.type === "boss") encounter.data.chargeAttempts++;
      }),
      recordBossChargeContact: safe("record Boss charge contact", () => {
        if (encounter?.data.type === "boss") encounter.data.chargeContacts++;
      }),
      recordInterceptorAttempt: safe("record Interceptor attempt", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("interceptorAttempts", actionId ?? enemyId, data => { data.interceptor.attempts++; })),
      recordInterceptorCommit: safe("record Interceptor commit", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("interceptorCommits", actionId ?? enemyId, data => { data.interceptor.chargeCommits++; })),
      recordInterceptorContact: safe("record Interceptor contact", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("interceptorContacts", actionId ?? enemyId, data => { data.interceptor.chargeContacts++; })),
      recordInterceptorMiss: safe("record Interceptor miss", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("interceptorMisses", actionId ?? enemyId, data => { data.interceptor.missedCharges++; })),
      recordInterceptorInterrupted: safe("record Interceptor interruption", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("interceptorInterrupts", actionId ?? enemyId, data => { data.interceptor.interruptedTelegraphs++; })),
      recordDenierCast: safe("record Denier cast", ({ enemyId, actionId } = {}) =>
        uniqueBehaviorEvent("denierCasts", actionId ?? enemyId, data => { data.denier.casts++; })),
      recordDenierHazardCreated: safe("record Denier hazard", ({ hazardId } = {}) =>
        uniqueBehaviorEvent("denierHazards", hazardId, data => { data.denier.hazardsCreated++; })),
      recordDenierHazardContact: safe("record Denier hazard contact", ({ entryId, hazardId } = {}) =>
        uniqueBehaviorEvent("denierContacts", entryId ?? hazardId, data => { data.denier.hazardContacts++; })),
      recordDenierHazardDamage: safe("record Denier hazard damage", () => {
        if (encounter) encounter.data.denier.hazardDamageEvents++;
      }),
      recordBehaviorFrame: safe("record behavior frame", (details = {}) => {
        if (!encounter) return;
        encounter.data.denier.activeHazardTime += nonNegative(details.activeHazardTime);
        encounter.data.support.activeTime += nonNegative(details.supportActiveTime);
        encounter.data.support.affectedEnemyTime += nonNegative(details.affectedEnemyTime);
      }),
      recordSupportAffectedAction: safe("record Support affected action", () => {
        if (encounter) encounter.data.support.affectedSpecialActions++;
      }),
      recordSupportLinkCreated: safe("record Support link", ({ linkId } = {}) =>
        uniqueBehaviorEvent("supportLinks", linkId, data => { data.support.linksCreated++; })),
      recordFastStrikeTelegraph: safe("record Fast strike telegraph", () => {
        if (encounter) encounter.data.fast.telegraphs++;
      }),
      recordTankSlamTelegraph: safe("record Tank slam telegraph", () => {
        if (encounter) encounter.data.tank.telegraphs++;
      }),
      recordTankSlamImpact: safe("record Tank slam impact", () => {
        if (encounter) encounter.data.tank.impacts++;
      }),
      recordGunnerBurst: safe("record Gunner burst", () => {
        if (encounter) encounter.data.gunner.bursts++;
      }),
      recordGunnerRangeBlocked: safe("record Gunner range block", ({ duration } = {}) => {
        if (encounter) encounter.data.gunner.rangeBlockedTime += nonNegative(duration);
      }),
      recordGunnerLosBlocked: safe("record Gunner LOS block", ({ duration } = {}) => {
        if (encounter) encounter.data.gunner.losBlockedTime += nonNegative(duration);
      }),
      recordGunnerTelegraph: safe("record Gunner telegraph", () => {
        if (encounter) encounter.data.gunner.telegraphs++;
      }),
      recordGunnerTelegraphCancel: safe("record Gunner telegraph cancel", () => {
        if (encounter) encounter.data.gunner.telegraphCancels++;
      }),
      recordArtilleryWarning: safe("record Artillery warning", () => {
        if (encounter) encounter.data.artillery.warnings++;
      }),
      recordArtilleryImpact: safe("record Artillery impact", () => {
        if (encounter) encounter.data.artillery.impacts++;
      }),
      recordTrapperArm: safe("record Trapper arm", () => {
        if (encounter) encounter.data.trapper.arms++;
      }),
      recordTrapperTrigger: safe("record Trapper trigger", () => {
        if (encounter) encounter.data.trapper.triggers++;
      }),
      recordTetherConnect: safe("record Tether connect", () => {
        if (encounter) encounter.data.tether.connects++;
      }),
      recordTetherBreak: safe("record Tether break", () => {
        if (encounter) encounter.data.tether.breaks++;
      }),
      recordWaveComing: safe("record Wave Coming", ({ startFill, selectedDelta, delta, target, budgetArea } = {}) => {
        if (!encounter) return;
        const settling = encounter.data.settlingIntervals.at(-1);
        if (settling && settling.durationSeconds === null) {
          settling.endedAt = timestamp();
          settling.durationSeconds = encounter.data.encounterElapsedTime - settling.startActiveSecond;
        }
        encounter.data.waveComingStartFill = nonNegative(startFill);
        encounter.data.waveComingSelectedDelta = nonNegative(selectedDelta);
        encounter.data.waveComingDelta = nonNegative(delta);
        encounter.data.waveComingTarget = nonNegative(target);
        encounter.data.waveComingBudgetArea = nonNegative(budgetArea);
        encounter.data.waveComingIntervals.push({ startedAt: timestamp(), startActiveSecond: encounter.data.encounterElapsedTime,
          capturedArea: nonNegative(budgetArea), committedArea: 0, refundedArea: 0,
          remainingArea: nonNegative(budgetArea), closedUnusedArea: 0, closureReason: null,
          durationSeconds: null });
      }),
      recordSpawnTypeSelection: safe("record weighted spawn selection", ({ type } = {}) => {
        if (!encounter) return;
        encounter.data.weightedSelectedType = type || null;
        encounter.data.attemptedType = type || null;
        increment(encounter.data.weightedSelectionsByType, type);
        if (type) {
          encounter.data.selectedTypeHistory.push(type);
          encounter.data.attemptedTypeHistory.push(type);
        }
      }),
      recordSpawnPlacementAttempt: safe("record spawn placement attempt", (details = {}) => {
        if (!encounter) return;
        encounter.data.spawnPlacementAttempts++;
        increment(encounter.data.placementAttemptsByType, details.selectedType);
        encounter.data.selectedType = details.selectedType || encounter.data.selectedType;
        encounter.data.preferredDistanceTag = details.preferredDistanceTag || encounter.data.preferredDistanceTag;
        encounter.data.fallbackDistanceBandUsed = details.fallbackDistanceBandUsed || null;
        encounter.data.placementRetryCount = nonNegative(details.placementRetryCount);
        encounter.data.spawnPlacementRetryCount = Math.max(encounter.data.spawnPlacementRetryCount,
          nonNegative(details.placementRetryCount));
        increment(encounter.data.selectedSpawnDistanceTag, details.preferredDistanceTag);
        if (details.fallbackDistanceBandUsed) increment(encounter.data.fallbackSpawnDistanceBand, details.fallbackDistanceBandUsed);
      }),
      recordSpawnPlacementFailure: safe("record spawn placement failure", (details = {}) => {
        if (!encounter) return;
        encounter.data.selectedType = details.selectedType || encounter.data.selectedType;
        encounter.data.preferredDistanceTag = details.preferredDistanceTag || encounter.data.preferredDistanceTag;
        encounter.data.spawnPlacementFailures++;
        encounter.data.placementFailureReason = details.reason || "unknown";
        increment(encounter.data.spawnPlacementFailureReason, details.reason || "unknown");
        increment(encounter.data.spawnTypeRejectedByPlacement, details.selectedType || "unknown");
      }),
      recordSpawnTypeRejected: safe("record rejected spawn type", ({ type, reason } = {}) => {
        if (!encounter) return;
        if (reason === "managed-cap") encounter.data.spawnBlockedByManagedCap++;
        if (reason === "fill") encounter.data.spawnBlockedByFill++;
        if (!type) return;
        if (reason === "cap") increment(encounter.data.spawnTypeRejectedByCap, type);
        if (reason === "fill") increment(encounter.data.spawnTypeRejectedByFill, type);
      }),
      recordLifecycleTransition: safe("record lifecycle transition", ({ from, to } = {}) => {
        if (encounter) increment(encounter.data.lifecycleTransitions, `${from || "NONE"}->${to || "UNKNOWN"}`);
      }),
      recordEncounterPhase: safe("record encounter phase", (details = {}) => {
        if (!encounter) return;
        const data = encounter.data, second = data.encounterElapsedTime;
        data.phaseTransitions.push({ from: details.from, to: details.to, activeSecond: second,
          at: timestamp(), nRef: nonNegative(details.nRef), target: nonNegative(details.target) });
        if (details.from === "SETTLING") {
          const current = data.settlingIntervals.at(-1);
          if (current && current.durationSeconds === null) {
            current.endedAt = timestamp(); current.durationSeconds = second - current.startActiveSecond;
          }
        }
        if (details.to === "SETTLING") data.settlingIntervals.push({ startedAt: timestamp(),
          startActiveSecond: second, durationSeconds: null });
        if (details.from === "WAVE_COMING") {
          const current = data.waveComingIntervals.at(-1);
          if (current && current.durationSeconds === null) {
            current.endedAt = timestamp(); current.durationSeconds = second - current.startActiveSecond;
            current.committedArea = nonNegative(details.comingCommittedArea);
            current.remainingArea = nonNegative(details.comingRemainingArea);
            current.closedUnusedArea = nonNegative(details.comingClosedUnusedArea);
            current.closureReason = details.comingClosureReason || null;
          }
        }
        encounter.data.N_ref = nonNegative(details.nRef);
        encounter.data.K_target = nonNegative(details.target);
        encounter.data.settlingDuration = nonNegative(details.settlingDuration);
        encounter.data.waveProgressReadinessStableTime = nonNegative(details.waveProgressReadinessStableTime);
        encounter.data.waveProgressReadinessBlockedReason =
          details.waveProgressReadinessBlockedReason || encounter.data.waveProgressReadinessBlockedReason;
      }),
      recordContinuousFrame: safe("record Continuous Encounter frame", ({ deltaTime, fill, controller,
        lifecycleCounts, effectiveOpeningTarget, managedCount } = {}) => {
        if (!encounter || !fill || !controller) return;
        for (const key of ["visibleFill", "spawnReservedFill", "returnReservedFill", "reservedFill", "projectedFill"]) {
          encounter.data[key] = nonNegative(fill[key]);
        }
        const sampleTime = nonNegative(deltaTime);
        encounter.data.fillIntegral += encounter.data.visibleFill * sampleTime;
        encounter.data.fillSampleTime += sampleTime;
        encounter.data.minimumVisibleFill = encounter.data.minimumVisibleFill === null
          ? encounter.data.visibleFill : Math.min(encounter.data.minimumVisibleFill, encounter.data.visibleFill);
        encounter.data.maximumVisibleFill = Math.max(encounter.data.maximumVisibleFill, encounter.data.visibleFill);
        encounter.data.spawnCreditNormal = nonNegative(controller.normalCredit);
        encounter.data.spawnCreditComing = nonNegative(controller.comingCredit);
        encounter.data.waveComingCommittedArea = nonNegative(controller.comingCommittedArea);
        encounter.data.waveComingRemainingArea = nonNegative(controller.comingRemainingArea);
        encounter.data.unusedComingBudget = nonNegative(controller.comingClosedUnusedArea);
        encounter.data.comingNoProgressDuration = nonNegative(controller.comingNoProgressDuration);
        encounter.data.comingClosureReason = controller.comingClosureReason || null;
        if (controller.phase === "SETTLING" && !encounter.data.settlingIntervals.length) {
          encounter.data.settlingIntervals.push({ startedAt: timestamp(),
            startActiveSecond: encounter.data.encounterElapsedTime, durationSeconds: null });
        }
        encounter.data.waveComingPeakProjectedFill = Math.max(encounter.data.waveComingPeakProjectedFill,
          nonNegative(controller.comingPeakProjectedFill));
        encounter.data.effectiveOpeningTarget = nonNegative(effectiveOpeningTarget);
        encounter.data.managedRegularEnemyCount = nonNegative(managedCount);
        encounter.data.peakManagedRegularEnemyCount = Math.max(encounter.data.peakManagedRegularEnemyCount,
          nonNegative(managedCount));
        encounter.data.spawnTypeHistory = [...(controller.spawnHistory || [])];
        encounter.data.waveProgressArmed = Boolean(controller.waveProgressArmed);
        if (encounter.data.waveProgressArmed && encounter.data.waveProgressArmedAtActiveSecond === null) {
          encounter.data.waveProgressArmedAtActiveSecond = encounter.data.encounterElapsedTime;
        }
        const inReadinessBand = encounter.data.projectedFill >= 0.15 - 1e-9 &&
          encounter.data.projectedFill <= 0.25 + 1e-9;
        if (inReadinessBand !== encounter.data.readinessBandActive) {
          encounter.data.readinessBandEvents.push({ event: inReadinessBand ? "enter" : "exit",
            activeSecond: encounter.data.encounterElapsedTime,
            projectedFill: encounter.data.projectedFill, phase: controller.phase, at: timestamp() });
          encounter.data.readinessBandActive = inReadinessBand;
        }
        encounter.data.N_ref = nonNegative(controller.nRef);
        encounter.data.K_target = nonNegative(controller.target);
        encounter.data.currentWaveProgress = nonNegative(controller.progress);
        encounter.data.settlingDuration = nonNegative(controller.settlingDuration);
        encounter.data.waveProgressReadinessStableTime =
          nonNegative(controller.waveProgressReadinessStableTime);
        encounter.data.openingReadinessStableTimeMax = Math.max(
          encounter.data.openingReadinessStableTimeMax,
          encounter.data.waveProgressReadinessStableTime);
        encounter.data.openingReadinessHeldHalfSecond = encounter.data.openingReadinessStableTimeMax >= 0.5;
        const samples = encounter.data.fillSamples;
        if (samples.length < 3600 && (!samples.length ||
            encounter.data.encounterElapsedTime - samples.at(-1).activeSecond >= 1)) {
          samples.push({ activeSecond: encounter.data.encounterElapsedTime,
            phase: controller.phase, visible: encounter.data.visibleFill,
            projected: encounter.data.projectedFill, reserved: encounter.data.reservedFill,
            managedCount: encounter.data.managedRegularEnemyCount });
        } else if (samples.length >= 3600) encounter.data.fillSamplesTruncated = true;
        encounter.data.waveProgressReadinessBlockedReason =
          controller.waveProgressReadinessBlockedReason || encounter.data.waveProgressReadinessBlockedReason;
        encounter.data.enteringEnemyCount = lifecycleCounts?.ENTERING || 0;
        encounter.data.nearOffscreenEnemyCount = lifecycleCounts?.NEAR_OFFSCREEN || 0;
        encounter.data.returningEnemyCount = lifecycleCounts?.RETURNING || 0;
        encounter.data.lifecycleCounts = { ...(lifecycleCounts || {}),
          RESERVED: controller.pendingReservations?.length || 0 };
        encounter.data.reservedEnemyCount = controller.pendingReservations?.length || 0;
      }),
      recordContinuousSpawnCommitted: safe("record Continuous Encounter spawn", ({ type, area, phase } = {}) => {
        if (!encounter) return;
        encounter.data.successfullyCommittedType = type || null;
        if (phase !== "WAVE_COMING") {
          encounter.data.normalRefillEvents++;
          encounter.data.normalRefillRequestedArea += nonNegative(area);
        }
        if (type) {
          increment(encounter.data.committedSpawnsByType, type);
          encounter.data.committedTypeHistory.push(type);
          increment(encounter.data.enemyComposition, type);
          if (Array.isArray(encounter.data.actuallySpawnedEnemyTypes) &&
              !encounter.data.actuallySpawnedEnemyTypes.includes(type)) {
            encounter.data.actuallySpawnedEnemyTypes.push(type);
          }
        }
      }),
      recordDispatchPulse: safe("record dispatch pulse", ({ phase, reservationsCommitted } = {}) => {
        if (!encounter) return;
        encounter.data.dispatchPulseCount++;
        if (phase === "NORMAL") encounter.data.normalDispatchCount++;
        if (phase === "WAVE_COMING") encounter.data.comingDispatchCount++;
        encounter.data.reservationsCommittedByPulse.push(nonNegative(reservationsCommitted));
      }),
      recordComingRefund: safe("record Coming reservation refund", ({ area } = {}) => {
        if (!encounter) return;
        encounter.data.comingRefundedArea += nonNegative(area);
        const current = encounter.data.waveComingIntervals.at(-1);
        if (current) current.refundedArea += nonNegative(area);
      }),
      recordIntroductionEvent: safe("record Enemy Introduction event", ({ event, type } = {}) => {
        if (!run) return;
        run.introductionEvents.push({ event, type, stageId: encounter?.data.stageId ?? run.stageReached,
          waveIndex: encounter?.data.waveIndex ?? null,
          activeSecond: encounter?.data.encounterElapsedTime ?? null, at: timestamp() });
      }),
      recordEnemyEligibility: safe("record Enemy eligibility", (details = {}) => {
        if (!encounter) return;
        encounter.data.eligibleEnemyTypes = [...(details.eligibleTypes || [])];
        encounter.data.newlyUnlockedTypes = [...(details.newlyUnlockedTypes || [])];
        encounter.data.newlyIntroducedTypes = [...(details.newlyIntroducedTypes || [])];
        encounter.data.introductionSuppressedTypes = [...(details.introductionSuppressedTypes || [])];
      }),
      recordPlayerEnemyOverlap: safe("record Player Enemy overlap", ({ penetration, corrections } = {}) => {
        if (!encounter) return;
        encounter.data.playerEnemyOverlapEvents++;
        encounter.data.maxPlayerEnemyPenetration = Math.max(encounter.data.maxPlayerEnemyPenetration,
          nonNegative(penetration));
        encounter.data.playerEnemySeparationCorrections += nonNegative(corrections);
      }),
      recordEnemyEnemyOverlap: safe("record Enemy Enemy overlap",
        ({ overlapEvents, separationCorrections, maxPenetration } = {}) => {
          if (!encounter) return;
          encounter.data.enemyEnemyOverlapEvents += nonNegative(overlapEvents);
          encounter.data.enemyEnemySeparationCorrections += nonNegative(separationCorrections);
          encounter.data.maxEnemyEnemyPenetration = Math.max(encounter.data.maxEnemyEnemyPenetration,
            nonNegative(maxPenetration));
        }),
      recordWeaponSwitch: safe("record Weapon switch", ({ activeWeapon } = {}) => {
        if (!encounter) return;
        encounter.data.weaponSwitchCount++;
        encounter.data.activeWeapon = activeWeapon || encounter.data.activeWeapon;
      }),
      recordWeaponAttack: safe("record Weapon attack", ({ weaponId } = {}) => {
        if (!encounter || !weaponId) return;
        const metrics = encounter.data.weaponMetrics[weaponId] ||= { attacks: 0, projectiles: 0,
          hits: 0, damage: 0, kills: 0, pierceEvents: 0, explosionTargets: 0,
          arcBladeTargets: 0, burstShots: 0 };
        metrics.attacks++;
      }),
      recordWeaponProjectile: safe("record Weapon projectile", ({ weaponId } = {}) => {
        if (!encounter || !weaponId) return;
        const metrics = encounter.data.weaponMetrics[weaponId] ||= { attacks: 0, projectiles: 0,
          hits: 0, damage: 0, kills: 0, pierceEvents: 0, explosionTargets: 0,
          arcBladeTargets: 0, burstShots: 0 };
        metrics.projectiles++;
      }),
      recordWeaponHit: safe("record Weapon hit", ({ weaponId, damage } = {}) => {
        if (!encounter || !weaponId) return;
        const metrics = encounter.data.weaponMetrics[weaponId] ||= { attacks: 0, projectiles: 0,
          hits: 0, damage: 0, kills: 0, pierceEvents: 0, explosionTargets: 0,
          arcBladeTargets: 0, burstShots: 0 };
        metrics.hits++; metrics.damage += nonNegative(damage);
      }),
      recordWeaponKill: safe("record Weapon kill", ({ weaponId } = {}) => {
        if (!encounter || !weaponId) return;
        const metrics = encounter.data.weaponMetrics[weaponId] ||= { attacks: 0, projectiles: 0,
          hits: 0, damage: 0, kills: 0, pierceEvents: 0, explosionTargets: 0,
          arcBladeTargets: 0, burstShots: 0 };
        metrics.kills++;
      }),
      recordWeaponPierce: safe("record Weapon pierce", ({ weaponId } = {}) => {
        if (encounter?.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].pierceEvents++;
      }),
      recordWeaponExplosion: safe("record Weapon explosion", ({ weaponId, targetCount } = {}) => {
        if (encounter?.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].explosionTargets += nonNegative(targetCount);
      }),
      recordRailArrayAttack: safe("record Rail Array attack", () => {
        if (encounter) encounter.data.piercerEffects.railArrayAttacks++;
      }),
      recordRailArrayProjectile: safe("record Rail Array projectile", () => {
        if (encounter) encounter.data.piercerEffects.railArrayProjectiles++;
      }),
      recordPiercerTraversal: safe("record Piercer traversal",
        ({ attackId, projectileIndex, targetId, ordinal, multiplier, bonusDamage } = {}) => {
          if (!encounter) return;
          const metrics = encounter.data.piercerEffects;
          const distinctHits = Math.max(0, Math.trunc(nonNegative(ordinal)));
          const traversalMultiplier = nonNegative(multiplier);
          metrics.maxDistinctTargetsHitBySingleProjectile = Math.max(
            metrics.maxDistinctTargetsHitBySingleProjectile, distinctHits);
          if (traversalMultiplier > 1) {
            metrics.kineticCascadeAmplifiedHits++;
            metrics.kineticCascadeBonusDamage += nonNegative(bonusDamage);
          }
          metrics.recentTraversal.push({ attackId: attackId ?? null,
            projectileIndex: projectileIndex ?? null, targetId: targetId ?? null,
            ordinal: distinctHits, multiplier: traversalMultiplier });
          if (metrics.recentTraversal.length > 12) metrics.recentTraversal.shift();
        }),
      recordScatterReward: safe("record Scatter reward", ({ rewardId, rankBefore, rankAfter, resolvedSpacing } = {}) => {
        if (!encounter) return;
        const metrics = encounter.data.scatterEffects;
        if (rewardId === "wide-pattern") {
          metrics.widePatternRewards.push({ rankBefore: nonNegative(rankBefore), rankAfter: nonNegative(rankAfter),
            resolvedSpacing: Number.isFinite(resolvedSpacing) ? resolvedSpacing : null });
          if (metrics.widePatternRewards.length > 4) metrics.widePatternRewards.shift();
        }
        if (rewardId === "saturation-volley") metrics.saturationVolleyAcquisitions++;
      }),
      recordCrossfireDiscovery: safe("record Crossfire discovery", () => {
        if (encounter) encounter.data.scatterEffects.crossfireDiscoveries++;
      }),
      recordScatterAttack: safe("record Scatter attack",
        ({ attackId, widePatternRank, resolvedSpacing, saturationVolley, crossfireAttack,
          normalProjectiles, interleavedProjectiles } = {}) => {
          if (!encounter) return;
          const metrics = encounter.data.scatterEffects;
          metrics.lastResolvedSpacing = Number.isFinite(resolvedSpacing) ? resolvedSpacing : null;
          if (saturationVolley) metrics.saturationVolleyAttacks++;
          if (crossfireAttack) metrics.crossfireAttacks++;
          metrics.recentAttacks.push({ attackId: attackId ?? null, widePatternRank: nonNegative(widePatternRank),
            resolvedSpacing: metrics.lastResolvedSpacing, saturationVolley: Boolean(saturationVolley),
            crossfireAttack: Boolean(crossfireAttack), distinctTargetCount: 0,
            normalProjectiles: nonNegative(normalProjectiles), interleavedProjectiles: nonNegative(interleavedProjectiles) });
          if (metrics.recentAttacks.length > 12) metrics.recentAttacks.shift();
        }),
      recordScatterProjectile: safe("record Scatter projectile", ({ fan } = {}) => {
        if (!encounter) return;
        if (fan === "interleaved") encounter.data.scatterEffects.interleavedFanProjectiles++;
        else encounter.data.scatterEffects.normalFanProjectiles++;
      }),
      recordScatterTraversal: safe("record Scatter traversal",
        ({ attackId, projectileIndex, targetId, ordinal, multiplier, distinctTargetCount, bonusDamage } = {}) => {
          if (!encounter) return;
          const metrics = encounter.data.scatterEffects;
          const resolvedOrdinal = Math.max(1, Math.trunc(nonNegative(ordinal)));
          const resolvedMultiplier = nonNegative(multiplier);
          if (resolvedOrdinal === 2) metrics.ordinal2Hits++;
          else if (resolvedOrdinal === 3) metrics.ordinal3Hits++;
          else if (resolvedOrdinal >= 4) metrics.ordinal4PlusHits++;
          metrics.saturationBonusDamage += nonNegative(bonusDamage);
          const attack = metrics.recentAttacks.find(entry => entry.attackId === attackId);
          if (attack) attack.distinctTargetCount = Math.max(attack.distinctTargetCount, nonNegative(distinctTargetCount));
          metrics.recentTraversal.push({ attackId: attackId ?? null, projectileIndex: projectileIndex ?? null,
            targetId: targetId ?? null, ordinal: resolvedOrdinal, multiplier: resolvedMultiplier });
          if (metrics.recentTraversal.length > 24) metrics.recentTraversal.shift();
        }),
      recordCrossfireArmed: safe("record Crossfire armed", () => {
        if (encounter) encounter.data.scatterEffects.crossfireArmed++;
      }),
      recordCrossfireConsumed: safe("record Crossfire consumed", () => {
        if (encounter) encounter.data.scatterEffects.crossfireConsumed++;
      }),
      recordLauncherAttack: safe("record Launcher attack", ({ chainReactionActive } = {}) => {
        if (!encounter) return;
        encounter.data.launcherEffects.primaryAttacks++;
        if (chainReactionActive) encounter.data.launcherEffects.chainReactionCommittedAttacks++;
      }),
      recordLauncherExplosion: safe("record Launcher explosion",
        ({ effectKind, targetCount, chainReactionActive } = {}) => {
          if (!encounter) return;
          const metrics = encounter.data.launcherEffects;
          if (effectKind === "primary") {
            metrics.primaryExplosions++;
            metrics.primaryExplosionTargets += nonNegative(targetCount);
          } else if (effectKind === "cluster") {
            metrics.clusterExplosions++;
            metrics.clusterExplosionTargets += nonNegative(targetCount);
            if (chainReactionActive) metrics.chainReactionClusterExplosions++;
          } else if (effectKind === "siege-bloom") {
            metrics.siegeBloomBlasts++;
            metrics.siegeBloomTargets += nonNegative(targetCount);
          }
        }),
      recordArcBladeSweep: safe("record Arc Blade sweep", ({ weaponId, targetCount } = {}) => {
        if (encounter?.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].arcBladeTargets += nonNegative(targetCount);
      }),
      recordBurstAttackInitiated: safe("record Burst attack", ({ sequenceId, shotsScheduled, spacing } = {}) => {
        if (!encounter) return;
        const metrics = encounter.data.burstEffects;
        metrics.burstAttacksInitiated++;
        metrics.burstShotsScheduled += nonNegative(shotsScheduled);
        metrics.recentSequences.push({ sequenceId, spacing: nonNegative(spacing) });
        if (metrics.recentSequences.length > 12) metrics.recentSequences.shift();
      }),
      recordBurstShotFired: safe("record Burst shot fired", ({ weaponId, sequenceId, shotIndex } = {}) => {
        if (!encounter) return;
        encounter.data.burstEffects.burstShotsFired++;
        if (encounter.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].burstShots++;
        const recent = encounter.data.burstEffects.recentSequences.find(entry => entry.sequenceId === sequenceId);
        if (recent) recent.lastShotIndex = shotIndex;
      }),
      recordBurstShotsCanceled: safe("record Burst shots canceled", ({ count } = {}) => {
        if (encounter) encounter.data.burstEffects.burstShotsCanceled += nonNegative(count);
      }),
      recordExecutionRound: safe("record Execution Round", ({ sequenceId, targetId, bonusDamage } = {}) => {
        if (!encounter) return;
        const metrics = encounter.data.burstEffects;
        metrics.executionRounds++;
        metrics.executionBonusDamage += nonNegative(bonusDamage);
        const recent = metrics.recentSequences.find(entry => entry.sequenceId === sequenceId);
        if (recent) recent.executionTargetId = targetId ?? null;
      }),
      recordExecutionFollowupScheduled: safe("record Execution follow-up scheduled", () => {
        if (encounter) encounter.data.burstEffects.executionFollowupsScheduled++;
      }),
      recordExecutionFollowupFired: safe("record Execution follow-up fired", ({ weaponId } = {}) => {
        if (!encounter) return;
        encounter.data.burstEffects.executionFollowupsFired++;
        if (encounter.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].burstShots++;
      }),
      recordDoubleTapHit: safe("record Double Tap hit", ({ damage, killed } = {}) => {
        if (!encounter) return;
        const metrics = encounter.data.burstEffects;
        metrics.doubleTapHits++;
        metrics.doubleTapDamage += nonNegative(damage);
        if (killed) metrics.doubleTapKills++;
      }),
      recordCommittedBurstWeaponSwitch: safe("record switch during committed Burst", () => {
        if (encounter) encounter.data.burstEffects.weaponSwitchDuringCommittedBurst++;
      }),
      recordBurstShot: safe("record Burst shot", ({ weaponId } = {}) => {
        if (encounter?.data.weaponMetrics[weaponId]) encounter.data.weaponMetrics[weaponId].burstShots++;
      }),
      recordEnemyIntroduction: safe("record Enemy introduction", ({ enemyType } = {}) => {
        if (run && typeof enemyType === "string" && enemyType && !run.enemyIntroductionsShown.includes(enemyType)) {
          run.enemyIntroductionsShown.push(enemyType);
        }
      }),
      recordRosterPlanFailure: safe("record roster planning failure", details => {
        rosterPlanningFailures.push(copy(details || {}));
      }),
      recordStageEvent: safe("record Stage event", recordStageEvent),
      recordUpgrade: safe("record upgrade", recordUpgrade),
      recordUpgradeChoice: safe("record upgrade choice", recordUpgradeChoice),
      recordEvolutionAcquisition: safe("record evolution acquisition", recordEvolutionAcquisition),
      recordComboDiscovery: safe("record combo discovery", recordComboDiscovery),
      finishEncounter: safe("finish encounter", finishEncounter), finishRun: safe("finish run", finishRun),
      getCurrentRun: safe("current run snapshot", runSnapshot),
      getRunReport: safe("run report", () => { const current = runSnapshot(); return report(current ? [current] : []); }),
      getSessionReport: safe("session report", () => report(completedRuns))
    });
  }
  global.PlaytestTelemetry = Object.freeze({ isEnabled, createTelemetry });
})(globalThis);
