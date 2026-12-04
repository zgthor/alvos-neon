// Sound engine: makes each sound with one oscillator and one volume envelope.
// High-level form: ./README.md, parts "Engine", "Steps of a sound", "Master gain", and "Schema".

const WAVES = ['sine', 'square', 'sawtooth', 'triangle'];

// Schema of one sound (README part "Schema"). Each field is required.
const SOUND_LIMITS = {
  delayMs: [0, 2000],
  durationMs: [10, 3000],
  attackMs: [1, 200],
  peak: [0.05, 0.9],
  startHz: [20, 8000],
  endHz: [20, 8000],
};
const SOUND_FIELDS = ['wave', ...Object.keys(SOUND_LIMITS)];
const FLOOR_GAIN_LIMITS = [0.00001, 0.01];
const MUTE_RAMP_MS_LIMITS = [5, 100]; // task U

// The master gain values (task U). A contract, not a tunable value.
const GAIN_SOUND_ON = 1;
const GAIN_MUTED = 0;

const MS_PER_S = 1000;

const STATE_NONE = 'none';
const STATE_UNAVAILABLE = 'unavailable';
const STATE_SUSPENDED = 'suspended';

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkNumber(value, [min, max], path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${path} must be a finite number`);
  }
  if (value < min || value > max) {
    throw new RangeError(`${path} must be from ${min} to ${max}, not ${value}`);
  }
}

function checkSound(sound, path) {
  if (!isPlainObject(sound)) throw new RangeError(`${path} must be an object`);
  for (const key of Object.keys(sound)) {
    if (!SOUND_FIELDS.includes(key)) throw new RangeError(`${path}.${key} is not a known field`);
  }
  for (const field of SOUND_FIELDS) {
    if (!Object.hasOwn(sound, field)) throw new RangeError(`${path}.${field} is missing`);
  }
  if (!WAVES.includes(sound.wave)) {
    throw new RangeError(`${path}.wave must be one of ${WAVES.join(', ')}`);
  }
  for (const [field, limits] of Object.entries(SOUND_LIMITS)) {
    checkNumber(sound[field], limits, `${path}.${field}`);
  }
  if (sound.attackMs >= sound.durationMs) {
    throw new RangeError(`${path}.attackMs must be less than ${path}.durationMs`);
  }
}

function checkData(floorGain, sounds, muteRampMs) {
  checkNumber(floorGain, FLOOR_GAIN_LIMITS, 'floorGain');
  if (muteRampMs !== undefined) checkNumber(muteRampMs, MUTE_RAMP_MS_LIMITS, 'muteRampMs');
  if (!isPlainObject(sounds)) throw new RangeError('sounds must be an object');
  const names = Object.keys(sounds);
  if (names.length === 0) throw new RangeError('sounds must not be empty');
  for (const name of names) {
    const path = `sounds.${name}`;
    checkSound(sounds[name], path);
    if (floorGain >= sounds[name].peak) {
      throw new RangeError(`floorGain must be less than ${path}.peak`);
    }
  }
}

// Steps 1 to 6 of README part "Steps of a sound". Task U: the gain connects to the master gain.
function makeSound(context, output, sound, floorGain) {
  const t0 = context.currentTime + sound.delayMs / MS_PER_S;
  const a = sound.attackMs / MS_PER_S;
  const d = sound.durationMs / MS_PER_S;

  const osc = context.createOscillator();
  osc.type = sound.wave;

  osc.frequency.setValueAtTime(sound.startHz, t0);
  osc.frequency.exponentialRampToValueAtTime(sound.endHz, t0 + d);

  const g = context.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(sound.peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(floorGain, t0 + d);

  osc.connect(g);
  g.connect(output);

  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };

  osc.start(t0);
  osc.stop(t0 + d);
}

function resumeIfSuspended(context) {
  if (context.state !== STATE_SUSPENDED) return;
  try {
    const result = context.resume();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    // A failed resume must not stop the game.
  }
}

function gainOf(muted) {
  return muted ? GAIN_MUTED : GAIN_SOUND_ON;
}

export function createSoundEngine({ createContext, floorGain, sounds, muteRampMs }) {
  checkData(floorGain, sounds, muteRampMs);
  const table = Object.freeze(
    Object.fromEntries(Object.entries(sounds).map(([name, s]) => [name, Object.freeze({ ...s })])),
  );

  let context = null;
  let output = null; // the master gain (task U)
  let unavailable = false;
  let muted = false;

  // R-05: the context is made only at the first play, at most one time.
  // Task U: the master gain comes with the context, and connects to the destination one time.
  function getContext() {
    if (context || unavailable) return context;
    try {
      context = createContext();
      output = context.createGain();
      output.gain.setValueAtTime(gainOf(muted), context.currentTime);
      output.connect(context.destination);
    } catch {
      context = null;
      output = null;
      unavailable = true;
    }
    return context;
  }

  function has(name) {
    return Object.hasOwn(table, name);
  }

  function play(name) {
    if (!has(name)) throw new RangeError(`unknown sound: ${name}`);
    const ctx = getContext();
    if (!ctx) return;
    resumeIfSuspended(ctx);
    makeSound(ctx, output, table[name], floorGain);
  }

  // Task E: a release event unlocks the sound on a phone. It makes no sound.
  function unlock() {
    const ctx = getContext();
    if (ctx) resumeIfSuspended(ctx);
  }

  function state() {
    if (unavailable) return STATE_UNAVAILABLE;
    if (!context) return STATE_NONE;
    return context.state;
  }

  // Task U: the context and the master gain, for the music. It never makes the context (R-05).
  function audio() {
    if (!context) return null;
    return { context, output };
  }

  // Task U, part "Master gain". With no muteRampMs, the change is at once.
  function setMuted(value) {
    if (typeof value !== 'boolean') throw new RangeError(`setMuted: muted must be a boolean, got ${typeof value}`);
    muted = value;
    if (!output) return;
    const t = context.currentTime;
    const param = output.gain;
    param.cancelScheduledValues(t);
    if (muteRampMs === undefined) {
      param.setValueAtTime(gainOf(muted), t);
      return;
    }
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(gainOf(muted), t + muteRampMs / MS_PER_S);
  }

  return { play, has, state, unlock, audio, setMuted, isMuted: () => muted };
}
