// Kuutiotilan säännöt. Mato kulkee kuution kuudella sivulla ja kiertää reunan yli seuraavalle sivulle.
//
// Ruutu on kolmen kokonaisluvun piste. Kaksi koordinaattia on välillä 0..size-1, ja kolmas on
// joko -1 tai size, mikä kertoo, millä sivulla ruutu on. Pään mukana kulkee kehys, jonka
// vektorit r, u ja n osoittavat ruudulla oikealle, ylös ja pinnasta ulos. Kun pää ylittää
// reunan, kehys kääntyy mukana, joten ruudulla ylöspäin kulkeva mato jatkaa ylöspäin.

import { FOODS_PER_LEVEL, BONUS_TTL, START_JUMPS, MAX_JUMPS, queueDir, queueJump, stepInterval } from './logic.js';

export { queueDir, queueJump, stepInterval };

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const NAMES = ['up', 'down', 'left', 'right'];
const AXES = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
];

const key = (c) => c.x + ',' + c.y + ',' + c.z;
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
// Vähennys nollasta pitää nollan positiivisena, jotta vektoreita voi verrata suoraan.
const neg = (v) => ({ x: 0 - v.x, y: 0 - v.y, z: 0 - v.z });
const same = (a, b) => a && b && a.x === b.x && a.y === b.y && a.z === b.z;
const outside = (v, size) => (v < 0 ? -1 : v >= size ? 1 : 0);

export function normalOf(c, size) {
  return { x: outside(c.x, size), y: outside(c.y, size), z: outside(c.z, size) };
}

function dirVec(frame, name) {
  return name === 'up' ? frame.u : name === 'down' ? neg(frame.u) : name === 'right' ? frame.r : neg(frame.r);
}

// Naapuriruutu pinnan suuntaan d. Reunan yli mentäessä ruutu taittuu viereiselle sivulle.
function neighbor(size, c, d) {
  const n = normalOf(c, size);
  const moved = add(c, d);
  const m = normalOf(moved, size);
  const crossed = Math.abs(m.x) + Math.abs(m.y) + Math.abs(m.z) > 1;
  return { cell: crossed ? add(moved, neg(n)) : moved, crossed, n };
}

// Siirtää päätä suuntaan name ja kääntää kehyksen, jos reuna ylittyi.
function advance(size, cell, frame, name) {
  const d = dirVec(frame, name);
  const step = neighbor(size, cell, d);
  if (!step.crossed) return { cell: step.cell, frame };
  const { r, u, n } = frame;
  const turned =
    name === 'up'
      ? { r, u: neg(n), n: d }
      : name === 'down'
        ? { r, u: n, n: d }
        : name === 'right'
          ? { r: neg(n), u, n: d }
          : { r: n, u, n: d };
  return { cell: step.cell, frame: turned };
}

function allCells(size) {
  const cells = [];
  for (let a = 0; a < size; a++) {
    for (let b = 0; b < size; b++) {
      for (const s of [-1, size]) {
        cells.push({ x: s, y: a, z: b }, { x: a, y: s, z: b }, { x: a, y: b, z: s });
      }
    }
  }
  return cells;
}

function freeCell(state, minHeadDistance = 0) {
  const taken = new Set();
  for (const c of state.snake) taken.add(key(c));
  for (const c of state.rocks) taken.add(key(c));
  if (state.food) taken.add(key(state.food));
  if (state.bonus) taken.add(key(state.bonus));
  const h = state.snake[0];
  const free = state.cells.filter(
    (c) => !taken.has(key(c)) && Math.abs(c.x - h.x) + Math.abs(c.y - h.y) + Math.abs(c.z - h.z) >= minHeadDistance
  );
  if (!free.length) return null;
  return free[Math.floor(state.rng() * free.length)];
}

export function createCubeGame({ size = 8, rng = Math.random } = {}) {
  const mid = Math.floor(size / 2);
  const state = {
    kind: 'cube',
    size,
    cells: allCells(size),
    // Peli alkaa kuution yläsivulta samassa asennossa kuin tasainen lauta.
    frame: { r: { x: 1, y: 0, z: 0 }, u: { x: 0, y: 0, z: -1 }, n: { x: 0, y: 1, z: 0 } },
    snake: [
      { x: mid, y: size, z: mid },
      { x: mid - 1, y: size, z: mid },
      { x: mid - 2, y: size, z: mid },
    ],
    dir: 'right',
    queue: [],
    rocks: [],
    portals: [],
    gates: [],
    food: null,
    bonus: null,
    score: 0,
    eaten: 0,
    level: 1,
    alive: true,
    jumps: START_JUMPS,
    jumpQueued: false,
    rng,
  };
  state.food = freeCell(state, 3);
  return state;
}

