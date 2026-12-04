// Connects bus events to sounds. High-level form: ./README.md, part "Connection".

// The event types of task A (docs/specs/task-a-basic-game.md) and of task J
// (docs/specs/task-j-special-targets.md). A contract, not a tunable value.
const EVENT_TYPES = Object.freeze([
  'button',
  'match-start',
  'target-spawn',
  'hit',
  'target-lost',
  'life-lost',
  'match-end',
  'bonus-hit',
  'forbidden-hit',
  'target-gone',
]);

function checkName(name, engine, path) {
  if (typeof name !== 'string' || !engine.has(name)) {
    throw new RangeError(`${path}: unknown sound ${String(name)}`);
  }
}

// A value is a name, or a list of names: one for each combo level (task H).
function checkEvents(events, engine) {
  if (typeof events !== 'object' || events === null || Array.isArray(events)) {
    throw new RangeError('events must be an object');
  }
  for (const [type, value] of Object.entries(events)) {
    const path = `events.${type}`;
    if (!EVENT_TYPES.includes(type)) throw new RangeError(`${path}: unknown event type`);
    if (!Array.isArray(value)) {
      checkName(value, engine, path);
      continue;
    }
    if (value.length === 0) throw new RangeError(`${path}[0]: missing, the list must not be empty`);
    value.forEach((name, i) => checkName(name, engine, `${path}[${i}]`));
  }
}

// The name for one event: list[clamp(comboLevel, 1, length) - 1]. No integer comboLevel: the first name.
function nameFor(value, event) {
  if (!Array.isArray(value)) return value;
  const level = Number.isInteger(event?.comboLevel) ? event.comboLevel : 1;
  return value[Math.min(Math.max(level, 1), value.length) - 1];
}

// Removes one handler. The bus gives an unsubscribe function from on(), or has off(type, handler).
function unsubscribe(bus, type, handler, result) {
  if (typeof result === 'function') result();
  else if (typeof bus.off === 'function') bus.off(type, handler);
}

export function connectSounds({ bus, engine, events }) {
  checkEvents(events, engine);
  const subscriptions = Object.entries(events).map(([type, value]) => {
    const handler = (event) => engine.play(nameFor(value, event));
    const result = bus.on(type, handler);
    return { type, handler, result };
  });

  let connected = true;
  return function off() {
    if (!connected) return;
    connected = false;
    for (const { type, handler, result } of subscriptions) unsubscribe(bus, type, handler, result);
  };
}
