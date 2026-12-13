import { createGame, step } from './logic.js';

// Jokainen luku on yhtenäinen retki. Portti vie aina seuraavalle aukiolle.
export const forestStages = [
  {
    name: 'Mesilehto', color: '#91ef97', interval: 215, forest: true,
    goal: 'Herätä lehto kukkaan',
    rooms: ['bloom', 'grove', 'nectar', 'sprouts', 'bloom', 'grove'],
  },
  {
    name: 'Juuriportit', color: '#ffd17c', interval: 210, forest: true,
    goal: 'Etsi avaimet juurilabyrintistä',
    rooms: ['keys', 'thorns', 'keys', 'sprouts', 'keys'],
  },
  {
    name: 'Usvasuo', color: '#72ebef', interval: 205, forest: true,
    goal: 'Kuljeta lähdevettä suon poikki',
    rooms: ['spring', 'nectar', 'spring', 'sprouts', 'spring'],
  },
  {
    name: 'Lyhtymetsä', color: '#cca8ff', interval: 215, forest: true,
    goal: 'Palauta tulikärpäset lyhtyihin',
    rooms: ['lights', 'keys', 'lights', 'spring', 'lights'],
  },
  {
    name: 'Ikipuun sydän', color: '#ffac98', interval: 200, forest: true,
    goal: 'Kasvata ikipuu ja palaa kotiin',
    rooms: ['thorns', 'spring', 'lights', 'keys', 'nectar', 'heart'],
  },
];

export const missions = {
  bloom: { name: 'Kukkaniitty', count: 13, icon: 'flower',
    tip: 'Kosketa kaikkia vaaleita kukkia haluamassasi järjestyksessä.' },
  sprouts: { name: 'Kasvava metsä', count: 11, icon: 'seed',
    tip: 'Kosketa ruskeita siemeniä. Jokaisen paikalle kasvaa puu heti hännän ohitettua sen. Suunnittele paluureitti.' },
  grove: { name: 'Taimitarha', count: 4, icon: 'sapling',
    tip: 'Kasva punaisista marjoista. Anna jokaiselle taimelle kaksi häntäpalaa kulkemalla sen yli.' },
  nectar: { name: 'Pölytys', count: 5, icon: 'flower',
    tip: 'Nouda siitepölyä kultaisesta pesästä. Vie se yhteen kukkaan kerrallaan.' },
  keys: { name: 'Havusokkelo', count: 5, icon: 'lock',
    tip: 'Poimi kultaisia avaimia. Avaa niillä sinisiä lukkoja. Jokainen lukko raivaa tilaa lähimpiin juuriin.' },
  thorns: { name: 'Piikkipolku', count: 7, icon: 'thorn',
    tip: 'Hyppää punaisten piikkien yli ja laskeudu maahan. Marjoista saat uusia hyppyjä.' },
  spring: { name: 'Vesireitti', count: 6, icon: 'drop',
    tip: 'Nouda sininen pisara ja vie se keskellä olevaan altaaseen. Vesi haihtuu 36 askeleessa. Voit yrittää uudelleen.' },
  lights: { name: 'Yöpartio', count: 12, icon: 'firefly',
    tip: 'Kerää enintään kolme tulikärpästä kerralla ja vie ne keskilyhtyyn. Valo paljastaa lähellä olevat tulikärpäset.' },
  heart: { name: 'Viimeinen verso', count: 4, icon: 'sapling',
    tip: 'Luovuta jokaiselle taimelle kolme häntäpalaa. Kasva sitten vähintään kymmenen palan mittaiseksi ja mene portille.' },
};


