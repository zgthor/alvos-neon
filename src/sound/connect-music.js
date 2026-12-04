// Connects bus events to the music and to the mute of the engine (task U).
// High-level form: ./README.md, part "Music connection". No DOM, no global.

// The event types of task A, task J, and task U: the only list is in event-types.js.
import { EVENT_TYPES, MUTE_EVENT_TYPE } from './event-types.js';

// The action of each value of `events`. A contract, not a tunable value.
const ACTIONS = Object.freeze({
  start: ({ music }) => music.start(),
  stop: ({ music }) => music.stop(),
  mute: ({ engine }, event) => {
    if (typeof event?.muted === 'boolean') engine.setMuted(event.muted);
  },
});

function checkEvents(events) {
  if (typeof events !== 'object' || events === null || Array.isArray(events)) {
    throw new RangeError('events must be an object');
  }
  for (const [type, action] of Object.entries(events)) {
    const path = `events.${type}`;
    if (!EVENT_TYPES.includes(type) && type !== MUTE_EVENT_TYPE) throw new RangeError(`${path}: unknown event type`);
    if (typeof action !== 'string' || !Object.hasOwn(ACTIONS, action)) {
      throw new RangeError(`${path}: unknown action of type ${typeof action}`);
    }
  }
}

// Removes one handler. The bus gives an unsubscribe function from on(), or has off(type, handler).
function unsubscribe(bus, type, handler, result) {
  if (typeof result === 'function') result();
  else if (typeof bus.off === 'function') bus.off(type, handler);
}

export function connectMusic({ bus, music, engine, events }) {
  checkEvents(events);
  const targets = { music, engine };
  const subscriptions = Object.entries(events).map(([type, action]) => {
    const handler = (event) => ACTIONS[action](targets, event);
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
