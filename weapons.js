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
    "arc-blade": { damage: 2, fireRate: 1.5, sweepRange: 105, sweepHalfAngleDegrees: 55 }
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
