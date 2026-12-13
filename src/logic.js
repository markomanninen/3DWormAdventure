// Pelin säännöt ilman grafiikkaa ja ääntä, jotta ne voi testata Nodessa.

export const DIRS = {
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
export const FOODS_PER_LEVEL = 5;
export const BONUS_TTL = 45;
export const START_JUMPS = 3;
export const MAX_JUMPS = 5;

export function stepInterval(level) {
  return Math.max(75, 175 - (level - 1) * 11);
}

function key(c) {
  return c.x + ',' + c.z;
}

function occupied(state) {
  const set = new Set();
  for (const c of state.snake) set.add(key(c));
  for (const c of state.rocks) set.add(key(c));
  if (state.food) set.add(key(state.food));
  if (state.bonus) set.add(key(state.bonus));
  for (const p of state.portals) set.add(key(p));
  return set;
}

function freeCell(state, rng, minHeadDistance = 0, margin = 0) {
  const taken = occupied(state);
  const head = state.snake[0];
  const cells = [];
  for (let x = margin; x < state.size - margin; x++) {
    for (let z = margin; z < state.size - margin; z++) {
      if (taken.has(x + ',' + z)) continue;
      if (Math.abs(x - head.x) + Math.abs(z - head.z) < minHeadDistance) continue;
      cells.push({ x, z });
    }
  }
  if (!cells.length) return null;
  return cells[Math.floor(rng() * cells.length)];
}

export function createGame({ size = 20, rng = Math.random } = {}) {
  const mid = Math.floor(size / 2);
  const state = {
    size,
    snake: [
      { x: mid, z: mid },
      { x: mid - 1, z: mid },
      { x: mid - 2, z: mid },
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
  state.food = freeCell(state, rng, 3);
  return state;
}

// Ottaa käännöksen jonoon. Palauttaa true, kun käännös hyväksyttiin.
export function queueDir(state, name) {
  if (!DIRS[name] || !state.alive) return false;
  const last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
  if (name === last || name === OPPOSITE[last]) return false;
  if (state.queue.length >= 2) return false;
  state.queue.push(name);
  return true;
}

// Varaa hypyn seuraavalle askeleelle. Palauttaa true, kun hyppy hyväksyttiin.
export function queueJump(state) {
  if (!state.alive || state.jumps <= 0 || state.jumpQueued || state.snake[0].air) return false;
  state.jumpQueued = true;
  return true;
}

// Ilmassa oleva pää ylittää esteet ja maassa olevan hännän. Maassa kulkeva pää
// mahtuu ilmassa kaartuvan hännän ali. Seinä pysäyttää aina.
function blocked(state, x, z, ignoreTail, air = false) {
  if (x < 0 || z < 0 || x >= state.size || z >= state.size) return 'wall';
  if (!air) for (const r of state.rocks) if (!r.cleared && r.x === x && r.z === z) return 'rock';
  const n = state.snake.length - (ignoreTail ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const c = state.snake[i];
    if (c.x === x && c.z === z && !!c.air === air) return 'self';
  }
  return null;
}

// Laskee ruudun, johon pää päätyy. Seinän aukko vie vastakkaiselle reunalle, ja
// portaali vie parinsa viereen samaan suuntaan. Hyppäävä pää ylittää portaalin.
function nextCell(state, head, d, air) {
  const n = state.size;
  let x = head.x + d.x;
  let z = head.z + d.z;
  let warp = null;
  if (x < 0 || x >= n) {
    if (state.gates.some((g) => g.axis === 'x' && g.index === z)) {
      warp = { kind: 'gate', ix: x, iz: z, ox: x < 0 ? n : -1, oz: z };
      x = (x + n) % n;
    }
  } else if (z < 0 || z >= n) {
    if (state.gates.some((g) => g.axis === 'z' && g.index === x)) {
      warp = { kind: 'gate', ix: x, iz: z, ox: x, oz: z < 0 ? n : -1 };
      z = (z + n) % n;
    }
  } else if (!air && state.portals.length === 2) {
    const i = state.portals.findIndex((p) => p.x === x && p.z === z);
    if (i >= 0) {
      const out = state.portals[1 - i];
      warp = { kind: 'pair', ix: x, iz: z, ox: out.x, oz: out.z };
      x = out.x + d.x;
      z = out.z + d.z;
    }
  }
  return { x, z, warp };
}

// Avaa seinään aukkoparin. Akseli x tarkoittaa aukkoja vasemmassa ja oikeassa seinässä.
function addGate(state, axis) {
  const index = 3 + Math.floor(state.rng() * (state.size - 6));
  state.gates.push({ axis, index });
}

// Sijoittaa portaaliparin uusiin paikkoihin. Pari pysyy paikallaan, jos mato on juuri kulkemassa sen läpi.
function placePortals(state) {
  if (state.snake.some((c) => c.warp && c.warp.kind === 'pair')) return false;
  const old = state.portals;
  state.portals = [];
  const a = freeCell(state, state.rng, 4, 2);
  if (a) {
    state.portals.push(a);
    for (let tries = 0; tries < 40; tries++) {
      const b = freeCell(state, state.rng, 4, 2);
      if (b && Math.abs(a.x - b.x) + Math.abs(a.z - b.z) >= Math.min(6, state.size / 2)) {
        state.portals.push(b);
        return true;
      }
    }
  }
  state.portals = old;
  return false;
}

// Siirtää matoa yhden ruudun ja palauttaa tapahtumat äänille ja tehosteille.
export function step(state) {
  const events = [];
  if (!state.alive) return events;
  if (state.queue.length) state.dir = state.queue.shift();
  const d = DIRS[state.dir];
  const head = state.snake[0];
  const air = state.jumpQueued && state.jumps > 0;
  state.jumpQueued = false;
  const next = nextCell(state, head, d, air);
  const nx = next.x;
  const nz = next.z;

  const onFood = state.food && state.food.x === nx && state.food.z === nz;
  const onBonus = state.bonus && state.bonus.x === nx && state.bonus.z === nz;
  const grows = onFood || onBonus;

  const hit = blocked(state, nx, nz, !grows, air);
  if (hit) {
    state.alive = false;
    events.push({ type: 'die', reason: hit, x: head.x, z: head.z });
    return events;
  }

  if (air) {
    state.jumps--;
    events.push({ type: 'jump', x: head.x, z: head.z });
  } else if (head.air) {
    events.push({ type: 'land', x: nx, z: nz });
  }
  state.snake.unshift({ x: nx, z: nz, air, warp: next.warp });
  if (!grows) state.snake.pop();
  if (next.warp) events.push({ type: 'portal', ...next.warp });

  if (onBonus) {
    const points = 50 * state.level;
    state.score += points;
    state.bonus = null;
    state.jumps = Math.min(MAX_JUMPS, state.jumps + 1);
    events.push({ type: 'bonus', x: nx, z: nz, points });
  }

  if (onFood) {
    const points = 10 * state.level;
    state.score += points;
    state.eaten++;
    events.push({ type: 'eat', x: nx, z: nz, points, combo: (state.eaten - 1) % FOODS_PER_LEVEL });
    state.food = null;

    // Seikkailussa kenttä määrää seuraavan kohteen ja vaikeuden.
    if (state.adventure) return events;
    if (state.eaten % FOODS_PER_LEVEL === 0) {
      state.level++;
      state.jumps = Math.min(MAX_JUMPS, state.jumps + 1);
      for (let i = 0; i < 2; i++) {
        const cell = freeCell(state, state.rng, 5, 1);
        if (cell) state.rocks.push(cell);
      }
      if (state.level === 2) addGate(state, 'x');
      if (state.level === 4) addGate(state, 'z');
      if (state.level === 2 || state.level === 4) events.push({ type: 'gate' });
      if (state.level >= 3 && placePortals(state)) events.push({ type: 'portals' });
      events.push({ type: 'level', level: state.level });
    }

    state.food = freeCell(state, state.rng, 2) || freeCell(state, state.rng);
    if (!state.food) {
      state.alive = false;
      events.push({ type: 'win' });
      return events;
    }

    if (!state.bonus && state.rng() < 0.3) {
      const cell = freeCell(state, state.rng, 4);
      if (cell) {
        state.bonus = { ...cell, ttl: BONUS_TTL };
        events.push({ type: 'bonusSpawn', x: cell.x, z: cell.z });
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

function reachable(state, sx, sz, limit) {
  const taken = new Set();
  for (let i = 0; i < state.snake.length - 1; i++) taken.add(key(state.snake[i]));
  for (const r of state.rocks) taken.add(key(r));
  const seen = new Set([sx + ',' + sz]);
  const stack = [[sx, sz]];
  let count = 0;
  while (stack.length && count < limit) {
    const [x, z] = stack.pop();
    count++;
    for (const d of Object.values(DIRS)) {
      const ax = x + d.x;
      const az = z + d.z;
      if (ax < 0 || az < 0 || ax >= state.size || az >= state.size) continue;
      const k = ax + ',' + az;
      if (seen.has(k) || taken.has(k)) continue;
      seen.add(k);
      stack.push([ax, az]);
    }
  }
  return count;
}

// Valikon taustalla pelaava automaattiohjaus. Se valitsee turvallisen suunnan,
// josta on tilaa jatkaa ja joka vie lähemmäs ruokaa.
export function autoDir(state) {
  const head = state.snake[0];
  const target = state.bonus || state.food || head;
  const need = state.snake.length + 2;
  let best = state.dir;
  let bestScore = -Infinity;
  for (const name of Object.keys(DIRS)) {
    if (name === OPPOSITE[state.dir]) continue;
    const d = DIRS[name];
    const { x, z } = nextCell(state, head, d, false);
    if (blocked(state, x, z, true)) continue;
    const room = reachable(state, x, z, need);
    const dist = Math.abs(target.x - x) + Math.abs(target.z - z);
    const score = (room >= need ? 1000 : room) - dist + (name === state.dir ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = name;
    }
  }
  return best;
}