// Myöhemmillä aukioilla tuttu tehtävä saa uuden säännön.
// Sama tieto ohjaa ohjetta, peliä, grafiikkaa ja automaattipelaajaa.
const routes = {
  '0/4': ['trail', 'Kukkapolku', 'Seuraa kultakehäistä kukkaa. Poiminta sytyttää seuraavan kukan kehän.'],
  '1/2': ['single', 'Yksi avain', 'Voit kantaa vain yhtä kultaista avainta. Avaa sininen lukko ennen seuraavan avaimen keräämistä.'],
  '1/4': ['trail', 'Juuriketju', 'Kerää avaimia matkan varrelta. Avaa lukot kultaisen kehän osoittamassa järjestyksessä.'],
  '2/2': ['relay', 'Vaeltava lähde', 'Vie yksi pisara kerrallaan siniseen altaaseen. Allas vaihtaa paikkaa jokaisen toimituksen jälkeen. Aikaa on 36 askelta.'],
  '2/4': ['trail', 'Sadepisarat', 'Vie kultakehäinen pisara keskialtaaseen 36 askeleessa. Toimitus sytyttää seuraavan kehän.'],
  '3/2': ['relay', 'Kiertävä lyhty', 'Vie yhdestä kolmeen tulikärpästä lyhtyyn. Lyhty vaihtaa paikkaa joka kerta.'],
  '3/4': ['trail', 'Tähtikuvio', 'Seuraa kultaisia kehiä tulikärpäseltä toiselle. Vie enintään kolme kerralla keskilyhtyyn.'],
  '4/1': ['relay', 'Metsän virta', 'Vie pisara 32 askeleessa siniselle altaalle. Allas siirtyy jokaisen toimituksen jälkeen.'],
  '4/2': ['relay', 'Lyhtyvaellus', 'Vie yhdestä kolmeen tulikärpästä kerralla lyhtyyn. Se siirtyy jokaisen toimituksen jälkeen.'],
  '4/3': ['single', 'Juuriholvi', 'Jokaisen avaimen jälkeen on avattava sininen lukko. Voit kantaa vain yhtä avainta.'],
  '4/4': ['trail', 'Viimeinen pölytys', 'Nouda pesästä siitepölyä ja vie se kultakehäiselle kukalle. Toista kunnes koko ketju kukkii.'],
};

export function briefingFor(chapter, room) {
  const mission = missions[forestStages[chapter].rooms[room]];
  const variant = routes[chapter + '/' + room];
  if (!variant) return mission;
  const [rule, name, tip] = variant;
  return { ...mission, rule, name, tip };
}

export function activeTarget(s) {
  return s.rule === 'trail' ? s.targets.find(p => !p.done) : null;
}

// Kaksi vaihtoehtoista paikkaa ovat aina vapaalla aloituskaistalla.
// Myös kauimmainen vesireitti pysyy alle 36 askeleen (23 + 4).
const center = { x: 10, z: 10 };
const stations = [center, {x: 14, z: 10}, {x: 6, z: 10}];
function deliver(s) {
  if (s.rule !== 'relay' || s.progress === s.target) return;
  s.station = (s.station + 1) % stations.length;
  s.center = stations[s.station];
}

export function randomStream(seed) {
  let n = seed >>> 0;
  const next = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let v = Math.imul(n ^ (n >>> 15), n | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
  next.copy = () => randomStream(n);
  return next;
}

export const cellId = p => p.z * 20 + p.x;
const point = id => ({ x: id % 20, z: Math.floor(id / 20) });

export const distance = (a,b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const pick = (rng,list) => list[Math.floor(rng() * list.length)];
const neighbors = Array.from({ length: 400 }, (_,id) =>
  [id-1,id+1,id-20,id+20].filter(n => n >= 0 && n < 400 && distance(point(n),point(id)) === 1));

// Tarkista ruudukko myös suljetuilla oikoteillä. Yksiruutuinen umpikuja
// olisi matopelissä ansa, vaikka sinne löytyisi reitti tavallisella haulla.
export function distances(blocked, origin = center) {
  const dist = new Int16Array(400).fill(-1);
  const queue = [cellId(origin)];
  dist[queue[0]] = 0;
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const n of neighbors[id]) {
      if (dist[n] !== -1 || blocked.has(n)) continue;
      dist[n] = dist[id] + 1;
      queue.push(n);
    }
  }
  return dist;
}

function safe(blocked) {
  const d = distances(blocked);
  return neighbors.every((adj,id) => blocked.has(id) ||
    (d[id] >= 0 && adj.filter(n => !blocked.has(n)).length >= 2));
}

const meadow = Array.from({length: 400}, (_,i) => i).filter(i => {
  const { x,z } = point(i);
  return x >= 2 && x <= 17 && z >= 2 && z <= 17 && !(z >= 9 && z <= 11 && x >= 5 && x <= 16);
});

