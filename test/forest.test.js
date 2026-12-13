import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { activeTarget, briefingFor, createHistory, slowDown, moveInterval, forestStages, missions, createForest, cellId, distances, exitOpen, stepForest } from '../src/forest.js';
import { queueJump, queueDir } from '../src/logic.js';
import { forestView } from '../src/forest-view.js';
import { loadJourney, saveJourney, finishRoom, reshuffle } from '../src/journey.js';
import { solve } from '../scripts/play-forest.mjs';

const levels = forestStages.flatMap((f,chapter) => f.rooms.map((task,room) => ({chapter,room,task})));
const coordinates = points => points.map(cellId);
function setup(task) {
  const {chapter,room} = levels.find(l => l.task === task);
  return createForest(chapter, 812, room);
}

function ahead(p, offset = 1) {
  p.x = 10 + offset;
  p.z = 10;
}
function replay(s) {
  const actions = solve(s.level-1,s.seed,s.room);
  assert.ok(actions, JSON.stringify([s.level,s.seed,s.room]));
  const log = [];
  for (const {dir,jump} of actions) {
    if (dir !== s.dir) assert.ok(queueDir(s,dir));
    if (jump) assert.ok(queueJump(s));
    log.push(...stepForest(s));
    assert.ok(s.alive);
    assert.ok(s.snake.length >= 3 && s.snake.length <= 16);
    assert.equal(s.jumps,s.snake.length-3);
    assert.ok(s.progress <= s.target);
  }
  assert.ok(s.complete);
  assert.equal(s.progress,s.target);
  assert.equal(log.filter(e => e.type === 'complete').length,1);
  assert.deepEqual(stepForest(s),[]);
}

test('Kartta on toistettava ja jokainen alkuruutu on vapaa', () => {
  for (const {chapter,room,task} of levels) {
    const s = createForest(chapter,716,room);
    const retry = createForest(chapter,716,room);
    assert.equal(JSON.stringify(s),JSON.stringify(retry));
    assert.notDeepEqual(s.rocks,createForest(chapter,717,room).rocks);
    assert.equal(s.target,missions[task].count);
    for (const seed of [0,1,37,105,9999,0xffffffff]) {
      const field = createForest(chapter,seed,room);
      const points = [...field.snake,...field.berries,...field.keys,...field.targets,field.exit,field.treasure,
        ...field.rocks.filter(r => r.terrain !== 'thorn')];
      const unique = new Set(coordinates(points));
      assert.equal(unique.size,points.length);
      for (let x=11;x<=16;x++) assert.ok(!unique.has(200+x));
      const blocked = new Set(coordinates(field.rocks));
      const d = distances(blocked);
      for (const p of points) {
        assert.ok(p.x >= 0 && p.x < 20 && p.z >= 0 && p.z < 20);
        if (!blocked.has(cellId(p))) assert.ok(d[cellId(p)] >= 0);
      }
      if (field.task==='spring') for (const p of field.targets) assert.ok(d[cellId(p)] <= 23);
    }
  }
});

test('Kasvu ja hyppy muuttavat samaa resurssia, vähimmäispituus on kolme', () => {
  const s = setup('bloom');
  ahead(s.berries[0]);
  stepForest(s);
  assert.equal(s.snake.length,6);
  assert.equal(s.jumps,3);
  assert.ok(!s.berries.some(p => cellId(p)===cellId(s.snake[0])));
  for (let i=0;i<3;i++) {
    assert.ok(queueJump(s));
    stepForest(s);
    assert.equal(queueJump(s),false);
    stepForest(s);
  }
  assert.equal(s.jumps,0);
  assert.equal(s.snake.length,3);
  assert.equal(queueJump(s),false);
});

test('Ilmassa poimittu marja korvaa käytetyn hännän eikä jätä aukkoa', () => {
  const s = setup('bloom');
  ahead(s.berries[0]);
  queueJump(s);
  stepForest(s);
  assert.deepEqual(s.snake.map(p => p.x),[11,10,9,8,7]);
  assert.equal(s.jumps,2);
});

