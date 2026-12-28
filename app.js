import {
  EMOJI_CHOICES,
  STICKERS,
  addTask,
  allTasksDone,
  completeTask,
  deleteTask,
  editTask,
  getSafeStorage,
  letterHint,
  loadState,
  nextCompleteVoice,
  saveState,
  textsMatch,
  todayKey,
  uncompleteTask
} from './lib.js';

const VOICE_PHRASES = {
  hello: './audio/hola.mp3',
  good: './audio/muy_bien.mp3',
  excellent: './audio/excelente.mp3',
  complete: './audio/completada.mp3',
  allDone: './audio/todo_listo.mp3'
};

const TAP_PHRASES = [
  '¡Hola! ¿Listo para las tareas?',
  '¡Vos podés!',
  '¡Qué lindo verte!',
  'Vamos juntos, paso a paso.'
];

const storage = getSafeStorage();
let state = loadState(storage, todayKey());
let writingId = null;
let editingId = null;
let selectedEmoji = '🌟';
let selectedRepeat = 'daily';
let confirmHandler = null;
let bubbleTimer = null;
let completingTaskId = null;
let enteringTaskId = null;
let displayedStars = null;
let lastDoneCount = state.tasks.filter((task) => task.done).length;
let lastProgressPct = null;
let albumInvite = false;
let starFlightId = 0;
let completionTimer = null;

const els = {
  tasksList: document.getElementById('tasksList'),
  progressBar: document.getElementById('progressBar'),
  progressPrize: document.getElementById('progressPrize'),
  todayStars: document.getElementById('todayStars'),
  totalStars: document.getElementById('totalStars'),
  streak: document.getElementById('streak'),
  dinoWrap: document.getElementById('dinoWrap'),
  dinoBtn: document.getElementById('dinoBtn'),
  speech: document.getElementById('speech'),
  newTask: document.getElementById('newTask'),
  addBtn: document.getElementById('addBtn'),
  emojiPicker: document.getElementById('emojiPicker'),
  repeatDaily: document.getElementById('repeatDaily'),
  repeatToday: document.getElementById('repeatToday'),
  confirmOverlay: document.getElementById('confirmOverlay'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmText: document.getElementById('confirmText'),
  confirmYes: document.getElementById('confirmYes'),
  confirmNo: document.getElementById('confirmNo'),
  albumOverlay: document.getElementById('albumOverlay'),
  albumBtn: document.getElementById('albumBtn'),
  albumClose: document.getElementById('albumClose'),
  albumGrid: document.getElementById('albumGrid'),
  albumSummary: document.getElementById('albumSummary'),
  doneBanner: document.getElementById('doneBanner'),
  confettiCanvas: document.getElementById('confettiCanvas')
};

const audioCache = {};

function persist() {
  saveState(storage, state);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function playVoice(key) {
  const src = VOICE_PHRASES[key];
  if (!src) return;
  try {
    if (!audioCache[key]) audioCache[key] = new Audio(src);
    const audio = audioCache[key];
    audio.pause();
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  } catch {
    // Autoplay or missing audio should never break the app.
  }
}

function replayClass(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function showBubble(text) {
  els.speech.hidden = false;
  els.speech.textContent = text;
  if (!prefersReducedMotion()) replayClass(els.speech, 'speech-pop');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    els.speech.hidden = true;
    els.speech.classList.remove('speech-pop');
  }, 2600);
}

function setMood(mood) {
  els.dinoWrap.classList.remove('mood-start', 'mood-playful', 'mood-squash', 'mood-celebrate', 'mood-all-done');
  els.dinoWrap.classList.add(mood);
}

function currentMood() {
  return [...els.dinoWrap.classList].find((name) => name.startsWith('mood-')) || '';
}

function refreshMood() {
  if (allTasksDone(state)) setMood('mood-all-done');
  else setMood('mood-start');
}

function burstConfetti(duration = 1800) {
  if (prefersReducedMotion()) return;
  const canvas = els.confettiCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#34d399', '#60a5fa', '#fbbf24', '#f472b6', '#fb7185', '#a78bfa', '#f97316'];
  const pieces = Array.from({ length: 90 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.35,
    r: 4 + Math.random() * 6,
    c: colors[Math.floor(Math.random() * colors.length)],
    vx: -2.4 + Math.random() * 4.8,
    vy: 2.2 + Math.random() * 4.2,
    rot: Math.random() * Math.PI,
    vr: -0.25 + Math.random() * 0.5
  }));
  const start = performance.now();

  function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach((piece) => {
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.rot += piece.vr;
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.fillStyle = piece.c;
      ctx.fillRect(-piece.r, -piece.r / 2, piece.r * 2, piece.r);
      ctx.restore();
    });
    if (now - start < duration) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  requestAnimationFrame(frame);
}

