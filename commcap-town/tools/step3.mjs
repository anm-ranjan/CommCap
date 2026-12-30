import assert from 'node:assert/strict';
import * as Core from '../js/core.js';
import { makeTown } from '../js/town.js';
import { makeTraffic } from '../js/traffic.js';
import { faceOf } from '../js/faces.js';
import { pickFigure } from '../js/godot.js';
import { makeCamera } from '../js/camera.js';

await Core.ready;
const town = makeTown(9), S = Core.newGame(town,9,'calm','market');
const camera = makeCamera({ clientWidth:390, clientHeight:844 }, { addEventListener() {} }, town, {});
const [x,y,z] = camera.to;
const actor = { x,y,z,height:.55 }, empty = { lots:[] };
const pick = (figures, dx=0, scene=empty) => pickFigure(camera, scene, () => ({kind:'flats'}), figures,195+dx,422);
assert.equal(pick([actor]),null);
camera.eye.d = 20;
camera.follow(0);
assert.equal(pick([actor],16),actor);
assert.equal(pick([actor],17),null);
const behind = { x:x+(x-camera.from[0])*.1, y:y+(y-camera.from[1])*.1, z:z+(z-camera.from[2])*.1, height:.55 };
assert.equal(pick([behind,actor]),actor);
const block = { x:(camera.from[0]+x)/2, y:(camera.from[1]+y)/2, z:(camera.from[2]+z)/2, ux:1,uz:0,w:2,d:2,lo:0 };
assert.equal(pick([actor],0,{lots:[block]}),null);
assert.equal(pick([{...actor, height:.01}]),null);
if (process.argv.includes('time')) {
  const people = town.lots.slice(0,149).map(b=>({...b,height:.55})).concat(actor);
  const t = performance.now();
  for(let i=0;i<1000;i++) pick(people,0,town);
  console.log('Pick ms', (performance.now()-t)/1000);
}
console.log('Picking PASS');

for (const seed of [7,9,52]) {
  const T = makeTown(seed), a = makeTraffic(T,{}), b = makeTraffic(T,{});
  const state = {...S, life:{drive:.4}, tram:true, bridge:{open:true,shut:0}, strike:{at:'mill'},over2:8};
  let min=Infinity, jump=0, prev=a.cars(state);
  for (let i=0;i<20000;i++) {
    state.bridge.shut = i%5000 < 2500 ? 1 : 0;
    state.tram = i<10000;
    a.tick(state,1/30); b.tick(state,1/30);
    const cars=a.cars(state);
    assert.deepEqual(cars,b.cars(state));
    for (const [j,c] of cars.entries()) {
      jump=Math.max(jump,Math.hypot(c.x-prev[j].x,c.y-prev[j].y,c.z-prev[j].z));
      for(let k=0;k<j;k++) {
        const d=cars[k];
        if(Math.cos(c.ry-d.ry)>0) min=Math.min(min,Math.hypot(c.x-d.x,c.z-d.z));
      }
    }
    prev=cars;
  }
  console.log('Traffic',seed,'minimum',min,'maximum step',jump);
  assert(min>=1 && jump<=.3);
  for(const list of Object.values(a.rally(state))) assert.equal(new Set(list.map(p=>[p.x,p.z].join())).size,list.length);
}
console.log('Traffic PASS');

const h = S.households.list.find(h=>!h.speaks && h.kids.length && h.group!=='tomas');
for(const [trust,mood] of [[37,0],[38,1],[49,1],[50,2],[61,2],[62,3]]) assert.equal(faceOf(S,h,trust).mood,mood);
const age=faceOf(S,h).age;
assert(age>=Math.max(...h.kids)+22 && age<=Math.max(...h.kids)+38);
assert.equal(faceOf(S,{...h,kids:[]}).age,age);
assert.equal(faceOf(S,{...h,with:77}).shape,faceOf(S,{...h,id:77,guest:h.id}).shape);
let high=0;
do {
  const lives=Core.lives(S);
  let worst=-1, concern=0;
  for(const family of S.households.list) {
    const f=faceOf(S,family), pain=lives.get(family.id).pain;
    assert.deepEqual(f,faceOf(S,family));
    assert(Number.isFinite(f.age) && [0,1,2].includes(f.shape));
    assert.equal(f.worry,Math.min(1,Math.max(0,(pain-50)/100)));
    if(pain>worst) { worst=pain; concern=f.worry; }
  }
  assert.equal(concern,Math.max(...S.households.list.map(h=>faceOf(S,h).worry)));
  high=Math.max(high,worst);
  if(S.over || S.week>=1536) break;
  Core.step(S);
} while(true);
console.log('Faces PASS through week',S.week,'peak pain',high);
