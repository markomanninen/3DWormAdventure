import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as adventure from '../src/adventure.js';
import * as logic from '../src/logic.js';

import * as forest from '../src/forest.js';
import * as journey from '../src/journey.js';
import { solve } from '../scripts/play-forest.mjs';

function setup(storage, search = '?debug&training', hostname = 'localhost') {
  const handlers = {};
  const elements = {};
  const noop = () => {};
  const element = () => ({
    style: { setProperty: noop }, classList: { add: noop, remove: noop },
    focus: noop, blur: noop, setAttribute: noop, children: [],
    addEventListener(name, fn) { this[name] = fn; },
    replaceChildren() { this.children = []; },
    append(child) { this.children.push(child); },
    get firstChild() { return this.children[0]; },
  });
  const html = readFileSync('index.html', 'utf8');
  for (const [,id] of html.matchAll(/id="([^"]+)"/g)) elements[id] = element();
  let frame, timeout, time = 0;
  const services = new Proxy({}, { get: () => () => 0 });
  const env = {
    ...adventure, ...logic, ...forest, ...journey, createScene: () => services, createAudio: () => services,
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) },
    document: { documentElement: element(), createElement: element, getElementById: k => elements[k], addEventListener: noop },
    window: {}, location: { search, hostname }, URLSearchParams, matchMedia: () => ({}), navigator: {},
    addEventListener: (key,fn) => { handlers[key] = fn; },
    performance: { now: () => time }, requestAnimationFrame: fn => { frame = fn; },
    setTimeout: fn => { timeout = fn; }, clearTimeout: () => { timeout = undefined; },
  };
  if (!storage) Object.defineProperty(env, 'localStorage', {
    get() { throw new Error('Tallennus estetty'); }
  });
  // Suoritetaan varsinainen käyttöliittymä ilman grafiikkaa ja äänilaitteita.
  runInNewContext(readFileSync('src/main.js','utf8').replace(/^import .*$/gm,''), env);
  return {
    elements, state: env.window.__game,
    key: (key, options = {}) => handlers.keydown({ key, ...options, target: {}, preventDefault: noop }),
    tick(ms) {
      while (ms > 0) {
        const part = Math.min(50,ms);
        frame(time += part);
        ms -= part;
      }
    },
    finish: () => timeout(),
    click(label) {
      const button = elements.modalActions.children.find(b => b.textContent === label);
      assert.ok(button, label);
      button.click();
    },
  };
}

test('Törmäys, uusi yritys, seuraava kenttä ja tallennuksen palautus', () => {
  const storage = new Map();
  const ui = setup(storage);
  ui.click('Aloita harjoittelu');
  ui.tick(3500);
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent,'Törmäys');
  assert.equal(storage.size,0);
  ui.click('Yritä uudelleen');
  assert.equal(ui.state().progress,0);
  ui.tick(1200 + 5 * 195);
  ui.key('p');
  ui.tick(3000);
  assert.equal(ui.state().progress,1);
  ui.click('Jatka');
  for (const [key, count] of [['ArrowUp',5],['ArrowLeft',10],['ArrowDown',10],['ArrowRight',10]]) {
    ui.key(key);
    ui.tick(count * 195);
  }
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent,'Kenttä läpi!');
  ui.click('Seuraava kenttä');
  assert.equal(ui.state().level,2);
  assert.equal(ui.state().snake.length,3);
  const reopened = setup(storage);
  reopened.click('Jatka harjoittelua');
  assert.equal(reopened.state().level,2);
  reopened.key('p');
  reopened.click('Päävalikko');
  reopened.click('Valitse kenttä');
  assert.equal(reopened.elements.modalActions.children.length,3);
  reopened.click('1 · Valopuutarha ✓');
  assert.equal(reopened.state().level,1);
});

