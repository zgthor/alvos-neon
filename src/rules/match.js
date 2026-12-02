// One match. See README.md for the high-level form (A-02 to A-10).

const STATUS_RUNNING = 'running';
const STATUS_OVER = 'over';

export function createMatch({ rules, random }) {
  const { area, pointsPerHit, targetRadius, maxTargets, difficulty } = rules;

  let status = STATUS_RUNNING;
  let elapsedMs = 0;
  let score = 0;
  let lives = rules.lives;
  let nextSpawnAtMs = 0;
  let nextTargetId = 1;
  let targets = []; // oldest first

  // Part "difficulty" (A-08).
  function levelAt(timeMs) {
    return Math.floor(timeMs / difficulty.stepEveryMs);
  }

  function scaled(key, level) {
    const value = Math.round(difficulty.start[key] * difficulty.factor ** level);
    return Math.max(difficulty.min[key], value);
  }

  function shape(target) {
    return { targetId: target.id, x: target.x, y: target.y, radius: target.radius };
  }

  // Part "expire" (A-05, A-07).
  // A newer target can have a shorter lifetime, so check every target.
  function expireTargets(events) {
    for (const target of [...targets]) {
      if (elapsedMs < target.bornAtMs + target.lifetimeMs) continue;
      targets.splice(targets.indexOf(target), 1);
      lives -= 1;
      events.push({ type: 'target-lost', ...shape(target) });
      events.push({ type: 'life-lost', lives });
      if (lives <= 0) {
        events.push({ type: 'match-end', score });
        status = STATUS_OVER;
        targets = [];
        return;
      }
    }
  }

  // Part "spawn" (A-03, A-04).
  function spawnTarget(events) {
    if (elapsedMs < nextSpawnAtMs || targets.length >= maxTargets) return;
    const level = levelAt(elapsedMs);
    const radius = targetRadius;
    const x = area.x + radius + random() * (area.width - 2 * radius);
    const y = area.y + radius + random() * (area.height - 2 * radius);
    const target = {
      id: nextTargetId,
      x,
      y,
      radius,
      bornAtMs: elapsedMs,
      lifetimeMs: scaled('lifetimeMs', level),
    };
    nextTargetId += 1;
    targets.push(target);
    nextSpawnAtMs = elapsedMs + scaled('spawnIntervalMs', level);
    events.push({ type: 'target-spawn', ...shape(target) });
  }

  // Part "update" (A-10).
  function update(dtMs) {
    if (status === STATUS_OVER) return [];
    if (!(dtMs >= 0)) throw new RangeError(`dtMs must be >= 0, got ${dtMs}`);
    const events = [];
    elapsedMs += dtMs;
    expireTargets(events);
    if (status === STATUS_RUNNING) spawnTarget(events);
    return events;
  }

  // Part "pointer" (A-06, task E: minRadius).
  function pointer(x, y, options = {}) {
    const minRadius = options?.minRadius ?? 0;
    if (!(Number.isFinite(minRadius) && minRadius >= 0)) {
      throw new RangeError(`minRadius must be a finite number >= 0, got ${minRadius}`);
    }
    if (status === STATUS_OVER) return [];
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      const target = targets[i];
      if (Math.hypot(x - target.x, y - target.y) <= Math.max(target.radius, minRadius)) {
        targets.splice(i, 1);
        score += pointsPerHit;
        return [{ type: 'hit', ...shape(target), points: pointsPerHit, score }];
      }
    }
    return [];
  }

  function snapshot() {
    return {
      status,
      elapsedMs,
      level: levelAt(elapsedMs),
      score,
      lives,
      targets: targets.map((t) => ({ ...t })),
    };
  }

  return { update, pointer, snapshot };
}