function blocked(state, c, ignoreTail, air = false) {
  if (!air) for (const r of state.rocks) if (same(r, c)) return 'rock';
  const n = state.snake.length - (ignoreTail ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const s = state.snake[i];
    if (same(s, c) && !!s.air === air) return 'self';
  }
  return null;
}

export function step(state) {
  const events = [];
  if (!state.alive) return events;
  if (state.queue.length) state.dir = state.queue.shift();
  const head = state.snake[0];
  const air = state.jumpQueued && state.jumps > 0;
  state.jumpQueued = false;
  const next = advance(state.size, head, state.frame, state.dir);
  const c = next.cell;

  const onFood = same(state.food, c);
  const onBonus = same(state.bonus, c);
  const grows = onFood || onBonus;

  const hit = blocked(state, c, !grows, air);
  if (hit) {
    state.alive = false;
    events.push({ type: 'die', reason: hit, x: head.x, y: head.y, z: head.z });
    return events;
  }

  if (air) {
    state.jumps--;
    events.push({ type: 'jump', x: head.x, y: head.y, z: head.z });
  } else if (head.air) {
    events.push({ type: 'land', ...c });
  }
  state.frame = next.frame;
  state.snake.unshift({ ...c, air });
  if (!grows) state.snake.pop();

  if (onBonus) {
    const points = 50 * state.level;
    state.score += points;
    state.bonus = null;
    state.jumps = Math.min(MAX_JUMPS, state.jumps + 1);
    events.push({ type: 'bonus', ...c, points });
  }

  if (onFood) {
    const points = 10 * state.level;
    state.score += points;
    state.eaten++;
    events.push({ type: 'eat', ...c, points, combo: (state.eaten - 1) % FOODS_PER_LEVEL });
    state.food = null;

    // Seikkailussa kenttä määrää seuraavan kohteen ja vaikeuden.
    if (state.adventure) return events;
    if (state.eaten % FOODS_PER_LEVEL === 0) {
      state.level++;
      state.jumps = Math.min(MAX_JUMPS, state.jumps + 1);
      // Kuutiossa ei ole seiniä, joten esteitä tulee tasoa kohden kolme.
      for (let i = 0; i < 3; i++) {
        const cell = freeCell(state, 5);
        if (cell) state.rocks.push(cell);
      }
      events.push({ type: 'level', level: state.level });
    }

    state.food = freeCell(state, 2) || freeCell(state);
    if (!state.food) {
      state.alive = false;
      events.push({ type: 'win' });
      return events;
    }

    if (!state.bonus && state.rng() < 0.3) {
      const cell = freeCell(state, 4);
      if (cell) {
        state.bonus = { ...cell, ttl: BONUS_TTL };
        events.push({ type: 'bonusSpawn', ...cell });
      }
    }
  } else if (state.bonus) {
    state.bonus.ttl--;
    if (state.bonus.ttl <= 0) {
      state.bonus = null;
      events.push({ type: 'bonusGone' });
    }
  }

  return events;
}

function reachable(state, start, limit) {
  const taken = new Set();
  for (let i = 0; i < state.snake.length - 1; i++) taken.add(key(state.snake[i]));
  for (const r of state.rocks) taken.add(key(r));
  const seen = new Set([key(start)]);
  const stack = [start];
  let count = 0;
  while (stack.length && count < limit) {
    const c = stack.pop();
    count++;
    const n = normalOf(c, state.size);
    for (const d of AXES) {
      if (d.x * n.x + d.y * n.y + d.z * n.z !== 0) continue;
      const next = neighbor(state.size, c, d).cell;
      const k = key(next);
      if (seen.has(k) || taken.has(k)) continue;
      seen.add(k);
      stack.push(next);
    }
  }
  return count;
}

// Valikon taustalla pelaava automaattiohjaus.
export function autoDir(state) {
  const head = state.snake[0];
  const target = state.bonus || state.food || head;
  const need = state.snake.length + 2;
  let best = state.dir;
  let bestScore = -Infinity;
  for (const name of NAMES) {
    if (name === OPPOSITE[state.dir]) continue;
    const c = advance(state.size, head, state.frame, name).cell;
    if (blocked(state, c, true)) continue;
    const room = reachable(state, c, need);
    const dist = Math.abs(target.x - c.x) + Math.abs(target.y - c.y) + Math.abs(target.z - c.z);
    const score = (room >= need ? 1000 : room) - dist + (name === state.dir ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = name;
    }
  }
  return best;
}
