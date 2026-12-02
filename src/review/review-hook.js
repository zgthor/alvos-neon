// Read-only review hook (C-5). See README.md (A-14).

export function installReviewHook({ target, flow, canvas, size }) {
  function clickables() {
    const rect = canvas.getBoundingClientRect();
    return flow.clickables().map((c) => ({
      kind: c.kind,
      x: c.x * rect.width / size.width,
      y: c.y * rect.height / size.height,
    }));
  }

  target.__gameReview = Object.freeze({
    screen: () => flow.screen(),
    clickables,
  });
}
