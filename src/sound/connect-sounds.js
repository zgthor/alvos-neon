// Connects bus events to sounds. High-level form: ./README.md, part "Connection".

// The event types of task A (docs/specs/task-a-basic-game.md). A contract, not a tunable value.
const EVENT_TYPES = Object.freeze([
  'button',
  'match-start',
  'target-spawn',
  'hit',
  'target-lost',
  'life-lost',
  'match-end',
]);

function checkEvents(events, engine) {
  if (typeof events !== 'object' || events === null || Array.isArray(events)) {
    throw new RangeError('events must be an object');
  }
  for (const [type, name] of Object.entries(events)) {
    const path = `events.${type}`;
    if (!EVENT_TYPES.includes(type)) throw new RangeError(`${path}: unknown event type`);
    if (typeof name !== 'string' || !engine.has(name)) {
      throw new RangeError(`${path}: unknown sound ${String(name)}`);
    }
  }
}

// Removes one handler. The bus gives an unsubscribe function from on(), or has off(type, handler).
function unsubscribe(bus, type, handler, result) {
  if (typeof result === 'function') result();
  else if (typeof bus.off === 'function') bus.off(type, handler);
}

export function connectSounds({ bus, engine, events }) {
  checkEvents(events, engine);
  const subscriptions = Object.entries(events).map(([type, name]) => {
    const handler = () => engine.play(name);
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
