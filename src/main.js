// Wiring: loads the data and connects all blocks. See ../README.md, part "Wiring".

import { createEventBus } from './core/events.js';
import { startLoop } from './core/loop.js';
import { loadJson } from './core/load-json.js';
import { createGameFlow } from './flow/flow.js';
import { localizeUi } from './flow/localize-ui.js';
import { createTexts } from './lang/language.js';
import { createRecord } from './record/record.js';
import { createMuteSwitch } from './mute/mute-switch.js';
import { attachPointer, attachRelease, pointerOptions } from './input/pointer.js';
import { createRenderer } from './render/renderer.js';
import { createPlainPainter } from './render/plain-painter.js';
import { installReviewHook } from './review/review-hook.js';
import { fitField } from './fit/fit.js';
import { watchDisplay } from './fit/watch-display.js';

const dataUrl = (path) => new URL(path, import.meta.url);

const [core, rules, ui, theme, fitData, inputData, recordData, muteData, textData] = await Promise.all([
  loadJson(dataUrl('./core/core.json')),
  loadJson(dataUrl('./rules/rules.json')),
  loadJson(dataUrl('./flow/ui.json')),
  loadJson(dataUrl('./render/plain-theme.json')),
  loadJson(dataUrl('./fit/fit.json')),
  loadJson(dataUrl('./input/input.json')),
  loadJson(dataUrl('./record/record.json')),
  loadJson(dataUrl('./mute/mute.json')),
  loadJson(dataUrl('./lang/texts.json')),
]);

const canvas = document.getElementById('game-canvas');
const size = rules.field;

const bus = createEventBus();
// Task V: the language of the browser selects the texts of the flow and of the page.
const texts = createTexts({ data: textData, browser: navigator });
// Task K and task U: the only place in game/ that names a browser storage.
const record = createRecord({ getStorage: () => window.localStorage, key: recordData.storageKey });
const muteSwitch = createMuteSwitch({ getStorage: () => window.localStorage, key: muteData.storageKey });
const flow = createGameFlow({ rules, ui: localizeUi(ui, texts.text), random: Math.random, record, mute: muteSwitch });
document.title = texts.text('page.title');
document.documentElement.lang = texts.tag;
canvas.setAttribute('aria-label', texts.text('page.canvasLabel'));
const renderer = createRenderer({
  canvas,
  size,
  pixelRatio: window.devicePixelRatio || 1,
  painter: createPlainPainter(theme),
});

function emitAll(events) {
  for (const event of events) bus.emit(event);
}

// Click and tap events are emitted inside the pointerdown handler (user activation, R-05).
attachPointer({
  canvas,
  size,
  onPoint: (x, y, pointer) => emitAll(flow.pointer(x, y, pointerOptions(pointer, inputData))),
});

installReviewHook({ target: window, flow, canvas, size, area: rules.area });

// EXTENSION: task B
import { createSoundEngine } from './sound/sound-engine.js';
import { connectSounds } from './sound/connect-sounds.js';
import { createMusic } from './sound/music.js';
import { connectMusic } from './sound/connect-music.js';
const [soundData, musicData] = await Promise.all([
  loadJson(dataUrl('./sound/sounds.json')),
  loadJson(dataUrl('./art/music.json')),
]);
const soundEngine = createSoundEngine({
  createContext: () => new AudioContext(),
  floorGain: soundData.floorGain,
  sounds: soundData.sounds,
  muteRampMs: soundData.muteRampMs,
});
connectSounds({ bus, engine: soundEngine, events: soundData.events });
// Task U: the saved mute state, the music during a match, and one master gain for all sound.
soundEngine.setMuted(muteSwitch.muted());
const music = createMusic({ getAudio: () => soundEngine.audio(), floorGain: soundData.floorGain, music: musicData });
connectMusic({ bus, music, engine: soundEngine, events: musicData.events });
// A touch pointerdown does not unlock the sound on a phone; a release does (task E).
attachRelease({ canvas, onRelease: () => soundEngine.unlock() });

// EXTENSION: task C
import { createNeonPainter } from './effects/neon-painter.js';
import { createEffects } from './effects/effects-engine.js';
import { connectEffects } from './effects/connect-effects.js';
const [neonTheme, effectsData] = await Promise.all([
  loadJson(dataUrl('./art/neon-theme.json')),
  loadJson(dataUrl('./art/effects.json')),
]);
const artPixelRatio = window.devicePixelRatio || 1;
renderer.setPainter(createNeonPainter({ theme: neonTheme, pixelRatio: artPixelRatio }));
const effects = createEffects({ data: effectsData, size, pixelRatio: artPixelRatio, now: () => performance.now() });
connectEffects({ bus, effects, events: effectsData.events, clearOn: effectsData.clearOn });
renderer.addLayer(effects.layer);

// Task E: the page color has one source, the art data.
document.documentElement.style.backgroundColor = neonTheme.background.color;

// Task E: fit the field in the page, with a sharp canvas. Again after each resize or ratio change.
function applyDisplay() {
  const { cssWidth, cssHeight } = fitField({
    field: size,
    available: { width: document.body.clientWidth, height: document.body.clientHeight },
    marginCss: fitData.marginCss,
    maxScale: fitData.maxScale,
  });
  const ratio = renderer.resize({ cssWidth, cssHeight, devicePixelRatio: window.devicePixelRatio || 1 });
  renderer.setPainter(createNeonPainter({ theme: neonTheme, pixelRatio: ratio }));
  effects.setPixelRatio(ratio);
}
applyDisplay();
watchDisplay({ win: window, onChange: applyDisplay });

startLoop({
  requestFrame: (cb) => window.requestAnimationFrame(cb),
  cancelFrame: (handle) => window.cancelAnimationFrame(handle),
  maxFrameMs: core.maxFrameMs,
  onFrame: (dtMs, timeMs) => {
    emitAll(flow.update(dtMs));
    music.update(); // task U: after the events of the frame
    renderer.draw(flow.view(), timeMs);
  },
});
