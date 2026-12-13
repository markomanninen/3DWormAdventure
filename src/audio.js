// Äänimoottori. Jokainen ääni soi ensin selaimessa syntetisoituna.
// Kun kansioon src/audio-files tulee samanniminen tiedosto, peli soittaa sen syntetisoidun tilalla.

const fileUrls = {};
const found = import.meta.glob('./audio-files/*.{mp3,wav,ogg,m4a}', { eager: true, query: '?url', import: 'default' });
for (const [path, url] of Object.entries(found)) {
  fileUrls[path.split('/').pop().replace(/\.[^.]+$/, '')] = url;
}

export const SFX_NAMES = ['start', 'turn', 'jump', 'land', 'portal', 'eat', 'bonus-spawn', 'bonus', 'level', 'die', 'pause'];
export const MUSIC_NAMES = ['music-menu', 'music-game', 'music-cube'];

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

const CHORDS = [
  { root: 45, third: 3 }, // Am
  { root: 41, third: 4 }, // F
  { root: 48, third: 4 }, // C
  { root: 43, third: 4 }, // G
];
const BASS = [1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 2, 0];
const MELODY = [
  [76, 0, 0, 72, 0, 0, 69, 0, 72, 0, 76, 0, 0, 0, 0, 0],
  [77, 0, 0, 72, 0, 0, 69, 0, 72, 0, 77, 0, 0, 0, 76, 0],
  [79, 0, 0, 76, 0, 0, 72, 0, 76, 0, 79, 0, 0, 0, 0, 0],
  [74, 0, 0, 71, 0, 0, 67, 0, 71, 0, 74, 0, 76, 0, 74, 0],
];

