// node tests/road-pedestrians-render.cjs ./three.min.js
// Exercise the real r128 instance buffers without a GPU or a saved town.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const THREE=require(path.resolve(process.argv[2]||'three.min.js'));
assert.equal(THREE.REVISION,'128');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const game=read('game.js');
const parts=game.slice(game.indexOf('function modelParts('),game.indexOf('// Static structures share'));
const source=['road-designs.js','road-pedestrians.js','road-traffic.js'].map(read).join('\n');
const {TownTraffic,modelParts}=vm.runInNewContext(source+'\n'+parts+'\n({TownTraffic,modelParts})',{THREE});
const scene=new THREE.Scene(),cols=32,size=.55;
const tiles=Array.from({length:cols*cols},(_,i)=>new THREE.Vector3(i%cols*size,0,Math.floor(i/cols)*size));
const tracked=new Set(),focus={track(mesh,id){assert.equal(id,'road');tracked.add(mesh)}};
const traffic=TownTraffic.create(scene,tiles,cols,size,modelParts,focus);
const road={id:'road'},grid=tiles.map((_,i)=>i%cols%3===0||Math.floor(i/cols)%4===0?road:null);
let clock=0;
function check(map,population,walkers,cars){
  if(map)traffic.rebuild(map,population);
  else traffic.setPopulation(population);
  traffic.tick(.03,clock+=.03);
  const legs=scene.getObjectByName('walkers-legs');
  const before=legs.instanceMatrix.array.slice();
  for(let i=0;i<25;i++)traffic.tick(.03,clock+=.03);
  assert.equal(scene.children.length,7);
  for(const mesh of scene.children){
    assert.ok(tracked.has(mesh));
    const count=mesh.name.startsWith('traffic-')?cars:walkers;
    assert.equal(mesh.count,/legs|arms/.test(mesh.name)?2*count:count);
    assert.equal(mesh.visible,count>0);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    if(!/legs|trim/.test(mesh.name)){
      assert.ok(mesh.instanceColor.count>=mesh.count);
      assert.ok(mesh.instanceColor.array.slice(0,mesh.count*3).every(c=>Number.isFinite(c)&&c>0));
    }
  }
  if(walkers){
    assert.notDeepEqual(before,legs.instanceMatrix.array);
    assert.notDeepEqual(legs.instanceMatrix.array.slice(0,16),legs.instanceMatrix.array.slice(16,32));
  }
}
check([road,road],5,1,1);
check(grid,0,0,0);
check(null,5,2,3);
check(null,8,3,6);
check(null,1000,32,54);
check(null,5000,48,108);
check(null,0,0,0);
check(null,100,10,18);
check([],100,0,0);
check([road,road],100,1,1);
check(grid,5000,48,108);
console.log('Three.js r128: walking animation, traffic and colour buffers passed.');