function openConfirm({ title, text, yesLabel, onYes }) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmYes.textContent = yesLabel || 'Sí';
  confirmHandler = onYes;
  els.confirmOverlay.hidden = false;
}

function closeConfirm() {
  els.confirmOverlay.hidden = true;
  confirmHandler = null;
}

function renderHint(panel, task, typed) {
  const hint = letterHint(task.text, typed);
  const lettersEl = panel.querySelector('.hint-letters');
  const messageEl = panel.querySelector('.hint-message');
  lettersEl.replaceChildren();
  hint.letters.forEach((item) => {
    const span = document.createElement('span');
    span.className = `hint-letter ${item.status}`;
    span.textContent = item.char === ' ' ? '\u00a0' : item.char;
    lettersEl.appendChild(span);
  });
  messageEl.textContent = hint.message;
  messageEl.classList.toggle('miss', hint.mismatch);
  return hint;
}

function startWriting(task) {
  writingId = task.id;
  editingId = null;
  render();
  const input = document.getElementById(`write-input-${task.id}`);
  if (input) input.focus();
}

function fillCheckbox(checkbox, done) {
  checkbox.replaceChildren();
  if (!done) return;
  const mark = document.createElement('span');
  mark.className = 'check-mark';
  mark.textContent = '✓';
  checkbox.appendChild(mark);
}

function paintStrike(textEl, animate) {
  if (!textEl) return;
  textEl.querySelectorAll('.strike-line').forEach((node) => node.remove());
  const textNode = [...textEl.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
  if (!textNode || !textNode.textContent) return;

  const parentRect = textEl.getBoundingClientRect();
  if (!parentRect.width) return;

  const range = document.createRange();
  range.selectNodeContents(textNode);
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 1);
  const draw = Boolean(animate) && !prefersReducedMotion();

  rects.forEach((rect) => {
    const line = document.createElement('span');
    line.className = 'strike-line' + (draw ? ' draw' : '');
    line.style.left = `${rect.left - parentRect.left}px`;
    line.style.top = `${rect.top - parentRect.top + rect.height * 0.52}px`;
    line.style.width = `${rect.width}px`;
    textEl.appendChild(line);
  });
}

function paintDoneStrikes(animateTaskId = null) {
  state.tasks.forEach((task) => {
    if (!task.done) return;
    const textEl = els.tasksList.querySelector(`[data-task-id="${task.id}"] .task-text`);
    paintStrike(textEl, animateTaskId === task.id);
  });
}

function applyCompletedTaskCard(taskId) {
  const card = els.tasksList.querySelector(`[data-task-id="${taskId}"]`);
  if (!card) return null;
  card.classList.add('done');
  if (!prefersReducedMotion()) card.classList.add('just-completed');
  const checkbox = card.querySelector('.checkbox');
  if (checkbox) fillCheckbox(checkbox, true);
  const panel = card.querySelector('.write-panel');
  if (panel) panel.remove();
  paintStrike(card.querySelector('.task-text'), true);
  return card;
}

function flyStarToCounter(fromEl, onArrive) {
  const toEl = els.totalStars;
  if (!fromEl || !toEl || prefersReducedMotion()) {
    onArrive();
    return;
  }

  const flight = ++starFlightId;
  const star = document.createElement('div');
  star.className = 'flying-star';
  star.textContent = '⭐';
  star.setAttribute('aria-hidden', 'true');
  document.body.appendChild(star);

  const from = fromEl.getBoundingClientRect();
  const to = toEl.getBoundingClientRect();
  const sx = from.left + from.width / 2;
  const sy = from.top + from.height / 2;
  const ex = to.left + to.width / 2;
  const ey = to.top + to.height / 2;
  const mx = (sx + ex) / 2 + 42;
  const my = Math.min(sy, ey) - 78;

  const finish = () => {
    star.remove();
    if (flight === starFlightId) onArrive();
  };

  if (typeof star.animate !== 'function') {
    finish();
    return;
  }

  const animation = star.animate(
    [
      { transform: `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(0.45)`, opacity: 0.15 },
      { transform: `translate(${mx}px, ${my}px) translate(-50%, -50%) scale(1.28)`, opacity: 1, offset: 0.48 },
      { transform: `translate(${ex}px, ${ey}px) translate(-50%, -50%) scale(0.72)`, opacity: 1 }
    ],
    { duration: 620, easing: 'cubic-bezier(0.22, 0.8, 0.28, 1)', fill: 'forwards' }
  );

  animation.finished.then(finish).catch(finish);
}

