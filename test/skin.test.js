import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSkin } from '../src/skin.js';

function anchor(x,y,z) {
  return {position:new THREE.Vector3(x,y,z),scale:new THREE.Vector3(1,1,1)};
}

test('Iho säilyttää muotonsa hypyssä, käännöksessä ja kasvun kaksoispisteessä', () => {
  const skin=createSkin();
  const head=anchor(0,0,0);
  const body=[head,anchor(1,0,0),anchor(1,1.5,1),anchor(2,0,1),anchor(2,0,1)];
  const mesh=skin.draw(head,body,body.length,0);
  const {position,normal}=mesh.geometry.attributes;
  const p=new THREE.Vector3(),v=new THREE.Vector3();
  const { count }=mesh.geometry.drawRange;
  const used=1+Math.max(...mesh.geometry.index.array.slice(0,count));
  for (let i=0;i<used;i++) {
    p.fromBufferAttribute(position,i);
    v.fromBufferAttribute(normal,i);
    assert.ok(Number.isFinite(p.length()));
    assert.ok(Math.abs(v.length()-1)<0.001);
  }
  assert.ok(p.distanceTo(body.at(-1).position)<0.001);
  assert.equal(skin.draw(head,body,3,1),mesh);
  assert.ok(mesh.geometry.drawRange.count<count);
  assert.throws(()=>skin.draw(head,body,17,0));
});

test('Vartalon pinnan kolmiot osoittavat ulospäin', () => {
  const points=[anchor(0,0,0),anchor(1,0,0),anchor(2,0,0)];
  const {geometry:g}=createSkin().draw(points[0],points,3,0);
  const tri = [...g.index.array.slice(0,3)].map(i=>new THREE.Vector3().fromBufferAttribute(g.attributes.position,i));
  const n=THREE.Triangle.getNormal(...tri,new THREE.Vector3());
  assert.ok(n.dot(new THREE.Vector3().fromBufferAttribute(g.attributes.normal,0))>0.8);
});
