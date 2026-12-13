import { stages, createStage, stepStage, objective } from './adventure.js';
import { queueDir, queueJump } from './logic.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';

const SIZE = 20;
const CUBE_SIZE = 8;
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const view = createScene(canvas, SIZE, CUBE_SIZE);
const audio = createAudio();

const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;

let game;
let prev;
let acc = 0;
let mode = 'menu'; // menu, playing, paused, dying, over, celebrating
let timer = 0;

const saveKey = '3dworm-adventure.completed';
let completed = Number(localStorage.getItem(saveKey));
if (!Number.isInteger(completed) || completed < 0 || completed > stages.length) completed = 0;
let index = completed % stages.length;
let ready = 0;
const stage = () => stages[index];
const music = () => stage().cube ? 'cube' : 'game';

function snapshot() {
  prev = game.snake.map((c) => ({ ...c }));
}

function newGame() {
  game = createStage(index);
  document.documentElement.style.setProperty('--accent', stage().color);
  view.setMode(stage().cube ? 'cube' : 'flat', stage().color);
  ready = mode === 'playing' ? 1200 : 0;
  snapshot();
  acc = 0;
  view.reset();
  audio.setLevel(1);
  updateHud();
}

function setText(el, value) {
  const s = String(value);
  if (el.textContent === s) return;
  el.textContent = s;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

function updateHud() {
  setText($('score'), game.score);
  setText($('level'), game.level + '/' + stages.length);
  setText($('jumps'), game.jumps === Infinity ? '∞' : game.jumps);
  setText($('progress'), game.progress + '/' + game.target);
  const goal = objective(game);
  if ($('goal').textContent !== goal) $('goal').textContent = goal;
  $('hud').hidden = $('mission').hidden = mode !== 'playing';
  $('pauseBtn').hidden = mode !== 'playing';
}

function banner(text) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}

function popup(cell, text, gold) {
  const p = view.project(cell);
  const el = document.createElement('div');
  el.className = 'popup' + (gold ? ' gold' : '');
  el.textContent = text;
  el.style.left = p.x + 'px';
  el.style.top = p.y + 'px';
  el.addEventListener('animationend', () => el.remove());
  $('popups').append(el);
}

// Valikot

function briefing(i) {
  const field = stages[i];
  const dots = stages.map((_, n) =>
    '<i class="' + (n === i ? 'current' : n < completed ? 'done' : '') + '"></i>'
  ).join('');
  return '<div class="route" aria-hidden="true">' + dots + '</div>' +
    '<p class="chapter">Kenttä ' + (i + 1) + ' / ' + stages.length + ' · ' + field.name + '</p>' +
    '<p>' + field.goal + '.</p>' +
    (field.task === 'jump' ? '<p>Hyppää juuri ennen kristallia. Hyppyjä on rajattomasti.</p>' : '') +
    (field.cube ? '<p>Reunan yli pääsee suoraan. Valosäde osoittaa seuraavan pallon.</p>' : '');
}

function launch(i) {
  index = i;
  startGame();
}

const MODALS = {
  menu: () => ({
    title: '3D Worm Adventure',
    body: briefing(index) + '<p class="controls">' +
      (touch ? 'Pyyhkäise ohjataksesi · Napauta hypätäksesi' : 'Nuolet tai WASD · Välilyönti hyppää · P pysäyttää') + '</p>',
    actions: [[index ? 'Jatka seikkailua' : 'Aloita seikkailu', startGame],
      ...(completed ? [['Valitse kenttä', () => showModal('map'), 'ghost']] : [])],
  }),
  map: () => ({
    title: 'Kentät',
    body: '<p>Läpäisty ' + completed + ' / ' + stages.length + '</p>',
    actions: [...stages.slice(0, completed + 1).map((field, i) =>
      [(i + 1) + ' · ' + field.name + (i < completed ? ' ✓' : ''), () => launch(i), i === index ? '' : 'ghost']),
      ['Takaisin', toMenu, 'ghost']],
  }),
  paused: () => ({
    title: 'Tauko',
    body: briefing(index),
    actions: [
      ['Jatka', resume],
      ['Aloita kenttä alusta', startGame, 'ghost'],
      ['Palauta kuvakulma', () => view.resetView(), 'ghost'],
      ['Päävalikko', toMenu, 'ghost'],
    ],
  }),
  over: () => ({
    title: 'Törmäys',
    body: '<p>' + stage().name + ' · ' + game.progress + ' / ' + game.target + '</p><p>' + objective(game) + '.</p>',
    actions: [['Yritä uudelleen', startGame], ['Päävalikko', toMenu, 'ghost']],
  }),
  complete: () => {
    const last = index === stages.length - 1;
    return {
      title: last ? 'Seikkailu läpi!' : 'Kenttä läpi!',
      body: '<p>' + stage().name + ' · ' + game.score + ' pistettä</p>' +
        (last ? '<p>Kaikki kuusi kenttää on suoritettu.</p>' : briefing(index + 1)),
      actions: [[last ? 'Pelaa alusta' : 'Seuraava kenttä', () => launch(last ? 0 : index + 1)],
        ['Päävalikko', toMenu, 'ghost']],
    };
  },
};

