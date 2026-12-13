import { forestStages, briefingFor, createForest, stepForest, forestGoal, exitOpen, createHistory, slowDown, moveInterval, canSlowDown } from './forest.js';
import { loadJourney, saveJourney, finishRoom, reshuffle } from './journey.js';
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
const localTools = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const touch = matchMedia('(pointer: coarse)').matches;

let game;
let prev;
let acc = 0;
let mode = 'menu'; // menu, playing, paused, dying, over, celebrating
let timer = 0;

const saveKey = '3dworm-adventure.completed';
let storage;
let stored = true;
let completed = 0;
try {
  storage = localStorage;
  completed = Number(storage.getItem(saveKey));
} catch {
  stored = false;
}
if (!Number.isInteger(completed) || completed < 0 || completed > stages.length) completed = 0;
const journey = loadJourney(storage);
let training = localTools && params.has('training');
let index = training ? completed % stages.length : journey.current;
let result;
let collision;
let historyBuffer;
const persist = () => { stored = saveJourney(storage, journey); };
const chapter = () => forestStages[index];
let testRoom = null;
const checkpoint = () => testRoom === null ? journey.checkpoints[index] : { room: testRoom, score: 0, acorns: 0 };
let ready = 0;
const stage = () => training ? stages[index] : chapter();
const music = () => stage().cube ? 'cube' : 'game';

function snapshot() {
  prev = game.snake.map((c) => ({ ...c }));
}

