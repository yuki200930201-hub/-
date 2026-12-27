// Decorative traffic in the player's town. Directions match TownRoads.mask.
const TownTraffic=(()=>{
'use strict';
const limit=36,lane=.145,stop=.18,quarter=Math.PI/2;
const dx=[0,1,0,-1],dz=[1,0,-1,0];
const palette=[0xff4937,0x42b5ff,0xffcb29,0xfff8e9,0x29d5a3,0xb399ff];
const paths=Array.from({length:4},(_,turn)=>{
  const radius=turn===1 ? .5-lane : .5+lane;
  return turn===0?1:turn===2?1+Math.PI*lane:quarter*radius;
});

// Local coordinates along the incoming direction and to its left. Circular
// bends share the centre of the pavement arc. End caps fit a half-circle.
function pose(car,out){
  const {dir,turn,distance:s}=car;
  let forward=s-.5,left=lane,angle=0;
  if(turn===2&&s>.5){
    angle=Math.min(Math.PI,(s-.5)/lane);
    forward=lane*Math.sin(angle)-Math.max(0,s-.5-Math.PI*lane);
    left=lane*Math.cos(angle);
  }else if(turn===1||turn===3){
    const side=turn===1?1:-1,r=.5-side*lane;
    angle=side*s/r;
    forward=-.5+side*r*Math.sin(angle);
    left=side*(.5-r*Math.cos(angle));
  }
  out.x=dx[dir]*forward+dz[dir]*left;
  out.z=dz[dir]*forward-dx[dir]*left;
  out.yaw=dir*quarter+angle;
  return out;
}

function simulation(cols,random=Math.random){
  const step=[cols,1,-cols,-1],cars=[],occupied=new Set();
  const nodes=new Map();
  // Opposing lanes can pass on straight roads and curves. A junction or
  // turnaround belongs to one car at a time, including its approach.
  function slot(node,dir){return node.i*4+(node.junction?0:dir)}
  function freeExit(node,d){
    return !occupied.has(slot(nodes.get(node.i+step[d]),d));
  }
  function enter(car,node,dir,distance){
    const back=(dir+2)%4;
    const choices=node.exits.filter(d=>d!==back);
    const open=node.junction?choices.filter(d=>freeExit(node,d)):choices;
    const routes=open.length?open:choices;
    const exit=routes.length?routes[Math.floor(random()*routes.length)]:back;
    car.node=node;
    car.dir=dir;
    car.turn=(exit-dir+4)%4;
    car.exit=exit;
    car.distance=distance;
    car.next=nodes.get(node.i+step[exit]);
    car.reserved=false;
    occupied.add(slot(node,dir));
  }
  function rebuild(grid){
    nodes.clear();
    occupied.clear();
    const starts=[];
    for(let i=0;i<grid.length;i++){
      if(grid[i]?.id!=='road')continue;
      const mask=TownRoads.mask(grid,i,cols);
      if(!mask)continue;
      const exits=[0,1,2,3].filter(d=>mask&(1<<d));
      const node={i,mask,exits,junction:exits.length>=3};
      nodes.set(i,node);
      if(!node.junction)starts.push(node);
    }
    const count=Math.min(limit,Math.ceil(nodes.size/7));
    // Keep cars on unaffected streets when the player edits another road.
    let kept=0;
    const used=new Set();
    for(const car of cars){
      const node=nodes.get(car.node.i);
      if(kept>=count||node?.mask!==car.node.mask)continue;
      car.node=node;
      const next=nodes.get(node.i+step[car.exit]);
      if(car.reserved&&car.next.mask!==next.mask){
        car.reserved=false;
        car.distance=paths[car.turn]-stop;
      }
      car.next=next;
      if(car.reserved){
        occupied.add(slot(next,car.exit));
        used.add(next.i);
      }
      cars[kept++]=car;
      used.add(node.i);
      occupied.add(slot(node,car.dir));
    }
    cars.length=kept;
    const available=starts.filter(n=>!used.has(n.i));
    const add=Math.min(count-kept,available.length);
    for(let j=0;j<add;j++){
      const node=available[Math.floor((j+.5)*available.length/add)];
      const from=node.exits[Math.floor(random()*node.exits.length)];
      const car={speed:.82+random()*.22,color:palette[Math.floor(random()*palette.length)]};
      enter(car,node,(from+2)%4,.25);
      cars.push(car);
    }
  }
  function advance(dt,seconds){
    const lights=TownRoads.phases[TownRoads.phase(seconds)];
    for(const car of cars){
      const {node,dir,turn,next,exit}=car,length=paths[turn];
      const speed=car.speed*(turn===2 ? .58 : turn===1 ? .72 : 1);
      const distance=car.distance+speed*Math.min(dt,.1);
      if(!car.reserved&&distance>=length-stop){
        const key=slot(next,exit);
        // Don't block the box if all exits are taken (especially a
        // turnaround immediately beside a signal).
        if(occupied.has(key)||next.junction&&(lights[exit%2]!==0||
            !next.exits.some(d=>d!==(exit+2)%4&&freeExit(next,d)))){
          car.distance=length-stop;
          continue;
        }
        occupied.add(key);
        car.reserved=true;
      }
      if(distance<length)car.distance=distance;
      else{
        occupied.delete(slot(node,dir));
        enter(car,next,exit,distance-length);
      }
    }
  }
  // A pedestrian using a crosswalk holds the same junction slot as a car.
  // This covers turns across the zebra stripes, including reserved approaches.
  function claimCrossing(node){
    const key=slot(node,0);
    if(occupied.has(key))return false;
    occupied.add(key);
    return true;
  }
  function releaseCrossing(node){occupied.delete(slot(node,0))}
  return {cars,nodes,rebuild,advance,claimCrossing,releaseCrossing};
}

// Two draws for the whole fleet. Only the body uses per-instance paint,
// so glass, tyres, headlamps and tail lamps keep their own colours.
function createFleet(scene,modelParts,focus,capacity,prefix){
  const body=modelParts(0),trim=modelParts(0);
  const white=0xffffff,rubber=0x101724,glass=0x183647;
  body.block(0,.029,0,.148,.061,.301,white);
  body.block(0,.088,-.015,.132,.054,.146,white);
  body.block(0,.141,-.015,.129,.009,.14,white);
  trim.block(0,.008,0,.135,.028,.266,rubber);
  trim.block(0,.093,-.015,.134,.043,.153,glass);
  for(const s of [-1,1]){
    trim.block(0,.09,-.015+s*.084,.125,.046,.01,glass,s*.46);
    body.block(s*.067,.089,-.023,.005,.052,.012,white);
    trim.block(s*.048,.052,.151,.04,.024,.006,0xffffc3);
    trim.block(s*.049,.055,-.151,.04,.024,.006,0xff190d);
    for(const z of [-.091,.091]){
      trim.part(new THREE.CylinderGeometry(.034,.034,.023,10),s*.068,.034,z,1,1,1,rubber,0,quarter);
      trim.part(new THREE.CylinderGeometry(.017,.017,.025,8),s*.068,.034,z,1,1,1,0xb0bed0,0,quarter);
    }
  }
  trim.block(0,.043,.151,.054,.021,.007,rubber);
  trim.block(0,.044,-.151,.041,.019,.007,white);
  function batch(parts,name){
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.64});
    const mesh=new THREE.InstancedMesh(parts.finish(),material,capacity);
    mesh.name=name;
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    focus.track(mesh,'road');
    scene.add(mesh);
    return mesh;
  }
  const paint=batch(body,prefix+'-paint'),details=batch(trim,prefix+'-trim');
  // r128 sizes automatic instanceColor buffers from the current draw count.
  // Reserve space for later road extensions, even if only one car starts.
  paint.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  return {paint,details};
}
function create(scene,tiles,cols,size,modelParts,focus){
  const sim=simulation(cols),matrix=new THREE.Matrix4(),point={};
  const pedestrians=TownPedestrians.create(sim,scene,tiles,cols,size,modelParts,focus);
  const {paint,details}=createFleet(scene,modelParts,focus,limit,'traffic');
  const scale=new THREE.Vector3(size,size,size);
  function rebuild(grid){
    sim.rebuild(grid);
    pedestrians.rebuild();
    paint.count=details.count=sim.cars.length;
    paint.visible=details.visible=paint.count>0;
    sim.cars.forEach((car,i)=>paint.setColorAt(i,new THREE.Color(car.color)));
    if(paint.count)paint.instanceColor.needsUpdate=true;
  }
  function tick(dt,seconds){
    pedestrians.tick(dt,seconds);
    if(!sim.cars.length)return;
    sim.advance(dt,seconds);
    for(let i=0;i<sim.cars.length;i++){
      const car=sim.cars[i],p=tiles[car.node.i];
      pose(car,point);
      matrix.makeRotationY(point.yaw).scale(scale);
      matrix.setPosition(p.x+point.x*size,.08+.142*size,p.z+point.z*size);
      paint.setMatrixAt(i,matrix);
      details.setMatrixAt(i,matrix);
    }
    paint.instanceMatrix.needsUpdate=details.instanceMatrix.needsUpdate=true;
  }
  return {rebuild,tick};
}
return {create,createFleet,simulation,pose};
})();
