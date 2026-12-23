const STORAGE_KEY = 'lumiState';
const LEGACY_TASKS_KEY = 'lumiTasks';
const LEGACY_DATE_KEY = 'lumiDate';

export const STORAGE_KEYS = {
  state: STORAGE_KEY,
  legacyTasks: LEGACY_TASKS_KEY,
  legacyDate: LEGACY_DATE_KEY
};

export const DEFAULT_TASKS = [
  { id: 1, text: 'Cepillarse los dientes', icon: '🦷', done: false, repeat: 'daily' },
  { id: 2, text: 'Ordenar la pieza', icon: '🛏️', done: false, repeat: 'daily' },
  { id: 3, text: 'Beber agua', icon: '💧', done: false, repeat: 'daily' },
  { id: 4, text: 'Ir al baño', icon: '🚽', done: false, repeat: 'daily' },
  { id: 5, text: 'Ordenar los juguetes', icon: '🧸', done: false, repeat: 'daily' }
];

export const EMOJI_CHOICES = ['🦷', '🛏️', '💧', '🧸', '📚', '🍽️', '⚽', '🎨', '🌟', '🐾', '🚽', '🧼'];

export const COMPLETE_VOICES = ['complete', 'good', 'excellent'];

export const STICKERS = [
  { id: 'huevo', emoji: '🥚', name: 'Huevito', stars: 1 },
  { id: 'bebe', emoji: '🦕', name: 'Dino bebé', stars: 3 },
  { id: 'estrella', emoji: '⭐', name: 'Primera estrella', stars: 5 },
  { id: 'dientes', emoji: '🦷', name: 'Sonrisa brillante', stars: 8 },
  { id: 'agua', emoji: '💧', name: 'Gota mágica', stars: 12 },
  { id: 'osito', emoji: '🧸', name: 'Osito ordenado', stars: 16 },
  { id: 'fuego', emoji: '🔥', name: 'Racha de fuego', stars: 20, streak: 3 },
  { id: 'trofeo', emoji: '🏆', name: 'Campeón', stars: 25 },
  { id: 'corona', emoji: '👑', name: 'Corona de Lumi', stars: 35 },
  { id: 'arcoiris', emoji: '🌈', name: 'Dino arcoíris', stars: 50 }
];

const PUNCT_RE = /[.,!?]/;
const SPACE_RE = /\s/;

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(key, days) {
  const [y, m, d] = String(key).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return todayKey(dt);
}

export function foldChar(ch) {
  return String(ch)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function normalize(str) {
  return String(str ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textsMatch(written, expected) {
  return normalize(written) === normalize(expected);
}

function tokenizeTarget(target) {
  const chars = [...String(target ?? '')];
  const raw = chars.map((ch) => {
    if (PUNCT_RE.test(ch)) return { char: ch, kind: 'punct' };
    if (SPACE_RE.test(ch)) return { char: ' ', kind: 'space' };
    return { char: ch, kind: 'letter', folded: foldChar(ch) };
  });

  let start = 0;
  while (start < raw.length && (raw[start].kind === 'space' || raw[start].kind === 'punct')) start += 1;
  let end = raw.length;
  while (end > start && (raw[end - 1].kind === 'space' || raw[end - 1].kind === 'punct')) end -= 1;

  const units = [];
  let normIndex = 0;
  let lastWasSpace = true;

  raw.forEach((item, i) => {
    if (item.kind === 'punct') {
      units.push({ char: item.char, kind: 'punct', normIndex: null });
      return;
    }
    if (item.kind === 'space') {
      const inside = i >= start && i < end;
      if (!inside || lastWasSpace) {
        units.push({ char: ' ', kind: 'space', normIndex: null });
        return;
      }
      units.push({ char: ' ', kind: 'space', normIndex });
      normIndex += 1;
      lastWasSpace = true;
      return;
    }
    const folded = item.folded || '';
    const span = Math.max(folded.length, 1);
    units.push({ char: item.char, kind: 'letter', normIndex, span });
    normIndex += span;
    lastWasSpace = false;
  });

  return { units, expected: normalize(target) };
}

export function letterHint(target, typed) {
  const { units, expected } = tokenizeTarget(target);
  const written = normalize(typed);
  const isPrefix = expected.startsWith(written);
  const complete = written.length > 0 && written === expected;
  const mismatch = written.length > 0 && !isPrefix;

  let matchLen = 0;
  const limit = Math.min(written.length, expected.length);
  while (matchLen < limit && written[matchLen] === expected[matchLen]) matchLen += 1;

  const cursor = mismatch ? matchLen : written.length;
  const nextNorm = expected[cursor] || '';

  const letters = units.map((unit) => {
    if (unit.kind === 'punct') return { char: unit.char, status: 'punct' };
    if (unit.normIndex == null) return { char: unit.char, status: unit.kind === 'space' ? 'space' : 'pending' };

    const start = unit.normIndex;
    const end = unit.normIndex + (unit.span || 1);
    if (complete || end <= matchLen) return { char: unit.char, status: 'match' };
    if (start <= cursor && cursor < end) {
      return { char: unit.char, status: mismatch ? 'miss' : 'next' };
    }
    if (start < matchLen) return { char: unit.char, status: 'match' };
    return { char: unit.char, status: 'pending' };
  });

  const nextUnit = units.find((unit) => {
    if (unit.normIndex == null) return false;
    const end = unit.normIndex + (unit.span || 1);
    return unit.normIndex <= cursor && cursor < end;
  });

  let message = 'Escribí la tarea completa, letra por letra.';
  if (complete) message = '¡Perfecto! Así se escribe.';
  else if (mismatch) {
    const shown = nextUnit?.char && nextUnit.char !== ' ' ? nextUnit.char : 'el espacio';
    message = `¡Casi! Mirá la letra marcada: ${shown}`;
  } else if (written.length > 0) {
    message = '¡Vas muy bien! Seguí con la letra marcada.';
  }

  return {
    letters,
    expected,
    written,
    matchLen,
    mismatch,
    complete,
    nextChar: nextNorm,
    nextDisplay: nextUnit?.char || '',
    message
  };
}

export function createMemoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    }
  };
}

