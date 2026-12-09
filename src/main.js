import * as flat from './logic.js';
import * as cube from './cube.js';
import { queueDir, queueJump, stepInterval } from './logic.js';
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
let mode = 'menu'; // menu, playing, paused, dying, over
let timer = 0;

// Pelitila on tasainen lauta tai kuution pinta. Valinta ja kummankin tilan ennätys säilyvät selaimessa.
let variant = localStorage.getItem('mato3d.variant') === 'cube' ? 'cube' : 'flat';
const rules = () => (variant === 'cube' ? cube : flat);
const bestKey = () => (variant === 'cube' ? 'mato3d.best.cube' : 'mato3d.best');
let best = Number(localStorage.getItem(bestKey()) || 0);

function snapshot() {
  prev = game.snake.map((c) => ({ ...c }));
}

function newGame() {
  game = variant === 'cube' ? cube.createCubeGame({ size: CUBE_SIZE }) : flat.createGame({ size: SIZE });
  best = Number(localStorage.getItem(bestKey()) || 0);
  view.setMode(variant);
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
  setText($('level'), game.level);
  setText($('jumps'), game.jumps);
  $('best').textContent = best;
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

const MODALS = {
  menu: () => ({
    title: 'MATO 3D',
    body:
      '<div class="modes" role="group" aria-label="Pelitila">' +
      '<button type="button" class="mode" data-variant="flat" aria-pressed="' + (variant === 'flat') + '">Lauta</button>' +
      '<button type="button" class="mode" data-variant="cube" aria-pressed="' + (variant === 'cube') + '">Kuutio</button>' +
      '</div><p>' +
      (variant === 'cube'
        ? 'Mato kiertää kuution kuutta sivua ja kulkee reunan yli seuraavalle sivulle. Seiniä ei ole, mutta esteitä tulee enemmän.'
        : 'Syö hehkuvia palloja, kasva ja väistä seinät, esteet ja oma häntäsi. Portaalit ja seinän aukot vievät toiselle puolelle lautaa.') +
      '</p><p>' +
      (touch
        ? 'Ohjaa pyyhkäisemällä ja hyppää napauttamalla. Hyppy vie yhden ruudun yli, ja uusia hyppyjä saat tasoista ja bonuksista. Kahdella sormella lähennät, käännät ja kallistat kuvakulmaa.'
        : 'Ohjaa nuolinäppäimillä tai näppäimillä WASD. Välilyönti hyppää yhden ruudun yli, ja uusia hyppyjä saat tasoista ja bonuksista. P pysäyttää pelin. Rulla lähentää, ja hiiren oikea painike tai Q ja E kääntävät kuvakulmaa.') +
      '</p>',
    actions: [['Aloita peli', startGame]],
  }),
  paused: () => ({
    title: 'Tauko',
    body: '<p>Peli odottaa sinua.</p>',
    actions: [
      ['Jatka', resume],
      ['Palauta kuvakulma', () => view.resetView(), 'ghost'],
      ['Lopeta peli', toMenu, 'ghost'],
    ],
  }),
  over: () => ({
    title: 'Peli päättyi',
    body:
      '<p>Pisteesi</p><p class="big">' +
      game.score +
      '</p>' +
      (game.score > 0 && game.score >= best ? '<p class="record">Uusi ennätys!</p>' : '<p>Ennätys on ' + best + '.</p>'),
    actions: [
      ['Pelaa uudelleen', startGame],
      ['Päävalikko', toMenu, 'ghost'],
    ],
  }),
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
  for (const b of $('modalBody').querySelectorAll('.mode')) {
    b.addEventListener('click', () => {
      audio.init();
      if (b.dataset.variant === variant) return;
      variant = b.dataset.variant;
      localStorage.setItem('mato3d.variant', variant);
      clearTimeout(timer);
      newGame();
      showModal('menu');
    });
  }
  escapeAction = kind === 'paused' ? resume : kind === 'over' ? toMenu : null;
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
  audio.sfx('start');
  audio.music('game');
}

function toMenu() {
  clearTimeout(timer);
  mode = 'menu';
  newGame();
  audio.music('menu');
  showModal('menu');
}

function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  audio.sfx('pause');
  audio.music(null);
  updateHud();
  showModal('paused');
}

function resume() {
  if (mode !== 'paused') return;
  hideModal();
  mode = 'playing';
  audio.music('game');
  updateHud();
}

function handle(events) {
  const real = mode === 'playing';
  for (const e of events) {
    if (e.type === 'eat') {
      view.burst(e, 0xff2a6d, 46, 6);
      view.pulse();
      if (real) {
        audio.sfx('eat', e.combo);
        popup(e, '+' + e.points);
      }
    } else if (e.type === 'jump') {
      view.burst(e, 0x00e5ff, 18, 3);
      if (real) audio.sfx('jump');
    } else if (e.type === 'land') {
      view.burst(e, 0x5cff6a, 22, 4);
      view.shake(0.3);
      if (real) audio.sfx('land');
    } else if (e.type === 'portal') {
      view.burst({ x: e.ix, z: e.iz }, 0xffa040, 26, 4);
      view.burst({ x: e.ox, z: e.oz }, 0x58a8ff, 26, 4);
      if (real) audio.sfx('portal');
    } else if (e.type === 'gate' || e.type === 'portals') {
      view.flashWalls(0.4);
    } else if (e.type === 'bonus') {
      view.burst(e, 0xffc400, 110, 9);
      view.pulse();
      view.shake(0.5);
      if (real) {
        audio.sfx('bonus');
        popup(e, '+' + e.points, true);
      }
    } else if (e.type === 'bonusSpawn') {
      view.burst(e, 0xffc400, 24, 3);
      if (real) audio.sfx('bonus-spawn');
    } else if (e.type === 'level') {
      view.flashWalls(0.6);
      if (real) {
        audio.setLevel(e.level);
        audio.sfx('level');
        banner('Taso ' + e.level);
      }
    } else if (e.type === 'die' || e.type === 'win') {
      const h = game.snake[0];
      view.burst(h, 0x5cff6a, 160, 10);
      view.burst(h, 0xffffff, 40, 13);
      view.explode();
      view.flashWalls(1);
      view.shake(real ? 1.3 : 0.4);
      if (real) {
        audio.music(null);
        audio.sfx('die');
        if (navigator.vibrate) navigator.vibrate(120);
        if (game.score > best) {
          best = game.score;
          localStorage.setItem(bestKey(), String(best));
        }
        mode = 'dying';
        timer = setTimeout(() => {
          mode = 'over';
          updateHud();
          showModal('over');
        }, 1400);
      } else {
        timer = setTimeout(() => mode === 'menu' && newGame(), 1800);
      }
    }
  }
  if (real || mode === 'dying') updateHud();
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
  const interval = stepInterval(game.level);
  if ((mode === 'playing' || mode === 'menu') && game.alive) {
    acc += dt * 1000;
    while (acc >= interval && game.alive && (mode === 'playing' || mode === 'menu')) {
      acc -= interval;
      if (mode === 'menu') queueDir(game, rules().autoDir(game));
      snapshot();
      handle(rules().step(game));
    }
  }
  const frozen = mode === 'paused';
  view.render(frozen ? 0 : dt, game.alive ? Math.min(1, acc / interval) : 1, game, prev);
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
