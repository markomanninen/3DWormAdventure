// Aja: node --expose-gc scripts/soak-forest.mjs [kierroksia] [ruutuja/s] [nopeutus]
// Mittaa Node-prosessin elävää Three.js-kohtausta. GPU:ta ja näkymän muita osia ei mitata.
import { setTimeout as delay } from 'node:timers/promises';
import { strict as assert } from 'node:assert';
import { Scene, Object3D } from 'three';
import { createForest, forestStages, stepForest } from '../src/forest.js';
import { queueJump, queueDir } from '../src/logic.js';
import { forestView } from '../src/forest-view.js';
import { createSkin } from '../src/skin.js';
import { createHistory } from '../src/forest.js';
import { solve } from './play-forest.mjs';

const laps = Number(process.argv[2] ?? 1);
const fps = Number(process.argv[3] ?? 30);
assert.ok(Number.isInteger(laps) && laps > 0 && laps <= 32);
assert.ok(fps >= 10 && fps <= 60);
const rate = Number(process.argv[4] ?? 1);
assert.ok(rate >= 1 && rate <= 100);
const scene = new Scene();
const skin = createSkin();
scene.add(skin.mesh);
const anchors = Array.from({length:16}, () => new Object3D());
function body(s, prev, fraction, seconds) {
  s.snake.forEach((p,i) => {
    const old = prev[Math.min(i,prev.length-1)];
    const air = Number(!!old.air)*(1-fraction)+Number(!!p.air)*fraction;
    anchors[i].position.set(old.x+(p.x-old.x)*fraction-9.5,
      (i===0?0.62:0.5)+Math.sin(air*Math.PI/2)*1.5,
      old.z+(p.z-old.z)*fraction-9.5);
  });
  const mesh = skin.draw(anchors[0],anchors,s.snake.length,seconds);
  assert.ok(mesh.geometry.drawRange.count <= mesh.geometry.index.count);
  for (const attr of Object.values(mesh.geometry.attributes)) {
    assert.ok(attr.array.every(Number.isFinite));
  }
}
const layer = forestView(scene);
const initial = layer.root.children.length;
let frames = 0, steps = 0, rooms = 0, peak = 0, baseline;
let slowFrames = 0, totalCost = 0;
const start = performance.now();

for (let lap = 0; lap < laps; lap++) {
  const seed = Math.imul(lap + 1, 0x54f01517) >>> 0;
  for (const [level,field] of forestStages.entries()) {
    for (const [room,task] of field.rooms.entries()) {
      const sequence = solve(level,seed,room);
      assert.ok(sequence, JSON.stringify({seed,level,room}));
      const state = createForest(level,seed,room);
      const begin = performance.now();
      const history = createHistory(field.interval);
      let prev = state.snake.slice();
      let nextFrame = begin;
      let tick = 0;
      while (!state.complete) {
        const now = performance.now();
        const elapsed = (now-begin)*rate;
        while (elapsed >= field.interval * (tick+1) && !state.complete) {
          prev = state.snake.slice();
          history.remember(state);
          const action = sequence[tick++];
          if (action.dir !== state.dir) assert.ok(queueDir(state,action.dir));
          if (action.jump) assert.ok(queueJump(state));
          stepForest(state);
          assert.ok(state.alive);
          steps++;
        }
        const t = performance.now();
        const seconds = (now-start)*rate/1000;
        layer.draw(state, seconds);
        body(state,prev,state.complete ? 1 : elapsed/field.interval-tick,seconds);
        scene.updateMatrixWorld();
        const cost = performance.now()-t;
        totalCost += cost;
        if (cost > 16.67) slowFrames++;
        frames++;
        assert.equal(layer.root.children.length,initial);
        assert.equal(scene.children.length,2);
        for (const mesh of layer.root.children) {
          assert.ok(mesh.count<=mesh.instanceMatrix.count);
          peak = Math.max(peak,mesh.count);
        }
        nextFrame += 1000/fps;
        if (nextFrame < now) nextFrame = now+1000/fps;
        await delay(Math.max(1,nextFrame-performance.now()));
      }
      assert.equal(tick,sequence.length);
      rooms++;
      layer.draw({},0);
      assert.ok(!layer.root.visible);
      global.gc?.();
      const heap = process.memoryUsage().heapUsed / 1048576;
      baseline ??= heap;
      assert.ok(heap < baseline+32,'Yli 32 MiB lisäystä siivouksen jälkeen');
      console.log(JSON.stringify({ rate, lap:lap+1, seed, level, room, task, rooms, steps, frames, peak,
        seconds: Math.round((performance.now()-start)/1000),
        meanMs: +(totalCost/frames).toFixed(3), slowFrames, heapMiB: +heap.toFixed(2) }));
    }
  }
}
