// Saved record (task K). See README.md for the high-level form. No import, no DOM, no global.

// Length limits of the storage key. A contract, not a tunable value.
const KEY_LENGTH_LIMITS = [1, 100];

// The best score that is valid as a record: a safe integer, 0 or more.
function isScore(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function checkArguments(getStorage, key) {
  const [min, max] = KEY_LENGTH_LIMITS;
  if (typeof key !== 'string' || key.length < min || key.length > max) {
    throw new RangeError(`createRecord: key must be a string of ${min} to ${max} characters`);
  }
  if (getStorage !== undefined && typeof getStorage !== 'function') {
    throw new RangeError('createRecord: getStorage must be a function or absent');
  }
}

// Part "Storage". Any failure gives null: the record lives only in memory.
function openStorage(getStorage) {
  if (getStorage === undefined) return null;
  try {
    const storage = getStorage();
    const isStorage = storage !== null && typeof storage === 'object'
      && typeof storage.getItem === 'function' && typeof storage.setItem === 'function';
    return isStorage ? storage : null;
  } catch {
    return null;
  }
}

// Part "Read": the stored value must be the exact decimal text of a record.
function parseStored(text) {
  if (typeof text !== 'string') return 0;
  const value = Number(text);
  return isScore(value) && String(value) === text ? value : 0;
}

export function createRecord({ getStorage, key } = {}) {
  checkArguments(getStorage, key);
  const storage = openStorage(getStorage);

  function read() {
    if (!storage) return 0;
    try {
      return parseStored(storage.getItem(key));
    } catch {
      return 0;
    }
  }

  function write(score) {
    if (!storage) return;
    try {
      storage.setItem(key, String(score));
    } catch {
      // A failed write keeps the record in memory for the life of the page.
    }
  }

  let best = read();

  // Part "submit". A bad score throws before any read or write.
  function submit(score) {
    if (!isScore(score)) throw new RangeError(`submit: score must be a safe integer >= 0, got ${score}`);
    const previous = Math.max(best, read());
    const isNew = score > previous;
    best = isNew ? score : previous;
    if (isNew) write(score);
    return { best, previous, isNew };
  }

  return Object.freeze({ best: () => best, submit });
}
