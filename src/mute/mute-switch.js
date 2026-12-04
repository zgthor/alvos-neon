// Mute switch (task U). See README.md for the high-level form. No import, no DOM, no global.

// Length limits of the storage key: the rule of the block record (task K). A contract, not a tunable value.
const KEY_LENGTH_LIMITS = [1, 100];

// The stored values. A contract of the stored format, not a tunable value.
const STORED_MUTED = '1';
const STORED_SOUND_ON = '0';

function checkArguments(getStorage, key) {
  const [min, max] = KEY_LENGTH_LIMITS;
  if (typeof key !== 'string' || key.length < min || key.length > max) {
    throw new RangeError(`createMuteSwitch: key must be a string of ${min} to ${max} characters`);
  }
  if (getStorage !== undefined && typeof getStorage !== 'function') {
    throw new RangeError('createMuteSwitch: getStorage must be a function or absent');
  }
}

// Part "Storage". Any failure gives null: the state lives only in memory.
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

// Part "Read": only the exact stored value of "muted" gives muted.
function readMuted(storage, key) {
  if (!storage) return false;
  try {
    return storage.getItem(key) === STORED_MUTED;
  } catch {
    return false;
  }
}

export function createMuteSwitch({ getStorage, key } = {}) {
  checkArguments(getStorage, key);
  const storage = openStorage(getStorage);
  let muted = readMuted(storage, key);

  // Part "toggle". A failed write keeps the new state in memory for the life of the page.
  function toggle() {
    muted = !muted;
    if (storage) {
      try {
        storage.setItem(key, muted ? STORED_MUTED : STORED_SOUND_ON);
      } catch {
        // Ignored: the state stays in memory.
      }
    }
    return muted;
  }

  return Object.freeze({ muted: () => muted, toggle });
}
