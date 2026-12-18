// A chapter is one five-stage Run. Only the highest cleared stage survives it.
(function (root) {
  "use strict";
  const KEY = "canva-war-campaign-v1";
  const regions = [
    ["Solar Reach", "Bluehaven", "Amber Belt", "Twin Moons", "Ion Veil"],
    ["Glass Frontier", "Frostwake", "Crystal Sea", "Aurora Rift", "Polar Crown"],
    ["Ember Expanse", "Red Quarry", "Cinderfall", "Molten Core", "Solar Forge"],
    ["Phantom Drift", "Violet Tide", "Ghost Fleet", "Prism Storm", "Dark Mirror"],
    ["Final Eclipse", "Ashen Orbit", "Event Horizon", "Dying Sun", "Black Zenith"]
  ];
  const stops = ["Approach", "Crossing", "Outpost", "Breach", "Citadel"];
  const catalog = [...Weapons.WEAPON_LIST, ...Object.values(CanvaWarEquipment.EQUIPMENT)];
  function unlocks(number) {
    return catalog.filter(item => item.campaignStage === number).map(item => item.name);
  }
  const chapters = regions.flatMap(([region, ...names], r) => names.map((name, i) => ({
    region, name, stages: stops.map((title, offset) => {
      const number = (4 * r + i) * 5 + offset + 1;
      return { number, waveCount: CampaignRoster.waveCounts[offset], title: number === 100 ? "Last Light" : name + " " + title,
        boss: CampaignBoss.title(number), unlocks: unlocks(number) };
    })
  })));
  function read() {
    try {
      const data = JSON.parse(root.localStorage.getItem(KEY));
      if (data?.version === 1 && Number.isInteger(data.cleared) &&
          data.cleared >= 0 && data.cleared <= 100) return data.cleared;
    } catch { /* A storage-restricted browser can still play in memory. */ }
    return 0;
  }
  function clear(previous, number) {
    if (number !== previous + 1 || number > 100) return previous;
    const cleared = Math.max(read(), number);
    try { root.localStorage.setItem(KEY, JSON.stringify({ version: 1, cleared })); } catch {}
    return cleared;
  }
  function canStart(first, cleared) {
    return Number.isInteger(first) && first >= 1 && first <= 96 && first % 5 === 1 && first <= cleared + 1;
  }
  function createAttempt(seed, first, base) {
    const plan = CampaignRoster.plan(seed, first, Encounters.ENEMIES);
    const stages = plan.stages.map(({ number, roster, waves }, index) => {
      const introductions = waves.map((pool, wave) =>
        Object.freeze(pool.filter(id => !waves[wave - 1]?.includes(id))));
      return Object.freeze({ ...base, id: "campaign-" + number, number,
        seed: (seed + Math.imul(index, 0x9e3779b9)) >>> 0,
        waveCount: waves.length, continuousEnemyTypes: roster, continuousEligibility: waves,
        introductions: Object.freeze(introductions), mechanics: Object.freeze([]),
        enemyScaling: Object.freeze({ hpMultiplier: 1 + Math.floor((number - 1) / 20) * 0.08,
          damageMultiplier: 1, speedMultiplier: 1 + Math.floor((number - 1) / 20) * 0.025 }),
        boss: [3, 5, 7, 10].includes((number - 1) % 10 + 1) && number !== 100
          ? "boss-2-relay-marshal" : "boss-1",
        bossHp: number === 100 ? 390 : 44 + index * 12 + Math.floor(number * 0.95) });
    });
    return { seed, roster: plan.roster, stages: Object.freeze(stages), salvos: 0, hull: 0, capacitors: 0 };
  }
  const rewards = [
    { id: "repair", visualLabel: "HULL", title: "Repair", description: "Gain 1 max HP and repair 3 HP." },
    { id: "salvo", visualLabel: "WEAPONS", title: "Salvo", description: "Deal 12% more damage with every hit." },
    { id: "capacitor", visualLabel: "SYSTEMS", title: "Capacitor", description: "Full power, one shield and 20% faster power gain." }
  ];
  root.Campaign = Object.freeze({ chapters, unlocks, read, clear, canStart, createAttempt, rewards });
})(globalThis);
