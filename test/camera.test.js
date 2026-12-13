import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { forestDistance } from '../src/camera.js';

for (const [w,h] of [[320,568],[390,844],[844,390],[568,320],[768,1024],[1280,720],[1920,1080]]) {
  test(`Metsän reunat säilyvät näkyvissä ${w}×${h}`, () => {
    const camera = new PerspectiveCamera(50,w/h,0.1,1200);
    for (let i=0; i<24; i++) {
      const yaw = i*Math.PI/12;
      for (const elev of [0.3,0.98,1.15,1.48]) {
        const r = forestDistance(20,w,h,camera.fov,yaw,elev);
        camera.position.set(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev)).multiplyScalar(r);
        camera.lookAt(0,0,0);
        camera.updateMatrixWorld();
        for (const x of [-10.3,10.3]) for (const z of [-10.3,10.3]) for (const y of [0,1.6]) {
          const p = new Vector3(x,y,z).project(camera);
          assert.ok(Math.abs(p.x)<0.96);
          const pixel = (1-p.y)*h/2;
          assert.ok(pixel>68 && pixel<h-(h<=500?30:63));
        }
      }
    }
  });
}