function stored(name, fallback) {
  try {
    const v = localStorage.getItem('3dworm-adventure.' + name);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export function createAudio() {
  let ctx = null;
  let musicBus, sfxBus, delay, noiseBuf;
  const buffers = {};
  let musicOn = stored('music', true);
  let sfxOn = stored('sfx', true);
  let mode = null;
  let level = 1;
  let stepIndex = 0;
  let nextTime = 0;
  const lastVariant = new Map();
  let player = null;
  let track = null;
  let streaming = false;
  let suspended = false;

  function choose(name, available) {
    const options = [name, name + '-b'].filter(key => available[key]);
    if (options.length < 2) return options[0];
    const last = lastVariant.get(name);
    const key = last ? options.find(k => k !== last) : options[Math.floor(Math.random() * 2)];
    lastVariant.set(name, key);
    return key;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicOn ? 0.55 : 0;
    musicBus.connect(comp);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxOn ? 0.9 : 0;
    sfxBus.connect(comp);
    delay = ctx.createDelay(1);
    delay.delayTime.value = 0.3;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    delay.connect(fb).connect(delay);
    delay.connect(musicBus);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    for (const [name, url] of Object.entries(fileUrls)) {
      if (name.startsWith('music-')) continue;
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => {
          buffers[name] = buf;
        })
        .catch(() => {});
    }
    setInterval(tick, 25);
    applyMusic();
  }

  function tone({ type = 'sine', freq, to, t, dur, vol = 0.2, attack = 0.005, cutoff, dest = sfxBus, send = 0 }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o;
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      o.connect(f);
      out = f;
    }
    out.connect(g);
    g.connect(dest);
    if (send) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(delay);
    }
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function noise({ t, dur, vol = 0.2, filter = 'highpass', freq = 4000, to, dest = sfxBus }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  const synth = {
    start(t) {
      tone({ type: 'sawtooth', freq: 180, to: 720, t, dur: 0.35, vol: 0.16, cutoff: 2400 });
      [60, 64, 67, 72].forEach((n, i) => tone({ type: 'triangle', freq: midi(n + 12), t: t + 0.08 * i, dur: 0.22, vol: 0.2 }));
    },
    turn(t) {
      tone({ type: 'sine', freq: 880, to: 620, t, dur: 0.05, vol: 0.07 });
    },
    jump(t) {
      tone({ type: 'triangle', freq: 260, to: 880, t, dur: 0.16, vol: 0.2 });
      noise({ t, dur: 0.12, vol: 0.06, freq: 3000, to: 9000 });
    },
    land(t) {
      tone({ type: 'sine', freq: 180, to: 55, t, dur: 0.14, vol: 0.4 });
      noise({ t, dur: 0.07, vol: 0.1, filter: 'lowpass', freq: 1200 });
    },
    portal(t) {
      tone({ type: 'sine', freq: 300, to: 1500, t, dur: 0.18, vol: 0.16 });
      tone({ type: 'sine', freq: 1500, to: 380, t: t + 0.16, dur: 0.26, vol: 0.16 });
      noise({ t, dur: 0.4, vol: 0.09, filter: 'bandpass', freq: 600, to: 5000 });
    },
    eat(t, combo = 0) {
      const base = midi(72 + combo * 2);
      tone({ type: 'square', freq: base, t, dur: 0.09, vol: 0.13, cutoff: 3200 });
      tone({ type: 'square', freq: base * 1.5, t: t + 0.06, dur: 0.14, vol: 0.13, cutoff: 3600 });
      tone({ type: 'sine', freq: 160, to: 70, t, dur: 0.12, vol: 0.3 });
    },
    'bonus-spawn'(t) {
      tone({ type: 'sine', freq: midi(88), t, dur: 0.5, vol: 0.14 });
      tone({ type: 'sine', freq: midi(95), t: t + 0.09, dur: 0.6, vol: 0.12 });
    },
    bonus(t) {
      [72, 76, 79, 84, 88, 91].forEach((n, i) =>
        tone({ type: 'triangle', freq: midi(n), t: t + 0.05 * i, dur: 0.3, vol: 0.18 })
      );
      noise({ t, dur: 0.4, vol: 0.06, freq: 7000 });
    },
    level(t) {
      [57, 60, 64, 69, 72, 76].forEach((n, i) =>
        tone({ type: 'sawtooth', freq: midi(n + 12), t: t + 0.07 * i, dur: 0.28, vol: 0.12, cutoff: 3000 })
      );
      tone({ type: 'sawtooth', freq: midi(69), t: t + 0.42, dur: 0.7, vol: 0.14, cutoff: 2600 });
      tone({ type: 'sawtooth', freq: midi(76), t: t + 0.42, dur: 0.7, vol: 0.1, cutoff: 2600 });
    },
    die(t) {
      tone({ type: 'sawtooth', freq: 440, to: 40, t, dur: 0.9, vol: 0.25, cutoff: 1800 });
      tone({ type: 'square', freq: 220, to: 30, t, dur: 0.7, vol: 0.12, cutoff: 900 });
      noise({ t, dur: 0.6, vol: 0.4, filter: 'lowpass', freq: 5000, to: 200 });
    },
    pause(t) {
      tone({ type: 'triangle', freq: midi(76), t, dur: 0.1, vol: 0.14 });
      tone({ type: 'triangle', freq: midi(71), t: t + 0.09, dur: 0.14, vol: 0.14 });
    },
  };

  function sfx(name, arg) {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime + 0.005;
    const key = choose(name, buffers);
    if (key) {
      const src = ctx.createBufferSource();
      src.buffer = buffers[key];
      if (name === 'eat') src.detune.value = (arg ?? 0) * 55;
      src.connect(sfxBus);
      src.start(t);
    } else if (synth[name]) {
      synth[name](t, arg);
    }
  }

  function bpm() {
    return mode === 'menu' ? 84 : Math.min(150, 108 + (level - 1) * 5);
  }

  function scheduleStep(s, t) {
    const bar = Math.floor(s / 16) % 4;
    const st = s % 16;
    const chord = CHORDS[bar];
    const stepLen = 60 / bpm() / 4;
    const arpNotes = [0, chord.third, 7, 12, 7, chord.third];

    if (st === 0) {
      for (const iv of [0, chord.third, 7]) {
        tone({ type: 'triangle', freq: midi(chord.root + 12 + iv), t, dur: stepLen * 16, vol: 0.05, attack: 0.4, dest: musicBus });
      }
    }

    if (mode === 'menu') {
      if (st % 2 === 0) {
        const n = arpNotes[(st / 2) % arpNotes.length];
        tone({ type: 'sine', freq: midi(chord.root + 24 + n), t, dur: 0.5, vol: 0.09, dest: musicBus, send: 0.5 });
      }
      if (st === 0) tone({ type: 'sine', freq: midi(chord.root - 12), t, dur: stepLen * 14, vol: 0.2, attack: 0.05, dest: musicBus });
      return;
    }

    // Rummut
    if (st % 4 === 0) tone({ type: 'sine', freq: 150, to: 42, t, dur: 0.22, vol: 0.55, dest: musicBus });
    if (st === 4 || st === 12) {
      noise({ t, dur: 0.16, vol: 0.22, filter: 'bandpass', freq: 1800, dest: musicBus });
      tone({ type: 'triangle', freq: 190, to: 120, t, dur: 0.1, vol: 0.15, dest: musicBus });
    }
    if (st % 2 === 0 || level >= 4) {
      noise({ t, dur: 0.04, vol: st % 4 === 2 ? 0.1 : 0.045, freq: 8000, dest: musicBus });
    }

    // Basso
    if (BASS[st]) {
      const n = chord.root - 12 + (BASS[st] === 2 ? 12 : 0);
      tone({ type: 'sawtooth', freq: midi(n), t, dur: stepLen * 1.8, vol: 0.22, cutoff: 520, dest: musicBus });
    }

    // Arpeggio
    if (st % 2 === 0 || level >= 3) {
      const n = arpNotes[st % arpNotes.length];
      tone({ type: 'square', freq: midi(chord.root + 24 + n), t, dur: stepLen * 1.4, vol: 0.05, cutoff: 2200, dest: musicBus, send: 0.35 });
    }

    // Melodia joka toisessa neljän tahdin jaksossa
    if (Math.floor(s / 64) % 2 === 1 && MELODY[bar][st]) {
      tone({ type: 'triangle', freq: midi(MELODY[bar][st]), t, dur: stepLen * 3, vol: 0.12, dest: musicBus, send: 0.4 });
    }
  }

  function tick() {
    if (!ctx || !mode || streaming || ctx.state !== 'running') return;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.06;
    while (nextTime < ctx.currentTime + 0.14) {
      scheduleStep(stepIndex, nextTime);
      nextTime += 60 / bpm() / 4;
      stepIndex++;
    }
  }

  // Selain suoratoistaa vain nykyisen kappaleen. Tauko säilyttää toistokohdan.
  function applyMusic() {
    if (!ctx) return;
    if (!mode || !musicOn || suspended) {
      player?.pause();
      streaming = false;
      return;
    }
    const name = 'music-' + mode;
    if (!track || track.name !== name) {
      player?.pause();
      const key = choose(name, fileUrls);
      if (!key) {
        track = null;
        streaming = false;
        return;
      }
      if (!player) {
        player = new Audio();
        ctx.createMediaElementSource(player).connect(musicBus);
        player.onended = () => {
          track = null;
          applyMusic();
        };
      }
      track = { name, key };
      player.src = fileUrls[key];
    }
    const current = track;
    streaming = true;
    player.play().catch(error => {
      if (current === track && error.name !== 'AbortError') streaming = false;
    });
  }

  function music(next, paused = false) {
    if (!next && !paused) track = null;
    if (mode === next) return;
    mode = next;
    stepIndex = 0;
    nextTime = 0;
    applyMusic();
  }

  function save(name, on) {
    try {
      localStorage.setItem('3dworm-adventure.' + name, on ? '1' : '0');
    } catch {}
  }

  return {
    init,
    sfx,
    music,
    setLevel: (l) => (level = l),
    get musicOn() {
      return musicOn;
    },
    get sfxOn() {
      return sfxOn;
    },
    setMusicOn(on) {
      musicOn = on;
      save('music', on);
      applyMusic();
      if (ctx) musicBus.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
    },
    setSfxOn(on) {
      sfxOn = on;
      save('sfx', on);
      if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.02);
    },
    suspend() {
      suspended = true;
      applyMusic();
      ctx?.suspend();
    },
    resume() {
      suspended = false;
      ctx?.resume();
      applyMusic();
    },
  };
}
