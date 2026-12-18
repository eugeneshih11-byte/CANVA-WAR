// Immutable Weapon content and deterministic projectile math.
(function (global) {
  function freeze(value) {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  const MAX_FIRE_RATE = 12;
  const WEAPON_CALIBRATION = freeze({
    starter: { damage: 2, fireRate: 4, bulletSpeed: 480, bulletSize: 10,
      projectileCount: 1, spreadDegrees: 0, pierce: 0 },
    scatter: { damage: 1, fireRate: 2.2, bulletSpeed: 360, bulletSize: 9,
      projectileCount: 5, spreadDegrees: 14, pierce: 0, maxRange: 260 },
    piercer: { damage: 3, fireRate: 1.8, bulletSpeed: 720, bulletSize: 10,
      projectileCount: 1, spreadDegrees: 0, pierce: 4 },
    burst: { damage: 1.5, fireRate: 1.4, bulletSpeed: 520, bulletSize: 9,
      projectileCount: 1, spreadDegrees: 0, pierce: 0, burstCount: 3, burstSpacing: 0.11 },
    launcher: { damage: 2, fireRate: 0.8, bulletSpeed: 260, bulletSize: 14,
      projectileCount: 1, spreadDegrees: 0, pierce: 0, explosionRadius: 80 },
    "arc-blade": { damage: 2, fireRate: 1.5, sweepRange: 105, sweepHalfAngleDegrees: 55 },
    twin: { damage: 1.1, fireRate: 3.4, bulletSpeed: 510, bulletSize: 8,
      projectileCount: 2, spreadDegrees: 0, pierce: 0, maxRange: 320,
      campaignEffects: { laneSpacing: 24, pairedHitMultiplier: 1 } },
    needle: { damage: 2.1, fireRate: 2.1, bulletSpeed: 840, bulletSize: 6,
      projectileCount: 1, spreadDegrees: 0, pierce: 1, maxRange: 620,
      campaignEffects: { fullChargeDistance: 340, fullChargeMultiplier: 1.7, chargedBonusPierce: 0 } },
    flak: { damage: 2.6, fireRate: 3.45, bulletSpeed: 410, bulletSize: 10,
      projectileCount: 1, spreadDegrees: 0, pierce: 0, maxRange: 210,
      campaignEffects: { shardCount: 6, shardSpeed: 410, shardSize: 6, shardRange: 86,
        secondaryRingDelay: 0, secondaryRingDamageMultiplier: 0 } },
    helix: { damage: 1.35, fireRate: 3.6, bulletSpeed: 415, bulletSize: 8,
      projectileCount: 2, spreadDegrees: 0, pierce: 0, maxRange: 360,
      campaignEffects: { waveAmplitude: 12, waveLength: 145, crestDamageMultiplier: 1 } },
    "comet-cannon": { damage: 3, fireRate: 2.8, bulletSpeed: 300, bulletSize: 13,
      projectileCount: 1, spreadDegrees: 0, pierce: 0, maxRange: 390,
      campaignEffects: { nodeSpacing: 105, nodeDelay: 0.22, nodeRadius: 34, nodeDamageMultiplier: 0.5 } },
    prism: { damage: 3, fireRate: 3.2, bulletSpeed: 590, bulletSize: 8,
      projectileCount: 1, spreadDegrees: 0, pierce: 0, maxRange: 670,
      campaignEffects: { ricochetCount: 1, ricochetDamageMultiplier: 0.85,
        forkAngleDegrees: 0, forkDamageMultiplier: 0 } }
  });
  const makeWeapon = (id, name, attackKind, supportedWeaponUpgrades, buildTags, extra = {}) => freeze({
    id, name, attackKind, supportedWeaponUpgrades, buildTags, ...WEAPON_CALIBRATION[id], ...extra
  });
  const DEFINITIONS = freeze({
    starter: makeWeapon("starter", "Starter", "projectile", ["rapid-fire", "heavy-shot", "split-shot"], ["Projectile"]),
    scatter: makeWeapon("scatter", "Scatter", "projectile", ["rapid-fire", "heavy-shot", "split-shot"], ["Projectile", "Multi-hit"]),
    piercer: makeWeapon("piercer", "Piercer", "projectile", ["rapid-fire", "heavy-shot", "split-shot"], ["Projectile", "Pierce"]),
    burst: makeWeapon("burst", "Burst", "burst", ["rapid-fire", "heavy-shot"], ["Projectile", "Multi-hit"]),
    launcher: makeWeapon("launcher", "Launcher", "launcher", ["rapid-fire", "heavy-shot"], ["Projectile", "AoE"]),
    "arc-blade": makeWeapon("arc-blade", "Arc Blade", "arc", ["rapid-fire", "heavy-shot"], ["Melee", "AoE"], {
      bulletSpeed: 0, bulletSize: 0, projectileCount: 0, spreadDegrees: 0, pierce: 0
    }),
    twin: makeWeapon("twin", "Twin", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile", "Multi-hit"], {
      campaignStage: 3
    }),
    needle: makeWeapon("needle", "Needle", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile", "Pierce"], {
      campaignStage: 12
    }),
    flak: makeWeapon("flak", "Flak", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile", "AoE"], {
      campaignStage: 27
    }),
    helix: makeWeapon("helix", "Helix", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile", "Multi-hit"], {
      campaignStage: 44
    }),
    "comet-cannon": makeWeapon("comet-cannon", "Comet Cannon", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile", "AoE"], {
      campaignStage: 66
    }),
    prism: makeWeapon("prism", "Prism", "projectile", ["rapid-fire", "heavy-shot"], ["Projectile"], {
      campaignStage: 89
    })
  });
  const STARTER = DEFINITIONS.starter;
  const WEAPON_LIST = freeze(Object.values(DEFINITIONS));

  // Armory copy describes stable attack behavior. Numeric base stats are
  // resolved from the Weapon and Build owners at render time, while Build
  // progression remains entirely owned by build.js.
  const WEAPON_REFERENCES = freeze({
    starter: {
      role: "Precise generalist",
      overview: "A dependable single-projectile Weapon with a fast, direct firing pattern.",
      intendedUse: "Use it as a flexible baseline for focused fire and straightforward projectile Builds.",
      statFields: ["damage", "fireRate", "bulletSpeed", "projectileCount"],
      mechanics: [
        "Each attack fires one projectile in the aimed direction.",
        "The projectile damages its first valid target, then ends."
      ],
      sharedInteractions: {
        "rapid-fire": "Raises the cadence of its direct single-shot attacks.",
        "heavy-shot": "Trades some cadence for stronger, larger projectiles.",
        "split-shot": "Adds angled projectiles and reduces damage per projectile."
      }
    },
    scatter: {
      role: "Close-range fan",
      overview: "A multi-projectile Weapon that fills a broad fan with short-range pellets.",
      intendedUse: "Fight near groups or large targets where several pellets can connect before their range expires.",
      statFields: ["damage", "fireRate", "bulletSpeed", "projectileCount", "spreadDegrees", "maxRange"],
      mechanics: [
        "Each attack fires five independent pellets with equal angular spacing across the fan.",
        "Every pellet tracks its own hits and can damage one target before ending; separate pellets may hit the same target.",
        "Pellets expire after their maximum travel range."
      ],
      sharedInteractions: {
        "rapid-fire": "Produces pellet fans more often.",
        "heavy-shot": "Strengthens every pellet while reducing fan cadence.",
        "split-shot": "Adds pellets to the fan, fixes base spacing at 12°, and reduces damage per pellet."
      }
    },
    piercer: {
      role: "Line penetrator",
      overview: "A fast penetrating projectile Weapon built to travel through aligned enemies.",
      intendedUse: "Line up targets so one shot can spend its full traversal capacity.",
      statFields: ["damage", "fireRate", "bulletSpeed", "projectileCount", "pierce"],
      mechanics: [
        "Each attack fires one fast projectile in the aimed direction.",
        "Base Pierce 4 lets that projectile continue through four targets and end on the fifth distinct target.",
        "A projectile cannot damage the same target twice during one traversal."
      ],
      sharedInteractions: {
        "rapid-fire": "Sends penetrating lines more often.",
        "heavy-shot": "Increases each traversal hit while reducing attack cadence.",
        "split-shot": "Adds angled penetrating projectiles and reduces damage per projectile."
      }
    },
    burst: {
      role: "Committed precision volley",
      overview: "A projectile Weapon that commits three closely spaced shots to one aimed direction.",
      intendedUse: "Hold a target in the volley line so the complete sequence connects.",
      statFields: ["damage", "fireRate", "bulletSpeed", "burstCount", "burstSpacing"],
      mechanics: [
        "Starting an attack commits all three shots using the aim captured at initiation.",
        "Shots are released in sequence at the listed internal spacing.",
        "Switching Weapons after initiation does not cancel the committed sequence."
      ],
      sharedInteractions: {
        "rapid-fire": "Shortens the delay between complete Burst attacks, not their internal spacing.",
        "heavy-shot": "Strengthens every shot in the sequence while reducing attack cadence."
      }
    },
    launcher: {
      role: "Impact area damage",
      overview: "A slow projectile Weapon whose primary impact damages targets in an explosion.",
      intendedUse: "Aim into groups and use the blast radius to catch nearby enemies together.",
      statFields: ["damage", "fireRate", "bulletSpeed", "explosionRadius"],
      mechanics: [
        "The projectile detonates when it hits a target or blocking Battlefield geometry.",
        "The primary explosion applies resolved damage once to each valid target inside its radius.",
        "The projectile ends when its impact explosion resolves."
      ],
      sharedInteractions: {
        "rapid-fire": "Launches impact explosions more often.",
        "heavy-shot": "Strengthens each explosion while reducing launch cadence."
      }
    },
    "arc-blade": {
      role: "Close-range sweep",
      overview: "An instant melee arc that strikes every valid target inside its aimed sweep.",
      intendedUse: "Face clustered enemies at close range to damage several with one swing.",
      statFields: ["damage", "fireRate", "sweepRange", "sweepHalfAngleDegrees"],
      mechanics: [
        "Each attack resolves immediately in a frontal arc centered on the aim direction.",
        "Every valid target inside the sweep is hit once; no projectile is created.",
        "Sweep half-angle measures from the aim line to either edge of the arc."
      ],
      sharedInteractions: {
        "rapid-fire": "Allows melee sweeps more often.",
        "heavy-shot": "Strengthens every target hit while reducing sweep cadence."
      }
    },
    twin: {
      role: "Parallel fire",
      overview: "Two parallel rounds bracket the aim line at a fixed separation.",
      intendedUse: "Straddle a wide target with both lanes or catch enemies advancing side by side.",
      statFields: ["damage", "fireRate", "bulletSpeed", "projectileCount", "maxRange"],
      mechanics: [
        "Each attack fires two rounds from opposite sides of the aim line, 24px apart at base.",
        "Each round ends on its first target. Both rounds can hit the same target.",
        "Bench Rest closes the lanes. Duplex rewards landing both rounds on the same enemy."
      ],
      sharedInteractions: {
        "rapid-fire": "Fires more pairs and contributes to Duplex.",
        "heavy-shot": "Strengthens both rounds while reducing pair cadence."
      }
    },
    needle: {
      role: "Long-range penetrator",
      overview: "A fast, narrow round gains damage as it travels.",
      intendedUse: "Keep distance and lead aligned enemies so the round reaches them at full charge.",
      statFields: ["damage", "fireRate", "bulletSpeed", "pierce", "maxRange"],
      mechanics: [
        "Damage rises with travel distance, reaching 1.70× at 340px at base.",
        "The round can hit two distinct targets at base.",
        "Accelerator brings full charge closer. Throughline grants two additional penetrations at full charge."
      ],
      sharedInteractions: {
        "rapid-fire": "Sends charging rounds more often.",
        "heavy-shot": "Strengthens the round at every distance and contributes to Throughline."
      }
    },
    flak: {
      role: "Radial fragmentation",
      overview: "A carrier opens into a ring of short-range shards.",
      intendedUse: "Place the burst between nearby enemies by managing the carrier's travel distance.",
      statFields: ["damage", "fireRate", "bulletSpeed", "maxRange"],
      mechanics: [
        "The carrier releases six shards at its range limit or on contact with a target or wall.",
        "Damage is listed per shard. Each shard ends on its first target, and each enemy can take one hit per ring.",
        "Packed Canister adds shards. Afterburst repeats the ring with offset angles and half damage."
      ],
      sharedInteractions: {
        "rapid-fire": "Places fragmentation rings more often and contributes to Afterburst.",
        "heavy-shot": "Strengthens each shard while reducing carrier cadence."
      }
    },
    helix: {
      role: "Oscillating fire",
      overview: "Two rounds weave across the aim line on mirrored paths.",
      intendedUse: "Place the crossing points on a single target or catch separated targets near the outer turns.",
      statFields: ["damage", "fireRate", "bulletSpeed", "projectileCount", "maxRange"],
      mechanics: [
        "The two rounds begin on the aim line and weave to opposite sides, crossing every 72.5px of forward travel.",
        "Each round ends on its first target. Both rounds can hit the same target.",
        "Wide Winding widens the weave. Resonant Crests amplifies hits near its edges."
      ],
      sharedInteractions: {
        "rapid-fire": "Sends mirrored pairs more often.",
        "heavy-shot": "Strengthens both rounds and contributes to Resonant Crests."
      }
    },
    "comet-cannon": {
      role: "Delayed trail blasts",
      overview: "A heavy round leaves timed blasts along its path.",
      intendedUse: "Fire down a chase lane so approaching enemies cross the trail as it detonates.",
      statFields: ["damage", "fireRate", "bulletSpeed", "maxRange"],
      mechanics: [
        "The cannon round ends on impact. Every 105px of travel at base, it leaves a node.",
        "Each node detonates after 0.22s and deals half the cannon round's damage once per target in range.",
        "Dense Trail places nodes closer together. Overlapping Wake widens their blasts so adjacent nodes can hit the same enemy."
      ],
      sharedInteractions: {
        "rapid-fire": "Lays trails more often and contributes to Overlapping Wake.",
        "heavy-shot": "Strengthens direct hits and node blasts while reducing fire cadence."
      }
    },
    prism: {
      role: "Bank shots",
      overview: "A fast round reflects off blocking geometry and can reach targets from a new angle.",
      intendedUse: "Use nearby walls to reach across corners or reach enemies outside the initial aim line.",
      statFields: ["damage", "fireRate", "bulletSpeed", "maxRange"],
      mechanics: [
        "The round reflects once off blocking geometry at base. Each reflection retains 85% of its pre-impact damage.",
        "The round ends on its first enemy hit or when its total travel range is spent.",
        "Polished Faces adds reflections. Spectrum Fork creates one angled branch on the first reflection."
      ],
      sharedInteractions: {
        "rapid-fire": "Fires bank shots more often.",
        "heavy-shot": "Strengthens reflected rounds and contributes to Spectrum Fork."
      }
    }
  });

  function getProjectileAngles(aimAngle, projectileCount = 1, spreadDegrees = 0) {
    if (!Number.isFinite(aimAngle)) throw new Error("Invalid aim angle");
    if (!Number.isInteger(projectileCount) || projectileCount < 1) throw new Error("Invalid projectile count");
    if (!Number.isFinite(spreadDegrees) || spreadDegrees < 0) throw new Error("Invalid projectile spacing");
    const spacing = spreadDegrees * Math.PI / 180;
    return Array.from({ length: projectileCount }, (_, index) =>
      aimAngle + (index - (projectileCount - 1) / 2) * spacing);
  }

  function getProjectileDirections(aimAngle, projectileCount = 1, spreadDegrees = 0) {
    return getProjectileAngles(aimAngle, projectileCount, spreadDegrees)
      .map(angle => ({ angle, x: Math.cos(angle), y: Math.sin(angle) }));
  }

  // This small private-state generator lets Upgrade choices use an RNG stream that
  // is independent from Encounter generation. Tests can inject any RNG directly.
  function createSeededRng(seed) {
    let state = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : Date.now() >>> 0;
    return function seededRandom() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  const api = Object.freeze({
    MAX_FIRE_RATE,
    TECHNICAL_FIRE_RATE_CAP: MAX_FIRE_RATE,
    WEAPON_CALIBRATION,
    STARTER,
    STARTER_WEAPON: STARTER,
    DEFINITIONS,
    WEAPON_LIST,
    WEAPON_REFERENCES,
    getProjectileAngles,
    getProjectileDirections,
    createSeededRng
  });
  global.Weapons = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
