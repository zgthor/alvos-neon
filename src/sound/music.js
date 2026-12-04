// Background music (task U): notes of music.json, made with the oscillators of the sound engine.
// High-level form: ./README.md, parts "Music", "Steps of a note", and "Schema of music.json".
// No import, no DOM, no global.

// The limits of the schema (spec task U, "Schema of music.json"). A contract, not a tunable value.
const WAVES = ['sine', 'square', 'sawtooth', 'triangle'];
const FLOOR_GAIN_LIMITS = [0.00001, 0.01];
const TOP_LIMITS = {
  bpm: [40, 240],
  beatsPerLoop: [1, 512],
  gain: [0.01, 1],
  startDelayMs: [0, 2000],
  fadeOutMs: [1, 2000],
  scheduleAheadMs: [20, 2000],
};
const TOP_KEYS = [...Object.keys(TOP_LIMITS), 'events', 'voices'];
const VOICE_LIMITS = { attackMs: [1, 200], peak: [0.05, 0.9] };
const VOICE_KEYS = ['wave', 'attackMs', 'peak', 'notes'];
const VOICE_COUNT_LIMITS = [1, 8];
const NOTE_COUNT_LIMITS = [1, 512];
const NOTE_KEYS = ['beat', 'beats', 'hz'];
const HZ_LIMITS = [20, 8000];

