import test from 'node:test';
import assert from 'node:assert/strict';
import { createCubeGame, queueDir, queueJump, step, autoDir, normalOf } from '../src/cube.js';

function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const pos = (c) => c.x + ',' + c.y + ',' + c.z;

function quiet(size = 6) {
  const g = createCubeGame({ size, rng: seeded() });
  g.food = { x: 0, y: -1, z: 0 };
  return g;
}

test('kuutiossa on kuusi sivua täynnä ruutuja', () => {
  const g = createCubeGame({ size: 8, rng: seeded() });
  assert.equal(g.cells.length, 6 * 64);
  assert.equal(new Set(g.cells.map(pos)).size, 6 * 64);
});

test('mato ylittää reunan viereiselle sivulle ja kehys kääntyy', () => {
  const g = quiet(6);
  // Pää on yläsivulla kohdassa x=3 ja kulkee oikealle. Reuna on kolmen askeleen päässä.
  step(g);
  step(g);
  assert.equal(pos(g.snake[0]), '5,6,3');
  step(g);
  assert.equal(pos(g.snake[0]), '6,5,3');
  assert.deepEqual(normalOf(g.snake[0], 6), { x: 1, y: 0, z: 0 });
  assert.deepEqual(g.frame.n, { x: 1, y: 0, z: 0 });
  assert.deepEqual(g.frame.r, { x: 0, y: -1, z: 0 });
  assert.equal(g.alive, true);
});

test('suoraan kulkeva mato kiertää kuution ja palaa lähtöruutuun', () => {
  for (const dir of ['right', 'up']) {
    const g = quiet(6);
    if (dir === 'up') {
      queueDir(g, 'up');
    }
    const start = dir === 'up' ? null : pos(g.snake[0]);
    const frame0 = JSON.stringify(g.frame);
    if (dir === 'up') step(g);
    const from = start || pos(g.snake[0]);
    for (let i = 0; i < 24; i++) step(g);
    assert.equal(g.alive, true);
    assert.equal(pos(g.snake[0]), from, dir);
    assert.equal(JSON.stringify(g.frame), frame0, dir);
  }
});

test('jokainen askel vie viereiseen pintaruutuun', () => {
  const g = quiet(5);
  const rng = seeded(9);
  const names = ['up', 'down', 'left', 'right'];
  for (let i = 0; i < 400 && g.alive; i++) {
    queueDir(g, names[Math.floor(rng() * 4)]);
    const before = g.snake[0];
    step(g);
    if (!g.alive) break;
    const after = g.snake[0];
    const n = normalOf(after, 5);
    assert.equal(Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z), 1, 'ruutu on yhdellä sivulla');
    const d = Math.abs(after.x - before.x) + Math.abs(after.y - before.y) + Math.abs(after.z - before.z);
    assert.ok(d === 1 || d === 2, 'askel ' + pos(before) + ' ' + pos(after));
    const { r, u, n: fn } = g.frame;
    assert.deepEqual(fn, n);
    assert.deepEqual(
      { x: r.y * u.z - r.z * u.y + 0, y: r.z * u.x - r.x * u.z + 0, z: r.x * u.y - r.y * u.x + 0 },
      fn,
      'kehys pysyy oikeakätisenä'
    );
  }
});

test('ruoka kasvattaa, este pysäyttää ja hyppy ylittää esteen', () => {
  const g = quiet(6);
  g.food = { x: 4, y: 6, z: 3 };
  assert.ok(step(g).some((e) => e.type === 'eat'));
  assert.equal(g.snake.length, 4);

  const r = quiet(6);
  r.rocks.push({ x: 4, y: 6, z: 3 });
  assert.ok(step(r).some((e) => e.type === 'die'));

  const j = quiet(6);
  j.rocks.push({ x: 4, y: 6, z: 3 });
  assert.equal(queueJump(j), true);
  step(j);
  step(j);
  assert.equal(j.alive, true);
  assert.equal(j.jumps, 2);
});

test('automaattiohjaus kerää ruokaa kuutiolla', () => {
  const g = createCubeGame({ size: 8, rng: seeded(4) });
  let steps = 0;
  while (g.alive && steps < 800) {
    queueDir(g, autoDir(g));
    step(g);
    steps++;
  }
  assert.ok(g.eaten >= 5, 'söi ' + g.eaten);
});
