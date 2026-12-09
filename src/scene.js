import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const MAX_PARTICLES = 700;

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function gridTexture(repeat, renderer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#fff';
  g.lineWidth = 4;
  g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

export function createScene(canvas, size) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03040c);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.5, 0.46);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const half = (size - 1) / 2;
  const wx = (x) => x - half;
  const wz = (z) => z - half;

  // Valot
  scene.add(new THREE.AmbientLight(0x4a5a8a, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 14, 8);
  scene.add(sun);

  // Tähdet
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(1800 * 3);
  const starCol = new Float32Array(1800 * 3);
  for (let i = 0; i < 1800; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(250 + Math.random() * 350);
    starPos.set([v.x, v.y, v.z], i * 3);
    const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.3, 0.7, 0.55 + Math.random() * 0.4);
    starCol.set([c.r, c.g, c.b], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9 })
  );
  scene.add(stars);

  // Ympäröivä verkko ja pelilauta
  const outer = new THREE.GridHelper(240, 120, 0x2a3fa0, 0x141c4a);
  outer.position.y = -0.06;
  outer.material.transparent = true;
  outer.material.opacity = 0.45;
  scene.add(outer);

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x070b1c,
    roughness: 0.35,
    metalness: 0.65,
    emissive: 0x2f7dff,
    emissiveIntensity: 0.5,
    emissiveMap: gridTexture(size, renderer),
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x06222a, emissive: 0x00e5ff, emissiveIntensity: 0.95 });
  const wallBase = new THREE.Color(0x00e5ff);
  const wallHit = new THREE.Color(0xff2a4d);
  const edge = size / 2 + 0.15;
  const wallGroup = new THREE.Group();
  scene.add(wallGroup);
  const gateMats = [0xff4df0, 0xffe14d].map(
    (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
  );
  let builtGates = -1;

  // Rakentaa seinät paloista niin, että jokaisen aukon kohdalle jää ruudun levyinen väli.
  function buildWalls(gates) {
    builtGates = gates.length;
    for (const m of [...wallGroup.children]) {
      wallGroup.remove(m);
      m.geometry.dispose();
    }
    const lim = size / 2 + 0.3;
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const alongX = side === 'top' || side === 'bottom';
      const fixed = side === 'top' || side === 'left' ? -edge : edge;
      const mine = gates.map((g, i) => ({ ...g, i })).filter((g) => g.axis === (alongX ? 'z' : 'x'));
      const gaps = mine.map((g) => g.index - half).sort((a, b) => a - b);
      let start = -lim;
      const spans = [];
      for (const c of gaps) {
        spans.push([start, c - 0.5]);
        start = c + 0.5;
      }
      spans.push([start, lim]);
      for (const [a, b] of spans) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(alongX ? b - a : 0.3, 0.5, alongX ? 0.3 : b - a), wallMat);
        m.position.set(alongX ? (a + b) / 2 : fixed, 0.25, alongX ? fixed : (a + b) / 2);
        wallGroup.add(m);
      }
      for (const g of mine) {
        const c = g.index - half;
        const m = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 1 : 0.6, 0.06, alongX ? 0.6 : 1), gateMats[g.i % 2]);
        m.position.set(alongX ? c : fixed, 0.04, alongX ? fixed : c);
        wallGroup.add(m);
      }
    }
  }
  buildWalls([]);

  // Portaalipari
  // Portaali eroaa syötävistä muodollaan. Se on ruudun kokoinen kulmikas kehys,
  // jonka keskellä on musta aukko ja jonka päältä nousee korkea valopilari.
  const ringGeo = new THREE.TorusGeometry(0.34, 0.025, 6, 4);
  const portalMeshes = [0xff5a1f, 0x2a8cff].map((color) => {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5 });
    for (const [x, z, w, d] of [
      [0, -0.44, 0.98, 0.1],
      [0, 0.44, 0.98, 0.1],
      [-0.44, 0, 0.1, 0.98],
      [0.44, 0, 0.1, 0.98],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), mat);
      bar.position.set(x, 0.06, z);
      g.add(bar);
    }
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.02;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 3.4, 4, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.rotation.y = Math.PI / 4;
    beam.position.y = 1.7;
    const rings = [0, 1, 2].map(() => {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      r.rotation.set(Math.PI / 2, 0, Math.PI / 4);
      g.add(r);
      return r;
    });
    const light = new THREE.PointLight(color, 4, 4, 2);
    light.position.y = 1;
    g.add(hole, beam, light);
    g.visible = false;
    g.userData = { rings, key: '', born: 0 };
    scene.add(g);
    return g;
  });

  // Mato
  const segGeo = new THREE.SphereGeometry(0.5, 24, 16);
  const palette = [];
  for (let i = 0; i < 12; i++) {
    const k = i / 11;
    const col = new THREE.Color().setHSL(0.36 + k * 0.16, 0.95, 0.5);
    palette.push(
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.28, metalness: 0.25 })
    );
  }
  const segs = [];
  function seg(i) {
    while (segs.length <= i) {
      const n = segs.length;
      const tri = n % 22;
      const m = new THREE.Mesh(segGeo, palette[tri < 11 ? tri : 22 - tri]);
      m.userData.vel = new THREE.Vector3();
      scene.add(m);
      segs.push(m);
    }
    return segs[i];
  }

  const head = new THREE.Group();
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x7dff5a,
    emissive: 0x39ff14,
    emissiveIntensity: 0.25,
    roughness: 0.25,
    metalness: 0.2,
  });
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 20), headMat));
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15 });
  const black = new THREE.MeshBasicMaterial({ color: 0x050505 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), white);
    eye.position.set(0.26 * s, 0.26, 0.4);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), black);
    pupil.position.set(0.3 * s, 0.29, 0.53);
    head.add(eye, pupil);
  }
  const headLight = new THREE.PointLight(0x58ff6a, 5, 6, 2);
  headLight.position.y = 1.2;
  head.add(headLight);
  head.userData.vel = new THREE.Vector3();
  scene.add(head);

  // Varjo näyttää, minkä ruudun yllä hyppäävä pää on.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.visible = false;
  scene.add(shadow);

  // Ruoka ja bonus
  const food = new THREE.Group();
  const foodCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({ color: 0xff3b7a, emissive: 0xff2a6d, emissiveIntensity: 1.3, flatShading: true })
  );
  const foodRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.035, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xff7ab0, transparent: true, opacity: 0.8 })
  );
  foodRing.rotation.x = Math.PI / 2;
  foodRing.position.y = -0.42;
  food.add(foodCore, foodRing, new THREE.PointLight(0xff2a6d, 6, 6, 2));
  food.position.y = 0.55;
  scene.add(food);

  const bonus = new THREE.Group();
  const bonusCore = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.3, 0.1, 72, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb400, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.2 })
  );
  bonus.add(bonusCore, new THREE.PointLight(0xffc400, 7, 7, 2));
  bonus.position.y = 0.7;
  bonus.visible = false;
  scene.add(bonus);

  // Esteet
  const rockGeo = new THREE.ConeGeometry(0.46, 1.25, 5);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x3a2466,
    emissive: 0x8a3cff,
    emissiveIntensity: 0.55,
    flatShading: true,
    roughness: 0.4,
    metalness: 0.5,
  });
  const rocks = [];

  // Hiukkaset
  const pPos = new Float32Array(MAX_PARTICLES * 3).fill(-999);
  const pCol = new Float32Array(MAX_PARTICLES * 3);
  const pVel = new Float32Array(MAX_PARTICLES * 3);
  const pBase = new Float32Array(MAX_PARTICLES * 3);
  const pLife = new Float32Array(MAX_PARTICLES);
  const pMax = new Float32Array(MAX_PARTICLES);
  let pNext = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 0.55,
      map: softDot(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  particles.frustumCulled = false;
  scene.add(particles);

  const tmpColor = new THREE.Color();
  function burst(x, z, color, count = 40, speed = 6) {
    tmpColor.set(color);
    for (let n = 0; n < count; n++) {
      const i = pNext;
      pNext = (pNext + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      const s = speed * (0.35 + Math.random() * 0.65);
      pPos.set([wx(x), 0.6, wz(z)], i * 3);
      pVel.set([Math.cos(a) * s * (1 - up * 0.5), 2 + up * speed, Math.sin(a) * s * (1 - up * 0.5)], i * 3);
      const tint = 0.7 + Math.random() * 0.6;
      pBase.set([tmpColor.r * tint, tmpColor.g * tint, tmpColor.b * tint], i * 3);
      pLife[i] = pMax[i] = 0.5 + Math.random() * 0.7;
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      const j = i * 3;
      if (pLife[i] <= 0) {
        pPos[j + 1] = -999;
        continue;
      }
      pVel[j + 1] -= 14 * dt;
      pPos[j] += pVel[j] * dt;
      pPos[j + 1] += pVel[j + 1] * dt;
      pPos[j + 2] += pVel[j + 2] * dt;
      if (pPos[j + 1] < 0.05) {
        pPos[j + 1] = 0.05;
        pVel[j + 1] *= -0.45;
      }
      const k = pLife[i] / pMax[i];
      pCol[j] = pBase[j] * k;
      pCol[j + 1] = pBase[j + 1] * k;
      pCol[j + 2] = pBase[j + 2] * k;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  // Tila
  let time = 0;
  let shakeAmount = 0;
  let wallFlash = 0;
  let exploding = false;
  let pulses = [];
  let headYaw = Math.PI / 2;
  const camTarget = new THREE.Vector3();
  let camDist = 30;
  let camElev = 1;
  let width = 1;
  let height = 1;

  // Pelaajan säätämä kuvakulma
  let userYaw = 0;
  let userTilt = 0;
  let userZoom = 1;
  try {
    const saved = JSON.parse(localStorage.getItem('mato3d.view') || 'null');
    if (saved) {
      userYaw = Number(saved.yaw) || 0;
      userTilt = Number(saved.tilt) || 0;
      userZoom = THREE.MathUtils.clamp(Number(saved.zoom) || 1, 0.4, 1.8);
    }
  } catch {}

  function orbit(dYaw, dTilt) {
    userYaw += dYaw;
    userTilt = THREE.MathUtils.clamp(camElev + userTilt + dTilt, 0.3, 1.48) - camElev;
  }
  function zoom(factor) {
    userZoom = THREE.MathUtils.clamp(userZoom * factor, 0.4, 1.8);
  }
  function resetView() {
    userYaw = userTilt = 0;
    userZoom = 1;
    saveView();
  }
  function saveView() {
    try {
      localStorage.setItem('mato3d.view', JSON.stringify({ yaw: userYaw, tilt: userTilt, zoom: userZoom }));
    } catch {}
  }
  // Montako neljänneskierrosta kamera on kääntynyt, ohjauksen sovittamista varten.
  const quarterTurns = () => ((Math.round(userYaw / (Math.PI / 2)) % 4) + 4) % 4;

  function resize() {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camElev = THREE.MathUtils.degToRad(camera.aspect < 1 ? 66 : 56);
    const halfBoard = size / 2 + 1;
    const fitW = (halfBoard * 1.1) / (tan * camera.aspect);
    const fitH = (halfBoard * Math.sin(camElev) * 1.5) / tan;
    camDist = Math.max(fitW, fitH);
  }

  function reset() {
    exploding = false;
    pulses = [];
    shakeAmount = 0;
    for (const r of rocks) scene.remove(r);
    rocks.length = 0;
    for (const g of portalMeshes) g.userData.key = '';
    for (const s of segs) {
      s.visible = false;
      s.rotation.set(0, 0, 0);
    }
    head.rotation.set(0, 0, 0);
    headYaw = Math.PI / 2;
    camTarget.set(0, 0, 0);
  }

  function explode() {
    exploding = true;
    shadow.visible = false;
    for (const m of [head, ...segs]) {
      if (!m.visible) continue;
      m.userData.vel.set((Math.random() - 0.5) * 9, 4 + Math.random() * 7, (Math.random() - 0.5) * 9);
    }
  }

  function render(dt, t, state, prev) {
    time += dt;
    const snake = state.snake;

    // Esteet ilmestyvät kasvaen
    while (rocks.length < state.rocks.length) {
      const r = state.rocks[rocks.length];
      const m = new THREE.Mesh(rockGeo, rockMat);
      m.position.set(wx(r.x), 0.62, wz(r.z));
      m.rotation.y = Math.random() * Math.PI;
      m.userData.born = time;
      scene.add(m);
      rocks.push(m);
    }
    for (const m of rocks) {
      const k = Math.min(1, (time - m.userData.born) * 2.5);
      const e = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(e);
      m.rotation.y += dt * 0.4;
    }

    if (exploding) {
      for (const m of [head, ...segs]) {
        if (!m.visible) continue;
        const v = m.userData.vel;
        v.y -= 22 * dt;
        m.position.addScaledVector(v, dt);
        if (m.position.y < 0.45) {
          m.position.y = 0.45;
          v.y *= -0.5;
          v.x *= 0.8;
          v.z *= 0.8;
        }
        m.rotation.x += v.z * dt;
        m.rotation.z -= v.x * dt;
      }
    } else {
      pulses = pulses.filter((p) => (p.pos += dt * 26) < snake.length + 4);
      for (let i = 0; i < snake.length; i++) {
        const cur = snake[i];
        const old = prev[Math.min(i, prev.length - 1)];
        // Portaalissa pala kutistuu sisäänmenoon askeleen alkupuolella ja kasvaa ulostulosta loppupuolella.
        let x;
        let z;
        let warpScale = 1;
        const w = cur.warp;
        if (w && (old.x !== cur.x || old.z !== cur.z)) {
          const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
          const fx = t < 0.5 ? old.x : w.ox;
          const fz = t < 0.5 ? old.z : w.oz;
          const tx = t < 0.5 ? w.ix : cur.x;
          const tz = t < 0.5 ? w.iz : cur.z;
          x = wx(fx + (tx - fx) * k);
          z = wz(fz + (tz - fz) * k);
          warpScale = 0.12 + 0.88 * (t < 0.5 ? 1 - k : k);
        } else {
          x = wx(old.x + (cur.x - old.x) * t);
          z = wz(old.z + (cur.z - old.z) * t);
        }
        const taper = 1 - 0.38 * Math.pow(i / Math.max(8, snake.length), 1.5);
        let bump = 0;
        for (const p of pulses) bump += 0.5 * Math.exp(-((i - p.pos) ** 2) / 2.2);
        // Hyppykaari. Ruutu on joko maassa tai ilmassa, ja pala nousee ja laskee niiden välillä.
        const a0 = old.air ? 1 : 0;
        const u = a0 + ((cur.air ? 1 : 0) - a0) * t;
        const lift = Math.sin((u * Math.PI) / 2) * 1.5;
        const wobble = Math.sin(time * 6 - i * 0.7) * 0.03 + lift;
        if (i === 0) {
          shadow.visible = lift > 0.05;
          shadow.position.set(x, 0.03, z);
          shadow.material.opacity = 0.2 + 0.4 * Math.min(1, lift);
          head.position.set(x, 0.62 + wobble, z);
          head.scale.setScalar((1 + bump * 0.5 + lift * 0.22) * warpScale);
        } else {
          const m = seg(i);
          m.visible = true;
          m.position.set(x, 0.5 + wobble, z);
          m.scale.setScalar((taper + bump + lift * 0.22) * warpScale);
        }
      }
      for (let i = snake.length; i < segs.length; i++) segs[i].visible = false;
      if (segs[0]) segs[0].visible = false;

      if (snake.length > 1) {
        const a = snake[0];
        const b = prev[0];
        const dx = a.warp ? a.x - a.warp.ox : a.x - b.x;
        const dz = a.warp ? a.z - a.warp.oz : a.z - b.z;
        if (dx || dz) {
          const target = Math.atan2(dx, dz);
          let diff = target - headYaw;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          headYaw += diff * Math.min(1, dt * 18);
        }
        head.rotation.y = headYaw;
      }
    }

    // Ruoka ja bonus
    if (state.food) {
      food.visible = true;
      food.position.set(wx(state.food.x), 0.6 + Math.sin(time * 3) * 0.12, wz(state.food.z));
      foodCore.rotation.x = time * 1.3;
      foodCore.rotation.y = time * 1.9;
      const r = 1 + Math.sin(time * 4) * 0.18;
      foodRing.scale.set(r, r, 1);
      foodRing.position.y = -food.position.y + 0.06;
    } else {
      food.visible = false;
    }
    if (state.bonus) {
      const low = state.bonus.ttl < 14;
      bonus.visible = !low || Math.floor(time * 9) % 2 === 0;
      bonus.position.set(wx(state.bonus.x), 0.75 + Math.sin(time * 4) * 0.15, wz(state.bonus.z));
      bonusCore.rotation.y = time * 2.5;
      bonusCore.rotation.x = time * 1.1;
    } else {
      bonus.visible = false;
    }

    // Seinän aukot ja portaalit
    if (builtGates !== state.gates.length) buildWalls(state.gates);
    for (const gm of gateMats) gm.opacity = 0.65 + 0.35 * Math.sin(time * 5);
    portalMeshes.forEach((g, i) => {
      const p = state.portals[i];
      g.visible = !!p;
      if (!p) return;
      const k = p.x + ',' + p.z;
      if (g.userData.key !== k) {
        g.userData.key = k;
        g.userData.born = time;
        g.position.set(wx(p.x), 0, wz(p.z));
      }
      const e = Math.min(1, (time - g.userData.born) * 2);
      g.scale.setScalar(1 - Math.pow(1 - e, 3));
      // Kehykset nousevat pilaria pitkin ja haihtuvat ylhäällä.
      g.userData.rings.forEach((r, j) => {
        const u = (time * 0.6 + j / 3 + i * 0.17) % 1;
        r.position.y = 0.15 + u * 3.1;
        r.material.opacity = 0.9 * (1 - u);
      });
    });

    // Seinien välähdys
    wallFlash = Math.max(0, wallFlash - dt * 1.6);
    wallMat.emissive.copy(wallBase).lerp(wallHit, wallFlash);
    wallMat.emissiveIntensity = 0.95 + wallFlash * 2.5 + Math.sin(time * 2) * 0.1;

    updateParticles(dt);
    stars.rotation.y += dt * 0.006;

    // Kamera seuraa päätä kevyesti
    // Lähennetty kamera seuraa päätä tiiviimmin, jotta mato pysyy kuvassa.
    const follow = Math.min(1, 0.22 + Math.max(0, 1 - userZoom) * 1.4);
    if (!exploding) {
      camTarget.x += (head.position.x * follow - camTarget.x) * Math.min(1, dt * 3);
      camTarget.z += (head.position.z * follow - camTarget.z) * Math.min(1, dt * 3);
    }
    shakeAmount = Math.max(0, shakeAmount - dt * 2.2);
    const sh = shakeAmount * shakeAmount;
    const yaw = userYaw + Math.sin(time * 0.25) * 0.008;
    const elev = THREE.MathUtils.clamp(camElev + userTilt, 0.3, 1.48);
    const dist = camDist * userZoom;
    camera.position.set(
      camTarget.x + Math.sin(yaw) * Math.cos(elev) * dist + (Math.random() - 0.5) * sh,
      Math.sin(elev) * dist + (Math.random() - 0.5) * sh,
      camTarget.z + Math.cos(yaw) * Math.cos(elev) * dist + (Math.random() - 0.5) * sh
    );
    camera.lookAt(camTarget.x, 0, camTarget.z);

    composer.render();
  }

  const v = new THREE.Vector3();
  function project(x, z) {
    v.set(wx(x), 1, wz(z)).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  }

  resize();

  return {
    resize,
    reset,
    render,
    burst,
    explode,
    project,
    orbit,
    zoom,
    resetView,
    saveView,
    quarterTurns,
    pulse: () => pulses.push({ pos: 0 }),
    shake: (a) => (shakeAmount = Math.max(shakeAmount, a)),
    flashWalls: (a = 1) => (wallFlash = a),
  };
}