test('Taimen voi kasvattaa vasta kun pituus riittää', () => {
  const s = setup('grove');
  ahead(s.targets[0]);
  ahead(s.targets[1],2);
  stepForest(s);
  stepForest(s);
  assert.equal(s.progress,1);
  assert.equal(s.jumps,0);
  assert.equal(s.snake.length,3);
  assert.equal(s.targets[1].done,undefined);
});

test('Siemenestä tulee este vasta kun häntä poistuu', () => {
  const s=setup('sprouts');
  ahead(s.targets[0]);
  for (let i=0;i<5;i++) {
    stepForest(s);
    assert.ok(!s.rocks.some(r=>r.terrain==='pine'));
  }
  stepForest(s);
  assert.ok(s.rocks.some(r=>r.terrain==='pine' && r.x===11 && r.z===10));
});

test('Avain kuluu vasta lukolla ja neljä juurta poistuu', () => {
  const s=setup('keys');
  ahead(s.targets[0]);
  ahead(s.keys[0],2);
  ahead(s.targets[1],3);
  stepForest(s);
  assert.equal(s.progress,0);
  stepForest(s);
  assert.equal(s.cargo,1);
  stepForest(s);
  assert.equal(s.progress,1);
  assert.equal(s.cargo,0);
  assert.equal(s.rocks.filter(r=>r.cleared).length,4);
});

test('Veden voi toimittaa viimeisellä askeleella tai noutaa uudelleen', () => {
  const s=setup('spring');
  ahead(s.targets[0]);
  stepForest(s);
  assert.equal(s.springTime,36);
  s.springTime=1;
  assert.ok(stepForest(s).some(e=>e.type==='evaporate'));
  assert.equal(s.progress,0);
  assert.ok(!s.targets[0].done);
  s.cargo=1;
  s.springTime=1;
  s.snake=[9,8,7,6,5].map(x=>({x,z:10}));
  stepForest(s);
  assert.equal(s.progress,1);
  assert.equal(s.cargo,0);
});

test('Lyhtyyn mahtuu kolme tulikärpästä, loput voi kerätä myöhemmin', () => {
  const s=setup('lights');
  for(let i=0;i<4;i++) {
    ahead(s.targets[i],i+1);
    stepForest(s);
  }
  assert.equal(s.progress,0);
  assert.equal(s.cargo,3);
  assert.ok(!s.targets[3].done);
  s.snake=[9,8,7,6,5].map(x=>({x,z:10}));
  stepForest(s);
  assert.equal(s.progress,3);
  assert.equal(s.cargo,0);
});

test('Piikin ylitys vaatii laskeutumisen ja tavallinen törmäys pysäyttää', () => {
  for (const air of [true,false]) {
    const s=setup('thorns');
    const thorn=s.rocks.find(p=>p.terrain==='thorn');
    ahead(thorn);
    ahead(s.targets[0]);
    if (air) queueJump(s);
    stepForest(s);
    assert.equal(s.progress,0);
    assert.equal(s.alive,air);
    stepForest(s);
    assert.equal(s.progress,air?1:0);
  }
});

test('Terho on vapaaehtoinen, ikipuun portti vaatii pituutta', () => {
  const s=setup('heart');
  ahead(s.treasure);
  ahead(s.exit,2);
  stepForest(s);
  assert.equal(s.score,250);
  stepForest(s);
  assert.ok(!s.complete);
  s.progress=s.target;
  assert.ok(!exitOpen(s));
  s.snake.length=10;
  assert.ok(exitOpen(s));
});

