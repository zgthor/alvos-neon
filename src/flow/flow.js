// Screens, buttons, texts. See README.md for the high-level form (A-11 to A-14, task J: queueTypes, task K: record,
// task U: mute button).

import { createMatch } from '../rules/match.js';
import { comboAt } from '../rules/combo.js';
import { TARGET_TYPES } from '../rules/target-types.js';

const SCREEN_START = 'start';
const SCREEN_MATCH = 'match';
const SCREEN_END = 'end';

// The button that each screen can show. The match screen has no button.
const BUTTON_OF_SCREEN = { [SCREEN_START]: 'start', [SCREEN_END]: 'restart' };

// The event of a tap in the mute button (task U). A contract, not a tunable value.
const EVENT_MUTE = 'mute';

// Length limits of one queueTypes list (task J). A contract, not a tunable value.
const QUEUE_LIST_LIMITS = [1, 100];

// Task K: the record with no storage, when the caller gives none. Same rules as the block record.
function createMemoryRecord() {
  let best = 0;
  function submit(score) {
    if (!(Number.isSafeInteger(score) && score >= 0)) {
      throw new RangeError(`submit: score must be a safe integer >= 0, got ${score}`);
    }
    const previous = best;
    const isNew = score > previous;
    if (isNew) best = score;
    return { best, previous, isNew };
  }
  return { best: () => best, submit };
}

function checkRecord(record) {
  if (record === undefined) return;
  const isRecord = record !== null && typeof record === 'object'
    && typeof record.best === 'function' && typeof record.submit === 'function';
  if (!isRecord) throw new RangeError('createGameFlow: record must be absent or an object with best() and submit()');
}

// Task U: the mute switch with no storage, when the caller gives none. First sound on.
function createMemoryMute() {
  let muted = false;
  function toggle() {
    muted = !muted;
    return muted;
  }
  return { muted: () => muted, toggle };
}

