// Connects the effects engine to the event bus. See README.md, part "Connection" (TC-13, task T).

// One handler for each type in the keys of `events` or of `clearOn`, never two for one type.
export function connectEffects({ bus, effects, events, clearOn = {} }) {
  const types = new Set([...Object.keys(events), ...Object.keys(clearOn)]);
  const removers = [...types].map((type) => {
    const unsubscribe = bus.on(type, effects.handle);
    return typeof unsubscribe === 'function' ? unsubscribe : () => bus.off(type, effects.handle);
  });

  return function off() {
    for (const remove of removers.splice(0)) remove();
  };
}
