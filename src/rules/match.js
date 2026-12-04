// One match. See README.md for the high-level form (A-02 to A-10, task H: combo and miss, task J: special targets).

import { checkCombo, comboAt } from './combo.js';
import { TARGET_TYPES, checkTargetTypes, pickType } from './target-types.js';

const STATUS_RUNNING = 'running';
const STATUS_OVER = 'over';

// Type names that have a special rule here (task J). One source: TARGET_TYPES.
const [TYPE_NORMAL, TYPE_BONUS, TYPE_FORBIDDEN] = TARGET_TYPES;

export function createMatch({ rules, random, typeQueue = [] }) {
  checkCombo(rules.combo);
  checkTargetTypes(rules.targetTypes, rules.targetRadius);
  const comboLevels = rules.combo.levels;
  const { area, pointsPerHit, targetRadius, maxTargets, difficulty } = rules;
  const { startNormalCount, forbiddenGap, spawnTries, types } = rules.targetTypes;

  let status = STATUS_RUNNING;
  let elapsedMs = 0;
  let score = 0;
  let lives = rules.lives;
  let nextSpawnAtMs = 0;
  let nextTargetId = 1;
  let spawnedCount = 0; // targets spawned in this match (task J)
  let streak = 0; // hits in sequence (task H)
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

  // Lives − 1. At 0 lives: match-end, status "over", no target. Returns true at the end.
  function loseLife(events) {
    lives -= 1;
    events.push({ type: 'life-lost', lives });
    if (lives > 0) return false;
    events.push({ type: 'match-end', score });
    status = STATUS_OVER;
    targets = [];
    return true;
  }

  // Task J: a forbidden target, and a bonus target with lostCostsLife false, end with no cost.
  function costsLifeAtEnd(target) {
    if (target.type === TYPE_FORBIDDEN) return false;
    if (target.type === TYPE_BONUS) return types[TYPE_BONUS].lostCostsLife;
    return true;
  }

  // Part "expire" (A-05, A-07, task J).
  // A newer target can have a shorter lifetime, so check every target.
  function expireTargets(events) {
    for (const target of [...targets]) {
      if (elapsedMs < target.bornAtMs + target.lifetimeMs) continue;
      targets.splice(targets.indexOf(target), 1);
      if (!costsLifeAtEnd(target)) {
        events.push({ type: 'target-gone', ...shape(target), targetType: target.type });
        continue;
      }
      streak = 0;
      events.push({ type: 'target-lost', ...shape(target), targetType: target.type });
      if (loseLife(events)) return;
    }
  }

  // Task J: the queue first, then the first normal targets, then one random() draw.
  function nextType() {
    if (typeQueue.length > 0) return { type: typeQueue[0], fromQueue: true };
    if (spawnedCount < startNormalCount) return { type: TYPE_NORMAL, fromQueue: false };
    return { type: pickType(types, random()), fromQueue: false };
  }

  // Finger safety (task J): a forbidden target keeps forbiddenGap to each other target.
  function isFree(x, y, type) {
    return targets.every((other) => {
      if (type !== TYPE_FORBIDDEN && other.type !== TYPE_FORBIDDEN) return true;
      return Math.hypot(x - other.x, y - other.y) >= forbiddenGap;
    });
  }

  // Draws x, then y, up to spawnTries times. Returns null if no position is free.
  function freePosition(radius, type) {
    for (let tries = 0; tries < spawnTries; tries += 1) {
      const x = area.x + radius + random() * (area.width - 2 * radius);
      const y = area.y + radius + random() * (area.height - 2 * radius);
      if (isFree(x, y, type)) return { x, y };
    }
    return null;
  }

  // Part "spawn" (A-03, A-04, task J).
  function spawnTarget(events) {
    if (elapsedMs < nextSpawnAtMs || targets.length >= maxTargets) return;
    const level = levelAt(elapsedMs);
    const radius = targetRadius;
    const { type, fromQueue } = nextType();
    const position = freePosition(radius, type);
    if (!position) return; // no spawn now; the next update tries again
    if (fromQueue) typeQueue.shift();
    const target = {
      id: nextTargetId,
      type,
      x: position.x,
      y: position.y,
      radius,
      bornAtMs: elapsedMs,
      lifetimeMs: Math.round(scaled('lifetimeMs', level) * types[type].lifetimeFactor),
    };
    nextTargetId += 1;
    spawnedCount += 1;
    targets.push(target);
    nextSpawnAtMs = elapsedMs + scaled('spawnIntervalMs', level);
    events.push({ type: 'target-spawn', ...shape(target), targetType: type });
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

  // Edges included (task H, "Miss").
  function inArea(x, y) {
    return x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height;
  }

  // The newest target that contains the point (task E: minRadius), or -1.
  function hitIndex(x, y, minRadius) {
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      const target = targets[i];
      if (Math.hypot(x - target.x, y - target.y) <= Math.max(target.radius, minRadius)) return i;
    }
    return -1;
  }

  // Task J: no points, streak 0, one life.
  function hitForbidden(target) {
    streak = 0;
    const events = [{ type: 'forbidden-hit', ...shape(target), targetType: target.type }];
    loseLife(events);
    return events;
  }

  // Task H, and task J for a bonus target.
  function hitScoring(target) {
    streak += 1;
    const { level, multiplier } = comboAt(comboLevels, streak);
    const factor = target.type === TYPE_BONUS ? types[TYPE_BONUS].pointsFactor : 1;
    const points = pointsPerHit * multiplier * factor;
    score += points;
    const events = [{
      type: 'hit', ...shape(target), points, score, streak, comboLevel: level, multiplier, targetType: target.type,
    }];
    if (target.type === TYPE_BONUS) events.push({ type: 'bonus-hit', ...shape(target), points, score });
    return events;
  }

  // Part "pointer" (A-06, task E: minRadius, task H: combo and miss, task J: types).
  function pointer(x, y, options = {}) {
    const minRadius = options?.minRadius ?? 0;
    if (!(Number.isFinite(minRadius) && minRadius >= 0)) {
      throw new RangeError(`minRadius must be a finite number >= 0, got ${minRadius}`);
    }
    if (status === STATUS_OVER) return [];
    const index = hitIndex(x, y, minRadius);
    if (index < 0) {
      if (inArea(x, y)) streak = 0; // a miss: no points lost, no life lost (D-16)
      return [];
    }
    const [target] = targets.splice(index, 1);
    return target.type === TYPE_FORBIDDEN ? hitForbidden(target) : hitScoring(target);
  }

  function comboState() {
    const { level, multiplier } = comboAt(comboLevels, streak);
    return { streak, level, multiplier, levels: comboLevels.length };
  }

  function snapshot() {
    return {
      status,
      elapsedMs,
      level: levelAt(elapsedMs),
      score,
      lives,
      targets: targets.map((t) => ({ ...t })),
      combo: comboState(),
    };
  }

  return { update, pointer, snapshot };
}
