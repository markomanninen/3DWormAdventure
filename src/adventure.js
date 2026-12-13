import * as flat from './logic.js';
import * as cube from './cube.js';

const cells = pairs => pairs.map(([x, z]) => ({ x, z }));
export const stages = [
  {
    name: 'Valopuutarha', goal: 'Kerää viisi palloa', interval: 195, color: '#40facc',
    food: cells([[15,10],[15,5],[5,5],[5,15],[15,15]]),
  },
  {
    name: 'Kristallilaakso', goal: 'Kerää kuusi palloa ja väistä kristallit', interval: 180, color: '#b997ff',
    food: cells([[16,10],[16,3],[3,3],[3,16],[16,16],[10,10]]),
    rocks: cells([6,13].flatMap(x => [5,6,7,8,12,13,14].map(z => [x,z]))),
  },
  {
    name: 'Kaksi väylää', goal: 'Kulje pinkin ja keltaisen seinäaukon läpi', interval: 185, color: '#61caff',
    task: 'gates', gates: [{ axis: 'x', index: 10 }, { axis: 'z', index: 5 }],
    rocks: cells([[8,6],[9,6],[10,6],[11,6],[8,14],[9,14],[10,14],[11,14]]),
  },
  {
    name: 'Loikkarata', goal: 'Hyppää kolmen kristallin yli ja laskeudu', interval: 200, color: '#ffac67',
    task: 'jump', rocks: cells([[15,10],[15,5],[6,5]]),
  },
  {
    name: 'Kaksoisportti', goal: 'Mene sisään kummastakin portaalista', interval: 175, color: '#ff80ba',
    task: 'portals', portals: cells([[15,10],[5,5]]),
    rocks: cells([[9,4],[9,5],[9,6],[9,7],[9,8],[9,12],[9,13],[9,14],[9,15]]),
  },
  {
    name: 'Kuusi taivasta', goal: 'Kerää pallo kuution jokaiselta sivulta', interval: 205, color: '#74e7ff',
    cube: true, food: [[6,8,4],[8,4,4],[4,-1,4],[-1,4,4],[4,4,-1],[4,4,8]].map(([x,y,z]) => ({ x,y,z })),
  },
];

export function createStage(index) {
  const stage = stages[index];
  const state = stage.cube ? cube.createCubeGame() : flat.createGame();
  state.level = index + 1;
  state.adventure = true;
  state.food = stage.food?.[0] ?? null;
  state.rocks = (stage.rocks ?? []).map(r => ({ ...r }));
  state.portals = stage.portals ?? [];
  state.gates = stage.gates ?? [];
  state.visited = new Set();
  state.progress = 0;
  state.target = stage.food?.length ?? (stage.task === 'jump' ? state.rocks.length : 2);
  if (stage.task === 'jump') state.jumps = Infinity;
  return state;
}

export function objective(state) {
  const stage = stages[state.level - 1];
  if (state.progress === 1) {
    if (stage.task === 'gates') return state.visited.has('x') ? 'Kulje keltaisesta aukosta' : 'Kulje pinkistä aukosta';
    if (stage.task === 'portals') return state.visited.has(0) ? 'Mene siniseen portaaliin' : 'Mene oranssiin portaaliin';
  }
  return stage.goal;
}

export function stepStage(state) {
  if (!state.alive || state.complete) return [];
  const stage = stages[state.level - 1];
  const previous = state.snake[0];
  const events = (stage.cube ? cube : flat).step(state);
  if (!state.alive) return events;
  const before = state.visited.size;
  for (const e of events) {
    if (e.type === 'portal' && stage.task === 'gates') {
      state.visited.add(e.ix < 0 || e.ix >= state.size ? 'x' : 'z');
    }
    if (e.type === 'portal' && stage.task === 'portals') {
      state.visited.add(state.portals.findIndex(p => p.x === e.ix && p.z === e.iz));
    }
    if (e.type === 'land' && stage.task === 'jump') {
      const index = state.rocks.findIndex(r => r.x === previous.x && r.z === previous.z);
      if (index >= 0) {
        state.rocks[index].cleared = true;
        state.visited.add(index);
      }
    }
  }
  if (state.visited.size > before) {
    state.score += 50;
    events.push({ type: 'checkpoint', ...state.snake[0] });
  }
  state.progress = stage.food ? state.eaten : state.visited.size;
  state.food = stage.food?.[state.eaten] ?? null;
  if (state.progress === state.target) {
    state.complete = true;
    events.push({ type: 'complete' });
  }
  return events;
}