let escapeAction = null;

function showModal(kind) {
  const m = MODALS[kind]();
  $('modalTitle').textContent = m.title;
  $('modalBody').innerHTML = m.body;
  const actions = $('modalActions');
  actions.replaceChildren();
  for (const [label, fn, cls] of m.actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (cls ? ' ' + cls : '');
    b.textContent = label;
    b.addEventListener('click', () => {
      audio.init();
      fn();
    });
    actions.append(b);
  }
  escapeAction = kind === 'paused' ? resume : kind === 'menu' ? null : toMenu;
  $('modal').hidden = false;
  actions.firstChild.focus({ preventScroll: true });
}

function hideModal() {
  $('modal').hidden = true;
  escapeAction = null;
}

function syncSwitches() {
  $('musicSwitch').setAttribute('aria-checked', String(audio.musicOn));
  $('sfxSwitch').setAttribute('aria-checked', String(audio.sfxOn));
}

$('musicSwitch').addEventListener('click', () => {
  audio.init();
  audio.setMusicOn(!audio.musicOn);
  syncSwitches();
});
$('sfxSwitch').addEventListener('click', () => {
  audio.init();
  audio.setSfxOn(!audio.sfxOn);
  syncSwitches();
  audio.sfx('eat', 2);
});

// Pelin tilat

function startGame() {
  clearTimeout(timer);
  hideModal();
  mode = 'playing';
  newGame();
  banner(stage().name);
  audio.sfx('start');
  audio.music(music());
}

function toMenu() {
  clearTimeout(timer);
  mode = 'menu';
  index = completed % stages.length;
  newGame();
  audio.music('menu');
  showModal('menu');
}

function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  audio.sfx('pause');
  audio.music(null, true);
  updateHud();
  showModal('paused');
}

function resume() {
  if (mode !== 'paused') return;
  hideModal();
  mode = 'playing';
  audio.music(music());
  updateHud();
}

function handle(events) {
  for (const e of events) {
    if (e.type === 'eat') {
      view.burst(e, 0xff2a6d, 46, 6);
      view.pulse();
      audio.sfx('eat', e.combo);
      popup(e, '+' + e.points);
    } else if (e.type === 'jump') {
      view.burst(e, 0x00e5ff, 18, 3);
      audio.sfx('jump');
    } else if (e.type === 'land') {
      view.burst(e, 0x5cff6a, 22, 4);
      view.shake(0.3);
      audio.sfx('land');
    } else if (e.type === 'portal') {
      view.burst({ x: e.ix, z: e.iz }, 0xffa040, 26, 4);
      view.burst({ x: e.ox, z: e.oz }, 0x58a8ff, 26, 4);
      audio.sfx('portal');
    } else if (e.type === 'checkpoint') {
      view.burst(e, 0xffc400, 55, 6);
      audio.sfx('bonus');
      popup(e, '+50', true);
    } else if (e.type === 'complete') {
      mode = 'celebrating';
      completed = Math.max(completed, game.level);
      localStorage.setItem(saveKey, String(completed));
      view.flashWalls(0.7);
      view.burst(game.snake[0], 0x5cff6a, 150, 8);
      audio.music(null);
      audio.sfx('level');
      timer = setTimeout(() => showModal('complete'), 950);
    } else if (e.type === 'die') {
      mode = 'dying';
      view.burst(game.snake[0], 0x5cff6a, 160, 10);
      view.explode();
      view.flashWalls(1);
      view.shake(1.3);
      audio.music(null);
      audio.sfx('die');
      if (navigator.vibrate) navigator.vibrate(120);
      timer = setTimeout(() => {
        mode = 'over';
        showModal('over');
      }, 1100);
    }
  }
  updateHud();
}

