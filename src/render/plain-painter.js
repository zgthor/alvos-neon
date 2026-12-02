// Plain painter: plain colors only. See README.md (A-25).

export function createPlainPainter(theme) {
  function background(ctx, view, size) {
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function target(ctx, t) {
    ctx.fillStyle = theme.target;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  function button(ctx, b) {
    ctx.fillStyle = theme.button;
    ctx.fillRect(b.x, b.y, b.width, b.height);
    ctx.fillStyle = theme.buttonText;
    ctx.font = `${theme.buttonFontSize}px ${theme.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.width / 2, b.y + b.height / 2);
  }

  // Task G: a button that does not take a tap yet. The same drawing, dimmer.
  function waitingButton(ctx, b) {
    ctx.save();
    ctx.globalAlpha = theme.buttonWaitingAlpha;
    button(ctx, b);
    ctx.restore();
  }

  function text(ctx, t) {
    ctx.fillStyle = theme.text;
    ctx.font = `${t.size}px ${theme.fontFamily}`;
    ctx.textAlign = t.align;
    ctx.textBaseline = 'middle';
    ctx.fillText(t.text, t.x, t.y);
  }

  return { background, target, button, waitingButton, text };
}
