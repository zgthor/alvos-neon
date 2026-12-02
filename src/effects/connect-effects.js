// Connects the effects engine to the event bus. See README.md, part "Connection" (TC-13).

export function connectEffects({ bus, effects, events }) {
  const removers = Object.keys(events).map((type) => {
    const unsubscribe = bus.on(type, effects.handle);
    return typeof unsubscribe === 'function' ? unsubscribe : () => bus.off(type, effects.handle);
  });

  return function off() {
    for (const remove of removers.splice(0)) remove();
  };
}