function generateMap(rng, task, chapter, room) {
  const blocked = new Set();
  const maze = task === 'keys';
  const marsh = chapter === 2 || task === 'spring';
  const desired = (maze ? 72 : marsh ? 53 : 27) + room * 3;
  // Pisimmät juuret kasvavat eri suuntiin, suolla esiintyy lampia.
  for (let i = 0; i < 130 && blocked.size < desired; i++) {
    const base = pick(rng, meadow);
    const stride = rng() < 0.5 ? 20 : 1;
    const length = 1 + Math.floor(rng() * (maze ? 8 : 4));
    const patch = [];
    for (let k = 0; k < length; k++) {
      patch.push(base + stride*k);
      if (marsh && rng() < 0.75) patch.push(base + stride*k + (stride === 20 ? 1 : 20));
    }
    if (patch.some(n => !meadow.includes(n))) continue;
    const trial = new Set([...blocked,...patch]);
    if (safe(trial)) for (const n of patch) blocked.add(n);
  }
  const rocks = [...blocked].map(n => ({...point(n), terrain: marsh ? 'water' : 'stump'}));
  const dist = distances(blocked);
  const used = [center];
  const free = new Set(meadow.filter(n => !blocked.has(n)));
  function place(min, test = () => true) {
    for (let gap = min; gap >= 1; gap--) {
      const pool = [...free].filter(n => {
        const c = point(n);
        return used.every(u => distance(u,c) >= gap);
      });
      while (pool.length) {
        const at = Math.floor(rng()*pool.length);
        const n = pool[at];
        pool[at] = pool.at(-1);
        pool.pop();
        if (!test(point(n),n)) continue;
        free.delete(n);
        used.push(point(n));
        return point(n);
      }
    }
    throw new Error('Kentässä ei ole tilaa kohteelle');
  }
  const exit = place(9, (_,n) => dist[n] >= 10);
  const treasure = place(9);
  const targets = [];
  const taskInfo = missions[task];
  for (let i = 0; i < taskInfo.count; i++) {
    if (task === 'thorns' || task === 'sprouts') {
      // Sekä ponnistus että laskeutuminen on mahdollinen ainakin yhdellä akselilla.
      const thorn = place(6, (_,n) => [1,20].some(a =>
        !blocked.has(n-a) && !blocked.has(n+a)) && safe(new Set([...blocked,n])));
      blocked.add(cellId(thorn));
      if (task === 'thorns') rocks.push({ ...thorn, terrain: 'thorn' });
      targets.push(thorn);
    } else {
      targets.push(place(7, (_,n) => {
        if (task === 'spring') return dist[n] >= 9 && dist[n] <= 23;
        if (task === 'nectar') return dist[n] >= 10;
        return true;
      }));
    }
  }
  const keys = task === 'keys' ? targets.map(() => place(6)) : [];
  const berries = Array.from({length: 5}, () => place(4));
  return { rocks, targets, keys, berries, treasure, exit };
}

export function createForest(chapter, seed, room = 0) {
  const field = forestStages[chapter];
  const task = field?.rooms[room];
  if (!task) throw new RangeError('Tuntematon metsäaukio');
  const roomSeed = (seed ^ Math.imul(chapter + 1, 0x9e3779b1) ^ Math.imul(room + 1, 0x7f4a7c15)) >>> 0;
  const rng = randomStream(roomSeed);
  const state = createGame({rng});
  const map = generateMap(rng, task, chapter, room);
  // Ensimmäisissä kentissä voi harjoitella vapaasti. Loppumatkalla hypyt ja
  // hidastukset kuluttavat aukion yhteisiä varoja.
  const berryLimit = chapter < 3 ? Infinity : task === 'heart' ? 23 : task === 'thorns' ? 12 : 10;
  return Object.assign(state, map, {
    berryReserve: berryLimit - map.berries.length,
    waterLimit: chapter === 4 ? 32 : 36,
    level: chapter + 1, adventure: true, forest: true, seed, roomSeed, room, task,
    food: null, target: map.targets.length, progress: 0, cargo: 0, steps: 0,
    rule: briefingFor(chapter,room).rule, station: 0, springTime: 0, center, jumps: 2, focus: 0, treasureFound: false, complete: false,
    snake: [10,9,8,7,6].map(x => ({x,z:10})),
  });
}

