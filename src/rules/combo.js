// Combo levels: schema check and level of a streak. See README.md, part "Combo".
// No import, no DOM. The levels and multipliers come from rules.json, key `combo` (R-33).

// Schema limits (README part "Combo"). A contract, not a tunable value.
const LEVEL_COUNT_LIMITS = [2, 8];
const MAX_MULTIPLIER = 10;
const FIRST_LEVEL = Object.freeze({ minStreak: 0, multiplier: 1 });
const LEVEL_FIELDS = Object.keys(FIRST_LEVEL);
const COMBO_FIELDS = ['levels'];

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkFields(object, fields, path) {
  if (!isPlainObject(object)) throw new RangeError(`${path} must be an object`);
  for (const key of Object.keys(object)) {
    if (!fields.includes(key)) throw new RangeError(`${path}.${key} is not a known field`);
  }
  for (const field of fields) {
    if (!Object.hasOwn(object, field)) throw new RangeError(`${path}.${field} is missing`);
  }
}

function checkLevel(level, previous, path) {
  checkFields(level, LEVEL_FIELDS, path);
  for (const field of LEVEL_FIELDS) {
    if (!Number.isInteger(level[field])) throw new RangeError(`${path}.${field} must be an integer`);
    if (previous === null && level[field] !== FIRST_LEVEL[field]) {
      throw new RangeError(`${path}.${field} must be ${FIRST_LEVEL[field]}, not ${level[field]}`);
    }
    if (previous !== null && level[field] <= previous[field]) {
      throw new RangeError(`${path}.${field} must be greater than in the level before`);
    }
  }
  if (level.multiplier > MAX_MULTIPLIER) {
    throw new RangeError(`${path}.multiplier must be ${MAX_MULTIPLIER} or less, not ${level.multiplier}`);
  }
}

// Throws RangeError with the path of the first break of the schema.
export function checkCombo(combo) {
  checkFields(combo, COMBO_FIELDS, 'combo');
  const { levels } = combo;
  const [min, max] = LEVEL_COUNT_LIMITS;
  if (!Array.isArray(levels)) throw new RangeError('combo.levels must be an array');
  if (levels.length < min || levels.length > max) {
    throw new RangeError(`combo.levels must have ${min} to ${max} levels, not ${levels.length}`);
  }
  levels.forEach((level, i) => checkLevel(level, i === 0 ? null : levels[i - 1], `combo.levels[${i}]`));
}

// Level (1-based) and multiplier of a streak: the last level whose minStreak is at most the streak.
export function comboAt(levels, streak) {
  const index = Math.max(0, levels.findLastIndex((level) => level.minStreak <= streak));
  return { level: index + 1, multiplier: levels[index].multiplier };
}
