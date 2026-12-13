import test from 'node:test';
import assert from 'node:assert/strict';
import { stages, createStage, stepStage, objective } from '../src/adventure.js';
import { queueDir, queueJump } from '../src/logic.js';
import { normalOf } from '../src/cube.js';

function move(state, dir, count = 1) {
  if (state.dir !== dir) assert.ok(queueDir(state, dir));
  const events = [];
  for (let i = 0; i < count; i++) {
    events.push(...stepStage(state));
    assert.ok(state.alive, JSON.stringify(state.snake[0]));
  }
  return events;
}

const routes = [
  [['right',5], ['up',5], ['left',10], ['down',10], ['right',10]],
  [['right',6], ['up',7], ['left',13], ['down',13], ['right',13], ['up',6], ['left',6]],
  [['right',15], ['up',11]],
  [['right',4], ['jump'], ['right',2], ['up',5], ['jump'], ['left',9], ['jump'], ['left',2]],
  [['right',5], ['down',1], ['left',1], ['up',1]],
  [['right',24], ['up',25]],
];

for (const [index, stage] of stages.entries()) {
  test(stage.name + ' on läpäistävissä aloitustilasta', () => {
    const state = createStage(index);
    const events = [];
    for (const [dir,count] of routes[index]) {
      if (dir === 'jump') assert.ok(queueJump(state));
      else events.push(...move(state, dir, count));
    }
    assert.equal(state.level, index + 1);
    assert.equal(state.progress, state.target);
    assert.equal(events.filter(e => e.type === 'complete').length, 1);
    assert.equal(events.some(e => e.type === 'level'), false);
    assert.deepEqual(stepStage(state), []);
    const fresh = createStage(index);
    assert.equal(fresh.progress, 0);
    assert.equal(fresh.snake.length, 3);
    assert.ok(fresh.rocks.every(r => !r.cleared));
  });
}

test('Sama väylä kahdesti tuottaa yhden suorituksen', () => {
  const state = createStage(2);
  move(state,'right',30);
  assert.equal(state.progress,1);
  assert.match(objective(state), /keltaisesta/);
  assert.equal(state.score,50);
});

test('Pelkkä hyppy tai ponnistus ei vielä riko kristallia', () => {
  const state = createStage(3);
  queueJump(state);
  move(state,'right',4);
  queueJump(state);
  move(state,'right');
  assert.equal(state.progress,0);
  move(state,'right');
  assert.equal(state.progress,1);
  assert.equal(state.rocks[0].cleared,true);
});

test('Törmäys ei läpäise kenttää', () => {
  const state = createStage(3);
  move(state,'right',4);
  assert.equal(stepStage(state)[0].type,'die');
  assert.ok(!state.complete);
  assert.deepEqual(stepStage(state),[]);
});

test('Kuution jokaisella sivulla on oma kohde', () => {
  const faces = stages.at(-1).food.map(c => JSON.stringify(normalOf(c,8)));
  assert.equal(new Set(faces).size,6);
});
