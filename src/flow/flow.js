// Screens, buttons, texts. See README.md for the high-level form (A-11 to A-14).

import { createMatch } from '../rules/match.js';

const SCREEN_START = 'start';
const SCREEN_MATCH = 'match';
const SCREEN_END = 'end';

// The button that each screen can show. The match screen has no button.
const BUTTON_OF_SCREEN = { [SCREEN_START]: 'start', [SCREEN_END]: 'restart' };

export function createGameFlow({ rules, ui, random }) {
  let screen = SCREEN_START;
  let screenTimeMs = 0;
  let match = null;

  function setScreen(next) {
    screen = next;
    screenTimeMs = 0;
  }

  // Part "active buttons" and "waiting buttons" (task G).
  function isWaiting() {
    return screen === SCREEN_END && screenTimeMs < ui.endInputDelayMs;
  }

  function buttonOfScreen() {
    const id = BUTTON_OF_SCREEN[screen];
    return id ? [{ id, ...ui.buttons[id] }] : [];
  }

  function activeButtons() {
    return isWaiting() ? [] : buttonOfScreen();
  }

  function waitingButtons() {
    return isWaiting() ? buttonOfScreen() : [];
  }

  function contains(button, x, y) {
    return x >= button.x && x <= button.x + button.width
      && y >= button.y && y <= button.y + button.height;
  }

  function centerOf(button) {
    return { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  }

  function startMatch() {
    match = createMatch({ rules, random });
    setScreen(SCREEN_MATCH);
  }

  // Part "pointer". Buttons ignore `options`.
  function pointer(x, y, options) {
    if (screen === SCREEN_MATCH) return match.pointer(x, y, options);
    const button = activeButtons().find((b) => contains(b, x, y));
    if (!button) return [];
    startMatch();
    return [{ type: 'button', id: button.id, ...centerOf(button) }, { type: 'match-start' }];
  }

  // Part "update".
  function update(dtMs) {
    if (!(dtMs >= 0)) throw new RangeError(`dtMs must be >= 0, got ${dtMs}`);
    screenTimeMs += dtMs;
    if (screen !== SCREEN_MATCH) return [];
    const events = match.update(dtMs);
    if (events.some((e) => e.type === 'match-end')) setScreen(SCREEN_END);
    return events;
  }

  function matchState() {
    if (!match) return { score: 0, lives: rules.lives, elapsedMs: 0, targets: [] };
    return match.snapshot();
  }

  function clickables() {
    const buttons = activeButtons().map((b) => ({ kind: 'button', ...centerOf(b) }));
    const targets = matchState().targets.map((t) => ({ kind: 'target', x: t.x, y: t.y }));
    return [...buttons, ...targets];
  }

  // Part "view".
  function fillText(text, state) {
    return text.replaceAll('{score}', String(state.score)).replaceAll('{lives}', String(state.lives));
  }

  function remainingOf(target, elapsedMs) {
    const ratio = 1 - (elapsedMs - target.bornAtMs) / target.lifetimeMs;
    return Math.min(1, Math.max(0, ratio));
  }

  function viewOfButton({ id, label, x, y, width, height }) {
    return { id, label, x, y, width, height };
  }

  function view() {
    const state = matchState();
    return {
      screen,
      score: state.score,
      lives: state.lives,
      buttons: activeButtons().map(viewOfButton),
      waitingButtons: waitingButtons().map(viewOfButton),
      targets: state.targets.map((t) => ({
        id: t.id, x: t.x, y: t.y, radius: t.radius, remaining: remainingOf(t, state.elapsedMs),
      })),
      texts: (ui.texts[screen] || []).map((t) => ({ ...t, text: fillText(t.text, state) })),
    };
  }

  return { screen: () => screen, pointer, update, clickables, view };
}
