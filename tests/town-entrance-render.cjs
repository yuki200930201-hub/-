// node tests/town-entrance-render.cjs /path/to/three.min.js (Three.js r128)
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const THREE=require(path.resolve(process.argv[2]||'three.min.js'));
assert.equal(THREE.REVISION,'128');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const game=read('game.js');
const parts=game.slice(game.indexOf('function modelParts('),game.indexOf('// Static structures share'));
let seed=17;
const scripts=['road-designs.js','road-pedestrians.js','road-traffic.js','town-entrance.js'];
const {TownEntrance,TownTraffic,modelParts}=vm.runInNewContext(
  scripts.map(read).join('\n')+'\n'+parts+'\n({TownEntrance,TownTraffic,modelParts})',
  {THREE,Math:Object.assign(Object.create(Math),{random:()=>((seed=seed*16807%2147483647)/2147483647)})});

const scene=new THREE.Scene(),tracked=new Set();
const view=TownEntrance.create(scene,1,modelParts,{track(m,id){assert.equal(id,'road');tracked.add(m);}});
const group=scene.getObjectByName('town-entrance');
const crossing=scene.getObjectByName('coastal-interchange');
const paint=scene.getObjectByName('highway-paint'),details=scene.getObjectByName('highway-trim');
for(const mesh of [group,paint,details])assert.ok(tracked.has(mesh));
assert.equal(paint.count,48);
assert.equal(paint.count,details.count);
assert.ok(paint.instanceColor.array.slice(0,paint.count*3).every(v=>Number.isFinite(v)&&v>0));
const geometry=crossing.geometry;
geometry.computeBoundingBox();
assert.equal(geometry.boundingBox.max.z,0);
for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite));

// There must be two navigable levels under the flyover and open water
// inside the loop. Probe the actual triangles before adding the map offset.
crossing.updateMatrixWorld(true);
function heights(x,n){
  const ray=new THREE.Raycaster(new THREE.Vector3(x,6,-n),new THREE.Vector3(0,-1,0));
  return ray.intersectObject(crossing,false).map(hit=>hit.point.y);
}
for(const n of [5.25,6.55]){
  const y=heights(.16,n);
  assert.ok(y.some(v=>v>.3&&v<.4)&&y.some(v=>v>1.15));
}
assert.equal(heights(2.35,9.5).length,0);
assert.equal(heights(-3,3).length,0);
assert.ok(heights(0,.1).some(y=>Math.abs(y-.134)<.001));

// The same entry may be updated without changing its location. Existing
// traffic must keep moving in place when we add or remove the extra cars.
view.tick(.1);
const passing=paint.instanceMatrix.array.slice(0,48*16);
for(const [population,count] of [[0,48],[5,60],[24,60],[25,72],[100,84],[300,96],
    [1000,108],[3000,120],[1000000,120],[5,60],[0,48],[3000,120]]){
  view.update({row:0,anchor:0},[new THREE.Vector3(0,0,.5)],population);
  assert.equal(paint.count,count);
  assert.equal(details.count,count);
  assert.deepEqual(paint.instanceMatrix.array.slice(0,48*16),passing);
  assert.equal(paint.instanceMatrix.count,120+TownTraffic.limit);
}

// Follow the fleet past both bends and under the viaduct, including wraps.
const lanes=new Set(),matrix=new THREE.Matrix4(),previous=new THREE.Matrix4();
const positions=[];
let turns=0,wraps=0;
for(let frame=0;frame<700;frame++){
  view.tick(.1);
  for(let i=0;i<paint.count;i++){
    paint.getMatrixAt(i,matrix);
    details.getMatrixAt(i,previous);
    assert.ok(matrix.equals(previous));
    assert.ok(matrix.elements.every(Number.isFinite));
    const m=matrix.elements,x=m[12],z=m[14],height=m[13];
    assert.ok(height>.34&&height<.64);
    if(Math.abs(x)<9){
      const direction=z<-5.9?1:-1;
      assert.ok(m[8]*direction>1);
      assert.ok(Math.abs(z+5.9)>.3&&Math.abs(z+5.9)<1);
      lanes.add(z.toFixed(2));
    }
    const last=positions[i];
    if(last){
      const dx=x-last.x,dz=z-last.z;
      if(Math.hypot(dx,dz)>1){
        assert.ok(Math.abs(x)>28&&Math.abs(last.x)>28);
        wraps++;
      }else{
        assert.ok(dx*m[8]+dz*m[10]>0);
        if(Math.abs(m[10])>.25)turns++;
      }
    }
    positions[i]={x,z};
  }
}
assert.equal(lanes.size,4);
assert.ok(turns>0&&wraps>=paint.count);

