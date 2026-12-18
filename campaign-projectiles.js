// The game owns the live projectile list, hit consequences and stage lifetime.
// All distances here are world pixels, including Helix's forward range budget.
(function (global) {
  const EPSILON = 1e-8;
  const TAU = Math.PI * 2;

  function fire(weapon, angle, attackId, createProjectile) {
    const profile = { ...weapon.campaignEffects };
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const pair = weapon.id === "twin" ? { firstTarget: null } : null;
    for (let i = 0; i < weapon.projectileCount; i++) {
      const side = i === 0 ? -1 : 1;
      const offset = pair ? side * profile.laneSpacing / 2 : 0;
      createProjectile(direction, weapon, attackId, {
        campaignEffects: profile, campaignPart: "main", angle, side, pair,
        distance: 0, nextNode: profile.nodeSpacing, bounces: 0
      }, { x: -direction.y * offset, y: direction.x * offset });
    }
  }

  // Sweep the whole shot against the target. The general terrain movement helper
  // stops at the last discrete step, which omits both the exact time and normal
  // needed to charge a Needle or spend a Prism's remaining distance after a bank.
  function contact(shot, dx, dy, rect) {
    const left = rect.x - shot.width - shot.x, right = rect.x + rect.width - shot.x;
    const top = rect.y - shot.height - shot.y, bottom = rect.y + rect.height - shot.y;
    if (Math.abs(dx) < EPSILON && (left >= -EPSILON || right <= EPSILON)) return null;
    if (Math.abs(dy) < EPSILON && (top >= -EPSILON || bottom <= EPSILON)) return null;
    const xIn = Math.abs(dx) < EPSILON ? -Infinity : (dx > 0 ? left : right) / dx;
    const xOut = Math.abs(dx) < EPSILON ? Infinity : (dx > 0 ? right : left) / dx;
    const yIn = Math.abs(dy) < EPSILON ? -Infinity : (dy > 0 ? top : bottom) / dy;
    const yOut = Math.abs(dy) < EPSILON ? Infinity : (dy > 0 ? bottom : top) / dy;
    const enter = Math.max(xIn, yIn), exit = Math.min(xOut, yOut);
    if (exit <= Math.max(0, enter) + EPSILON || enter > 1 + EPSILON) return null;
    return { t: Math.max(0, Math.min(1, enter)),
      nx: xIn >= yIn ? -Math.sign(dx) : 0, ny: yIn > xIn ? -Math.sign(dy) : 0 };
  }

  function flightStep(shot, distance, remaining) {
    // Chords of <= 3 forward pixels keep the widest Helix within 0.06 px
    // of its actual curve, even when one frame covers a whole oscillation.
    const helix = shot.weaponId === "helix", step = helix ? Math.min(3, remaining) : remaining;
    const sideways = helix ? weave(shot, distance + step) - weave(shot, distance) : 0;
    return { step, dx: shot.directionX * step - shot.directionY * sideways,
      dy: shot.directionY * step + shot.directionX * sideways };
  }

  // The live Relay is inset on all sides. A swept shot aimed at it would
  // otherwise always stop at the outer hull. Allow it through the hull only
  // while the remaining path intersects the Relay, then resolve actual contact
  // normally. Re-evaluate moving targets each frame, without locking on.
  function aimedAtRelay(shot, relay) {
    if (!relay || relay.hp <= 0) return false;
    const probe = { x: shot.x, y: shot.y, width: shot.width, height: shot.height };
    let remaining = shot.remainingRange, distance = shot.distance;
    while (remaining > EPSILON) {
      const { step, dx, dy } = flightStep(shot, distance, remaining);
      if (contact(probe, dx, dy, relay)) return true;
      probe.x += dx;
      probe.y += dy;
      distance += step;
      remaining -= step;
    }
    return false;
  }

  function firstContact(shot, dx, dy, world) {
    const { bounds, obstacles, targets, boss } = world;
    const tx = dx > EPSILON ? (bounds.width - shot.width - shot.x) / dx
      : dx < -EPSILON ? -shot.x / dx : Infinity;
    const ty = dy > EPSILON ? (bounds.height - shot.height - shot.y) / dy
      : dy < -EPSILON ? -shot.y / dy : Infinity;
    let first = Math.min(tx, ty) <= 1
      ? { t: Math.max(0, Math.min(tx, ty)), nx: tx <= ty ? -Math.sign(dx) : 0,
        ny: ty < tx ? -Math.sign(dy) : 0 } : null;
    for (const obstacle of obstacles) {
      const hit = contact(shot, dx, dy, obstacle);
      if (hit && (!first || hit.t < first.t)) first = hit;
    }
    // Cover wins exact ties. The caller supplies relay before body and regular
    // enemies in the game's usual reverse insertion order for equal distances.
    for (const target of targets) {
      if (target.hp <= 0 || shot.hitTargets.has(boss || target)) continue;
      const hit = contact(shot, dx, dy, target);
      if (hit && (!first || hit.t < first.t - EPSILON)) {
        if (target === boss && aimedAtRelay(shot, world.relay)) continue;
        first = { ...hit, target };
      }
    }
    return first;
  }

  function child(parent, part, x, y, damage, angle, size, speed, range) {
    return { weaponId: parent.weaponId, attackId: parent.attackId, campaignEffects: parent.campaignEffects,
      campaignPart: part, x: x - size / 2, y: y - size / 2, width: size, height: size,
      damage, angle, directionX: Math.cos(angle), directionY: Math.sin(angle), speed,
      distance: 0, remainingRange: range, hitTargets: new Set() };
  }

  // Sub-frame time is spent once. A carrier can emit a timer and shards, the
  // timer can emit shards, and neither a shard nor a Prism fork can spawn again.
  function emit(shot, remainingTime, world) {
    world.spawn(shot);
    return remainingTime > EPSILON && advance(shot, remainingTime, world);
  }

  function timer(shot, part, x, y, damage, delay) {
    return { weaponId: shot.weaponId, attackId: shot.attackId, campaignEffects: shot.campaignEffects,
      campaignPart: part, x, y, width: 0, height: 0, angle: shot.angle, damage,
      delayRemaining: delay, delay };
  }

  function ring(shot, x, y, remainingTime, world) {
    const p = shot.campaignEffects, step = TAU / p.shardCount;
    const secondary = shot.campaignPart === "afterburst";
    const ringHits = new Set(), children = [];
    world.flash(x, y, p.shardRange * .24);
    for (let i = 0; i < p.shardCount; i++) {
      const shard = child(shot, "shard", x, y, shot.damage, shot.angle + step * (i + (secondary ? .5 : 0)),
        p.shardSize, p.shardSpeed, p.shardRange);
      shard.ringHits = ringHits;
      children.push(shard);
    }
    if (!secondary && p.secondaryRingDelay > 0) children.push(timer(shot, "afterburst", x, y,
      shot.damage * p.secondaryRingDamageMultiplier, p.secondaryRingDelay));
    // Commit the full ring before any hit can pause for an upgrade.
    for (const child of children) world.spawn(child);
    return remainingTime > EPSILON && children.some(child => advance(child, remainingTime, world));
  }

  function tickTimer(shot, dt, world) {
    shot.delayRemaining -= dt;
    if (shot.delayRemaining > EPSILON) return false;
    const { x, y } = shot;
    if (shot.campaignPart === "afterburst") {
      world.remove(shot);
      return ring(shot, x, y, -shot.delayRemaining, world);
    }
    // Capture blast membership once, then resume after a level-up. Later
    // spawns and enemies returning from another wave cannot join this blast.
    if (!shot.impacts) {
      const radius = shot.campaignEffects.nodeRadius;
      world.flash(x, y, radius);
      shot.impacts = world.targets.filter(target => {
        const dx = Math.max(target.x - x, 0, x - target.x - target.width);
        const dy = Math.max(target.y - y, 0, y - target.y - target.height);
        return target.hp > 0 && dx * dx + dy * dy <= radius * radius;
      });
      if (world.boss) shot.impacts.length = Math.min(1, shot.impacts.length);
    }
    while (shot.impacts.length) {
      const target = shot.impacts.shift();
      if (target.hp <= 0 || !world.targets.includes(target)) continue;
      if (world.hit(target, shot.damage, shot)) {
        if (!shot.impacts.length) world.remove(shot);
        return true;
      }
    }
    world.remove(shot);
    return false;
  }

  function reflect(shot, hit, remainingTime, world) {
    const p = shot.campaignEffects;
    const dot = shot.directionX * hit.nx + shot.directionY * hit.ny;
    shot.directionX -= 2 * dot * hit.nx;
    shot.directionY -= 2 * dot * hit.ny;
    shot.bounces++;
    shot.damage *= p.ricochetDamageMultiplier;
    if (shot.bounces !== 1 || !p.forkAngleDegrees) return false;
    const angle = Math.atan2(shot.directionY, shot.directionX);
    const cross = shot.directionX * hit.ny - shot.directionY * hit.nx;
    const forkAngle = angle + (cross < 0 ? -1 : 1) * p.forkAngleDegrees * Math.PI / 180;
    const fork = child(shot, "fork", shot.x + shot.width / 2, shot.y + shot.height / 2,
      shot.damage * p.forkDamageMultiplier, forkAngle, shot.width, shot.speed, shot.remainingRange);
    return emit(fork, remainingTime, world);
  }

  function weave(shot, distance) {
    const p = shot.campaignEffects;
    return shot.side * p.waveAmplitude * Math.sin(TAU * distance / p.waveLength);
  }

  function impact(shot, target, world) {
    const p = shot.campaignEffects, key = world.boss || target;
    let multiplier = 1, pierce = false;
    if (shot.pair) {
      if (shot.pair.firstTarget === target) multiplier = p.pairedHitMultiplier;
      else shot.pair.firstTarget = target;
    } else if (shot.weaponId === "needle") {
      const charged = shot.distance >= p.fullChargeDistance - EPSILON;
      const charge = charged ? 1 : shot.distance / p.fullChargeDistance;
      multiplier += (p.fullChargeMultiplier - 1) * charge;
      const capacity = shot.pierceRemaining + (charged ? p.chargedBonusPierce : 0);
      pierce = shot.hitTargets.size < capacity;
    } else if (p.crestOffset !== undefined && Math.abs(weave(shot, shot.distance)) >= p.crestOffset) {
      multiplier = p.crestDamageMultiplier;
    }
    shot.hitTargets.add(key);
    if (pierce) world.pierce(shot);
    else world.remove(shot);
    // Each shard stops on first contact, including contact with a target already
    // damaged by another shard in its ring.
    if (shot.ringHits?.has(key)) return { pierce, stopped: false };
    shot.ringHits?.add(key);
    return { pierce, stopped: world.hit(target, shot.damage * multiplier, shot) };
  }

  function advance(shot, dt, world) {
    if (shot.delay !== undefined) return tickTimer(shot, dt, world);
    const p = shot.campaignEffects;
    let remainingTime = Math.max(0, dt);
    do {
      const { step, dx, dy } = flightStep(shot, shot.distance,
        Math.min(shot.speed * remainingTime, shot.remainingRange));
      const hit = firstContact(shot, dx, dy, world);
      const fraction = hit?.t ?? 1, travel = step * fraction;
      shot.x += dx * fraction;
      shot.y += dy * fraction;
      shot.distance += travel;
      shot.remainingRange -= travel;
      remainingTime = Math.max(0, remainingTime - travel / shot.speed);
      const x = shot.x + shot.width / 2, y = shot.y + shot.height / 2;
      while (shot.nextNode <= shot.distance + EPSILON) {
        const back = shot.distance - shot.nextNode;
        const node = timer(shot, "node", x - shot.directionX * back, y - shot.directionY * back,
          shot.damage * p.nodeDamageMultiplier, p.nodeDelay);
        shot.nextNode += p.nodeSpacing;
        if (emit(node, remainingTime + back / shot.speed, world)) return true;
      }
      const spent = shot.remainingRange <= EPSILON;
      if (shot.weaponId === "flak" && shot.campaignPart === "main" && (hit || spent)) {
        world.remove(shot);
        return ring(shot, x, y, remainingTime, world);
      }
      if (hit?.target) {
        const { stopped, pierce } = impact(shot, hit.target, world);
        if (stopped || !pierce) return stopped;
      } else if (hit && !spent && shot.weaponId === "prism" && shot.campaignPart === "main" &&
          shot.bounces < p.ricochetCount) {
        if (reflect(shot, hit, remainingTime, world)) return true;
      } else if (hit) {
        world.remove(shot);
        return false;
      }
      if (spent) {
        world.remove(shot);
        return false;
      }
    } while (remainingTime > EPSILON);
    return false;
  }

  function drawTimer(ctx, shot) {
    const node = shot.campaignPart === "node";
    const radius = node ? shot.campaignEffects.nodeRadius : 15;
    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.strokeStyle = node ? "#ffb85977" : "#ff8fa8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff3bb";
    ctx.beginPath();
    ctx.arc(0, 0, 5 + 6 * shot.delayRemaining / shot.delay, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  const api = Object.freeze({ fire, advance, drawTimer });
  global.CampaignProjectiles = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
