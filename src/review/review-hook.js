// Review hook (C-5). See README.md (A-14, task H, task J, task K, task U). It only reads, except queueTypes.

// missPoint() divides `area` into MISS_GRID × MISS_GRID equal cells (task H spec, "Interface").
const MISS_GRID = 3;

export function installReviewHook({ target, flow, canvas, size, area }) {
  // Logical px to CSS px from the top-left corner of the canvas.
  function toCss({ x, y }, rect) {
    return { x: x * rect.width / size.width, y: y * rect.height / size.height };
  }

  function clickables() {
    const rect = canvas.getBoundingClientRect();
    return flow.clickables().map((c) => ({ kind: c.kind, ...toCss(c, rect) }));
  }

  // Task J: the targets with their type, oldest first, in CSS px.
  function targets() {
    const rect = canvas.getBoundingClientRect();
    return flow.view().targets.map((t) => ({ type: t.type, ...toCss(t, rect) }));
  }

  // Task J: the only method that changes state, and only the types of the next targets.
  function queueTypes(list) {
    flow.queueTypes(list);
  }

  function combo() {
    return { ...flow.view().combo };
  }

  // Task K: the record of the player and whether the last match made a new record.
  function record() {
    const { best, isNew } = flow.view().record;
    return { best, isNew };
  }

  // Task U: the state and the center of the mute button, in CSS px. Null with no mute button.
  function mute() {
    const button = flow.view().mute;
    if (!button) return null;
    const center = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    return { muted: button.muted, ...toCss(center, canvas.getBoundingClientRect()) };
  }

  function cellCenters() {
    const centers = [];
    const cellWidth = area.width / MISS_GRID;
    const cellHeight = area.height / MISS_GRID;
    for (let row = 0; row < MISS_GRID; row += 1) {
      for (let col = 0; col < MISS_GRID; col += 1) {
        centers.push({ x: area.x + (col + 0.5) * cellWidth, y: area.y + (row + 0.5) * cellHeight });
      }
    }
    return centers;
  }

  // The cell center farthest from the nearest target. A tie keeps the first cell in row order.
  function missPoint() {
    const targets = flow.clickables().filter((c) => c.kind === 'target');
    const clearance = (p) => Math.min(...targets.map((t) => Math.hypot(p.x - t.x, p.y - t.y)));
    let best = null;
    let bestClearance = -Infinity;
    for (const center of cellCenters()) {
      const value = clearance(center);
      if (value > bestClearance) {
        best = center;
        bestClearance = value;
      }
    }
    return toCss(best, canvas.getBoundingClientRect());
  }

  target.__gameReview = Object.freeze({
    screen: () => flow.screen(),
    clickables,
    combo,
    missPoint,
    targets,
    queueTypes,
    record,
    mute,
  });
}
