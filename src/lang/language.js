// Language selection and text lookup (task V). See README.md for the high-level form.
// No import, no DOM, no global: the caller gives the browser object, so the block runs in Node.js with fakes.

// The separators of a language tag: "pt-BR" and "pt_BR" both give "pt". A contract, not a tunable value.
const SUBTAG_SEPARATOR = /[-_]/;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

// Part "Candidates". Each read is inside `try`: a throw, a missing browser, or a non-array skips that source.
function candidatesOf(browser) {
  const candidates = [];
  try {
    const list = browser.languages;
    if (Array.isArray(list)) candidates.push(...list);
  } catch {
    // No list of languages.
  }
  try {
    candidates.push(browser.language);
  } catch {
    // No single language.
  }
  return candidates;
}

// Part "Primary subtag": trimmed, lowercase, up to the first "-" or "_". Null for a value that is not a non-empty string.
function primaryOf(candidate) {
  if (!isNonEmptyString(candidate)) return null;
  return candidate.trim().toLowerCase().split(SUBTAG_SEPARATOR)[0];
}

/** Returns the first supported primary subtag of the browser, else the fallback, else the first supported, else "". */
export function selectLanguage({ browser, supported, fallback } = {}) {
  const list = Array.isArray(supported) ? supported : [];
  for (const candidate of candidatesOf(browser)) {
    const primary = primaryOf(candidate);
    if (primary !== null && list.includes(primary)) return primary;
  }
  if (list.includes(fallback)) return fallback;
  return list.length > 0 ? list[0] : '';
}

// A copy of the usable texts of one language table: only non-empty strings. A throw gives fewer texts, never an error.
function readTexts(table) {
  const texts = new Map();
  try {
    for (const [key, value] of Object.entries(table.texts)) {
      if (isNonEmptyString(value)) texts.set(key, value);
    }
  } catch {
    // Keep the texts that were read.
  }
  return texts;
}

// Part "Supported languages": each key of `data.languages` with an object `texts`, in key order.
function readLanguages(data) {
  const languages = new Map();
  try {
    if (!isObject(data) || !isObject(data.languages)) return languages;
    for (const [name, table] of Object.entries(data.languages)) {
      if (isObject(table) && isObject(table.texts)) {
        languages.set(name, { tag: table.tag, texts: readTexts(table) });
      }
    }
  } catch {
    // Keep the languages that were read.
  }
  return languages;
}

function readFallback(data) {
  try {
    return isObject(data) ? data.fallback : undefined;
  } catch {
    return undefined;
  }
}

/** Selects the language of the browser and gives the lookup of its texts. Never throws. */
export function createTexts(options) {
  let data;
  let browser;
  try {
    ({ data, browser } = options ?? {});
  } catch {
    // No data and no browser.
  }
  const languages = readLanguages(data);
  const fallback = readFallback(data);
  const language = selectLanguage({ browser, supported: [...languages.keys()], fallback });
  const selected = languages.get(language);
  const tag = isNonEmptyString(selected?.tag) ? selected.tag : language;
  const selectedTexts = selected?.texts ?? new Map();
  const fallbackTexts = languages.get(fallback)?.texts ?? new Map();

  // Part "Lookup": the selected language, else the fallback language, else the key.
  function text(key) {
    return selectedTexts.get(key) ?? fallbackTexts.get(key) ?? key;
  }

  return Object.freeze({ language, tag, text });
}