export function getSafeStorage(candidate) {
  try {
    const storage = candidate || globalThis.localStorage;
    const probe = '__lumi_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return createMemoryStorage();
  }
}

function defaultTasks(today) {
  return DEFAULT_TASKS.map((task) => ({
    ...task,
    createdDate: today,
    awardedDate: null
  }));
}

export function defaultState(today = todayKey()) {
  return {
    version: 3,
    tasks: defaultTasks(today),
    nextId: 6,
    totalStars: 0,
    streak: 0,
    lastDate: today,
    lastAllDoneDate: null,
    voiceIndex: 0,
    unlockedStickers: []
  };
}

function sanitizeTask(task, fallbackId, today) {
  if (!task || typeof task !== 'object') return null;
  const text = typeof task.text === 'string' ? task.text.trim() : '';
  if (!text) return null;
  const id = Number.isFinite(Number(task.id)) ? Number(task.id) : fallbackId;
  const icon = typeof task.icon === 'string' && task.icon.trim() ? task.icon.trim().slice(0, 8) : '🌟';
  return {
    id,
    text: text.slice(0, 80),
    icon,
    done: Boolean(task.done),
    repeat: task.repeat === 'today' ? 'today' : 'daily',
    createdDate: typeof task.createdDate === 'string' && task.createdDate ? task.createdDate : today,
    awardedDate: typeof task.awardedDate === 'string' && task.awardedDate ? task.awardedDate : null
  };
}

function sanitizeState(raw, today) {
  const base = defaultState(today);
  if (!raw || typeof raw !== 'object') return base;

  const tasks = Array.isArray(raw.tasks)
    ? raw.tasks.map((task, index) => sanitizeTask(task, index + 1, today)).filter(Boolean)
    : [];

  const nextIdGuess = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
  const unlocked = Array.isArray(raw.unlockedStickers)
    ? raw.unlockedStickers.filter((id) => STICKERS.some((sticker) => sticker.id === id))
    : [];

  return {
    version: 3,
    tasks: tasks.length ? tasks : base.tasks,
    nextId: Number.isFinite(Number(raw.nextId)) ? Math.max(Number(raw.nextId), nextIdGuess) : nextIdGuess,
    totalStars: Number.isFinite(Number(raw.totalStars)) ? Math.max(0, Math.floor(Number(raw.totalStars))) : 0,
    streak: Number.isFinite(Number(raw.streak)) ? Math.max(0, Math.floor(Number(raw.streak))) : 0,
    lastDate: typeof raw.lastDate === 'string' && raw.lastDate ? raw.lastDate : today,
    lastAllDoneDate: typeof raw.lastAllDoneDate === 'string' && raw.lastAllDoneDate ? raw.lastAllDoneDate : null,
    voiceIndex: Number.isFinite(Number(raw.voiceIndex)) ? Math.max(0, Math.floor(Number(raw.voiceIndex))) : 0,
    unlockedStickers: unlocked
  };
}

function readJson(storage, key) {
  const raw = storage.getItem(key);
  if (raw == null || raw === '') return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, value: null };
  }
}

