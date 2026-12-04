// Target types: schema check and pick of a type. See README.md, part "Special targets".
// No import, no DOM. The weights, factors, and gap come from rules.json, key `targetTypes` (R-33).

// The type names, in pick order. A contract, not a tunable value.
export const TARGET_TYPES = Object.freeze(['normal', 'bonus', 'forbidden']);

// Schema limits (README part "Special targets"). A contract, not a tunable value.
const LIMITS = Object.freeze({
  startNormalCount: [0, 20],
  spawnTries: [1, 50],
  maxForbiddenGap: 300,
  weight: [0, 100],
  minNormalWeight: 1,
  lifetimeFactor: [0.5, 2],
  pointsFactor: [2, 10],
});
const TOP_FIELDS = ['startNormalCount', 'forbiddenGap', 'spawnTries', 'types'];
const COMMON_TYPE_FIELDS = ['weight', 'lifetimeFactor'];
const TYPE_FIELDS = Object.freeze({
  normal: COMMON_TYPE_FIELDS,
  bonus: [...COMMON_TYPE_FIELDS, 'pointsFactor', 'lostCostsLife'],
  forbidden: COMMON_TYPE_FIELDS,
});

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

function checkNumber(value, [min, max], path, { integer = false } = {}) {
  const valid = integer ? Number.isInteger(value) : Number.isFinite(value);
  if (!valid) throw new RangeError(`${path} must be ${integer ? 'an integer' : 'a finite number'}`);
  if (value < min || value > max) throw new RangeError(`${path} must be ${min} to ${max}, not ${value}`);
}

function checkType(name, item, path) {
  checkFields(item, TYPE_FIELDS[name], path);
  const minWeight = name === 'normal' ? LIMITS.minNormalWeight : LIMITS.weight[0];
  checkNumber(item.weight, [minWeight, LIMITS.weight[1]], `${path}.weight`, { integer: true });
  checkNumber(item.lifetimeFactor, LIMITS.lifetimeFactor, `${path}.lifetimeFactor`);
  if (name !== 'bonus') return;
  checkNumber(item.pointsFactor, LIMITS.pointsFactor, `${path}.pointsFactor`, { integer: true });
  if (typeof item.lostCostsLife !== 'boolean') {
    throw new RangeError(`${path}.lostCostsLife must be a boolean`);
  }
}

// Throws RangeError with the path of the first break of the schema.
export function checkTargetTypes(targetTypes, targetRadius) {
  const path = 'targetTypes';
  checkFields(targetTypes, TOP_FIELDS, path);
  checkNumber(targetTypes.startNormalCount, LIMITS.startNormalCount, `${path}.startNormalCount`, { integer: true });
  checkNumber(targetTypes.forbiddenGap, [2 * targetRadius, LIMITS.maxForbiddenGap], `${path}.forbiddenGap`);
  checkNumber(targetTypes.spawnTries, LIMITS.spawnTries, `${path}.spawnTries`, { integer: true });
  checkFields(targetTypes.types, TARGET_TYPES, `${path}.types`);
  for (const name of TARGET_TYPES) checkType(name, targetTypes.types[name], `${path}.types.${name}`);
}

// r in [0, 1). w = r × (sum of the weights). The first type whose running sum is greater than w.
export function pickType(types, r) {
  const total = TARGET_TYPES.reduce((sum, name) => sum + types[name].weight, 0);
  const w = r * total;
  let runningSum = 0;
  for (const name of TARGET_TYPES) {
    runningSum += types[name].weight;
    if (runningSum > w) return name;
  }
  // Only a rounding of r × total up to total comes here: the last type with a weight.
  return TARGET_TYPES.findLast((name) => types[name].weight > 0);
}