export function exitOpen(s) {
  return s.progress === s.target && (s.task !== 'heart' || s.snake.length >= 10);
}

export function forestGoal(s) {
  if (exitOpen(s)) return 'Kulje vihreän kaaren läpi';
  if (s.progress === s.target) return 'Kasva porttia varten · pituus ' + s.snake.length + '/10';
  if (s.rule === 'trail' && !(s.task === 'lights' && s.cargo === 3) && !(s.task === 'spring' && s.cargo)) {
    if (s.task === 'keys' && !s.cargo) return 'Etsi avain kultakehäiseen lukkoon';
    if (s.task === 'nectar' && !s.cargo) return 'Nouda siitepölyä pesästä';
    if (activeTarget(s)) return 'Seuraa kultaista kehää';
  }
  switch (s.task) {
    case 'sprouts': return 'Kerää siemenet · taaksesi kasvaa puita';
    case 'bloom': return 'Kosketa vaaleita kukkia';
    case 'grove':
    case 'heart': {
      const cost = s.task === 'heart' ? 3 : 2;
      return s.jumps >= cost ? 'Kasvata taimi · hinta ' + cost + ' häntäpalaa' : 'Syö marjoja · taimeen tarvitaan ' + cost + ' häntäpalaa';
    }
    case 'nectar': return s.cargo ? 'Vie siitepöly kukkaan' : 'Nouda siitepölyä kultaisesta pesästä';
    case 'keys': return s.cargo ? 'Avaa lukko · avaimia ' + s.cargo : 'Etsi kultainen avain';
    case 'thorns': return s.jumps ? 'Hyppää punaisten piikkien yli' : 'Syö marja saadaksesi hypyn';
    case 'spring': return s.cargo ? 'Vie vesi altaaseen · ' + s.springTime + ' askelta' : 'Nouda sininen pisara';
    case 'lights': return s.cargo ? 'Lyhtyyn vietävänä ' + s.cargo + '/3' : 'Etsi tulikärpäsiä valokeilasta';
  }
}

function replenish(s, berry) {
  const taken = new Set([...s.snake,...s.rocks,...s.targets,...s.keys,...s.berries,s.exit,s.treasure,s.center].map(cellId));
  const pool = meadow.filter(n => !taken.has(n) && distance(point(n),s.snake[0]) >= 5);
  Object.assign(berry, point(pick(s.rng,pool)));
}

function spend(s, count) {
  s.snake.length -= count;
  s.jumps = s.snake.length - 3;
}

// Hidastus muuttaa ruutujen kestoa, ei tehtävien askelmääriä.
export function canSlowDown(state) {
  return state.alive && !state.complete && !state.focus && state.jumps - Number(state.jumpQueued) >= 2;
}

export function slowDown(state) {
  if (!state.forest || !canSlowDown(state)) return false;
  spend(state,2);
  state.focus = 12;
  return true;
}

export function moveInterval(state) {
  return forestStages[state.level-1].interval * (state.focus ? 2 : 1);
}

