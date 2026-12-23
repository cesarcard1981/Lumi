import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTask,
  completeTask,
  createMemoryStorage,
  defaultState,
  letterHint,
  loadState,
  nextCompleteVoice,
  normalize,
  rollover,
  saveState,
  shiftDateKey,
  textsMatch
} from '../lib.js';

describe('normalize / forgiving comparison', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    assert.equal(normalize('  Cepillarse  los dientes!!! '), 'cepillarse los dientes');
    assert.equal(normalize('BEBER AGUA.'), 'beber agua');
    assert.equal(normalize('Ordenar la pieza?'), 'ordenar la pieza');
    assert.equal(normalize('Ir al baño'), 'ir al bano');
    assert.equal(normalize('Canción, fácil!'), 'cancion facil');
  });

  it('matches forgiven writing attempts', () => {
    assert.equal(textsMatch('cepillarse los dientes', 'Cepillarse los dientes'), true);
    assert.equal(textsMatch('Cepillarse  los dientes.', 'Cepillarse los dientes'), true);
    assert.equal(textsMatch('IR AL BAÑO!', 'Ir al baño'), true);
    assert.equal(textsMatch('ordenar la pieza', 'Ordenar la pieza'), true);
    assert.equal(textsMatch('beber agua extra', 'Beber agua'), false);
  });
});

describe('letter-by-letter hint', () => {
  it('marks matching letters and the next letter while typing', () => {
    const hint = letterHint('Beber agua', 'Beb');
    const statuses = hint.letters.filter((item) => item.char !== ' ').map((item) => item.status);
    assert.deepEqual(statuses.slice(0, 3), ['match', 'match', 'match']);
    assert.equal(hint.letters.find((item) => item.status === 'next')?.char, 'e');
    assert.equal(hint.mismatch, false);
    assert.equal(hint.complete, false);
  });

  it('highlights the mismatched letter so a child can self-correct', () => {
    const hint = letterHint('Beber agua', 'Bebor');
    assert.equal(hint.mismatch, true);
    assert.equal(hint.complete, false);
    assert.equal(hint.letters.find((item) => item.status === 'miss')?.char, 'e');
    assert.match(hint.message, /Casi/);
  });

  it('treats punctuation and extra spaces as complete', () => {
    const hint = letterHint('Cepillarse los dientes', 'cepillarse  los dientes!!!');
    assert.equal(hint.complete, true);
    assert.equal(hint.mismatch, false);
  });
});

describe('daily reset: Todos los días vs Solo hoy', () => {
  it('keeps daily tasks, unchecks them, and removes yesterday one-off tasks', () => {
    const today = '2026-12-23';
    const yesterday = shiftDateKey(today, -1);
    let state = defaultState(yesterday);
    state = addTask(state, { text: 'Llevar la mochila', icon: '📚', repeat: 'today' }, yesterday);
    state.tasks.forEach((task) => {
      task.done = true;
    });
    state.lastDate = yesterday;

    const next = rollover(state, today);
    assert.equal(next.lastDate, today);
    assert.equal(next.tasks.some((task) => task.text === 'Llevar la mochila'), false);
    assert.equal(next.tasks.length, 5);
    assert.equal(next.tasks.every((task) => task.done === false), true);
    assert.equal(next.tasks.every((task) => task.repeat === 'daily'), true);
  });

  it('keeps a Solo hoy task created today', () => {
    const today = '2026-12-23';
    let state = defaultState(today);
    state = addTask(state, { text: 'Pasear al perro', icon: '🐾', repeat: 'today' }, today);
    const next = rollover(state, today);
    assert.equal(next.tasks.some((task) => task.text === 'Pasear al perro'), true);
  });
});

describe('stars and streak', () => {
  it('accumulates one star per task per day and starts a streak when all are done', () => {
    const today = '2026-12-23';
    let state = defaultState(today);
    for (const task of [...state.tasks]) {
      const result = completeTask(state, task.id, today);
      state = result.state;
    }
    assert.equal(state.totalStars, 5);
    assert.equal(state.streak, 1);
    assert.equal(state.lastAllDoneDate, today);
    assert.ok(state.unlockedStickers.includes('huevo'));
    assert.ok(state.unlockedStickers.includes('estrella'));
  });

  it('does not double-award stars if a task is unchecked and completed again the same day', () => {
    const today = '2026-12-23';
    let state = defaultState(today);
    completeTask(state, 1, today);
    state.tasks[0].done = false;
    completeTask(state, 1, today);
    assert.equal(state.totalStars, 1);
  });

  it('continues the streak on consecutive completed days and resets after a missed day', () => {
    const day1 = '2026-12-21';
    const day2 = '2026-12-22';
    const day4 = '2026-12-24';
    let state = defaultState(day1);
    state.tasks.forEach((task) => completeTask(state, task.id, day1));
    assert.equal(state.streak, 1);

    state = rollover(state, day2);
    state.tasks.forEach((task) => completeTask(state, task.id, day2));
    assert.equal(state.streak, 2);
    assert.equal(state.totalStars, 10);

    state = rollover(state, day4);
    assert.equal(state.streak, 0);
    state.tasks.forEach((task) => completeTask(state, task.id, day4));
    assert.equal(state.streak, 1);
    assert.equal(state.totalStars, 15);
  });

  it('rotates completion voices', () => {
    const state = defaultState('2026-12-23');
    assert.equal(nextCompleteVoice(state), 'complete');
    assert.equal(nextCompleteVoice(state), 'good');
    assert.equal(nextCompleteVoice(state), 'excellent');
    assert.equal(nextCompleteVoice(state), 'complete');
  });
});

describe('corrupted localStorage recovery', () => {
  it('falls back to defaults when JSON is invalid', () => {
    const storage = createMemoryStorage({ lumiState: '{nope' });
    const state = loadState(storage, '2026-12-23');
    assert.equal(state.tasks.length, 5);
    assert.equal(state.tasks[0].text, 'Cepillarse los dientes');
    assert.equal(state.totalStars, 0);
  });

  it('falls back when stored tasks have the wrong shape', () => {
    const storage = createMemoryStorage({
      lumiState: JSON.stringify({ tasks: 'broken', totalStars: 'x' })
    });
    const state = loadState(storage, '2026-12-23');
    assert.equal(Array.isArray(state.tasks), true);
    assert.equal(state.tasks.length, 5);
  });

  it('never throws if storage getItem itself fails', () => {
    const storage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
      removeItem() {
        throw new Error('blocked');
      }
    };
    const state = loadState(storage, '2026-12-23');
    assert.equal(state.tasks.length, 5);
    assert.equal(state.tasks[0].icon, '🦷');
    assert.equal(saveState(storage, state), false);
  });

  it('migrates legacy lumiTasks when present', () => {
    const storage = createMemoryStorage({
      lumiTasks: JSON.stringify([{ id: 1, text: 'Cepillarse los dientes', done: true }])
    });
    const state = loadState(storage, '2026-12-23');
    assert.equal(state.tasks.length, 1);
    assert.equal(state.tasks[0].icon, '🌟');
  });
});
