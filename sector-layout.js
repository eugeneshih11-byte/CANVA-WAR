// Handcrafted campaign geometry. Coordinates are in 20 px navigation cells.
(function (global) {
  "use strict";

  const CELL = 20;
  const COLUMNS = 80;
  const ROWS = 60;

  // Each group moves as one piece so its docked edges remain flush.
  // Rectangles are [left, top, width, height]. Keep the central court clear.
  const arenas = [
    {
      name: "broken-ring",
      groups: [
        // Four bent walls form an inner court with four radial exits.
        [[19, 13, 10, 3], [29, 13, 7, 3], [19, 16, 3, 10]],
        [[44, 13, 8, 3], [52, 13, 9, 3], [58, 16, 3, 10]],
        [[19, 34, 3, 10], [19, 44, 9, 3], [28, 44, 8, 3]],
        [[58, 34, 3, 10], [44, 44, 7, 3], [51, 44, 10, 3]]
      ]
    },
    {
      name: "split-canyon",
      groups: [
        // Long parallel cliffs with staggered breaches and outward shelves.
        [[24, 10, 4, 9], [24, 19, 4, 8], [16, 10, 8, 3]],
        [[24, 35, 4, 8], [24, 43, 4, 7], [15, 47, 9, 3]],
        [[52, 10, 4, 7], [52, 17, 4, 7], [56, 21, 9, 3]],
        [[52, 32, 4, 9], [52, 41, 4, 9], [56, 32, 8, 3]]
      ]
    },
    {
      name: "switchbacks",
      groups: [
        // Alternating tall baffles force a slalom across the side lanes.
        [[9, 10, 3, 12], [9, 22, 3, 12], [12, 31, 2, 3]],
        [[24, 26, 3, 12], [24, 38, 3, 12], [22, 26, 2, 3]],
        [[53, 10, 3, 12], [53, 22, 3, 12], [56, 31, 2, 3]],
        [[68, 26, 3, 12], [68, 38, 3, 12], [66, 26, 2, 3]],
        [[34, 11, 12, 3]],
        [[34, 46, 12, 3]]
      ]
    },
    {
      name: "pinwheel",
      groups: [
        // Each blade turns clockwise around the court. The outer tips
        // interrupt straight perimeter shots without closing the bypass.
        [[31, 15, 10, 3], [41, 15, 8, 3], [31, 9, 3, 6]],
        [[56, 20, 3, 10], [56, 30, 3, 9], [59, 20, 10, 3]],
        [[31, 42, 8, 3], [39, 42, 10, 3], [46, 45, 3, 6]],
        [[21, 21, 3, 9], [21, 30, 3, 10], [11, 37, 10, 3]]
      ]
    },
    {
      name: "freight-crossing",
      groups: [
        // Two horizontal barricades have offset crossing gates. The middle
        // lane allows a long sprint, with end stops shielding its exits.
        [[10, 15, 11, 3], [21, 15, 10, 3], [10, 18, 3, 6]],
        [[39, 15, 11, 3], [50, 15, 10, 3], [60, 15, 10, 3],
          [67, 9, 3, 6]],
        [[10, 42, 10, 3], [20, 42, 10, 3], [30, 42, 11, 3],
          [10, 45, 3, 6]],
        [[49, 42, 10, 3], [59, 42, 11, 3], [67, 36, 3, 6]]
      ]
    },
    {
      name: "four-forts",
      groups: [
        // Broad T-shaped strongholds shelter their rear approaches.
        // The two transverse islands divide the north and south approaches.
        [[12, 16, 12, 3], [16, 19, 4, 7]],
        [[56, 16, 12, 3], [60, 19, 4, 7]],
        [[12, 41, 12, 3], [16, 33, 4, 8]],
        [[56, 41, 12, 3], [60, 33, 4, 8]],
        [[35, 10, 10, 3], [39, 13, 2, 5]],
        [[35, 47, 10, 3], [39, 42, 2, 5]]
      ]
    }
  ];

  // Local seed folding deliberately consumes no gameplay or placement RNG.
  function seedWord(seed) {
    const numeric = Number(seed);
    if (Number.isFinite(numeric)) return Math.trunc(numeric) >>> 0;
    const value = String(seed ?? "");
    let result = 2166136261;
    for (let i = 0; i < value.length; i++) {
      result = Math.imul(result ^ value.charCodeAt(i), 16777619);
    }
    return result >>> 0;
  }

  function mix(word) {
    word = Math.imul(word ^ (word >>> 16), 0x7feb352d);
    word = Math.imul(word ^ (word >>> 15), 0x846ca68b);
    return (word ^ (word >>> 16)) >>> 0;
  }

  function stageNumber(stage) {
    const value = stage && typeof stage === "object"
      ? stage.number ?? stage.stageNumber ?? stage.id
      : stage;
    const match = String(value ?? "").match(/\d+/);
    const number = match ? Number(match[0]) : 1;
    return Number.isSafeInteger(number) && number > 0 ? number : 1;
  }

  function create(stage, seed, source, actorFootprints) {
    const index = (stageNumber(stage) - 1) % arenas.length;
    const arena = arenas[index];
    const word = seedWord(seed);
    const mirrorX = Boolean(word & 1);
    const mirrorY = Boolean(word & 2);
    const variation = mix((word >>> 2) ^ Math.imul(index + 1, 0x9e3779b1));

    // A shared one-cell translation preserves every inter-group clearance.
    // Asymmetric offsets also distinguish mirrors of symmetric floor plans.
    const dx = (variation & 1) ? 1 : -1;
    const dy = (variation & 2) ? 1 : -1;
    const obstacles = [];

    arena.groups.forEach((group, groupIndex) => {
      group.forEach(([left, top, width, height], partIndex) => {
        const column = left + dx;
        const row = top + dy;
        obstacles.push(Object.freeze({
          id: `sector-${arena.name}-${groupIndex + 1}-${partIndex + 1}`,
          x: (mirrorX ? COLUMNS - column - width : column) * CELL,
          y: (mirrorY ? ROWS - row - height : row) * CELL,
          width: width * CELL,
          height: height * CELL,
          solid: true,
          blocksProjectiles: true
        }));
      });
    });

    // Footprints are validated by Battlefields against the completed runtime.
    // Geometry stays identical when actor registration order changes.
    return Object.freeze({
      id: source.id,
      viewport: Object.isFrozen(source.viewport)
        ? source.viewport : Object.freeze({ ...source.viewport }),
      bounds: Object.isFrozen(source.bounds)
        ? source.bounds : Object.freeze({ ...source.bounds }),
      playerSpawnRatio: Object.isFrozen(source.playerSpawnRatio)
        ? source.playerSpawnRatio : Object.freeze({ ...source.playerSpawnRatio }),
      playerSpawn: Object.freeze({ x: 780, y: 580 }),
      obstacles: Object.freeze(obstacles)
    });
  }

  const name = stage => arenas[(stage - 1) % arenas.length].name.replaceAll("-", " ");

  // The central court is deliberately passable. Use mirrored positions so
  // both ends of the link are visible from the initial camera.
  function pads(stage, seed, field, geometry) {
    const tilt = ((stage + seed) % 4) * Math.PI / 4;
    const result = [];
    for (let i = 0; i < 4; i++) {
      const angle = tilt + i * Math.PI / 2;
      for (const distance of [246, 214, 180, 150]) {
        const x = Math.round(800 + Math.cos(angle) * distance);
        const y = Math.round(600 + Math.sin(angle) * distance);
        if (!geometry.isStaticPositionValid({ x: x - 40, y: y - 40, width: 80, height: 80 }, field)) continue;
        result.push({ x, y, radius: 34, kind: i % 2 ? "boost" : "gate", angle, cooldown: 0 });
        break;
      }
    }
    const gates = result.filter(p => p.kind === "gate");
    for (const gate of gates) {
      const other = gates.find(p => p !== gate);
      if (other) gate.angle = Math.atan2(other.y - gate.y, other.x - gate.x);
    }
    return result;
  }

  function traverse(pads, dt, player, dashing, field, geometry, bodies) {
    for (const pad of pads) pad.cooldown = Math.max(0, pad.cooldown - dt);
    const cx = player.x + player.width / 2, cy = player.y + player.height / 2;
    for (const pad of pads) {
      if (pad.cooldown || Math.hypot(cx - pad.x, cy - pad.y) > pad.radius) continue;
      if (pad.kind === "boost") {
        pad.cooldown = 8;
        return "boost";
      }
      if (!dashing) continue;
      const exit = pads.find(other => other !== pad && other.kind === "gate");
      if (!exit || exit.cooldown) continue;
      const landing = { x: exit.x - player.width / 2, y: exit.y - player.height / 2,
        width: player.width, height: player.height };
      if (!geometry.isStaticPositionValid(landing, field) ||
          bodies.some(body => body.hp > 0 && geometry.overlaps(landing, body, 6))) continue;
      player.x = landing.x;
      player.y = landing.y;
      pad.cooldown = exit.cooldown = 8;
      return "gate";
    }
    return null;
  }

  const api = Object.freeze({ create, name, pads, traverse });
  global.SectorLayout = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