test('Kuutiotehtävän jälkeen voi aloittaa uudelleen ja kentät säilyvät avoimina', () => {
  const storage = new Map([['3dworm-adventure.completed','5']]);
  const ui = setup(storage);
  ui.click('Jatka harjoittelua');
  ui.tick(1200 + 24 * 205);
  ui.key('ArrowUp');
  ui.tick(25 * 205);
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent,'Seikkailu läpi!');
  ui.click('Pelaa alusta');
  assert.equal(ui.state().level,1);
  const reopened = setup(storage);
  reopened.click('Valitse kenttä');
  assert.equal(reopened.elements.modalActions.children.length,7);
});

test('Uusi peli avaa metsän, harjoitteluun pääsee kartasta', () => {
  const ui=setup(new Map(), '?debug');
  assert.equal(ui.state().forest,true);
  ui.click('Kartta ja harjoittelu');
  ui.click('Harjoittelu');
  assert.equal(ui.elements.modalTitle.textContent,'Harjoittelu');
  ui.click('Palaa metsään');
  assert.equal(ui.state().task,'bloom');
});

test('Kuolema, paluu kartalta ja sivun lataus säilyttävät saman metsän', () => {
  const storage=new Map();
  const ui=setup(storage,'?debug');
  ui.click('Aloita metsäretki');
  const field=JSON.stringify(ui.state());
  ui.tick(5000);
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent,'Törmäys');
  ui.click('Yritä uudelleen');
  assert.equal(JSON.stringify(ui.state()),field);
  ui.key('p');
  ui.click('Päävalikko');
  assert.equal(JSON.stringify(ui.state()),field);
  assert.equal(JSON.stringify(setup(storage,'?debug').state()),field);
  ui.click('Kartta ja harjoittelu');
  ui.click('Arvo uusi metsä');
  ui.click('Peruuta');
  assert.equal(JSON.stringify(ui.state()),field);
  ui.click('Arvo uusi metsä');
  ui.click('Arvo uusi metsä');
  assert.notEqual(JSON.stringify(ui.state()),field);
});

test('Kaikki reitit pelataan näppäimistötapahtumilla ja aukiot avautuvat järjestyksessä', () => {
  const storage = new Map();
  const j = journey.loadJourney({getItem:()=>null});
  j.seed=103;
  journey.saveJourney({setItem:(k,v)=>storage.set(k,v)},j);
  let ui=setup(storage,'?debug');
  ui.click('Aloita metsäretki');
  const names={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'};
  for (const [level,field] of forest.forestStages.entries()) {
    for (const [room,task] of field.rooms.entries()) {
      const s=ui.state();
      assert.equal(s.task,task);
      assert.equal(s.room,room);
      ui.tick(1800);
      for(const action of solve(level,s.seed,room)) {
        if(action.dir!==s.dir) ui.key(names[action.dir]);
        if(action.jump) ui.key(' ');
        ui.tick(field.interval);
      }
      assert.ok(s.complete);
      ui.finish();
      if(room < field.rooms.length-1) {
        assert.equal(ui.elements.modalTitle.textContent,'Aukio läpi!');
        if(room===0) {
          ui=setup(storage,'?debug');
          ui.click('Jatka metsäretkeä');
        } else ui.click('Jatka polkua');
      } else if(level < forest.forestStages.length-1) ui.click('Seuraava kenttä');
    }
  }
  assert.equal(ui.elements.modalTitle.textContent,'Ikipuu kukkii!');
  ui.click('Metsäreitit');
  assert.equal(ui.elements.modalActions.children.length,9);
});

test('Terho pelastaa yhden törmäyksen, seuraava yritys alkaa taas alusta', () => {
  const ui=setup(new Map(),'?debug');
  ui.click('Aloita metsäretki');
  Object.assign(ui.state().treasure,{x:11,z:10});
  ui.tick(5000);
  ui.finish();
  ui.click('Käytä terho ja kelaa takaisin');
  assert.equal(ui.state().steps,0);
  assert.equal(ui.state().treasureSpent,true);
  ui.tick(5000);
  ui.finish();
  assert.ok(!ui.elements.modalActions.children.some(b=>b.textContent.includes('Käytä terho')));
  ui.click('Yritä uudelleen');
  assert.equal(ui.state().score,0);
});

test('Hidastus toimii näppäimistöllä ja painikkeella sekä pysähtyy tauolla',()=>{
  const ui=setup(new Map(),'?debug');
  ui.click('Aloita metsäretki');
  ui.tick(1800);
  assert.equal(ui.elements.slowBtn.disabled,false);
  ui.key('f');
  ui.tick(420);
  assert.equal(ui.state().steps,0);
  ui.tick(10);
  assert.equal(ui.state().steps,1);
  ui.key('p');
  ui.tick(900);
  assert.equal(ui.state().focus,11);
  ui.click('Aloita aukio alusta');
  ui.tick(1800);
  ui.elements.slowBtn.click();
  assert.equal(ui.state().focus,12);
});

test('Selaimen estämä tallennus sallii silti pelaamisen ja kertoo rajoituksesta', () => {
  const ui = setup(null, '?debug');
  assert.equal(ui.elements.notice.hidden, false);
  ui.click('Aloita metsäretki');
  ui.tick(5000);
  ui.finish();
  assert.match(ui.elements.modalBody.innerHTML, /Osuit/);
  ui.click('Päävalikko');
  ui.click('Kartta ja harjoittelu');
  ui.click('Harjoittelu');
  ui.click('Aloita harjoittelu');
  ui.tick(1200 + 5 * 195);
  for (const [key,count] of [['ArrowUp',5],['ArrowLeft',10],['ArrowDown',10],['ArrowRight',10]]) {
    ui.key(key);
    ui.tick(count * 195);
  }
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent, 'Kenttä läpi!');
  assert.equal(ui.elements.notice.hidden, false);
});

