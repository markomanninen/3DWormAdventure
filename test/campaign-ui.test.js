import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as adventure from '../src/adventure.js';
import * as logic from '../src/logic.js';

function setup(storage) {
  const handlers = {};
  const elements = {};
  const noop = () => {};
  const element = () => ({
    style: { setProperty: noop }, classList: { add: noop, remove: noop },
    focus: noop, setAttribute: noop, children: [],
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
    ...adventure, ...logic, createScene: () => services, createAudio: () => services,
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) },
    document: { documentElement: element(), createElement: element, getElementById: k => elements[k], addEventListener: noop },
    window: {}, location: { search: '?debug' }, URLSearchParams, matchMedia: () => ({}), navigator: {},
    addEventListener: (key,fn) => { handlers[key] = fn; },
    performance: { now: () => time }, requestAnimationFrame: fn => { frame = fn; },
    setTimeout: fn => { timeout = fn; }, clearTimeout: () => { timeout = undefined; },
  };
  // Suoritetaan varsinainen käyttöliittymä ilman grafiikkaa ja äänilaitteita.
  runInNewContext(readFileSync('src/main.js','utf8').replace(/^import .*$/gm,''), env);
  return {
    elements, state: env.window.__game,
    key: key => handlers.keydown({ key, target: {}, preventDefault: noop }),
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
  ui.click('Aloita seikkailu');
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
  reopened.click('Jatka seikkailua');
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
  ui.click('Jatka seikkailua');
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