const MS_PER_S = 1000;
const S_PER_MIN = 60;

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkFinite(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${path} must be a finite number`);
  }
}

function checkNumber(value, [min, max], path) {
  checkFinite(value, path);
  if (value < min || value > max) {
    throw new RangeError(`${path} must be from ${min} to ${max}, not ${value}`);
  }
}

function checkCount(count, [min, max], path) {
  if (count < min || count > max) throw new RangeError(`${path} must have ${min} to ${max} items, not ${count}`);
}

// Exactly the keys of the list: no unknown key, no missing key.
function checkKeys(object, keys, path) {
  if (!isPlainObject(object)) throw new RangeError(`${path} must be an object`);
  for (const key of Object.keys(object)) {
    if (!keys.includes(key)) throw new RangeError(`${path}.${key} is not a known key`);
  }
  for (const key of keys) {
    if (!Object.hasOwn(object, key)) throw new RangeError(`${path}.${key} is missing`);
  }
}

function checkNote(note, voice, music, path) {
  checkKeys(note, NOTE_KEYS, path);
  checkFinite(note.beat, `${path}.beat`);
  if (note.beat < 0) throw new RangeError(`${path}.beat must be 0 or more`);
  checkFinite(note.beats, `${path}.beats`);
  if (note.beats <= 0) throw new RangeError(`${path}.beats must be more than 0`);
  if (note.beat + note.beats > music.beatsPerLoop) {
    throw new RangeError(`${path}: beat + beats must be at most beatsPerLoop`);
  }
  checkNumber(note.hz, HZ_LIMITS, `${path}.hz`);
  const lengthMs = note.beats * (S_PER_MIN / music.bpm) * MS_PER_S;
  if (voice.attackMs >= lengthMs) {
    throw new RangeError(`${path}: the attackMs of the voice must be less than the note length (${lengthMs} ms)`);
  }
}

function checkVoice(voice, floorGain, music, path) {
  checkKeys(voice, VOICE_KEYS, path);
  if (!WAVES.includes(voice.wave)) throw new RangeError(`${path}.wave must be one of ${WAVES.join(', ')}`);
  for (const [key, limits] of Object.entries(VOICE_LIMITS)) checkNumber(voice[key], limits, `${path}.${key}`);
  if (voice.peak <= floorGain) throw new RangeError(`${path}.peak must be more than floorGain`);
  if (!Array.isArray(voice.notes)) throw new RangeError(`${path}.notes must be an array`);
  checkCount(voice.notes.length, NOTE_COUNT_LIMITS, `${path}.notes`);
  voice.notes.forEach((note, i) => checkNote(note, voice, music, `${path}.notes[${i}]`));
}

// Part "Schema of music.json". connectMusic checks the pairs of `events`.
function checkData(floorGain, music) {
  checkNumber(floorGain, FLOOR_GAIN_LIMITS, 'floorGain');
  checkKeys(music, TOP_KEYS, 'music');
  for (const [key, limits] of Object.entries(TOP_LIMITS)) checkNumber(music[key], limits, `music.${key}`);
  if (!Number.isInteger(music.beatsPerLoop)) throw new RangeError('music.beatsPerLoop must be an integer');
  if (!isPlainObject(music.events)) throw new RangeError('music.events must be an object');
  if (!isPlainObject(music.voices)) throw new RangeError('music.voices must be an object');
  const names = Object.keys(music.voices);
  checkCount(names.length, VOICE_COUNT_LIMITS, 'music.voices');
  for (const name of names) checkVoice(music.voices[name], floorGain, music, `music.voices.${name}`);
}

// The notes of all voices, as plain values with the voice sound.
function noteList(music) {
  return Object.values(music.voices).flatMap((voice) => voice.notes.map((note) => Object.freeze({
    wave: voice.wave, attackMs: voice.attackMs, peak: voice.peak, beat: note.beat, beats: note.beats, hz: note.hz,
  })));
}

function readAudio(getAudio) {
  try {
    return getAudio() ?? null;
  } catch {
    return null;
  }
}

export function createMusic({ getAudio, floorGain, music } = {}) {
  if (typeof getAudio !== 'function') throw new RangeError('getAudio must be a function');
  checkData(floorGain, music);
  const notes = noteList(music);
  const beat = S_PER_MIN / music.bpm; // seconds
  const loopLength = music.beatsPerLoop * beat; // L, seconds

  let playing = false;
  let session = null; // { context, gain, loopStart, nextLoop: [k of each note], live: Map osc → stop time }

  // Steps 1 to 6 of README part "Steps of a note".
  function makeNote(note, t0) {
    const { context, gain, live } = session;
    const a = note.attackMs / MS_PER_S;
    const d = note.beats * beat;

    const osc = context.createOscillator();
    osc.type = note.wave;
    osc.frequency.setValueAtTime(note.hz, t0);
    osc.frequency.exponentialRampToValueAtTime(note.hz, t0 + d);

    const g = context.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(note.peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(floorGain, t0 + d);

    osc.connect(g);
    g.connect(gain);

    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
      live.delete(osc);
    };

    osc.start(t0);
    osc.stop(t0 + d);
    live.set(osc, t0 + d);
  }

  // The time of the occurrence of note `i` in loop `k`.
  function timeOf(i, k) {
    return session.loopStart + k * loopLength + notes[i].beat * beat;
  }

  // Part "update": a new session at the first update with audio.
  function openSession(audio) {
    const { context, output } = audio;
    const gain = context.createGain();
    gain.gain.value = music.gain;
    gain.gain.setValueAtTime(music.gain, context.currentTime);
    gain.connect(output);
    session = {
      context,
      gain,
      loopStart: context.currentTime + music.startDelayMs / MS_PER_S,
      nextLoop: notes.map(() => 0),
      live: new Map(),
    };
  }

  function update() {
    if (!playing) return;
    const audio = readAudio(getAudio);
    if (!audio) return;
    if (!session) openSession(audio);
    const now = session.context.currentTime;
    const horizon = now + music.scheduleAheadMs / MS_PER_S;
    notes.forEach((note, i) => {
      let k = session.nextLoop[i];
      // Skip each past occurrence: never made (a gap with no update).
      if (timeOf(i, k) < now) k = Math.max(k, Math.floor((now - timeOf(i, 0)) / loopLength));
      while (timeOf(i, k) < now) k += 1;
      while (timeOf(i, k) < horizon) {
        makeNote(note, timeOf(i, k));
        k += 1;
      }
      session.nextLoop[i] = k;
    });
  }

  // Part "stop": the music gain fades to 0; each live oscillator stops by the end of the fade.
  function stop() {
    playing = false;
    if (!session) return;
    const { context, gain, live } = session;
    session = null;
    const t = context.currentTime;
    const end = t + music.fadeOutMs / MS_PER_S;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, end);
    for (const [osc, stopTime] of live) osc.stop(Math.min(stopTime, end));
  }

  // Part "start": the next update starts the music at beat 0.
  function start() {
    if (playing) stop();
    playing = true;
  }

  return Object.freeze({ start, stop, update, playing: () => playing });
}
