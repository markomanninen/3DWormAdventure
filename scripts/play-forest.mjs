// Ajaa generaattorin karttoja samoilla käännöksillä ja hypyillä kuin pelaaja.
import { activeTarget, createForest, forestStages, stepForest, cellId, exitOpen } from '../src/forest.js';
import { DIRS, queueDir, queueJump } from '../src/logic.js';
import { pathToFileURL } from 'node:url';

const directions = Object.keys(DIRS);
const delta = directions.map(d => DIRS[d].x + 20*DIRS[d].z);
const neighbor = Array.from({length:400}, (_,i) => delta.map(d => {
  const j = i+d;
  return j < 0 || j >= 400 || Math.abs(j%20-i%20) > 1 ? -1 : j;
}));

function goals(s) {
  if (exitOpen(s)) return [s.exit];
  const active = activeTarget(s);
  const pending = active ? [active] : s.targets.filter(p => !p.done);
  switch (s.task) {
    case 'grove': return s.jumps >= 2 ? pending : s.berries;
    case 'heart': return s.jumps >= 3 && pending.length ? pending : s.berries;
    case 'nectar': return s.cargo ? pending : [s.center];
    case 'keys': return s.cargo ? pending : s.keys.filter(k => !k.done);
    case 'thorns': return s.jumps ? pending : s.berries;
    case 'spring': return s.cargo ? [s.center] : pending;
    case 'lights': return s.cargo === 3 || !pending.length ? [s.center] : pending;
    default: return pending;
  }
}

// Laske reitti uudelleen liikkeen jälkeen. Hännän ruudut vapautuvat jonossa.
export function plan(s, bias = 0, targetOrder = null) {
  const available = goals(s);
  const selected = targetOrder?.find(target => available.includes(target));
  const wanted = new Set((selected ? [selected] : available).map(cellId));
  const blocked = new Set(s.rocks.filter(r => !r.cleared).map(cellId));
  const release = new Int16Array(400);
  s.snake.forEach((p,i) => { if (!p.air) release[cellId(p)] = s.snake.length-i; });
  const start = cellId(s.snake[0]);
  const queue = [{cell:start, depth:0, first:-1}];
  const seen = new Set([start]);
  let escape;
  for (let i=0; i<queue.length; i++) {
    const {cell,depth,first} = queue[i];
    for (let j=0; j<4; j++) {
      const k = (j+bias)%4;
      const next = neighbor[cell][k];
      if (next < 0 || seen.has(next)) continue;
      if (!depth && directions[k^1] === s.dir) continue;
      const jump = blocked.has(next) && wanted.has(next) && s.task === 'thorns';
      const action = {dir:directions[k], jump:jump && !depth};
      if (!depth && !s.snake[0].air && s.jumps && !escape) escape = {dir:directions[k], jump:true};
      if (blocked.has(next) && !jump) continue;
      if (release[next] > depth + 1 && !jump) continue;
      const head = depth ? first : action;
      if (wanted.has(next) && (!jump || depth || !s.snake[0].air)) return head;
      if (jump) continue;
      if (!depth) escape = action;
      seen.add(next);
      queue.push({cell:next, depth:depth+1, first:head});
    }
  }
  return escape;
}

export function solve(level, seed, room) {
  for (let attempt=0; attempt<32; attempt++) {
    const state = createForest(level,seed,room);
    const route = [];
    // Vesipisaran lähestymissuunta riippuu edellisestä toimituksesta.
    // Vaihda keräysjärjestystä, jos lähimmän kohteen valinta jää silmukkaan.
    const targetOrder = state.task === 'spring' && !state.rule && attempt >= 12
      ? state.targets.slice(attempt % state.targets.length).concat(state.targets.slice(0, attempt % state.targets.length))
      : null;
    while (!state.complete && state.alive && route.length<550) {
      const turnOrder = attempt < 4 ? attempt : (attempt + Math.floor(route.length / (attempt - 3))) % 4;
      let action = plan(state, turnOrder, targetOrder);
      // Kokeile turvallista kiertotietä, jos ahne reititys jää silmukkaan.
      if (attempt >= 12 && route.length % (attempt - 7) === 0) {
        const dirs = directions.filter(dir => dir !== state.dir && dir !== directions[directions.indexOf(state.dir) ^ 1]);
        const dir = dirs[(seed + attempt + Math.floor(route.length / (attempt - 7))) % dirs.length];
        const d = DIRS[dir];
        const {x,z} = state.snake[0];
        const next = {x:x+d.x,z:z+d.z};
        if (next.x >= 0 && next.x < 20 && next.z >= 0 && next.z < 20 &&
            !state.snake.some(p => cellId(p) === cellId(next)) &&
            !state.rocks.some(p => !p.cleared && cellId(p) === cellId(next))) {
          action = {dir,jump:false};
        }
      }
      if (!action) break;
      route.push(action);
      if (action.dir !== state.dir && !queueDir(state,action.dir)) throw Error('Virheellinen käännös');
      if (action.jump && !queueJump(state)) throw Error('Virheellinen hyppy');
      stepForest(state);
      if (state.jumps !== state.snake.length-3) throw Error('Virheellinen hyppymäärä');
    }
    if (state.complete) return route;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = Number(process.argv[2] ?? 10);
  let failed=0, passed=0;
  for (const [level, field] of forestStages.entries()) {
    const durations = [];
    for (let seed=0;seed<count;seed++) {
      let steps=0;
      for(let room=0;room<field.rooms.length;room++) {
        const path = solve(level,seed,room);
        if (!path) {
          failed++;
          if (failed<=10) console.log({level, room, seed, task:field.rooms[room]});
        } else {
          passed++;
          steps+=path.length;
        }
      }
      durations.push(steps * field.interval / 1000);
    }
    durations.sort((a,b)=>a-b);
    console.log(field.name,'sekuntia',durations[0],durations[Math.floor(count/2)],durations.at(-1));
  }
  console.log({passed, failed});
  if (failed) process.exitCode = 1;
}
