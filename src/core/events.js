// Event bus. See README.md, part "events" (A-15).

export function createEventBus() {
  const handlersByType = new Map();

  function on(type, handler) {
    if (!handlersByType.has(type)) handlersByType.set(type, []);
    const entry = { handler };
    handlersByType.get(type).push(entry);
    return function off() {
      const list = handlersByType.get(type);
      const index = list.indexOf(entry);
      if (index >= 0) list.splice(index, 1);
    };
  }

  function emit(event) {
    const list = handlersByType.get(event.type);
    if (!list) return;
    for (const entry of [...list]) entry.handler(event);
  }

  return { on, emit };
}