test('Selaimen oikotiet ja pohjaan jääneet näppäimet eivät tee peliliikkeitä', () => {
  const ui = setup(new Map(), '?debug');
  ui.click('Aloita metsäretki');
  ui.tick(1800);
  ui.key('w', {metaKey:true});
  ui.key(' ', {repeat:true});
  ui.key('p', {ctrlKey:true});
  ui.tick(215);
  assert.equal(ui.state().dir, 'right');
  assert.equal(ui.state().jumps, 2);
  assert.equal(ui.state().steps, 1);
});

test('Lukitun aukion voi testata ja läpäistä tallentamatta etenemistä', () => {
  const storage = new Map();
  const ui = setup(storage, '?debug');
  ui.click('Kartta ja harjoittelu');
  ui.click('Testaa aukiota');
  ui.click('Ikipuun sydän');
  ui.click('2 · Metsän virta');
  const s = ui.state();
  assert.equal(s.level, 5);
  assert.equal(s.room, 1);
  const keys = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
  ui.tick(1800);
  for (const action of solve(4, s.seed, 1)) {
    if (action.dir !== s.dir) ui.key(keys[action.dir]);
    if (action.jump) ui.key(' ');
    ui.tick(forest.forestStages[4].interval);
  }
  assert.ok(s.complete);
  ui.finish();
  assert.equal(ui.elements.modalTitle.textContent, 'Testiaukio läpi!');
  assert.equal(storage.size, 0);
  ui.click('Päävalikko');
  assert.equal(ui.state().level, 1);
});

test('Julkinen peli piilottaa paikalliset tilat ja ohittaa niiden URL-parametrit', () => {
  const ui = setup(new Map(), '?debug&training&play', 'markomanninen.github.io');
  assert.equal(ui.state, undefined);
  assert.equal(ui.elements.modalTitle.textContent, '3D Worm Adventure');
  ui.click('Kartta');
  const labels = ui.elements.modalActions.children.map(button => button.textContent);
  assert.ok(!labels.includes('Harjoittelu'));
  assert.ok(!labels.includes('Testaa aukiota'));
});
