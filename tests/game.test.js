const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Battlefields = require("../battlefields.js");

const gamePath = path.join(__dirname, "..", "game.js");
// Test-only placement seam: dispatch and controller logic remain the production source.
// The hook runs after the two real Position RNG samples; undefined uses real placement.
const gameSource = fs.readFileSync(gamePath, "utf8").replace(
  "const offsetSample = encounterController.positionRng();",
  "const offsetSample = encounterController.positionRng(); " +
    "const forcedPlacement = globalThis.__placementOverride?.(enemy, type); " +
    "if (forcedPlacement !== undefined) return forcedPlacement;"
);
const settlementSource = fs.readFileSync(path.join(__dirname, "..", "settlement.js"), "utf8");
const battlefieldsSource = fs.readFileSync(path.join(__dirname, "..", "battlefields.js"), "utf8");
const weaponsSource = fs.readFileSync(path.join(__dirname, "..", "weapons.js"), "utf8");
const buildSource = fs.readFileSync(path.join(__dirname, "..", "build.js"), "utf8");
const equipmentSource = fs.readFileSync(path.join(__dirname, "..", "equipment.js"), "utf8");
const discoverySource = fs.readFileSync(path.join(__dirname, "..", "enemy-discovery.js"), "utf8");
const telemetrySource = fs.readFileSync(path.join(__dirname, "..", "telemetry.js"), "utf8");
const rosterPlannerSource = fs.readFileSync(path.join(__dirname, "..", "roster-planner.js"), "utf8");
const runDefinitionsSource = fs.readFileSync(path.join(__dirname, "..", "run-definitions.js"), "utf8");
const rosterIntegrationSource = fs.readFileSync(path.join(__dirname, "..", "roster-integration.js"), "utf8");
const layoutPath = path.join(__dirname, "..", "layout.js");
const layoutSource = fs.existsSync(layoutPath) ? fs.readFileSync(layoutPath, "utf8") : "";
const indexSource = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

const testHook = `
globalThis.__gameTest = {
  player,
  enemies,
  bullets,
  hazards,
  get weapon() { return weapon; },
  get buildState() { return buildState; },
  get currentUpgradeChoices() { return currentUpgradeChoices; },
  get playerStats() { return playerStats; },
  get weaponRuntime() { return weaponRuntime; },
  get weaponSlots() { return weaponSlots; },
  get activeWeaponSlotIndex() { return activeWeaponSlotIndex; },
  get weaponEffects() { return weaponEffects; },
  get equipmentRuntime() { return equipmentRuntime; },
  equipment: CanvaWarEquipment,
  get equipmentFeedback() { return equipmentFeedback; },
  get pendingLauncherEffects() { return pendingLauncherEffects; },
  keys,
  listeners: globalThis.__listeners,
  elements: globalThis.__elements,
  audioManager,
  resetGame,
  startGameplay, showView, requestHub,
  renderStageRewardPreview, openStageRewardPreview, closeStageRewardPreview,
  openStageRewardSelection, chooseStageReward, getStageRewardTestChoices,
  get fieldKit() { return campaignRun?.kit; }, deployKit, activeFireRate,
  openChapter, ownedWeaponIds, ownedEquipmentIds, hasFreeWeaponChoice, getCampaignProgress() { return { cleared: campaignCleared }; },
  getStageRewardSelection() { return stageRewardSelection; },
  getActiveElement() { return document.activeElement; },
  getPlaytestTelemetry() { return playtestTelemetry; },
  getUpgradeRngState() { return upgradeRng?.getState?.() ?? null; },
  getAttemptRosterPlan() { return attemptRosterPlan; },
  getRosterPlanningFailure() { return rosterPlanningFailure; },
  getActiveStages() { return activeStages; },
  isMultiStagePlaytest,
  isStageRewardPlaytest,
  isThreeStagePlaytest,
  isSurvivabilityPlaytest,
  getPlaytestSurvivabilityEnabled() { return playtestSurvivabilityEnabled; },
  getPlaytestSurvivabilityUsed() { return playtestSurvivabilityUsed; },
  setPlaytestSurvivability,
  getWaveEligibleEnemyTypes,
  setRosterPlanGenerator(generator) { generateAttemptRosterPlan = generator; },
  startWave, enterStage, clearStageRuntimeForTransition, startBossEncounter, completeBossEncounter,
  updateLevel, openAbandon, closeAbandon, abandonRun,
  openPause, closePause, updateVictoryPresentation,
  handleLogicalWaveComplete, updateContinuousEncounter,
  finalizeContinuousSpawn, cancelPendingContinuousSpawn,
  setPendingSpawnReservation(value) { pendingSpawnReservation = value; },
  updateBullets, positionEnemyForSpawn, isValidSpawnPosition, tryMoveEnemy,
  recoverEnemyOverlap, resolveEnemyEnemyOverlaps, moveEnemyCharge, moveBossCharge,
  encounters: Encounters,
  setAwards(hook) { getEncounterAwards = hook; },
  setReward(hook) { handleStageReward = hook; },
  update,
  createDefaultSaveData,
  migrateSaveData,
  loadSave,
  saveGame,
  handleBulletEnemyCollisions,
  handleBulletBossCollisions,
  resolveExplosionEvent,
  handleBossPlayerCollision,
  movePlayerAxis,
  takeDamage,
  get pilot() { return pilot; },
  advancePilot(seconds) { Pilot.tick(pilot, seconds); },
  dash, acquireTarget, damageRegularEnemy,
  updateBossDamageCooldown,
  fireWeaponAttack,
  configureWeaponLoadout, activateWeaponSlot, switchActiveWeapon, replaceWeaponSlot,
  beginAttack,
  endAttack,
  updateWeaponRuntime,
  updatePendingLauncherEffects,
  chooseUpgrade,
  renderUpgradeChoices,
  renderBuildPanel,
  renderBuildDetail,
  openBuildDetail,
  closeBuildDetail,
  preparePlaytestBuildDemoStep,
  clearInput,
  setEquipment(selection) { equipmentRuntime = CanvaWarEquipment.createRuntime(selection); },
  prepareEquipment(selection) {
    saveData.unlocks.equipment = Object.values(selection).filter(Boolean);
    preparationEquipment = { armor: "", boots: "", core: "", ...selection };
  },
  spawnEnemy,
  updateEnemies,
  handlePlayerEnemyCollisions,
  resolvePlayerEnemyOverlap,
  canEnemyAct,
  enemyBehaviors: EnemyBehaviors,
  continuousEncounter: ContinuousEncounter,
  handleDenierHazardDamage,
  beginEnemyIntroductions,
  showNextEnemyIntroduction,
  dismissEnemyIntroduction,
  updateBoss,
  syncRelayMarshalTarget,
  pushEnemy,
  hasOtherEnemyCollision,
  isOverlapping,
  isInsideCanvas,
  updateAim,
  updateCameraRuntime,
  updateHud,
  renderIntroductionPreview,
  renderEnemyCodex,
  enemyDiscovery,
  resizeCanvasDisplay: typeof resizeCanvasDisplay === "function" ? resizeCanvasDisplay : null,
  updateArenaPresentation: typeof updateArenaPresentation === "function" ? updateArenaPresentation : null,
  setBuildState(value) {
    buildState = RunBuild.createBuildState(value);
    weapon = RunBuild.resolveWeaponStats(Weapons.DEFINITIONS[weaponSlots[activeWeaponSlotIndex].weaponId], buildState);
    playerStats = RunBuild.resolvePlayerStats(RunBuild.PLAYER_BASE_STATS, buildState);
    player.speed = playerStats.speed;
    player.maxHp = playerStats.maxHp;
    player.hp = Math.min(player.hp, player.maxHp);
    renderBuildPanel();
  },
  setUpgradeChoices(ids) {
    currentUpgradeChoices = ids.map(id => RunBuild.REWARDS[id]);
    isChoosingUpgrade = currentUpgradeChoices.length > 0;
    if (isChoosingUpgrade) renderUpgradeChoices();
  },
  setUpgradeRng(rng) { upgradeRng = rng; },
  setMouse(x, y) { mouse.x = x; mouse.y = y; },
  getMouse() { return { ...mouse }; },
  getSaveData() {
    return saveData;
  },
  setSaveData(value) {
    saveData = value;
  },
  storage: globalThis.__storage,
  settlement: RunSettlement,
  settleRun,
  getRunSettlementState() {
    return runSettlementState;
  },
  getLastSettlement() {
    return lastSettlement;
  },
  getLastRunSummary() { return lastRunSummary; },
  presentRunResult, openLastRunSummary,
  getBattlefieldRuntime() {
    return battlefieldRuntime;
  },
  setBattlefieldRuntime(value) {
    battlefieldRuntime = value;
  },
  getCameraRuntime() { return cameraRuntime; },
  setCameraRuntime(value) { cameraRuntime = value; },
  getCurrentView() {
    return currentView;
  },
  getState() {
    return {
      boss,
      hasBossSpawned,
      isBossDefeated,
      bossDamageCooldown,
      isGameStarted,
      isGameOver,
      isVictory,
      isChoosingUpgrade,
      isBuildDetailOpen,
      isPauseOpen,
      victoryPresentationTimer,
      comboNotificationTimer,
      score,
      level,
      xp,
      isAbandonConfirmOpen,
      previousXpRequirement,
      xpToNextLevel,
      runPhase, stageIndex, stageRuntime, currentWave, waveRuntime, bossRuntime, encounterController, intermissionTimer, stageClearTimer,
      isAbandoned, currentEnemyIntroduction, pendingWaveIndex,
      introducedEnemyTypes: [...introducedEnemyTypes], denierHazardDamageRuntime
    };
  },
  setState(values) {
    if ("boss" in values) boss = values.boss;
    if ("hasBossSpawned" in values) hasBossSpawned = values.hasBossSpawned;
    if ("isBossDefeated" in values) isBossDefeated = values.isBossDefeated;
    if ("bossDamageCooldown" in values) bossDamageCooldown = values.bossDamageCooldown;
    if ("isGameStarted" in values) isGameStarted = values.isGameStarted;
    if ("isGameOver" in values) isGameOver = values.isGameOver;
    if ("isVictory" in values) isVictory = values.isVictory;
    if ("isAbandoned" in values) isAbandoned = values.isAbandoned;
    if ("isChoosingUpgrade" in values) isChoosingUpgrade = values.isChoosingUpgrade;
    if ("isBuildDetailOpen" in values) isBuildDetailOpen = values.isBuildDetailOpen;
    if ("isPauseOpen" in values) isPauseOpen = values.isPauseOpen;
    if ("score" in values) score = values.score;
    if ("level" in values) level = values.level;
    if ("xp" in values) xp = values.xp;
    if ("previousXpRequirement" in values) previousXpRequirement = values.previousXpRequirement;
    if ("xpToNextLevel" in values) xpToNextLevel = values.xpToNextLevel;
    if ("runPhase" in values) runPhase = values.runPhase;
    if ("stageIndex" in values) stageIndex = values.stageIndex;
    if ("intermissionTimer" in values) intermissionTimer = values.intermissionTimer;
    if ("stageRuntime" in values) stageRuntime = values.stageRuntime;
    if ("currentWave" in values) currentWave = values.currentWave;
    if ("waveRuntime" in values) waveRuntime = values.waveRuntime;
    if ("encounterController" in values) encounterController = values.encounterController;
  }
};
`;

function loadGame(initialStorage = {}, options = {}) {
  const listeners = {};
  const storage = new Map(Object.entries(initialStorage));
  let documentStub;
  let anonymousElementIndex = 0;
  const createElement = (id = `created-${++anonymousElementIndex}`) => {
    const elementListeners = {};
    const element = {
      id,
      tagName: "DIV",
      _textContent: "",
      hidden: ["shopView", "armoryView", "equipmentView", "codexView", "gameView", "resultsView", "stageRewardPreviewView", "stageRewardView", "lastRunCard"].includes(id),
      children: [],
      dataset: {},
      attributes: {},
      className: "",
      parentNode: null,
      style: {
        setProperty(name, value) { this[name] = String(value); },
        removeProperty(name) { delete this[name]; }
      },
      clientWidth: 0,
      clientHeight: 0,
      _rect: null,
      classList: {
        values: new Set(),
        add(...names) { names.forEach(name => this.values.add(name)); },
        remove(...names) { names.forEach(name => this.values.delete(name)); },
        contains(name) { return this.values.has(name); },
        toggle(name, force) {
          const shouldAdd = force === undefined ? !this.values.has(name) : Boolean(force);
          if (shouldAdd) this.values.add(name);
          else this.values.delete(name);
          return shouldAdd;
        }
      },
      addEventListener(type, handler) {
        elementListeners[type] = handler;
        listeners[`${id}:${type}`] = handler;
      },
      append(...nodes) {
        for (const node of nodes) {
          this.children.push(node);
          if (node && typeof node === "object") node.parentNode = this;
        }
      },
      appendChild(node) { this.append(node); return node; },
      replaceChildren(...nodes) {
        this.children.length = 0;
        this._textContent = "";
        this.append(...nodes);
      },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      getAttribute(name) { return this.attributes[name] ?? null; },
      removeAttribute(name) { delete this.attributes[name]; },
      getBoundingClientRect() {
        return this._rect || { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
      },
      setBoundingClientRect(rect) {
        this._rect = { left: 0, top: 0, ...rect };
        if (Number.isFinite(rect.width)) this.clientWidth = rect.width;
        if (Number.isFinite(rect.height)) this.clientHeight = rect.height;
      },
      focus() { if (documentStub) documentStub.activeElement = this; },
      click() { elementListeners.click?.({ button: 0, target: this, currentTarget: this, preventDefault() {} }); },
      dispatch(type, event = {}) { elementListeners[type]?.({ target: this, currentTarget: this, ...event }); }
    };
    Object.defineProperty(element, "textContent", {
      get() {
        if (this.children.length > 0) {
          return this._textContent + this.children.map(child => child?.textContent ?? String(child)).join("");
        }
        return this._textContent;
      },
      set(value) {
        this._textContent = String(value);
        this.children.length = 0;
      }
    });
    return element;
  };
  const canvas = Object.assign(createElement("canvas"), {
    width: 800,
    height: 600,
    clientWidth: 800,
    clientHeight: 600,
    getContext() {
      return {
        clearRect() {}, fillRect() {}, fillText() {}, save() {}, restore() {}
      };
    },
    getBoundingClientRect() {
      return this._rect || { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
    },
    addEventListener(type, handler) {
      listeners[`canvas:${type}`] = handler;
    }
  });
  const elements = {
    gameCanvas: canvas,
    hubView: createElement("hubView"),
    stageRewardPreviewView: createElement("stageRewardPreviewView"),
    stageRewardPreviewButton: createElement("stageRewardPreviewButton"),
    stageRewardPreviewClose: createElement("stageRewardPreviewClose"),
    stageRewardView: createElement("stageRewardView"),
    stageRewardTitle: createElement("stageRewardTitle"),
    stageRewardContext: createElement("stageRewardContext"),
    stageRewardDescription: createElement("stageRewardDescription"),
    stageRewardContinueHint: createElement("stageRewardContinueHint"),
    stageRewardCards: createElement("stageRewardCards"),
    stageRewardError: createElement("stageRewardError"),
    resultsView: createElement("resultsView"),
    shopView: createElement("shopView"),
    armoryView: createElement("armoryView"),
    equipmentView: createElement("equipmentView"),
    codexView: createElement("codexView"),
    gameView: createElement("gameView"),
    playButton: createElement("playButton"),
    shopButton: createElement("shopButton"),
    armoryButton: createElement("armoryButton"),
    equipmentButton: createElement("equipmentButton"),
    enemyCodexButton: createElement("enemyCodexButton"),
    shopBackButton: createElement("shopBackButton"),
    armoryBackButton: createElement("armoryBackButton"),
    equipmentBackButton: createElement("equipmentBackButton"),
    codexBackButton: createElement("codexBackButton"),
    enemyCodexGrid: createElement("enemyCodexGrid"),
    playtestWeaponSelector: createElement("playtestWeaponSelector"),
    backToHubButton: createElement("backToHubButton"),
    shopPoints: createElement("shopPoints"),
    armoryWeaponName: createElement("armoryWeaponName"),
    equipmentStatus: createElement("equipmentStatus"),
    hpValue: createElement("hpValue"),
    hpBar: createElement("hpBar"),
    hpBarFill: createElement("hpBarFill"),
    scoreValue: createElement("scoreValue"),
    levelValue: createElement("levelValue"),
    xpValue: createElement("xpValue"),
    xpBar: createElement("xpBar"),
    xpBarFill: createElement("xpBarFill"),
    encounterBar: createElement("encounterBar"),
    encounterBarFill: createElement("encounterBarFill"),
    stageValue: createElement("stageValue"),
    waveValue: createElement("waveValue"),
    abandonOverlay: createElement("abandonOverlay"),
    continueButton: createElement("continueButton"),
    confirmAbandonButton: createElement("confirmAbandonButton"),
    upgradeOverlay: createElement("upgradeOverlay"),
    upgradeTitle: createElement("upgradeTitle"),
    upgradeMessage: createElement("upgradeMessage"),
    upgradeChoices: createElement("upgradeChoices"),
    buildWeaponName: createElement("buildWeaponName"),
    slotAValue: createElement("slotAValue"),
    slotBValue: createElement("slotBValue"),
    activeWeaponValue: createElement("activeWeaponValue"),
    buildDamage: createElement("buildDamage"),
    buildFireRate: createElement("buildFireRate"),
    buildProjectileCount: createElement("buildProjectileCount"),
    buildMoveSpeed: createElement("buildMoveSpeed"),
    buildMaxHp: createElement("buildMaxHp"),
    buildUpgradeList: createElement("buildUpgradeList"),
    buildDetailButton: createElement("buildDetailButton"),
    buildDetailOverlay: createElement("buildDetailOverlay"),
    buildDetailClose: createElement("buildDetailClose"),
    buildDetailContent: createElement("buildDetailContent"),
    buildDetailPreview: createElement("buildDetailPreview"),
    comboNotification: createElement("comboNotification"),
    pauseOverlay: createElement("pauseOverlay"),
    resumeButton: createElement("resumeButton"),
    slotARow: createElement("slotARow"),
    slotBRow: createElement("slotBRow"),
    deployablesSection: createElement("deployablesSection"),
    playtestHudTools: createElement("playtestHudTools"),
    playtestBuildDemoButton: createElement("playtestBuildDemoButton"),
    playtestWaveComingButton: createElement("playtestWaveComingButton"),
    arenaRegion: createElement("arenaRegion"),
    canvasStage: createElement("canvasStage"),
    intermissionBanner: createElement("intermissionBanner"),
    intermissionTitle: createElement("intermissionTitle"),
    intermissionDetail: createElement("intermissionDetail"),
    intermissionCountdown: createElement("intermissionCountdown"),
    reinforcementEdges: createElement("reinforcementEdges"),
    enemyIntroduction: createElement("enemyIntroduction"),
    enemyIntroductionIcon: createElement("enemyIntroductionIcon"),
    enemyIntroductionName: createElement("enemyIntroductionName"),
    enemyIntroductionRole: createElement("enemyIntroductionRole"),
    enemyIntroductionDescription: createElement("enemyIntroductionDescription"),
    enemyIntroductionCounterplay: createElement("enemyIntroductionCounterplay"),
    enemyIntroductionContinue: createElement("enemyIntroductionContinue")
  };
  const previewOperations = [];
  const previewContext = {};
  for (const method of ["clearRect", "save", "restore", "fillRect", "strokeRect", "beginPath",
    "arc", "fill", "stroke", "moveTo", "lineTo", "scale", "translate", "rotate", "ellipse", "bezierCurveTo", "quadraticCurveTo", "closePath"]) {
    previewContext[method] = (...args) => previewOperations.push({ method, args });
  }
  Object.assign(elements.enemyIntroductionIcon, { width: 180, height: 140, previewOperations,
    getContext: () => previewContext });
  const selectorInputs = ["starter", "scatter", "piercer", "burst", "launcher", "arc-blade"]
    .map((weaponId, index) => {
      const input = createElement(`weapon-${weaponId}`);
      input.tagName = "INPUT";
      input.dataset.weaponId = weaponId;
      input.checked = index === 0;
      input.matches = selector => selector === "input[data-weapon-id]";
      return input;
    });
  elements.playtestWeaponSelector.append(...selectorInputs);
  elements.playtestWeaponSelector.querySelectorAll = selector =>
    selector === "input[data-weapon-id]:checked" ? selectorInputs.filter(input => input.checked) : selectorInputs;
  elements.playtestWeaponSelector.querySelector = selector =>
    elements.playtestWeaponSelector.querySelectorAll(selector)[0] || null;
  for (const edge of ["top", "right", "bottom", "left"]) {
    const indicator = createElement(`edge-${edge}`); indicator.dataset.edge = edge;
    elements.reinforcementEdges.append(indicator);
  }
  elements.arenaRegion.clientWidth = options.arenaWidth ?? 1000;
  elements.arenaRegion.clientHeight = options.arenaHeight ?? 760;
  elements.canvasStage.clientWidth = options.stageWidth ?? 800;
  elements.canvasStage.clientHeight = options.stageHeight ?? 600;
  elements.abandonOverlay.hidden = true;
  elements.upgradeOverlay.hidden = true;
  elements.buildDetailOverlay.hidden = true;
  elements.pauseOverlay.hidden = true;
  elements.deployablesSection.hidden = true;
  elements.playtestHudTools.hidden = true;
  elements.comboNotification.hidden = true;
  elements.playtestBuildDemoButton.hidden = true;
  elements.playtestWaveComingButton.hidden = true;
  elements.stageRewardPreviewView.hidden = true;
  elements.intermissionBanner.hidden = true;
  elements.enemyIntroduction.hidden = true;
  const resizeObservers = [];
  const context = {
    Math: Object.assign(Object.create(Math), { random: options.random || (() => 0.25) }),
    console,
    __listeners: listeners,
    __elements: elements,
    __storage: storage,
    localStorage: {
      getItem(key) {
        return storage.has(key) ? storage.get(key) : null;
      },
      setItem(key, value) {
        storage.set(key, String(value));
      },
      removeItem(key) {
        storage.delete(key);
      },
      clear() {
        storage.clear();
      }
    },
    addEventListener(type, handler) {
      listeners[`global:${type}`] = handler;
    },
    crypto: {
      getRandomValues(values) { values[0] = 0x12345678; return values; }
    },
    Uint32Array,
    Set,
    innerWidth: options.innerWidth ?? 1280,
    innerHeight: options.innerHeight ?? 800,
    devicePixelRatio: options.devicePixelRatio ?? 1,
    location: { search: options.search || "" },
    URLSearchParams,
    ResizeObserver: class ResizeObserver {
      constructor(callback) { this.callback = callback; resizeObservers.push(this); }
      observe(target) { this.target = target; }
      disconnect() { this.target = null; }
    },
    document: documentStub = {
      activeElement: null,
      getElementById(id) {
        return elements[id] ||= createElement(id);
      },
      createElement(tagName) {
        const element = createElement();
        element.tagName = String(tagName).toUpperCase();
        return element;
      },
      addEventListener(type, handler) {
        listeners[type] = handler;
      }
    },
    requestAnimationFrame() {}
  };
  context.globalThis = context;
  context.window = context;
  vm.createContext(context);
  vm.runInContext(settlementSource, context, { filename: "settlement.js" });
  vm.runInContext(battlefieldsSource, context, { filename: "battlefields.js" });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "encounters.js"), "utf8"), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "continuous-encounter.js"), "utf8"), context);
  vm.runInContext(rosterPlannerSource, context, { filename: "roster-planner.js" });
  vm.runInContext(runDefinitionsSource, context, { filename: "run-definitions.js" });
  vm.runInContext(rosterIntegrationSource, context, { filename: "roster-integration.js" });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "behaviors.js"), "utf8"), context);
  vm.runInContext(weaponsSource, context, { filename: "weapons.js" });
  vm.runInContext(buildSource, context, { filename: "build.js" });
  vm.runInContext(equipmentSource, context, { filename: "equipment.js" });
  for (const file of ["pilot.js", "arena-art.js", "touch-controls.js", "campaign-roster.js", "campaign-boss.js", "campaign.js", "campaign-ui.js", "campaign-projectiles.js", "sector-layout.js", "field-kit.js", "field-art.js", "field-kit-art.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
  }
  if (layoutSource) vm.runInContext(layoutSource, context, { filename: "layout.js" });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "audio.js"), "utf8"), context);
  vm.runInContext(discoverySource, context, { filename: "enemy-discovery.js" });
  vm.runInContext(telemetrySource, context, { filename: "telemetry.js" });
  vm.runInContext(gameSource + testHook, context, { filename: gamePath });
  context.__gameTest.setPlacementOverride = hook => { context.__placementOverride = hook; };
  context.__gameTest.triggerResize = () => resizeObservers.forEach(observer =>
    observer.callback([{ target: observer.target, contentRect: observer.target?.getBoundingClientRect?.() }]));
  return context.__gameTest;
}

function startGame(game, { discoverAll = true } = {}) {
  game.listeners["playButton:click"]();
  game.listeners["deployButton:click"]();
  for (let guard = 0; guard < 12; guard++) {
    const phase = game.getState().runPhase;
    if (phase === "INTRODUCTION_PENDING") game.update(0);
    else if (phase === "INTRODUCTION_ACTIVE") game.dismissEnemyIntroduction();
    else break;
  }
  if (discoverAll) Object.keys(game.encounters.ENEMIES).forEach(type => game.enemyDiscovery.discover(type));
}

function clearTechnicalBoss(game) {
  game.startBossEncounter();
  game.getState().boss.hp = 0;
  game.completeBossEncounter();
  assert.equal(game.getState().runPhase, "BOSS_CLEAR");
  game.update(0);
  assert.equal(game.getState().runPhase, "STAGE_CLEAR");
}

function enterTechnicalStageTwo(game) {
  clearTechnicalBoss(game);
  game.update(game.encounters.CONFIG.stageClear);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  game.update(0);
  assert.equal(game.getState().runPhase, "NEXT_STAGE_ENTER");
  game.update(0);
  assert.equal(game.getState().stageIndex, 1);
}

const threeStageSearch = "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&threeStage=1&battlefieldSeed=785540978";
const stageTwoCombatSearch = `${threeStageSearch}&stage2Combat=1`;
const stageTwoBossSearch = `${stageTwoCombatSearch}&stage2Boss=1`;

function startRelayMarshalFixture(options = {}) {
  const game = loadGame({}, { ...options, search: stageTwoBossSearch });
  startGame(game);
  enterNextRewardedTechnicalStage(game, "heavy-shot");
  game.setBattlefieldRuntime(openWorldRuntime());
  game.startBossEncounter();
  Object.assign(game.getState().boss, { x: 200, y: 250 });
  game.syncRelayMarshalTarget();
  return game;
}

function enterNextRewardedTechnicalStage(game, rewardId) {
  clearTechnicalBoss(game);
  game.update(game.encounters.CONFIG.stageClear);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  game.update(0);
  assert.equal(game.getCurrentView(), "stageReward");
  assert.equal(game.elements.stageRewardContinueHint.textContent,
    `Choose one effect to continue to Stage ${game.getState().stageIndex + 2}.`);
  assert.equal(game.chooseStageReward(rewardId), true);
  assert.equal(game.chooseStageReward(rewardId), false, "the same reward cannot be applied twice");
  game.update(0);
  assert.equal(game.getCurrentView(), "game");
}

function makeBoss(overrides = {}) {
  return {
    x: 100,
    y: 100,
    width: 100,
    height: 100,
    speed: 60,
    hp: 100,
    maxHp: 100,
    ...overrides
  };
}

function makeBullet(overrides = {}) {
  return {
    x: 100,
    y: 100,
    width: 10,
    height: 10,
    speed: 0,
    damage: 1,
    directionX: 0,
    directionY: 0,
    ...overrides
  };
}

const ENEMY_TEST_STATS = Object.freeze({
  normal: { width: 40, height: 40, speed: 120, hp: 3, maxHp: 3 },
  fast: { width: 30, height: 30, speed: 200, hp: 1, maxHp: 1 },
  tank: { width: 60, height: 60, speed: 70, hp: 8, maxHp: 8 }
});

function makeEnemy(game, type = "normal", overrides = {}) {
  return {
    type,
    waveId: game.getState().currentWave?.id,
    x: 0,
    y: 0,
    damage: 1,
    ...ENEMY_TEST_STATS[type],
    ...overrides
  };
}

function makeBehaviorEnemy(game, type, runtimeId, overrides = {}) {
  const definition = game.encounters.ENEMIES[type];
  return { type, runtimeId, waveId: game.getState().currentWave?.id,
    x: 100, y: 100, ...definition.stats,
    lifecycle: game.continuousEncounter.LIFECYCLES.ACTIVE,
    behaviorRuntime: game.enemyBehaviors.createRuntime(definition),
    countsTowardEncounterProgress: true, ...overrides };
}

function pairPenetration(first, second) {
  const overlapX = Math.min(first.x + first.width - second.x,
    second.x + second.width - first.x);
  const overlapY = Math.min(first.y + first.height - second.y,
    second.y + second.height - first.y);
  return overlapX > 0 && overlapY > 0 ? Math.min(overlapX, overlapY) : 0;
}

function rectanglesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

function distanceToPlayer(game, enemy) {
  return Math.hypot(game.player.x - enemy.x, game.player.y - enemy.y);
}

function closeTo(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`);
}

function primaryPointer(clientX = 780, clientY = 300) {
  return { button: 0, clientX, clientY, preventDefault() {} };
}

function pressPrimary(game, clientX = 780, clientY = 300) {
  game.listeners["canvas:pointerdown"](primaryPointer(clientX, clientY));
}

function releasePrimary(game) {
  game.listeners.pointerup(primaryPointer());
}

function assertResetState(game) {
  const state = game.getState();
  assert.deepEqual(
    { x: game.player.x, y: game.player.y, hp: game.player.hp },
    { x: 780, y: 580, hp: 5 }
  );
  assert.equal(game.enemies.length, 0);
  assert.equal(game.bullets.length, 0);
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
  assert.equal(state.score, 0);
  assert.deepEqual(
    { level: state.level, xp: state.xp, previous: state.previousXpRequirement, next: state.xpToNextLevel },
    { level: 1, xp: 0, previous: 3, next: 5 }
  );
  assert.deepEqual(JSON.parse(JSON.stringify(game.weapon)), {
    id: "starter",
    name: "Starter",
    attackKind: "projectile",
    supportedWeaponUpgrades: ["rapid-fire", "heavy-shot", "split-shot"],
    buildTags: ["Projectile"],
    damage: 2,
    playerDamage: 2,
    fireRate: 4,
    bulletSpeed: 480,
    bulletSize: 10,
    projectileCount: 1,
    spreadDegrees: 0,
    pierce: 0
  });
  assert.deepEqual(JSON.parse(JSON.stringify(game.buildState)), {
    sharedUpgrades: { "rapid-fire": 0, "heavy-shot": 0, "split-shot": 0 },
    weaponModsByWeaponId: {}, weaponEvolutionByWeaponId: {}, passives: {}, discoveredCombos: []
  });
  assert.deepEqual({ timeUntilNextShot: game.weaponRuntime.timeUntilNextShot,
    attackHeld: game.weaponRuntime.attackHeld,
    burstShotsRemaining: game.weaponRuntime.burstShotsRemaining,
    burstShotTimer: game.weaponRuntime.burstShotTimer,
    burstAimAngle: game.weaponRuntime.burstAimAngle,
    burstNextShotIndex: game.weaponRuntime.burstNextShotIndex,
    arcAttackCount: game.weaponRuntime.arcAttackCount,
    burstWeapon: game.weaponRuntime.burstWeapon,
    burstAttackId: game.weaponRuntime.burstAttackId,
    burstSequence: game.weaponRuntime.burstSequence,
    disposed: game.weaponRuntime.disposed }, { timeUntilNextShot: 0, attackHeld: false,
    burstShotsRemaining: 0, burstShotTimer: 0, burstAimAngle: 0, burstNextShotIndex: 0,
    arcAttackCount: 0, burstWeapon: null, burstAttackId: null, burstSequence: null, disposed: false });
  assert.equal(game.weaponRuntime.committedBurstSequences.size, 0);
  assert.equal(game.weaponRuntime.pendingBurstFollowups.length, 0);
  assert.equal(state.boss, null);
  assert.equal(state.hasBossSpawned, false);
  assert.equal(state.isBossDefeated, false);
  assert.equal(state.bossDamageCooldown, 0);
  assert.equal(state.isGameStarted, true);
  assert.equal(state.isGameOver, false);
  assert.equal(state.isVictory, false);
  assert.equal(state.isChoosingUpgrade, false);
}

function openWorldRuntime(obstacles = []) {
  return {
    id: "test-world",
    seed: 1,
    navigationCache: new Map(),
    definition: {
      id: "test-world",
      bounds: { width: 1600, height: 1200 },
      playerSpawn: { x: 780, y: 580 },
      obstacles
    }
  };
}

function legacyCoverRuntime() {
  return openWorldRuntime([
    { id: "northwest-cover", x: 110, y: 120, width: 240, height: 60,
      solid: true, blocksProjectiles: true },
    { id: "northeast-wall", x: 560, y: 0, width: 60, height: 230,
      solid: true, blocksProjectiles: true },
    { id: "southwest-wall", x: 180, y: 370, width: 60, height: 230,
      solid: true, blocksProjectiles: true },
    { id: "southeast-cover", x: 450, y: 420, width: 240, height: 60,
      solid: true, blocksProjectiles: true }
  ]);
}

function wallWorldRuntime(orientation) {
  const obstacle = orientation === "vertical"
    ? { id: "vertical-wall", x: 760, y: 260, width: 80, height: 680,
      solid: true, blocksProjectiles: true }
    : { id: "horizontal-wall", x: 300, y: 560, width: 1000, height: 80,
      solid: true, blocksProjectiles: true };
  return openWorldRuntime([obstacle]);
}

function selectUpgrade(game, upgradeId) {
  game.setUpgradeChoices([upgradeId]);
  game.chooseUpgrade("1");
}

function makeDirtyRun(game, endState) {
  selectUpgrade(game, "heavy-shot");
  selectUpgrade(game, "rapid-fire");
  game.player.x = 10;
  game.player.y = 20;
  game.player.hp = 1;
  game.enemies.push({});
  game.bullets.push({});
  Object.assign(game.keys, { w: true, a: true, s: true, d: true });
  game.setState({
    boss: makeBoss(),
    hasBossSpawned: true,
    isBossDefeated: true,
    bossDamageCooldown: 0.5,
    isGameStarted: true,
    isGameOver: endState === "gameOver",
    isVictory: endState === "victory",
    isChoosingUpgrade: true,
    score: 99,
    level: 5,
    xp: 20,
    previousXpRequirement: 21,
    xpToNextLevel: 34
  });
}

function testInputReset() {
  const game = loadGame();
  startGame(game);
  Object.assign(game.keys, { w: true, a: true, s: true, d: true });
  game.resetGame();
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
}

function testUpgradePause() {
  const game = loadGame();
  startGame(game);
  game.player.x = 100;
  game.player.y = 100;
  game.keys.w = true;
  game.setState({ isChoosingUpgrade: true });
  game.update(1);
  assert.deepEqual({ x: game.player.x, y: game.player.y, groupDelayElapsed: game.getState().waveRuntime.groupDelayElapsed }, { x: 100, y: 100, groupDelayElapsed: 0 });

  const enemy = makeEnemy(game, "normal", {
    x: 200, y: 100, width: 20, height: 20, hp: 1, maxHp: 1, speed: 0
  });
  const bossBullet = makeBullet({ x: 100, y: 100, damage: 1 });
  const enemyBullet = makeBullet({ x: 200, y: 100, damage: 1 });
  game.enemies.push(enemy);
  game.bullets.push(bossBullet, enemyBullet);
  game.setState({ boss: makeBoss({ hp: 1 }), xp: 4, xpToNextLevel: 5, previousXpRequirement: 3, isChoosingUpgrade: false });
  game.update(0);

  assert.equal(game.getState().isChoosingUpgrade, true);
  assert.equal(game.getState().boss.hp, 1);
  assert.equal(game.bullets.includes(bossBullet), true);
}

function testBossBulletDamageAndFormalCompletion() {
  const game = loadGame();
  startGame(game);
  game.startBossEncounter();
  const bullet = makeBullet({ damage: 2 });
  game.bullets.push(bullet);
  game.setState({ boss: makeBoss({ hp: 5 }) });
  game.handleBulletBossCollisions();
  assert.equal(game.getState().boss.hp, 3);
  assert.equal(game.bullets.length, 0);

  game.bullets.push(makeBullet({ damage: 3 }));
  game.handleBulletBossCollisions();
  assert.equal(game.getState().boss.hp, 0);
  assert.equal(game.getSaveData().progression.defeatedBosses.length, 0);
  game.completeBossEncounter();
  const state = game.getState();
  assert.equal(state.boss, null);
  assert.equal(state.isBossDefeated, true);
  assert.equal(state.isVictory, false);
  assert.deepEqual(
    Array.from(game.getSaveData().progression.defeatedBosses),
    ["boss-1"]
  );
  assert.deepEqual(
    JSON.parse(game.storage.get("canva-war-save")).progression.defeatedBosses,
    ["boss-1"]
  );

  game.setState({ boss: makeBoss({ hp: 1 }) });
  game.bullets.push(makeBullet({ damage: 1 }));
  game.handleBulletBossCollisions();
  assert.deepEqual(
    Array.from(game.getSaveData().progression.defeatedBosses),
    ["boss-1"]
  );
  game.keys.d = true;
  const playerX = game.player.x;
  game.update(1);
  assert.equal(game.player.x, playerX);
  assert.equal(game.getState().runPhase, "STAGE_CLEAR");
}

function testBossContactCooldown() {
  const game = loadGame();
  startGame(game);
  game.player.x = 100;
  game.player.y = 100;
  game.player.hp = 5;
  game.setState({ boss: makeBoss(), bossDamageCooldown: 0 });
  game.handleBossPlayerCollision();
  assert.equal(game.player.hp, 4);
  game.handleBossPlayerCollision();
  assert.equal(game.player.hp, 4);
  game.updateBossDamageCooldown(1);
  game.advancePilot(1);
  game.handleBossPlayerCollision();
  assert.equal(game.player.hp, 3);
}

function testVictoryStopsUpdates() {
  const game = loadGame();
  startGame(game);
  game.player.x = 100;
  game.player.y = 100;
  game.keys.d = true;
  game.setState({ isVictory: true });
  game.update(1);
  assert.deepEqual({ x: game.player.x, y: game.player.y, groupDelayElapsed: game.getState().waveRuntime.groupDelayElapsed }, { x: 100, y: 100, groupDelayElapsed: 0 });
}

function testRestartFromGameOverAndVictory() {
  for (const endState of ["gameOver", "victory"]) {
    const game = loadGame();
    startGame(game);
    makeDirtyRun(game, endState);
    game.listeners.keydown({ key: "r" });
    assertResetState(game);
  }
}

function testHubAndPlay() {
  const game = loadGame();
  assert.equal(game.getState().isGameStarted, false);
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.elements.hubView.hidden, false);
  assert.equal(game.elements.gameView.hidden, true);
  game.keys.d = true;
  game.update(1);
  assert.equal(game.player.x, 380);

  makeDirtyRun(game, "gameOver");
  startGame(game);
  assertResetState(game);
  assert.equal(game.getCurrentView(), "game");
  assert.equal(game.elements.hubView.hidden, true);
  assert.equal(game.elements.gameView.hidden, false);
  assert.equal(game.elements.hpValue.textContent, "5 / 5");
  assert.equal(game.elements.scoreValue.textContent, "0");
  assert.equal(game.elements.levelValue.textContent, "1");
  assert.equal(game.elements.xpValue.textContent, "0 / 5");
  assert.equal(game.getSaveData().statistics.totalRuns, 1);
  assert.equal(
    JSON.parse(game.storage.get("canva-war-save")).statistics.totalRuns,
    1
  );
}

function testMetaViewsAndInputIsolation() {
  const game = loadGame();
  game.listeners.keydown({ key: "w", repeat: false });
  game.beginAttack({ button: 0, clientX: 700, clientY: 300, preventDefault() {} });
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
  assert.equal(game.bullets.length, 0);
  assert.equal(game.weaponRuntime.attackHeld, false);

  game.keys.d = true;
  game.listeners["shopButton:click"]();
  assert.equal(game.getCurrentView(), "shop");
  assert.equal(game.elements.shopView.hidden, false);
  assert.equal(game.elements.hubView.hidden, true);
  assert.equal(game.elements.shopPoints.textContent, "0");
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
  game.listeners.keydown({ key: "d", repeat: false });
  assert.equal(game.keys.d, false);
  game.listeners["shopBackButton:click"]();
  assert.equal(game.getCurrentView(), "hub");

  game.listeners["armoryButton:click"]();
  assert.equal(game.getCurrentView(), "armory");
  assert.equal(game.elements.armoryWeaponList.children[0].textContent, "Starter");
  game.listeners["armoryBackButton:click"]();

  game.listeners["equipmentButton:click"]();
  assert.equal(game.getCurrentView(), "equipment");
  assert.deepEqual(game.elements.equipmentList.children.map(entry => entry.textContent),
    ["???", "???", "???", "???", "STAGE 2", "STAGE 6", "STAGE 11", "STAGE 18",
      "STAGE 30", "STAGE 39", "STAGE 53", "STAGE 72", "STAGE 93"]);
  assert.equal(game.elements.equipmentDetail.textContent, "Select owned Equipment.");
  game.listeners["equipmentBackButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.getState().isGameStarted, false);
}

function testGameplayHubReturnUsesAbandon() {
  const game = loadGame();
  startGame(game);
  game.keys.w = true;
  game.weaponRuntime.attackHeld = true;

  game.listeners["backToHubButton:click"]();
  assert.equal(game.getCurrentView(), "game");
  assert.equal(game.getState().isAbandonConfirmOpen, true);
  assert.equal(game.elements.abandonOverlay.hidden, false);
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
  assert.equal(game.weaponRuntime.attackHeld, false);

  game.listeners["continueButton:click"]();
  assert.equal(game.getCurrentView(), "game");
  assert.equal(game.getState().isAbandonConfirmOpen, false);
  assert.equal(game.getState().isAbandoned, false);

  game.listeners["backToHubButton:click"]();
  game.listeners["confirmAbandonButton:click"]();
  assert.equal(game.getState().isAbandoned, true);
  assert.equal(game.getState().isGameStarted, false);
  assert.equal(game.getCurrentView(), "results");
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.elements.hubView.hidden, false);
  assert.equal(game.elements.gameView.hidden, true);
}

function testTerminalStatesReturnToHubAfterSettlement() {
  for (const endState of ["gameOver", "victory"]) {
    const game = loadGame();
    startGame(game);
    if (endState === "victory") { game.setState({ runPhase: "STAGE_REWARD" }); game.update(0); }
    else game.takeDamage(game.player.hp, "normal");
    const settlement = game.getLastSettlement();
    assert.equal(game.getCurrentView(), "results");
    game.listeners["resultsReturnButton:click"]();
    assert.equal(game.getCurrentView(), "hub");
    assert.equal(game.getLastSettlement(), settlement);
    assert.equal(game.getBattlefieldRuntime(), null);
    assert.equal(game.enemies.length, 0);
    assert.equal(game.bullets.length, 0);
    assert.equal(game.hazards.length, 0);
  }
}

function testInitialPageMarkup() {
  assert.match(indexSource, /<section id="hubView" class="app-view hub-view"/);
  assert.match(indexSource, /<section id="resultsView" class="app-view results-view"[^>]*hidden>/);
  assert.match(indexSource, /<section id="shopView" class="app-view meta-view"[^>]*hidden>/);
  assert.match(indexSource, /<section id="armoryView" class="app-view meta-view"[^>]*hidden>/);
  assert.match(indexSource, /<section id="equipmentView" class="app-view meta-view"[^>]*hidden>/);
  assert.match(indexSource, /<section id="gameView" class="app-view game-screen" hidden>/);
  assert.match(indexSource, /href="arcade\.css\?v=20261218-zenith3"/);
  assert.match(indexSource, /<title>CANVA WAR<\/title>/);
  assert.match(indexSource, /<h1 id="hubTitle"><span>CANVA<\/span> <span>WAR/);
  assert.match(indexSource, /id="upgradeOverlay"/);
  assert.match(indexSource, /id="upgradeChoices"/);
  assert.match(indexSource, /id="hpBar"/);
  assert.match(indexSource, /id="xpBar"/);
  assert.match(indexSource, /id="encounterBar"/);
  assert.match(indexSource, /id="pauseOverlay"/);
  assert.match(indexSource, /<h2 id="buildTitle">LOADOUT<\/h2>/);
  assert.doesNotMatch(indexSource, /id="buildDamage"|id="buildFireRate"|id="buildUpgradeList"/);
  assert.match(indexSource, /id="arenaRegion"/);
  assert.match(indexSource, /id="canvasStage"/);
  assert.match(indexSource, /id="intermissionBanner"/);
  assert.match(indexSource, /id="intermissionTitle"/);
  assert.match(indexSource, /id="intermissionDetail"/);
  assert.match(indexSource, /id="intermissionCountdown"/);
  assert.match(indexSource, /id="enemyIntroduction"/);
  assert.match(indexSource, /id="enemyIntroductionName"/);
  assert.match(indexSource, /id="enemyIntroductionCounterplay"/);
  assert.match(indexSource, /id="enemyIntroductionContinue"/);
  assert.match(indexSource, /aria-modal="true"/);
  assert.match(indexSource, /id="reinforcementEdges"/);
  assert.match(indexSource, /id="audioMuteButton"/);
  assert.doesNotMatch(indexSource, /Choose your next destination|ROGUELITE OPERATIONS/);
  const scriptSources = [...indexSource.matchAll(/<script src="([^"]+)"><\/script>/g)]
    .map(match => match[1]);
  assert.deepEqual(scriptSources, ["settlement.js", "battlefields.js", "encounters.js", "continuous-encounter.js", "roster-planner.js", "run-definitions.js", "roster-integration.js", "behaviors.js", "weapons.js", "build.js", "equipment.js",
    "layout.js", "audio.js", "enemy-discovery.js", "telemetry.js", "playtest-bridge.js", "telemetry-ui.js",
    "pilot.js", "arena-art.js", "touch-controls.js", "campaign-roster.js", "campaign-boss.js", "campaign.js", "campaign-ui.js", "campaign-projectiles.js", "sector-layout.js", "field-kit.js", "field-art.js", "field-kit-art.js", "game.js"]
    .map(source => `${source}?v=20261218-zenith3`));
}

function testSaveDefaultsAndRoundTrip() {
  const game = loadGame();
  const defaultSave = game.createDefaultSaveData();
  assert.deepEqual(JSON.parse(JSON.stringify(defaultSave)), {
    version: 2,
    progression: { highestStage: 1, defeatedBosses: [], points: 0 },
    unlocks: { weapons: ["starter"], equipment: [], deployables: [], summons: [], combos: [] },
    statistics: { totalRuns: 0, totalKills: 0 }
  });
  assert.equal(game.getSaveData().version, 2);

  defaultSave.statistics.totalRuns = 3;
  game.setSaveData(defaultSave);
  game.saveGame();
  assert.deepEqual(
    JSON.parse(JSON.stringify(game.loadSave())),
    JSON.parse(JSON.stringify(defaultSave))
  );
}

function testVersionOneSaveMigratesPoints() {
  const legacySave = {
    version: 1,
    progression: { highestStage: 2, defeatedBosses: ["boss-1"] },
    unlocks: { weapons: ["starter", "legacy-weapon"], equipment: ["legacy-equipment"] },
    statistics: { totalRuns: 2, totalKills: 3 }
  };
  const game = loadGame({ "canva-war-save": JSON.stringify(legacySave) });
  assert.deepEqual(JSON.parse(JSON.stringify(game.getSaveData())), {
    ...legacySave,
    version: 2,
    progression: { ...legacySave.progression, points: 0 },
    unlocks: { ...legacySave.unlocks, deployables: [], summons: [], combos: [] }
  });
}

function completeWave(settlement, state, clearScore = 100, performanceScore = 25) {
  settlement.completeEncounter(state, {
    type: "wave",
    clearScoreType: settlement.SCORE_TYPES.WAVE_CLEAR,
    clearScore,
    performanceBonuses: [{
      type: settlement.SCORE_TYPES.FLAWLESS_WAVE,
      score: performanceScore,
      record: { wave: state.progress.completedWaves + 1 }
    }]
  });
}

function testWaveCheckpointIncludesClearAndPerformanceScore() {
  const game = loadGame();
  const { settlement } = game;
  const state = settlement.createRunSettlementState();
  settlement.awardScore(state, settlement.SCORE_TYPES.ENEMY_KILL, 10);
  completeWave(settlement, state, 100, 25);

  assert.equal(state.score, 135);
  assert.equal(state.securedCheckpoint.score, 135);
  assert.equal(state.securedCheckpoint.scoreBreakdown.base.waveClear, 100);
  assert.equal(state.securedCheckpoint.scoreBreakdown.performance.flawlessWave, 25);
  assert.equal(state.securedCheckpoint.performanceRecords.flawlessWaves.length, 1);
}

function testSettlementEndReasonSelection() {
  const game = loadGame();
  const { settlement } = game;
  const state = settlement.createRunSettlementState();
  completeWave(settlement, state, 100, 25);
  settlement.awardScore(state, settlement.SCORE_TYPES.ENEMY_KILL, 40);

  assert.equal(
    settlement.selectSettlementState(state, settlement.RUN_END_REASONS.ABANDON).score,
    125
  );
  assert.equal(
    settlement.selectSettlementState(state, settlement.RUN_END_REASONS.DEATH).score,
    165
  );
  assert.equal(
    settlement.selectSettlementState(state, settlement.RUN_END_REASONS.VICTORY).score,
    165
  );
}

function testEarlyAbandonAndSnapshotIsolation() {
  const game = loadGame();
  const { settlement } = game;
  const state = settlement.createRunSettlementState();
  assert.equal(settlement.selectSettlementState(state, settlement.RUN_END_REASONS.ABANDON), null);
  assert.doesNotThrow(() => settlement.calculateSettlement(state));
  startGame(game);
  assert.doesNotThrow(() => game.settleRun(settlement.RUN_END_REASONS.ABANDON));
  assert.equal(game.getLastSettlement(), null);

  completeWave(settlement, state);
  state.performanceRecords.flawlessWaves[0].wave = 99;
  assert.equal(state.securedCheckpoint.performanceRecords.flawlessWaves[0].wave, 1);
}

function testSettlementMathIsSafeMonotonicAndDeterministic() {
  const game = loadGame();
  const { settlement } = game;
  const state = settlement.createRunSettlementState();
  state.progress.currentEncounter = { scoreAllowance: 200 };
  const capacity = settlement.calculateEfficientScoreCapacity(state);
  assert.equal(settlement.calculatePoints(0), 0);
  assert.equal(settlement.calculatePoints(0, {
    points: { baselinePoints: 100, referenceEffectiveScore: 1000, exponent: 0 }
  }), 0);
  assert.equal(settlement.calculatePoints(1000, {
    points: { baselinePoints: 100, referenceEffectiveScore: 1000, exponent: 0 }
  }) > 0, true);
  assert.equal(settlement.calculateEffectiveScore(50, capacity), 50);
  assert.equal(settlement.calculateEffectiveScore(capacity, capacity), capacity);
  assert.equal(settlement.calculateEffectiveScore(200, capacity, {
    antiFarming: { excessDiminishingRate: 0 }
  }), 200);

  const atCapacity = settlement.calculateEffectiveScore(capacity, capacity);
  const aboveCapacity = settlement.calculateEffectiveScore(capacity * 2, capacity);
  assert.equal(aboveCapacity > atCapacity, true);
  assert.equal(aboveCapacity - atCapacity < capacity, true);

  const largeScore = 1e9;
  const veryLargeScore = 1e12;
  assert.equal(
    settlement.calculateEffectiveScore(veryLargeScore, capacity) >
      settlement.calculateEffectiveScore(largeScore, capacity),
    true
  );

  let previousEffectiveScore = -1;
  let previousPoints = -1;
  for (let score = 0; score <= 10000; score += 25) {
    const effectiveScore = settlement.calculateEffectiveScore(score, capacity);
    const points = settlement.calculatePoints(effectiveScore);
    assert.equal(effectiveScore >= previousEffectiveScore, true);
    assert.equal(points >= previousPoints, true);
    previousEffectiveScore = effectiveScore;
    previousPoints = points;
  }

  assert.equal(Number.isFinite(settlement.calculateEffectiveScore(100, 0)), true);
  assert.equal(Number.isFinite(settlement.calculateEffectiveScore(100, Number.NaN)), true);
  const first = settlement.calculateSettlement(state);
  const second = settlement.calculateSettlement(state);
  assert.deepEqual(first, second);
}

function testResetClearsSettlementState() {
  const game = loadGame();
  startGame(game);
  const state = game.getRunSettlementState();
  game.settlement.awardScore(state, game.settlement.SCORE_TYPES.ENEMY_KILL, 50);
  game.settlement.secureSettlementCheckpoint(state);
  game.resetGame();
  const resetState = game.getRunSettlementState();
  assert.equal(resetState.score, 0);
  assert.equal(resetState.securedCheckpoint, null);
}

function testDeathSettlesCurrentRunAndAwardsPointsOnce() {
  const game = loadGame();
  startGame(game);
  const runState = game.getRunSettlementState();
  game.settlement.awardScore(runState, game.settlement.SCORE_TYPES.ENEMY_KILL, 1000);
  game.setState({ score: 1000 });
  game.player.hp = 1;
  game.enemies.push(makeEnemy(game, "normal", {
    x: game.player.x, y: game.player.y, width: 20, height: 20,
    hp: 1, maxHp: 1, speed: 0
  }));
  game.update(0);

  const result = game.getLastSettlement();
  assert.equal(result.finalScore, 1000);
  assert.equal(game.getSaveData().progression.points, result.points);
  game.settleRun(game.settlement.RUN_END_REASONS.DEATH);
  assert.equal(game.getSaveData().progression.points, result.points);
}

function testCorruptedSaveFallsBackToDefaults() {
  const game = loadGame({ "canva-war-save": "{invalid json" });
  assert.deepEqual(
    JSON.parse(JSON.stringify(game.getSaveData())),
    JSON.parse(JSON.stringify(game.createDefaultSaveData()))
  );
}

function testInvalidSaveShapeFallsBackToDefaults() {
  const game = loadGame({
    "canva-war-save": JSON.stringify({ version: 2, progression: {}, unlocks: {}, statistics: {} })
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(game.getSaveData())),
    JSON.parse(JSON.stringify(game.createDefaultSaveData()))
  );
}

function testNormalEnemyKillsPersist() {
  const game = loadGame();
  startGame(game);
  const enemy = makeEnemy(game, "normal", {
    x: 100, y: 100, width: 20, height: 20, hp: 1, maxHp: 1, speed: 0
  });
  game.enemies.push(enemy);
  game.bullets.push(makeBullet({ x: 100, y: 100 }));
  game.handleBulletEnemyCollisions();
  assert.equal(game.getSaveData().statistics.totalKills, 1);
  assert.equal(JSON.parse(game.storage.get("canva-war-save")).statistics.totalKills, 1);

  game.enemies.push(makeEnemy(game, "normal", {
    x: game.player.x, y: game.player.y, width: 20, height: 20,
    hp: 1, maxHp: 1, speed: 0
  }));
  game.update(0);
  assert.equal(game.getSaveData().statistics.totalKills, 1);
}

const tests = [
  ["initial page markup", testInitialPageMarkup],
  ["save defaults and round trip", testSaveDefaultsAndRoundTrip],
  ["version one save migrates points", testVersionOneSaveMigratesPoints],
  ["corrupted save falls back to defaults", testCorruptedSaveFallsBackToDefaults],
  ["invalid save shape falls back to defaults", testInvalidSaveShapeFallsBackToDefaults],
  ["Hub and Play", testHubAndPlay],
  ["meta views and input isolation", testMetaViewsAndInputIsolation],
  ["gameplay Hub return uses Abandon", testGameplayHubReturnUsesAbandon],
  ["terminal states return to Hub after Settlement", testTerminalStatesReturnToHubAfterSettlement],
  ["normal enemy kills persist", testNormalEnemyKillsPersist],
  ["wave checkpoint includes clear and performance score", testWaveCheckpointIncludesClearAndPerformanceScore],
  ["settlement end reason selection", testSettlementEndReasonSelection],
  ["early abandon and snapshot isolation", testEarlyAbandonAndSnapshotIsolation],
  ["settlement math is safe, monotonic, and deterministic", testSettlementMathIsSafeMonotonicAndDeterministic],
  ["reset clears settlement state", testResetClearsSettlementState],
  ["death settles current run and awards points once", testDeathSettlesCurrentRunAndAwardsPointsOnce],
  ["input reset", testInputReset],
  ["upgrade pause", testUpgradePause],
  ["boss bullet damage and formal completion", testBossBulletDamageAndFormalCompletion],
  ["boss contact cooldown", testBossContactCooldown],
  ["victory stops updates", testVictoryStopsUpdates],
  ["restart from Game Over and Victory", testRestartFromGameOverAndVictory]
];

for (const [name, test] of tests) {
  require("node:test")(name, test);
}

const test = require("node:test");
function launchCampaignChapter(game, first) {
  if (game.getCurrentView() === "hub") game.listeners["campaignButton:click"]();
  assert.equal(game.getCurrentView(), "campaign");
  assert.equal(game.openChapter(first), true);
  assert.equal(game.getCurrentView(), "preparation");
  game.listeners["deployButton:click"]();
  assert.equal(game.getCurrentView(), "game", game.elements.preparationFeedback?.textContent);
}

function clearCampaignStage(game, reward) {
  const number = game.getState().stageRuntime.definition.number;
  const waves = game.getState().stageRuntime.definition.waveCount;
  for (let wave = 0; wave < waves; wave++) {
    for (let i = 0; i < 12; i++) {
      if (game.getState().runPhase === "INTRODUCTION_PENDING") game.update(0);
      else if (game.getState().runPhase === "INTRODUCTION_ACTIVE") game.dismissEnemyIntroduction();
      else break;
    }
    assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
    assert.equal(game.getState().stageRuntime.waveIndex, wave);
    finishWave(game);
  }
  assert.equal(game.getState().runPhase, "INTERMISSION");
  game.updateArenaPresentation();
  assert.ok(game.elements.intermissionDetail.textContent);
  const incomingName = game.elements.intermissionTitle.textContent;
  game.update(game.encounters.CONFIG.intermission ?? 10);
  assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
  assert.equal(game.getState().bossRuntime.campaign.stage, number);
  assert.equal(incomingName, game.getState().bossRuntime.campaign.title.toUpperCase());
  if (number === 100) {
    const boss = game.getState().boss;
    for (const [fraction, phase] of [[1, "I"], [.65, "II"], [.32, "III"]]) {
      boss.hp = boss.maxHp * fraction;
      game.update(1/60);
      game.updateHud();
      assert.equal(game.elements.stageValue.textContent, "100 · ECLIPSE CROWN · " + phase);
    }
  }
  game.update(1/60);
  game.getState().boss.hp = 0;
  game.completeBossEncounter();
  assert.equal(game.getState().runPhase, "BOSS_CLEAR");
  assert.equal(game.getRunSettlementState().securedCheckpoint.progress.stage, number);
  game.update(0);
  game.update(game.encounters.CONFIG.stageClear);
  game.update(0);
  if (reward) {
    assert.equal(game.getCurrentView(), "stageReward");
    assert.equal(game.chooseStageReward("unlisted"), false);
    assert.equal(game.chooseStageReward(reward), true);
    assert.equal(game.chooseStageReward(reward), false);
    game.update(0);
    assert.equal(game.getCurrentView(), "game");
    assert.equal(game.getState().stageRuntime.definition.number, number + 1);
    assert.equal(game.getState().bossRuntime, null);
    assert.equal(game.enemies.length + game.hazards.length + game.bullets.length, 0);
  }
}

test("campaign traverses 100 stages through the real checkpoint, reward and settlement states with scripted clears", () => {
  let game = loadGame();
  assert.equal(game.openChapter(2), false);
  assert.equal(game.openChapter(6), false);
  for (let first = 1; first <= 96; first += 5) {
    launchCampaignChapter(game, first);
    const chapter = game.getActiveStages();
    const roster = new Set(chapter.flatMap(s => s.continuousEnemyTypes));
    assert.equal(chapter.length, 5);
    assert.ok(roster.size < Object.keys(game.encounters.ENEMIES).length);
    for (let offset = 0; offset < 5; offset++) {
      const n = first + offset;
      assert.equal(game.getRunSettlementState().progress.stage, n);
      for (const id of chapter[offset].continuousEnemyTypes) {
        assert.ok((game.encounters.ENEMIES[id].campaignStage || 1) <= n);
      }
      const max = game.player.maxHp;
      clearCampaignStage(game, ["repair", "salvo", "capacitor", "salvo"][offset]);
      if (!offset) assert.equal(game.player.maxHp, max + 1);
      if (offset === 2) assert.equal(game.pilot.shield, true);
      assert.equal(game.getCampaignProgress().cleared, n);
      assert.deepEqual(JSON.parse(game.storage.get("canva-war-campaign-v1")), { version: 1, cleared: n });
    }
    assert.equal(game.getCurrentView(), "results");
    assert.equal(game.getLastRunSummary().outcome, first === 96 ? "CAMPAIGN CLEAR" : "CHAPTER CLEAR");
    assert.equal(game.getLastSettlement().finalProgress.completedStages, 5);
    assert.equal(game.getLastSettlement().finalProgress.completedWaves, 13);
    assert.equal(game.getLastSettlement(), game.settleRun("victory"));
    game.update(15);
    assert.equal(game.getCurrentView(), "results");
    game.listeners["resultsReturnButton:click"]();
    assert.equal(game.getCurrentView(), "campaign");
    if (first === 46) game = loadGame(Object.fromEntries(game.storage));
  }
  assert.equal(game.openChapter(101), false);
  assert.deepEqual(JSON.parse(game.storage.get("canva-war-save")).progression.defeatedBosses,
    ["boss-1", "boss-2-relay-marshal"]);
  assert.deepEqual([...game.ownedWeaponIds()].sort(), ["comet-cannon", "flak", "helix", "needle", "prism", "starter", "twin"]);
  assert.equal(game.ownedEquipmentIds().length, 9);
  launchCampaignChapter(game, 1);
  clearCampaignStage(game, "repair");
  assert.equal(game.getCampaignProgress().cleared, 100);
});

test("campaign checkpoints unlock gear, preserve free shop choice and never restore a live Run", () => {
  const game = loadGame();
  assert.equal(game.ownedWeaponIds().includes("twin"), false);
  launchCampaignChapter(game, 1);
  clearCampaignStage(game, "salvo");
  assert.equal(game.ownedEquipmentIds().includes("impact-liner"), false);
  clearCampaignStage(game, "repair");
  clearCampaignStage(game, "repair");
  const restored = loadGame(Object.fromEntries(game.storage));
  assert.equal(restored.getCurrentView(), "hub");
  assert.equal(restored.getState().isGameStarted, false);
  assert.equal(restored.getCampaignProgress().cleared, 3);
  assert.equal(restored.ownedWeaponIds().includes("twin"), true);
  assert.equal(restored.hasFreeWeaponChoice(), true);
  assert.equal(restored.ownedEquipmentIds().includes("impact-liner"), true);
  assert.equal(restored.openChapter(6), false);
  for (let i = 0; i < 12 && game.getState().runPhase !== "WAVE_ACTIVE"; i++) {
    game.update(0);
    game.dismissEnemyIntroduction();
  }
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
  game.listeners["backToHubButton:click"]();
  game.listeners["confirmAbandonButton:click"]();
  assert.equal(game.getLastSettlement().finalProgress.stage, 3);
  assert.equal(game.getLastSettlement(), game.settleRun("abandon"));
  game.listeners["resultsReturnButton:click"]();
  launchCampaignChapter(game, 1);
  game.takeDamage(100, "normal");
  assert.equal(game.getLastRunSummary().endReason, "death");
  assert.equal(game.getLastSettlement(), game.settleRun("death"));
  assert.equal(game.getCampaignProgress().cleared, 3);
});

test("campaign pickups, deployment, pause and warp use real controls and expire at a boundary", () => {
  const game = loadGame();
  Object.keys(game.encounters.ENEMIES).forEach(id => game.enemyDiscovery.discover(id));
  launchCampaignChapter(game, 1);
  const runtime = game.getState().stageRuntime;
  assert.match(game.getBattlefieldRuntime().definition.obstacles[0].id, /^sector-broken-ring/);
  assert.equal(runtime.pads.length, 4);
  const kit = game.fieldKit;
  const drop = kind => kit.drops.push({ x: game.player.x + 20, y: game.player.y + 20, lifetime: 10, life: 10, kind });
  drop("turret");
  drop("haste");
  const rate = game.activeFireRate();
  game.update(0.01);
  assert.equal(game.activeFireRate(), rate * 1.25);
  assert.equal(kit.slot, "turret");
  game.listeners.keydown({ key: "Escape" });
  const paused = JSON.stringify(kit);
  game.listeners.keydown({ key: "r" });
  game.update(1);
  assert.equal(JSON.stringify(kit), paused);
  game.listeners.keydown({ key: "Escape" });
  game.listeners.keydown({ key: "r" });
  assert.equal(kit.slot, null);
  assert.equal(kit.devices.length, 1);
  assert.equal(game.deployKit(), false);
  const gates = runtime.pads.filter(pad => pad.kind === "gate");
  Object.assign(game.player, { x: gates[0].x - 20, y: gates[0].y - 20 });
  assert.equal(game.dash(), true);
  game.update(0.01);
  assert.equal(game.player.x, gates[1].x - 20);
  assert.equal(game.player.y, gates[1].y - 20);
  drop("mine");
  game.update(0.01);
  assert.equal(kit.slot, "mine");
  clearCampaignStage(game, "salvo");
  assert.equal(kit.slot, "mine");
  assert.equal(kit.devices.length + kit.drops.length + kit.hasteTime, 0);
  assert.notEqual(game.getState().stageRuntime.pads, runtime.pads);
  assert.equal(game.deployKit(), true);
  game.takeDamage(100, "normal");
  assert.equal(kit.devices.length, 0);
});

test("campaign upgrade input wins over a queued enemy introduction and releases it afterwards", () => {
  const game = loadGame();
  launchCampaignChapter(game, 1);
  assert.equal(game.getState().runPhase, "INTRODUCTION_PENDING");
  game.setUpgradeChoices(["heavy-shot"]);
  game.listeners.keydown({ key: "1", repeat: false });
  assert.equal(game.getState().isChoosingUpgrade, false);
  game.update(0);
  assert.equal(game.getState().runPhase, "INTRODUCTION_ACTIVE");
});

function finishWave(game) {
  game.handleLogicalWaveComplete({ projectedFill: 0.45 });
  return game.getState().runPhase;
}

test("five logical Waves use continuous transitions before the isolated Boss entry", () => {
  const game = loadGame(); startGame(game);
  let rewardCalls = 0;
  game.setReward(context => { assert.equal(context.completed, true); rewardCalls++; });
  for (let index = 0; index < 5; index++) {
    assert.equal(game.getState().stageRuntime.waveIndex, index);
    game.bullets.push(makeBullet()); finishWave(game);
    const snapshot = game.getRunSettlementState().securedCheckpoint;
    assert.equal(snapshot.progress.completedWaves, index + 1);
    if (index < 4) {
      assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
      assert.equal(game.getState().encounterController.phase, "WAVE_COMING");
      assert.equal(game.bullets.length, index + 1);
    } else {
      assert.equal(game.getState().runPhase, "INTERMISSION");
      assert.equal(game.bullets.length, 0);
      game.update(4);
      assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
      assert.equal(game.getState().hasBossSpawned, true);
    }
  }
  game.setState({ boss: makeBoss({ hp: 1 }) });
  game.bullets.push(makeBullet()); game.update(0);
  assert.equal(game.getState().runPhase, "STAGE_CLEAR");
  assert.equal(game.getState().bossRuntime.isComplete, true);
  assert.equal(game.getRunSettlementState().progress.completedBossEncounters, 1);
  assert.equal(game.getRunSettlementState().progress.completedStages, 1);
  const checkpoint = game.getRunSettlementState().securedCheckpoint;
  assert.deepEqual(Array.from(game.getSaveData().progression.defeatedBosses), ["boss-1"]);
  game.completeBossEncounter(); assert.equal(game.getRunSettlementState().securedCheckpoint, checkpoint);
  const before = JSON.stringify({ hp: game.player.hp, weapon: game.weapon, unlocks: game.getSaveData().unlocks });
  game.update(1.24); assert.equal(game.getState().runPhase, "STAGE_CLEAR");
  game.update(0.01); assert.equal(game.getState().runPhase, "STAGE_REWARD");
  game.update(0); assert.equal(rewardCalls, 1);
  assert.equal(game.getState().runPhase, "RUN_VICTORY");
  assert.equal(JSON.stringify({ hp: game.player.hp, weapon: game.weapon, unlocks: game.getSaveData().unlocks }), before);
  assert.equal(game.getLastSettlement().finalProgress.completedStages, 1);
  assert.equal(game.getRunSettlementState().securedCheckpoint, checkpoint);
});

test("Level 5 is only build progression and pauses all Wave timing", () => {
  const game = loadGame(); startGame(game);
  game.setState({ level: 4, xp: 5 }); game.updateLevel();
  assert.equal(game.getState().level, 5); assert.equal(game.getState().boss, null);
  game.update(10);
  assert.equal(game.getState().waveRuntime.elapsedTime, 0);
  assert.equal(game.getState().waveRuntime.groupDelayElapsed, 0);
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
});

test("contact removal tracks damage and living count without kill credit", () => {
  const game = loadGame(); startGame(game); game.spawnEnemy("normal");
  const enemy = game.enemies[0];
  enemy.x = game.player.x; enemy.y = game.player.y;
  const count = game.getState().waveRuntime.aliveEnemyCount;
  game.update(0);
  assert.equal(game.getState().waveRuntime.aliveEnemyCount, 0);
  assert.equal(game.getState().waveRuntime.damageTaken, 1);
  assert.equal(game.getState().score, 0); assert.equal(game.getState().xp, 0);
  assert.equal(game.getSaveData().statistics.totalKills, 0);
});

test("simultaneous lethal Boss contact and bullet gives Death priority and no persistence", () => {
  const game = loadGame(); startGame(game); game.startBossEncounter();
  game.player.x = 100; game.player.y = 100; game.player.hp = 1;
  game.setState({ boss: makeBoss({ hp: 1 }) }); game.bullets.push(makeBullet());
  game.update(0);
  assert.equal(game.getState().runPhase, "RUN_DEAD");
  assert.equal(game.getState().isVictory, false);
  assert.equal(game.getState().isBossDefeated, false);
  assert.equal(game.getSaveData().progression.defeatedBosses.length, 0);
  assert.equal(game.getRunSettlementState().progress.completedBossEncounters, 0);
  assert.equal(game.getRunSettlementState().securedCheckpoint, null);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.getState().bossRuntime, null);
  assert.equal(game.getLastRunSummary().endReason, "death");
});

test("Boss pause freezes timing and lethal HP alone never persists", () => {
  const game = loadGame(); startGame(game); game.startBossEncounter();
  game.setState({ isChoosingUpgrade: true }); game.update(5);
  assert.equal(game.getState().bossRuntime.elapsedTime, 0);
  assert.equal(game.getState().bossRuntime.phase, "CHASE");
  assert.equal(game.getState().bossRuntime.phaseElapsed, 0);
  game.setState({ isChoosingUpgrade: false, boss: makeBoss({ hp: 1 }) });
  game.bullets.push(makeBullet()); game.handleBulletBossCollisions();
  game.player.hp = 0; game.completeBossEncounter();
  assert.equal(game.getSaveData().progression.defeatedBosses.length, 0);
});

test("Wave awards and performance hooks run before the secured checkpoint", () => {
  const game = loadGame(); startGame(game);
  game.setAwards((type, runtime) => ({ type, clearScoreType: "waveClear", clearScore: 7,
    performanceBonuses: [{ type: "quickClear", score: 3, record: { elapsedTime: runtime.elapsedTime } }] }));
  finishWave(game);
  const snapshot = game.getRunSettlementState().securedCheckpoint;
  assert.equal(snapshot.score, 10); assert.equal(game.getState().score, 10);
  assert.equal(snapshot.scoreBreakdown.base.waveClear, 7);
  assert.equal(snapshot.scoreBreakdown.performance.quickClear, 3);
});

test("Abandon overlay pauses, cancels, and settles only the checkpoint", () => {
  const game = loadGame(); startGame(game);
  game.openAbandon(); game.update(100);
  assert.equal(game.getState().waveRuntime.elapsedTime, 0);
  pressPrimary(game); assert.equal(game.bullets.length, 0);
  releasePrimary(game);
  game.closeAbandon(); finishWave(game);
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 100);
  game.openAbandon(); game.update(100);
  assert.equal(game.getState().intermissionTimer, 0);
  game.abandonRun(); assert.equal(game.getState().isAbandoned, true);
  assert.equal(game.getLastSettlement().finalScore, 0);
  game.update(100); assert.equal(game.getState().intermissionTimer, 0);
  game.listeners["resultsReturnButton:click"]();
  game.startGameplay();
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
  assert.equal(game.getState().isAbandoned, false);
  game.openAbandon(); game.abandonRun(); assert.equal(game.getLastSettlement(), null);
});

test("canonical reset clears encounter timers/history and preserves persistent meta", () => {
  const game = loadGame(); startGame(game);
  game.getState().encounterController.waveProgressReadinessStableTime = 0.4;
  finishWave(game);
  game.startBossEncounter(); game.update(0.5);
  game.getSaveData().progression.points = 25;
  const saved = JSON.stringify(game.getSaveData());
  game.resetGame(); const state = game.getState();
  assert.equal(state.stageIndex, 0); assert.equal(state.stageRuntime.waveIndex, 0);
  assert.deepEqual(Array.from(state.stageRuntime.recentTemplates), []);
  assert.equal(state.waveRuntime.nextSpawnGroupIndex, 0);
  assert.equal(state.waveRuntime.groupDelayElapsed, 0);
  assert.equal(state.waveRuntime.activeThreat, 0); assert.equal(state.waveRuntime.damageTaken, 0);
  assert.equal(state.intermissionTimer, 0); assert.equal(state.stageClearTimer, 0);
  assert.equal(state.bossRuntime, null); assert.equal(state.boss, null);
  assert.equal(state.encounterController.waveProgressReadinessStableTime, 0);
  assert.equal(state.encounterController.waveProgressReadinessBlockedReason, "opening-ramp");
  assert.equal(JSON.stringify(game.getSaveData()), saved);
});

test("storage errors cannot stop combat or settlement", () => {
  const game = loadGame(); startGame(game);
  game.storage.set = () => { throw new Error("storage disabled"); };
  assert.doesNotThrow(() => game.saveGame());
  assert.doesNotThrow(() => game.settleRun("death"));
});
test("held movement continues across non-modal logical Wave transitions", () => {
  const game = loadGame(); startGame(game);
  game.listeners.keydown({ key: "d" }); assert.equal(game.keys.d, true);
  finishWave(game); assert.equal(game.keys.d, true);
  game.listeners.keydown({ key: "d", repeat: true }); assert.equal(game.keys.d, true);
  game.listeners.keyup({ key: "d" });
  assert.equal(game.keys.d, false);
  game.listeners.keydown({ key: "d", repeat: false });
  assert.equal(game.keys.d, true);
});

test("last kill disarms Progress and checkpoints before the Level Up pause", () => {
  const game = loadGame(); startGame(game);
  const runtime = game.getState().waveRuntime;
  game.getState().encounterController.phase = "NORMAL";
  game.getState().encounterController.waveProgressArmed = true;
  game.getState().encounterController.target = 1;
  game.enemies.push({ waveId: runtime.waveId, type: "normal", x: 100, y: 100, width: 20, height: 20,
    visualWidth: 20, visualHeight: 20, lifecycle: "ACTIVE", hp: 1, speed: 0 });
  game.bullets.push(makeBullet()); game.setState({ xp: 4 });
  game.update(0);
  assert.equal(game.getState().isChoosingUpgrade, true);
  assert.equal(runtime.aliveEnemyCount, 0);
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
  assert.equal(game.getRunSettlementState().securedCheckpoint.score, 1);
  assert.equal(game.getState().stageRuntime.waveIndex, 1);
  game.update(5); assert.equal(runtime.elapsedTime, 0);
  game.listeners.keydown({ key: "1" }); game.update(0);
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
  assert.equal(game.getRunSettlementState().securedCheckpoint.score, 1);
});

test("all invalid Points exponents retain the positive configured fallback", () => {
  const { settlement } = loadGame();
  const standard = settlement.calculatePoints(1234);
  for (const exponent of [0, -1, NaN, Infinity, undefined]) {
    const config = { points: { ...settlement.SETTLEMENT_CONFIG.points, exponent } };
    assert.equal(settlement.calculatePoints(1234, config), standard);
    assert.equal(settlement.calculatePoints(0, config), 0);
    assert.equal(settlement.calculatePoints(-1, config), 0);
  }
});

test("Death uses current state while Abandon uses the secured checkpoint during Coming and Settling", () => {
  for (const phase of ["WAVE_COMING", "SETTLING"]) {
    const death = loadGame(); startGame(death); finishWave(death);
    death.getState().encounterController.phase = phase;
    death.getState().encounterController.waveProgressReadinessStableTime = 0.4;
    const checkpointScore = death.getRunSettlementState().securedCheckpoint.score;
    death.settlement.awardScore(death.getRunSettlementState(), "enemyKill", 9);
    death.player.hp = 1;
    death.enemies.push(makeEnemy(death, "normal", { x: death.player.x, y: death.player.y,
      width: 20, height: 20, visualWidth: 20, visualHeight: 20, hp: 1, lifecycle: "ACTIVE", speed: 0 }));
    death.handlePlayerEnemyCollisions();
    assert.equal(death.getState().runPhase, "RUN_DEAD");
    assert.equal(death.getState().encounterController, null);
    assert.equal(death.getLastSettlement().finalScore, checkpointScore + 9, `death ${phase}`);

    const abandon = loadGame(); startGame(abandon); finishWave(abandon);
    abandon.getState().encounterController.phase = phase;
    const securedScore = abandon.getRunSettlementState().securedCheckpoint.score;
    abandon.settlement.awardScore(abandon.getRunSettlementState(), "enemyKill", 9);
    abandon.openAbandon(); abandon.abandonRun();
    assert.equal(abandon.getLastSettlement().finalScore, securedScore, `abandon ${phase}`);
  }
});

test("primary press fires immediately, hold follows cadence, and release stops", () => {
  const game = loadGame(); startGame(game);
  pressPrimary(game);
  assert.equal(game.bullets.length, 1);
  assert.equal(game.weaponRuntime.attackHeld, true);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 0.25);

  game.updateWeaponRuntime(0.249);
  assert.equal(game.bullets.length, 1);
  game.updateWeaponRuntime(0.001);
  assert.equal(game.bullets.length, 2);

  releasePrimary(game);
  game.updateWeaponRuntime(10);
  assert.equal(game.weaponRuntime.attackHeld, false);
  assert.equal(game.bullets.length, 2);
});

test("rapid presses cannot bypass cooldown and non-primary press is ignored", () => {
  const game = loadGame(); startGame(game);
  game.listeners["canvas:pointerdown"](primaryPointer(780, 300));
  game.listeners["canvas:mousedown"](primaryPointer(780, 300));
  assert.equal(game.bullets.length, 1);
  releasePrimary(game);
  for (let index = 0; index < 20; index++) {
    pressPrimary(game);
    releasePrimary(game);
  }
  assert.equal(game.bullets.length, 1);

  game.listeners["canvas:pointerdown"]({ ...primaryPointer(), button: 1 });
  assert.equal(game.bullets.length, 1);
  game.updateWeaponRuntime(0.25);
  pressPrimary(game);
  assert.equal(game.bullets.length, 2);
});

test("a large delta can emit at most one attack and never burst-catches up", () => {
  const game = loadGame(); startGame(game);
  pressPrimary(game);
  assert.equal(game.bullets.length, 1);
  game.updateWeaponRuntime(100);
  assert.equal(game.bullets.length, 2);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 0.25);
});

test("Level choice and Abandon freeze Weapon cooldown and clear held attack", () => {
  const levelGame = loadGame(); startGame(levelGame);
  pressPrimary(levelGame);
  const levelCooldown = levelGame.weaponRuntime.timeUntilNextShot;
  levelGame.setState({ xp: 5 });
  levelGame.updateLevel();
  assert.equal(levelGame.getState().isChoosingUpgrade, true);
  assert.equal(levelGame.weaponRuntime.attackHeld, false);
  levelGame.update(100);
  assert.equal(levelGame.weaponRuntime.timeUntilNextShot, levelCooldown);

  const abandonGame = loadGame(); startGame(abandonGame);
  pressPrimary(abandonGame);
  const abandonCooldown = abandonGame.weaponRuntime.timeUntilNextShot;
  abandonGame.openAbandon();
  assert.equal(abandonGame.weaponRuntime.attackHeld, false);
  abandonGame.update(100);
  assert.equal(abandonGame.weaponRuntime.timeUntilNextShot, abandonCooldown);
});

test("Wave Coming remains non-modal and combat firing stays active", () => {
  const game = loadGame(); startGame(game);
  game.keys.d = true;
  game.weaponRuntime.attackHeld = true;
  game.weaponRuntime.timeUntilNextShot = 0.25;
  finishWave(game);
  assert.equal(game.getState().encounterController.phase, "WAVE_COMING");
  assert.equal(game.keys.d, true);
  assert.equal(game.weaponRuntime.attackHeld, true);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 0.25);
  const playerX = game.player.x;
  game.update(0.1);
  assert.ok(game.player.x > playerX);
  assert.ok(game.weaponRuntime.timeUntilNextShot < 0.25);
  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game);
  assert.equal(game.bullets.length, 1);
  assert.equal(game.weaponRuntime.attackHeld, true);
});

test("blur and run-ending transitions clear held attack input", () => {
  const game = loadGame(); startGame(game);
  pressPrimary(game);
  game.listeners["global:blur"]();
  assert.equal(game.weaponRuntime.attackHeld, false);

  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game);
  game.player.hp = 1;
  game.enemies.push(makeEnemy(game, "normal", {
    x: game.player.x, y: game.player.y, width: 20, height: 20,
    hp: 1, maxHp: 1, speed: 0
  }));
  game.update(0);
  assert.equal(game.getState().runPhase, "RUN_DEAD");
  assert.equal(game.weaponRuntime.attackHeld, false);
});

test("one, two, and three projectiles use centered deterministic directions", () => {
  const game = loadGame(); startGame(game);

  function fireAngles() {
    game.bullets.length = 0;
    game.weaponRuntime.timeUntilNextShot = 0;
    pressPrimary(game, 780, 300);
    releasePrimary(game);
    return game.bullets.map(bullet =>
      Math.round(Math.atan2(bullet.directionY, bullet.directionX) * 180 / Math.PI));
  }

  assert.deepEqual(Array.from(fireAngles()), [0]);
  selectUpgrade(game, "split-shot");
  assert.deepEqual(Array.from(fireAngles()), [-6, 6]);
  selectUpgrade(game, "split-shot");
  assert.deepEqual(Array.from(fireAngles()), [-12, 0, 12]);
});

test("projectiles snapshot resolved stats and later upgrades cannot rewrite them", () => {
  const game = loadGame(); startGame(game);
  pressPrimary(game); releasePrimary(game);
  const originalProjectile = game.bullets[0];
  assert.deepEqual(
    { damage: originalProjectile.damage, size: originalProjectile.width, speed: originalProjectile.speed },
    { damage: 2, size: 10, speed: 480 }
  );

  selectUpgrade(game, "heavy-shot");
  assert.deepEqual(
    { damage: originalProjectile.damage, size: originalProjectile.width, speed: originalProjectile.speed },
    { damage: 2, size: 10, speed: 480 }
  );
  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game); releasePrimary(game);
  const upgradedProjectile = game.bullets.at(-1);
  assert.deepEqual(
    { damage: upgradedProjectile.damage, size: upgradedProjectile.width, speed: upgradedProjectile.speed },
    { damage: 3, size: 11, speed: 480 }
  );
});

test("fractional Split Shot damage is applied without rounding", () => {
  const game = loadGame(); startGame(game);
  selectUpgrade(game, "split-shot");
  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game); releasePrimary(game);
  game.bullets.splice(1);
  const bullet = game.bullets[0];
  const enemy = makeEnemy(game, "normal", {
    x: bullet.x, y: bullet.y, width: 20, height: 20,
    hp: 2, maxHp: 2, speed: 0
  });
  game.enemies.push(enemy);
  game.handleBulletEnemyCollisions();
  assert.equal(enemy.hp, 0.5);
  assert.equal(game.enemies.includes(enemy), true);
});

test("pierce zero stops at one target while pierce one hits two distinct targets", () => {
  const noPierce = loadGame(); startGame(noPierce);
  const noPierceTargets = [
    makeEnemy(noPierce, "normal", { x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0 }),
    makeEnemy(noPierce, "normal", { x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0 })
  ];
  noPierce.enemies.push(...noPierceTargets);
  noPierce.bullets.push(makeBullet({ pierceRemaining: 0 }));
  noPierce.handleBulletEnemyCollisions();
  assert.equal(noPierceTargets.reduce((sum, enemy) => sum + enemy.hp, 0), 9);
  assert.equal(noPierce.bullets.length, 0);

  const pierce = loadGame(); startGame(pierce);
  const pierceTargets = [
    makeEnemy(pierce, "normal", { x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0 }),
    makeEnemy(pierce, "normal", { x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0 })
  ];
  pierce.enemies.push(...pierceTargets);
  pierce.bullets.push(makeBullet({ pierceRemaining: 1 }));
  pierce.handleBulletEnemyCollisions();
  assert.deepEqual(pierceTargets.map(enemy => enemy.hp), [4, 4]);
  assert.equal(pierce.bullets.length, 0);
});

test("a piercing projectile cannot hit the same enemy twice across frames", () => {
  const game = loadGame(); startGame(game);
  const first = makeEnemy(game, "normal", {
    x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0
  });
  game.enemies.push(first);
  game.bullets.push(makeBullet({ pierceRemaining: 1 }));
  game.handleBulletEnemyCollisions();
  assert.equal(first.hp, 4);
  assert.equal(game.bullets.length, 1);
  game.handleBulletEnemyCollisions();
  assert.equal(first.hp, 4);

  const second = { ...first, hp: 5 };
  game.enemies.push(second);
  game.handleBulletEnemyCollisions();
  assert.equal(first.hp, 4);
  assert.equal(second.hp, 4);
  assert.equal(game.bullets.length, 0);
});

test("carried Wave enemies remain valid projectile targets while dead ghosts do not", () => {
  const game = loadGame(); startGame(game);
  const active = makeEnemy(game, "normal", {
    x: 100, y: 100, width: 20, height: 20, hp: 5, maxHp: 5, speed: 0
  });
  const stale = makeEnemy(game, "normal", {
    waveId: "stale-wave", x: 100, y: 100, width: 20, height: 20,
    hp: 5, maxHp: 5, speed: 0
  });
  const dead = makeEnemy(game, "normal", {
    x: 100, y: 100, width: 20, height: 20, hp: 0, maxHp: 5, speed: 0
  });
  game.enemies.push(active, stale, dead);
  game.bullets.push(makeBullet({ pierceRemaining: 0 }));

  game.handleBulletEnemyCollisions();

  assert.equal(active.hp, 5);
  assert.equal(stale.hp, 4);
  assert.equal(dead.hp, 0);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.getState().score, 0);
  assert.equal(game.getState().xp, 0);
  assert.equal(game.getSaveData().statistics.totalKills, 0);
});

test("a piercing projectile cannot repeatedly damage the Boss", () => {
  const game = loadGame(); startGame(game); game.startBossEncounter();
  const sameBoss = makeBoss({ hp: 5 });
  game.setState({ boss: sameBoss });
  game.bullets.push(makeBullet({ pierceRemaining: 1 }));
  game.handleBulletBossCollisions();
  assert.equal(sameBoss.hp, 4);
  assert.equal(game.bullets.length, 1);
  game.handleBulletBossCollisions();
  assert.equal(sameBoss.hp, 4);
  assert.equal(game.bullets.length, 1);
});

test("Rail Array keeps three independent projectiles in symmetric parallel 18px lanes", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["piercer", "starter"]);
  game.setBuildState({ sharedUpgrades: { "split-shot": 2 },
    weaponModsByWeaponId: { piercer: { "deep-bore": 2 } },
    weaponEvolutionByWeaponId: { piercer: "rail-array" } });
  const centerY = game.player.y + game.player.height / 2;
  game.setMouse(game.player.x + 400, centerY);
  assert.equal(game.fireWeaponAttack(), true);
  assert.equal(game.bullets.length, 3);
  assert.deepEqual(Array.from(game.bullets, bullet => bullet.pierceRemaining), [6, 6, 6]);
  assert.deepEqual(Array.from(game.bullets, bullet => bullet.damage), [1.3, 1.3, 1.3]);
  for (const bullet of game.bullets) {
    closeTo(bullet.directionX, 1);
    closeTo(bullet.directionY, 0);
  }
  const baselineY = centerY - game.bullets[0].height / 2;
  assert.deepEqual(Array.from(game.bullets, bullet => bullet.y - baselineY), [-18, 0, 18]);
  assert.equal(new Set(game.bullets.map(bullet => bullet.x)).size, 1);
  assert.notEqual(game.bullets[0].hitTargets, game.bullets[1].hitTargets);
  assert.notEqual(game.bullets[1].hitTargets, game.bullets[2].hitTargets);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 1 / game.weapon.fireRate);
});

test("Kinetic Cascade uses one projectile Set for exact capped traversal damage and duplicate rejection", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["piercer"]);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2, "split-shot": 2 },
    weaponModsByWeaponId: { piercer: { "deep-bore": 2 } },
    weaponEvolutionByWeaponId: { piercer: "rail-array" },
    discoveredCombos: ["kinetic-cascade"] });
  game.setMouse(game.player.x + 400, game.player.y + game.player.height / 2);
  game.fireWeaponAttack();
  game.bullets.splice(1);
  const bullet = game.bullets[0];
  const targets = Array.from({ length: 5 }, (_, index) => makeEnemy(game, "tank", {
    runtimeId: 8100 + index, x: bullet.x, y: bullet.y, width: 20, height: 20,
    hp: 100, maxHp: 100, speed: 0
  }));
  game.enemies.push(...targets);
  game.handleBulletEnemyCollisions();
  const damageByTraversalOrder = targets.slice().reverse().map(target => 100 - target.hp);
  [2.6, 3.12, 3.64, 4.16, 4.16].forEach((expected, index) =>
    closeTo(damageByTraversalOrder[index], expected));
  assert.equal(bullet.hitTargets.size, 5);
  assert.equal(bullet.pierceRemaining, 1);

  const hpAfterFirstTraversal = targets.map(target => target.hp);
  game.handleBulletEnemyCollisions();
  assert.deepEqual(targets.map(target => target.hp), hpAfterFirstTraversal);
  assert.equal(bullet.hitTargets.size, 5);
});

test("Kinetic Cascade sibling projectiles restart traversal at 1.00x", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["piercer"]);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2, "split-shot": 2 },
    weaponModsByWeaponId: { piercer: { "deep-bore": 2 } },
    weaponEvolutionByWeaponId: { piercer: "rail-array" },
    discoveredCombos: ["kinetic-cascade"] });
  game.setMouse(game.player.x + 400, game.player.y + game.player.height / 2);
  game.fireWeaponAttack();
  game.bullets.splice(2);
  const [projectileA, projectileB] = game.bullets;
  Object.assign(projectileA, { x: 100, y: 100 });
  Object.assign(projectileB, { x: 500, y: 500 });
  const firstPair = [0, 1].map(index => makeEnemy(game, "tank", {
    runtimeId: 8200 + index, x: 100, y: 100, width: 20, height: 20,
    hp: 100, maxHp: 100, speed: 0
  }));
  game.enemies.push(...firstPair);
  game.handleBulletEnemyCollisions();
  assert.equal(projectileA.hitTargets.size, 2);
  assert.equal(projectileB.hitTargets.size, 0);
  firstPair.forEach(target => { target.x = 700; target.y = 700; });

  Object.assign(projectileB, { x: 200, y: 200 });
  const siblingFirst = makeEnemy(game, "tank", {
    runtimeId: 8202, x: 200, y: 200, width: 20, height: 20,
    hp: 100, maxHp: 100, speed: 0
  });
  game.enemies.push(siblingFirst);
  game.handleBulletEnemyCollisions();
  closeTo(100 - siblingFirst.hp, 2.6);
  assert.equal(projectileA.hitTargets.size, 2);
  assert.equal(projectileB.hitTargets.size, 1);
});

test("Scatter Saturation Volley shares target ordinals by attack while preserving independent pellet hitTargets", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["scatter"]);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2, "split-shot": 2 },
    weaponModsByWeaponId: { scatter: { "wide-pattern": 2 } },
    weaponEvolutionByWeaponId: { scatter: "saturation-volley" } });
  game.setMouse(game.player.x + 400, game.player.y + game.player.height / 2);
  game.fireWeaponAttack();
  assert.equal(game.bullets.length, 7);
  assert.equal(game.weapon.spreadDegrees, 18);
  const [first, second, third, fourth, fifth] = game.bullets;
  game.bullets.splice(5);
  const targetOne = makeEnemy(game, "tank", { runtimeId: 9101, x: 500, y: 100, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0 });
  const targetTwo = makeEnemy(game, "tank", { runtimeId: 9102, x: 400, y: 100, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0 });
  const targetThree = makeEnemy(game, "tank", { runtimeId: 9103, x: 300, y: 100, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0 });
  const targetFour = makeEnemy(game, "tank", { runtimeId: 9104, x: 200, y: 100, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0 });
  Object.assign(first, { x: targetFour.x, y: targetFour.y });
  Object.assign(second, { x: targetFour.x, y: targetFour.y });
  Object.assign(third, { x: targetThree.x, y: targetThree.y });
  Object.assign(fourth, { x: targetTwo.x, y: targetTwo.y });
  Object.assign(fifth, { x: targetOne.x, y: targetOne.y });
  game.enemies.push(targetOne, targetTwo, targetThree, targetFour);
  game.handleBulletEnemyCollisions();
  [2.6, 2.86, 3.12].forEach((expected, index) => closeTo(100 - [targetOne, targetTwo, targetThree][index].hp, expected));
  closeTo(100 - targetFour.hp, 6.76);
  assert.notEqual(first.hitTargets, second.hitTargets);
  assert.equal(first.hitTargets.has(targetFour), true);
  assert.equal(second.hitTargets.has(targetFour), true);
  assert.equal(first.scatterAttackContext.targetOrdinals.size, 4);
  assert.equal(first.scatterAttackContext.targetOrdinals.get(targetFour), 4);

  game.weaponRuntime.timeUntilNextShot = 0;
  game.fireWeaponAttack();
  const nextContext = game.bullets[0].scatterAttackContext;
  assert.notEqual(nextContext, first.scatterAttackContext);
  assert.equal(nextContext.targetOrdinals.size, 0);
});

test("Crossfire arms from an ordinary four-target Scatter attack, consumes once, and cannot self-arm", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["scatter", "piercer"]);
  game.setBuildState({ sharedUpgrades: { "rapid-fire": 2, "split-shot": 2 },
    weaponModsByWeaponId: { scatter: { "wide-pattern": 2 } },
    weaponEvolutionByWeaponId: { scatter: "saturation-volley" }, discoveredCombos: ["crossfire"] });
  game.setMouse(game.player.x + 400, game.player.y + game.player.height / 2);
  game.fireWeaponAttack();
  const ordinary = game.bullets.slice(0, 4);
  game.bullets.splice(4);
  const targets = ordinary.map((bullet, index) => makeEnemy(game, "tank", {
    runtimeId: 9200 + index, x: 100 + index * 80, y: 100, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0
  }));
  ordinary.forEach((bullet, index) => Object.assign(bullet, { x: targets[index].x, y: targets[index].y }));
  game.enemies.push(...targets);
  game.activateWeaponSlot(1);
  game.handleBulletEnemyCollisions();
  game.activateWeaponSlot(0);
  game.weaponRuntime.timeUntilNextShot = 0;
  game.fireWeaponAttack();
  assert.equal(game.bullets.length, 14);
  assert.equal(new Set(game.bullets.map(bullet => bullet.attackId)).size, 1);
  assert.equal(game.bullets.slice(0, 7).every(bullet => bullet.scatterFan === "normal"), true);
  assert.equal(game.bullets.slice(7).every(bullet => bullet.scatterFan === "interleaved"), true);
  const normalAngle = Math.atan2(game.bullets[3].directionY, game.bullets[3].directionX);
  const interleavedAngle = Math.atan2(game.bullets[10].directionY, game.bullets[10].directionX);
  closeTo((interleavedAngle - normalAngle) * 180 / Math.PI, 9);

  const crossfireProjectiles = game.bullets.slice(0, 4);
  game.bullets.splice(4);
  const crossfireTargets = crossfireProjectiles.map((bullet, index) => makeEnemy(game, "tank", {
    runtimeId: 9300 + index, x: 100 + index * 80, y: 300, width: 20, height: 20, hp: 100, maxHp: 100, speed: 0
  }));
  crossfireProjectiles.forEach((bullet, index) => Object.assign(bullet, { x: crossfireTargets[index].x, y: crossfireTargets[index].y }));
  game.enemies.push(...crossfireTargets);
  game.handleBulletEnemyCollisions();
  game.weaponRuntime.timeUntilNextShot = 0;
  game.fireWeaponAttack();
  assert.equal(game.bullets.length, 7);
});

test("Upgrade cards show three numbered choices and card clicks select without firing", () => {
  const game = loadGame(); startGame(game);
  game.setUpgradeChoices(["rapid-fire", "heavy-shot", "split-shot"]);
  const cards = game.elements.upgradeChoices.children;
  assert.equal(game.elements.upgradeOverlay.hidden, false);
  assert.equal(cards.length, 3);
  assert.match(cards[0].textContent, /1 · RAPID FIRE/);
  assert.match(cards[0].textContent, /\+20% Attack Rate/);
  assert.match(cards[0].textContent, /0 \/ 4/);
  assert.match(cards[1].getAttribute("aria-label"), /^2\. Heavy Shot\./);
  assert.equal(game.bullets.length, 0);
  cards[1].click();
  assert.equal(game.buildState.sharedUpgrades["heavy-shot"], 1);
  assert.equal(game.getState().isChoosingUpgrade, false);
  assert.equal(game.elements.upgradeOverlay.hidden, true);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.weaponRuntime.attackHeld, false);
});

test("rank-aware Reward cards show only the next Cluster Shell effect and preserve Wide Arc copy", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["launcher"]);
  game.setUpgradeChoices(["cluster-shell"]);
  let card = game.elements.upgradeChoices.children[0];
  assert.match(card.textContent, /1 · LAUNCHER — CLUSTER SHELL/);
  assert.equal(card.children[1].textContent, "Creates 2 cluster explosions");
  assert.equal(card.children[2].textContent, "WEAPON-MOD · 0 / 2");
  assert.doesNotMatch(card.textContent, /3 cluster explosions/);
  assert.doesNotMatch(card.getAttribute("aria-label"), /3 cluster explosions/);
  card.click();
  assert.equal(game.buildState.weaponModsByWeaponId.launcher["cluster-shell"], 1);

  game.setUpgradeChoices(["cluster-shell"]);
  card = game.elements.upgradeChoices.children[0];
  assert.equal(card.children[1].textContent, "Increases to 3 cluster explosions");
  assert.equal(card.children[2].textContent, "WEAPON-MOD · 1 / 2");
  assert.doesNotMatch(card.children[1].textContent, /2 cluster explosions/);
  assert.doesNotMatch(card.getAttribute("aria-label"), /2 cluster explosions/);
  card.click();
  assert.equal(game.buildState.weaponModsByWeaponId.launcher["cluster-shell"], 2);

  game.configureWeaponLoadout(["arc-blade"]);
  game.setBuildState({});
  game.setUpgradeChoices(["wide-arc"]);
  assert.equal(game.elements.upgradeChoices.children[0].children[1].textContent,
    "+10° sweep half-angle");

  game.configureWeaponLoadout(["burst"]);
  game.setBuildState({});
  game.setUpgradeChoices(["tight-cadence"]);
  card = game.elements.upgradeChoices.children[0];
  assert.equal(card.children[1].textContent, "Internal spacing 0.110s → 0.085s");
  assert.doesNotMatch(card.textContent, /0\.060s/);
  card.click();
  game.setUpgradeChoices(["tight-cadence"]);
  card = game.elements.upgradeChoices.children[0];
  assert.equal(card.children[1].textContent, "Internal spacing 0.085s → 0.060s");
  assert.doesNotMatch(card.children[1].textContent, /0\.110s/);
});

test("Deep Bore Reward cards show only the immediate 4 to 5 then 5 to 6 transition", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["piercer"]);
  game.setUpgradeChoices(["deep-bore"]);
  let card = game.elements.upgradeChoices.children[0];
  assert.equal(card.children[1].textContent, "Pierce 4 → 5");
  assert.equal(card.children[2].textContent, "WEAPON-MOD · 0 / 2");
  assert.doesNotMatch(card.textContent, /5 → 6/);
  card.click();

  game.setUpgradeChoices(["deep-bore"]);
  card = game.elements.upgradeChoices.children[0];
  assert.equal(card.children[1].textContent, "Pierce 5 → 6");
  assert.equal(card.children[2].textContent, "WEAPON-MOD · 1 / 2");
  assert.doesNotMatch(card.textContent, /4 → 5/);
});

test("keyboard 1, 2, and 3 select the matching displayed Upgrade", () => {
  const ids = ["rapid-fire", "heavy-shot", "split-shot"];
  ids.forEach((expectedId, index) => {
    const game = loadGame(); startGame(game);
    game.setUpgradeChoices(ids);
    game.listeners.keydown({ key: String(index + 1), repeat: false });
    assert.equal(game.buildState.sharedUpgrades[expectedId], 1);
    for (const otherId of ids.filter(id => id !== expectedId)) {
      assert.equal(game.buildState.sharedUpgrades[otherId], 0);
    }
  });
});

test("multi-level XP processes one mandatory choice at a time", () => {
  const game = loadGame(); startGame(game);
  game.setState({ xp: 13 });
  game.updateLevel();
  assert.equal(game.getState().level, 2);
  assert.equal(game.getState().xp, 8);
  assert.equal(game.getState().isChoosingUpgrade, true);

  game.chooseUpgrade("1");
  assert.equal(game.getState().level, 3);
  assert.equal(game.getState().xp, 0);
  assert.equal(game.getState().isChoosingUpgrade, true);
  assert.equal(game.currentUpgradeChoices.length, 3);

  game.chooseUpgrade("1");
  assert.equal(game.getState().isChoosingUpgrade, false);
  assert.equal(game.getState().level, 3);
});

test("Escape cannot dismiss a Level choice and exhausted Builds resume safely", () => {
  const game = loadGame(); startGame(game);
  game.setUpgradeChoices(["rapid-fire", "heavy-shot", "split-shot"]);
  game.listeners.keydown({ key: "Escape", repeat: false });
  assert.equal(game.getState().isChoosingUpgrade, true);
  assert.equal(game.elements.upgradeOverlay.hidden, false);

  game.setState({ isChoosingUpgrade: false, xp: 5 });
  game.setBuildState({
    "rapid-fire": 4,
    "heavy-shot": 4,
    "split-shot": 2,
    vitality: 3,
    "swift-feet": 4
  });
  game.updateLevel();
  assert.equal(game.getState().level, 2);
  assert.equal(game.getState().isChoosingUpgrade, false);
  assert.equal(game.currentUpgradeChoices.length, 0);
  assert.equal(game.elements.slotAValue.textContent, "Starter");
});

test("Loadout rail stays compact while Build Detail owns resolved combat information", () => {
  const game = loadGame(); startGame(game);
  assert.equal(game.elements.slotAValue.textContent, "Starter");
  assert.equal(game.elements.slotBValue.textContent, "—");
  assert.equal(game.elements.slotARow.classList.contains("active"), true);
  assert.equal(game.elements.slotBRow.classList.contains("active"), false);
  assert.equal(game.elements.deployablesSection.hidden, true);

  game.player.hp = 3;
  selectUpgrade(game, "heavy-shot");
  selectUpgrade(game, "vitality");
  selectUpgrade(game, "swift-feet");
  assert.equal(game.player.hp, 4);
  assert.equal(game.elements.slotAValue.textContent, "Starter");
  game.openBuildDetail();
  assert.match(game.elements.buildDetailContent.textContent, /Heavy Shot/);
  assert.match(game.elements.buildDetailContent.textContent, /Vitality/);
  assert.match(game.elements.buildDetailContent.textContent, /Swift Feet/);
  assert.match(game.elements.buildDetailPreview.textContent, /3 Player Damage.*259 Move Speed.*6 Max HP/);
});

test("Equipment feedback is player-local, bounded, and Build Detail shows concise runtime state", () => {
  const game = loadGame(); startGame(game);
  game.setEquipment({ armor: "counter-plate" });
  game.takeDamage(1, "normal");
  assert.deepEqual({ text: game.equipmentFeedback.text, kind: game.equipmentFeedback.kind },
    { text: "COUNTER READY", kind: "counter" });
  assert.equal(game.equipmentRuntime.counter.ready, true);

  game.setEquipment({ boots: "kinetic-boots" });
  game.equipmentRuntime.kinetic.charge = 419;
  game.keys.d = true; game.update(0.05); game.keys.d = false;
  assert.equal(game.equipmentFeedback.text, "KINETIC READY");
  assert.equal(game.equipmentRuntime.kinetic.ready, true);
  game.renderBuildDetail();
  assert.match(game.elements.buildDetailContent.textContent, /EQUIPMENT.*Kinetic Boots.*BOOTS · READY/s);

  const railMarkup = indexSource.match(/<aside class="build-panel loadout-panel"[\s\S]*?<\/aside>/)?.[0] || "";
  assert.doesNotMatch(railMarkup, />EQUIPMENT</);
  assert.match(gameSource, /function drawEquipmentFeedback\(\)/);
  assert.match(gameSource, /COUNTER READY|PHASE READY|KINETIC READY|RELAY READY/);

  game.setEquipment({ boots: "phase-boots" });
  game.equipmentRuntime.phase.ready = true;
  const obstacle = game.getBattlefieldRuntime().definition.obstacles[0];
  game.player.x = obstacle.x - game.player.width - 1;
  game.player.y = obstacle.y + Math.max(0, (obstacle.height - game.player.height) / 2);
  game.movePlayerAxis(12, "x");
  assert.equal(game.equipmentRuntime.phase.ready, true);
  assert.equal(game.equipmentRuntime.phase.active, 0);
  assert.equal(game.player.x + game.player.width <= obstacle.x, true);
});

test("restart clears the Run Build and restores its panel", () => {
  const game = loadGame(); startGame(game);
  selectUpgrade(game, "rapid-fire");
  selectUpgrade(game, "split-shot");
  assert.equal(game.weapon.projectileCount, 2);
  game.setState({ isGameOver: true });
  game.listeners.keydown({ key: "r", repeat: false });
  assertResetState(game);
  assert.equal(game.elements.slotAValue.textContent, "Starter");
  assert.equal(game.elements.slotBValue.textContent, "—");
  game.openBuildDetail();
  assert.doesNotMatch(game.elements.buildDetailContent.textContent, /Rapid Fire|Split Shot/);
});

test("one shared Upgrade state follows both equipped Weapons without duplication", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["starter", "piercer"]);
  game.setBuildState({ sharedUpgrades: { "rapid-fire": 1 } });
  assert.equal(game.weapon.fireRate, 4.8);
  assert.equal(game.buildState.sharedUpgrades["rapid-fire"], 1);
  game.activateWeaponSlot(1);
  assert.equal(game.weapon.fireRate, 2.16);
  assert.equal(game.buildState.sharedUpgrades["rapid-fire"], 1);
  assert.equal(Object.hasOwn(game.weaponSlots[0], "buildState"), false);
  assert.equal(Object.hasOwn(game.weaponSlots[1], "buildState"), false);
});

test("production projectiles take base damage from Player Damage, not legacy Weapon damage", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["piercer"]);
  game.setBuildState({});
  game.weaponRuntime.timeUntilNextShot = 0;
  game.setMouse(game.player.x + 300, game.player.y);
  game.fireWeaponAttack();
  assert.equal(game.weapon.playerDamage, 2);
  assert.equal(game.bullets[0].damage, 2);
});

test("Build Detail pauses simulation and reveals COMBOS only after discovery", () => {
  const game = loadGame(); startGame(game);
  game.keys.d = true;
  const beforeX = game.player.x;
  assert.equal(game.openBuildDetail(), true);
  assert.equal(game.getState().isBuildDetailOpen, true);
  game.update(1);
  assert.equal(game.player.x, beforeX);
  const undiscoveredCombos = game.elements.buildDetailContent.children.find(section => section.dataset.section === "combos");
  assert.ok(undiscoveredCombos);
  assert.match(undiscoveredCombos.textContent, /No Combos discovered/);
  assert.doesNotMatch(undiscoveredCombos.textContent, /Blade Dance/);
  game.closeBuildDetail();
  game.configureWeaponLoadout(["arc-blade"]);
  game.setBuildState({ sharedUpgrades: { "rapid-fire": 2 },
    weaponModsByWeaponId: { "arc-blade": { "wide-arc": 2 } },
    weaponEvolutionByWeaponId: { "arc-blade": "cyclone-blade" },
    passives: { "swift-feet": 2 }, discoveredCombos: ["blade-dance"] });
  game.openBuildDetail();
  const combos = game.elements.buildDetailContent.children.find(section => section.dataset.section === "combos");
  assert.ok(combos);
  assert.match(combos.textContent, /Blade Dance/);
  combos.children[1].children[0].children[0].dispatch("pointerenter");
  assert.match(game.elements.buildDetailPreview.textContent, /every 2nd/i);
  assert.match(game.elements.buildDetailPreview.textContent, /Cyclone Blade.*Swift Feet Rank 2/);
});

test("combat HUD clamps HP, XP, Wave Coming, Wave Progress, and Boss HP presentation", () => {
  const game = loadGame(); startGame(game);
  game.player.hp = 2.5;
  game.setState({ level: 3, xp: 4, xpToNextLevel: 10 });
  const controller = game.getState().encounterController;
  Object.assign(controller, { phase: "NORMAL", waveProgressArmed: true, progress: 4, target: 10 });
  game.updateHud();
  assert.equal(game.elements.hpValue.textContent, "2.5 / 5");
  assert.equal(game.elements.hpBarFill.style.width, "50%");
  assert.equal(game.elements.xpBarFill.style.width, "40%");
  assert.match(game.elements.stageValue.textContent, /STAGE 1 · WAVE 1 \/ 5/);
  assert.equal(game.elements.waveValue.textContent, "4 / 10");
  assert.equal(game.elements.encounterBarFill.style.width, "40%");

  Object.assign(controller, { phase: "WAVE_COMING", waveProgressArmed: false,
    comingCommittedArea: 25, comingBudgetArea: 100 });
  game.updateHud();
  assert.match(game.elements.stageValue.textContent, /WAVE 1 INCOMING/);
  assert.equal(game.elements.encounterBarFill.style.width, "25%");
  assert.doesNotMatch(game.elements.stageValue.textContent + game.elements.waveValue.textContent, /SETTLING|ARMED|N_ref/);

  game.setState({ xp: Number.POSITIVE_INFINITY, xpToNextLevel: Number.NaN });
  Object.assign(controller, { phase: "SETTLING", comingCommittedArea: 0, comingBudgetArea: 0 });
  game.updateHud();
  assert.equal(game.elements.xpBarFill.style.width, "0%");
  assert.equal(game.elements.xpBar.getAttribute("aria-valuemax"), "0");
  assert.equal(game.elements.xpBar.getAttribute("aria-valuenow"), "0");
  assert.equal(game.elements.encounterBarFill.style.width, "0%");
  assert.equal(game.elements.waveValue.textContent, "PREPARING");

  game.setState({ runPhase: "BOSS_ACTIVE", boss: makeBoss({ hp: 35, maxHp: 100 }) });
  game.updateHud();
  assert.equal(game.elements.stageValue.textContent, "BOSS");
  assert.equal(game.elements.encounterBarFill.style.width, "35%");
  assert.equal(game.elements.encounterBar.classList.contains("is-boss"), true);
});

test("ESC Pause freezes simulation, owns audio controls, and routes Back to Hub through Abandon", () => {
  const game = loadGame(); startGame(game);
  const beforeX = game.player.x;
  game.keys.d = true;
  game.listeners.keydown({ key: "Escape", repeat: false, preventDefault() {} });
  assert.equal(game.getState().isPauseOpen, true);
  assert.equal(game.elements.pauseOverlay.hidden, false);
  assert.deepEqual({ ...game.keys }, { w: false, a: false, s: false, d: false });
  game.update(1);
  assert.equal(game.player.x, beforeX);

  game.elements.masterVolume.value = "0.35";
  game.listeners["masterVolume:input"]();
  assert.equal(game.audioManager.getSettings().masterVolume, 0.35);
  game.listeners["audioMuteButton:click"]();
  assert.equal(game.audioManager.getSettings().masterMuted, true);

  game.listeners["backToHubButton:click"]();
  assert.equal(game.getState().isPauseOpen, false);
  assert.equal(game.getState().isAbandonConfirmOpen, true);
  assert.equal(game.getCurrentView(), "game");
});

test("Victory settles once before a bounded delta-time presentation and returns to Hub automatically", () => {
  const game = loadGame(); startGame(game);
  game.settlement.awardScore(game.getRunSettlementState(), game.settlement.SCORE_TYPES.ENEMY_KILL, 1000);
  game.setState({ score: 1000, runPhase: "STAGE_REWARD" });
  game.update(0);
  assert.equal(game.getState().isVictory, true);
  const settlement = game.getLastSettlement();
  const points = game.getSaveData().progression.points;
  const totalRuns = game.getSaveData().statistics.totalRuns;
  assert.ok(settlement);
  assert.equal(points, settlement.points);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.elements.stageRewardPreviewView.hidden, true);
  assert.equal(game.elements.resultsScore.textContent, "1,000");
  assert.equal(game.elements.resultsPoints.textContent, `+${settlement.points}`);

  game.update(5.99);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.getLastSettlement(), settlement);
  game.update(0.01);
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.getSaveData().progression.points, points);
  assert.equal(game.getSaveData().statistics.totalRuns, totalRuns);
  assert.equal(game.settleRun(game.settlement.RUN_END_REASONS.VICTORY), settlement);
  assert.equal(game.getSaveData().progression.points, points);
});

test("Victory CONTINUE and Hub replay read one immutable settled result without World or Save writes", () => {
  const game = loadGame(); startGame(game);
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 1200);
  game.configureWeaponLoadout(["starter", "scatter"]);
  game.setBuildState({ discoveredCombos: ["crossfire"] });
  game.setState({ runPhase: "STAGE_REWARD" }); game.update(0);
  const summary = game.getLastRunSummary();
  const saved = game.storage.get("canva-war-save");
  const points = game.getSaveData().progression.points;
  assert.equal(summary.score, game.getLastSettlement().finalScore);
  assert.equal(summary.pointsEarned, game.getLastSettlement().points);
  assert.equal(summary.totalPoints, points);
  assert.equal(summary.weaponB, "Scatter");
  assert.deepEqual(Array.from(summary.combos), ["Crossfire"]);
  assert.equal(game.getBattlefieldRuntime(), null);
  assert.equal(game.getState().encounterController, null);
  assert.equal(game.elements.resultsReturnButton.textContent, "CONTINUE");
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.elements.lastRunCard.hidden, false);
  assert.equal(game.elements.lastRunScore.textContent, "1,200 SCORE");
  assert.equal(game.elements.lastRunPoints.textContent, `+${summary.pointsEarned} POINTS`);
  game.listeners["viewSummaryButton:click"]();
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.elements.resultsReturnButton.textContent, "BACK TO HUB");
  game.update(100);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.getLastRunSummary(), summary);
  assert.equal(game.getBattlefieldRuntime(), null);
  assert.equal(game.storage.get("canva-war-save"), saved);
  assert.equal(game.getSaveData().progression.points, points);
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  const reloaded = loadGame({ "canva-war-save": saved });
  assert.equal(reloaded.getLastRunSummary(), null);
  assert.equal(reloaded.elements.lastRunCard.hidden, true);
  assert.equal(JSON.parse(saved).lastRunSummary, undefined);
});

test("Death Results use current-run settlement, wait for return, and retain no combat state", () => {
  const game = loadGame(); startGame(game);
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 1500);
  game.takeDamage(game.player.hp, "normal");
  const summary = game.getLastRunSummary();
  assert.equal(game.getCurrentView(), "results");
  assert.equal(summary.endReason, "death");
  assert.equal(summary.bestChain, 0);
  assert.equal(summary.score, 1500);
  assert.equal(summary.pointsEarned, game.getLastSettlement().points);
  assert.equal(game.elements.resultsReturnButton.textContent, "RETURN TO HUB");
  assert.match(game.elements.resultsProgress.textContent, /^REACHED STAGE 1/);
  game.update(100);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.getBattlefieldRuntime(), null);
  assert.equal(game.getState().bossRuntime, null);
  assert.equal(game.enemies.length + game.bullets.length + game.hazards.length, 0);
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
});

test("Abandon Results show only secured Score and progress, including the no-checkpoint zero", () => {
  const secured = loadGame(); startGame(secured);
  secured.settlement.awardScore(secured.getRunSettlementState(), "enemyKill", 900);
  finishWave(secured);
  const checkpoint = secured.getRunSettlementState().securedCheckpoint;
  secured.settlement.awardScore(secured.getRunSettlementState(), "enemyKill", 10000);
  secured.openAbandon(); secured.abandonRun();
  assert.equal(secured.getCurrentView(), "results");
  assert.equal(secured.getLastRunSummary().score, checkpoint.score);
  assert.equal(secured.getLastRunSummary().pointsEarned, secured.getLastSettlement().points);
  assert.equal(secured.elements.resultsScore.textContent, "900");
  assert.match(secured.elements.resultsProgress.textContent, /REWARDS SECURED THROUGH STAGE 1 · WAVE 1 CLEARED/);
  checkpoint.score = 99999;
  assert.equal(secured.getLastRunSummary().score, 900);
  secured.update(100);
  assert.equal(secured.getCurrentView(), "results");

  const early = loadGame(); startGame(early);
  early.settlement.awardScore(early.getRunSettlementState(), "enemyKill", 1000);
  const beforePoints = early.getSaveData().progression.points;
  early.openAbandon(); early.abandonRun();
  assert.equal(early.getLastSettlement(), null);
  assert.equal(early.getLastRunSummary().score, 0);
  assert.equal(early.getLastRunSummary().pointsEarned, 0);
  assert.equal(early.getSaveData().progression.points, beforePoints);
  assert.equal(early.elements.resultsProgress.textContent, "NO SECURED CHECKPOINT");
  assert.equal(early.elements.resultsScore.textContent, "0");
  assert.equal(early.elements.resultsPoints.textContent, "+0");
  early.listeners["resultsReturnButton:click"]();
  early.startGameplay(); early.takeDamage(early.player.hp, "normal");
  assert.equal(early.getLastRunSummary().endReason, "death");
  early.listeners["resultsReturnButton:click"]();
  assert.equal(early.elements.lastRunOutcome.textContent, "DEFEAT");
});

test("Cyclone full sweep damages each target once and Blade Dance changes cadence", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["arc-blade"]);
  game.setBuildState({ sharedUpgrades: { "rapid-fire": 2 },
    weaponModsByWeaponId: { "arc-blade": { "wide-arc": 2 } },
    weaponEvolutionByWeaponId: { "arc-blade": "cyclone-blade" } });
  const behind = makeEnemy(game, "tank", { x: game.player.x - 70, y: game.player.y,
    width: 20, height: 20, hp: 20, maxHp: 20, speed: 0 });
  game.enemies.push(behind);
  game.setMouse(game.player.x + 300, game.player.y);
  for (let attack = 0; attack < 3; attack++) {
    game.weaponRuntime.timeUntilNextShot = 0;
    game.fireWeaponAttack();
  }
  assert.equal(behind.hp, 18);
  assert.equal(game.weaponEffects.at(-1).fullSweep, true);

  game.setBuildState({ ...game.buildState, passives: { "swift-feet": 2 }, discoveredCombos: ["blade-dance"] });
  game.weaponRuntime.arcAttackCount = 0;
  behind.hp = 20;
  for (let attack = 0; attack < 2; attack++) {
    game.weaponRuntime.timeUntilNextShot = 0;
    game.fireWeaponAttack();
  }
  assert.equal(behind.hp, 18);
  assert.equal(game.weaponEffects.at(-1).fullSweep, true);
});

test("Normal, Fast, and Tank enemies advance toward the Player at their own speed", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const normal = makeEnemy(game, "normal", { x: 40, y: 40 });
  const fast = makeEnemy(game, "fast", { x: 40, y: 280 });
  const tank = makeEnemy(game, "tank", { x: 700, y: 500 });
  game.enemies.push(normal, fast, tank);
  const beforeDistances = game.enemies.map(enemy => distanceToPlayer(game, enemy));
  const beforePositions = game.enemies.map(enemy => ({ x: enemy.x, y: enemy.y }));

  game.updateEnemies(0.05);

  game.enemies.forEach((enemy, index) => {
    assert.ok(distanceToPlayer(game, enemy) < beforeDistances[index]);
    closeTo(
      Math.hypot(enemy.x - beforePositions[index].x, enemy.y - beforePositions[index].y),
      enemy.speed * 0.05
    );
  });
});

test("only contact policy uses generic body damage; strike and charge require committed states", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  game.player.x = 100; game.player.y = 100;
  const makeOverlap = type => makeEnemy(game, type, { x: 100, y: 100,
    ...game.encounters.ENEMIES[type].stats, lifecycle: "ACTIVE",
    behaviorRuntime: game.enemyBehaviors.createRuntime(game.encounters.ENEMIES[type]) });
  const passiveTypes = ["fast", "tank", "denier", "support", "gunner", "artillery", "trapper", "tether"];
  game.enemies.push(...passiveTypes.map(makeOverlap));
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 5);
  assert.equal(game.enemies.length, passiveTypes.length);
  assert.equal(game.enemies.some(enemy => rectanglesOverlap(game.player, enemy)), false,
    "compressed non-contact enemies must be physically separated without gaining body damage");

  const fast = game.enemies.find(enemy => enemy.type === "fast");
  game.player.x = fast.x = 100; game.player.y = fast.y = 100;
  fast.behaviorRuntime.behaviorState = game.enemyBehaviors.STATES.STRIKE;
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 4);
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 4);

  game.advancePilot(1);
  const interceptor = makeOverlap("interceptor");
  game.player.x = interceptor.x = 100; game.player.y = interceptor.y = 100;
  interceptor.behaviorRuntime.behaviorState = game.enemyBehaviors.STATES.CHARGE;
  game.enemies.push(interceptor);
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 3);

  game.advancePilot(1);
  const normal = makeOverlap("normal");
  game.player.x = normal.x = 100; game.player.y = normal.y = 100;
  game.enemies.push(normal);
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 2);
  assert.equal(game.enemies.includes(normal), false);
});

test("pilot dash respects cover and pause, freezes cooldown, and avoids contact without consuming equipment", () => {
  const game = loadGame();
  assert.equal(game.dash(), false);
  startGame(game);
  game.setBattlefieldRuntime(openWorldRuntime([
    { id: "wall", x: 880, y: 450, width: 10, height: 300, solid: true, blocksProjectiles: true }
  ]));
  const start = game.player.x;
  game.keys.d = true;
  game.listeners.keydown({ key: " ", repeat: false });
  game.update(.04);
  assert.ok(game.player.x > start);
  assert.equal(game.dash(), false);
  game.takeDamage(2, "fast");
  assert.equal(game.player.hp, 5);
  const enemy = makeEnemy(game, "normal", { x: game.player.x, y: game.player.y });
  game.enemies.push(enemy);
  game.handlePlayerEnemyCollisions();
  assert.ok(game.enemies.includes(enemy));
  game.enemies.length = 0;
  const before = { ...game.pilot };
  game.openPause();
  game.update(3);
  assert.deepEqual({ ...game.pilot }, before);
  game.closePause();
  game.update(.08);
  assert.ok(game.player.x + game.player.width <= 880);
  assert.ok(game.player.x + game.player.width > 870);
  game.updateHud();
  assert.match(game.elements.dashState.textContent, /s$/);
  game.advancePilot(2.1);
  game.updateHud();
  assert.equal(game.elements.dashState.textContent, "READY");
  assert.equal(game.dash(), true);
});

test("pilot blocks one hit per chain reward, protects against bursts and resets on a fresh Run", () => {
  const game = loadGame();
  startGame(game);
  game.setState({ xpToNextLevel: 100 });
  const kill = () => {
    const target = makeEnemy(game, "normal", { hp: 1 });
    game.enemies.push(target);
    assert.equal(game.damageRegularEnemy(target, 1).killed, true);
  };
  for (let i = 0; i < 7; i++) kill();
  assert.equal(game.pilot.shield, false);
  kill();
  assert.equal(game.pilot.shield, true);
  assert.equal(game.getState().score, 8);
  assert.equal(game.getState().xp, 8);
  game.takeDamage(2, "fast");
  game.takeDamage(1, "normal");
  assert.equal(game.player.hp, 5);
  assert.equal(game.pilot.shield, false);
  game.advancePilot(.95);
  game.takeDamage(1, "normal");
  game.takeDamage(1, "denier-hazard");
  assert.equal(game.player.hp, 4);
  assert.equal(game.pilot.chain, 0);
  kill();
  game.advancePilot(2.4);
  assert.equal(game.pilot.chain, 0);
  assert.equal(game.pilot.bestChain, 8);
  game.takeDamage(4, "normal");
  assert.equal(game.elements.resultsChain.textContent, "BEST CHAIN  ×8");
  const bank = game.getSaveData().progression.points;
  const runs = game.getSaveData().statistics.totalRuns;
  game.listeners["retryRun:click"]();
  game.listeners["retryRun:click"]();
  assert.equal(game.getCurrentView(), "game");
  assert.equal(game.getSaveData().statistics.totalRuns, runs + 1);
  assert.equal(game.getSaveData().progression.points, bank);
  assert.equal(game.pilot.bestChain, 0);
  assert.equal(game.pilot.shield, false);
  assert.doesNotMatch(JSON.stringify(game.getSaveData()), /pilot|bestChain|dashTime/);
});

function enterHangarFlight(game, id) {
  for (const type of Object.keys(game.encounters.ENEMIES)) game.enemyDiscovery.discover(type);
  game.listeners["playButton:click"]();
  game.listeners["ship-" + id + ":click"]();
  game.listeners["deployButton:click"]();
  assert.equal(game.pilot.shipId, id);
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
}

test("hangar Nova fires two staggered rings using live projectiles and pauses with the arena", () => {
  const game = loadGame();
  enterHangarFlight(game, "nova");
  game.pilot.energy = 100;
  game.openPause();
  game.listeners["powerButton:click"]();
  assert.equal(game.pilot.energy, 100);
  game.closePause();
  game.listeners.keydown({ key: "e", repeat: true });
  assert.equal(game.pilot.casts, 0);
  game.listeners.keydown({ key: "e", repeat: false });
  assert.equal(game.pilot.casts, 1);
  assert.equal(game.bullets.length, 18);
  assert.ok(game.bullets.every(shot => shot.weaponId === "nova" && shot.pierceRemaining === 2));
  const first = game.bullets[0].attackId;
  game.openPause();
  game.update(0.5);
  assert.equal(game.pilot.powerTime, 0.65);
  game.closePause();
  game.update(0.31);
  assert.ok(game.bullets.some(b => b.weaponId === "nova" && b.attackId !== first));
  game.pilot.drops.push({ kind: "energy", life: 10, x: 0, y: 0 });
  game.clearStageRuntimeForTransition();
  assert.equal(game.pilot.drops.length, 0);
  assert.equal(game.pilot.powerTime, 0);
});

test("hangar Aegis protects hull and shield, then expires and resets on retry", () => {
  const game = loadGame();
  enterHangarFlight(game, "aegis");
  game.player.hp = 3;
  game.pilot.energy = 100;
  game.pilot.shield = true;
  game.listeners["powerButton:click"]();
  game.takeDamage(5, "fast");
  assert.equal(game.player.hp, 4);
  assert.equal(game.pilot.shield, true);
  game.advancePilot(2.41);
  game.takeDamage(5, "fast");
  assert.equal(game.pilot.shield, false);
  game.advancePilot(1);
  game.takeDamage(5, "fast");
  assert.equal(game.getLastRunSummary().casts, 1);
  game.listeners["retryRun:click"]();
  assert.equal(game.pilot.shipId, "aegis");
  assert.equal(game.pilot.casts, 0);
  assert.equal(game.pilot.energy, 50);
});

test("hangar Comet doubles the starter cadence without rewriting its stats", () => {
  const game = loadGame();
  enterHangarFlight(game, "comet");
  game.pilot.energy = 100;
  game.listeners["powerButton:click"]();
  game.fireWeaponAttack(0);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 1 / (2 * game.weapon.fireRate));
  game.advancePilot(4);
  game.weaponRuntime.timeUntilNextShot = 0;
  game.fireWeaponAttack(0);
  assert.equal(game.weaponRuntime.timeUntilNextShot, 1 / game.weapon.fireRate);
});

test("daily flight pins the kit, reward seed and boss entry through retry without changing arcade choices", () => {
  const game = loadGame({}, { random: () => { throw new Error("unseeded daily draw"); } });
  for (const type of Object.keys(game.encounters.ENEMIES)) game.enemyDiscovery.discover(type);
  game.prepareEquipment({ armor: game.equipment.BY_SLOT.armor[0].id });
  game.listeners["playButton:click"]();
  game.listeners["ship-nova:click"]();
  game.listeners["preparationBackButton:click"]();
  game.listeners["dailyButton:click"]();
  assert.equal(game.elements.loadoutDeck.hidden, true);
  assert.equal(game.elements["ship-nova"].disabled, true);
  game.listeners["deployButton:click"]();
  function snapshot() {
    game.startBossEncounter();
    const { x, y } = game.getState().boss;
    return [game.getBattlefieldRuntime().seed, game.getUpgradeRngState(), game.pilot.shipId, x, y];
  }
  assert.equal(game.weaponSlots[0].weaponId, "starter");
  assert.ok(!game.equipmentRuntime.equipped.armor);
  const first = snapshot();
  game.takeDamage(50, "boss");
  const log = JSON.parse(game.storage.get("canva-war-flight-log-v1"));
  assert.equal(log.date, game.getLastRunSummary().daily.date);
  assert.equal(log.best, 0);
  game.listeners["retryRun:click"]();
  assert.deepEqual(snapshot(), first);
  game.takeDamage(50, "boss");
  game.listeners["resultsReturnButton:click"]();
  startGame(game);
  assert.equal(game.pilot.shipId, "nova");
  assert.ok(game.equipmentRuntime.equipped.armor);
  assert.equal(game.elements.loadoutDeck.hidden, false);
});

test("daily flight and local score records are unavailable on technical routes", () => {
  for (const search of ["?battlefieldSeed=0", "?playtest=1", "?prototype=combat-variety-v1"]) {
    const game = loadGame({}, { search });
    assert.equal(game.elements.dailyButton.hidden, true);
    game.listeners["dailyButton:click"]();
    assert.equal(game.getCurrentView(), "hub");
    startGame(game);
    game.takeDamage(50, "fast");
    assert.equal(game.storage.has("canva-war-flight-log-v1"), false);
  }
});

test("arcade record ignores broken storage, lower scores, summary replay and abandonment", () => {
  const key = "canva-war-flight-log-v1";
  const game = loadGame({ [key]: "{bad" });
  startGame(game);
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 60);
  game.takeDamage(50, "fast");
  const saved = game.storage.get(key);
  assert.equal(JSON.parse(saved).best, 60);
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.elements.arcadeRecord.textContent, "BEST 60");
  game.listeners["viewSummaryButton:click"]();
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.storage.get(key), saved);
  startGame(game);
  game.takeDamage(50, "fast");
  assert.equal(game.storage.get(key), saved);
  game.listeners["retryRun:click"]();
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 100);
  game.openAbandon();
  game.abandonRun();
  assert.equal(game.getLastRunSummary().endReason, "abandon");
  assert.equal(game.storage.get(key), saved);
});

test("reroll offers new legal rewards once per Run and leaves the regular RNG untouched", () => {
  const sample = () => {
    const game = loadGame({}, { search: "?battlefieldSeed=6" });
    startGame(game);
    game.setState({ xp: 5 });
    game.updateLevel();
    const ids = () => Array.from(game.currentUpgradeChoices, reward => reward.id);
    const old = ids(), before = game.getUpgradeRngState();
    assert.equal(game.elements.rerollButton.disabled, false);
    game.listeners.keydown({ key: "r", repeat: false });
    const rerolled = ids();
    assert.equal(rerolled.length, 3);
    assert.equal(new Set(rerolled).size, 3);
    assert.ok(rerolled.some(id => !old.includes(id)));
    assert.equal(game.getUpgradeRngState(), before);
    assert.equal(game.elements.rerollButton.disabled, true);
    game.listeners["rerollButton:click"]();
    assert.deepEqual(ids(), rerolled);
    game.chooseUpgrade("1");
    assert.equal(game.getState().isChoosingUpgrade, false);
    game.setState({ xp: 8 });
    game.updateLevel();
    assert.equal(game.elements.rerollButton.disabled, true);
    game.resetGame();
    game.setState({ xp: 5 });
    game.updateLevel();
    assert.equal(game.elements.rerollButton.disabled, false);
    return rerolled;
  };
  assert.deepEqual(sample(), sample());
});

test("pilot assist respects line of sight, manual aim and the existing weapon cadence", () => {
  const game = loadGame();
  startGame(game);
  game.setBattlefieldRuntime(openWorldRuntime([
    { id: "cover", x: 840, y: 555, width: 10, height: 90, solid: true, blocksProjectiles: true }
  ]));
  game.enemies.push(makeEnemy(game, "normal", { x: 880, y: 580 }),
    makeEnemy(game, "normal", { x: 1480, y: 580 }));
  game.listeners.keydown({ key: "f", repeat: false });
  game.updateWeaponRuntime(.1);
  assert.equal(game.bullets.length, 0);
  game.enemies.push(makeEnemy(game, "normal", { x: 780, y: 410, width: 40, height: 40 }));
  game.updateWeaponRuntime(.01);
  game.updateWeaponRuntime(.01);
  assert.equal(game.bullets.length, 1);
  closeTo(game.bullets[0].directionY, -1);
  game.weaponRuntime.attackHeld = true;
  game.setMouse(550, 600);
  game.updateWeaponRuntime(1);
  closeTo(game.bullets[1].directionX, -1);
  game.clearInput();
  game.listeners["assistButton:click"]();
  game.updateWeaponRuntime(1);
  assert.equal(game.bullets.length, 2);
  game.update(.1);
  game.updateHud();
  assert.equal(game.elements.waveValue.textContent, "SURVIVE");
  assert.equal(game.elements.encounterBarFill.style.width, "2%");
  assert.equal(game.getState().encounterController.waveProgressArmed, false);
  game.enemies.length = 0;
  game.configureWeaponLoadout(["arc-blade"]);
  const enemy = makeEnemy(game, "normal", { x: 780, y: 370, width: 40, height: 40 });
  game.enemies.push(enemy);
  assert.equal(game.acquireTarget(), null);
  enemy.y = 490;
  closeTo(game.acquireTarget(), -Math.PI / 2);
});

test("ENTERING and RETURNING enemies cannot initiate attacks while fully offscreen", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const types = ["fast", "tank", "interceptor", "denier", "support", "gunner", "artillery", "trapper", "tether"];
  for (const lifecycle of ["ENTERING", "RETURNING"]) {
    for (const type of types) {
      const definition = game.encounters.ENEMIES[type];
      const candidate = makeEnemy(game, type, { x: -500, y: -500, ...definition.stats, lifecycle,
        behaviorRuntime: game.enemyBehaviors.createRuntime(definition) });
      candidate.behaviorRuntime.attackCooldown = 0;
      candidate.behaviorRuntime.cooldown = 0;
      game.enemies.push(candidate);
      assert.equal(game.canEnemyAct(candidate), false, `${type} ${lifecycle}`);
    }
  }
  const before = game.enemies.map(enemy => ({ x: enemy.x, y: enemy.y, state: enemy.behaviorRuntime.behaviorState }));
  game.updateEnemies(2);
  assert.deepEqual(game.enemies.map(enemy => ({ x: enemy.x, y: enemy.y, state: enemy.behaviorRuntime.behaviorState })), before);
  assert.equal(game.hazards.length, 0);
  assert.equal(game.player.hp, 5);
});

test("lethal Enemy hazard cleanup cannot invalidate the active hazard iteration", () => {
  const game = loadGame(); startGame(game);
  game.player.hp = 1;
  game.enemies.push(makeBehaviorEnemy(game, "gunner", 99, { x: 500, y: 300 }));
  game.hazards.push(...[1, 2].map(id => ({ id, kind: "enemy-projectile", phase: "ACTIVE",
    x: game.player.x, y: game.player.y, width: 10, height: 10,
    directionX: 0, directionY: 0, speed: 0, damage: 1, remaining: 1 })));
  assert.doesNotThrow(() => game.updateEnemies(0));
  assert.equal(game.getState().runPhase, "RUN_DEAD");
  assert.equal(game.hazards.length, 0);
});

test("all eighteen Introduction previews use the shared renderer without gameplay or RNG side effects", () => {
  const rendered = loadGame(); startGame(rendered);
  const control = loadGame(); startGame(control);
  const types = Object.keys(rendered.encounters.ENEMIES);
  assert.deepEqual(types.sort(), ["artillery", "bomber", "denier", "fast", "gunner", "helix", "interceptor",
    "lancer", "mortar", "normal", "prowler", "reaper", "sentry", "support", "tank", "tether", "trapper", "warden"]);
  const before = JSON.stringify({ enemies: rendered.enemies, hazards: rendered.hazards,
    history: rendered.getState().encounterController.spawnHistory });
  const silhouettes = new Set();
  for (const type of types) {
    const operations = rendered.elements.enemyIntroductionIcon.previewOperations;
    operations.length = 0;
    rendered.renderIntroductionPreview(type);
    assert.ok(operations.some(operation => operation.method === "closePath"), type);
    assert.ok(operations.some(operation => operation.method === "fill"), type);
    silhouettes.add(JSON.stringify(operations.filter(operation => operation.method === "lineTo")));
    if (["denier", "artillery", "trapper"].includes(type)) {
      assert.ok(operations.some(operation => operation.method === "arc"), type);
    }
    if (["support", "tether"].includes(type)) {
      assert.ok(operations.some(operation => operation.method === "lineTo"), type);
    }
  }
  assert.equal(silhouettes.size, types.length);
  assert.equal(JSON.stringify({ enemies: rendered.enemies, hazards: rendered.hazards,
    history: rendered.getState().encounterController.spawnHistory }), before);
  assert.equal(rendered.getState().encounterController.typeRng(),
    control.getState().encounterController.typeRng());
});

test("moving-Camera Continuous Encounter stress stays bounded and leaves no pending reservation", () => {
  const game = loadGame(); startGame(game);
  let peakCount = 0;
  let sawReturnLifecycleWhileSettling = false;
  let lastFill = null;
  for (let frame = 0; frame < 600; frame++) {
    game.player.x = 780 + Math.sin(frame / 30) * 360;
    game.player.y = 580 + Math.cos(frame / 36) * 260;
    game.updateCameraRuntime();
    const fill = game.updateContinuousEncounter(1 / 30);
    lastFill = fill;
    if (game.getState().runPhase === "INTRODUCTION_PENDING") game.update(0);
    if (game.getState().runPhase === "INTRODUCTION_ACTIVE") game.dismissEnemyIntroduction();
    peakCount = Math.max(peakCount, game.enemies.length);
    if (!game.getState().encounterController.waveProgressArmed &&
        game.enemies.some(enemy => [game.continuousEncounter.LIFECYCLES.NEAR_OFFSCREEN,
          game.continuousEncounter.LIFECYCLES.RETURNING].includes(enemy.lifecycle))) {
      sawReturnLifecycleWhileSettling = true;
    }
    assert.ok(fill.projectedFill >= 0);
    assert.ok(game.getState().encounterController.normalCredit >= 0);
    assert.ok(game.getState().encounterController.comingCredit >= 0);
    for (const enemy of game.enemies) {
      assert.equal(Battlefields.isStaticPositionValid(enemy, game.getBattlefieldRuntime()), true);
    }
  }
  const controller = game.getState().encounterController;
  assert.equal(controller.pendingReservations.length, 0);
  assert.equal(sawReturnLifecycleWhileSettling, true);
  assert.equal(controller.waveProgressArmed, true);
  assert.ok(controller.nRef > 0);
  assert.ok(controller.target > 0);
  assert.ok(peakCount > 10);
  const counts = game.enemies.reduce((result, enemy) => {
    result[enemy.type] = (result[enemy.type] || 0) + 1; return result;
  }, {});
  assert.deepEqual(Object.keys(counts).sort(), ["fast", "normal"]);
  assert.ok(peakCount <= game.continuousEncounter.CALIBRATION.maxManagedRegularEnemies);
  for (const [type, cap] of Object.entries(game.continuousEncounter.CALIBRATION.mechanicCaps)) {
    assert.ok((counts[type] || 0) <= cap, type);
  }
  for (let kill = 1; kill < controller.target; kill++) {
    assert.equal(game.continuousEncounter.recordKill(controller, true), false);
  }
  assert.equal(game.continuousEncounter.recordKill(controller, true), true);
  game.handleLogicalWaveComplete(lastFill);
  assert.equal(game.getState().stageRuntime.waveIndex, 1);
  assert.equal(controller.phase, game.continuousEncounter.PHASES.WAVE_COMING);
});

test("all living carried enemies update and collide independent of original Wave id", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const active = makeEnemy(game, "normal", { x: 0, y: 250 });
  const stale = makeEnemy(game, "normal", { waveId: "stale-wave", x: 35, y: 250 });
  const dead = makeEnemy(game, "normal", { hp: 0, x: 35, y: 250 });
  game.enemies.push(active, stale, dead);
  const staleBefore = { x: stale.x, y: stale.y };
  const deadBefore = { x: dead.x, y: dead.y };

  assert.equal(game.hasOtherEnemyCollision(active), true);
  game.updateEnemies(0.1);

  assert.ok(active.x !== 0 || stale.x !== staleBefore.x || stale.y !== staleBefore.y);
  assert.notDeepEqual({ x: stale.x, y: stale.y }, staleBefore);
  assert.deepEqual({ x: dead.x, y: dead.y }, deadBefore);
  assert.equal(game.hasOtherEnemyCollision(active), false);
});

test("two living enemies that start overlapped deterministically separate", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  game.player.x = 650;
  game.player.y = 450;
  const first = makeEnemy(game, "normal", { x: 40, y: 40 });
  const second = makeEnemy(game, "normal", { x: 40, y: 40 });
  game.enemies.push(first, second);
  const origins = game.enemies.map(enemy => ({ x: enemy.x, y: enemy.y }));

  for (let frame = 0; frame < 180 && rectanglesOverlap(first, second); frame++) {
    game.updateEnemies(1 / 60);
  }

  assert.equal(rectanglesOverlap(first, second), false);
  game.enemies.forEach((enemy, index) => {
    assert.ok(enemy.x !== origins[index].x || enemy.y !== origins[index].y);
    assert.equal(game.isInsideCanvas(enemy), true);
  });
});

test("compressed mixed-size enemy clusters separate with bounded finite corrections", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const cluster = [
    makeBehaviorEnemy(game, "tank", 1),
    makeBehaviorEnemy(game, "normal", 2),
    makeBehaviorEnemy(game, "fast", 3),
    makeBehaviorEnemy(game, "gunner", 4),
    makeBehaviorEnemy(game, "normal", 5)
  ];
  game.enemies.push(...cluster);
  const origins = cluster.map(enemy => ({ x: enemy.x, y: enemy.y }));
  const result = game.resolveEnemyEnemyOverlaps();
  assert.ok(result.overlapEvents >= 4);
  assert.ok(result.separationCorrections > 0);
  assert.ok(result.maxPenetration >= 40);
  cluster.forEach((enemy, index) => {
    assert.equal(Number.isFinite(enemy.x) && Number.isFinite(enemy.y), true);
    assert.ok(Math.hypot(enemy.x - origins[index].x, enemy.y - origins[index].y) <= 50);
    assert.equal(game.isInsideCanvas(enemy), true);
  });
  for (let frame = 0; frame < 180; frame++) game.resolveEnemyEnemyOverlaps();
  const deepest = Math.max(0, ...cluster.flatMap((enemy, index) =>
    cluster.slice(index + 1).map(other => pairPenetration(enemy, other))));
  assert.ok(deepest < 4, `remaining penetration ${deepest}`);
});

test("enemy separation respects obstacles and world edges", () => {
  for (const placement of ["obstacle", "edge"]) {
    const game = loadGame(); startGame(game);
    game.enemies.length = 0;
    const definition = game.getBattlefieldRuntime().definition;
    const obstacle = definition.obstacles[0];
    const x = placement === "edge" ? 0 : Math.max(0, obstacle.x - 42);
    const y = placement === "edge" ? 0 : Math.max(0, Math.min(obstacle.y, definition.bounds.height - 40));
    const cluster = [1, 2, 3].map(id => makeBehaviorEnemy(game, "normal", id, { x, y }));
    if (placement === "obstacle" && !Battlefields.isStaticPositionValid(cluster[0], game.getBattlefieldRuntime())) {
      cluster.forEach(enemy => { enemy.x = obstacle.x + obstacle.width + 2; });
    }
    game.enemies.push(...cluster);
    for (let frame = 0; frame < 180; frame++) game.resolveEnemyEnemyOverlaps();
    cluster.forEach(enemy => {
      assert.equal(Battlefields.isStaticPositionValid(enemy, game.getBattlefieldRuntime()), true, placement);
      assert.equal(game.isInsideCanvas(enemy), true, placement);
    });
    const deepest = Math.max(...cluster.flatMap((enemy, index) =>
      cluster.slice(index + 1).map(other => pairPenetration(enemy, other))));
    assert.ok(deepest < 4, `${placement} penetration ${deepest}`);
  }
});

test("committed Fast and Interceptor movement is followed by overlap cleanup", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const fast = makeBehaviorEnemy(game, "fast", 1, { x: 100, y: 100 });
  const interceptor = makeBehaviorEnemy(game, "interceptor", 2, { x: 100, y: 100 });
  const normal = makeBehaviorEnemy(game, "normal", 3, { x: 100, y: 100 });
  fast.behaviorRuntime.behaviorState = game.enemyBehaviors.STATES.STRIKE;
  fast.behaviorRuntime.chargeDirectionX = 1; fast.behaviorRuntime.chargeDirectionY = 0;
  interceptor.behaviorRuntime.behaviorState = game.enemyBehaviors.STATES.CHARGE;
  interceptor.behaviorRuntime.chargeDirectionX = 1; interceptor.behaviorRuntime.chargeDirectionY = 0;
  game.enemies.push(fast, interceptor, normal);
  const fastStart = fast.x, interceptorStart = interceptor.x;
  for (let frame = 0; frame < 180; frame++) game.updateEnemies(1 / 60);
  assert.ok(fast.x > fastStart || interceptor.x > interceptorStart);
  assert.ok(pairPenetration(fast, interceptor) < 4);
  assert.ok(pairPenetration(fast, normal) < 4);
  assert.ok(pairPenetration(interceptor, normal) < 4);
});

test("crowded real Gunner behavior separates and produces a burst", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const playerCenter = { x: game.player.x + game.player.width / 2,
    y: game.player.y + game.player.height / 2 };
  const gunnerDefinition = game.encounters.ENEMIES.gunner;
  const candidatePositions = [[260, 0], [-260, 0], [0, 260], [0, -260]]
    .map(([x, y]) => ({ x: playerCenter.x + x - gunnerDefinition.stats.width / 2,
      y: playerCenter.y + y - gunnerDefinition.stats.height / 2 }));
  const position = candidatePositions.find(candidate => {
    const body = { ...candidate, width: gunnerDefinition.stats.width, height: gunnerDefinition.stats.height };
    return Battlefields.isStaticPositionValid(body, game.getBattlefieldRuntime()) &&
      Battlefields.hasLineOfTravel(body, game.player, game.getBattlefieldRuntime());
  });
  assert.ok(position, "expected one clear authored-range Gunner position");
  const gunner = makeBehaviorEnemy(game, "gunner", 1, { ...position });
  gunner.behaviorRuntime.attackCooldown = 0;
  const crowd = [2, 3, 4, 5].map(id => makeBehaviorEnemy(game, "normal", id, { ...position }));
  game.enemies.push(gunner, ...crowd);
  const initialPenetration = Math.max(...crowd.map(enemy => pairPenetration(gunner, enemy)));
  for (let frame = 0; frame < 360 &&
      game.hazards.filter(hazard => hazard.kind === "enemy-projectile").length < 2; frame++) {
    game.updateEnemies(1 / 60);
  }
  assert.ok(game.hazards.filter(hazard => hazard.kind === "enemy-projectile").length > 0);
  const remainingPenetration = Math.max(...crowd.map(enemy => pairPenetration(gunner, enemy)));
  assert.ok(remainingPenetration < initialPenetration / 2,
    `${remainingPenetration} should be below half of ${initialPenetration}`);
});

test("real Gunner projectiles stop at projectile-blocking Battlefield geometry", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const obstacle = game.getBattlefieldRuntime().definition.obstacles
    .find(candidate => candidate.blocksProjectiles);
  assert.ok(obstacle);
  const fromLeft = obstacle.x >= 20;
  game.hazards.push({ id: 1, kind: "enemy-projectile", phase: "ACTIVE",
    x: fromLeft ? obstacle.x - 15 : obstacle.x + obstacle.width + 5,
    y: obstacle.y + Math.max(0, obstacle.height / 2 - 5), width: 10, height: 10,
    directionX: fromLeft ? 1 : -1, directionY: 0, speed: 300, damage: 1, remaining: 4 });
  game.updateEnemies(0.25);
  assert.equal(game.hazards.length, 0);
});

test("enemy collision still rejects movement that would create a new stack", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  const first = makeEnemy(game, "normal", { x: 100, y: 100 });
  const second = makeEnemy(game, "normal", { x: 145, y: 100 });
  game.enemies.push(first, second);
  assert.equal(rectanglesOverlap(first, second), false);

  assert.equal(game.pushEnemy(first, 10, 0), false);
  assert.deepEqual({ x: first.x, y: first.y }, { x: 100, y: 100 });
  assert.equal(rectanglesOverlap(first, second), false);
});

test("an Enemy blocked at a boundary can still slide on its legal axis", () => {
  const game = loadGame(); startGame(game);
  game.enemies.length = 0;
  game.player.x = -100;
  game.player.y = 400;
  const enemy = makeEnemy(game, "normal", { x: 0, y: 100 });
  game.enemies.push(enemy);

  game.updateEnemies(0.1);

  assert.equal(enemy.x, 0);
  assert.ok(enemy.y > 100);
  assert.equal(game.isInsideCanvas(enemy), true);
});

test("a dense current-Wave group cannot remain at zero displacement", () => {
  let randomCalls = 0;
  const game = loadGame({}, { random() { randomCalls++; return 0.25; } });
  startGame(game);
  game.enemies.length = 0;
  const types = ["normal", "fast", "tank", "normal", "fast", "tank", "normal", "fast"];
  const dense = types.map(type => makeEnemy(game, type, { x: 720, y: 120 }));
  game.enemies.push(...dense);
  const origins = dense.map(enemy => ({ x: enemy.x, y: enemy.y }));
  const moved = new Set();
  const callsBeforeRecovery = randomCalls;

  for (let frame = 0; frame < 180; frame++) {
    game.updateEnemies(1 / 60);
    dense.forEach((enemy, index) => {
      if (enemy.x !== origins[index].x || enemy.y !== origins[index].y) moved.add(index);
    });
  }

  assert.equal(moved.size, dense.length);
  assert.equal(randomCalls, callsBeforeRecovery);
  assert.equal(dense.every(enemy => game.isInsideCanvas(enemy)), true);
});

test("spawn overlap recovery is bounded, deterministic, and consumes no extra RNG", () => {
  function spawnSnapshot() {
    let calls = 0;
    const game = loadGame({}, { random() { calls++; return 0.25; } });
    startGame(game);
    game.enemies.length = 0;
    const before = calls;
    for (let index = 0; index < 4; index++) game.spawnEnemy("normal");
    return {
      calls: calls - before,
      positions: game.enemies.map(enemy => ({ x: enemy.x, y: enemy.y })),
      terrainOverlap: game.enemies.some(enemy =>
        Battlefields.firstSolidCollision(enemy, game.getBattlefieldRuntime())),
      overlap: game.enemies.some((enemy, index) =>
        game.enemies.slice(index + 1).some(other => rectanglesOverlap(enemy, other)))
    };
  }

  const first = spawnSnapshot();
  const second = spawnSnapshot();
  assert.equal(first.calls, 8);
  assert.equal(first.overlap, false);
  assert.equal(first.terrainOverlap, false);
  assert.deepEqual(Array.from(first.positions, point => ({ ...point })),
    Array.from(second.positions, point => ({ ...point })));
});

test("spawn rejects unreachable components and finds a deterministic reachable perimeter fallback", () => {
  let calls = 0;
  const game = loadGame({}, { random() { calls++; return 0; } }); startGame(game);
  game.enemies.length = 0;
  const definition = {
    id: "partitioned-test-field",
    bounds: { width: 800, height: 600 },
    playerSpawn: { x: 380, y: 500 },
    obstacles: [{ id: "barrier", x: 0, y: 280, width: 800, height: 40,
      solid: true, blocksProjectiles: true }]
  };
  game.setBattlefieldRuntime({ id: definition.id, definition });
  game.player.x = 380;
  game.player.y = 500;
  const before = calls;
  game.spawnEnemy("normal");
  assert.equal(calls - before, 2);
  assert.equal(game.enemies.length, 1);
  const spawned = game.enemies[0];
  assert.ok(spawned.y >= 320);
  assert.equal(Battlefields.isStaticPositionValid(spawned, definition), true);
  assert.ok(Battlefields.findPath(spawned, game.player, definition));
});

test("Player pushing still moves a valid active Enemy", () => {
  const game = loadGame(); startGame(game);
  const state = game.getState();
  state.waveRuntime.nextSpawnGroupIndex = state.currentWave.spawnGroups.length;
  game.enemies.length = 0;
  game.player.x = 380;
  game.player.y = 280;
  const enemy = makeEnemy(game, "normal", { x: 421, y: 280, speed: 0 });
  game.enemies.push(enemy);
  game.keys.d = true;

  game.update(0.05);

  assert.equal(game.player.x, 392);
  assert.equal(enemy.x, 433);
  assert.equal(game.player.hp, 5);
  assert.equal(game.enemies.includes(enemy), true);
});

test("stale and dead ghost enemies neither block nor damage the Player", () => {
  for (const ghostOverrides of [{ waveId: "old-wave" }, { hp: 0 }]) {
    const game = loadGame(); startGame(game);
    const state = game.getState();
    state.waveRuntime.nextSpawnGroupIndex = state.currentWave.spawnGroups.length;
    game.enemies.length = 0;
    game.player.x = 380;
    game.player.y = 280;
    const ghost = makeEnemy(game, "normal", { x: 421, y: 280, speed: 0, ...ghostOverrides });
    game.enemies.push(ghost);
    game.keys.d = true;

    game.update(0.05);

    assert.equal(game.player.x, 392);
    assert.equal(game.player.hp, 5);
  }
});

test("existing enemies persist and keep moving across a logical Wave boundary", () => {
  const game = loadGame(); startGame(game);
  game.spawnEnemy("normal");
  const carried = game.enemies[0];
  const oldWaveId = carried.waveId;
  const before = distanceToPlayer(game, carried);
  finishWave(game);
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
  game.updateEnemies(1 / 60);
  assert.equal(carried.waveId, oldWaveId);
  assert.ok(distanceToPlayer(game, carried) < before);
});

test("Boss follows CHASE, TELEGRAPH, locked CHARGE, RECOVERY, then CHASE without RNG", () => {
  let randomCalls = 0;
  const game = loadGame({}, { random() { randomCalls++; return 0.25; } });
  startGame(game);
  game.setBattlefieldRuntime(openWorldRuntime());
  game.startBossEncounter();
  game.player.x = 500;
  game.player.y = 280;
  const boss = makeBoss({ x: 200, y: 250 });
  game.setState({ boss });
  const callsBeforeCycle = randomCalls;

  game.updateBoss(2.49);
  assert.equal(game.getState().bossRuntime.phase, "CHASE");
  game.updateBoss(0.01);
  let runtime = game.getState().bossRuntime;
  assert.equal(runtime.phase, "TELEGRAPH");
  assert.equal(runtime.phaseElapsed, 0);
  closeTo(runtime.chargeDirectionX, 1);
  closeTo(runtime.chargeDirectionY, 0);
  const chargeOrigin = { x: boss.x, y: boss.y };

  game.player.x = 0;
  game.player.y = 0;
  game.updateBoss(0.64);
  assert.deepEqual({ x: boss.x, y: boss.y }, chargeOrigin);
  assert.equal(game.getState().bossRuntime.phase, "TELEGRAPH");
  game.updateBoss(0.01);
  assert.equal(game.getState().bossRuntime.phase, "CHARGE");

  game.updateBoss(0.1);
  closeTo(boss.x, chargeOrigin.x + 42);
  closeTo(boss.y, chargeOrigin.y);
  game.updateBoss(0.35);
  assert.equal(game.getState().bossRuntime.phase, "RECOVERY");
  closeTo(boss.x, chargeOrigin.x + 189);
  closeTo(boss.y, chargeOrigin.y);
  const recoveryPosition = { x: boss.x, y: boss.y };

  game.updateBoss(0.54);
  assert.deepEqual({ x: boss.x, y: boss.y }, recoveryPosition);
  game.updateBoss(0.01);
  assert.equal(game.getState().bossRuntime.phase, "CHASE");
  game.updateBoss(0.1);
  closeTo(Math.hypot(boss.x - recoveryPosition.x, boss.y - recoveryPosition.y), 6);
  assert.equal(randomCalls, callsBeforeCycle);
  assert.deepEqual(
    { speed: game.encounters.BOSSES["boss-1"].stats.speed,
      hp: game.encounters.BOSSES["boss-1"].stats.hp,
      maxHp: game.encounters.BOSSES["boss-1"].stats.maxHp,
      damage: game.encounters.BOSSES["boss-1"].stats.damage,
      chargeCycle: JSON.parse(JSON.stringify(game.encounters.BOSSES["boss-1"].chargeCycle)) },
    { speed: 60, hp: 100, maxHp: 100, damage: 1,
      chargeCycle: { initialChaseDuration: 2.5, chaseDuration: 2, telegraphDuration: 0.65,
        chargeDuration: 0.45, chargeSpeed: 420, recoveryDuration: 0.55 } }
  );
});

test("Boss charge ends at the arena boundary and observes the full recovery", () => {
  const game = loadGame(); startGame(game); game.startBossEncounter();
  game.player.x = 0;
  game.player.y = 310;
  const boss = makeBoss({ x: 10, y: 280, speed: 0 });
  game.setState({ boss });

  game.updateBoss(2.5);
  assert.equal(game.getState().bossRuntime.phase, "TELEGRAPH");
  game.updateBoss(0.65);
  assert.equal(game.getState().bossRuntime.phase, "CHARGE");
  game.updateBoss(0.1);
  assert.equal(boss.x, 0);
  assert.equal(game.getState().bossRuntime.phase, "RECOVERY");
  const boundaryPosition = { x: boss.x, y: boss.y };
  game.updateBoss(0.54);
  assert.equal(game.getState().bossRuntime.phase, "RECOVERY");
  assert.deepEqual({ x: boss.x, y: boss.y }, boundaryPosition);
  game.updateBoss(0.01);
  assert.equal(game.getState().bossRuntime.phase, "CHASE");
});

test("scaled Canvas pointer coordinates map to the unchanged logical arena", () => {
  const game = loadGame(); startGame(game);
  game.elements.gameCanvas.setBoundingClientRect({ left: 100, top: 50, width: 400, height: 300 });

  game.updateAim({ clientX: 300, clientY: 200 });
  assert.deepEqual({ ...game.getMouse() }, { x: 800, y: 600, screenX: 400, screenY: 300 });

  game.weaponRuntime.timeUntilNextShot = 0;
  game.beginAttack(primaryPointer(500, 200));
  game.endAttack(primaryPointer());
  const bullet = game.bullets.at(-1);
  closeTo(bullet.directionX, 1);
  closeTo(bullet.directionY, 0);
});

test("Camera follows world movement, aim converts to World coordinates, and pause freezes Camera", () => {
  const game = loadGame(); startGame(game);
  const camera = game.getCameraRuntime();
  assert.deepEqual({ ...camera }, { x: 400, y: 300, width: 800, height: 600 });
  game.setState({ runPhase: "INTERMISSION", intermissionTimer: 0 });
  game.keys.d = true;
  game.update(0.5);
  assert.ok(camera.x > 400);
  game.elements.gameCanvas.setBoundingClientRect({ left: 0, top: 0, width: 800, height: 600 });
  game.updateAim({ clientX: 400, clientY: 300 });
  assert.deepEqual({ ...game.getMouse() }, {
    x: camera.x + 400, y: camera.y + 300, screenX: 400, screenY: 300
  });
  const frozen = { x: camera.x, y: camera.y };
  game.player.x += 100;
  game.setState({ runPhase: "INTRODUCTION_ACTIVE" });
  game.update(1);
  assert.deepEqual({ x: camera.x, y: camera.y }, frozen);
});

test("offscreen world bullets keep simulating until World bounds or terrain", () => {
  const game = loadGame(); startGame(game);
  const bullet = makeBullet({ x: 20, y: 20, speed: 10, directionX: 1, directionY: 0 });
  assert.equal(Battlefields.isOutsideRect(bullet, game.getCameraRuntime()), true);
  game.bullets.push(bullet);
  game.updateBullets(1);
  assert.equal(game.bullets.includes(bullet), true);
  assert.equal(bullet.x, 30);
});

test("regular enemies and Boss spawn outside the Camera using only two RNG samples each", () => {
  let calls = 0;
  const game = loadGame({}, { random() { calls++; return calls % 2 ? 0.25 : 0.75; } });
  startGame(game);
  const beforeEnemy = calls;
  game.spawnEnemy("normal");
  assert.equal(calls - beforeEnemy, 2);
  const enemy = game.enemies.at(-1);
  assert.ok(enemy);
  assert.equal(Battlefields.isOutsideRect(enemy, game.getCameraRuntime()), true);
  const beforeBoss = calls;
  game.startBossEncounter();
  assert.equal(calls - beforeBoss, 2);
  assert.equal(Battlefields.isOutsideRect(game.getState().boss, game.getCameraRuntime()), true);
});

test("Wave denominator and Boss transition use synthetic stage waveCount data", () => {
  const game = loadGame(); startGame(game);
  const state = game.getState();
  state.stageRuntime.definition = { ...state.stageRuntime.definition, waveCount: 2 };
  state.stageRuntime.waveIndex = 1;
  game.setState({ runPhase: "INTERMISSION", intermissionTimer: 0 });
  game.updateHud();
  assert.equal(game.elements.stageValue.textContent, "STAGE 1 · BOSS INCOMING");
  assert.equal(game.elements.waveValue.textContent, "PREPARING");
  game.update(game.encounters.CONFIG.intermission);
  assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
});

test("resizing changes display size without changing logical or Run state or RNG", () => {
  let randomCalls = 0;
  const game = loadGame({}, { random() { randomCalls++; return 0.25; } });
  startGame(game);
  game.update(0);
  const before = JSON.stringify({
    player: game.player,
    enemies: game.enemies,
    build: game.buildState,
    weapon: game.weapon,
    weaponRuntime: game.weaponRuntime,
    phase: game.getState().runPhase,
    waveRuntime: game.getState().waveRuntime
  });
  const callsBefore = randomCalls;
  game.elements.arenaRegion.setBoundingClientRect({ left: 0, top: 0, width: 400, height: 1000 });

  const size = game.resizeCanvasDisplay();
  game.triggerResize();

  assert.deepEqual({ ...size }, { scale: 0.5, width: 400, height: 300 });
  assert.equal(game.elements.canvasStage.style.width, "400px");
  assert.equal(game.elements.canvasStage.style.height, "300px");
  assert.deepEqual(
    { width: game.elements.gameCanvas.width, height: game.elements.gameCanvas.height },
    { width: 800, height: 600 }
  );
  assert.equal(JSON.stringify({
    player: game.player,
    enemies: game.enemies,
    build: game.buildState,
    weapon: game.weapon,
    weaponRuntime: game.weaponRuntime,
    phase: game.getState().runPhase,
    waveRuntime: game.getState().waveRuntime
  }), before);
  assert.equal(randomCalls, callsBefore);
});

test("Wave Coming banner is compact, non-countdown transition presentation", () => {
  const game = loadGame(); startGame(game);
  finishWave(game);
  game.updateArenaPresentation();
  assert.equal(game.elements.intermissionBanner.hidden, false);
  assert.equal(game.elements.intermissionTitle.textContent, "WAVE COMING");
  assert.equal(game.elements.intermissionDetail.textContent, "");
  assert.equal(game.elements.intermissionCountdown.textContent, "");
  assert.equal(game.elements.intermissionBanner.classList.contains("wave-coming"), true);
  assert.equal(game.elements.intermissionBanner.classList.contains("boss-incoming"), false);
});

test("reinforcement edge cues aggregate only real Coming reservations and clear on resolution", () => {
  const game = loadGame(); startGame(game);
  const controller = game.getState().encounterController;
  controller.pendingReservations.push(...[1, 2].map(id => ({
    reservation: { id, phase: "WAVE_COMING", area: 1600, status: "PENDING" },
    enemy: { spawnSide: "right" }
  })));
  game.updateArenaPresentation();
  const indicators = game.elements.reinforcementEdges.children;
  assert.equal(indicators.find(item => item.dataset.edge === "right").dataset.count, "2");
  assert.equal(indicators.find(item => item.dataset.edge === "left").dataset.count, undefined);
  controller.pendingReservations.length = 0;
  game.enemies.push(makeEnemy(game, "fast", { lifecycle: "ENTERING", reservationPhase: "WAVE_COMING",
    spawnSide: "top" }));
  game.updateArenaPresentation();
  assert.equal(indicators.find(item => item.dataset.edge === "right").dataset.count, undefined);
  assert.equal(indicators.find(item => item.dataset.edge === "top").dataset.count, "1");
  game.enemies.length = 0;
  game.updateArenaPresentation();
  assert.equal(indicators.find(item => item.dataset.edge === "top").dataset.count, undefined);
  game.enemies.push(makeEnemy(game, "fast", { lifecycle: "ENTERING", reservationPhase: "WAVE_COMING",
    spawnSide: "bottom" }));
  game.setState({ isGameOver: true });
  game.updateArenaPresentation();
  assert.equal(indicators.find(item => item.dataset.edge === "bottom").dataset.count, undefined);
});

test("the fifth Wave announces the Boss and terminal states hide the banner", () => {
  const game = loadGame(); startGame(game);
  const state = game.getState();
  state.stageRuntime.waveIndex = 4;
  game.setState({ runPhase: "INTERMISSION", intermissionTimer: 0 });
  game.updateArenaPresentation();
  assert.equal(game.elements.intermissionBanner.hidden, false);
  assert.equal(game.elements.intermissionTitle.textContent, "WAVE 5 CLEAR");
  assert.equal(game.elements.intermissionDetail.textContent, "BOSS INCOMING");
  assert.equal(game.elements.intermissionCountdown.textContent, "4");
  assert.equal(game.elements.intermissionBanner.classList.contains("boss-incoming"), true);

  game.setState({ isGameOver: true });
  game.updateArenaPresentation();
  assert.equal(game.elements.intermissionBanner.hidden, true);

  for (const terminalState of [{ isVictory: true }, { isAbandoned: true }]) {
    const terminalGame = loadGame(); startGame(terminalGame);
    terminalGame.getState().stageRuntime.waveIndex = 4;
    terminalGame.setState({ runPhase: "INTERMISSION", intermissionTimer: 0, ...terminalState });
    terminalGame.updateArenaPresentation();
    assert.equal(terminalGame.elements.intermissionBanner.hidden, true);
  }
});

test("arena resizing and presentation cannot disturb modal UI or fire attacks", () => {
  const game = loadGame(); startGame(game);
  game.setUpgradeChoices(["rapid-fire", "heavy-shot", "split-shot"]);
  const choicesBefore = game.currentUpgradeChoices.map(choice => choice.id).join(",");
  const buildBefore = JSON.stringify(game.buildState);
  game.elements.arenaRegion.setBoundingClientRect({ left: 0, top: 0, width: 640, height: 360 });

  game.resizeCanvasDisplay();
  game.updateArenaPresentation();

  assert.equal(game.elements.upgradeOverlay.hidden, false);
  assert.equal(game.elements.abandonOverlay.hidden, true);
  assert.equal(game.getState().isChoosingUpgrade, true);
  assert.equal(game.currentUpgradeChoices.map(choice => choice.id).join(","), choicesBefore);
  assert.equal(JSON.stringify(game.buildState), buildBefore);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.weaponRuntime.attackHeld, false);

  const abandonGame = loadGame(); startGame(abandonGame);
  abandonGame.openAbandon();
  abandonGame.elements.arenaRegion.setBoundingClientRect({ left: 0, top: 0, width: 500, height: 500 });
  abandonGame.resizeCanvasDisplay();
  abandonGame.updateArenaPresentation();
  assert.equal(abandonGame.elements.abandonOverlay.hidden, false);
  assert.equal(abandonGame.elements.upgradeOverlay.hidden, true);
  assert.equal(abandonGame.getState().isAbandonConfirmOpen, true);
  assert.equal(abandonGame.bullets.length, 0);
  assert.equal(abandonGame.weaponRuntime.attackHeld, false);
});

test("Battlefield lifetime follows the Run and Hub cleanup removes transient world state", () => {
  const game = loadGame();
  assert.equal(game.getBattlefieldRuntime(), null);
  startGame(game);
  assert.equal(game.getBattlefieldRuntime().id, "stage-1-field-a");
  assert.equal(game.getState().stageRuntime.definition.battlefieldId, "stage-1-field-a");
  game.enemies.push(makeEnemy(game, "normal", { runtimeId: 901, x: 40, y: 40 }));
  game.bullets.push(makeBullet());
  game.hazards.push({ id: 1, phase: "ACTIVE", remaining: 2 });

  game.listeners["backToHubButton:click"]();
  game.listeners["confirmAbandonButton:click"]();

  assert.equal(game.getCurrentView(), "results");
  game.listeners["resultsReturnButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.getBattlefieldRuntime(), null);
  assert.equal(game.enemies.length, 0);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.hazards.length, 0);
  assert.equal(game.getState().boss, null);
  assert.equal(game.getState().stageRuntime, null);
});

test("Player sweep cannot tunnel through cover and diagonal movement slides along it", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.setState({ runPhase: "INTERMISSION", intermissionTimer: 0 });
  game.player.x = 20;
  game.player.y = 130;
  game.keys.d = true;
  game.update(5);
  assert.ok(game.player.x + game.player.width <= 110);
  assert.equal(Battlefields.firstSolidCollision(game.player, game.getBattlefieldRuntime()), null);

  game.keys.d = true;
  game.keys.s = true;
  game.player.x = 60;
  game.player.y = 100;
  game.update(0.5);
  assert.ok(game.player.x + game.player.width <= 110);
  assert.ok(game.player.y > 150);
  assert.equal(Battlefields.firstSolidCollision(game.player, game.getBattlefieldRuntime()), null);
});

test("terrain removes ordinary and Piercing bullets before they can pass through", () => {
  for (const pierceRemaining of [0, 5]) {
    const game = loadGame(); startGame(game);
    game.setBattlefieldRuntime(legacyCoverRuntime());
    game.bullets.push(makeBullet({ x: 20, y: 140, speed: 1000,
      directionX: 1, directionY: 0, pierceRemaining }));
    game.updateBullets(1);
    assert.equal(game.bullets.length, 0);
  }
});

test("Normal, Fast, and Tank chase around static cover without entering terrain", () => {
  for (const [index, type] of ["normal", "fast", "tank"].entries()) {
    const game = loadGame(); startGame(game);
    game.setBattlefieldRuntime(legacyCoverRuntime());
    game.enemies.length = 0;
    game.player.x = 200;
    game.player.y = 240;
    const dimensions = ENEMY_TEST_STATS[type];
    const enemy = makeEnemy(game, type, { runtimeId: index + 1,
      x: 200, y: type === "tank" ? 20 : 40, ...dimensions });
    game.enemies.push(enemy);
    let crossedCover = false;
    for (let frame = 0; frame < 720; frame++) {
      game.updateEnemies(1 / 60);
      assert.equal(Battlefields.firstSolidCollision(enemy, game.getBattlefieldRuntime()), null);
      if (enemy.y >= 180) { crossedCover = true; break; }
    }
    assert.equal(crossedCover, true,
      `${type} did not route around cover: ${JSON.stringify({ x: enemy.x, y: enemy.y, navigation: enemy.navigationRuntime })}`);
    assert.ok(enemy.navigationRuntime);
  }
});

test("Normal, Fast, and Tank make sustained progress around horizontal and vertical walls", () => {
  const fixtures = {
    vertical: { enemy: { x: 320, y: 560 }, player: { x: 1180, y: 560 } },
    horizontal: { enemy: { x: 780, y: 240 }, player: { x: 780, y: 920 } }
  };
  for (const [orientation, fixture] of Object.entries(fixtures)) {
    for (const [index, type] of ["normal", "fast", "tank"].entries()) {
      const game = loadGame(); startGame(game);
      game.setBattlefieldRuntime(wallWorldRuntime(orientation));
      game.enemies.length = 0;
      Object.assign(game.player, fixture.player);
      const enemy = makeEnemy(game, type, { runtimeId: index + 1, ...fixture.enemy });
      game.enemies.push(enemy);
      const initialDistance = distanceToPlayer(game, enemy);
      let previous = { x: enemy.x, y: enemy.y };
      for (let frame = 0; frame < 3600 && distanceToPlayer(game, enemy) > 150; frame++) {
        game.updateEnemies(1 / 60);
        assert.equal(Battlefields.firstSolidCollision(enemy, game.getBattlefieldRuntime()), null,
          `${orientation} ${type} entered terrain`);
        const frameMovement = Math.hypot(enemy.x - previous.x, enemy.y - previous.y);
        assert.ok(frameMovement <= enemy.speed / 60 + 1e-6,
          `${orientation} ${type} exceeded its movement budget`);
        previous = { x: enemy.x, y: enemy.y };
      }
      assert.ok(distanceToPlayer(game, enemy) < Math.min(150, initialDistance * 0.25),
        `${orientation} ${type} failed to converge: ${JSON.stringify({ x: enemy.x, y: enemy.y,
          distance: distanceToPlayer(game, enemy), navigation: enemy.navigationRuntime })}`);
      assert.ok(enemy.navigationRuntime);
    }
  }
});

test("a moving Player invalidates a stale pursuit target without per-frame route churn", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(wallWorldRuntime("vertical"));
  game.enemies.length = 0;
  Object.assign(game.player, { x: 1180, y: 340 });
  const enemy = makeEnemy(game, "normal", { runtimeId: 41, x: 320, y: 560 });
  game.enemies.push(enemy);
  game.updateEnemies(1 / 60);
  const firstTargetCell = enemy.navigationRuntime.targetCell;
  for (let frame = 0; frame < 30; frame++) game.updateEnemies(1 / 60);
  assert.equal(enemy.navigationRuntime.targetCell, firstTargetCell);

  Object.assign(game.player, { x: 1180, y: 900 });
  const distanceAfterMove = distanceToPlayer(game, enemy);
  for (let frame = 0; frame < 90 && enemy.navigationRuntime.targetCell === firstTargetCell; frame++) {
    game.updateEnemies(1 / 60);
  }
  assert.notEqual(enemy.navigationRuntime.targetCell, firstTargetCell);
  for (let frame = 0; frame < 2400 && distanceToPlayer(game, enemy) > 180; frame++) {
    game.updateEnemies(1 / 60);
    assert.equal(Battlefields.firstSolidCollision(enemy, game.getBattlefieldRuntime()), null);
  }
  assert.ok(distanceToPlayer(game, enemy) < Math.min(180, distanceAfterMove * 0.35));
});

test("problem seed 785540978 keeps an offscreen pursuer engaged across Camera movement", () => {
  const game = loadGame({}, { search: "?battlefieldSeed=785540978" }); startGame(game);
  const battlefield = game.getBattlefieldRuntime();
  assert.equal(battlefield.seed, 785540978);
  assert.equal(Battlefields.analyzeLocalDensity(battlefield).emptySampleCount, 0);
  game.enemies.length = 0;
  game.spawnEnemy("normal");
  const enemy = game.enemies[0];
  assert.equal(Battlefields.isOutsideRect(enemy, game.getCameraRuntime()), true);
  const initialDistance = distanceToPlayer(game, enemy);
  let becameVisible = false;
  for (let frame = 0; frame < 1800; frame++) {
    game.updateEnemies(1 / 60);
    game.updateCameraRuntime();
    assert.equal(Battlefields.firstSolidCollision(enemy, battlefield), null);
    if (!Battlefields.isOutsideRect(enemy, game.getCameraRuntime())) {
      becameVisible = true;
      break;
    }
  }
  assert.equal(becameVisible, true);
  assert.ok(distanceToPlayer(game, enemy) < initialDistance);

  const oldTargetCell = enemy.navigationRuntime.targetCell;
  Object.assign(game.player, { x: 1180, y: 900 });
  assert.equal(Battlefields.isStaticPositionValid(game.player, battlefield), true);
  for (let frame = 0; frame < 120 && enemy.navigationRuntime.targetCell === oldTargetCell; frame++) {
    game.updateEnemies(1 / 60);
    game.updateCameraRuntime();
  }
  assert.notEqual(enemy.navigationRuntime.targetCell, oldTargetCell);
});

test("enemy overlap recovery never resolves one stack into static terrain", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.enemies.length = 0;
  const first = makeEnemy(game, "normal", { runtimeId: 1, x: 70, y: 180 });
  const second = makeEnemy(game, "normal", { runtimeId: 2, x: 70, y: 180 });
  game.enemies.push(first, second);
  for (let frame = 0; frame < 180 && rectanglesOverlap(first, second); frame++) {
    game.recoverEnemyOverlap(first, 2);
    game.recoverEnemyOverlap(second, 2);
  }
  assert.equal(rectanglesOverlap(first, second), false);
  assert.equal(Battlefields.firstSolidCollision(first, game.getBattlefieldRuntime()), null);
  assert.equal(Battlefields.firstSolidCollision(second, game.getBattlefieldRuntime()), null);
});

test("Interceptor committed charge stops at terrain and enters Recovery", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.enemies.length = 0;
  const interceptor = makeEnemy(game, "interceptor", { runtimeId: 1,
    x: 500, y: 100, width: 34, height: 34, speed: 105, hp: 3, maxHp: 3 });
  game.enemies.push(interceptor);
  game.updateEnemies(0);
  Object.assign(interceptor.behaviorRuntime, {
    behaviorState: "CHARGE", stateElapsed: 0, chargeDirectionX: 1, chargeDirectionY: 0,
    chargeDistanceTravelled: 0, attemptResolved: false
  });
  game.updateEnemies(0.3);
  assert.equal(interceptor.behaviorRuntime.behaviorState, "RECOVERY");
  assert.ok(interceptor.x + interceptor.width <= 560);
  assert.equal(interceptor.behaviorRuntime.chargeDirectionX, 1);
  assert.equal(interceptor.behaviorRuntime.chargeDirectionY, 0);
});

test("Denier telegraph target is projected out of solid terrain", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.enemies.length = 0;
  game.player.x = 180;
  game.player.y = 130;
  const denier = makeEnemy(game, "denier", { runtimeId: 1,
    x: 400, y: 280, width: 40, height: 40, speed: 85, hp: 3, maxHp: 3 });
  game.enemies.push(denier);
  game.updateEnemies(0);
  denier.behaviorRuntime.cooldown = 0;
  game.updateEnemies(0.01);
  assert.equal(game.hazards.length, 1);
  const hazard = game.hazards[0];
  assert.equal(Battlefields.firstSolidCollision(
    { x: hazard.x, y: hazard.y, width: 1, height: 1 }, game.getBattlefieldRuntime()), null);
});

test("Support keeps its distance-independent Link across terrain", () => {
  const game = loadGame({}, { search: "?prototype=combat-variety-v1" }); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.enemies.length = 0;
  const support = makeEnemy(game, "support", { runtimeId: 1,
    x: 40, y: 40, width: 38, height: 38, speed: 80, hp: 3, maxHp: 3 });
  const interceptor = makeEnemy(game, "interceptor", { runtimeId: 2,
    x: 720, y: 520, width: 34, height: 34, speed: 105, hp: 3, maxHp: 3 });
  game.enemies.push(support, interceptor);
  game.updateEnemies(0);
  assert.equal(support.behaviorRuntime.linkedTargetId, interceptor.runtimeId);
  assert.equal(interceptor.behaviorRuntime.affectedBySupport, true);
  assert.deepEqual(Array.from(support.behaviorRuntime.supportedEnemyIds), [interceptor.runtimeId]);
});

test("Boss chase uses navigation and Boss charge stops at terrain for full Recovery", () => {
  const game = loadGame(); startGame(game);
  game.setBattlefieldRuntime(legacyCoverRuntime());
  game.startBossEncounter();
  const state = game.getState();
  Object.assign(state.boss, { x: 400, y: 100 });
  Object.assign(state.bossRuntime, {
    phase: "CHASE", phaseElapsed: 0, chaseDuration: 1,
    navigationRuntime: null
  });
  game.player.x = 700;
  game.player.y = 100;
  game.updateBoss(0.1);
  assert.ok(state.bossRuntime.navigationRuntime);

  Object.assign(state.boss, { x: 400, y: 100 });
  Object.assign(state.bossRuntime, {
    phase: "CHARGE", phaseElapsed: 0, chargeDirectionX: 1, chargeDirectionY: 0
  });
  game.updateBoss(0.3);
  assert.equal(state.bossRuntime.phase, "RECOVERY");
  assert.ok(state.boss.x + state.boss.width <= 560);
});

test("Boss pursues around blocked charge lanes before committing a straight attack", () => {
  for (const fixture of [
    { name: "synthetic vertical wall", battlefield: wallWorldRuntime("vertical"),
      boss: { x: 600, y: 560 }, player: { x: 1180, y: 560 } },
    { name: "problem seed", battlefield: null,
      boss: { x: 300, y: 600 }, player: { x: 700, y: 600 } }
  ]) {
    const game = loadGame({}, fixture.battlefield ? {} : { search: "?battlefieldSeed=785540978" });
    startGame(game);
    if (fixture.battlefield) game.setBattlefieldRuntime(fixture.battlefield);
    game.startBossEncounter();
    const state = game.getState();
    Object.assign(state.boss, fixture.boss);
    Object.assign(game.player, fixture.player);
    Object.assign(state.bossRuntime, { phase: "CHASE", phaseElapsed: 0,
      chaseDuration: 0.1, navigationRuntime: null });
    game.updateBoss(0.1);
    assert.equal(state.bossRuntime.phase, "CHASE", `${fixture.name} accepted a blocked lane`);

    const initialDistance = distanceToPlayer(game, state.boss);
    let sawTelegraph = false;
    let previous = { x: state.boss.x, y: state.boss.y };
    for (let frame = 0; frame < 4800 && !sawTelegraph; frame++) {
      game.updateBoss(1 / 60);
      assert.equal(Battlefields.firstSolidCollision(state.boss, game.getBattlefieldRuntime()), null,
        `${fixture.name} Boss entered terrain`);
      const frameMovement = Math.hypot(state.boss.x - previous.x, state.boss.y - previous.y);
      assert.ok(frameMovement <= 420 / 60 + 1e-6, `${fixture.name} Boss teleported`);
      previous = { x: state.boss.x, y: state.boss.y };
      if (state.bossRuntime.phase === "TELEGRAPH") {
        sawTelegraph = true;
        assert.equal(Battlefields.hasLineOfTravel(state.boss, game.player,
          game.getBattlefieldRuntime()), true, `${fixture.name} telegraphed through terrain`);
      }
    }
    assert.equal(sawTelegraph, true, `${fixture.name} Boss never found a useful charge lane: ${JSON.stringify({
      x: state.boss.x, y: state.boss.y, phase: state.bossRuntime.phase,
      navigation: state.bossRuntime.navigationRuntime })}`);
    assert.ok(distanceToPlayer(game, state.boss) < initialDistance,
      `${fixture.name} Boss made no engagement progress`);
  }
});

test("Enemy Introduction pause freezes position and navigation runtime", () => {
  const game = loadGame({}, { search: "?prototype=combat-variety-v1" }); startGame(game, { discoverAll: false });
  game.enemies.length = 0;
  const enemy = makeEnemy(game, "normal", { runtimeId: 1, x: 40, y: 40 });
  game.enemies.push(enemy);
  game.updateEnemies(0.1);
  const before = { x: enemy.x, y: enemy.y, navigation: JSON.stringify(enemy.navigationRuntime) };
  assert.equal(game.beginEnemyIntroductions(2), true);
  game.update(0.5);
  game.update(1);
  assert.deepEqual({ x: enemy.x, y: enemy.y, navigation: JSON.stringify(enemy.navigationRuntime) }, before);
});

test("Save v2 migration normalizes future arrays idempotently and never persists active Run state", () => {
  const game = loadGame();
  const legacyV2 = {
    version: 2,
    progression: { highestStage: 2, defeatedBosses: ["boss-1"], points: 37 },
    unlocks: { weapons: ["starter"], equipment: ["boots"] },
    statistics: { totalRuns: 4, totalKills: 12 }
  };
  const migrated = game.migrateSaveData(legacyV2);
  assert.equal(migrated.unlocks.deployables.length, 0);
  assert.equal(migrated.unlocks.summons.length, 0);
  assert.equal(migrated.progression.points, 37);
  assert.equal(JSON.stringify(game.migrateSaveData(migrated)), JSON.stringify(migrated));
  assert.equal(game.migrateSaveData(migrated), migrated);
  const storedV2 = JSON.stringify(migrated);
  const reloaded = loadGame({ "canva-war-save": storedV2 });
  assert.equal(JSON.stringify(reloaded.getSaveData()), storedV2);

  game.setSaveData(migrated);
  startGame(game);
  const stored = JSON.parse(game.storage.get("canva-war-save"));
  assert.deepEqual(Object.keys(stored).sort(), ["progression", "statistics", "unlocks", "version"]);
  assert.equal("runPhase" in stored, false);
  assert.equal("battlefieldId" in stored, false);
  assert.equal("player" in stored, false);
});

test("final regular-Wave completion is safe when bullet index greater than zero clears live combat arrays", () => {
  const game = loadGame(); startGame(game);
  game.startWave(4);
  const state = game.getState();
  state.encounterController.phase = game.continuousEncounter.PHASES.NORMAL;
  state.encounterController.waveProgressArmed = true;
  state.encounterController.target = 1;
  state.encounterController.progress = 0;
  game.enemies.length = 0;
  game.bullets.length = 0;
  const staleTarget = makeEnemy(game, "normal", { x: 300, y: 300, hp: 3, maxHp: 3, speed: 0 });
  const completingTarget = makeEnemy(game, "fast", { x: 100, y: 100, hp: 1, maxHp: 1, speed: 0 });
  game.enemies.push(staleTarget, completingTarget);
  game.bullets.push(makeBullet({ x: 300, y: 300 }), makeBullet({ x: 100, y: 100 }));

  assert.doesNotThrow(() => game.handleBulletEnemyCollisions());
  assert.equal(state.encounterController.progress, 1);
  assert.equal(state.encounterController.waveProgressArmed, false);
  assert.equal(game.getState().runPhase, "INTERMISSION");
  assert.equal(game.getRunSettlementState().securedCheckpoint.progress.completedWaves, 1);
  assert.equal(game.getSaveData().statistics.totalKills, 1);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.enemies.length, 0);
  assert.doesNotThrow(() => game.update(0));
  game.update(4);
  assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
  assert.equal(game.getState().hasBossSpawned, true);
});

test("non-final Wave completion terminates the projectile snapshot before stale hits", () => {
  const game = loadGame(); startGame(game);
  const state = game.getState();
  state.encounterController.phase = game.continuousEncounter.PHASES.NORMAL;
  state.encounterController.waveProgressArmed = true;
  state.encounterController.target = 1;
  state.encounterController.progress = 0;
  game.enemies.length = 0;
  game.bullets.length = 0;
  const staleTarget = makeEnemy(game, "normal", { x: 300, y: 300, hp: 3, maxHp: 3, speed: 0 });
  const completingTarget = makeEnemy(game, "fast", { x: 100, y: 100, hp: 1, maxHp: 1, speed: 0 });
  game.enemies.push(staleTarget, completingTarget);
  const staleBullet = makeBullet({ x: 300, y: 300 });
  game.bullets.push(staleBullet, makeBullet({ x: 100, y: 100 }));

  game.handleBulletEnemyCollisions();
  assert.equal(game.getState().stageRuntime.waveIndex, 1);
  assert.equal(game.getState().encounterController.phase, "WAVE_COMING");
  assert.equal(game.getSaveData().statistics.totalKills, 1);
  assert.equal(staleTarget.hp, 3);
  assert.equal(game.bullets.includes(staleBullet), true);
  assert.equal(game.getRunSettlementState().securedCheckpoint.progress.completedWaves, 1);
});

test("two-slot loadout caps at two and preserves independent cooldowns across Q switching", () => {
  const game = loadGame(); startGame(game);
  assert.deepEqual(Array.from(game.configureWeaponLoadout(["scatter", "piercer", "launcher"])),
    ["scatter", "piercer"]);
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.bullets.length, 5);
  const scatterCooldown = game.weaponSlots[0].runtime.timeUntilNextShot;
  assert.ok(scatterCooldown > 0);

  game.listeners.keydown({ key: "q", repeat: false, preventDefault() {} });
  assert.equal(game.activeWeaponSlotIndex, 1);
  assert.equal(game.weapon.id, "piercer");
  assert.equal(game.elements.slotARow.classList.contains("active"), false);
  assert.equal(game.elements.slotBRow.classList.contains("active"), true);
  assert.equal(game.weaponSlots[1].runtime.timeUntilNextShot, 0);
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.bullets.length, 6);
  game.updateWeaponRuntime(0.1);
  game.listeners.keydown({ key: "q", repeat: false, preventDefault() {} });
  assert.equal(game.activeWeaponSlotIndex, 0);
  closeTo(game.weaponRuntime.timeUntilNextShot, scatterCooldown - 0.1);
  assert.equal(game.elements.slotAValue.textContent, "Scatter");
  assert.equal(game.elements.slotBValue.textContent, "Piercer");
  assert.equal(game.elements.activeWeaponValue.textContent, "A: Scatter");
  assert.equal(game.elements.slotARow.classList.contains("active"), true);
  assert.equal(game.elements.slotBRow.classList.contains("active"), false);
});

test("a held trigger follows Q while each slot keeps its own attack timer", () => {
  const game = loadGame();
  startGame(game);
  game.configureWeaponLoadout(["starter", "scatter"]);
  pressPrimary(game);
  assert.equal(game.bullets.length, 1);
  assert.equal(game.switchActiveWeapon(), true);
  assert.equal(game.weaponSlots[0].runtime.attackHeld, false);
  assert.equal(game.weaponRuntime.attackHeld, true);
  game.updateWeaponRuntime(.01);
  assert.equal(game.bullets.length, 6);
  assert.equal(game.switchActiveWeapon(), true);
  game.updateWeaponRuntime(.01);
  assert.equal(game.bullets.length, 6);
  releasePrimary(game);
  game.updateWeaponRuntime(1);
  assert.equal(game.bullets.length, 6);
});

test("Burst fires exactly three deterministic shots and pending shots clean up on death and restart", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["burst"]);
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.bullets.length, 1);
  assert.equal(game.weaponRuntime.burstShotsRemaining, 2);
  game.updateWeaponRuntime(0.109);
  assert.equal(game.bullets.length, 1);
  game.updateWeaponRuntime(0.001);
  assert.equal(game.bullets.length, 2);
  game.updateWeaponRuntime(0.11);
  assert.equal(game.bullets.length, 3);
  assert.equal(game.weaponRuntime.burstShotsRemaining, 0);

  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.weaponRuntime.burstShotsRemaining, 2);
  game.player.hp = 1;
  game.enemies.push(makeEnemy(game, "normal", { x: game.player.x, y: game.player.y,
    hp: 3, maxHp: 3, lifecycle: "ACTIVE" }));
  game.handlePlayerEnemyCollisions();
  assert.equal(game.getState().isGameOver, true);
  assert.equal(game.weaponRuntime.burstShotsRemaining, 0);
  game.listeners["resultsReturnButton:click"]();
  game.startGameplay();
  assert.equal(game.weaponSlots.length, 1);
  assert.equal(game.weapon.id, "starter");
  assert.equal(game.weaponRuntime.burstShotsRemaining, 0);
});

function executionBuild({ doubleTap = false } = {}) {
  return { sharedUpgrades: { "heavy-shot": 2, "rapid-fire": doubleTap ? 2 : 0 },
    weaponModsByWeaponId: { burst: { "tight-cadence": 2 } },
    weaponEvolutionByWeaponId: { burst: "execution-protocol" },
    discoveredCombos: doubleTap ? ["double-tap"] : [] };
}

function resolveBurstPattern(pattern, { doubleTap = false } = {}) {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["burst"]);
  game.setBuildState(executionBuild({ doubleTap }));
  const targets = {
    A: makeEnemy(game, "tank", { runtimeId: 901, x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 }),
    B: makeEnemy(game, "tank", { runtimeId: 902, x: 300, y: 100, hp: 100, maxHp: 100, speed: 0 })
  };
  game.enemies.push(targets.A, targets.B);
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  pattern.forEach((key, index) => {
    if (index > 0) game.updateWeaponRuntime(0.06);
    const bullet = game.bullets.at(-1);
    if (key === "miss") {
      Object.assign(bullet, { x: 1595, y: 1190, directionX: 1, directionY: 0 });
      game.updateBullets(0.1);
    } else {
      Object.assign(bullet, { x: targets[key].x, y: targets[key].y });
      game.handleBulletEnemyCollisions();
    }
  });
  return { game, targets };
}

test("Execution Protocol is sequence-local and doubles exactly Shot 3 on A-A-A only", () => {
  const execution = resolveBurstPattern(["A", "A", "A"]);
  assert.equal(execution.targets.A.hp, 84);
  assert.equal(execution.game.weaponEffects.filter(effect => effect.kind === "execution").length, 1);
  assert.equal(execution.game.weaponRuntime.pendingBurstFollowups.length, 0);

  for (const pattern of [["A", "B", "A"], ["A", "A", "B"], ["miss", "A", "A"]]) {
    const result = resolveBurstPattern(pattern);
    assert.equal(result.game.weaponEffects.some(effect => effect.kind === "execution"), false,
      `${pattern.join("-")} must not execute`);
  }
});

test("Burst target history does not leak between sequences or from another Weapon", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["burst", "starter"]);
  game.setBuildState(executionBuild());
  const target = makeEnemy(game, "tank", { runtimeId: 903, x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 });
  game.enemies.push(target);
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  let bullet = game.bullets.at(-1);
  Object.assign(bullet, { x: 1595, y: 1190, directionX: 1, directionY: 0 });
  game.updateBullets(0.1);

  game.activateWeaponSlot(1);
  pressPrimary(game); releasePrimary(game);
  bullet = game.bullets.find(candidate => candidate.weaponId === "starter");
  Object.assign(bullet, { x: target.x, y: target.y });
  game.handleBulletEnemyCollisions();

  game.updateWeaponRuntime(0.06);
  bullet = game.bullets.find(candidate => candidate.burstShotIndex === 2);
  Object.assign(bullet, { x: target.x, y: target.y });
  game.handleBulletEnemyCollisions();
  game.updateWeaponRuntime(0.06);
  bullet = game.bullets.find(candidate => candidate.burstShotIndex === 3);
  Object.assign(bullet, { x: target.x, y: target.y });
  game.handleBulletEnemyCollisions();
  assert.equal(game.weaponEffects.some(effect => effect.kind === "execution"), false);

  game.activateWeaponSlot(0);
  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game); releasePrimary(game);
  for (const [index, position] of [[1, target], [2, target], [3, { x: 300, y: 100 }]]) {
    if (index > 1) game.updateWeaponRuntime(0.06);
    bullet = game.bullets.find(candidate => candidate.burstSequenceId === game.weaponRuntime.burstAttackId &&
      candidate.burstShotIndex === index) || game.bullets.at(-1);
    Object.assign(bullet, { x: position.x, y: position.y });
    game.handleBulletEnemyCollisions();
  }
  assert.equal(game.weaponEffects.some(effect => effect.kind === "execution"), false);
});

test("Double Tap waits 0.06 simulation seconds, deals normal damage, and cannot recurse", () => {
  const { game, targets } = resolveBurstPattern(["A", "A", "A"], { doubleTap: true });
  assert.equal(targets.A.hp, 84);
  assert.equal(game.weaponRuntime.pendingBurstFollowups.length, 1);
  assert.equal(game.weaponEffects.filter(effect => effect.kind === "execution").length, 1);
  game.updateWeaponRuntime(0.059);
  assert.equal(game.bullets.length, 0);
  game.updateWeaponRuntime(0.001);
  assert.equal(game.bullets.length, 1);
  const followup = game.bullets[0];
  assert.equal(followup.burstFollowup, true);
  assert.equal(followup.damage, 4);
  Object.assign(followup, { x: targets.A.x, y: targets.A.y });
  game.handleBulletEnemyCollisions();
  assert.equal(targets.A.hp, 80);
  game.updateWeaponRuntime(0.2);
  assert.equal(game.weaponRuntime.pendingBurstFollowups.length, 0);
  assert.equal(game.bullets.length, 0);
});

test("committed Burst completes after switching while inactive Burst cannot initiate and cooldown persists", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["burst", "launcher"]);
  game.setBuildState({ weaponModsByWeaponId: { burst: { "tight-cadence": 2 } } });
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  const burstRuntime = game.weaponSlots[0].runtime;
  const cooldown = burstRuntime.timeUntilNextShot;
  game.activateWeaponSlot(1);
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.weapon.id, "launcher");
  assert.equal(game.bullets.filter(bullet => bullet.weaponId === "burst").length, 1);
  game.updateWeaponRuntime(0.06);
  game.updateWeaponRuntime(0.06);
  assert.equal(game.bullets.filter(bullet => bullet.weaponId === "burst").length, 3);
  assert.equal(burstRuntime.burstShotsRemaining, 0);
  closeTo(burstRuntime.timeUntilNextShot, cooldown - 0.12);
  assert.equal(game.weaponSlots[1].runtime.burstShotsRemaining, 0);
  game.activateWeaponSlot(0);
  const bulletCount = game.bullets.length;
  pressPrimary(game); releasePrimary(game);
  assert.equal(game.bullets.length, bulletCount);
});

test("Burst timers freeze in formal pauses and cleanup is slot-scoped and idempotent", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["burst", "launcher"]);
  game.setBuildState(executionBuild({ doubleTap: true }));
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  const burstRuntime = game.weaponSlots[0].runtime;
  const timer = burstRuntime.burstShotTimer;
  game.setState({ isChoosingUpgrade: true });
  game.update(0.5);
  closeTo(burstRuntime.burstShotTimer, timer);
  game.setState({ isChoosingUpgrade: false });
  game.openBuildDetail();
  game.update(0.5);
  closeTo(burstRuntime.burstShotTimer, timer);
  game.closeBuildDetail();
  game.setState({ runPhase: "INTRODUCTION_ACTIVE" });
  game.update(0.5);
  closeTo(burstRuntime.burstShotTimer, timer);
  game.setState({ runPhase: "WAVE_ACTIVE" });
  game.updateWeaponRuntime(timer);
  assert.equal(burstRuntime.burstShotsRemaining, 1);

  const launcherRuntime = game.weaponSlots[1].runtime;
  launcherRuntime.timeUntilNextShot = 0.37;
  assert.equal(game.replaceWeaponSlot(0, "starter"), true);
  assert.equal(burstRuntime.disposed, true);
  assert.equal(burstRuntime.burstShotsRemaining, 0);
  assert.equal(burstRuntime.pendingBurstFollowups.length, 0);
  assert.equal(game.weaponSlots[1].runtime, launcherRuntime);
  assert.equal(launcherRuntime.timeUntilNextShot, 0.37);
  assert.equal(game.replaceWeaponSlot(0, "starter"), false);
});

test("Level-Up and Build Detail freeze Double Tap, while death, Run end, and restart cancel it", () => {
  const paused = resolveBurstPattern(["A", "A", "A"], { doubleTap: true }).game;
  const runtime = paused.weaponRuntime;
  paused.setState({ isChoosingUpgrade: true });
  paused.update(0.2);
  closeTo(runtime.pendingBurstFollowups[0].delayRemaining, 0.06);
  paused.setState({ isChoosingUpgrade: false });
  paused.openBuildDetail();
  paused.update(0.2);
  closeTo(runtime.pendingBurstFollowups[0].delayRemaining, 0.06);
  paused.closeBuildDetail();
  paused.updateWeaponRuntime(0.06);
  assert.equal(paused.bullets.some(bullet => bullet.burstFollowup), true);

  const death = resolveBurstPattern(["A", "A", "A"], { doubleTap: true }).game;
  const deathRuntime = death.weaponRuntime;
  death.player.hp = 1;
  death.enemies.push(makeEnemy(death, "normal", { x: death.player.x, y: death.player.y,
    hp: 10, maxHp: 10, damage: 1, lifecycle: "ACTIVE" }));
  death.handlePlayerEnemyCollisions();
  assert.equal(death.getState().isGameOver, true);
  assert.equal(deathRuntime.pendingBurstFollowups.length, 0);
  death.updateWeaponRuntime(1);
  assert.equal(death.bullets.some(bullet => bullet.burstFollowup), false);
  death.resetGame();
  assert.equal(death.weaponRuntime.pendingBurstFollowups.length, 0);

  const ended = resolveBurstPattern(["A", "A", "A"], { doubleTap: true }).game;
  ended.settleRun("abandon");
  assert.equal(ended.weaponRuntime.pendingBurstFollowups.length, 0);
});

test("Burst playtest route uses real rewards to unlock Execution Protocol then discover Double Tap", () => {
  const game = loadGame({}, { search: "?playtest=1" }); startGame(game);
  game.configureWeaponLoadout(["burst", "launcher"]);
  const expectedChoices = ["tight-cadence", "tight-cadence", "heavy-shot", "heavy-shot",
    "execution-protocol", "rapid-fire", "rapid-fire"];
  for (const rewardId of expectedChoices) {
    game.listeners["playtestBuildDemoButton:click"]();
    assert.deepEqual(Array.from(game.currentUpgradeChoices, reward => reward.id), [rewardId]);
    game.chooseUpgrade("1");
  }
  assert.equal(game.buildState.weaponEvolutionByWeaponId.burst, "execution-protocol");
  assert.deepEqual(Array.from(game.buildState.discoveredCombos), ["double-tap"]);
  assert.equal(game.elements.comboNotification.textContent, "COMBO DISCOVERED — DOUBLE TAP");
  game.openBuildDetail();
  const detailText = game.elements.buildDetailContent.textContent;
  assert.match(detailText, /Tight CadenceRANK II/);
  assert.match(detailText, /Execution ProtocolRANK I/);
  assert.match(detailText, /Double Tap/);
});

test("Launcher explosion hits nearby enemies once each and Arc Blade remains frontal", () => {
  const launcher = loadGame(); startGame(launcher);
  launcher.configureWeaponLoadout(["launcher"]);
  launcher.setMouse(launcher.player.x + 300, launcher.player.y);
  pressPrimary(launcher); releasePrimary(launcher);
  const rocket = launcher.bullets[0];
  rocket.x = 100; rocket.y = 100;
  const nearby = [
    makeEnemy(launcher, "normal", { x: 100, y: 100, hp: 5, maxHp: 5, speed: 0 }),
    makeEnemy(launcher, "fast", { x: 150, y: 100, hp: 5, maxHp: 5, speed: 0 })
  ];
  launcher.enemies.push(...nearby);
  launcher.handleBulletEnemyCollisions();
  assert.deepEqual(nearby.map(enemy => enemy.hp), [3, 3]);
  launcher.handleBulletEnemyCollisions();
  assert.deepEqual(nearby.map(enemy => enemy.hp), [3, 3]);
  assert.equal(launcher.bullets.includes(rocket), false);

  const blade = loadGame(); startGame(blade);
  blade.configureWeaponLoadout(["arc-blade"]);
  blade.player.x = 400; blade.player.y = 300;
  blade.setMouse(800, 320);
  const front = makeEnemy(blade, "normal", { x: 475, y: 300, hp: 4, maxHp: 4, speed: 0 });
  const back = makeEnemy(blade, "normal", { x: 325, y: 300, hp: 4, maxHp: 4, speed: 0 });
  blade.enemies.push(front, back);
  pressPrimary(blade); releasePrimary(blade);
  assert.equal(front.hp, 2);
  assert.equal(back.hp, 4);
  assert.equal(blade.bullets.length, 0);
  assert.equal(blade.weaponEffects.filter(effect => effect.kind === "arc").length, 1);
});

test("Scatter projectiles carry a short range and Launcher and Arc Blade can damage the Boss", () => {
  const scatter = loadGame(); startGame(scatter);
  scatter.configureWeaponLoadout(["scatter"]);
  scatter.setMouse(scatter.player.x + 300, scatter.player.y);
  pressPrimary(scatter); releasePrimary(scatter);
  assert.deepEqual(Array.from(scatter.bullets, projectile => projectile.remainingRange), [260, 260, 260, 260, 260]);
  scatter.updateBullets(1);
  assert.equal(scatter.bullets.length, 0);

  const launcher = loadGame(); startGame(launcher);
  launcher.configureWeaponLoadout(["launcher"]);
  launcher.startBossEncounter();
  launcher.setMouse(launcher.player.x + 300, launcher.player.y);
  pressPrimary(launcher); releasePrimary(launcher);
  const rocket = launcher.bullets[0];
  Object.assign(launcher.getState().boss, { x: 100, y: 100, hp: 100 });
  Object.assign(rocket, { x: 100, y: 100 });
  launcher.handleBulletBossCollisions();
  assert.equal(launcher.getState().boss.hp, 98);
  assert.equal(launcher.weaponEffects.some(effect => effect.kind === "explosion"), true);

  const blade = loadGame(); startGame(blade);
  blade.configureWeaponLoadout(["arc-blade"]);
  blade.startBossEncounter();
  blade.player.x = 400; blade.player.y = 300;
  Object.assign(blade.getState().boss, { x: 475, y: 285, hp: 100 });
  blade.setMouse(800, 320);
  pressPrimary(blade); releasePrimary(blade);
  assert.equal(blade.getState().boss.hp, 98);
});

test("Launcher Cluster Shell ranks create exactly two then three non-recursive secondary explosions", () => {
  for (const [rank, expected] of [[1, 2], [2, 3]]) {
    const game = loadGame(); startGame(game);
    game.configureWeaponLoadout(["launcher"]);
    game.setBuildState({ weaponModsByWeaponId: { launcher: { "cluster-shell": rank } } });
    game.setMouse(game.player.x + 300, game.player.y);
    pressPrimary(game); releasePrimary(game);
    const rocket = game.bullets[0];
    Object.assign(rocket, { x: 100, y: 100 });
    const target = makeEnemy(game, "tank", { x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 });
    game.enemies.push(target);
    game.handleBulletEnemyCollisions();
    assert.equal(game.weaponEffects.filter(effect => effect.effectKind === "primary").length, 1);
    assert.equal(game.weaponEffects.filter(effect => effect.effectKind === "cluster").length, expected);
    const effectCount = game.weaponEffects.length;
    game.handleBulletEnemyCollisions();
    assert.equal(game.weaponEffects.length, effectCount);
    assert.equal(game.bullets.length, 0);
    assert.equal(game.pendingLauncherEffects.length, 0);
  }
});

test("Siege Bloom uses resolved Player Damage, exact delay, original center, and one hit per event", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["launcher"]);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2 },
    weaponModsByWeaponId: { launcher: { "cluster-shell": 2 } },
    weaponEvolutionByWeaponId: { launcher: "siege-bloom" } });
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  const rocket = game.bullets[0];
  assert.equal(rocket.damage, 4);
  Object.assign(rocket, { x: 100, y: 100 });
  const impactCenter = { x: rocket.x + rocket.width / 2, y: rocket.y + rocket.height / 2 };
  const target = makeEnemy(game, "tank", { x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 });
  game.enemies.push(target, target);
  game.handleBulletEnemyCollisions();
  assert.equal(target.hp, 84);
  assert.equal(game.pendingLauncherEffects.length, 1);
  assert.equal(game.bullets.includes(rocket), false);
  game.updateWeaponRuntime(0.44);
  assert.equal(game.pendingLauncherEffects.length, 1);
  assert.equal(target.hp, 84);
  game.updateWeaponRuntime(0.01);
  assert.equal(game.pendingLauncherEffects.length, 0);
  assert.equal(target.hp, 80);
  const bloom = game.weaponEffects.find(effect => effect.effectKind === "siege-bloom");
  assert.deepEqual({ x: bloom.x, y: bloom.y }, impactCenter);
  assert.equal(bloom.radius, 120);
});

test("committed Siege Bloom survives weapon switching and projectile cleanup but not Run cleanup", () => {
  const game = loadGame(); startGame(game);
  game.configureWeaponLoadout(["launcher", "starter"]);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2 },
    weaponModsByWeaponId: { launcher: { "cluster-shell": 2 } },
    weaponEvolutionByWeaponId: { launcher: "siege-bloom" } });
  game.setMouse(game.player.x + 300, game.player.y);
  pressPrimary(game); releasePrimary(game);
  Object.assign(game.bullets[0], { x: 100, y: 100 });
  game.enemies.push(makeEnemy(game, "tank", { x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 }));
  game.handleBulletEnemyCollisions();
  assert.equal(game.pendingLauncherEffects.length, 1);
  assert.equal(game.bullets.length, 0);
  game.activateWeaponSlot(1);
  assert.equal(game.weapon.id, "starter");
  assert.equal(game.buildState.weaponModsByWeaponId.launcher["cluster-shell"], 2);
  assert.deepEqual(Object.keys(game.buildState.weaponModsByWeaponId), ["launcher"]);
  game.updatePendingLauncherEffects(0.45);
  assert.equal(game.weaponEffects.some(effect => effect.effectKind === "siege-bloom"), true);

  game.activateWeaponSlot(0);
  game.weaponRuntime.timeUntilNextShot = 0;
  pressPrimary(game); releasePrimary(game);
  Object.assign(game.bullets[0], { x: 100, y: 100 });
  game.handleBulletEnemyCollisions();
  assert.equal(game.pendingLauncherEffects.length, 1);
  game.settleRun("death");
  assert.equal(game.pendingLauncherEffects.length, 0);
  game.resetGame();
  assert.equal(game.pendingLauncherEffects.length, 0);
});

test("Chain Reaction preserves cluster count and damage while concentrating runtime geometry to 0.6D", () => {
  const impact = combo => {
    const game = loadGame(); startGame(game);
    game.configureWeaponLoadout(["launcher"]);
    game.setBuildState({ sharedUpgrades: { "heavy-shot": 2 },
      weaponModsByWeaponId: { launcher: { "cluster-shell": 2 } },
      weaponEvolutionByWeaponId: { launcher: "siege-bloom" },
      passives: { vitality: 2 }, discoveredCombos: combo ? ["chain-reaction"] : [] });
    game.setMouse(game.player.x + 300, game.player.y);
    pressPrimary(game); releasePrimary(game);
    const rocket = game.bullets[0];
    Object.assign(rocket, { x: 100, y: 100 });
    const center = { x: rocket.x + rocket.width / 2, y: rocket.y + rocket.height / 2 };
    const target = makeEnemy(game, "tank", { x: 100, y: 100, hp: 100, maxHp: 100, speed: 0 });
    game.enemies.push(target);
    game.handleBulletEnemyCollisions();
    const clusters = game.weaponEffects.filter(effect => effect.effectKind === "cluster");
    return { count: clusters.length, damage: 100 - target.hp,
      distances: clusters.map(effect => Math.hypot(effect.x - center.x, effect.y - center.y)) };
  };
  const normal = impact(false), chain = impact(true);
  assert.equal(normal.count, 3);
  assert.equal(chain.count, 3);
  assert.equal(normal.damage, chain.damage);
  normal.distances.forEach(distance => closeTo(distance, 80));
  chain.distances.forEach(distance => closeTo(distance, 48));
});

test("Launcher Build Detail and playtest route use production reward and Combo discovery logic", () => {
  const game = loadGame({}, { search: "?playtest=1" }); startGame(game);
  game.configureWeaponLoadout(["launcher", "starter"]);
  game.openBuildDetail();
  const undiscoveredCombos = game.elements.buildDetailContent.children.find(section => section.dataset.section === "combos");
  assert.match(undiscoveredCombos.textContent, /No Combos discovered/);
  game.closeBuildDetail();
  const expectedChoices = ["cluster-shell", "cluster-shell", "heavy-shot", "heavy-shot",
    "siege-bloom", "vitality", "vitality"];
  for (const rewardId of expectedChoices) {
    game.listeners["playtestBuildDemoButton:click"]();
    assert.deepEqual(Array.from(game.currentUpgradeChoices, reward => reward.id), [rewardId]);
    game.chooseUpgrade("1");
  }
  assert.equal(game.buildState.weaponEvolutionByWeaponId.launcher, "siege-bloom");
  assert.deepEqual(Array.from(game.buildState.discoveredCombos), ["chain-reaction"]);
  assert.equal(game.elements.comboNotification.textContent, "COMBO DISCOVERED — CHAIN REACTION");
  game.openBuildDetail();
  const detailText = game.elements.buildDetailContent.textContent;
  assert.match(detailText, /Cluster ShellRANK II/);
  assert.match(detailText, /Siege BloomRANK I/);
  assert.match(detailText, /Chain Reaction/);
});

test("Piercer playtest route uses ranked cards, legal Rail Array, hidden discovery, and Build Detail", () => {
  const game = loadGame({}, { search: "?playtest=1" }); startGame(game);
  game.configureWeaponLoadout(["piercer", "starter"]);
  const expectedChoices = ["deep-bore", "deep-bore", "split-shot", "split-shot",
    "rail-array", "heavy-shot", "heavy-shot"];
  for (let index = 0; index < expectedChoices.length; index++) {
    game.listeners["playtestBuildDemoButton:click"]();
    assert.deepEqual(Array.from(game.currentUpgradeChoices, reward => reward.id), [expectedChoices[index]]);
    if (index === 0) assert.equal(game.elements.upgradeChoices.children[0].children[1].textContent, "Pierce 4 → 5");
    if (index === 1) assert.equal(game.elements.upgradeChoices.children[0].children[1].textContent, "Pierce 5 → 6");
    game.chooseUpgrade("1");
    if (index < expectedChoices.length - 1) {
      assert.equal(game.buildState.discoveredCombos.includes("kinetic-cascade"), false);
    }
  }
  assert.equal(game.buildState.weaponEvolutionByWeaponId.piercer, "rail-array");
  assert.deepEqual(Array.from(game.buildState.discoveredCombos), ["kinetic-cascade"]);
  assert.equal(game.elements.comboNotification.textContent, "COMBO DISCOVERED — KINETIC CASCADE");
  game.openBuildDetail();
  const detailText = game.elements.buildDetailContent.textContent;
  assert.match(detailText, /Deep BoreRANK II/);
  assert.match(detailText, /Rail ArrayRANK I/);
  assert.match(detailText, /Kinetic Cascade/);
});

test("Preparation is the only pre-Run loadout authority and Shop uses real ownership", () => {
  const production = loadGame();
  production.listeners["playButton:click"]();
  assert.equal(production.getCurrentView(), "preparation");
  assert.equal(production.getState().isGameStarted, false);
  assert.equal(production.elements.playtestMetaTools.hidden, true);
  production.listeners["deployButton:click"]();
  assert.deepEqual(Array.from(production.weaponSlots, slot => slot.weaponId), ["starter"]);

  const playtest = loadGame({}, { search: "?playtest=1" });
  assert.equal(playtest.elements.playtestMetaTools.hidden, false);
  playtest.listeners["playButton:click"]();
  playtest.listeners["preparationSlotA:change"]({ target: { value: "scatter" } });
  assert.equal(playtest.elements.preparationSlotA.value, "starter");
  playtest.listeners["testPointsButton:click"]();
  assert.equal(playtest.getSaveData().progression.points, 500);
  playtest.listeners["shopButton:click"]();
  const buy = playtest.elements.shopWeaponList.children.find(card => card.textContent.includes("Scatter")).children.at(-1);
  buy.click();
  assert.equal(playtest.getSaveData().progression.points, 400);
  assert.deepEqual(Array.from(playtest.getSaveData().unlocks.weapons), ["starter", "scatter"]);
  playtest.listeners["playButton:click"]();
  playtest.listeners["preparationSlotA:change"]({ target: { value: "scatter" } });
  playtest.listeners["preparationSlotB:change"]({ target: { value: "scatter" } });
  assert.equal(playtest.elements.preparationSlotB.value, "");
  playtest.listeners["deployButton:click"]();
  assert.deepEqual(Array.from(playtest.weaponSlots, slot => slot.weaponId), ["scatter"]);
});

test("Stage Reward shell is empty by default and accepts only presentation card data", () => {
  const game = loadGame({}, { search: "?playtest=1" });
  game.renderStageRewardPreview();
  assert.equal(game.elements.stageRewardPreviewContext.textContent, "STAGE CONTEXT UNCONFIGURED");
  assert.match(game.elements.stageRewardPreviewCards.textContent, /UNCONFIGURED TEMPLATE/);
  assert.equal(game.elements.stageRewardPreviewCards.children.length, 1);

  const cards = [1, 2, 3, 4].map(index => ({ title: `Synthetic card ${index}`,
    description: `Layout text ${index}`, visualLabel: "UI-ONLY SAMPLE" }));
  for (const count of [1, 2, 4]) {
    game.renderStageRewardPreview({ stageLabel: "Synthetic context", description: "Layout check only",
      cards: cards.slice(0, count) });
    assert.equal(game.elements.stageRewardPreviewCards.children.length, count);
    assert.equal(game.elements.stageRewardPreviewCards.children[0].tagName, "ARTICLE");
    assert.equal(game.elements.stageRewardPreviewCards.children.at(-1).textContent,
      `UI-ONLY SAMPLESynthetic card ${count}Layout text ${count}`);
  }
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.storage.has("canva-war-save"), false);
});

test("Stage Reward preview opens only from playtest Hub, closes with focus restored, and changes no game state", () => {
  const production = loadGame();
  assert.equal(production.elements.stageRewardPreviewButton.hidden, true);
  assert.equal(production.showView("stageRewardPreview"), false);
  production.listeners["stageRewardPreviewButton:click"]();
  assert.equal(production.getCurrentView(), "hub");

  let randomCalls = 0;
  const game = loadGame({}, { search: "?playtest=1", random: () => { randomCalls++; return 0.25; } });
  const saveBefore = JSON.stringify(game.getSaveData());
  const storageBefore = JSON.stringify([...game.storage]);
  const phaseBefore = game.getState().runPhase;
  const scoreBefore = game.getState().score;
  const settlementBefore = game.getRunSettlementState();
  const randomBefore = randomCalls;
  assert.equal(game.getPlaytestTelemetry(), null);
  assert.equal(game.elements.stageRewardPreviewButton.hidden, false);
  game.listeners["stageRewardPreviewButton:click"]();
  assert.equal(game.getCurrentView(), "stageRewardPreview");
  assert.equal(game.elements.hubView.hidden, true);
  assert.equal(game.elements.stageRewardPreviewView.hidden, false);
  assert.equal(game.getActiveElement(), game.elements.stageRewardPreviewTitle);
  assert.equal(game.showView("stageRewardPreview"), false);
  game.update(30);
  game.listeners["stageRewardPreviewClose:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.elements.stageRewardPreviewView.hidden, true);
  assert.equal(game.getActiveElement(), game.elements.stageRewardPreviewButton);
  assert.equal(JSON.stringify(game.getSaveData()), saveBefore);
  assert.equal(JSON.stringify([...game.storage]), storageBefore);
  assert.equal(game.getState().runPhase, phaseBefore);
  assert.equal(game.getState().score, scoreBefore);
  assert.equal(game.getRunSettlementState(), settlementBefore);
  assert.equal(game.getLastSettlement(), null);
  assert.equal(game.getPlaytestTelemetry(), null);
  assert.equal(randomCalls, randomBefore);
});

test("visible meta navigation and real clicks preserve one Shop purchase through Armory and Preparation", () => {
  const game = loadGame({}, { search: "?playtest=1" });
  assert.equal(game.elements.hubPoints.textContent, "0");
  game.listeners["testPointsButton:click"]();
  assert.equal(game.getSaveData().progression.points, 500);
  assert.equal(game.elements.hubPoints.textContent, "500");
  assert.deepEqual(Array.from(game.getSaveData().unlocks.weapons), ["starter"]);

  game.listeners["shopButton:click"]();
  const scatterCard = game.elements.shopWeaponList.children.find(card => card.textContent.includes("Scatter"));
  const buy = scatterCard.children.at(-1);
  buy.click();
  buy.click();
  assert.equal(game.getSaveData().progression.points, 400);
  assert.deepEqual(Array.from(game.getSaveData().unlocks.weapons), ["starter", "scatter"]);
  const purchased = game.elements.shopWeaponList.children.find(card => card.textContent.includes("Scatter"));
  assert.equal(purchased.children.at(-1).textContent, "OWNED");
  assert.match(game.elements.shopFeedback.textContent, /Scatter purchased/);
  game.listeners["shopBackButton:click"]();
  assert.equal(game.getCurrentView(), "hub");

  game.listeners["armoryButton:click"]();
  const scatterReference = game.elements.armoryWeaponList.children.find(button => button.textContent === "Scatter");
  scatterReference.click();
  assert.match(game.elements.armoryDetail.textContent, /Scatter/);
  assert.match(game.elements.armoryDetail.textContent, /COMBOS\?\?\?/);
  assert.doesNotMatch(game.elements.armoryDetail.textContent, /Crossfire/);
  game.listeners["armoryBackButton:click"]();

  game.listeners["playButton:click"]();
  assert.match(game.elements.preparationSlotA.textContent, /Starter/);
  assert.match(game.elements.preparationSlotA.textContent, /Scatter/);
  game.listeners["preparationSlotB:change"]({ target: { value: "scatter" } });
  game.listeners["preparationBackButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
  assert.equal(game.getState().isGameStarted, false);
  game.listeners["playButton:click"]();
  assert.equal(game.elements.preparationSlotB.value, "scatter");
});

test("Armory renders complete canonical references for all six owned Weapons", () => {
  const game = loadGame();
  const save = game.createDefaultSaveData();
  save.unlocks.weapons = ["starter", "scatter", "piercer", "burst", "launcher", "arc-blade"];
  game.setSaveData(save);
  game.listeners["armoryButton:click"]();

  const expectations = {
    Starter: ["Precise generalist", "Base damage2", "Attack rate4 / second", "HOW IT WORKS",
      "No Weapon-specific Mod", "No Weapon-specific Evolution", "Rapid Fire", "Split Shot",
      "No Combo is currently defined"],
    Scatter: ["Close-range fan", "Base damage2", "Projectiles5", "Adjacent spacing14°", "Maximum travel260 px",
      "Wide Pattern", "RANK 2Pellet spacing +6°", "Saturation Volley",
      "Wide Pattern Rank 2 + Split Shot Rank 2", "COMBOS???"],
    Piercer: ["Line penetrator", "Base damage2", "Projectile speed720 px / second", "Additional pierces4",
      "end on the fifth distinct target", "Deep Bore", "RANK 2+2 Pierce", "Rail Array",
      "Deep Bore Rank 2 + Split Shot Rank 2", "COMBOS???"],
    Burst: ["Committed precision volley", "Base damage2", "Shots per Burst3", "Internal shot spacing0.110 seconds",
      "commits all three shots", "Tight Cadence", "RANK 2Internal spacing 0.085s → 0.060s",
      "Execution Protocol", "Tight Cadence Rank 2 + Heavy Shot Rank 2", "COMBOS???"],
    Launcher: ["Impact area damage", "Base damage2", "Attack rate0.8 / second", "Explosion radius80 px",
      "blocking Battlefield geometry", "Cluster Shell", "RANK 2Increases to 3 cluster explosions",
      "Siege Bloom", "Cluster Shell Rank 2 + Heavy Shot Rank 2", "COMBOS???"],
    "Arc Blade": ["Close-range sweep", "Sweep range105 px", "Sweep half-angle55°",
      "no projectile is created", "Wide Arc", "RANK 2+20° sweep half-angle",
      "Cyclone Blade", "Wide Arc Rank 2 + Rapid Fire Rank 2", "COMBOS???"]
  };

  for (const [weaponName, fragments] of Object.entries(expectations)) {
    const button = game.elements.armoryWeaponList.children.find(item => item.textContent === weaponName);
    assert.ok(button, `${weaponName} appears in the owned Weapon list`);
    button.click();
    const text = game.elements.armoryDetail.textContent;
    for (const fragment of fragments) assert.match(text, new RegExp(fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(text, /BASE ATTACK/);
    assert.match(text, /COMPATIBLE SHARED UPGRADES/);
  }
});

test("Armory hides locked Weapon and Combo identities until their real unlock states allow them", () => {
  const locked = loadGame();
  locked.listeners["armoryButton:click"]();
  assert.equal(locked.elements.armoryWeaponList.children.length, 12);
  assert.equal(locked.elements.armoryWeaponList.children.filter(button => /^STAGE /.test(button.textContent)).length, 6);
  assert.equal(locked.elements.armoryWeaponList.children.filter(button => button.textContent === "???").length, 5);
  assert.doesNotMatch(locked.elements.armoryWeaponList.textContent, /Scatter|Piercer|Burst|Launcher|Arc Blade/);

  const game = loadGame();
  const save = game.createDefaultSaveData();
  save.unlocks.weapons = ["starter", "scatter"];
  game.setSaveData(save);
  game.listeners["armoryButton:click"]();
  const scatter = game.elements.armoryWeaponList.children.find(button => button.textContent === "Scatter");
  scatter.click();
  const hiddenText = game.elements.armoryDetail.textContent;
  assert.match(hiddenText, /COMBOS\?\?\?/);
  assert.doesNotMatch(hiddenText, /Crossfire|four-target|Rapid Fire Rank 2/);

  save.unlocks.combos = ["crossfire"];
  game.setSaveData(save);
  scatter.click();
  const discoveredText = game.elements.armoryDetail.textContent;
  assert.match(discoveredText, /Crossfire/);
  assert.match(discoveredText, /Saturation Volley \+ Rapid Fire Rank 2/);
  assert.match(discoveredText, /four-target Scatter volley readies one interleaved follow-up fan/);
});

test("every reachable secondary view returns through visible product navigation", () => {
  const game = loadGame();
  for (const [open, back, view] of [
    ["playButton:click", "preparationBackButton:click", "preparation"],
    ["shopButton:click", "shopBackButton:click", "shop"],
    ["armoryButton:click", "armoryBackButton:click", "armory"],
    ["equipmentButton:click", "equipmentBackButton:click", "equipment"],
    ["archiveButton:click", "archiveBackButton:click", "archive"],
    ["deployablesButton:click", "deployablesBackButton:click", "deployables"]
  ]) {
    game.listeners[open]();
    assert.equal(game.getCurrentView(), view);
    game.listeners[back]();
    assert.equal(game.getCurrentView(), "hub");
    assert.equal(game.getState().isGameStarted, false);
  }
  game.listeners["archiveButton:click"]();
  game.listeners["enemyCodexButton:click"]();
  assert.equal(game.getCurrentView(), "codex");
  game.listeners["codexBackButton:click"]();
  assert.equal(game.getCurrentView(), "archive");
  game.listeners["archiveBackButton:click"]();
  assert.equal(game.getCurrentView(), "hub");
});

function shopAction(game, name) {
  const card = game.elements.shopWeaponList.children.find(row => row.textContent.startsWith(name));
  return card.children.at(-1);
}

test("normal Shop grants one free weapon, persists ownership and keeps test Points disabled", () => {
  const game = loadGame();
  game.listeners["testPointsButton:click"]();
  assert.equal(game.getSaveData().progression.points, 0);
  assert.equal(game.elements.playtestMetaTools.hidden, true);
  game.listeners["shopButton:click"]();
  assert.equal(shopAction(game, "Starter").textContent, "OWNED");
  assert.equal(game.elements.shopWeaponList.children.filter(row => row.textContent.includes("CLAIM")).length, 5);
  shopAction(game, "Counter Plate").click();
  assert.equal(game.getSaveData().unlocks.equipment.length, 0);
  assert.match(game.elements.shopFeedback.textContent, /8 more Points/);
  shopAction(game, "Arc Blade").click();
  assert.equal(shopAction(game, "Arc Blade").textContent, "OWNED");
  assert.equal(game.getSaveData().progression.points, 0);
  assert.deepEqual(Array.from(game.getSaveData().unlocks.weapons), ["starter", "arc-blade"]);
  const reloaded = loadGame(Object.fromEntries(game.storage));
  reloaded.listeners["shopButton:click"]();
  assert.doesNotMatch(reloaded.elements.shopWeaponList.textContent, /CLAIM/);
  shopAction(reloaded, "Burst").click();
  assert.match(reloaded.elements.shopFeedback.textContent, /12 more Points/);
  assert.equal(reloaded.getSaveData().progression.points, 0);
  assert.deepEqual(Array.from(reloaded.getSaveData().unlocks.weapons), ["starter", "arc-blade"]);
  reloaded.listeners["shopBackButton:click"]();
  reloaded.listeners["playButton:click"]();
  assert.match(reloaded.elements.preparationSlotB.textContent, /Arc Blade/);
  assert.equal(reloaded.elements.preparationSlotB.value, "");
});

test("the free Shop pick offers an explicit equip action and keeps both slots across navigation", () => {
  const game = loadGame();
  assert.equal(game.elements.shopBadge.hidden, false);
  game.listeners["playButton:click"]();
  assert.match(game.elements.slotIntel.textContent, /free second weapon/);
  game.listeners["preparationShop:click"]();
  assert.equal(game.getCurrentView(), "shop");
  shopAction(game, "Scatter").click();
  assert.equal(game.elements.shopBadge.hidden, true);
  assert.equal(game.elements.preparationSlotB.value, "");
  const equip = game.elements.shopFeedback.children.at(-1);
  assert.equal(equip.textContent, "EQUIP IN B");
  equip.click();
  assert.equal(game.getCurrentView(), "preparation");
  assert.equal(game.elements.preparationSlotA.value, "starter");
  assert.equal(game.elements.preparationSlotB.value, "scatter");
  assert.match(game.elements.slotIntel.textContent, /Close-range fan.*Press Q/);
  assert.equal(game.getState().isGameStarted, false);

  game.listeners["preparationSlotA:change"]({ target: { value: "scatter" } });
  assert.match(game.elements.preparationFeedback.textContent, /Scatter is already in slot B/);
  assert.equal(game.elements.preparationSlotA.value, "starter");
  game.listeners["preparationShop:click"]();
  game.listeners["shopPrepare:click"]();
  assert.equal(game.getCurrentView(), "preparation");
  assert.equal(game.elements.preparationSlotB.value, "scatter");
  game.listeners["preparationShop:click"]();
  game.listeners["shopBackButton:click"]();
  assert.equal(game.elements.shopBadge.hidden, true);
  game.listeners["playButton:click"]();
  assert.equal(game.elements.preparationSlotB.value, "scatter");
  assert.equal(game.elements.preparationFeedback.textContent, "");
  assert.equal(loadGame({}, { search: "?playtest=1" }).elements.shopBadge.hidden, true);
});

test("normal Shop charges only the displayed price and rejects stale claim and duplicate purchase clicks", () => {
  const game = loadGame();
  const save = game.getSaveData();
  save.progression.points = 20;
  game.listeners["shopButton:click"]();
  const staleClaim = shopAction(game, "Piercer");
  shopAction(game, "Launcher").click();
  staleClaim.click();
  assert.deepEqual(Array.from(save.unlocks.weapons), ["starter", "launcher"]);
  assert.equal(save.progression.points, 20);
  const buy = shopAction(game, "Piercer");
  assert.equal(buy.textContent, "BUY");
  buy.click();
  buy.click();
  assert.equal(save.progression.points, 8);
  assert.deepEqual(Array.from(save.unlocks.weapons), ["starter", "launcher", "piercer"]);
  const boots = shopAction(game, "Phase Boots");
  boots.click();
  boots.click();
  assert.equal(save.progression.points, 0);
  assert.equal(game.elements.shopPoints.textContent, "0");
  assert.deepEqual(Array.from(save.unlocks.equipment), ["phase-boots"]);
  assert.deepEqual(JSON.parse(game.storage.get("canva-war-save")), JSON.parse(JSON.stringify(save)));
  assert.equal(game.getState().isGameStarted, false);
});

test("experimental roster planning requires both flags and leaves ordinary eligibility unchanged", () => {
  for (const search of ["", "?playtest=1", "?rosterPlan=1"]) {
    const game = loadGame({}, { search: `${search}${search ? "&" : "?"}battlefieldSeed=785540978` });
    startGame(game);
    assert.equal(game.getAttemptRosterPlan(), null);
    assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
      Array.from(game.encounters.STAGES[0].continuousEligibility[0]));
  }
  const experimental = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&battlefieldSeed=785540978"
  });
  startGame(experimental);
  assert.ok(experimental.getAttemptRosterPlan());
  assert.notDeepEqual(Array.from(experimental.getState().currentWave.eligibleEnemyTypes),
    Array.from(experimental.encounters.STAGES[0].continuousEligibility[0]));
});

test("fixed Attempt seed reproduces the roster plan without consuming gameplay RNG streams", () => {
  const search = "?playtest=1&rosterPlan=1&battlefieldSeed=785540978";
  const first = loadGame({}, { search }); startGame(first);
  const firstPlan = JSON.parse(JSON.stringify(first.getAttemptRosterPlan()));
  const firstBattlefield = JSON.stringify(first.getBattlefieldRuntime().definition);
  const firstRewardState = first.getUpgradeRngState();
  first.resetGame();
  assert.deepEqual(JSON.parse(JSON.stringify(first.getAttemptRosterPlan())), firstPlan);

  const ordinary = loadGame({}, { search: "?playtest=1&battlefieldSeed=785540978" }); startGame(ordinary);
  assert.equal(JSON.stringify(ordinary.getBattlefieldRuntime().definition), firstBattlefield);
  assert.equal(firstRewardState, ordinary.getUpgradeRngState());
  assert.equal(first.getState().encounterController.typeRng(), ordinary.getState().encounterController.typeRng());
  assert.equal(first.getState().encounterController.positionRng(), ordinary.getState().encounterController.positionRng());
  assert.equal(first.getState().encounterController.comingRng(), ordinary.getState().encounterController.comingRng());
});

test("capacity A/B route is explicit, Stage 1 only, seeded, and isolated from gameplay RNG", () => {
  const seed = 785540978;
  const defaultSearch = `?playtest=1&battlefieldSeed=${seed}`;
  const candidateSearch = `?playtest=1&rosterPolicy=capacity-roster-v1&battlefieldSeed=${seed}`;
  const ordinary = loadGame({}, { search: defaultSearch }); startGame(ordinary);
  const first = loadGame({}, { search: candidateSearch }); startGame(first);
  const replay = loadGame({}, { search: candidateSearch }); startGame(replay);
  assert.equal(ordinary.getAttemptRosterPlan(), null);
  assert.deepEqual(Array.from(ordinary.getState().currentWave.eligibleEnemyTypes),
    Array.from(ordinary.encounters.STAGES[0].continuousEligibility[0]));
  assert.equal(first.getAttemptRosterPlan().policyVersion, "capacity-roster-v1");
  assert.equal(first.getActiveStages().length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(first.getAttemptRosterPlan())),
    JSON.parse(JSON.stringify(replay.getAttemptRosterPlan())));
  assert.deepEqual(Array.from(first.getState().currentWave.eligibleEnemyTypes),
    Array.from(replay.getState().currentWave.eligibleEnemyTypes));
  assert.equal(first.getBattlefieldRuntime().seed, seed);
  assert.equal(first.getUpgradeRngState(), ordinary.getUpgradeRngState());
  assert.equal(first.getState().encounterController.typeRng(), ordinary.getState().encounterController.typeRng());
  assert.equal(first.getState().encounterController.positionRng(), ordinary.getState().encounterController.positionRng());
  const defaultRun = ordinary.getPlaytestTelemetry().getCurrentRun();
  const candidateRun = first.getPlaytestTelemetry().getCurrentRun();
  assert.deepEqual([defaultRun.activeRosterPolicy, defaultRun.attemptSeed], ["default-stage-1", seed]);
  assert.deepEqual([candidateRun.activeRosterPolicy, candidateRun.attemptSeed], ["capacity-roster-v1", seed]);
  assert.equal(JSON.stringify(first.getSaveData()).includes("capacity-roster-v1"), false);
  assert.equal(first.getSaveData().statistics.totalRuns, ordinary.getSaveData().statistics.totalRuns);
});

test("unsupported capacity A/B flag combinations fail before Run creation", () => {
  for (const search of ["?rosterPolicy=capacity-roster-v1&battlefieldSeed=6",
    "?playtest=1&rosterPolicy=capacity-roster-v1",
    "?playtest=1&rosterPolicy=other&battlefieldSeed=6",
    "?playtest=1&rosterPolicy=capacity-roster-v1&battlefieldSeed=6&rosterPlan=1",
    "?playtest=1&rosterPolicy=capacity-roster-v1&battlefieldSeed=6&multiStage=1",
    "?playtest=1&rosterPolicy=capacity-roster-v1&battlefieldSeed=6&prototype=combat-variety-v1"]) {
    const game = loadGame({}, { search });
    game.listeners["playButton:click"]();
    game.listeners["deployButton:click"]();
    assert.equal(game.getState().isGameStarted, false, search);
    assert.equal(game.getSaveData().statistics.totalRuns, 0, search);
    assert.equal(game.getRosterPlanningFailure().code, "INVALID_ROSTER_POLICY_CONFIG", search);
  }
});

test("experimental Continuous Encounter spawns stay inside every planned Wave pool", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&battlefieldSeed=785540978"
  });
  startGame(game);
  const observed = [];
  for (let waveIndex = 0; waveIndex < 5; waveIndex++) {
    game.enemies.length = 0;
    for (let frame = 0; frame < 240; frame++) game.updateContinuousEncounter(0.1);
    const waveId = game.getState().currentWave.id;
    const types = [...new Set(game.enemies.filter(enemy => enemy.waveId === waveId).map(enemy => enemy.type))];
    const eligible = Array.from(game.getState().currentWave.eligibleEnemyTypes);
    assert.ok(types.length > 0, `Wave ${waveIndex + 1} should spawn`);
    assert.ok(types.every(type => eligible.includes(type)), `Wave ${waveIndex + 1}`);
    observed.push(types.sort());
    if (waveIndex < 4) game.handleLogicalWaveComplete({ projectedFill: 0 });
  }
  assert.equal(observed.length, 5);
});

test("planned eligibility drives Wave introductions and additive telemetry", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&battlefieldSeed=785540978"
  });
  game.listeners["playButton:click"]();
  game.listeners["deployButton:click"]();
  const plan = game.getAttemptRosterPlan();
  const waveOne = Array.from(plan.stageOne.waveEligibility[0]);
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes), waveOne);
  let report = game.getPlaytestTelemetry().getCurrentRun();
  assert.equal(report.rosterPlan.enabled, true);
  assert.equal(report.rosterPlan.planId, plan.planId);
  assert.deepEqual(Array.from(report.rosterPlan.stageRoster), Array.from(plan.stageOne.roster));
  assert.deepEqual(Array.from(report.encounters[0].eligibleEnemyTypes), waveOne);
  assert.deepEqual(Array.from(report.encounters[0].rosterPlan.plannedEligibleEnemyIds), waveOne);

  game.update(0);
  assert.ok(waveOne.includes(game.getState().currentEnemyIntroduction.type));
  while (["INTRODUCTION_PENDING", "INTRODUCTION_ACTIVE"].includes(game.getState().runPhase)) {
    if (game.getState().runPhase === "INTRODUCTION_PENDING") game.update(0);
    else game.dismissEnemyIntroduction();
  }
  game.startWave(3);
  const waveFour = Array.from(plan.stageOne.waveEligibility[3]);
  const newlyUnlocked = waveFour.filter(type => !plan.stageOne.waveEligibility[2].includes(type));
  report = game.getPlaytestTelemetry().getCurrentRun();
  const current = report.encounters.at(-1);
  assert.deepEqual(Array.from(current.eligibleEnemyTypes), waveFour);
  assert.deepEqual(Array.from(current.newlyUnlockedTypes), newlyUnlocked);
  assert.equal(game.getState().runPhase, "INTRODUCTION_PENDING");
  game.update(0);
  assert.equal(game.getState().currentEnemyIntroduction.type, newlyUnlocked[0]);
});

test("an invalid experimental configuration blocks the Attempt and records the failure", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&battlefieldSeed=785540978"
  });
  game.setRosterPlanGenerator(() => {
    const error = new Error("fixture cannot reach the Fill floor");
    error.code = "INSUFFICIENT_FILL_CAPACITY";
    error.details = { waveIndex: 0 };
    throw error;
  });
  assert.equal(game.startGameplay(), false);
  assert.equal(game.getState().isGameStarted, false);
  assert.equal(game.getAttemptRosterPlan(), null);
  assert.equal(game.getRosterPlanningFailure().code, "INSUFFICIENT_FILL_CAPACITY");
  assert.match(game.elements.preparationFeedback.textContent, /Roster Plan error/);
  const report = game.getPlaytestTelemetry().getSessionReport();
  assert.equal(report.runs.length, 0);
  assert.equal(report.rosterPlanningFailures[0].code, "INSUFFICIENT_FILL_CAPACITY");
});

test("multi-Stage technical mode is separately gated and keeps roster-only mode single-Stage", () => {
  const rosterOnly = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&battlefieldSeed=785540978"
  });
  startGame(rosterOnly);
  assert.equal(rosterOnly.isMultiStagePlaytest, false);
  assert.equal(rosterOnly.getActiveStages().length, 1);

  for (const search of ["?playtest=1&multiStage=1", "?rosterPlan=1&multiStage=1",
      "?playtest=1&rosterPlan=1&multiStage=0"]) {
    const game = loadGame({}, { search: `${search}&battlefieldSeed=785540978` });
    startGame(game);
    assert.equal(game.isMultiStagePlaytest, false);
    assert.equal(game.getActiveStages().length, 1);
  }

  const multiStage = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978"
  });
  startGame(multiStage);
  assert.equal(multiStage.isMultiStagePlaytest, true);
  assert.equal(multiStage.getActiveStages().length, 2);
  assert.equal(multiStage.getActiveStages()[1].technicalOnly, true);
});

test("experimental survivability is visible only behind all four flags and defaults off", () => {
  const blockedSearches = ["", "?playtest=1", "?playtest=1&rosterPlan=1",
    "?playtest=1&rosterPlan=1&multiStage=1",
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=0"];
  for (const search of blockedSearches) {
    const game = loadGame({}, { search });
    assert.equal(game.isSurvivabilityPlaytest, false, search);
    assert.equal(game.elements.playtestSurvivabilityButton.hidden, true, search);
    game.listeners["playtestSurvivabilityButton:click"]();
    assert.equal(game.getPlaytestSurvivabilityEnabled(), false, search);
  }

  const game = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978" });
  assert.equal(game.isSurvivabilityPlaytest, true);
  assert.equal(game.elements.playtestSurvivabilityButton.hidden, false);
  assert.equal(game.elements.playtestSurvivabilityButton.textContent, "SURVIVABILITY OFF");
  assert.equal(game.elements.playtestSurvivabilityButton.getAttribute("aria-pressed"), "false");
  startGame(game);
  game.player.hp = 2;
  const maxHp = game.player.maxHp;
  const saveBefore = game.storage.get("canva-war-save");
  game.listeners["playtestSurvivabilityButton:click"]();
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
  assert.equal(game.elements.playtestSurvivabilityButton.textContent, "SURVIVABILITY ON");
  assert.equal(game.elements.playtestSurvivabilityButton.getAttribute("aria-pressed"), "true");
  assert.equal(game.player.hp, 2, "enabling survivability must not heal");
  assert.equal(game.player.maxHp, maxHp);
  assert.equal(game.storage.get("canva-war-save"), saveBefore);
  assert.equal(Object.hasOwn(game.getSaveData(), "playtestSurvivabilityEnabled"), false);
  const run = game.getPlaytestTelemetry().getCurrentRun();
  assert.equal(run.stageEvents.at(-1).event, "survivability-toggle");
  assert.equal(run.stageEvents.at(-1).enabled, true);
  assert.equal(run.stageEvents.at(-1).assistedAttempt, true);
});

test("Playtest panel and Roster Inspector follow their separate query gates", () => {
  const ordinary = loadGame();
  assert.equal(ordinary.elements.playtestHudTools.hidden, true);

  const plainPlaytest = loadGame({}, { search: "?playtest=1" });
  assert.equal(plainPlaytest.elements.playtestHudTools.hidden, false);
  assert.equal(plainPlaytest.elements.playtestSurvivabilityButton.hidden, true);
  assert.equal(plainPlaytest.elements.rosterPlanInspectorDetails.hidden, true);

  const rosterPlaytest = loadGame({}, { search: "?playtest=1&rosterPlan=1" });
  assert.equal(rosterPlaytest.elements.playtestHudTools.hidden, false);
  assert.equal(rosterPlaytest.elements.playtestSurvivabilityButton.hidden, true);
  assert.equal(rosterPlaytest.elements.rosterPlanInspectorDetails.hidden, false);

  const fullExperiment = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1" });
  assert.equal(fullExperiment.elements.playtestSurvivabilityButton.hidden, false);
  assert.equal(fullExperiment.elements.playtestSurvivabilityButton.textContent, "SURVIVABILITY OFF");
});

test("survivability blocks every player damage source without changing HP or Equipment state", () => {
  const game = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978" });
  startGame(game);
  game.setEquipment({ armor: "counter-plate" });
  game.player.hp = 2;
  game.listeners["playtestSurvivabilityButton:click"]();
  const equipmentBefore = JSON.stringify(game.equipmentRuntime);
  const maxHp = game.player.maxHp;

  const regular = makeEnemy(game, "normal", { x: game.player.x, y: game.player.y });
  game.enemies.push(regular);
  game.handlePlayerEnemyCollisions();
  assert.equal(game.player.hp, 2, "regular enemy contact");

  for (const [type, state, runtimeFlags] of [
    ["fast", game.enemyBehaviors.STATES.STRIKE, { attackDamageApplied: false }],
    ["interceptor", game.enemyBehaviors.STATES.CHARGE, { chargeContact: false }]
  ]) {
    const enemy = makeBehaviorEnemy(game, type, 910 + game.enemies.length, {
      x: game.player.x, y: game.player.y
    });
    Object.assign(enemy.behaviorRuntime, { behaviorState: state, ...runtimeFlags });
    game.enemies.push(enemy);
    game.handlePlayerEnemyCollisions();
    assert.equal(game.player.hp, 2, `${type} attack`);
  }

  game.startBossEncounter();
  Object.assign(game.getState().boss, { x: game.player.x, y: game.player.y });
  game.handleBossPlayerCollision();
  assert.equal(game.player.hp, 2, "Boss collision");

  game.hazards.push({ id: 901, kind: "denier", phase: "ACTIVE",
    x: game.player.x + game.player.width / 2, y: game.player.y + game.player.height / 2,
    radius: 100, damage: 1, damageInterval: 0.25 });
  game.handleDenierHazardDamage(0);
  assert.equal(game.player.hp, 2, "Denier hazard");
  assert.equal(game.player.maxHp, maxHp);
  assert.equal(JSON.stringify(game.equipmentRuntime), equipmentBefore,
    "prevented damage must not trigger Counter Plate");
  assert.equal(game.getState().isGameOver, false);
  const incoming = game.getPlaytestTelemetry().getCurrentRun().stageEvents.at(-1);
  assert.equal(incoming.event, "survivability-toggle");
  assert.equal(incoming.assistedAttempt, true);
});

test("damage and damage-triggered Equipment work normally when survivability is off", () => {
  const game = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978" });
  startGame(game);
  game.setEquipment({ armor: "counter-plate" });
  game.player.hp = 3;
  game.listeners["playtestSurvivabilityButton:click"]();
  game.listeners["playtestSurvivabilityButton:click"]();
  assert.equal(game.getPlaytestSurvivabilityEnabled(), false);
  game.takeDamage(1, "normal");
  assert.equal(game.player.hp, 2);
  assert.equal(game.equipmentRuntime.counter.ready, true);
  assert.ok(game.equipmentRuntime.counter.remaining > 0);
});

test("survivability resets on new Attempts and terminal settlement and is telemetry-marked", () => {
  const game = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978" });
  startGame(game);
  game.listeners["playtestSurvivabilityButton:click"]();
  game.resetGame();
  assert.equal(game.getPlaytestSurvivabilityEnabled(), false);
  assert.equal(game.getPlaytestSurvivabilityUsed(), false);
  assert.equal(game.elements.playtestSurvivabilityButton.textContent, "SURVIVABILITY OFF");
  startGame(game);
  assert.equal(game.getPlaytestSurvivabilityEnabled(), false);
  game.listeners["playtestSurvivabilityButton:click"]();
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
  game.settleRun("abandon");
  assert.equal(game.getPlaytestSurvivabilityEnabled(), false);
  const finished = game.getPlaytestTelemetry().getSessionReport().runs.at(-1);
  assert.equal(finished.endReason, "abandon");
  assert.ok(finished.stageEvents.some(event => event.event === "survivability-toggle" && event.enabled));
  assert.ok(finished.stageEvents.some(event => event.event === "survivability-toggle" && event.assistedAttempt));
  assert.equal(Object.hasOwn(game.getSaveData(), "playtestSurvivabilityEnabled"), false);
});

test("Stage Reward requires its exact gate and is applied once before the technical Stage transition", () => {
  const search = "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978";
  const game = loadGame({}, { search });
  startGame(game);
  assert.equal(game.isStageRewardPlaytest, true);
  assert.equal(game.isSurvivabilityPlaytest, true);
  const plan = game.getAttemptRosterPlan();
  const savedBeforeReward = game.storage.get("canva-war-save");
  const damageBeforeReward = game.playerStats.damage;
  const heavyShotRankBefore = game.buildState.sharedUpgrades["heavy-shot"] || 0;

  game.configureWeaponLoadout(["starter"]);
  game.setEquipment({ armor: "counter-plate", boots: "kinetic-boots" });
  const equipmentRuntime = game.equipmentRuntime;
  assert.equal(game.equipment.onDamage(equipmentRuntime, 1).kind, "counter-armed");
  assert.deepEqual(Array.from(game.equipment.update(equipmentRuntime, 0.1, 24), event => event.kind),
    ["kinetic-charge-eligible-time"]);
  assert.equal(equipmentRuntime.kinetic.charge, 24);
  const equipmentBefore = JSON.stringify(equipmentRuntime);
  assert.deepEqual(JSON.parse(equipmentBefore), {
    equipped: { armor: "counter-plate", boots: "kinetic-boots", core: "" },
    counter: { ready: true, remaining: 2.4 },
    phase: { ready: false, moving: 0, cooldown: 0, active: 0 },
    kinetic: { charge: 24, ready: false, noFireRemaining: 0 },
    relay: { sourceSlot: null, remaining: 0, readyForSlot: null }
  });
  game.player.hp = 3.5;
  game.listeners["playtestSurvivabilityButton:click"]();
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
  const hpBefore = game.player.hp;
  const cooldownsBefore = game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot);

  clearTechnicalBoss(game);
  game.update(game.encounters.CONFIG.stageClear);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  game.update(0);
  assert.equal(game.getCurrentView(), "stageReward");
  assert.equal(game.getState().stageIndex, 0);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  assert.equal(game.elements.stageRewardCards.children.length, 2);
  assert.deepEqual(Array.from(game.getStageRewardTestChoices(), reward => reward.id), ["heavy-shot", "rapid-fire"]);

  game.update(100);
  assert.equal(game.player.hp, hpBefore);
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
  assert.equal(JSON.stringify(game.equipmentRuntime), equipmentBefore);
  assert.deepEqual(game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot), cooldownsBefore);
  assert.equal(game.getState().stageIndex, 0);

  const chosen = game.getStageRewardTestChoices()[0];
  assert.equal(chosen.id, "heavy-shot");
  const stageRewardCard = game.elements.stageRewardCards.children[0];
  stageRewardCard.click();
  assert.equal(game.getCurrentView(), "game");
  assert.equal(game.getState().runPhase, "NEXT_STAGE_ENTER");
  assert.equal(game.getState().stageIndex, 0);
  assert.equal(game.player.hp, hpBefore);
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
  assert.equal(game.getAttemptRosterPlan(), plan);
  assert.equal(game.buildState.sharedUpgrades["heavy-shot"], heavyShotRankBefore + 1);
  assert.equal(game.playerStats.damage, damageBeforeReward + 1);
  assert.equal(game.chooseStageReward("heavy-shot"), false);
  assert.equal(game.buildState.sharedUpgrades["heavy-shot"], heavyShotRankBefore + 1);
  assert.equal(game.storage.get("canva-war-save"), savedBeforeReward);
  assert.equal(game.getPlaytestTelemetry().getCurrentRun().stageEvents
    .filter(event => event.event === "stage-reward-selected").length, 1);
  assert.equal(game.getPlaytestTelemetry().getCurrentRun().stageEvents
    .find(event => event.event === "stage-reward-selected").rewardId, "heavy-shot");

  game.update(0);
  assert.equal(game.getState().stageIndex, 1);
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
    Array.from(plan.stageTwo.waveEligibility[0]));
  assert.equal(game.player.hp, hpBefore);
  assert.equal(JSON.stringify(game.equipmentRuntime), equipmentBefore);
  assert.deepEqual(game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot), cooldownsBefore);

  for (const suffix of ["", "&stageReward=0"]) {
    const ordinaryMultiStage = loadGame({}, { search:
      `?playtest=1&rosterPlan=1&multiStage=1${suffix}&battlefieldSeed=785540978` });
    startGame(ordinaryMultiStage);
    assert.equal(ordinaryMultiStage.isStageRewardPlaytest, false);
    enterTechnicalStageTwo(ordinaryMultiStage);
    assert.equal(ordinaryMultiStage.getState().stageIndex, 1);
    assert.equal(ordinaryMultiStage.getCurrentView(), "game");
  }
});

test("illegal Stage Reward application reports an error and blocks Stage 2", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978"
  });
  startGame(game);
  clearTechnicalBoss(game);
  game.update(game.encounters.CONFIG.stageClear);
  game.update(0);
  const offered = game.getStageRewardTestChoices().map(reward => reward.id);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 10, "rapid-fire": 10,
    vitality: 10, "swift-feet": 10 } });
  assert.equal(game.chooseStageReward(offered[0]), false);
  assert.match(game.elements.stageRewardError.textContent, /no longer legal/);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  assert.equal(game.getState().stageIndex, 0);
  assert.equal(game.getCurrentView(), "stageReward");
});

test("one immutable Attempt plan survives Stage transition and a new Attempt plans once again", () => {
  const Integration = require("../roster-integration.js");
  let plannerCalls = 0;
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978"
  });
  game.setRosterPlanGenerator(options => {
    plannerCalls++;
    return Integration.createAttemptPlan(options);
  });
  startGame(game);
  const firstPlan = game.getAttemptRosterPlan();
  const firstSnapshot = JSON.stringify(firstPlan);
  const rewardRngBeforeTransition = game.getUpgradeRngState();
  assert.equal(plannerCalls, 1);
  assert.equal(Object.isFrozen(firstPlan), true);
  enterTechnicalStageTwo(game);
  assert.equal(plannerCalls, 1);
  assert.equal(game.getAttemptRosterPlan(), firstPlan);
  assert.equal(JSON.stringify(game.getAttemptRosterPlan()), firstSnapshot);
  assert.equal(game.getUpgradeRngState(), rewardRngBeforeTransition);
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
    Array.from(firstPlan.stages[1].waveEligibility[0]));

  game.resetGame();
  assert.equal(plannerCalls, 2);
  assert.notEqual(game.getAttemptRosterPlan(), firstPlan);
  assert.equal(JSON.stringify(game.getAttemptRosterPlan()), firstSnapshot);
});

test("Stage transition preserves Run-owned state, freezes timers, and removes Stage-owned entities", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978"
  });
  startGame(game);
  game.configureWeaponLoadout(["scatter", "piercer"]);
  game.activateWeaponSlot(1);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 2 },
    weaponModsByWeaponId: { scatter: { "wide-pattern": 1 } },
    weaponEvolutionByWeaponId: { scatter: "saturation-volley" }, passives: { "swift-feet": 1 },
    discoveredCombos: ["crossfire"] });
  game.setEquipment({ boots: "kinetic-boots", core: "relay-core" });
  const equipmentRuntime = game.equipmentRuntime;
  assert.deepEqual(Array.from(game.equipment.update(equipmentRuntime, 0.1, 24), event => event.kind),
    ["kinetic-charge-eligible-time"]);
  assert.deepEqual(Array.from(game.equipment.onAttack(equipmentRuntime, 0), event => event.kind),
    ["kinetic-charge-paused"]);
  const relayEvent = game.equipment.onSwitch(equipmentRuntime, 0, 1);
  assert.equal(relayEvent.kind, "relay-armed");
  assert.equal(relayEvent.slot, 1);
  game.player.maxHp = 10;
  game.player.hp = 3.7;
  game.setState({ level: 6, xp: 4 });
  game.settlement.awardScore(game.getRunSettlementState(), "enemyKill", 321);
  game.setState({ score: 321 });

  const plan = game.getAttemptRosterPlan();
  const buildBefore = JSON.stringify(game.buildState);
  const equipmentBefore = JSON.stringify(game.equipmentRuntime);
  const battlefieldBefore = game.getBattlefieldRuntime();
  clearTechnicalBoss(game);

  game.weaponSlots[0].runtime.timeUntilNextShot = 0.7;
  game.weaponSlots[1].runtime.timeUntilNextShot = 1.1;
  const cooldownsBefore = game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot);

  game.enemies.push(makeBehaviorEnemy(game, "normal", 99));
  game.bullets.push(makeBullet());
  game.hazards.push({ id: 99, kind: "trap", phase: "ACTIVE", remaining: 5 });
  game.weaponEffects.push({ kind: "old-stage-effect" });
  game.pendingLauncherEffects.push({ kind: "siege-bloom", delayRemaining: 1 });
  game.update(50);
  game.update(50);
  assert.equal(game.getState().runPhase, "NEXT_STAGE_ENTER");
  assert.deepEqual(game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot), cooldownsBefore);
  assert.equal(JSON.stringify(game.equipmentRuntime), equipmentBefore);
  game.update(50);

  assert.equal(game.getState().stageIndex, 1);
  assert.equal(game.player.hp, 3.7);
  assert.equal(game.player.maxHp, 10);
  assert.equal(game.getState().level, 6);
  assert.equal(game.getState().xp, 4);
  assert.deepEqual(Array.from(game.weaponSlots, slot => slot.weaponId), ["scatter", "piercer"]);
  assert.equal(game.activeWeaponSlotIndex, 1);
  assert.equal(JSON.stringify(game.buildState), buildBefore);
  assert.equal(JSON.stringify(game.equipmentRuntime), equipmentBefore);
  assert.deepEqual(game.weaponSlots.map(slot => slot.runtime.timeUntilNextShot), cooldownsBefore);
  assert.equal(game.getState().score, 321);
  assert.equal(game.getAttemptRosterPlan(), plan);
  assert.equal(game.enemies.length, 0);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.hazards.length, 0);
  assert.equal(game.weaponEffects.length, 0);
  assert.equal(game.pendingLauncherEffects.length, 0);
  assert.notEqual(game.getBattlefieldRuntime(), battlefieldBefore);
  assert.equal(game.getBattlefieldRuntime().seed, 1828864364);
  assert.equal(game.getState().boss, null);
  assert.equal(game.getState().bossRuntime, null);
  assert.equal(game.getState().stageRuntime.waveIndex, 0);
});

test("Stage 2 Continuous Encounter spawns stay within the original plan's Stage 2 Wave pools", () => {
  const game = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978"
  });
  startGame(game);
  const plan = game.getAttemptRosterPlan();
  enterTechnicalStageTwo(game);
  const stageTwo = plan.stages[1];
  assert.ok(stageTwo.roster.every(type => plan.runRoster.includes(type)));

  for (let waveIndex = 0; waveIndex < 5; waveIndex++) {
    game.enemies.length = 0;
    for (let frame = 0; frame < 240; frame++) game.updateContinuousEncounter(0.1);
    const waveId = game.getState().currentWave.id;
    const observed = [...new Set(game.enemies.filter(enemy => enemy.waveId === waveId)
      .map(enemy => enemy.type))];
    const eligible = stageTwo.waveEligibility[waveIndex];
    assert.ok(observed.length > 0, `Stage 2 Wave ${waveIndex + 1} should spawn`);
    assert.ok(observed.every(type => eligible.includes(type)), `Stage 2 Wave ${waveIndex + 1}`);
    assert.ok(eligible.every(type => stageTwo.roster.includes(type)));
    if (waveIndex < 4) game.handleLogicalWaveComplete({ projectedFill: 0 });
  }
});

test("technical Stage checkpoints, Death, Abandon, and final Victory preserve settlement authority", () => {
  const search = "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978";

  const abandoned = loadGame({}, { search });
  startGame(abandoned);
  abandoned.setAwards(type => ({ type, clearScoreType: type === "boss" ? "bossKill" : "waveClear",
    clearScore: type === "boss" ? 400 : 0, performanceBonuses: [] }));
  enterTechnicalStageTwo(abandoned);
  const stageOneCheckpoint = JSON.parse(JSON.stringify(
    abandoned.getRunSettlementState().securedCheckpoint));
  assert.equal(stageOneCheckpoint.score, 400);
  assert.equal(stageOneCheckpoint.progress.completedStages, 1);
  assert.equal(abandoned.getState().isVictory, false);

  for (let guard = 0; guard < 12 && abandoned.getState().runPhase !== "WAVE_ACTIVE"; guard++) {
    if (abandoned.getState().runPhase === "INTRODUCTION_PENDING") abandoned.update(0);
    else if (abandoned.getState().runPhase === "INTRODUCTION_ACTIVE") abandoned.dismissEnemyIntroduction();
    else break;
  }
  assert.equal(abandoned.getState().runPhase, "WAVE_ACTIVE");
  const scoreBeforeStageTwoKill = abandoned.getState().score;
  assert.ok(abandoned.getState().currentWave.eligibleEnemyTypes.includes("gunner"));
  const stageTwoEnemy = makeBehaviorEnemy(abandoned, "gunner", 901, {
    x: 100, y: 100, hp: 1, maxHp: 1, countsTowardEncounterProgress: false
  });
  abandoned.enemies.push(stageTwoEnemy);
  abandoned.bullets.push(makeBullet({ x: 100, y: 100, damage: 1 }));
  abandoned.handleBulletEnemyCollisions();
  assert.equal(abandoned.getState().score, scoreBeforeStageTwoKill + 1,
    "the Stage 2 projectile kill must award Score through the production scoring path");
  assert.ok(abandoned.getState().score > stageOneCheckpoint.score,
    "the unsecured Stage 2 Score must exceed the secured Stage 1 checkpoint");
  assert.equal(abandoned.getRunSettlementState().score, 401);
  assert.equal(JSON.stringify(abandoned.getRunSettlementState().securedCheckpoint),
    JSON.stringify(stageOneCheckpoint),
    "the additional Stage 2 kill must not secure a new checkpoint");
  const expectedSettlement = abandoned.settlement.calculateSettlement(stageOneCheckpoint);
  assert.equal(expectedSettlement.points, 55);
  const pointsBeforeAbandon = abandoned.getSaveData().progression.points;
  const totalRunsBeforeAbandon = abandoned.getSaveData().statistics.totalRuns;
  abandoned.openAbandon();
  abandoned.abandonRun();
  const abandonSettlement = abandoned.getLastSettlement();
  assert.equal(abandonSettlement.finalScore, stageOneCheckpoint.score);
  assert.equal(abandonSettlement.points, expectedSettlement.points);
  assert.equal(abandoned.getLastRunSummary().score, stageOneCheckpoint.score);
  assert.equal(abandoned.getLastRunSummary().pointsEarned, expectedSettlement.points);
  assert.equal(abandoned.elements.resultsScore.textContent, String(stageOneCheckpoint.score));
  assert.equal(abandoned.elements.resultsPoints.textContent, `+${expectedSettlement.points}`);
  assert.equal(abandoned.getLastRunSummary().outcome, "RUN ABANDONED");
  assert.equal(abandoned.getState().isVictory, false);
  assert.equal(abandoned.getSaveData().progression.highestStage, 1);
  assert.deepEqual(Array.from(abandoned.getSaveData().progression.defeatedBosses), []);
  assert.equal(abandoned.getSaveData().statistics.totalRuns, totalRunsBeforeAbandon);
  assert.equal(abandoned.getSaveData().progression.points,
    pointsBeforeAbandon + expectedSettlement.points);
  assert.equal(abandoned.settleRun(abandoned.settlement.RUN_END_REASONS.ABANDON), abandonSettlement,
    "repeat settlement must return the original result");
  assert.equal(abandoned.getSaveData().progression.points,
    pointsBeforeAbandon + expectedSettlement.points,
    "repeat settlement must not award Points twice");

  const dead = loadGame({}, { search });
  startGame(dead);
  dead.setAwards(type => ({ type, clearScoreType: type === "boss" ? "bossKill" : "waveClear",
    clearScore: type === "boss" ? 400 : 0, performanceBonuses: [] }));
  enterTechnicalStageTwo(dead);
  dead.settlement.awardScore(dead.getRunSettlementState(), "enemyKill", 900);
  dead.setState({ score: 1300 });
  dead.takeDamage(dead.player.hp, "normal");
  assert.equal(dead.getLastRunSummary().score, 1300);
  assert.equal(dead.getLastRunSummary().endReason, "death");

  const victory = loadGame({}, { search });
  startGame(victory);
  victory.setAwards(type => ({ type, clearScoreType: type === "boss" ? "bossKill" : "waveClear",
    clearScore: type === "boss" ? 400 : 0, performanceBonuses: [] }));
  enterTechnicalStageTwo(victory);
  const runsBefore = victory.getSaveData().statistics.totalRuns;
  clearTechnicalBoss(victory);
  victory.update(victory.encounters.CONFIG.stageClear);
  assert.equal(victory.getState().runPhase, "STAGE_REWARD");
  victory.update(0);
  assert.equal(victory.getState().isVictory, true);
  assert.equal(victory.getLastRunSummary().outcome, "TEST VICTORY");
  assert.equal(victory.getLastRunSummary().technicalValidation, true);
  assert.equal(Object.isFrozen(victory.getLastSettlement()), true);
  assert.equal(Object.isFrozen(victory.getLastSettlement().finalProgress), true);
  assert.deepEqual(Array.from(victory.getSaveData().progression.defeatedBosses), []);
  assert.equal(victory.getSaveData().progression.highestStage, 1);
  const points = victory.getSaveData().progression.points;
  const settlement = victory.getLastSettlement();
  const stored = JSON.parse(victory.storage.get("canva-war-save"));
  assert.equal("rosterPlan" in stored, false);
  assert.equal("stageRuntime" in stored, false);
  victory.update(6);
  assert.equal(victory.getCurrentView(), "hub");
  assert.equal(victory.getSaveData().progression.points, points);
  assert.equal(victory.getSaveData().statistics.totalRuns, runsBefore);
  assert.equal(victory.settleRun(victory.settlement.RUN_END_REASONS.VICTORY), settlement);
  assert.equal(victory.getSaveData().progression.points, points);

  const report = victory.getPlaytestTelemetry().getSessionReport();
  assert.equal(report.runs.length, 1);
  assert.equal(new Set(report.runs[0].encounters.map(encounter => encounter.stageId)).size, 2);
  assert.deepEqual(Array.from(report.runs[0].stageEvents, event => event.event), [
    "stage-start", "boss-clear", "checkpoint-secured", "stage-clear", "stage-reward-hook",
    "stage-transition", "stage-start", "boss-clear", "checkpoint-secured", "stage-clear",
    "stage-reward-hook", "run-outcome"
  ]);
  assert.equal(report.runs[0].endReason, "victory");
  assert.equal(report.runs[0].rosterPlan.planId.startsWith("run-1-two-stage-technical-v1-"), true);

  const continued = loadGame({}, { search });
  startGame(continued);
  enterTechnicalStageTwo(continued);
  clearTechnicalBoss(continued);
  continued.update(continued.encounters.CONFIG.stageClear);
  continued.update(0);
  const continuedSettlement = continued.getLastSettlement();
  const continuedSave = continued.storage.get("canva-war-save");
  assert.equal(continued.elements.resultsReturnButton.textContent, "CONTINUE");
  continued.listeners["resultsReturnButton:click"]();
  assert.equal(continued.getCurrentView(), "hub");
  assert.equal(continued.storage.get("canva-war-save"), continuedSave);
  assert.equal(continued.settleRun(continued.settlement.RUN_END_REASONS.VICTORY), continuedSettlement);
  assert.equal(continued.storage.get("canva-war-save"), continuedSave);
});

test("three-Stage technical gate retains legacy modes and creates one versioned Attempt plan", () => {
  for (const search of ["", "?playtest=1", "?playtest=1&rosterPlan=1",
      "?playtest=1&rosterPlan=1&multiStage=1"]) {
    const game = loadGame({}, { search: `${search}&threeStage=1&battlefieldSeed=785540978` });
    startGame(game);
    assert.equal(game.isThreeStagePlaytest, false, search);
    assert.equal(game.getActiveStages().length, game.isMultiStagePlaytest ? 2 : 1);
  }
  const twoStage = loadGame({}, { search:
    "?playtest=1&rosterPlan=1&multiStage=1&stageReward=1&battlefieldSeed=785540978" });
  startGame(twoStage);
  assert.equal(twoStage.isThreeStagePlaytest, false);
  assert.equal(twoStage.getActiveStages().length, 2);
  const Integration = require("../roster-integration.js");
  let planningCalls = 0;
  const game = loadGame({}, { search: threeStageSearch });
  game.setRosterPlanGenerator(options => {
    planningCalls++;
    return Integration.createThreeStageTechnicalPlan(options);
  });
  startGame(game);
  const plan = game.getAttemptRosterPlan();
  const snapshot = JSON.stringify(plan);
  const rewardRng = game.getUpgradeRngState();
  assert.equal(planningCalls, 1);
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(plan.definitionVersion, "1");
  assert.equal(plan.stages.length, 3);
  assert.deepEqual(Array.from(plan.stages, stage => stage.stageId),
    Array.from(game.getActiveStages(), stage => stage.id));
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
    Array.from(plan.stages[0].waveEligibility[0]));
  enterNextRewardedTechnicalStage(game, "heavy-shot");
  assert.equal(game.getState().stageIndex, 1);
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
    Array.from(plan.stages[1].waveEligibility[0]));
  enterNextRewardedTechnicalStage(game, "rapid-fire");
  assert.equal(game.getState().stageIndex, 2);
  assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes),
    Array.from(plan.stages[2].waveEligibility[0]));
  assert.equal(planningCalls, 1);
  assert.equal(game.getAttemptRosterPlan(), plan);
  assert.equal(JSON.stringify(plan), snapshot);
  assert.equal(game.getUpgradeRngState(), rewardRng);
  assert.equal(game.buildState.sharedUpgrades["heavy-shot"], 1);
  assert.equal(game.buildState.sharedUpgrades["rapid-fire"], 1);
  const events = game.getPlaytestTelemetry().getCurrentRun().stageEvents;
  assert.deepEqual(Array.from(events.filter(event => event.event === "stage-reward-selected"),
    event => event.rewardId), ["heavy-shot", "rapid-fire"]);
  game.resetGame();
  assert.equal(planningCalls, 2);
  assert.notEqual(game.getAttemptRosterPlan(), plan);
  assert.equal(JSON.stringify(game.getAttemptRosterPlan()), snapshot);
});

test("three-Stage rewarded transitions retain Attempt state and replace Stage state twice", () => {
  const game = loadGame({}, { search: threeStageSearch });
  startGame(game);
  game.configureWeaponLoadout(["scatter", "piercer"]);
  game.activateWeaponSlot(1);
  game.setBuildState({ weaponModsByWeaponId: { scatter: { "wide-pattern": 1 } },
    discoveredCombos: ["crossfire"] });
  game.setEquipment({ armor: "counter-plate", boots: "kinetic-boots" });
  assert.equal(game.equipment.onDamage(game.equipmentRuntime, 1).kind, "counter-armed");
  game.equipment.update(game.equipmentRuntime, 0.1, 24);
  game.player.hp = 3;
  game.setState({ level: 4, xp: 2 });
  game.listeners["playtestSurvivabilityButton:click"]();
  const plan = game.getAttemptRosterPlan();
  const equipment = JSON.stringify(game.equipmentRuntime);
  const hp = game.player.hp;
  const maxHp = game.player.maxHp;
  const rewardRng = game.getUpgradeRngState();
  for (const [stageIndex, rewardId] of [[0, "heavy-shot"], [1, "rapid-fire"]]) {
    const battlefield = game.getBattlefieldRuntime();
    const controller = game.getState().encounterController;
    clearTechnicalBoss(game);
    game.weaponSlots[0].runtime.timeUntilNextShot = 0.7 + stageIndex;
    const cooldown = game.weaponSlots[0].runtime.timeUntilNextShot;
    game.enemies.push(makeBehaviorEnemy(game, "normal", 980 + stageIndex));
    game.bullets.push(makeBullet());
    game.hazards.push({ id: 980 + stageIndex, kind: "trap", phase: "ACTIVE", remaining: 5 });
    game.pendingLauncherEffects.push({ kind: "siege-bloom", delayRemaining: 1 });
    game.update(game.encounters.CONFIG.stageClear);
    game.update(0);
    assert.equal(game.getCurrentView(), "stageReward");
    game.update(100);
    assert.equal(game.player.hp, hp);
    assert.equal(JSON.stringify(game.equipmentRuntime), equipment);
    assert.equal(game.weaponSlots[0].runtime.timeUntilNextShot, cooldown);
    assert.equal(game.chooseStageReward(rewardId), true);
    assert.equal(game.chooseStageReward(rewardId), false);
    game.update(100);
    assert.equal(game.getState().stageIndex, stageIndex + 1);
    assert.equal(game.player.hp, hp);
    assert.equal(game.player.maxHp, maxHp);
    assert.equal(game.getState().level, 4);
    assert.equal(game.getState().xp, 2);
    assert.deepEqual(Array.from(game.weaponSlots, slot => slot.weaponId), ["scatter", "piercer"]);
    assert.equal(game.activeWeaponSlotIndex, 1);
    assert.equal(game.buildState.weaponModsByWeaponId.scatter["wide-pattern"], 1);
    assert.ok(game.buildState.discoveredCombos.includes("crossfire"));
    assert.equal(JSON.stringify(game.equipmentRuntime), equipment);
    assert.equal(game.weaponSlots[0].runtime.timeUntilNextShot, cooldown);
    assert.equal(game.getUpgradeRngState(), rewardRng);
    assert.equal(game.getAttemptRosterPlan(), plan);
    assert.notEqual(game.getBattlefieldRuntime(), battlefield);
    assert.notEqual(game.getState().encounterController, controller);
    assert.equal(game.getState().encounterController.waveIndex, 0);
    assert.equal(game.enemies.length, 0);
    assert.equal(game.bullets.length, 0);
    assert.equal(game.hazards.length, 0);
    assert.equal(game.pendingLauncherEffects.length, 0);
    assert.equal(game.getState().boss, null);
    assert.equal(game.getState().bossRuntime, null);
    assert.equal(game.getState().stageRuntime.waveIndex, 0);
  }
  assert.equal(game.getPlaytestSurvivabilityEnabled(), true);
});

test("an illegal second Stage Reward blocks Stage 3 without changing the checkpoint", () => {
  const game = loadGame({}, { search: threeStageSearch });
  startGame(game);
  enterNextRewardedTechnicalStage(game, "heavy-shot");
  const plan = game.getAttemptRosterPlan();
  clearTechnicalBoss(game);
  const checkpoint = JSON.stringify(game.getRunSettlementState().securedCheckpoint);
  game.update(game.encounters.CONFIG.stageClear);
  game.update(0);
  assert.equal(game.getCurrentView(), "stageReward");
  const offered = game.getStageRewardTestChoices().map(reward => reward.id);
  game.setBuildState({ sharedUpgrades: { "heavy-shot": 10, "rapid-fire": 10,
    vitality: 10, "swift-feet": 10 } });
  assert.equal(game.chooseStageReward(offered[0]), false);
  assert.match(game.elements.stageRewardError.textContent, /Stage 3 is blocked/);
  assert.equal(game.getState().runPhase, "STAGE_REWARD");
  assert.equal(game.getState().stageIndex, 1);
  assert.equal(game.getCurrentView(), "stageReward");
  assert.equal(game.getAttemptRosterPlan(), plan);
  assert.equal(JSON.stringify(game.getRunSettlementState().securedCheckpoint), checkpoint);
});

test("every three-Stage technical Wave spawns only its planned types", () => {
  const game = loadGame({}, { search: threeStageSearch });
  startGame(game);
  const plan = game.getAttemptRosterPlan();
  for (let stageIndex = 0; stageIndex < 3; stageIndex++) {
    const stage = plan.stages[stageIndex];
    assert.equal(game.getState().stageRuntime.definition.id, stage.stageId);
    for (let waveIndex = 0; waveIndex < stage.waveEligibility.length; waveIndex++) {
      game.enemies.length = 0;
      for (let frame = 0; frame < 240; frame++) game.updateContinuousEncounter(0.1);
      const observed = [...new Set(game.enemies.map(enemy => enemy.type))];
      const eligible = stage.waveEligibility[waveIndex];
      assert.ok(observed.length > 0, `${stage.stageId} Wave ${waveIndex + 1} should spawn`);
      assert.ok(observed.every(type => eligible.includes(type)),
        `${stage.stageId} Wave ${waveIndex + 1}: ${observed.join(", ")}`);
      assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes), Array.from(eligible));
      if (waveIndex + 1 < stage.waveEligibility.length) {
        game.handleLogicalWaveComplete({ projectedFill: 0 });
      }
    }
    if (stageIndex < 2) enterNextRewardedTechnicalStage(game,
      stageIndex === 0 ? "heavy-shot" : "rapid-fire");
  }
  assert.equal(game.getAttemptRosterPlan(), plan);
});

test("Stage 2 combat content uses authored eligibility, existing spawning, and the Boss checkpoint", () => {
  const game = loadGame({}, { search: stageTwoCombatSearch });
  startGame(game);
  const plan = game.getAttemptRosterPlan();
  const stageOne = JSON.stringify(plan.stages[0]);
  const stageThree = JSON.stringify(plan.stages[2]);
  const rewardRng = game.getUpgradeRngState();
  enterNextRewardedTechnicalStage(game, "heavy-shot");
  assert.equal(game.getState().stageIndex, 1);
  assert.equal(game.getState().stageRuntime.definition.boss, "boss-1");
  const expected = [
    ["normal", "gunner"],
    ["normal", "gunner", "denier"],
    ["normal", "gunner", "denier", "support"],
    ["normal", "gunner", "denier", "support", "fast"],
    ["normal", "gunner", "denier", "support", "fast"]
  ];
  for (let waveIndex = 0; waveIndex < expected.length; waveIndex++) {
    for (let guard = 0; guard < 12; guard++) {
      if (game.getState().runPhase === "INTRODUCTION_PENDING") game.update(0);
      else if (game.getState().runPhase === "INTRODUCTION_ACTIVE") game.dismissEnemyIntroduction();
      else break;
    }
    assert.equal(game.getState().runPhase, "WAVE_ACTIVE");
    assert.deepEqual(Array.from(game.getState().currentWave.eligibleEnemyTypes), expected[waveIndex]);
    assert.deepEqual(Array.from(game.getState().currentWave.rosterPlan.plannedEligibleEnemyIds),
      expected[waveIndex]);
    game.enemies.length = 0;
    for (let frame = 0; frame < 160; frame++) game.updateContinuousEncounter(0.1);
    const spawned = [...new Set(game.enemies.map(enemy => enemy.type))];
    assert.ok(spawned.length > 0, `Stage 2 Wave ${waveIndex + 1} should dispatch`);
    assert.ok(spawned.every(type => expected[waveIndex].includes(type)),
      `Stage 2 Wave ${waveIndex + 1}: ${spawned.join(", ")}`);
    if (waveIndex === 2) {
      game.enemies.length = 0;
      const support = makeBehaviorEnemy(game, "support", 1200, { x: 100, y: 100 });
      const denier = makeBehaviorEnemy(game, "denier", 1201, { x: 300, y: 100 });
      game.enemies.push(support, denier);
      game.updateEnemies(0.1);
      assert.equal(support.behaviorRuntime.linkedTargetId, denier.runtimeId);
      assert.equal(denier.behaviorRuntime.affectedBySupport, true);
      game.enemies.length = 0;
    }
    game.handleLogicalWaveComplete({ projectedFill: 0 });
  }
  assert.equal(game.getState().runPhase, "INTERMISSION");
  game.update(game.encounters.CONFIG.intermission);
  assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
  assert.equal(game.getState().bossRuntime.encounterId, "boss-1");
  assert.equal(game.getState().stageIndex, 1);
  enterNextRewardedTechnicalStage(game, "rapid-fire");
  assert.equal(game.getState().stageIndex, 2);
  assert.equal(JSON.stringify(plan.stages[0]), stageOne);
  assert.equal(JSON.stringify(plan.stages[2]), stageThree);
  assert.equal(game.getAttemptRosterPlan(), plan);
  assert.equal(game.getUpgradeRngState(), rewardRng);
  assert.equal(game.enemies.length, 0);
  assert.equal(game.hazards.length, 0);
});

test("Relay Marshal is gated to Stage 2 combat and keeps both technical placeholders intact", () => {
  const authoredWaves = [["normal", "gunner"], ["normal", "gunner", "denier"],
    ["normal", "gunner", "denier", "support"],
    ["normal", "gunner", "denier", "support", "fast"],
    ["normal", "gunner", "denier", "support", "fast"]];
  const baselineWaves = Array.from({ length: 5 }, () =>
    ["artillery", "denier", "gunner", "support"]);
  for (const [search, expected] of [
    [threeStageSearch, "boss-1"],
    [stageTwoCombatSearch, "boss-1"],
    [`${threeStageSearch}&stage2Boss=1`, "boss-1"],
    [stageTwoBossSearch, "boss-2-relay-marshal"]
  ]) {
    const game = loadGame({}, { search });
    startGame(game);
    assert.equal(game.getActiveStages()[0].boss, "boss-1");
    assert.equal(game.getActiveStages()[1].boss, expected);
    assert.equal(game.getActiveStages()[2].boss, "boss-1");
    assert.deepEqual(Array.from(game.getAttemptRosterPlan().stages[1].waveEligibility,
      types => Array.from(types)), search.includes("stage2Combat=1") ? authoredWaves : baselineWaves);
  }
  const ordinary = loadGame();
  startGame(ordinary);
  assert.equal(ordinary.getActiveStages()[0].boss, "boss-1");
});

test("Relay Marshal warns once, fires a two-shot burst, and repeats without gameplay RNG", () => {
  let randomCalls = 0;
  const game = startRelayMarshalFixture({ random() { randomCalls++; return 0.25; } });
  const callsBeforeCycle = randomCalls;
  game.setBattlefieldRuntime(openWorldRuntime());
  Object.assign(game.player, { x: 1000, y: 500 });
  const runtime = game.getState().bossRuntime;
  assert.equal(runtime.phase, "APPROACH");
  assert.equal(runtime.relay.hp, 20);
  assert.equal(game.getState().boss.hp, game.encounters.BOSSES["boss-1"].stats.hp);
  game.updateBoss(1.49);
  assert.equal(runtime.phase, "APPROACH");
  game.updateBoss(0.01);
  assert.equal(runtime.phase, "GROUND_WARNING");
  assert.equal(runtime.hazards.length, 1);
  assert.equal(runtime.hazards[0].phase, "TELEGRAPH");
  game.updateBoss(0.55);
  assert.equal(runtime.phase, "BURST_TELEGRAPH");
  assert.equal(runtime.hazards[0].phase, "ACTIVE");
  Object.assign(game.player, { x: 1000, y: 900 });
  game.updateBoss(0.3);
  assert.equal(runtime.phase, "BURST");
  assert.equal(runtime.projectiles.length, 1);
  game.updateBoss(0.15);
  assert.equal(runtime.phase, "RECOVERY");
  assert.equal(runtime.projectiles.length, 2);
  game.updateBoss(0.8);
  assert.equal(runtime.phase, "APPROACH");
  game.updateBoss(1.5);
  assert.ok(runtime.hazards.length <= 1);
  assert.equal(runtime.phase, "GROUND_WARNING");
  assert.equal(randomCalls, callsBeforeCycle);
});

test("Relay target takes overlapping projectile damage first and piercing cannot hit both parts", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime, body = game.getState().boss;
  const relay = runtime.relay;
  const piercer = makeBullet({ x: relay.x + 4, y: relay.y + 4,
    weaponId: "piercer", damage: 3, pierce: 4 });
  game.bullets.push(piercer);
  game.handleBulletBossCollisions();
  assert.equal(relay.hp, 17);
  assert.equal(body.hp, 100);
  assert.equal(game.bullets.includes(piercer), true);
  game.handleBulletBossCollisions();
  assert.equal(relay.hp, 17);
  assert.equal(body.hp, 100);
  game.bullets.push(makeBullet({ x: body.x + 4, y: body.y + 80,
    weaponId: "starter", damage: 2 }));
  game.handleBulletBossCollisions();
  assert.equal(body.hp, 98);
  assert.equal(relay.hp, 17);
});

test("Starter, Scatter, Burst, Launcher, and Arc Blade use Relay-first Boss hit paths", () => {
  for (const weaponId of ["starter", "scatter", "burst", "launcher"]) {
    const game = startRelayMarshalFixture();
    const runtime = game.getState().bossRuntime, body = game.getState().boss;
    const relay = runtime.relay;
    game.bullets.push(makeBullet({ x: relay.x + 4, y: relay.y + 4,
      weaponId, damage: 2, ...(weaponId === "launcher" ? { explosionRadius: 80 } : {}) }));
    game.handleBulletBossCollisions();
    assert.equal(relay.hp, 18, weaponId);
    assert.equal(body.hp, 100, weaponId);
  }
  const game = startRelayMarshalFixture();
  const body = game.getState().boss, relay = game.getState().bossRuntime.relay;
  Object.assign(game.player, { x: body.x - 35, y: body.y + 10 });
  game.configureWeaponLoadout(["arc-blade", "starter"]);
  game.setMouse(relay.x + relay.width / 2, relay.y + relay.height / 2);
  assert.equal(game.fireWeaponAttack(), true);
  assert.ok(relay.hp < 20);
  assert.equal(body.hp, 100);
});

test("separate explosion events remain separate damage instances across Relay destruction", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime, body = game.getState().boss;
  const relay = runtime.relay;
  for (let index = 0; index < 10; index++) {
    game.resolveExplosionEvent({ x: relay.x + relay.width / 2,
      y: relay.y + relay.height / 2, radius: 80, damage: 2, weaponId: "launcher" });
  }
  assert.equal(relay.hp, 0);
  assert.equal(body.hp, 100);
  game.resolveExplosionEvent({ x: relay.x + relay.width / 2,
    y: relay.y + relay.height / 2, radius: 80, damage: 2, weaponId: "launcher" });
  assert.equal(body.hp, 98);
});

test("destroying the Relay cancels its warning and active zone but preserves projectiles", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime, body = game.getState().boss;
  game.updateBoss(1.5);
  assert.equal(runtime.phase, "GROUND_WARNING");
  assert.equal(runtime.hazards.length, 1);
  const scoreBefore = game.getState().score, xpBefore = game.getState().xp;
  const relay = game.syncRelayMarshalTarget();
  game.bullets.push(makeBullet({ x: relay.x + 4, y: relay.y + 4,
    weaponId: "starter", damage: 20 }));
  game.handleBulletBossCollisions();
  assert.equal(relay.hp, 0);
  assert.equal(body.hp, 100);
  assert.equal(game.getState().score, scoreBefore);
  assert.equal(game.getState().xp, xpBefore);
  assert.equal(runtime.hazards.length, 0);
  assert.equal(runtime.phase, "BURST_TELEGRAPH");
  game.updateBoss(0.3);
  assert.equal(runtime.projectiles.length, 1);
  game.updateBoss(0.15);
  assert.equal(runtime.projectiles.length, 2);
  game.updateBoss(0.8 + 1.5);
  assert.equal(runtime.phase, "BURST_TELEGRAPH");
  assert.equal(runtime.hazards.length, 0);
});

test("an active Relay zone stops damaging when the Relay is destroyed", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime;
  game.updateBoss(1.5 + 0.55);
  assert.equal(runtime.hazards[0].phase, "ACTIVE");
  const relay = game.syncRelayMarshalTarget();
  game.bullets.push(makeBullet({ x: relay.x + 4, y: relay.y + 4, damage: 20 }));
  game.handleBulletBossCollisions();
  assert.equal(runtime.hazards.length, 0);
  const hp = game.player.hp;
  game.updateBoss(0.25);
  assert.equal(game.player.hp, hp);
});

test("Relay Marshal hazards and projectiles use the live Player damage path", () => {
  const zoneGame = startRelayMarshalFixture();
  const zoneRuntime = zoneGame.getState().bossRuntime;
  zoneRuntime.hazards.push({ kind: "denier", phase: "ACTIVE", id: "zone-hit",
    x: zoneGame.player.x + zoneGame.player.width / 2,
    y: zoneGame.player.y + zoneGame.player.height / 2,
    radius: 70, damage: 1, damageInterval: 1, remaining: 3 });
  const zoneHp = zoneGame.player.hp;
  zoneGame.updateBoss(1.01);
  assert.ok(zoneGame.player.hp < zoneHp);
  const projectileGame = startRelayMarshalFixture();
  const projectileRuntime = projectileGame.getState().bossRuntime;
  projectileRuntime.projectiles.push({ x: projectileGame.player.x, y: projectileGame.player.y,
    width: 10, height: 10, directionX: 0, directionY: 0,
    speed: 300, damage: 1, remaining: 4 });
  const projectileHp = projectileGame.player.hp;
  projectileGame.updateBoss(0.01);
  assert.equal(projectileGame.player.hp, projectileHp - 1);
  assert.equal(projectileRuntime.projectiles.length, 0);
});

test("Boss-owned projectiles obey terrain and Equipment effects do not treat Relay as a regular Enemy", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime;
  game.setEquipment({ armor: "counter-plate", boots: "kinetic-boots", core: "relay-core" });
  game.equipmentRuntime.counter.ready = true;
  game.equipmentRuntime.counter.remaining = 2;
  game.equipmentRuntime.kinetic.ready = true;
  game.equipmentRuntime.relay.readyForSlot = 0;
  game.setMouse(runtime.relay.x, runtime.relay.y);
  assert.equal(game.fireWeaponAttack(), true);
  assert.equal(runtime.relay.hp, 20);
  assert.equal(game.getState().boss.hp, 100);
  assert.equal(game.enemies.length, 0);
  const projectile = { x: 300, y: 300, width: 10, height: 10,
    directionX: 1, directionY: 0, speed: 300, damage: 1, remaining: 4 };
  runtime.projectiles.push(projectile);
  game.setBattlefieldRuntime(openWorldRuntime([{ id: "cover", x: 320, y: 295,
    width: 30, height: 30, solid: true, blocksProjectiles: true }]));
  game.updateBoss(0.1);
  assert.equal(runtime.projectiles.includes(projectile), false);
});

test("Relay Marshal Boss death cleans owned objects and preserves Stage 2 checkpoint transition", () => {
  for (const destroyRelayFirst of [false, true]) {
    const game = startRelayMarshalFixture();
    const runtime = game.getState().bossRuntime, body = game.getState().boss;
    const relay = runtime.relay;
    if (destroyRelayFirst) {
      game.bullets.push(makeBullet({ x: relay.x + 4, y: relay.y + 4, damage: 20 }));
      game.handleBulletBossCollisions();
      assert.equal(relay.hp, 0);
    }
    runtime.hazards.push({ kind: "denier", phase: "ACTIVE", id: "test-zone",
      x: 0, y: 0, radius: 70, damage: 1, damageInterval: 1, remaining: 3 });
    runtime.projectiles.push({ x: 0, y: 0, width: 10, height: 10, remaining: 4 });
    game.bullets.push(makeBullet({ x: body.x + 4, y: body.y + 80, damage: 100 }));
    game.handleBulletBossCollisions();
    assert.ok(body.hp <= 0);
    game.completeBossEncounter();
    assert.equal(game.getState().runPhase, "BOSS_CLEAR");
    assert.equal(runtime.hazards.length, 0);
    assert.equal(runtime.projectiles.length, 0);
    assert.equal(game.getRunSettlementState().securedCheckpoint.progress.completedStages, 2);
    game.update(0);
    game.update(game.encounters.CONFIG.stageClear);
    game.update(0);
    assert.equal(game.getCurrentView(), "stageReward");
    assert.equal(game.chooseStageReward("rapid-fire"), true);
    game.update(0);
    assert.equal(game.getState().stageIndex, 2);
    assert.equal(game.getState().stageRuntime.definition.boss, "boss-1");
    assert.equal(game.getState().bossRuntime, null);
  }
});

test("Relay Marshal death priority prevents a simultaneous Boss clear", () => {
  const game = startRelayMarshalFixture();
  const runtime = game.getState().bossRuntime;
  game.player.hp = 1;
  Object.assign(game.getState().boss, { hp: 1 });
  runtime.hazards.push({ kind: "denier", phase: "ACTIVE", id: "lethal-zone",
    x: game.player.x + game.player.width / 2,
    y: game.player.y + game.player.height / 2,
    radius: 70, damage: 1, damageInterval: 1, remaining: 3 });
  game.bullets.push(makeBullet({ x: game.getState().boss.x + 4,
    y: game.getState().boss.y + 80, damage: 1 }));
  game.update(0.01);
  assert.equal(game.getState().isGameOver, true);
  assert.equal(game.getState().runPhase, "RUN_DEAD");
  assert.equal(game.getState().isBossDefeated, false);
  assert.equal(game.getRunSettlementState().securedCheckpoint.progress.completedStages, 1);
});

test("three-Stage technical Death takes priority and Abandon uses the latest checkpoint", () => {
  for (const checkpointStage of [1, 2]) {
    const game = loadGame({}, { search: threeStageSearch });
    startGame(game);
    game.setAwards(type => ({ type, clearScoreType: type === "boss" ? "bossKill" : "waveClear",
      clearScore: type === "boss" ? 400 : 0, performanceBonuses: [] }));
    enterNextRewardedTechnicalStage(game, "heavy-shot");
    if (checkpointStage === 2) enterNextRewardedTechnicalStage(game, "rapid-fire");
    const checkpoint = JSON.parse(JSON.stringify(game.getRunSettlementState().securedCheckpoint));
    assert.equal(checkpoint.score, checkpointStage * 400);
    assert.equal(checkpoint.progress.completedStages, checkpointStage);
    const enemyType = game.getState().currentWave.eligibleEnemyTypes[0];
    game.enemies.push(makeBehaviorEnemy(game, enemyType, 1100 + checkpointStage,
      { x: 100, y: 100, hp: 1, maxHp: 1, countsTowardEncounterProgress: false }));
    game.bullets.push(makeBullet({ x: 100, y: 100, damage: 1 }));
    game.handleBulletEnemyCollisions();
    assert.ok(game.getState().score > checkpoint.score);
    assert.equal(game.getRunSettlementState().securedCheckpoint.score, checkpoint.score);
    const expected = game.settlement.calculateSettlement(checkpoint);
    game.openAbandon();
    game.abandonRun();
    assert.equal(game.getLastSettlement().finalScore, checkpoint.score);
    assert.equal(game.getLastSettlement().points, expected.points);
    assert.equal(game.getLastRunSummary().outcome, "RUN ABANDONED");
    assert.equal(game.getSaveData().progression.highestStage, 1);
    assert.deepEqual(Array.from(game.getSaveData().progression.defeatedBosses), []);
  }
  const dead = loadGame({}, { search: threeStageSearch });
  startGame(dead);
  dead.startBossEncounter();
  dead.getState().boss.hp = 0;
  dead.player.hp = 0;
  const checkpointBefore = dead.getRunSettlementState().securedCheckpoint;
  dead.completeBossEncounter();
  assert.equal(dead.getState().runPhase, "BOSS_ACTIVE");
  assert.equal(dead.getRunSettlementState().securedCheckpoint, checkpointBefore);
  assert.equal(dead.getRunSettlementState().progress.completedStages, 0);
  dead.update(0);
  assert.equal(dead.getLastRunSummary().endReason, "death");
});

test("three-Stage final Boss secures once and settles TEST VICTORY without final Reward", () => {
  const game = loadGame({}, { search: threeStageSearch });
  startGame(game);
  game.setAwards(type => ({ type, clearScoreType: type === "boss" ? "bossKill" : "waveClear",
    clearScore: type === "boss" ? 400 : 0, performanceBonuses: [] }));
  enterNextRewardedTechnicalStage(game, "heavy-shot");
  assert.equal(game.getRunSettlementState().securedCheckpoint.score, 400);
  enterNextRewardedTechnicalStage(game, "rapid-fire");
  assert.equal(game.getRunSettlementState().securedCheckpoint.score, 800);
  const runsBefore = game.getSaveData().statistics.totalRuns;
  clearTechnicalBoss(game);
  assert.equal(game.getRunSettlementState().securedCheckpoint.score, 1200);
  assert.equal(game.getRunSettlementState().securedCheckpoint.progress.completedStages, 3);
  assert.equal(game.completeBossEncounter(), undefined);
  game.update(game.encounters.CONFIG.stageClear);
  assert.equal(game.getCurrentView(), "results");
  assert.equal(game.getState().isVictory, true);
  assert.equal(game.getLastRunSummary().outcome, "TEST VICTORY");
  assert.equal(game.getLastSettlement().finalScore, 1200);
  assert.equal(game.getSaveData().statistics.totalRuns, runsBefore);
  assert.deepEqual(Array.from(game.getSaveData().progression.defeatedBosses), []);
  const settlement = game.getLastSettlement();
  const points = game.getSaveData().progression.points;
  game.update(0);
  assert.equal(game.settleRun(game.settlement.RUN_END_REASONS.VICTORY), settlement);
  assert.equal(game.getSaveData().progression.points, points);
  const report = game.getPlaytestTelemetry().getSessionReport().runs.at(-1);
  assert.equal(report.stageEvents.filter(event => event.event === "checkpoint-secured").length, 3);
  assert.equal(report.stageEvents.filter(event => event.event === "stage-reward-selected").length, 2);
  assert.equal(report.stageEvents.filter(event => event.event === "run-outcome").length, 1);
  assert.equal(report.rosterPlan.threeStage, true);
  assert.equal(report.rosterPlan.definitionVersion, "1");
  game.update(6);
  assert.equal(game.getCurrentView(), "hub");
});

test("playtest-only Build demo deterministically exercises Evolution then Combo discovery", () => {
  const production = loadGame();
  assert.equal(production.elements.playtestBuildDemoButton.hidden, true);
  const game = loadGame({}, { search: "?playtest=1" }); startGame(game);
  assert.equal(game.elements.playtestBuildDemoButton.hidden, false);
  game.listeners["playtestBuildDemoButton:click"]();
  assert.deepEqual(Array.from(game.currentUpgradeChoices, reward => reward.id), ["cyclone-blade"]);
  game.chooseUpgrade("1");
  assert.equal(game.buildState.weaponEvolutionByWeaponId["arc-blade"], "cyclone-blade");
  game.listeners["playtestBuildDemoButton:click"]();
  assert.deepEqual(Array.from(game.currentUpgradeChoices, reward => reward.id), ["swift-feet"]);
  game.chooseUpgrade("1");
  assert.deepEqual(Array.from(game.buildState.discoveredCombos), ["blade-dance"]);
  assert.equal(game.elements.comboNotification.hidden, false);
  assert.equal(game.elements.comboNotification.textContent, "COMBO DISCOVERED — BLADE DANCE");
  const discoveryTimer = game.getState().comboNotificationTimer;
  const beforeX = game.player.x;
  game.keys.d = true;
  game.update(0.1);
  assert.ok(game.player.x > beforeX);
  assert.ok(game.getState().comboNotificationTimer < discoveryTimer);
  game.keys.d = false;
  game.update(2.6);
  assert.equal(game.elements.comboNotification.hidden, true);
  assert.equal(game.preparePlaytestBuildDemoStep(), false);
  assert.equal(game.elements.comboNotification.hidden, true);
});

test("playtest-only Wave Coming demo uses the real non-modal transition", () => {
  const production = loadGame();
  assert.equal(production.elements.playtestWaveComingButton.hidden, true);
  const game = loadGame({}, { search: "?playtest=1" }); startGame(game);
  assert.equal(game.elements.playtestWaveComingButton.hidden, false);
  game.keys.d = true;
  game.weaponRuntime.attackHeld = true;
  game.listeners["playtestWaveComingButton:click"]();
  assert.equal(game.getState().encounterController.phase, "WAVE_COMING");
  assert.equal(game.keys.d, true);
  assert.equal(game.weaponRuntime.attackHeld, true);

  game.startWave(4);
  game.listeners["playtestWaveComingButton:click"]();
  assert.equal(game.getState().runPhase, "WAVE_ACTIVE");

  const technical = loadGame({}, {
    search: "?playtest=1&rosterPlan=1&multiStage=1&battlefieldSeed=785540978"
  });
  startGame(technical);
  technical.startWave(4);
  technical.listeners["playtestWaveComingButton:click"]();
  assert.equal(technical.getState().runPhase, "INTERMISSION");
  technical.startBossEncounter();
  technical.listeners["playtestWaveComingButton:click"]();
  assert.equal(technical.getState().runPhase, "BOSS_CLEAR");
  assert.equal(technical.getRunSettlementState().progress.completedBossEncounters, 1);
  assert.equal(technical.getState().isVictory, false);
});

test("enemy discovery persists across restart and reload and Codex never creates Run state", () => {
  const first = loadGame();
  first.listeners["playButton:click"]();
  first.listeners["deployButton:click"]();
  assert.equal(first.getState().runPhase, "INTRODUCTION_PENDING");
  first.update(0);
  assert.equal(first.getState().currentEnemyIntroduction.type, "normal");
  assert.equal(first.enemyDiscovery.has("normal"), true);
  first.dismissEnemyIntroduction(); first.update(0); first.dismissEnemyIntroduction();
  assert.equal(first.getState().runPhase, "WAVE_ACTIVE");

  first.setState({ isGameOver: true });
  first.listeners.keydown({ key: "r", repeat: false });
  assert.equal(first.getState().runPhase, "WAVE_ACTIVE");
  assert.equal(first.getState().currentEnemyIntroduction, null);

  const reloaded = loadGame(Object.fromEntries(first.storage));
  reloaded.renderEnemyCodex();
  const codexText = reloaded.elements.enemyCodexGrid.textContent;
  assert.match(codexText, /NORMAL/);
  assert.match(codexText, /Unknown Enemy/);
  assert.doesNotMatch(codexText, /Discover this enemy.*Strike/);
  assert.equal(reloaded.getState().isGameStarted, false);
  assert.equal(reloaded.enemies.length, 0);
  reloaded.listeners["playButton:click"]();
  reloaded.listeners["deployButton:click"]();
  assert.equal(reloaded.getState().runPhase, "WAVE_ACTIVE");
});

test("newly eligible undiscovered enemies cannot spawn before their Wave briefing completes", () => {
  const game = loadGame(); startGame(game, { discoverAll: false });
  game.startWave(1);
  assert.equal(game.getState().runPhase, "INTRODUCTION_PENDING");
  const before = game.enemies.length;
  for (let index = 0; index < 10; index++) game.updateContinuousEncounter(0.25);
  assert.equal(game.enemies.length, before);
  assert.equal(game.enemyDiscovery.has("tank"), false);
  game.update(0);
  assert.equal(game.getState().currentEnemyIntroduction.type, "tank");
  assert.equal(game.enemyDiscovery.has("tank"), true);
});

function spawnContractGame() {
  const game = loadGame({}, { search: "?battlefieldSeed=785540978" });
  startGame(game);
  const controller = game.getState().encounterController;
  controller.combatElapsed = 5;
  controller.normalCredit = game.continuousEncounter.CALIBRATION.creditCapFill *
    game.continuousEncounter.capacityArea();
  return { game, controller };
}

function comingAreaIsConserved(controller) {
  assert.ok(Math.abs(controller.comingBudgetArea - controller.comingCommittedArea -
    controller.comingRemainingArea - controller.comingClosedUnusedArea) < 1e-7);
}

test("Hard selection rejects a failed normal without substituting a placeable fast", () => {
  const { game, controller } = spawnContractGame();
  controller.typeRng = () => 0;
  let positionDraws = 0;
  const nextPosition = controller.positionRng;
  controller.positionRng = () => { positionDraws++; return nextPosition(); };
  game.setPlacementOverride((enemy, type) => type === "normal" ? false : undefined);
  const beforeCredit = controller.normalCredit;
  game.updateContinuousEncounter(0);
  assert.equal(game.enemies.length, 0);
  assert.equal(controller.normalCredit, beforeCredit);
  assert.equal(controller.spawnHistory.length, 0);
  assert.equal(controller.reservationsLastPulse, 0);
  assert.equal(controller.pendingReservations.length, 0);
  assert.equal(positionDraws, 2);

  const placeable = spawnContractGame();
  placeable.controller.typeRng = () => 0.999999;
  placeable.game.updateContinuousEncounter(0);
  assert.equal(placeable.game.enemies[0]?.type, "fast");
});

test("Normal placement failure retries only on later pulses and real success restores Fill", () => {
  const { game, controller } = spawnContractGame();
  controller.typeRng = () => 0;
  controller.phase = "SETTLING";
  game.setPlacementOverride(() => false);
  for (let pulse = 0; pulse < 5; pulse++) game.updateContinuousEncounter(0.2);
  assert.equal(controller.dispatchPulseCount, 5);
  assert.equal(controller.reservationsLastPulse, 0);
  assert.equal(controller.pendingReservations.length, 0);
  assert.equal(controller.spawnHistory.length, 0);
  assert.equal(controller.waveProgressArmed, false);
  assert.equal(controller.waveProgressReadinessBlockedReason, "projected-fill-low");
  const credit = controller.normalCredit;
  game.setPlacementOverride(null);
  game.updateContinuousEncounter(0.2);
  assert.ok(game.enemies.length > 0);
  assert.ok(controller.normalCredit < credit);
  assert.ok(controller.spawnHistory.length > 0);
});

test("Coming selection failure preserves budget, then closes unused area at the active-time limit", () => {
  const { game, controller } = spawnContractGame();
  game.handleLogicalWaveComplete({ projectedFill: 0 });
  game.setPlacementOverride(() => false);
  const budget = controller.comingBudgetArea;
  game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "WAVE_COMING");
  assert.equal(controller.comingRemainingArea, budget);
  assert.equal(controller.comingCommittedArea, 0);
  assert.equal(controller.comingClosedUnusedArea, 0);
  for (let pulse = 1; pulse < 20; pulse++) game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "SETTLING");
  assert.equal(controller.comingClosureReason, "no-durable-spawn-progress");
  assert.equal(controller.comingClosedUnusedArea, budget);
  comingAreaIsConserved(controller);
});

test("Coming at the managed cap waits through the stall window and then closes", () => {
  const { game, controller } = spawnContractGame();
  const camera = game.getCameraRuntime();
  const definition = game.encounters.ENEMIES.normal;
  for (let index = 0; index < 40; index++) {
    game.enemies.push(makeBehaviorEnemy(game, "normal", index + 1, {
      x: camera.x + 200, y: camera.y + 200,
      visualWidth: definition.visualWidth, visualHeight: definition.visualHeight,
      hasEnteredViewport: true
    }));
  }
  const viewport = { x: camera.x, y: camera.y, width: 800, height: 600 };
  const fill = game.continuousEncounter.computeFill(game.enemies, viewport);
  game.handleLogicalWaveComplete(fill);
  const budget = controller.comingBudgetArea;
  for (let pulse = 0; pulse < 19; pulse++) game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "WAVE_COMING");
  assert.equal(controller.comingRemainingArea, budget);
  game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "SETTLING");
  assert.equal(controller.comingClosedUnusedArea, budget);
  comingAreaIsConserved(controller);
});

test("partial Coming delivery records durable area and separately closes the unused balance", () => {
  const { game, controller } = spawnContractGame();
  game.handleLogicalWaveComplete({ projectedFill: 0 });
  controller.typeRng = () => 0;
  let placementCalls = 0;
  game.setPlacementOverride(() => ++placementCalls === 1 ? undefined : false);
  game.updateContinuousEncounter(0.15);
  assert.equal(game.enemies.length, 1);
  const committed = controller.comingCommittedArea;
  assert.ok(committed > 0);
  comingAreaIsConserved(controller);
  for (let pulse = 0; pulse < 20; pulse++) game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "SETTLING");
  assert.equal(controller.comingCommittedArea, committed);
  assert.equal(controller.comingClosedUnusedArea, controller.comingBudgetArea - committed);
  comingAreaIsConserved(controller);
});

test("pending Coming introduction pauses the clock and cancellation refunds without progress", () => {
  const { game, controller } = spawnContractGame();
  game.handleLogicalWaveComplete({ projectedFill: 0 });
  const area = game.continuousEncounter.visualArea(game.encounters.ENEMIES.normal);
  controller.comingCredit = area;
  controller.comingNoProgressDuration = 2.8;
  const reservation = game.continuousEncounter.commitSpawn(controller, "normal", area);
  const pending = { reservation, enemy: { type: "normal", x: -1000, y: -1000,
    ...game.encounters.ENEMIES.normal.stats,
    visualWidth: game.encounters.ENEMIES.normal.visualWidth,
    visualHeight: game.encounters.ENEMIES.normal.visualHeight } };
  controller.pendingReservations.push(pending);
  game.setPendingSpawnReservation(pending);
  game.setState({ runPhase: "INTRODUCTION_ACTIVE" });
  game.update(2);
  assert.equal(controller.comingNoProgressDuration, 2.8);
  assert.equal(game.continuousEncounter.closeComingUnused(controller, "pending"), false);
  game.cancelPendingContinuousSpawn();
  assert.equal(reservation.status, "CANCELED");
  assert.equal(controller.comingCommittedArea, 0);
  assert.equal(controller.comingRemainingArea, controller.comingBudgetArea);
  assert.equal(controller.comingNoProgressDuration, 2.8);
  game.cancelPendingContinuousSpawn();
  comingAreaIsConserved(controller);

  game.setState({ runPhase: "WAVE_ACTIVE" });
  game.setPlacementOverride(() => false);
  game.updateContinuousEncounter(0.2);
  assert.equal(controller.phase, "SETTLING");
  assert.equal(controller.comingClosedUnusedArea, controller.comingBudgetArea);
  assert.equal(game.enemies.length, 0);

  game.continuousEncounter.beginWaveComing(controller, 0, () => 0.5);
  controller.comingCredit = area;
  const revalidatedReservation = game.continuousEncounter.commitSpawn(controller, "normal", area);
  const revalidated = { reservation: revalidatedReservation,
    enemy: { ...pending.enemy, x: -1000, y: -1000 } };
  controller.pendingReservations.push(revalidated);
  assert.equal(game.finalizeContinuousSpawn(revalidated), false);
  assert.equal(revalidatedReservation.status, "CANCELED");
  assert.equal(controller.pendingReservations.length, 0);
  assert.equal(controller.comingCommittedArea, 0);
  assert.equal(game.enemies.length, 0);
  comingAreaIsConserved(controller);
});

test("matching seeds replay Type and Position draws without failed-Type recency", () => {
  function trace(override) {
    const { game, controller } = spawnContractGame();
    const typeDraws = [], positionDraws = [];
    const typeRng = controller.typeRng, positionRng = controller.positionRng;
    controller.typeRng = () => { const draw = typeRng(); typeDraws.push(draw); return draw; };
    controller.positionRng = () => { const draw = positionRng(); positionDraws.push(draw); return draw; };
    game.setPlacementOverride(override);
    for (let pulse = 0; pulse < 3; pulse++) game.updateContinuousEncounter(0.2);
    return { typeDraws, positionDraws, history: Array.from(controller.spawnHistory),
      spawned: Array.from(game.enemies, enemy => enemy.type) };
  }
  const failed = trace(() => false);
  assert.deepEqual(trace(() => false), failed);
  assert.deepEqual(failed.history, []);
  assert.equal(failed.positionDraws.length, failed.typeDraws.length * 2);
  const placed = trace(() => undefined);
  assert.equal(placed.typeDraws[0], failed.typeDraws[0]);
  assert.deepEqual(placed.positionDraws.slice(0, 2), failed.positionDraws.slice(0, 2));
  assert.ok(placed.history.length > 0);
});

test("Coming stall closure retains Settling arming and final-Wave Boss transition", () => {
  const { game, controller } = spawnContractGame();
  game.handleLogicalWaveComplete({ projectedFill: 0 });
  game.setPlacementOverride(() => false);
  for (let pulse = 0; pulse < 20; pulse++) game.updateContinuousEncounter(0.15);
  assert.equal(controller.phase, "SETTLING");
  // Supply an actual visible field at the readiness band; the controller still
  // computes Fill, N_ref and the stable-time gate through its production update.
  const camera = game.getCameraRuntime();
  const definition = game.encounters.ENEMIES.normal;
  for (let index = 0; index < 30; index++) {
    game.enemies.push(makeBehaviorEnemy(game, "normal", index + 1, {
      x: camera.x + 200, y: camera.y + 200,
      visualWidth: definition.visualWidth, visualHeight: definition.visualHeight,
      hasEnteredViewport: true
    }));
  }
  game.updateContinuousEncounter(0.25);
  assert.equal(controller.waveProgressArmed, false);
  game.updateContinuousEncounter(0.25);
  assert.equal(controller.phase, "NORMAL");
  assert.equal(controller.waveProgressArmed, true);
  assert.ok(controller.nRef > 0);
  game.startWave(4);
  game.handleLogicalWaveComplete({ projectedFill: 0.2 });
  assert.equal(game.getState().runPhase, "INTERMISSION");
  game.update(game.encounters.CONFIG.intermission);
  assert.equal(game.getState().runPhase, "BOSS_ACTIVE");
});

function campaignShotFixture(id) {
  const game = loadGame();
  startGame(game);
  game.setBattlefieldRuntime(openWorldRuntime());
  game.configureWeaponLoadout([id, "starter"]);
  game.enemies.length = 0;
  game.bullets.length = 0;
  Object.assign(game.player, { x: 100 - game.player.width / 2, y: 200 - game.player.height / 2 });
  return game;
}

test("Campaign projectile attacks connect all six weapons to regular damage and preserve fire cadence", () => {
  for (const [id, damage] of [["twin", 2.2], ["needle", 2.1 * (1 + .7 * 77 / 340)],
    ["flak", 2.6], ["helix", 2.7], ["comet-cannon", 3], ["prism", 3]]) {
    const game = campaignShotFixture(id);
    const enemy = makeEnemy(game, "normal", { x: 180, y: 180, hp: 100 });
    game.enemies.push(enemy);
    assert.equal(game.fireWeaponAttack(0), true, id);
    assert.equal(game.fireWeaponAttack(0), false, id);
    closeTo(game.weaponRuntime.timeUntilNextShot, 1 / game.weapon.fireRate);
    assert.equal(game.bullets.length, game.weapon.projectileCount);
    game.updateBullets(.5);
    game.handleBulletEnemyCollisions();
    closeTo(enemy.hp, 100 - damage);
    game.updateBullets(1);
    assert.equal(game.bullets.length, 0);
    closeTo(enemy.hp, 100 - damage);
  }
});

test("Campaign projectile Focusing Core charges only a committed attack including its Flak afterburst", () => {
  const game = campaignShotFixture("flak");
  game.setBuildState({ weaponEvolutionByWeaponId: { flak: "afterburst" } });
  game.setEquipment({ core: "focusing-core" });
  game.equipment.onSkill(game.equipmentRuntime);
  const core = game.equipmentRuntime.campaign["focusing-core"];
  game.weaponRuntime.timeUntilNextShot = 1;
  assert.equal(game.fireWeaponAttack(0), false);
  assert.equal(core.ready, true);
  game.weaponRuntime.timeUntilNextShot = 0;
  assert.equal(game.fireWeaponAttack(0), true);
  assert.equal(core.ready, false);
  closeTo(game.bullets[0].damage, 2.6 * 1.2);
  closeTo(game.weapon.damage, 2.6);
  const enemy = makeEnemy(game, "normal", { x: 180, y: 180, hp: 100 });
  game.enemies.push(enemy);
  game.updateBullets(.2);
  closeTo(enemy.hp, 100 - 2.6 * 1.2);
  const timer = game.bullets.find(shot => shot.campaignPart === "afterburst");
  const delay = timer.delayRemaining;
  game.openPause();
  game.update(1);
  closeTo(timer.delayRemaining, delay);
  game.closePause();
  game.switchActiveWeapon();
  game.setBuildState({});
  game.updateBullets(.4);
  closeTo(enemy.hp, 100 - 2.6 * 1.2 * 1.5);
  assert.equal(game.bullets.length, 0);
  game.weaponRuntime.timeUntilNextShot = 0;
  game.fireWeaponAttack(0);
  closeTo(game.bullets[0].damage, 2);
});

test("Campaign projectile Focusing Core applies once to legacy committed Burst shots", () => {
  const game = campaignShotFixture("burst");
  game.setEquipment({ core: "focusing-core" });
  game.equipment.onSkill(game.equipmentRuntime);
  assert.equal(game.fireWeaponAttack(0), true);
  game.updateWeaponRuntime(.22);
  assert.equal(game.bullets.length, 3);
  for (const shot of game.bullets) closeTo(shot.damage, 2 * 1.2);
});

test("Campaign projectile terrain reflections, delayed damage and stage cleanup use production owners", () => {
  const game = campaignShotFixture("prism");
  game.setBattlefieldRuntime(openWorldRuntime([
    { x: 204, y: 50, width: 10, height: 300, solid: true, blocksProjectiles: true }
  ]));
  const behind = makeEnemy(game, "normal", { x: 227, y: 180, hp: 100 });
  const banked = makeEnemy(game, "normal", { x: 30, y: 180, hp: 100 });
  game.enemies.push(behind, banked);
  game.fireWeaponAttack(0);
  game.updateBullets(.6);
  closeTo(banked.hp, 100 - 3 * .85);
  assert.equal(behind.hp, 100);
  const comet = campaignShotFixture("comet-cannon");
  const victim = makeEnemy(comet, "normal", { x: 205, y: 225, hp: 100 });
  comet.enemies.push(victim);
  comet.fireWeaponAttack(0);
  comet.updateBullets(.4);
  assert.ok(comet.bullets.some(shot => shot.campaignPart === "node"));
  comet.updateBullets(.2);
  closeTo(victim.hp, 98.5);
  comet.updateBullets(.2);
  assert.ok(comet.bullets.some(shot => shot.campaignPart === "node"));
  comet.clearStageRuntimeForTransition();
  assert.equal(comet.bullets.length, 0);
  assert.equal(comet.weaponEffects.length, 0);
});

test("Campaign projectile piercing a Relay cannot strike its overlapping Boss body", () => {
  const game = startRelayMarshalFixture();
  game.configureWeaponLoadout(["needle"]);
  const { boss, bossRuntime } = game.getState();
  const relay = bossRuntime.relay;
  const hpBefore = boss.hp;
  Object.assign(game.player, { x: boss.x - 60 - game.player.width / 2,
    y: relay.y + relay.height / 2 - game.player.height / 2 });
  assert.equal(game.fireWeaponAttack(0), true);
  game.updateBullets(65 / 840);
  assert.equal(relay.hp, relay.maxHp);
  assert.equal(boss.hp, hpBefore);
  game.updateBullets(.1);
  game.handleBulletBossCollisions();
  const distance = relay.x - (boss.x - 60) - 3;
  closeTo(relay.hp, relay.maxHp - 2.1 * (1 + .7 * distance / 340));
  assert.equal(boss.hp, hpBefore);
  game.updateBullets(.2);
  assert.equal(boss.hp, hpBefore);
});

test("Campaign projectile resolves a hull hit if the Relay moves out of the shot's path", () => {
  const game = startRelayMarshalFixture();
  game.configureWeaponLoadout(["needle"]);
  const { boss, bossRuntime } = game.getState();
  const relay = bossRuntime.relay, hpBefore = boss.hp;
  Object.assign(game.player, { x: boss.x - 60 - game.player.width / 2,
    y: relay.y + relay.height / 2 - game.player.height / 2 });
  game.fireWeaponAttack(0);
  game.updateBullets(65 / 840);
  assert.equal(boss.hp, hpBefore);
  boss.y -= relay.height;
  game.updateBullets(.1);
  assert.equal(relay.hp, relay.maxHp);
  closeTo(boss.hp, hpBefore - 2.1 * (1 + .7 * 65 / 340));
});