function newGame() {
  game = training ? createStage(index) : createForest(index, journey.seed, checkpoint().room);
  result = null;
  collision = '';
  historyBuffer = training ? null : createHistory(stage().interval);
  document.documentElement.classList[training ? 'remove' : 'add']('forest');
  document.documentElement.style.setProperty('--accent', stage().color);
  view.setMode(stage().cube ? 'cube' : 'flat', stage().color, game.forest);
  ready = mode === 'playing' ? (training ? 1200 : 1800) : 0;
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
  setText($('score'), result?.score ?? game.score + (training ? 0 : checkpoint().score));
  $('levelLabel').textContent = training ? 'Kenttä' : 'Aukio';
  setText($('level'), training ? game.level + '/' + stages.length : (game.room + 1) + '/' + chapter().rooms.length);
  $('acornStat').hidden = training;
  if (!training) {
    setText($('acorns'), result?.acorns ?? checkpoint().acorns + Number(game.treasureFound));
    $('place').textContent = chapter().name + ' · ' + briefingFor(index,game.room).name;
  }
  $('place').hidden = training;
  setText($('jumps'), game.jumps === Infinity ? '∞' : game.jumps);
  setText($('progress'), game.progress + '/' + game.target);
  const goal = training ? objective(game) : forestGoal(game) +
    (Number.isFinite(game.berryReserve) ? ' · Marjoja ' + (game.berries.length + game.berryReserve) : '');
  if ($('goal').textContent !== goal) $('goal').textContent = goal;
  $('hud').hidden = $('mission').hidden = mode !== 'playing';
  $('pauseBtn').hidden = mode !== 'playing';
  $('notice').hidden = stored;
  const slow = $('slowBtn');
  slow.hidden = training || mode !== 'playing';
  if (!training) {
    slow.disabled = !canSlowDown(game) || ready > 0;
    slow.textContent = game.focus ? 'Hidastus · ' + game.focus : 'Hidasta −2';
    slow.classList[game.focus ? 'add' : 'remove']('active');
  }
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

function forestBrief(i, room) {
  const field = forestStages[i];
  const mission = briefingFor(i,room);
  return '<p class="chapter">' + (i + 1) + ' · ' + field.name + '</p>' +
    '<div class="route" aria-hidden="true">' + field.rooms.map((_, n) =>
      '<i class="' + (n === room ? 'current' : n < room ? 'done' : '') + '"></i>'
    ).join('') + '</div>' +
    '<p class="clearing">Aukio ' + (room+1) + ' / ' + field.rooms.length + ' · ' + mission.name + '</p>' +
    '<p>' + mission.tip + '</p>' +
    (i >= 3 ? '<p class="controls">Marjoja on rajallisesti. Säästä häntäpaloja tehtävään ja vaikeisiin kohtiin.</p>' : '');
}

function forestStart(i) {
  testRoom = null;
  training = false;
  journey.current = i;
  persist();
  launch(i);
}

function forestMenu() {
  training = false;
  toMenu();
}

function practice() {
  training = true;
  toMenu();
}

function forestMap() {
  const actions = forestStages.slice(0,journey.completed+1).map((field,i) => {
    const record = journey.records[i];
    const label = i < journey.completed ? ' ✓ · ' + record.acorns + '/' + field.rooms.length + ' terhoa' :
      ' · aukio ' + (journey.checkpoints[i].room + 1);
    return [(i + 1) + ' · ' + field.name + label, () => forestStart(i), i === journey.current ? '' : 'ghost'];
  });
  return {
    title: 'Metsäreitit',
    body: '<p>Läpäisty ' + journey.completed + ' / ' + forestStages.length + ' · Pidä terho ja saat 250 pistettä, tai käytä se törmäyksessä ajan kelaamiseen.</p>',
    actions: [...actions, ...(localTools ? [
      ['Testaa aukiota', () => showModal('testFields'), 'ghost'],
      ['Harjoittelu', practice, 'ghost'],
    ] : []), ['Arvo uusi metsä', () => showModal('shuffle'), 'ghost'], ['Takaisin', forestMenu, 'ghost']],
  };
}

function forestEnd() {
  const last = index === forestStages.length-1;
  return {
    title: last ? 'Ikipuu kukkii!' : chapter().name + ' läpi!',
    body: '<p class="big">' + result.score + ' p</p><p>Terhoja ' + result.acorns + ' / ' + chapter().rooms.length +
      ' · Ennätys ' + journey.records[index].best + ' p</p>' +
      (last ? '<p>Koko metsä on herännyt. Voit palata etsimään puuttuvia terhoja kartalta.</p>' :
        forestBrief(index + 1, journey.checkpoints[index+1].room)),
    actions: last ? [['Metsäreitit', () => showModal('forestMap')], ['Päävalikko', forestMenu, 'ghost']] :
      [['Seuraava kenttä', () => forestStart(index + 1)], ['Päävalikko', forestMenu, 'ghost']],
  };
}

function launch(i) {
  index = i;
  startGame();
}

const MODALS = {
  forestMap,
  testFields: () => ({
    title: 'Valitse testikenttä',
    body: '<p>Voit avata minkä tahansa aukion. Testipeli ei vaikuta etenemiseen tai ennätyksiin.</p>',
    actions: [...forestStages.map((field, i) => [field.name, () => {
      index = i;
      showModal('testRooms');
    }]), ['Takaisin', () => showModal('forestMap'), 'ghost']],
  }),
  testRooms: () => ({
    title: forestStages[index].name,
    body: '<p>Valitse testattava aukio.</p>',
    actions: [...forestStages[index].rooms.map((_, room) => [
      (room + 1) + ' · ' + briefingFor(index, room).name,
      () => {
        training = false;
        testRoom = room;
        startGame();
      },
    ]), ['Takaisin', () => showModal('testFields'), 'ghost']],
  }),
  testComplete: () => ({
    title: 'Testiaukio läpi!',
    body: '<p>' + game.score + ' p</p>',
    actions: [['Valitse aukio', () => showModal('testRooms')], ['Päävalikko', forestMenu, 'ghost']],
  }),
  shuffle: () => ({
    title: 'Uusi metsä?',
    body: '<p>Arvonta vaihtaa kartat ja aloittaa keskeneräiset kentät alusta. Avatut kentät ja ennätykset säilyvät.</p>',
    actions: [
      ['Peruuta', () => showModal('forestMap')],
      ['Arvo uusi metsä', () => { reshuffle(journey); persist(); forestMenu(); }, 'ghost'],
    ],
  }),
  menu: () => !training ? {
    title: '3D Worm Adventure',
    body: forestBrief(index, checkpoint().room) +
      '<p class="controls">' + (touch ? 'Pyyhkäise ohjataksesi · Napauta hypätäksesi' : 'Nuolet tai WASD · Välilyönti hyppää · P pysäyttää') +
      '</p><p class="controls">Marjasta saat yhden hypyn. Avoin portti hohtaa vihreänä.</p>',
    actions: [[index || checkpoint().room ? 'Jatka metsäretkeä' : 'Aloita metsäretki', () => forestStart(index)],
      [localTools ? 'Kartta ja harjoittelu' : 'Kartta', () => showModal('forestMap'), 'ghost']],
  } : ({
    title: 'Harjoittelu',
    body: briefing(index) + '<p class="controls">' +
      (touch ? 'Pyyhkäise ohjataksesi · Napauta hypätäksesi' : 'Nuolet tai WASD · Välilyönti hyppää · P pysäyttää') + '</p>',
    actions: [[index ? 'Jatka harjoittelua' : 'Aloita harjoittelu', startGame],
      ...(completed ? [['Valitse kenttä', () => showModal('map'), 'ghost']] : []),
      ['Palaa metsään', forestMenu, 'ghost']],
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
    body: training ? briefing(index) : forestBrief(index,game.room) +
      '<p class="controls">Hyppy kuluttaa yhden häntäpalan. Hidasta-painike tai F kuluttaa kaksi ja hidastaa 12 askeleeksi. Väistä kantoja ja vettä tai hyppää niiden yli.</p>',
    actions: [
      ['Jatka', resume],
      [training ? 'Aloita kenttä alusta' : 'Aloita aukio alusta', startGame, 'ghost'],
      ['Palauta kuvakulma', () => view.resetView(), 'ghost'],
      ['Päävalikko', toMenu, 'ghost'],
    ],
  }),
  over: () => ({
    title: 'Törmäys',
    body: (collision ? '<p class="chapter">' + collision + '</p>' : '') + '<p>' + stage().name + ' · ' + game.progress + ' / ' + game.target + '</p><p>' + (training ? objective(game) : forestGoal(game)) + '.</p>' +
      (training ? '' : game.treasureFound
        ? '<p class="controls">Voit vaihtaa tämän aukion terhon ja sen 250 pistettä enintään kolmen sekunnin kelaukseen.</p>'
        : '<p class="controls">Palaat saman aukion alkuun. Aiemmat aukiot säilyvät.</p>'),
    actions: [
      ...(game.treasureFound ? [['Käytä terho ja kelaa takaisin', rewind]] : []),
      ['Yritä uudelleen', startGame, game.treasureFound ? 'ghost' : ''],
      ['Päävalikko', toMenu, 'ghost'],
    ],
  }),
  camp: () => ({
    title: 'Aukio läpi!',
    body: '<p>' + result.score + ' p · ' + result.acorns + ' terhoa</p>' + forestBrief(index, checkpoint().room),
    actions: [['Jatka polkua', startGame], ['Päävalikko', forestMenu, 'ghost']],
  }),
  complete: () => {
    if (!training) return forestEnd();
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
  $('modal').scrollTop = 0;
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
  banner(training ? stage().name : briefingFor(index,game.room).name);
  audio.sfx('start');
  audio.music(music());
}

function rewind() {
  const restored = historyBuffer.restore(game);
  if (!restored) return;
  game = restored;
  snapshot();
  ready = 1600;
  acc = 0;
  mode = 'playing';
  hideModal();
  view.reset();
  view.burst(game.snake[0], 0xffc440, 60, 4);
  updateHud();
  banner('Uusi mahdollisuus');
  audio.sfx('portal');
  audio.music(music());
}

function toMenu() {
  testRoom = null;
  clearTimeout(timer);
  mode = 'menu';
  index = training ? completed % stages.length : journey.current;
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
  ready = Math.max(ready, training ? 0 : 850);
  audio.music(music());
  updateHud();
}

function handle(events) {
  for (const e of events) {
    if (e.type === 'eat') {
      view.burst(e, 0xff2a6d, 46, 6);
      view.pulse();
      audio.sfx('eat', e.combo);
      if (e.points) popup(e, '+' + e.points);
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
      popup(e, '+' + (e.points ?? 50), true);
    } else if (e.type === 'pickup' || e.type === 'treasure') {
      view.burst(e, 0xffcf40, 28, 4);
      audio.sfx(e.type === 'treasure' ? 'bonus' : 'bonus-spawn');
      if (e.points) popup(e, e.type === 'treasure' ? 'Terho +250' : '+' + e.points, true);
    } else if (e.type === 'evaporate') {
      popup(game.snake[0], 'Vesi haihtui');
    } else if (e.type === 'grow') {
      view.burst(e, 0x68ef74, 14, 3);
    } else if (e.type === 'complete') {
      mode = 'celebrating';
      if (training) {
        completed = Math.max(completed, game.level);
        try {
          storage.setItem(saveKey, String(completed));
          stored = true;
        } catch {
          stored = false;
        }
      } else if (testRoom === null) {
        result = finishRoom(journey,game);
        persist();
      }
      view.flashWalls(0.7);
      view.burst(game.snake[0], 0x5cff6a, 150, 8);
      audio.sfx('level');
      audio.music(null, !training && testRoom === null && !result.last);
      const next = testRoom !== null ? 'testComplete' : !training && testRoom === null && !result.last ? 'camp' : 'complete';
      timer = setTimeout(() => showModal(next), 950);
    } else if (e.type === 'die') {
      mode = 'dying';
      collision = {
        wall: 'Osuit reunaan. Käänny ennen seinää.',
        self: 'Osuit omaan häntääsi. Voit hypätä sen yli.',
        rock: 'Osuit esteeseen. Hyppää yhtä ruutua ennen estettä.',
      }[e.reason] || '';
      view.burst(game.snake[0], 0x5cff6a, 160, 10);
      view.explode();
      view.flashWalls(1);
      view.shake(1.3);
      audio.music(null, !!game.treasureFound);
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

function focus() {
  if (training || mode !== 'playing' || ready > 0 || !slowDown(game)) return;
  // Säilytä kesken olevan askeleen sijainti myös hidastuksen alkaessa.
  acc *= 2;
  view.burst(game.snake[0],0x64dedb,24,3);
  audio.sfx('pause');
  updateHud();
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
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (KEYS[k] && mode === 'playing') {
    e.preventDefault();
    turn(KEYS[k]);
  } else if (k === ' ') {
    if (mode !== 'playing' || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    jump();
  } else if (k === 'f') {
    focus();
  } else if (k === 'p') {
    if (mode === 'playing') pause();
    else if (mode === 'paused') resume();
  } else if (mode === 'playing' && (k === 'q' || k === 'e')) {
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

$('slowBtn').addEventListener('click', () => {
  $('slowBtn').blur();
  focus();
});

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
  const interval = training ? stage().interval : moveInterval(game);
  if (mode === 'playing' && ready > 0) {
    ready = Math.max(0, ready - dt * 1000);
    if (!ready) updateHud();
  } else if (mode === 'playing') {
    acc += dt * 1000;
    while (acc >= interval && mode === 'playing') {
      acc -= interval;
      snapshot();
      historyBuffer?.remember(game);
      const wasOpen = game.forest && exitOpen(game);
      handle(training ? stepStage(game) : stepForest(game));
      if (game.forest && !wasOpen && exitOpen(game) && !game.complete) {
        view.burst(game.exit, 0x83ffad, 80, 5);
        audio.sfx('portal');
      }
    }
  }
  const frozen = mode === 'paused';
  const duration = training ? interval : moveInterval(game);
  view.render(frozen ? 0 : dt, game.alive && !game.complete ? Math.min(1, acc / duration) : 1, game, prev);
  requestAnimationFrame(frame);
}

newGame();
// Kehityskäyttöön. Osoitteen parametri debug antaa testiskriptille pääsyn pelitilaan.
if (localTools && params.has('debug')) window.__game = () => game;
syncSwitches();
audio.music('menu');
if (localTools && params.has('play')) {
  startGame();
} else {
  showModal('menu');
}
requestAnimationFrame(frame);