// Switching between coastal and inland saves must never move the highway
// into playable land or duplicate its meshes.
for(const row of [0,56,64,8,0]){
  view.update({row,anchor:0},[new THREE.Vector3(0,0,row+.5)]);
  scene.updateMatrixWorld(true);
  assert.equal(crossing.getWorldPosition(new THREE.Vector3()).z,0);
  assert.equal(group.children.length,row?2:1);
  if(row){
    const link=group.children.find(m=>m!==crossing);
    link.geometry.computeBoundingBox();
    const box=link.geometry.boundingBox;
    assert.ok(box.min.x>=-.5&&box.max.x<=.5);
    assert.equal(box.min.z,-row);
    assert.equal(box.max.z,0);
  }
}

// Follow the actual rendered vehicles across the seam and both decks. The
// two batches use different origins; compare in the same world coordinates.
const tiles=Array.from({length:72},(_,i)=>new THREE.Vector3(0,0,i+.5));
const town=TownTraffic.create(scene,tiles,1,1,modelParts,{track(){}});
const street=scene.getObjectByName('traffic-paint'),trim=scene.getObjectByName('traffic-trim');
function cars(){
  const result=[];
  for(const batch of [paint,street]){
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,matrix);
      const m=matrix.elements;
      const name=batch.instanceColor.array.slice(i*3,i*3+3).join(',');
      result.push({x:m[12],y:m[13],z:m[14],dx:m[8],dz:m[10],name});
    }
  }
  return result;
}
for(const row of [0,56]){
  const entry={row,anchor:row};
  const grid=tiles.map((_,i)=>i>=row&&i<row+10?{id:'road'}:null);
  view.update(entry,tiles,50);
  town.rebuild(grid,50,view.link);
  let last=[],up=0,down=0;
  const ramps=new Set();
  for(let frame=0;frame<1650;frame++){
    town.tick(.1,frame*.1);
    view.tick(.1);
    assert.equal(paint.count+street.count,72+9);
    assert.equal(trim.count,street.count);
    assert.equal(details.count,paint.count);
    const current=cars();
    for(const car of current){
      const {x,y,z,dx,dz,name}=car;
      if(Math.abs(x)>15)continue;
      assert.ok(Number.isFinite(x+y+z+dx+dz));
      if(last.length)assert.ok(last.some(c=>c.name===name&&Math.hypot(c.x-x,c.y-y,c.z-z)<.27),
        'a vehicle jumped or changed colour');
      if(y>1.25&&Math.abs(x)<.3&&Math.abs(z+6)<.2)ramps.add(dz>0?'loop':'bypass');
      if(Math.abs(Math.abs(x)-3)<.2&&z>-4.5&&z<-3)ramps.add(dx<0&&x>0?'in':'out');
      if(Math.abs(z-row)<.14&&Math.abs(x)<.22){
        if(dz<0&&x<0)up++;
        if(dz>0&&x>0)down++;
      }
    }
    last=current;
  }
  assert.ok(up>0&&down>0);
  assert.equal(ramps.size,4);
  for(const [population,budget] of [[1000,117],[5,63],[0,48],[8,66],[50,81]]){
    view.update(entry,tiles,population);
    town.setPopulation(population);
    for(let f=0;f<120;f++){
      town.tick(.1,f*.1);view.tick(.1);
      assert.equal(paint.count+street.count,budget);
      if(!population)assert.equal(street.count,0);
    }
  }
  grid[row]=null;
  town.rebuild(grid,50,view.link);
  for(let frame=0;frame<200;frame++){
    town.tick(.1,frame*.1);view.tick(.1);
    assert.equal(street.count,8); // nine remaining street tiles, one free
    assert.equal(paint.count,72);
    assert.ok(cars().every(c=>c.z<-4.8||c.z>row+.9));
  }
}
console.log('Coastal and inland connections: all four ramps, both flows, continuity and disconnection passed.');
