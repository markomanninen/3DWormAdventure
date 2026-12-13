import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';

test('Tehosteet ja taustamusiikki vaihtuvat ja tauko säilyttää kohdan', async (t) => {
  const bundle = await build({
    configFile: false, logLevel: 'silent',
    build: { write: false, minify: false, assetsInlineLimit: 0,
      rollupOptions: { input: 'src/audio.js', preserveEntrySignatures: 'strict' } }
  });
  const code = bundle.output.find(o => o.type === 'chunk').code;
  const { createAudio, SFX_NAMES } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const sounds = [];
  const node = () => ({
    connect: n => n, gain: { setTargetAtTime() {} }, delayTime: {}, detune: {},
    start() { sounds.push(this.buffer); }
  });
  class Context {
    sampleRate = 100;
    createGain = node;
    createDynamicsCompressor = node;
    createDelay = node;
    createBufferSource = node;
    createMediaElementSource = node;
    createBuffer() { return { getChannelData: () => [] }; }
    decodeAudioData(url) { return url; }
  }
  let player;
  class Player {
    constructor() { player = this; }
    set src(url) { this.url = url; this.currentTime = 0; }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  const mocks = {
    window: { AudioContext: Context }, Audio: Player, setInterval() {},
    fetch: async url => ({ arrayBuffer: () => url })
  };
  for (const [name,value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(() => original ? Object.defineProperty(globalThis,name,original) : delete globalThis[name]);
  }
  const audio = createAudio();
  audio.music('menu');
  audio.init();
  await new Promise(resolve => setImmediate(resolve));
  for (const name of SFX_NAMES) {
    audio.sfx(name);
    audio.sfx(name);
    const [a,b] = sounds.slice(-2);
    assert.ok(a.includes('/'+name+'-') && b.includes('/'+name+'-'));
    assert.notEqual(a,b);
  }
  for (const mode of ['menu','game','cube']) {
    audio.music(mode);
    const first = player.url;
    assert.ok(first.includes('music-'+mode+'-'));
    player.currentTime = 17;
    audio.music(null,true);
    assert.ok(player.paused);
    audio.music(mode);
    assert.equal(player.currentTime,17);
    assert.equal(player.url,first);
    player.onended();
    assert.notEqual(player.url,first);
    audio.setMusicOn(false);
    assert.ok(player.paused);
    audio.setMusicOn(true);
    assert.ok(!player.paused);
  }
});