export function stepForest(s) {
  if (!s.alive || s.complete) return [];
  const old = s.snake[0];
  const beforeMove = s.snake.at(s.jumpQueued ? -2 : -1);
  const actions = step(s);
  if (!s.alive) return actions;
  s.steps++;
  if (s.focus) s.focus--;
  const head = s.snake[0];
  const at = p => head.x === p.x && head.z === p.z;
  const emit = (type, points) => {
    s.score += points;
    actions.push({ type, ...head, points });
  };
  if (head.air) spend(s,1);
  const berry = s.berries.find(at);
  if (berry) {
    if (s.snake.length < 16) {
      s.snake.push(beforeMove);
      s.jumps++;
    }
    if (s.berryReserve > 0) {
      s.berryReserve--;
      replenish(s, berry);
    } else {
      s.berries.splice(s.berries.indexOf(berry), 1);
    }
    s.eaten++;
    emit('eat',s.eaten <= 10 ? 10 : 0);
  }
  const before = s.progress;
  const active = activeTarget(s);
  const target = s.targets.find(p => !p.done && (!active || p === active) && at(p));
  if (at(s.treasure) && !s.treasureFound && !s.treasureSpent) {
    s.treasureFound = true;
    emit('treasure',250);
  }
  if (s.task === 'thorns' && old.air && !head.air) {
    const thorn = s.rocks.find(p => p.terrain === 'thorn' && !p.cleared && cellId(p) === cellId(old));
    if (thorn) {
      thorn.cleared = true;
      s.targets.find(p => cellId(p) === cellId(old)).done = true;
      s.progress++;
    }
  }
  if (s.task === 'keys' && !(s.rule === 'single' && s.cargo)) {
    const key = s.keys.find(p => !p.done && at(p));
    if (key) {
      key.done = true;
      s.cargo++;
      emit('pickup',20);
    }
  }
  if (s.task === 'spring' && s.cargo) {
    s.springTime--;
    if (!s.springTime && !at(s.center)) {
      s.cargo = 0;
      actions.push({type:'evaporate'});
    }
  }
  if (target) {
    let count = false;
    switch (s.task) {
      case 'sprouts':
        target.growing = true;
        count = true;
        break;
      case 'bloom': count = true; break;
      case 'grove':
      case 'heart': {
        const cost = s.task === 'heart' ? 3 : 2;
        if (s.jumps >= cost) {
          spend(s,cost);
          count = true;
        }
        break;
      }
      case 'keys':
        if (s.cargo) {
          const nearby = s.rocks.filter(r => !r.cleared)
            .sort((a,b) => distance(a,target) - distance(b,target)).slice(0,4);
          for (const root of nearby) root.cleared = true;
          s.cargo--;
          count = true;
        }
        break;
      case 'nectar':
        if (s.cargo) { s.cargo--; count = true; }
        break;
      case 'spring':
        if (!s.cargo) {
          s.cargo = s.targets.indexOf(target) + 1;
          s.springTime = s.waterLimit;
          emit('pickup',target.sampled ? 0 : 10);
          target.sampled = true;
        }
        break;
      case 'lights':
        if (s.cargo < 3) { s.cargo++; target.done = true; emit('pickup',10); }
        break;
    }
    if (count) { target.done = true; s.progress++; }
  }
  if (at(s.center)) {
    if (s.task === 'nectar' && !s.cargo && s.progress < s.target) {
      s.cargo = 1;
      emit('pickup',10);
    } else if (s.task === 'spring' && s.cargo) {
      s.targets[s.cargo-1].done = true;
      s.cargo = s.springTime = 0;
      s.progress++;
      deliver(s);
    } else if (s.task === 'lights' && s.cargo) {
      s.progress += s.cargo;
      s.cargo = 0;
      deliver(s);
    }
  }
  if (s.task === 'sprouts') {
    for (const seed of s.targets) {
      if (!seed.growing || s.snake.some(c => cellId(c) === cellId(seed))) continue;
      seed.growing = false;
      s.rocks.push({x: seed.x, z: seed.z, terrain: 'pine'});
      actions.push({type: 'grow', x: seed.x, z: seed.z});
    }
  }
  if (s.progress > before) emit('checkpoint',50 * (s.progress - before));
  if (exitOpen(s) && at(s.exit)) {
    s.complete = true;
    actions.push({type:'complete'});
  }
  return actions;
}

// Historia on yrityskohtainen. Kentän muuttuvat taulukot ja marjojen
// satunnaisgeneraattori palautuvat yhdessä, vanhat ohjauskomennot eivät.
export function createHistory(interval) {
  const recent = [];
  let elapsed = 0;
  return {
    remember(state) {
      if (!state.forest || state.treasureSpent || !state.alive || state.complete) return;
      const frame = { ...state, rng: state.rng.copy(), queue: [], jumpQueued: false };
      for (const key of ['snake','targets','rocks','berries','keys']) {
        frame[key] = state[key].map(item => ({ ...item }));
      }
      recent.push(frame);
      elapsed += state.focus ? 2*interval : interval;
      while (elapsed > 3000 && recent.length > 1) {
        elapsed -= recent.shift().focus ? 2*interval : interval;
      }
    },
    restore(state) {
      if (!state.treasureFound || state.alive || !recent.length || recent[0].roomSeed !== state.roomSeed) return null;
      const saved = recent[0];
      recent.length = 0;
      elapsed = 0;
      if (saved.treasureFound) saved.score -= 250;
      saved.treasureFound = false;
      saved.treasureSpent = true;
      return saved;
    },
  };
}