function checkMute(mute) {
  if (mute === undefined) return;
  const isMute = mute !== null && typeof mute === 'object'
    && typeof mute.muted === 'function' && typeof mute.toggle === 'function';
  if (!isMute) throw new RangeError('createGameFlow: mute must be absent or an object with muted() and toggle()');
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

// Task U: the optional mute button of ui.json.
function checkMuteButton(button) {
  if (button === undefined) return;
  const fail = (detail) => { throw new RangeError(`createGameFlow: ui.mute ${detail}`); };
  if (button === null || typeof button !== 'object' || Array.isArray(button)) fail('must be an object');
  for (const key of ['x', 'y', 'width', 'height']) {
    if (typeof button[key] !== 'number' || !Number.isFinite(button[key])) fail(`.${key} must be a finite number`);
  }
  if (!(button.width > 0 && button.height > 0)) fail('.width and .height must be more than 0');
  const { labels } = button;
  if (labels === null || typeof labels !== 'object') fail('.labels must be an object');
  if (!isNonEmptyString(labels.on) || !isNonEmptyString(labels.off)) fail('.labels.on and .labels.off must be non-empty strings');
}

// Task K: the optional text field `newRecord` is a boolean.
function checkTexts(texts) {
  for (const [screenName, list] of Object.entries(texts)) {
    list.forEach((text, i) => {
      if (Object.hasOwn(text, 'newRecord') && typeof text.newRecord !== 'boolean') {
        throw new RangeError(`createGameFlow: texts.${screenName}[${i}].newRecord must be a boolean`);
      }
    });
  }
}

export function createGameFlow({ rules, ui, random, record: givenRecord, mute: givenMute }) {
  checkRecord(givenRecord);
  checkMute(givenMute);
  checkMuteButton(ui.mute);
  checkTexts(ui.texts);
  const record = givenRecord ?? createMemoryRecord();
  const mute = givenMute ?? createMemoryMute(); // task U
  const muteButton = ui.mute ?? null; // task U: absent, the flow operates as before task U
  let recordState = { best: record.best(), isNew: false }; // task K
  let screen = SCREEN_START;
  let screenTimeMs = 0;
  let match = null;
  const typeQueue = []; // types of the next targets, for the life of the flow (task J)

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
    match = createMatch({ rules, random, typeQueue });
    recordState = { best: recordState.best, isNew: false };
    setScreen(SCREEN_MATCH);
  }

  // After a match-end: the end screen, and one submit of the final score (task K).
  function endMatchIfOver(events) {
    if (!events.some((e) => e.type === 'match-end')) return;
    setScreen(SCREEN_END);
    const { best, isNew } = record.submit(match.snapshot().score);
    recordState = { best, isNew };
  }

  // Part "pointer". Buttons ignore `options`.
  // Task U: first, on each screen, a point in the mute button toggles the mute and changes nothing else.
  function pointer(x, y, options) {
    if (muteButton && contains(muteButton, x, y)) {
      mute.toggle();
      return [{ type: EVENT_MUTE, muted: mute.muted() }];
    }
    if (screen === SCREEN_MATCH) {
      const events = match.pointer(x, y, options);
      endMatchIfOver(events); // task J: a forbidden hit can end the match
      return events;
    }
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
    endMatchIfOver(events);
    return events;
  }

  // Task J: adds the names at the end of the queue. A bad list throws and changes nothing.
  function queueTypes(list) {
    const [min, max] = QUEUE_LIST_LIMITS;
    if (!Array.isArray(list) || list.length < min || list.length > max) {
      throw new RangeError(`queueTypes: the list must be an array of ${min} to ${max} type names`);
    }
    list.forEach((name, i) => {
      if (!TARGET_TYPES.includes(name)) throw new RangeError(`queueTypes: list[${i}] is not a target type`);
    });
    typeQueue.push(...list);
  }

  // Combo with no match: streak 0, level 1 (task H).
  function comboBeforeMatch() {
    const streak = 0;
    const { level, multiplier } = comboAt(rules.combo.levels, streak);
    return { streak, level, multiplier, levels: rules.combo.levels.length };
  }

  function matchState() {
    if (!match) {
      return { score: 0, lives: rules.lives, elapsedMs: 0, targets: [], combo: comboBeforeMatch() };
    }
    return match.snapshot();
  }

  function clickables() {
    const buttons = activeButtons().map((b) => ({ kind: 'button', ...centerOf(b) }));
    const targets = matchState().targets.map((t) => ({ kind: 'target', x: t.x, y: t.y }));
    return [...buttons, ...targets];
  }

  // Part "view".
  function fillText(text, state) {
    return text
      .replaceAll('{best}', String(recordState.best))
      .replaceAll('{score}', String(state.score))
      .replaceAll('{lives}', String(state.lives))
      .replaceAll('{multiplier}', String(state.combo.multiplier))
      .replaceAll('{streak}', String(state.combo.streak));
  }

  // A text with `minComboLevel` shows only from that combo level (task H).
  // A text with `newRecord` shows only when it equals `isNew` of the record (task K).
  function isShown(text, combo) {
    const comboShown = text.minComboLevel === undefined || combo.level >= text.minComboLevel;
    const recordShown = text.newRecord === undefined || text.newRecord === recordState.isNew;
    return comboShown && recordShown;
  }

  function remainingOf(target, elapsedMs) {
    const ratio = 1 - (elapsedMs - target.bornAtMs) / target.lifetimeMs;
    return Math.min(1, Math.max(0, ratio));
  }

  function viewOfButton({ id, label, x, y, width, height }) {
    return { id, label, x, y, width, height };
  }

  // Task U: the mute button, with the label of the state. Not a clickable.
  function viewOfMute() {
    if (!muteButton) return null;
    const muted = mute.muted();
    const { x, y, width, height, labels } = muteButton;
    return { x, y, width, height, label: muted ? labels.off : labels.on, muted };
  }

  function view() {
    const state = matchState();
    return {
      screen,
      score: state.score,
      lives: state.lives,
      combo: { ...state.combo },
      record: { ...recordState },
      buttons: activeButtons().map(viewOfButton),
      waitingButtons: waitingButtons().map(viewOfButton),
      targets: state.targets.map((t) => ({
        id: t.id, type: t.type, x: t.x, y: t.y, radius: t.radius, remaining: remainingOf(t, state.elapsedMs),
      })),
      texts: (ui.texts[screen] || [])
        .filter((t) => isShown(t, state.combo))
        .map((t) => ({ ...t, text: fillText(t.text, state) })),
      mute: viewOfMute(),
    };
  }

  return { screen: () => screen, pointer, update, clickables, view, queueTypes };
}
