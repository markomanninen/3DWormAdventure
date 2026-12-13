import * as THREE from 'three';

// Yhtenäinen iho seuraa samoja ankkureita kuin ruudukon törmäykset.
// Kaaren pituus vaihtelee: hypyssä naapurit ovat eri korkeuksilla ja
// kasvava häntä alkaa kahdesta samassa pisteessä olevasta palasta.
const sides = 12;
const slices = 5;
const V = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const tau = 2*Math.PI;

export function createSkin(maxLength = 16) {
  const capacity = (maxLength-1)*slices + 1;
  const geometry = new THREE.BufferGeometry();
  const attr = () => new THREE.BufferAttribute(new Float32Array(capacity*sides*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  const position = attr(), normal = attr(), color = attr();
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);
  geometry.setAttribute('color',color);
  const triangles = [];
  for (let i=0; i<capacity-1; i++) {
    for (let j=0; j<sides; j++) {
      const a=i*sides+j, b=i*sides+(j+1)%sides;
      triangles.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  geometry.setIndex(triangles);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.39, metalness: 0.06, emissive: 0x073624,
  });
  const mesh = new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.visible=false;
  const points=Array.from({ length:capacity },()=>new V());
  const dir=new V(), top=new V(), side=new V(), v=new V(), slopeA=new V(), slopeB=new V();
  const green=new THREE.Color(0x87ed47), aqua=new THREE.Color(0x0cf7c6);
  const pigment=new THREE.Color(), tint=new THREE.Color();
  const circle=Array.from({length:sides},(_,i)=>[Math.cos(tau*i/sides),Math.sin(tau*i/sides)]);

  function draw(head, segments, count, time) {
    if (count > maxLength || count < 2) throw new RangeError('Virheellinen madon pituus');
    mesh.visible = true;
    const anchor = i => i <= 0 ? head : segments[Math.min(i,count-1)];
    const last = (count-1)*slices;
    geometry.setDrawRange(0,last*sides*6);
    // Kuutiollinen Hermite-käyrä pitää risteyksessä käännöksen oikealla ruudulla.
    for (let i=0;i<count-1;i++) {
      const a = anchor(i).position, b = anchor(i+1).position;
      const length = a.distanceTo(b);
      slopeA.subVectors(b,anchor(i-1).position).multiplyScalar(0.42).clampLength(0,length);
      slopeB.subVectors(anchor(i+2).position,a).multiplyScalar(0.42).clampLength(0,length);
      for (let j=0; j<slices; j++) {
        const t=j/slices, u=1-t;
        points[i*slices+j].copy(a).lerp(b,t*t*(3-2*t))
          .addScaledVector(slopeA,t*u*u).addScaledVector(slopeB,-t*t*u);
      }
    }
    points[last].copy(anchor(count-1).position);
    top.set(0,1,0);
    for (let i=0; i<=last; i++) {
      const p=points[i], distance=i/slices, u=i/last;
      dir.subVectors(points[Math.min(last,i+1)],points[Math.max(0,i-1)]);
      if (dir.lengthSq()<1e-8) dir.subVectors(p,points[Math.max(0,i-slices-1)]);
      if (dir.lengthSq()<1e-8) dir.set(-1,0,0);
      dir.normalize();
      // Siirrä poikkileikkauksen kehys edellisestä pisteestä kiertymättä.
      side.crossVectors(dir,top);
      if (side.lengthSq()<1e-8) side.set(1,0,0).cross(dir);
      side.normalize();
      top.crossVectors(side,dir).normalize();
      const a=anchor(Math.floor(distance)), b=anchor(Math.floor(distance)+1);
      const size=THREE.MathUtils.lerp(a.scale.x,b.scale.x,distance%1);
      const cap = Math.sqrt(clamp((last-i)/3,0,1));
      const radius = (0.454 + 0.02*Math.cos(distance*tau) + 0.008*Math.sin(time*5-distance*3))*size*cap;
      tint.copy(green).lerp(aqua,u);
      for (let j=0;j<sides;j++) {
        const [c,s] = circle[j], ix=i*sides+j;
        v.copy(top).multiplyScalar(c).addScaledVector(side,s);
        position.setXYZ(ix,p.x+v.x*radius,p.y+v.y*radius,p.z+v.z*radius);
        if (cap<1) v.addScaledVector(dir,1-cap).normalize();
        normal.setXYZ(ix,v.x,v.y,v.z);
        pigment.copy(tint).multiplyScalar(j===0 ? 1.28 : c < -0.3 ? 0.58 : 1);
        color.setXYZ(ix,pigment.r,pigment.g,pigment.b);
      }
    }
    position.needsUpdate=normal.needsUpdate=color.needsUpdate=true;
    return mesh;
  }
  return {mesh,draw};
}