function tryComplete(task, input) {
  if (textsMatch(input.value, task.text)) {
    const previousStars = state.totalStars;
    const previousUnlocked = new Set(state.unlockedStickers || []);
    const result = completeTask(state, task.id, todayKey());
    persist();
    writingId = null;
    completingTaskId = task.id;

    const reduceMotion = prefersReducedMotion();
    const shouldFly = Boolean(result.awardedStar) && !reduceMotion;
    displayedStars = shouldFly ? previousStars : null;

    const unlockedNow = state.unlockedStickers || [];
    if (unlockedNow.some((id) => !previousUnlocked.has(id))) albumInvite = true;

    burstConfetti(result.justFinishedAll ? 2400 : 1400);
    if (result.justFinishedAll) {
      playVoice('allDone');
      showBubble('¡Completaste todo el día! ¡Sos un campeón!');
      setMood('mood-all-done');
    } else {
      playVoice(nextCompleteVoice(state));
      persist();
      showBubble('¡Muy bien! Una tarea menos.');
      setMood('mood-celebrate');
      setTimeout(refreshMood, 900);
    }

    let card = applyCompletedTaskCard(task.id);
    if (!card) {
      render();
      card = els.tasksList.querySelector(`[data-task-id="${task.id}"]`);
    }
    renderStats({
      pulseProgress: true,
      justFinishedAll: result.justFinishedAll
    });

    const settle = () => {
      completingTaskId = null;
      displayedStars = null;
      if (writingId || editingId) {
        renderStats();
        paintDoneStrikes();
        return;
      }
      render();
    };

    const arrive = () => {
      displayedStars = null;
      renderStats();
      if (result.awardedStar && !reduceMotion) replayClass(els.totalStars, 'pulse');
      clearTimeout(completionTimer);
      completionTimer = setTimeout(settle, reduceMotion ? 0 : 280);
    };

    if (shouldFly && card) {
      flyStarToCounter(card.querySelector('.checkbox'), arrive);
    } else {
      arrive();
    }

    if (shouldFly) {
      clearTimeout(completionTimer);
      completionTimer = setTimeout(() => {
        if (displayedStars != null) {
          displayedStars = null;
          renderStats();
        }
        settle();
      }, 1400);
    }
    return;
  }

  const panel = input.closest('.write-panel');
  if (panel) renderHint(panel, task, input.value);
  input.focus();
}