// Ohjaus

// Ruudun suunta muunnetaan laudan suunnaksi, jotta ylös on ylös myös käännetyssä kuvakulmassa.
const RING = ['up', 'left', 'down', 'right'];
function turn(name) {
  if (mode !== 'playing') return;
  const mapped = RING[(RING.indexOf(name) + view.quarterTurns()) % 4];
  if (queueDir(game, mapped)) audio.sfx('turn');
}

function jump() {
  if (mode === 'playing' && queueJump(game)) updateHud();
}

const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

addEventListener('keydown', (e) => {
  audio.init();
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYS[k]) {
    e.preventDefault();
    turn(KEYS[k]);
  } else if (k === ' ') {
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    jump();
  } else if (k === 'p') {
    if (mode === 'playing') pause();
    else if (mode === 'paused') resume();
  } else if (k === 'q' || k === 'e') {
    view.orbit(k === 'q' ? -Math.PI / 12 : Math.PI / 12, 0);
    view.saveView();
  } else if (k === 'Escape') {
    if (mode === 'playing') pause();
    else if (escapeAction) escapeAction();
  }
});

// Yksi sormi ohjaa matoa. Kaksi sormea tai hiiren oikea painike säätää kuvakulmaa.
let swipe = null;
let drag = null;
let pinch = null;
let tap = null;
const fingers = new Map();

function pinchState() {
  const [a, b] = [...fingers.values()];
  return {
    dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    midY: (a.y + b.y) / 2,
  };
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    view.zoom(Math.exp(e.deltaY * 0.0015));
    view.saveView();
  },
  { passive: false }
);

canvas.addEventListener('pointerdown', (e) => {
  audio.init();
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey)) {
    drag = { x: e.clientX, y: e.clientY };
    return;
  }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) {
    swipe = null;
    tap = null;
    pinch = pinchState();
  } else if (fingers.size === 1) {
    swipe = { x: e.clientX, y: e.clientY };
    tap = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    view.orbit(-(e.clientX - drag.x) * 0.006, (e.clientY - drag.y) * 0.005);
    drag = { x: e.clientX, y: e.clientY };
    return;
  }
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && fingers.size === 2) {
    const now = pinchState();
    let turnBy = now.angle - pinch.angle;
    turnBy = Math.atan2(Math.sin(turnBy), Math.cos(turnBy));
    view.zoom(pinch.dist / now.dist);
    view.orbit(turnBy, (now.midY - pinch.midY) * 0.005);
    pinch = now;
    return;
  }
  if (!swipe) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  swipe = { x: e.clientX, y: e.clientY };
});
for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (e) => {
    fingers.delete(e.pointerId);
    // Lyhyt napautus paikallaan on hyppy.
    if (type === 'pointerup' && tap && performance.now() - tap.t < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12) jump();
    tap = null;
    if (drag || pinch) view.saveView();
    drag = null;
    pinch = null;
    swipe = null;
  });
}
addEventListener('pointerdown', () => audio.init(), { capture: true });

$('pauseBtn').addEventListener('click', () => {
  $('pauseBtn').blur();
  pause();
});
addEventListener('resize', view.resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    audio.suspend();
  } else {
    audio.resume();
  }
});

// Pääsilmukka

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const interval = stage().interval;
  if (mode === 'playing' && ready > 0) {
    ready = Math.max(0, ready - dt * 1000);
  } else if (mode === 'playing') {
    acc += dt * 1000;
    while (acc >= interval && mode === 'playing') {
      acc -= interval;
      snapshot();
      handle(stepStage(game));
    }
  }
  const frozen = mode === 'paused';
  view.render(frozen ? 0 : dt, game.alive && !game.complete ? Math.min(1, acc / interval) : 1, game, prev);
  requestAnimationFrame(frame);
}

newGame();
// Kehityskäyttöön. Osoitteen parametri debug antaa testiskriptille pääsyn pelitilaan.
if (params.has('debug')) window.__game = () => game;
syncSwitches();
audio.music('menu');
if (params.has('play')) {
  startGame();
} else {
  showModal('menu');
}
requestAnimationFrame(frame);
