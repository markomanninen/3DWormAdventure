import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, queueDir, queueJump, step, autoDir, stepInterval } from '../src/logic.js';

function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('mato liikkuu oikealle ja pysyy saman pituisena', () => {
  const g = createGame({ size: 20, rng: seeded() });
  g.food = { x: 0, z: 0 };
  const headX = g.snake[0].x;
  step(g);
  assert.equal(g.snake[0].x, headX + 1);
  assert.equal(g.snake.length, 3);
});

test('käännös suoraan taaksepäin hylätään', () => {
  const g = createGame({ rng: seeded() });
  assert.equal(queueDir(g, 'left'), false);
  assert.equal(queueDir(g, 'up'), true);
  assert.equal(queueDir(g, 'down'), false);
});

test('ruoka kasvattaa matoa ja antaa pisteet', () => {
  const g = createGame({ rng: seeded() });
  g.food = { x: g.snake[0].x + 1, z: g.snake[0].z };
  const ev = step(g);
  assert.equal(g.snake.length, 4);
  assert.equal(g.score, 10);
  assert.ok(ev.some((e) => e.type === 'eat'));
  assert.ok(g.food);
});

test('viides ruoka nostaa tason ja tuo esteitä', () => {
  const g = createGame({ rng: seeded(7) });
  g.eaten = 4;
  g.food = { x: g.snake[0].x + 1, z: g.snake[0].z };
  const ev = step(g);
  assert.equal(g.level, 2);
  assert.equal(g.rocks.length, 2);
  assert.ok(ev.some((e) => e.type === 'level'));
  assert.ok(stepInterval(2) < stepInterval(1));
});

test('seinä lopettaa pelin', () => {
  const g = createGame({ size: 8, rng: seeded() });
  g.food = { x: 0, z: 0 };
  let died = false;
  for (let i = 0; i < 10 && !died; i++) died = step(g).some((e) => e.type === 'die');
  assert.equal(died, true);
  assert.equal(g.alive, false);
});

test('bonus katoaa ajan loputtua', () => {
  const g = createGame({ rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.bonus = { x: 0, z: 5, ttl: 1 };
  const ev = step(g);
  assert.equal(g.bonus, null);
  assert.ok(ev.some((e) => e.type === 'bonusGone'));
});

test('automaattiohjaus kerää ruokaa kuolematta heti', () => {
  const g = createGame({ rng: seeded(3) });
  let steps = 0;
  while (g.alive && steps < 600) {
    queueDir(g, autoDir(g));
    step(g);
    steps++;
  }
  assert.ok(g.eaten >= 5, 'söi ' + g.eaten);
});

test('hyppy ylittää esteen ja kuluttaa yhden hypyn', () => {
  const g = createGame({ rng: seeded() });
  g.food = { x: 0, z: 0 };
  const h = g.snake[0];
  g.rocks.push({ x: h.x + 1, z: h.z });
  assert.equal(queueJump(g), true);
  const up = step(g);
  assert.ok(up.some((e) => e.type === 'jump'));
  assert.equal(g.alive, true);
  assert.equal(g.jumps, 2);
  assert.equal(queueJump(g), false, 'ilmassa ei voi hypätä uudelleen');
  const down = step(g);
  assert.ok(down.some((e) => e.type === 'land'));
  assert.equal(g.alive, true);
});

test('hyppy ylittää oman hännän ja pää mahtuu kaaren ali', () => {
  const g = createGame({ rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.snake = [
    { x: 5, z: 5 },
    { x: 5, z: 6 },
    { x: 6, z: 6 },
    { x: 6, z: 5 },
    { x: 6, z: 4 },
    { x: 6, z: 3 },
  ];
  g.dir = 'right';
  queueJump(g);
  step(g);
  assert.equal(g.alive, true);
  assert.equal(g.snake[0].air, true);
  step(g);
  assert.equal(g.alive, true);
  assert.deepEqual({ x: g.snake[0].x, z: g.snake[0].z }, { x: 7, z: 5 });
});

test('hyppy ei vie seinän yli eikä onnistu ilman hyppyjä', () => {
  const g = createGame({ size: 8, rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.snake = [{ x: 7, z: 4 }, { x: 6, z: 4 }, { x: 5, z: 4 }];
  queueJump(g);
  assert.ok(step(g).some((e) => e.type === 'die'));
  const g2 = createGame({ rng: seeded() });
  g2.jumps = 0;
  assert.equal(queueJump(g2), false);
});

test('seinän aukko vie vastakkaiselle reunalle', () => {
  const g = createGame({ size: 10, rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.gates.push({ axis: 'x', index: 4 });
  g.snake = [{ x: 9, z: 4 }, { x: 8, z: 4 }, { x: 7, z: 4 }];
  const ev = step(g);
  assert.equal(g.alive, true);
  assert.deepEqual({ x: g.snake[0].x, z: g.snake[0].z }, { x: 0, z: 4 });
  assert.ok(ev.some((e) => e.type === 'portal' && e.kind === 'gate'));
  g.snake = [{ x: 9, z: 5 }, { x: 8, z: 5 }, { x: 7, z: 5 }];
  assert.ok(step(g).some((e) => e.type === 'die'), 'aukon vieressä seinä pitää');
});

test('portaali vie parin viereen samaan suuntaan ja häntä seuraa', () => {
  const g = createGame({ size: 12, rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.portals = [{ x: 4, z: 3 }, { x: 8, z: 8 }];
  g.snake = [{ x: 3, z: 3 }, { x: 2, z: 3 }, { x: 1, z: 3 }];
  const ev = step(g);
  assert.deepEqual({ x: g.snake[0].x, z: g.snake[0].z }, { x: 9, z: 8 });
  assert.ok(ev.some((e) => e.type === 'portal' && e.kind === 'pair'));
  step(g);
  step(g);
  assert.deepEqual(g.snake.map((c) => c.x + ',' + c.z), ['11,8', '10,8', '9,8']);
});

test('tukittu ulostulo pysäyttää madon ja hyppy ylittää portaalin', () => {
  const g = createGame({ size: 12, rng: seeded() });
  g.food = { x: 0, z: 0 };
  g.portals = [{ x: 4, z: 3 }, { x: 8, z: 8 }];
  g.rocks.push({ x: 9, z: 8 });
  g.snake = [{ x: 3, z: 3 }, { x: 2, z: 3 }, { x: 1, z: 3 }];
  assert.ok(step(g).some((e) => e.type === 'die'));

  const j = createGame({ size: 12, rng: seeded() });
  j.food = { x: 0, z: 0 };
  j.portals = [{ x: 4, z: 3 }, { x: 8, z: 8 }];
  j.snake = [{ x: 3, z: 3 }, { x: 2, z: 3 }, { x: 1, z: 3 }];
  queueJump(j);
  step(j);
  assert.deepEqual({ x: j.snake[0].x, z: j.snake[0].z }, { x: 4, z: 3 });
});

test('tasot tuovat aukot ja portaalit', () => {
  const g = createGame({ rng: seeded(5) });
  for (const [eaten, check] of [[4, () => g.gates.length === 1], [9, () => g.portals.length === 2], [14, () => g.gates.length === 2]]) {
    g.eaten = eaten;
    g.food = { x: g.snake[0].x + 1, z: g.snake[0].z };
    g.dir = 'right';
    g.queue = [];
    if (g.food.x >= g.size) break;
    step(g);
    assert.ok(g.alive && check(), 'syötyjä ' + eaten);
  }
});