test('Koko metsä läpäistään myös tallennuksen kautta, palkinto vain kerran', () => {
  const storage = { getItem() {return this.value;}, setItem(k,v) {this.value=v;} };
  let j = loadJourney(storage);
  j.seed=25;
  for (const {chapter,room} of levels) {
    const s = createForest(chapter,j.seed,room);
    const c=j.checkpoints[chapter];
    assert.equal(c.room,room);
    const score=c.score;
    const acorns=c.acorns;
    replay(s);
    const result=finishRoom(j,s);
    assert.equal(result.score,score+s.score);
    assert.equal(result.acorns,acorns+Number(s.treasureFound));
    assert.throws(()=>finishRoom(j,s));
    assert.ok(saveJourney(storage,j));
    j=loadJourney(storage);
    assert.equal(j.seed,25);
    if(result.last) {
      assert.equal(j.completed,chapter+1);
      assert.equal(j.records[chapter].best,result.score);
    }
  }
  assert.equal(j.completed,5);
  const old=structuredClone(j.records);
  reshuffle(j);
  assert.notEqual(j.seed,25);
  assert.deepEqual(j.records,old);
  assert.equal(j.completed,5);
  assert.equal(j.current,0);
});

test('Puuttuva, vioittunut tai estetty tallennus ei kaada peliä', () => {
  for (const value of ['invalid','{}',null,'{"completed":99}']) {
    assert.equal(loadJourney({getItem:()=>value}).completed,0);
  }
  assert.equal(saveJourney({setItem(){throw Error();}},{}),false);
});

test('Kaikki 3D-kohteet mahtuvat instansseihin myös aukion vaihtuessa', () => {
  const scene = new THREE.Scene();
  const view = forestView(scene);
  for (const {chapter,room} of levels) {
    const state = createForest(chapter,233,room);
    view.draw(state,10);
    if (state.task==='sprouts') {
      state.rocks.push(...state.targets.map(p=>({...p,terrain:'pine'})));
    }
    state.progress=state.target;
    view.draw(state,20);
    assert.ok(view.root.visible);
    for (const mesh of view.root.children) {
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      assert.ok(mesh.instanceMatrix.array.slice(0,mesh.count*16).every(Number.isFinite));
    }
  }
  view.draw({},0);
  assert.equal(view.root.visible,false);
});

test('Kelaus kuluttaa terhon ja palauttaa häntäpalat, ajan ja marjojen arvonnan', () => {
  const state = setup('bloom');
  const history = createHistory(215);
  ahead(state.treasure);
  ahead(state.berries[0],2);
  stepForest(state);
  assert.ok(state.treasureFound);
  assert.equal(state.score,250);
  const old = state.snake.map(c=>({...c}));
  history.remember(state);
  stepForest(state);
  const after = structuredClone(state.berries);
  state.rocks[0].cleared=true;
  state.targets[0].done=true;
  assert.equal(history.restore(state),null);
  state.alive=false;
  const restored=history.restore(state);
  assert.equal(restored.steps,1);
  assert.equal(restored.score,0);
  assert.equal(restored.treasureSpent,true);
  assert.equal(restored.treasureFound,false);
  assert.deepEqual(restored.snake,old);
  assert.ok(!restored.rocks[0].cleared);
  assert.ok(!restored.targets[0].done);
  stepForest(restored);
  assert.deepEqual(restored.berries,after);
  assert.equal(history.restore(state),null);
});

test('Terhoa ei voi poimia uudelleen, vaikka kelaus palauttaa ajan ennen löytöä', () => {
  const state = setup('keys');
  const history = createHistory(200);
  ahead(state.treasure);
  history.remember(state);
  stepForest(state);
  state.alive=false;
  const saved=history.restore(state);
  assert.ok(!stepForest(saved).some(e=>e.type==='treasure'));
  assert.equal(saved.score,0);
  assert.equal(saved.treasureFound,false);
});

