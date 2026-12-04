// Neon painter: the neon look of all screens. See README.md, part "Neon painter".
// All values of the look come from `theme` (neon-theme.json, R-33).

const FULL_TURN = 2 * Math.PI;
const TOP_ANGLE = -Math.PI / 2;
// The two arms of the cross mark (task J): 45° and 135°.
const CROSS_ANGLES = [Math.PI / 4, (3 * Math.PI) / 4];

// Task J: one drawer for each mark kind. `h` is the half size of the mark.
// The caller sets the color, the line width, and the glow before the call.
const MARK_DRAWERS = {
  // One closed path of 2 × points corners: distance h at an even corner, inner × h at an odd corner.
  star(ctx, x, y, h, mark) {
    const corners = 2 * mark.points;
    ctx.beginPath();
    for (let k = 0; k < corners; k += 1) {
      const angle = TOP_ANGLE + (k * Math.PI) / mark.points;
      const distance = k % 2 === 0 ? h : mark.inner * h;
      const px = x + distance * Math.cos(angle);
      const py = y + distance * Math.sin(angle);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  },
  // Two strokes through the center, each from −h to +h.
  cross(ctx, x, y, h) {
    for (const angle of CROSS_ANGLES) {
      const dx = h * Math.cos(angle);
      const dy = h * Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
  },
};

export function createNeonPainter({ theme, pixelRatio = 1 }) {
  const fontFor = (size) => `${theme.fontWeight} ${size}px ${theme.fontFamily}`;

  // Glow is a blur in the color of the element (TC-07).
  function setGlow(ctx, glow, color) {
    ctx.shadowBlur = glow * pixelRatio;
    ctx.shadowColor = color;
  }

  // Line k starts at k × spacing. Its center is half a line width further,
  // so a 1-px line covers exactly one pixel (TC-04).
  function strokeGrid(ctx, grid, size) {
    const half = grid.lineWidth / 2;
    ctx.strokeStyle = grid.color;
    ctx.lineWidth = grid.lineWidth;
    ctx.beginPath();
    for (let start = 0; start < size.width; start += grid.spacing) {
      ctx.moveTo(start + half, 0);
      ctx.lineTo(start + half, size.height);
    }
    for (let start = 0; start < size.height; start += grid.spacing) {
      ctx.moveTo(0, start + half);
      ctx.lineTo(size.width, start + half);
    }
    ctx.stroke();
  }

  // TC-04
  function background(ctx, view, size) {
    const { color, grid } = theme.background;
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size.width, size.height);
    if (grid.lineWidth > 0 && grid.spacing > 0) strokeGrid(ctx, grid, size);
    ctx.restore();
  }

  // Task J: the item of `targetTypes` for a special type, else null (the task C look).
  function specialLook(type) {
    const types = theme.targetTypes;
    return types && typeof type === 'string' && Object.hasOwn(types, type) ? types[type] : null;
  }

  // Task J: the mark in the core, in `mark.color`, with the target glow (TC-07).
  function drawMark(ctx, t, mark) {
    setGlow(ctx, theme.target.glow, mark.color);
    ctx.strokeStyle = mark.color;
    ctx.lineWidth = mark.lineWidth;
    MARK_DRAWERS[mark.kind](ctx, t.x, t.y, mark.size * t.radius, mark);
  }

  // TC-05, task J: the colors and the mark of a special type.
  function target(ctx, t) {
    const special = specialLook(t.type);
    const look = special
      ? { ...theme.target, ringColor: special.ringColor, coreColor: special.coreColor }
      : theme.target;
    ctx.save();

    ctx.save();
    ctx.globalAlpha = look.coreAlpha;
    setGlow(ctx, look.glow, look.coreColor);
    ctx.fillStyle = look.coreColor;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius, 0, FULL_TURN);
    ctx.fill();
    ctx.restore();

    setGlow(ctx, look.glow, look.ringColor);
    ctx.strokeStyle = look.ringColor;
    ctx.lineWidth = look.ringWidth;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius, 0, FULL_TURN);
    ctx.stroke();

    if (look.timerWidth > 0) {
      setGlow(ctx, look.glow, look.timerColor);
      ctx.strokeStyle = look.timerColor;
      ctx.lineWidth = look.timerWidth;
      ctx.beginPath();
      ctx.arc(t.x, t.y, Math.max(0, t.radius - look.timerGap), TOP_ANGLE, TOP_ANGLE + FULL_TURN * t.remaining);
      ctx.stroke();
    }

    if (special) drawMark(ctx, t, special.mark);

    ctx.restore();
  }

  // TC-06: the rectangle and the label position have the meaning of plain-painter.js.
  // `rectGlow` is the glow of the rectangle only.
  function drawButton(ctx, b, rectGlow) {
    const look = theme.button;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, look.cornerRadius);
    setGlow(ctx, rectGlow, look.fillColor);
    ctx.fillStyle = look.fillColor;
    ctx.fill();
    setGlow(ctx, rectGlow, look.borderColor);
    ctx.strokeStyle = look.borderColor;
    ctx.lineWidth = look.borderWidth;
    ctx.stroke();

    // The label is text: it uses the text glow, never the button glow (TC-07).
    setGlow(ctx, theme.text.glow, look.textColor);
    ctx.fillStyle = look.textColor;
    ctx.font = fontFor(look.fontSize);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.width / 2, b.y + b.height / 2);
  }

  function button(ctx, b) {
    ctx.save();
    drawButton(ctx, b, theme.button.glow);
    ctx.restore();
  }

  // Task G: a button that does not take a tap yet. Dimmer, with less glow.
  function waitingButton(ctx, b) {
    const { alpha, glow } = theme.button.waiting;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawButton(ctx, b, glow);
    ctx.restore();
  }

  // TC-06: the baseline has the meaning of plain-painter.js.
  function text(ctx, t) {
    const look = theme.text;
    ctx.save();
    setGlow(ctx, look.glow, look.color);
    ctx.fillStyle = look.color;
    ctx.font = fontFor(t.size);
    ctx.textAlign = t.align;
    ctx.textBaseline = 'middle';
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }

  return { background, target, button, waitingButton, text };
}
