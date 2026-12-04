// Renderer. See README.md (A-18, task E: resize, task G: waiting buttons, task U: mute button).

const MIN_CANVAS_PIXELS = 1;

export function createRenderer({ canvas, size, pixelRatio = 1, painter }) {
  let currentPainter = painter;
  const layers = [];

  // Logical px to canvas px. Task A: one ratio for both axes. After `resize`: one for each axis.
  let scaleX = pixelRatio;
  let scaleY = pixelRatio;

  function setCssSize(cssWidth, cssHeight) {
    if (!canvas.style) return;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
  }

  canvas.width = size.width * pixelRatio;
  canvas.height = size.height * pixelRatio;
  setCssSize(size.width, size.height);
  const ctx = canvas.getContext('2d');

  function draw(view, timeMs) {
    // Draw in logical coordinates; the transform gives a sharp canvas.
    if (typeof ctx.setTransform === 'function') ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    currentPainter.background(ctx, view, size);
    for (const target of view.targets) currentPainter.target(ctx, target);
    for (const button of view.buttons) currentPainter.button(ctx, button);
    for (const button of view.waitingButtons || []) currentPainter.waitingButton(ctx, button);
    if (typeof view.mute === 'object' && view.mute !== null) currentPainter.button(ctx, view.mute);
    for (const text of view.texts) currentPainter.text(ctx, text);
    for (const layer of layers) layer(ctx, view, timeMs);
  }

  // Task E: the CSS size comes from the fit; the pixel size follows the device pixel ratio.
  function resize({ cssWidth, cssHeight, devicePixelRatio }) {
    setCssSize(cssWidth, cssHeight);
    canvas.width = Math.max(MIN_CANVAS_PIXELS, Math.round(cssWidth * devicePixelRatio));
    canvas.height = Math.max(MIN_CANVAS_PIXELS, Math.round(cssHeight * devicePixelRatio));
    scaleX = canvas.width / size.width;
    scaleY = canvas.height / size.height;
    return scaleX;
  }

  function setPainter(next) {
    currentPainter = next;
  }

  function addLayer(layer) {
    layers.push(layer);
  }

  return { draw, setPainter, addLayer, resize };
}
