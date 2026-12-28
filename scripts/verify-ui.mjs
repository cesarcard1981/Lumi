import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.LUMI_URL || 'http://127.0.0.1:8080/';
const ARTIFACTS = '/opt/cursor/artifacts';
const CHROME = process.env.CHROME_PATH || '/usr/local/bin/google-chrome';

fs.mkdirSync(ARTIFACTS, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScroll: document.body.scrollWidth
  }));
  if (metrics.scrollWidth > metrics.innerWidth || metrics.bodyScroll > metrics.innerWidth) {
    throw new Error(`${label}: overflow scrollWidth=${metrics.scrollWidth} body=${metrics.bodyScroll} inner=${metrics.innerWidth}`);
  }
}

async function collectPage(page) {
  const errors = [];
  const failed = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('requestfailed', (req) => {
    failed.push(`${req.failure()?.errorText || 'failed'} ${req.url()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
  });
  return { errors, failed };
}

async function clearState(page) {
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
}

async function completeTaskByWriting(page, taskText, typed) {
  const cards = await page.$$('.task');
  for (const card of cards) {
    const text = await card.$eval('.task-text', (el) => el.textContent);
    if (text === taskText) {
      await card.$eval('.task-row', (el) => el.click());
      break;
    }
  }
  await page.waitForSelector('.write-panel input');
  await page.$eval('.write-panel input', (el) => {
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.type('.write-panel input', typed, { delay: 8 });
  await page.click('.write-panel button');
  await sleep(1100);
}

async function runViewport(browser, viewport, { screenshots = false, fullFlow = false } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  const logs = await collectPage(page);
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#tasksList .task');
  await sleep(400);

  await assertNoOverflow(page, `${viewport.width}x${viewport.height} home`);

  const home = await page.evaluate(() => ({
    title: document.querySelector('h1')?.textContent,
    tasks: [...document.querySelectorAll('.task-text')].map((el) => el.textContent),
    icons: [...document.querySelectorAll('.task-icon')].map((el) => el.textContent),
    nueva: document.querySelector('#nuevaTareaTitle')?.textContent,
    addVisible: !!document.querySelector('#newTask'),
    stars: document.querySelector('#totalStars')?.textContent,
    streak: document.querySelector('#streak')?.textContent
  }));

  if (home.title !== 'Lumi') throw new Error('Missing Lumi title');
  if (home.tasks.length < 5) throw new Error('Default tasks missing');
  if (!home.icons.includes('🦷') || !home.icons.includes('🧸')) throw new Error('Default task icons missing');
  if (home.nueva !== 'Nueva tarea') throw new Error('Nueva tarea missing');

  if (screenshots) {
    await page.screenshot({ path: path.join(ARTIFACTS, 'lumi_home_360.png'), fullPage: true });
  }

  if (fullFlow) {
    // Wrong attempt shows letter hint
    const firstCard = await page.$('.task');
    await firstCard.$eval('.task-row', (el) => el.click());
    await page.waitForSelector('.write-panel input');
    const writeBox = await page.$('.write-panel');
    const layout = await page.evaluate(() => {
      const row = document.querySelector('.task .task-row');
      const panel = document.querySelector('.write-panel');
      const input = document.querySelector('.write-panel input');
      const rowBox = row.getBoundingClientRect();
      const panelBox = panel.getBoundingClientRect();
      const inputBox = input.getBoundingClientRect();
      return {
        below: panelBox.top >= rowBox.bottom - 1,
        fullWidth: Math.abs(panelBox.width - rowBox.width) < 8,
        inputWidth: inputBox.width,
        fontSize: parseFloat(getComputedStyle(input).fontSize)
      };
    });
    if (!layout.below) throw new Error('Writing box is not below the task row');
    if (!layout.fullWidth) throw new Error('Writing box is not full width');
    if (layout.fontSize < 20) throw new Error(`Writing font too small: ${layout.fontSize}`);

    await page.type('.write-panel input', 'Cepillarse los dientex', { delay: 8 });
    await page.click('.write-panel button');
    await sleep(150);
    const hint = await page.evaluate(() => ({
      miss: !!document.querySelector('.hint-letter.miss'),
      message: document.querySelector('.hint-message')?.textContent || '',
      stillOpen: !!document.querySelector('.write-panel input')
    }));
    if (!hint.miss || !hint.stillOpen) throw new Error('Wrong attempt did not show letter hint');
    await assertNoOverflow(page, `${viewport.width} writing hint`);
    if (screenshots) {
      await page.screenshot({ path: path.join(ARTIFACTS, 'lumi_writing_hint_360.png'), fullPage: true });
    }

    // Forgiving match with punctuation and extra spaces
  await page.$eval('.write-panel input', (el) => {
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.type('.write-panel input', 'cepillarse  los dientes!!!', { delay: 8 });
    await page.click('.write-panel button');
    await sleep(1100);
    const afterMatch = await page.evaluate(() => ({
      done: document.querySelector('.task')?.classList.contains('done'),
      check: document.querySelector('.task.done .check-mark')?.textContent || '',
      stars: document.querySelector('#totalStars')?.textContent || '',
      prize: document.querySelector('#progressPrize')?.textContent || ''
    }));
    if (!afterMatch.done) throw new Error('Forgiving punctuation/space match did not complete the task');
    if (afterMatch.check !== '✓') throw new Error('Completed task is missing the check mark');
    if (!afterMatch.stars.includes('1')) throw new Error(`Star counter did not update: ${afterMatch.stars}`);
    if (!afterMatch.prize) throw new Error('Progress prize icon missing');

    // Create dictated task with emoji + Solo hoy
    await page.click('#newTask');
    await page.type('#newTask', 'Llevar la mochila', { delay: 8 });
    const emojiButtons = await page.$$('.emoji-choice');
    await emojiButtons[4].click(); // 📚
    await page.click('#repeatToday');
    await page.click('#addBtn');
    await sleep(450);
    const created = await page.evaluate(() => {
      const tasks = [...document.querySelectorAll('.task')].map((card) => ({
        text: card.querySelector('.task-text')?.textContent,
        icon: card.querySelector('.task-icon')?.textContent
      }));
      return tasks.find((task) => task.text === 'Llevar la mochila');
    });
    if (!created || created.icon !== '📚') throw new Error('Dictated Solo hoy task with emoji was not created');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('lumiState')));
    const storedTask = stored.tasks.find((task) => task.text === 'Llevar la mochila');
    if (!storedTask || storedTask.repeat !== 'today') throw new Error('Solo hoy flag was not saved');

    // Edit
    const newCard = await page.$$('.task').then(async (cards) => {
      for (const card of cards) {
        const text = await card.$eval('.task-text', (el) => el.textContent);
        if (text === 'Llevar la mochila') return card;
      }
      return null;
    });
    await newCard.$eval('.icon-btn[aria-label="Editar tarea"]', (el) => el.click());
    await page.waitForSelector('.edit-panel input');
    await page.$eval('.edit-panel input', (el) => {
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.type('.edit-panel input', 'Llevar la mochila azul', { delay: 8 });
    await page.click('.edit-panel button');
    await sleep(150);
    const edited = await page.evaluate(() => [...document.querySelectorAll('.task-text')].some((el) => el.textContent === 'Llevar la mochila azul'));
    if (!edited) throw new Error('Edit did not update task text');

    // Delete confirmation: cancel then confirm
    const editedCard = await page.$$('.task').then(async (cards) => {
      for (const card of cards) {
        const text = await card.$eval('.task-text', (el) => el.textContent);
        if (text === 'Llevar la mochila azul') return card;
      }
      return null;
    });
    await editedCard.$eval('.icon-btn[aria-label="Borrar tarea"]', (el) => el.click());
    await page.waitForSelector('#confirmOverlay:not([hidden])');
    const confirmText = await page.$eval('#confirmText', (el) => el.textContent);
    if (!confirmText.includes('borrar')) throw new Error('Delete confirmation text missing');
    await page.click('#confirmNo');
    await sleep(100);
    const stillThere = await page.evaluate(() => [...document.querySelectorAll('.task-text')].some((el) => el.textContent === 'Llevar la mochila azul'));
    if (!stillThere) throw new Error('Cancel delete removed the task');

    const editedCard2 = await page.$$('.task').then(async (cards) => {
      for (const card of cards) {
        const text = await card.$eval('.task-text', (el) => el.textContent);
        if (text === 'Llevar la mochila azul') return card;
      }
      return null;
    });
    await editedCard2.$eval('.icon-btn[aria-label="Borrar tarea"]', (el) => el.click());
    await page.waitForSelector('#confirmOverlay:not([hidden])');
    await page.click('#confirmYes');
    await sleep(150);
    const deleted = await page.evaluate(() => [...document.querySelectorAll('.task-text')].some((el) => el.textContent === 'Llevar la mochila azul'));
    if (deleted) throw new Error('Confirmed delete did not remove the task');

    // Uncheck confirmation
    await page.click('.task.done .task-row');
    await page.waitForSelector('#confirmOverlay:not([hidden])');
    const uncheckText = await page.$eval('#confirmText', (el) => el.textContent);
    if (!uncheckText.includes('volver a hacer')) throw new Error('Uncheck confirmation missing');
    await page.click('#confirmNo');
    const stillDone = await page.evaluate(() => document.querySelector('.task')?.classList.contains('done'));
    if (!stillDone) throw new Error('Completed task unchecked without confirmation');

    // Tap Lumi
    await page.click('#dinoBtn');
    await sleep(200);
    const bubble = await page.evaluate(() => {
      const speech = document.querySelector('#speech');
      return { hidden: speech.hidden, text: speech.textContent };
    });
    if (bubble.hidden || !bubble.text) throw new Error('Tapping Lumi did not show a speech bubble');

    // Album
    await page.click('#albumBtn');
    await page.waitForSelector('#albumOverlay:not([hidden])');
    const albumCount = await page.$$eval('.sticker', (nodes) => nodes.length);
    if (albumCount < 6) throw new Error('Rewards album missing stickers');
    await assertNoOverflow(page, `${viewport.width} album`);
    if (screenshots) {
      await page.screenshot({ path: path.join(ARTIFACTS, 'lumi_album_360.png') });
    }
    await page.click('#albumClose');

    // Complete remaining tasks
    const remaining = await page.$$eval('.task:not(.done) .task-text', (nodes) => nodes.map((el) => el.textContent));
    for (const text of remaining) {
      await completeTaskByWriting(page, text, text);
    }
    await sleep(900);
    const finished = await page.evaluate(() => ({
      allDone: [...document.querySelectorAll('.task')].every((card) => card.classList.contains('done')),
      banner: document.querySelector('#doneBanner')?.classList.contains('show'),
      mood: document.querySelector('#dinoWrap')?.className || '',
      stars: document.querySelector('#totalStars')?.textContent,
      streak: document.querySelector('#streak')?.textContent,
      prize: document.querySelector('#progressPrize')?.textContent || '',
      albumInvite: document.querySelector('#albumBtn')?.classList.contains('invite')
    }));
    if (!finished.allDone || !finished.banner) throw new Error('All-tasks celebration state missing');
    if (!finished.mood.includes('mood-all-done')) throw new Error('Lumi did not enter all-done mood');
    if (finished.prize !== '👑') throw new Error('Progress prize did not switch to crown');
    if (!String(finished.streak).includes('1')) throw new Error(`Streak did not update: ${finished.streak}`);
    await assertNoOverflow(page, `${viewport.width} celebration`);
    if (screenshots) {
      await page.screenshot({ path: path.join(ARTIFACTS, 'lumi_all_done_360.png'), fullPage: true });
    }
  }

  // Extra overflow states
  await page.click('#albumBtn');
  await sleep(100);
  await assertNoOverflow(page, `${viewport.width} album open`);
  await page.click('#albumClose');

  const firstOpen = await page.$('.task:not(.done) .task-row');
  if (firstOpen) {
    await firstOpen.click();
    await sleep(100);
    await assertNoOverflow(page, `${viewport.width} writing open`);
  }

  await assertNoOverflow(page, `${viewport.width} final`);

  const sw = await page.evaluate(async () => {
    if (!navigator.serviceWorker) return { supported: false };
    const reg = await navigator.serviceWorker.getRegistration();
    return { supported: true, registered: !!reg };
  });

  await page.close();
  await context.close();
  return { viewport, logs, home, sw };
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']
});

const results = [];
try {
  results.push(await runViewport(browser, { width: 360, height: 800 }, { screenshots: true, fullFlow: true }));
  results.push(await runViewport(browser, { width: 390, height: 844 }, { fullFlow: true }));
  results.push(await runViewport(browser, { width: 1280, height: 800 }, { fullFlow: true }));
  results.push(await runViewport(browser, { width: 320, height: 720 }));
  results.push(await runViewport(browser, { width: 412, height: 800 }));

  const reduced = await browser.createBrowserContext();
  const reducedPage = await reduced.newPage();
  await reducedPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await reducedPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const reducedLogs = await collectPage(reducedPage);
  await reducedPage.goto(BASE, { waitUntil: 'networkidle0' });
  await reducedPage.evaluate(() => localStorage.clear());
  await reducedPage.reload({ waitUntil: 'networkidle0' });
  await reducedPage.waitForSelector('#tasksList .task');
  const firstCard = await reducedPage.$('.task');
  await firstCard.$eval('.task-row', (el) => el.click());
  await reducedPage.waitForSelector('.write-panel input');
  await reducedPage.type('.write-panel input', 'Cepillarse los dientes', { delay: 4 });
  await reducedPage.click('.write-panel button');
  await sleep(200);
  const reducedState = await reducedPage.evaluate(() => ({
    done: document.querySelector('.task')?.classList.contains('done'),
    flying: document.querySelectorAll('.flying-star').length,
    stars: document.querySelector('#totalStars')?.textContent || '',
    reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }));
  if (!reducedState.reduce) throw new Error('Reduced motion media query was not applied');
  if (!reducedState.done) throw new Error('Reduced motion completion did not mark the task done');
  if (reducedState.flying) throw new Error('Reduced motion still spawned a flying star');
  if (!reducedState.stars.includes('1')) throw new Error('Reduced motion star counter did not update immediately');
  await reducedPage.close();
  await reduced.close();
  results.push({ viewport: { width: 390, height: 844, reducedMotion: true }, logs: reducedLogs, home: {}, sw: {} });
} finally {
  await browser.close();
}

const problems = [];
for (const result of results) {
  const errors = result.logs.errors.filter((text) => !/favicon/i.test(text));
  if (errors.length) problems.push(`${result.viewport.width}: console ${errors.join(' | ')}`);
  if (result.logs.failed.length) problems.push(`${result.viewport.width}: network ${result.logs.failed.join(' | ')}`);
}

if (problems.length) {
  console.error(JSON.stringify({ ok: false, problems, results: results.map((r) => ({ viewport: r.viewport, errors: r.logs.errors, failed: r.logs.failed, sw: r.sw })) }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  viewports: results.map((r) => r.viewport),
  sw: results[0].sw,
  screenshots: [
    'lumi_home_360.png',
    'lumi_writing_hint_360.png',
    'lumi_album_360.png',
    'lumi_all_done_360.png'
  ]
}, null, 2));
