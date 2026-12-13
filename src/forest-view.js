import * as THREE from 'three';
import { activeTarget, distance, exitOpen, missions, randomStream } from './forest.js';

// Maaston värit, reunametsän varjot ja latvukset, sammal sekä kukinnon hehku.
export const biomes = [
  [0x163e31, 0x051f1b, 0x287954, 0x78b55a, 0xffdf83],
  [0x402920, 0x251919, 0x9d4827, 0xdb9040, 0xffcf72],
  [0x123641, 0x091e2c, 0x237078, 0x75b6a1, 0x80f6ff],
  [0x191738, 0x0b102c, 0x403b86, 0x7067ab, 0xffec93],
  [0x392136, 0x24172b, 0x8e3452, 0xe27465, 0xffcba5],
];

export function forestView(scene) {
  const root = new THREE.Group();
  scene.add(root);
  root.visible = false;
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const solid = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  const unlit = new THREE.MeshBasicMaterial();
  const batches = [];
  function batch(geometry, max, material = solid) {
    const mesh = new THREE.InstancedMesh(geometry, material, max);
    mesh.frustumCulled = false;
    mesh.count = 0;
    root.add(mesh);
    batches.push(mesh);
    return (x,y,z,w,h,d,c,rot=0,tilt=0) => {
      if (mesh.count === max) throw new RangeError('Liikaa metsäesineitä');
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.rotation.set(tilt, rot, 0, 'YXZ');
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count,transform.matrix);
      mesh.setColorAt(mesh.count++,color.set(c));
    };
  }
  const rock = () => new THREE.IcosahedronGeometry(0.5,0);
  const post = () => new THREE.CylinderGeometry(0.45,0.5,1,8);
  const cone = () => new THREE.ConeGeometry(0.5,1,7);
  const ring = () => new THREE.TorusGeometry(0.44,0.062,6,24);
  const box = () => new THREE.BoxGeometry(1,1,1);
  const trunk = batch(post(),500);
  const crown = batch(cone(),750);
  const ground = batch(box(),500);
  const grass = batch(rock(),1200);
  const rim = batch(post(),220,unlit);
  const stump = batch(post(),140);
  const spikes = batch(cone(),150,unlit);
  const fruit = batch(rock(),130,unlit);
  const loop = batch(ring(),80,unlit);
  const blocks = batch(box(),160,unlit);
  const glint = batch(rock(),310,unlit);
  const shadow = batch(post(),200,unlit);
  const TAU = Math.PI*2;
  const half = 9.5;
  let previous, staticCounts, motes;
  function refresh(start=0) {
    for (const mesh of batches.slice(start)) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function build(s) {
    const [base,dark,leaf,moss] = biomes[s.level-1];
    const rnd = randomStream(s.roomSeed ^ 0x6219a);
    for (const mesh of batches) mesh.count=0;
    const mix = (a,b,f) => new THREE.Color(a).lerp(new THREE.Color(b),f).getHex();
    ground(0,-0.72,0,96,1,96,dark);
    // Matalat mättäät jättävät ruudukon näkyviin pelaajan valitsemasta kulmasta.
    for (let x=0;x<20;x++) for (let z=0;z<20;z++) {
      const t = (Math.sin(x*0.52+s.room) + Math.cos(z*0.8+x*0.19) + 2)/4;
      ground(x-half,0.008,z-half,0.965,0.012,0.965,mix(base,moss,t*0.065+rnd()*0.03),0);
      if (rnd()<0.45) {
        const gx=x-half+0.33, gz=z-half+0.35;
        grass(gx,0.036,gz,0.18,0.05,0.10,mix(base,moss,0.26),rnd()*TAU);
      }
    }
    for (let i=0;i<220;i++) {
      const direction = TAU*rnd();
      const dx = Math.cos(direction), dz = Math.sin(direction);
      const gap = rnd()*10;
      const radius = (11.4+gap)/Math.max(Math.abs(dx),Math.abs(dz));
      const x = radius*dx, z = radius*dz;
      const h = Math.min(1.6+gap*0.45, 1.65+rnd()*4.4);
      const tint = mix(leaf,dark,rnd()*0.6);
      trunk(x,h*0.19-0.18,z,0.42,h*0.5,0.42,0x56372e);
      for (let j=0;j<3;j++) {
        const w = h*(0.62-0.12*j);
        crown(x,h*(0.37+j*0.21)-0.18,z,w,h*0.5,w,mix(tint,moss,0.09*j),direction);
      }
      grass(x,-0.11,z,2.4,0.92,2.4,mix(leaf,dark,0.56),direction);
    }
    for (let i=0;i<350;i++) {
      const x = rnd()*30-15, z = rnd()*30-15;
      if (Math.max(Math.abs(x),Math.abs(z))<10.4) continue;
      grass(x,0,z,0.5,0.6,0.35,mix(leaf,moss,rnd()),rnd()*TAU);
    }
    motes = Array.from({length:94},()=>({ x:rnd()*32-16, z:rnd()*30-15, t:rnd()*TAU }));
    staticCounts=batches.map(m=>m.count);
    refresh();
  }

  function draw(s,time) {
    root.visible = !!s.forest;
    if (!root.visible) return;
    if (s !== previous) {
      previous=s;
      build(s);
    }
    const [base,dark,leaf,moss,light] = biomes[s.level-1];
    const wave = 0.5+0.5*Math.sin(time*3.2);
    const head = s.snake[0];
    batches.forEach((m,i)=>{m.count=staticCounts[i];});
    for (const item of s.rocks) {
      if (item.cleared) continue;
      const x=item.x-half, z=item.z-half;
      const twist = (x*29+z*13)%TAU;
      if (item.terrain === 'water') {
        blocks(x,0.04,z,0.98,0.06,0.98,0x095174);
        glint(x+0.08*Math.sin(time+twist),0.09,z,0.53,0.04,0.09,0x4ab3c4);
        spikes(x,0.26,z,0.53,0.53,0.48,0x30798b,twist);
      } else if (item.terrain === 'thorn') {
        rim(x,0.07,z,0.96,0.1,0.96,0x891431);
        for (let i=-1;i<=1;i++) spikes(x+i*0.25,0.38,z,0.42,0.95-0.34*Math.abs(i),0.48,0xff463d,twist);
      } else if (item.terrain === 'pine') {
        stump(x,0.21,z,0.4,0.42,0.4,0x6a4830);
        spikes(x,0.66,z,0.98,0.92,0.98,leaf,twist);
        spikes(x,1.05,z,0.78,0.84,0.78,moss,twist);
      } else {
        stump(x,0.36,z,0.94,0.72,0.94,0x92533c,twist);
        rim(x,0.74,z,0.79,0.05,0.79,0xc17f4b,twist);
        glint(x,0.78,z,0.42,0.04,0.42,0x825037);
      }
    }
    const ringAt = (x,z,c,w=1) => loop(x,0.08,z,w,w,w,c,0,Math.PI/2);
    const shade = (x,z) => shadow(x,0.03,z,0.85,0.01,0.85,dark);
    const bob = (x,z) => 0.55 + 0.075*Math.sin(time*3+x+z);
    for (const p of s.berries) {
      const x=p.x-half, z=p.z-half, y=bob(x,z);
      shade(x,z);
      fruit(x,y,z,0.72,0.78,0.72,0xff3060,time);
      fruit(x+0.13,y+0.36,z,0.42,0.17,0.23,0x84f347,-0.6);
      glint(x-0.12,y+0.14,z+0.24,0.14,0.16,0.14,0xffd5ec);
    }
    if (!s.treasureFound && !s.treasureSpent) {
      const x=s.treasure.x-half, z=s.treasure.z-half, y=bob(x,z);
      ringAt(x,z,0xfbad36,0.92);
      fruit(x,y,z,0.62,0.82,0.62,0xffc12d,time);
      rim(x,y+0.24,z,0.68,0.22,0.68,0xb86723,time);
      glint(x+0.06,y+0.39,z,0.14,0.27,0.14,0xffdf65);
    }
    for (const k of s.keys) {
      if (k.done) continue;
      const x=k.x-half,z=k.z-half,y=bob(x,z);
      shade(x,z);
      loop(x-0.23,y,z,0.54,0.54,0.54,0xffdf40,0,-0.92);
      blocks(x+0.14,y,z,0.64,0.13,0.13,0xffdf40);
      blocks(x+0.36,y-0.08,z+0.09,0.12,0.28,0.15,0xffdf40,0,0.5);
    }
    const icon = missions[s.task].icon;
    const active = activeTarget(s);
    for (const [i,p] of s.targets.entries()) {
      if (p.done || icon==='thorn' || (s.task==='spring' && s.cargo===i+1)) continue;
      const x=p.x-half,z=p.z-half,y=bob(x,z);
      if (active === p && !(s.task==='lights' && s.cargo===3)) {
        ringAt(x,z,0xffd94e,1.42+0.18*wave);
        for (let j=0;j<4;j++) {
          const a=time*1.6+j*TAU/4;
          glint(x+0.62*Math.sin(a),0.34,z+0.62*Math.cos(a),0.19,0.26,0.19,0xffdd64);
        }
      }
      if (icon==='firefly') {
        const near=distance(p,head)<=6;
        if (!near) {
          if (Math.sin(time*2.7+i*2.3)>0.58) glint(x,y,z,0.24,0.22,0.24,light);
          continue;
        }
        glint(x,y,z,0.56,0.66,0.56,0xfff986);
        for (const d of [-1,1]) glint(x+d*0.25,y+0.12,z,0.37,0.15,0.38,0xcabaff,d*time*14);
        ringAt(x,z,light,0.74);
      } else if (icon==='lock') {
        loop(x,y+0.22,z,0.65,0.68,0.64,0x99deff,0,-0.56);
        blocks(x,y,z,0.72,0.52,0.4,0x5782ff,0,-0.56);
        blocks(x,y+0.1,z+0.2,0.13,0.24,0.12,0x192442,0,-0.56);
        ringAt(x,z,0x689fff);
      } else if (icon==='drop') {
        ringAt(x,z,0x5eafff);
        fruit(x,y,z,0.7,0.7,0.7,0x29baff);
        spikes(x,y+0.26,z,0.56,0.62,0.56,0x40dafa);
        glint(x-0.14,y+0.09,z+0.22,0.15,0.23,0.15,0xffffff);
      } else if (icon==='flower') {
        shade(x,z);
        for (let j=0;j<6;j++) {
          const a=j*TAU/6;
          fruit(x+0.29*Math.sin(a),y,z+0.29*Math.cos(a),0.31,0.24,0.52,0xfff4de,a);
        }
        fruit(x,y+0.11,z,0.43,0.28,0.43,0xffaa23);
      } else if (icon==='seed') {
        ringAt(x,z,0xeeaf83,0.87);
        fruit(x,y,z,0.53,0.88,0.57,0xb76136,0,0.6);
        glint(x-0.11,y+0.21,z+0.18,0.17,0.46,0.17,0xffc391,0,0.6);
      } else {
        ringAt(x,z,0x98ff69);
        blocks(x,0.4,z,0.12,0.73,0.12,0x8ef65c);
        for (const d of [-1,1]) fruit(x+d*0.23,y+0.14*d,z,0.61,0.31,0.44,0xa0ff58,d*0.6);
      }
    }
    if (['spring','nectar','lights'].includes(s.task)) {
      const x=s.center.x-half, z=s.center.z-half, c=s.task==='spring' ? 0x74edff : 0xffcf52;
      ringAt(x,z,c,1.65);
      ringAt(x,z,c,1.1);
      if (s.task==='spring') {
        rim(x,0.14,z,1.15,0.22,1.15,0x448de4);
        ringAt(x,z,0xffffff,0.62);
      } else {
        const width=s.task==='lights'?0.68:1.04;
        rim(x,0.48,z,width,0.66,width,c);
        rim(x,0.86,z,width+0.09,0.16,width+0.09,0x985938);
        loop(x,1.02,z,0.49,0.52,0.49,0xffdb75);
      }
    }
    const x=s.exit.x-half, z=s.exit.z-half;
    const unlocked=exitOpen(s);
    const c=unlocked ? 0x74ffad : 0x727d94;
    ringAt(x,z,c,unlocked ? 1.4+wave*0.3 : 1);
    loop(x,0.83,z,1.64,1.64,1.64,c,0,-0.46);
    if (!unlocked) {
      blocks(x,0.85,z,1.27,0.13,0.12,c);
    } else {
      for (let i=0;i<6;i++) glint(x+0.29*Math.sin(i),0.2+((time+i*0.37)%2),z,0.15,0.25,0.15,c);
    }
    for (const p of motes) {
      const scale=0.04+0.06*(1+Math.sin(time*1.6+p.t));
      glint(p.x+0.35*Math.sin(time+p.t),1+0.6*Math.cos(time+p.t),p.z,scale,scale,scale,light);
    }
    // Kannettu esine näkyy pään yläpuolella.
    if (s.cargo) glint(head.x-half,1.58+wave*0.14,head.z-half,0.43,0.43,0.43,s.task==='spring'?0x71eaff:light);
    refresh(4);
  }
  return {draw, root};
}
