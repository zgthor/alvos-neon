// The keys of the texts of ui.json, and a copy of ui.json with the texts of one language (task V).
// See README.md, part "Texts of a language". No import, no DOM, no global.

const BUTTON_KEY = (name) => `buttons.${name}.label`;
const MUTE_KEYS = Object.freeze({ on: 'mute.labels.on', off: 'mute.labels.off' });
const TEXT_KEY = (screen, id) => `texts.${screen}.${id}`;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasMute(ui) {
  return ui.mute !== undefined && ui.mute !== null;
}

function checkUi(ui) {
  if (!isObject(ui)) throw new RangeError('ui must be an object');
}

// The ids of the texts of one screen: each one a non-empty string, not repeated in the screen.
function textIdsOf(screen, list) {
  if (!Array.isArray(list)) throw new RangeError(`ui.texts.${screen} must be an array`);
  const ids = [];
  list.forEach((item, i) => {
    const id = isObject(item) ? item.id : undefined;
    if (typeof id !== 'string' || id.length === 0) {
      throw new RangeError(`ui.texts.${screen}[${i}].id must be a non-empty string`);
    }
    if (ids.includes(id)) throw new RangeError(`ui.texts.${screen}[${i}].id "${id}" is repeated`);
    ids.push(id);
  });
  return ids;
}

/** The text keys of `ui`, in order: the buttons, the mute labels, then the texts of each screen. */
export function textKeys(ui) {
  checkUi(ui);
  const keys = Object.keys(ui.buttons ?? {}).map(BUTTON_KEY);
  if (hasMute(ui)) keys.push(MUTE_KEYS.on, MUTE_KEYS.off);
  for (const [screen, list] of Object.entries(ui.texts ?? {})) {
    keys.push(...textIdsOf(screen, list).map((id) => TEXT_KEY(screen, id)));
  }
  return keys;
}

// A deep copy of JSON data: objects, arrays, and values.
function copyData(value) {
  if (Array.isArray(value)) return value.map(copyData);
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copyData(v)]));
  return value;
}

/** A new deep copy of `ui` with the texts of `text(key)`. `ui` does not change. */
export function localizeUi(ui, text) {
  if (typeof text !== 'function') throw new RangeError('localizeUi: text must be a function');
  textKeys(ui); // Checks the ids before the copy.
  const copy = copyData(ui);
  for (const [name, button] of Object.entries(copy.buttons ?? {})) {
    if (isObject(button)) button.label = text(BUTTON_KEY(name));
  }
  if (isObject(copy.mute)) copy.mute.labels = { on: text(MUTE_KEYS.on), off: text(MUTE_KEYS.off) };
  for (const [screen, list] of Object.entries(copy.texts ?? {})) {
    for (const item of list) item.text = text(TEXT_KEY(screen, item.id));
  }
  return copy;
}