function renderTasks() {
  els.tasksList.replaceChildren();

  state.tasks.forEach((task) => {
    const card = document.createElement('article');
    card.className = 'task' + (task.done ? ' done' : '');
    if (completingTaskId === task.id && task.done && !prefersReducedMotion()) {
      card.classList.add('just-completed');
    }
    if (enteringTaskId === task.id && !prefersReducedMotion()) {
      card.classList.add('task-enter');
    }
    card.dataset.taskId = String(task.id);

    const row = document.createElement('div');
    row.className = 'task-row';

    const checkbox = document.createElement('div');
    checkbox.className = 'checkbox';
    fillCheckbox(checkbox, task.done);

    const icon = document.createElement('div');
    icon.className = 'task-icon';
    icon.textContent = task.icon || '🌟';

    const text = document.createElement('div');
    text.className = 'task-text';
    text.textContent = task.text;

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'icon-btn';
    editBtn.setAttribute('aria-label', 'Editar tarea');
    editBtn.textContent = '✏️';
    editBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      editingId = task.id;
      writingId = null;
      render();
      const input = document.getElementById(`edit-input-${task.id}`);
      if (input) input.focus();
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'icon-btn';
    deleteBtn.setAttribute('aria-label', 'Borrar tarea');
    deleteBtn.textContent = '🗑️';
    deleteBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      openConfirm({
        title: '¿Borrar tarea?',
        text: '¿Seguro querés borrar esta tarea?',
        yesLabel: 'Sí, borrar',
        onYes: () => {
          deleteTask(state, task.id);
          persist();
          if (writingId === task.id) writingId = null;
          if (editingId === task.id) editingId = null;
          render();
        }
      });
    });

    actions.append(editBtn, deleteBtn);
    row.append(checkbox, icon, text, actions);

    row.addEventListener('click', () => {
      if (task.done) {
        openConfirm({
          title: '¿Otra vez?',
          text: '¿Querés volver a hacer esta tarea?',
          yesLabel: 'Sí, de nuevo',
          onYes: () => {
            uncompleteTask(state, task.id);
            persist();
            refreshMood();
            render();
          }
        });
        return;
      }
      startWriting(task);
    });

    card.appendChild(row);

    if (editingId === task.id) {
      const panel = document.createElement('div');
      panel.className = 'edit-panel';
      const input = document.createElement('input');
      input.type = 'text';
      input.id = `edit-input-${task.id}`;
      input.maxLength = 60;
      input.value = task.text;
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.textContent = 'Guardar';
      saveBtn.addEventListener('click', () => {
        editTask(state, task.id, { text: input.value });
        persist();
        editingId = null;
        render();
      });
      panel.append(input, saveBtn);
      card.appendChild(panel);
    }

    if (writingId === task.id && !task.done) {
      const panel = document.createElement('div');
      panel.className = 'write-panel';

      const letters = document.createElement('div');
      letters.className = 'hint-letters';

      const message = document.createElement('p');
      message.className = 'hint-message';

      const input = document.createElement('input');
      input.type = 'text';
      input.id = `write-input-${task.id}`;
      input.placeholder = 'Escribí la tarea completa...';
      input.autocomplete = 'off';
      input.autocapitalize = 'off';
      input.spellcheck = false;

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.textContent = 'Listo';

      input.addEventListener('input', () => {
        renderHint(panel, task, input.value);
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') tryComplete(task, input);
      });
      checkBtn.addEventListener('click', () => tryComplete(task, input));

      panel.append(letters, message, input, checkBtn);
      card.appendChild(panel);
      renderHint(panel, task, '');
    }

    els.tasksList.appendChild(card);
  });

  paintDoneStrikes(completingTaskId);
}

function renderStats(options = {}) {
  const done = state.tasks.filter((task) => task.done).length;
  const total = state.tasks.length;
  const pct = total ? (done / total) * 100 : 0;
  const starsToShow = displayedStars == null ? state.totalStars : displayedStars;
  const reduceMotion = prefersReducedMotion();
  const progressed = lastProgressPct != null && pct > lastProgressPct;
  const doneIncreased = done > lastDoneCount;

  els.progressBar.style.width = `${pct}%`;
  els.todayStars.textContent = `Hoy: ${done} / ${total}`;
  els.totalStars.textContent = `⭐ ${starsToShow}`;
  els.streak.textContent = `🔥 ${state.streak}`;

  const allDone = allTasksDone(state);
  const wasShown = els.doneBanner.classList.contains('show');
  els.doneBanner.classList.toggle('show', allDone);
  if (allDone && (!wasShown || options.justFinishedAll) && !reduceMotion) {
    replayClass(els.doneBanner, 'enter');
  }
  if (!allDone) els.doneBanner.classList.remove('enter');

  if (els.progressPrize) {
    els.progressPrize.textContent = allDone ? '👑' : '⭐';
    els.progressPrize.classList.toggle('celebrate', allDone);
    if ((options.pulseProgress || progressed) && !reduceMotion) {
      replayClass(els.progressPrize, allDone ? 'celebrate' : 'pulse');
    }
  }

  if (doneIncreased && !reduceMotion) replayClass(els.todayStars, 'hop');
  if (options.justFinishedAll && !reduceMotion) replayClass(els.streak, 'pulse');

  els.albumBtn.classList.toggle('invite', albumInvite);

  lastDoneCount = done;
  lastProgressPct = pct;
}

function renderAlbum() {
  els.albumGrid.replaceChildren();
  const unlocked = new Set(state.unlockedStickers || []);
  STICKERS.forEach((sticker) => {
    const card = document.createElement('div');
    card.className = 'sticker' + (unlocked.has(sticker.id) ? '' : ' locked');
    const emoji = document.createElement('span');
    emoji.className = 'emoji';
    emoji.textContent = unlocked.has(sticker.id) ? sticker.emoji : '❔';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = sticker.name;
    const need = document.createElement('div');
    need.className = 'need';
    need.textContent = sticker.streak
      ? `${sticker.stars} estrellas y racha de ${sticker.streak}`
      : `${sticker.stars} estrellas`;
    card.append(emoji, name, need);
    els.albumGrid.appendChild(card);
  });
  els.albumSummary.textContent = `Tenés ${state.totalStars} estrella${state.totalStars === 1 ? '' : 's'} y una racha de ${state.streak} día${state.streak === 1 ? '' : 's'}.`;
}