function migrateLegacy(storage, today) {
  const legacy = readJson(storage, LEGACY_TASKS_KEY);
  if (!legacy.ok || !Array.isArray(legacy.value)) return null;
  const tasks = legacy.value
    .map((task, index) => sanitizeTask({ ...task, repeat: 'daily', createdDate: today }, index + 1, today))
    .filter(Boolean);
  if (!tasks.length) return null;
  const state = defaultState(today);
  state.tasks = tasks;
  state.nextId = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
  try {
    const legacyDate = storage.getItem(LEGACY_DATE_KEY);
    if (legacyDate && legacyDate !== new Date().toDateString() && legacyDate !== today) {
      state.tasks.forEach((task) => {
        task.done = false;
      });
    }
  } catch {
    // ignore legacy date issues
  }
  return state;
}

export function loadState(storage, today = todayKey()) {
  try {
    const safe = storage || getSafeStorage();
    const parsed = readJson(safe, STORAGE_KEY);
    if (parsed.ok && parsed.value) {
      return rollover(sanitizeState(parsed.value, today), today);
    }
    const migrated = migrateLegacy(safe, today);
    if (migrated) return rollover(sanitizeState(migrated, today), today);
    return defaultState(today);
  } catch {
    return defaultState(today);
  }
}

export function saveState(storage, state) {
  try {
    const safe = storage || getSafeStorage();
    safe.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function computeUnlockedStickers(state) {
  const unlocked = new Set(state.unlockedStickers || []);
  STICKERS.forEach((sticker) => {
    const starsOk = state.totalStars >= (sticker.stars || 0);
    const streakOk = sticker.streak ? state.streak >= sticker.streak : true;
    if (starsOk && streakOk) unlocked.add(sticker.id);
  });
  return [...unlocked];
}

export function rollover(state, today = todayKey()) {
  const next = sanitizeState(state, today);
  if (!next.lastDate) next.lastDate = today;
  if (next.lastDate === today) {
    next.unlockedStickers = computeUnlockedStickers(next);
    return next;
  }

  const yesterday = shiftDateKey(today, -1);
  if (next.lastAllDoneDate && next.lastAllDoneDate !== yesterday && next.lastAllDoneDate !== today) {
    next.streak = 0;
  }

  next.tasks = next.tasks
    .filter((task) => task.repeat !== 'today' || task.createdDate === today)
    .map((task) => ({ ...task, done: false }));

  if (!next.tasks.length) {
    next.tasks = defaultTasks(today);
    next.nextId = Math.max(next.nextId, 6);
  }

  next.lastDate = today;
  next.unlockedStickers = computeUnlockedStickers(next);
  return next;
}

export function addTask(state, { text, icon, repeat }, today = todayKey()) {
  const clean = String(text ?? '').trim();
  if (!clean) return state;
  const task = {
    id: state.nextId,
    text: clean.slice(0, 80),
    icon: icon || '🌟',
    done: false,
    repeat: repeat === 'today' ? 'today' : 'daily',
    createdDate: today,
    awardedDate: null
  };
  state.tasks.push(task);
  state.nextId += 1;
  return state;
}

export function editTask(state, taskId, { text, icon }) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) return state;
  if (typeof text === 'string' && text.trim()) task.text = text.trim().slice(0, 80);
  if (typeof icon === 'string' && icon.trim()) task.icon = icon.trim().slice(0, 8);
  return state;
}

export function deleteTask(state, taskId) {
  state.tasks = state.tasks.filter((task) => task.id !== taskId);
  return state;
}

export function uncompleteTask(state, taskId) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (task) task.done = false;
  return state;
}

export function completeTask(state, taskId, today = todayKey()) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task || task.done) {
    return { state, awardedStar: false, justFinishedAll: false };
  }

  task.done = true;
  let awardedStar = false;
  if (task.awardedDate !== today) {
    state.totalStars += 1;
    task.awardedDate = today;
    awardedStar = true;
  }

  const justFinishedAll = state.tasks.length > 0 && state.tasks.every((item) => item.done);
  if (justFinishedAll && state.lastAllDoneDate !== today) {
    const yesterday = shiftDateKey(today, -1);
    state.streak = state.lastAllDoneDate === yesterday ? state.streak + 1 : 1;
    state.lastAllDoneDate = today;
  }

  state.unlockedStickers = computeUnlockedStickers(state);
  return { state, awardedStar, justFinishedAll };
}

export function nextCompleteVoice(state) {
  const key = COMPLETE_VOICES[state.voiceIndex % COMPLETE_VOICES.length];
  state.voiceIndex += 1;
  return key;
}

export function allTasksDone(state) {
  return state.tasks.length > 0 && state.tasks.every((task) => task.done);
}
