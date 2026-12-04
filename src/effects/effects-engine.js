// Effects engine: short visual effects for game events. See README.md, part "Effects engine".
// All values of the look and of the times come from `data` (effects.json, R-33).

const FULL_TURN = 2 * Math.PI;
const DEG_TO_RAD = Math.PI / 180;

const EASES = {
  linear: (p) => p,
  easeOut: (p) => 1 - (1 - p) ** 2,
};

const lerp = (from, to, k) => from + (to - from) * k;

// The effect id for one event (task H). A list has one id for each combo level:
// list[clamp(comboLevel, 1, length) - 1]. No integer comboLevel: the first id.
function idFor(value, event) {
  if (!Array.isArray(value)) return value;
  const level = Number.isInteger(event.comboLevel) ? event.comboLevel : 1;
  return value[Math.min(Math.max(level, 1), value.length) - 1];
}

// Task T: `clearOn` maps an event type to the names of the effects that it removes.
// Optional. A bad value throws RangeError (spec T, "Data files").
function checkClearOn(clearOn, effects) {
  if (clearOn === undefined) return {};
  const isObject = clearOn !== null && typeof clearOn === 'object' && !Array.isArray(clearOn);
  if (!isObject) throw new RangeError('clearOn must be an object');
  for (const [type, names] of Object.entries(clearOn)) {
    const at = `clearOn[${JSON.stringify(type)}]`;
    if (type === '') throw new RangeError('clearOn: each key must be a non-empty string');
    if (!Array.isArray(names) || names.length === 0) throw new RangeError(`${at} must be a non-empty array`);
    if (new Set(names).size !== names.length) throw new RangeError(`${at} has a repeated name`);
    for (const name of names) {
      if (typeof name !== 'string' || !Object.hasOwn(effects, name)) {
        throw new RangeError(`${at} has an unknown effect name: ${name}`);
      }
    }
  }
  return clearOn;
}

function scaleAt(part, p) {
  const ease = EASES[part.ease] ?? EASES.linear;
  return lerp(part.fromScale, part.toScale, ease(p));
}

// One draw function for each part kind (TC-10). Add a kind here.
const PART_DRAWERS = {
  ring(ctx, part, fx, p) {
    ctx.strokeStyle = part.color;
    ctx.lineWidth = part.lineWidth;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, Math.max(0, fx.radius * scaleAt(part, p)), 0, FULL_TURN);
    ctx.stroke();
  },

  sparks(ctx, part, fx, p) {
    const d = fx.radius * scaleAt(part, p);
    const offset = part.angleOffsetDeg * DEG_TO_RAD;
    ctx.strokeStyle = part.color;
    ctx.lineWidth = part.lineWidth;
    ctx.beginPath();
    for (let i = 0; i < part.count; i += 1) {
      const angle = offset + (i * FULL_TURN) / part.count;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.moveTo(fx.x + cos * d, fx.y + sin * d);
      ctx.lineTo(fx.x + cos * (d + part.length), fx.y + sin * (d + part.length));
    }
    ctx.stroke();
  },

  flash(ctx, part, fx, p, size) {
    if (part.style === 'border') {
      const lw = part.lineWidth;
      ctx.strokeStyle = part.color;
      ctx.lineWidth = lw;
      ctx.strokeRect(lw / 2, lw / 2, size.width - lw, size.height - lw);
    } else {
      ctx.fillStyle = part.color;
      ctx.fillRect(0, 0, size.width, size.height);
    }
  },
};

export function createEffects({ data, size, now, pixelRatio: startPixelRatio = 1 }) {
  const clearOn = checkClearOn(data.clearOn, data.effects);
  let active = [];
  let pixelRatio = startPixelRatio;

  const isLive = (fx, t) => t - fx.startMs < fx.effect.durationMs;
  const removeEnded = (t) => {
    active = active.filter((fx) => isLive(fx, t));
  };

  // Task T: remove each active effect that clearOn lists for this event type.
  function clearFor(type) {
    if (!Object.hasOwn(clearOn, type)) return;
    const names = clearOn[type];
    active = active.filter((fx) => !names.includes(fx.name));
  }

  // TC-09, TC-12, task H (level lists), task T (clearOn first)
  function handle(event) {
    clearFor(event.type);
    if (!Object.hasOwn(data.events, event.type)) return;
    const id = idFor(data.events[event.type], event);
    if (typeof id !== 'string' || !Object.hasOwn(data.effects, id)) return;
    const startMs = now();
    removeEnded(startMs);
    active.push({ name: id, effect: data.effects[id], x: event.x, y: event.y, radius: event.radius, startMs });
    while (active.length > data.maxActive) active.shift();
  }

  function drawPart(ctx, part, fx, p) {
    const draw = PART_DRAWERS[part.kind];
    if (!draw) return;
    ctx.save();
    ctx.globalAlpha = lerp(part.alpha.from, part.alpha.to, p);
    ctx.shadowBlur = part.glow * pixelRatio;
    ctx.shadowColor = part.color;
    draw(ctx, part, fx, p, size);
    ctx.restore();
  }

  // TC-10, TC-11: `view` and `timeMs` have no effect (spec, open point 3).
  function layer(ctx, view, timeMs) {
    const t = now();
    removeEnded(t);
    for (const fx of active) {
      const p = (t - fx.startMs) / fx.effect.durationMs;
      for (const part of fx.effect.parts) drawPart(ctx, part, fx, p);
    }
  }

  function count() {
    const t = now();
    return active.filter((fx) => isLive(fx, t)).length;
  }

  // Task E: later glows use the new ratio. Active effects stay.
  function setPixelRatio(value) {
    if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
      throw new RangeError(`pixelRatio must be a finite number above 0, got ${value}`);
    }
    pixelRatio = value;
  }

  return { handle, layer, count, setPixelRatio };
}