function render() {
  renderTasks();
  renderStats();
  const mood = currentMood();
  if (mood !== 'mood-celebrate' && mood !== 'mood-playful' && mood !== 'mood-squash') {
    refreshMood();
  }
}

function renderEmojiPicker() {
  els.emojiPicker.replaceChildren();
  EMOJI_CHOICES.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'emoji-choice' + (emoji === selectedEmoji ? ' selected' : '');
    btn.textContent = emoji;
    btn.dataset.emoji = emoji;
    btn.setAttribute('aria-label', `Elegir ${emoji}`);
    btn.setAttribute('aria-selected', emoji === selectedEmoji ? 'true' : 'false');
    btn.addEventListener('click', () => {
      selectedEmoji = emoji;
      els.emojiPicker.querySelectorAll('.emoji-choice').forEach((choice) => {
        const on = choice.dataset.emoji === emoji;
        choice.classList.toggle('selected', on);
        choice.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (!prefersReducedMotion()) replayClass(btn, 'pop');
    });
    els.emojiPicker.appendChild(btn);
  });
}

function setRepeat(repeat) {
  selectedRepeat = repeat;
  els.repeatDaily.classList.toggle('selected', repeat === 'daily');
  els.repeatToday.classList.toggle('selected', repeat === 'today');
}

function handleAddTask() {
  const text = els.newTask.value.trim();
  if (!text) {
    els.newTask.focus();
    return;
  }
  addTask(state, { text, icon: selectedEmoji, repeat: selectedRepeat }, todayKey());
  persist();
  const newId = state.tasks[state.tasks.length - 1].id;
  enteringTaskId = newId;
  els.newTask.value = '';
  render();
  const card = els.tasksList.querySelector(`[data-task-id="${newId}"]`);
  if (card) {
    const rect = card.getBoundingClientRect();
    const outOfView = rect.bottom > window.innerHeight - 8 || rect.top < 8;
    if (outOfView) {
      card.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest'
      });
    }
    card.addEventListener('animationend', () => {
      card.classList.remove('task-enter');
      if (enteringTaskId === newId) enteringTaskId = null;
    }, { once: true });
  } else {
    enteringTaskId = null;
  }
  playVoice('hello');
  showBubble('¡Nueva tarea anotada!');
}

function tapLumi() {
  if (prefersReducedMotion()) setMood('mood-playful');
  else {
    setMood('mood-squash');
    setTimeout(() => {
      if (currentMood() === 'mood-squash') setMood('mood-playful');
    }, 180);
  }
  const phrase = TAP_PHRASES[Math.floor(Math.random() * TAP_PHRASES.length)];
  showBubble(phrase);
  playVoice('hello');
  setTimeout(refreshMood, 800);
}

els.addBtn.addEventListener('click', handleAddTask);
els.newTask.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') handleAddTask();
});
els.repeatDaily.addEventListener('click', () => setRepeat('daily'));
els.repeatToday.addEventListener('click', () => setRepeat('today'));
els.dinoBtn.addEventListener('click', tapLumi);
els.confirmYes.addEventListener('click', () => {
  const handler = confirmHandler;
  closeConfirm();
  if (handler) handler();
});
els.confirmNo.addEventListener('click', closeConfirm);
els.albumBtn.addEventListener('click', () => {
  albumInvite = false;
  els.albumBtn.classList.remove('invite');
  renderAlbum();
  els.albumOverlay.hidden = false;
});
els.albumClose.addEventListener('click', () => {
  els.albumOverlay.hidden = true;
});
els.albumOverlay.addEventListener('click', (event) => {
  if (event.target === els.albumOverlay) els.albumOverlay.hidden = true;
});
els.confirmOverlay.addEventListener('click', (event) => {
  if (event.target === els.confirmOverlay) closeConfirm();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('resize', () => {
  paintDoneStrikes();
});

renderEmojiPicker();
render();
showBubble('¡Hola! Tocá a Lumi para saludarlo.');
setTimeout(() => playVoice('hello'), 500);
