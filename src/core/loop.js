// Frame loop. See README.md, part "loop" (A-16).

export function startLoop({ requestFrame, cancelFrame, onFrame, maxFrameMs }) {
  let previousMs = null;
  let handle = null;
  let running = true;

  function frame(timestampMs) {
    if (!running) return;
    const dtMs = previousMs === null
      ? 0
      : Math.max(0, Math.min(timestampMs - previousMs, maxFrameMs));
    previousMs = timestampMs;
    onFrame(dtMs, timestampMs);
    if (running) handle = requestFrame(frame);
  }

  handle = requestFrame(frame);

  return function stop() {
    running = false;
    if (cancelFrame) cancelFrame(handle);
  };
}