test('Hidastus säästää varatun hypyn eikä vie madon viimeisiä paloja', () => {
  const s = setup('bloom');
  const normal = moveInterval(s);
  queueJump(s);
  assert.equal(slowDown(s), false);
  s.jumpQueued = false;
  assert.ok(slowDown(s));
  assert.equal(s.jumps,0);
  assert.equal(s.snake.length,3);
  assert.ok(!slowDown(s));
  assert.ok(!queueJump(s));
  s.rocks=[];
  for(const name of ['right','up','left','down']) {
    if(name!==s.dir) queueDir(s,name);
    for(let i=0;i<3;i++) {
      assert.equal(moveInterval(s),normal*2);
      stepForest(s);
      assert.ok(s.alive);
    }
  }
  assert.equal(moveInterval(s),normal);
});

test('Hidastus ei pidennä kelauksen kolmen sekunnin aikaikkunaa', () => {
  const state=setup('bloom');
  const history=createHistory(215);
  state.treasureFound=true;
  state.score=250;
  slowDown(state);
  for (let i=0;i<8;i++) {
    history.remember(state);
    stepForest(state);
  }
  state.alive=false;
  const restored=history.restore(state);
  assert.equal(restored.steps,2);
  assert.equal(restored.focus,10);
});

test('Kultakehä vaatii oikean kukan ja vaihtaa paikkaa vasta poimittaessa', () => {
  const s = createForest(0, 713, 4);
  ahead(s.targets[1]);
  ahead(s.targets[0],2);
  assert.equal(briefingFor(0,4).name, 'Kukkapolku');
  assert.equal(activeTarget(s), s.targets[0]);
  stepForest(s);
  assert.equal(s.progress,0);
  stepForest(s);
  assert.equal(s.progress,1);
  assert.equal(activeTarget(s), s.targets[1]);
});

test('Yhden avaimen aukiolla toinen avain jää paikoilleen', () => {
  const s = createForest(1,38,2);
  ahead(s.keys[0]);
  ahead(s.keys[1],2);
  ahead(s.targets[0],3);
  stepForest(s);
  stepForest(s);
  assert.equal(s.cargo,1);
  assert.ok(!s.keys[1].done);
  stepForest(s);
  assert.equal(s.cargo,0);
  assert.equal(s.progress,1);
});

test('Liikkuva allas tai lyhty vaihtuu toimituksessa ja palaa kelauksessa', () => {
  for (const chapter of [2,3]) {
    const s = createForest(chapter,12,2);
    const history = createHistory(205);
    s.snake = [9,8,7,6,5].map(x => ({x,z:10}));
    s.cargo = 1;
    s.springTime = 3;
    history.remember(s);
    stepForest(s);
    assert.equal(s.progress,1);
    assert.deepEqual(s.center,{x:14,z:10});
    assert.ok(!s.rocks.some(p => cellId(p) === cellId(s.center)));
    s.alive = false;
    s.treasureFound = true;
    const saved = history.restore(s);
    assert.deepEqual(saved.center,{x:10,z:10});
    assert.equal(saved.progress,0);
  }
});

test('Lyhtymetsän vesiaukio läpäistään siemenellä 3199', () => {
  replay(createForest(3, 3199, 3));
});

test('Loppumatkan marjat loppuvat eikä pituus muuta liikeväliä', () => {
  const s = createForest(3, 3199, 3);
  const interval = moveInterval(s);
  for (let i = 0; i < 10; i++) {
    s.snake = [10,9,8,7,6].map(x => ({x,z:10}));
    ahead(s.berries[0]);
    assert.ok(stepForest(s).some(e => e.type === 'eat'));
    assert.equal(moveInterval(s), interval);
  }
  assert.equal(s.berries.length, 0);
  assert.equal(s.berryReserve, 0);
  assert.equal(moveInterval(createForest(4, 3199, 1)), forestStages[4].interval);
});

test('Ikipuun vesikuljetus alkaa 32 askeleen ajalla', () => {
  const s = createForest(4, 3199, 1);
  ahead(s.targets[0]);
  stepForest(s);
  assert.equal(s.springTime, 32);
  assert.equal(moveInterval(s), forestStages[4].interval);
});
