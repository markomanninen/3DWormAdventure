import { forestStages } from './forest.js';

const key = '3dworm-adventure.forest.v1';
const natural = value => Number.isSafeInteger(value) && value >= 0;
const fresh = () => ({ room: 0, score: 0, acorns: 0 });
const newSeed = () => Math.floor(Math.random() * 0x100000000);

export function loadJourney(storage) {
  const base = {
    seed: newSeed(), current: 0, completed: 0,
    checkpoints: forestStages.map(fresh),
    records: forestStages.map(() => ({ best: 0, acorns: 0 })),
  };
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (!saved || !natural(saved.seed) || saved.seed > 0xffffffff ||
        !natural(saved.completed) || saved.completed > forestStages.length ||
        !natural(saved.current) || saved.current > saved.completed || saved.current >= forestStages.length) return base;
    for (const [i, field] of forestStages.entries()) {
      const c = saved.checkpoints[i], r = saved.records[i];
      if (!natural(c.room) || c.room >= field.rooms.length || !natural(c.score) ||
          !natural(c.acorns) || c.acorns > c.room || !natural(r.best) ||
          !natural(r.acorns) || r.acorns > field.rooms.length) return base;
    }
    return saved;
  } catch {
    return base;
  }
}

export function saveJourney(storage, journey) {
  try {
    storage.setItem(key, JSON.stringify(journey));
    return true;
  } catch {
    return false;
  }
}

// Kuolema ei muuta tarkistuspistettä. Saman aukion palkinto kirjataan vain kerran.
export function finishRoom(journey, state) {
  const i = state.level - 1;
  const checkpoint = journey.checkpoints[i];
  if (!state.complete || state.recorded || checkpoint.room !== state.room ||
      journey.seed !== state.seed || i > journey.completed) throw new Error('Väärä tarkistuspiste');
  state.recorded = true;
  const room = checkpoint.room + 1;
  const score = checkpoint.score + state.score;
  const acorns = checkpoint.acorns + Number(state.treasureFound);
  const last = room === forestStages[i].rooms.length;
  if (last) {
    journey.completed = Math.max(i + 1, journey.completed);
    const record = journey.records[i];
    record.best = Math.max(record.best, score);
    record.acorns = Math.max(record.acorns, acorns);
    journey.checkpoints[i] = fresh();
    journey.current = (i + 1) % forestStages.length;
  } else {
    journey.checkpoints[i] = { room, score, acorns };
    journey.current = i;
  }
  return { last, score, acorns };
}

export function reshuffle(journey) {
  journey.seed = (journey.seed + 0x9e3779b9) >>> 0;
  journey.checkpoints = forestStages.map(fresh);
  journey.current = 0;
}
