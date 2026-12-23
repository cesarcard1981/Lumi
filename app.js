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

const els = {
  tasksList: document.getElementById('tasksList'),
  progressBar: document.getElementById('progressBar'),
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

function showBubble(text) {
  els.speech.hidden = false;
  els.speech.textContent = text;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    els.speech.hidden = true;
  }, 2600);
}

function setMood(mood) {
  els.dinoWrap.classList.remove('mood-start', 'mood-playful', 'mood-celebrate', 'mood-all-done');
  els.dinoWrap.classList.add(mood);
}

function refreshMood() {
  if (allTasksDone(state)) setMood('mood-all-done');
  else setMood('mood-start');
}

function burstConfetti(duration = 1800) {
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

function tryComplete(task, input) {
  if (textsMatch(input.value, task.text)) {
    const result = completeTask(state, task.id, todayKey());
    persist();
    writingId = null;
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
    render();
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
    card.dataset.taskId = String(task.id);

    const row = document.createElement('div');
    row.className = 'task-row';

    const checkbox = document.createElement('div');
    checkbox.className = 'checkbox';
    checkbox.textContent = task.done ? '✓' : '';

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
}

function renderStats() {
  const done = state.tasks.filter((task) => task.done).length;
  const total = state.tasks.length;
  const pct = total ? (done / total) * 100 : 0;
  els.progressBar.style.width = `${pct}%`;
  els.todayStars.textContent = `Hoy: ${done} / ${total}`;
  els.totalStars.textContent = `⭐ ${state.totalStars}`;
  els.streak.textContent = `🔥 ${state.streak}`;
  els.doneBanner.classList.toggle('show', allTasksDone(state));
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
  refreshMood();
}

function renderEmojiPicker() {
  els.emojiPicker.replaceChildren();
  EMOJI_CHOICES.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'emoji-choice' + (emoji === selectedEmoji ? ' selected' : '');
    btn.textContent = emoji;
    btn.setAttribute('aria-label', `Elegir ${emoji}`);
    btn.addEventListener('click', () => {
      selectedEmoji = emoji;
      renderEmojiPicker();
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
  els.newTask.value = '';
  render();
  playVoice('hello');
  showBubble('¡Nueva tarea anotada!');
}

function tapLumi() {
  setMood('mood-playful');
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

renderEmojiPicker();
render();
showBubble('¡Hola! Tocá a Lumi para saludarlo.');
setTimeout(() => playVoice('hello'), 500);
