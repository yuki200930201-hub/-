// Decorative traffic in the player's town. Directions match TownRoads.mask.
const TownTraffic=(()=>{
'use strict';
const multiplier=3,limit=36*multiplier,lane=.145,stop=.18,quarter=Math.PI/2;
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
  }else if(s>=0&&(turn===1||turn===3)){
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
  const nodes=new Map(),starts=[],networks=[],waiting=new Map();
  // Each departure frees one street slot. Rebuilding streets or changing
  // population must not fill it twice while its replacement is on the ramp.
  let gate=null,link=null,away=0,gridRef=null;
  // Opposing lanes can pass on straight roads and curves. A junction or
  // turnaround belongs to one car at a time, including its approach.
  function slot(node,dir){return node.i*4+(node.junction||node.gate?0:dir)}
  function freeExit(node,d){
    return !occupied.has(slot(nodes.get(node.i+step[d]),d));
  }
  function canEnter(node,dir,lights){
    if(occupied.has(slot(node,dir)))return false;
    if(node.junction&&lights[dir%2]!==0)return false;
    if(node.gate&&dir!==0&&link.clear())return true;
    return !node.junction&&!node.gate||node.exits.some(d=>d!==(dir+2)%4&&freeExit(node,d));
  }
  function enter(car,node,dir,distance){
    const back=(dir+2)%4;
    const choices=node.exits.filter(d=>d!==back);
    const open=node.junction?choices.filter(d=>freeExit(node,d)):choices;
    // When several exits are open, favour one with space to keep moving.
    // A queue just beyond a turn otherwise spills back into the junction.
    const clear=open.length>1?open.filter(d=>{
      const next=nodes.get(node.i+step[d]);
      return next.exits.some(k=>k!==(d+2)%4&&freeExit(next,k));
    }):[];
    const routes=clear.length?clear:open.length?open:choices;
    // The north arm is not a grid neighbour. A car arriving from the
    // highway must continue onto a real street before it can return.
    const pickup=!away&&link?.waiting;
    const leave=node.gate&&dir!==0&&(!open.length||link.clear()&&(pickup||random()<.6));
    // Let nearby traffic head towards a waiting arrival instead of
    // relying on a random walk to find the gate in a dense grid.
    const toward=pickup&&node.hops<=6&&node.junction
      ?routes.find(d=>nodes.get(node.i+step[d]).hops<node.hops):undefined;
    const exit=leave?2:toward??(routes.length?routes[Math.floor(random()*routes.length)]:back);
    car.node=node;
    car.dir=dir;
    car.turn=(exit-dir+4)%4;
    car.exit=exit;
    car.distance=distance;
    car.wait=0;
    car.next=leave?null:nodes.get(node.i+step[exit]);
    car.reserved=false;
    occupied.add(slot(node,dir));
  }
  function rebuild(grid,population,connection=null){
    if(grid!==gridRef||gate?.i!==connection?.anchor){
      link?.connect(false,0);
      away=0;
    }
    gridRef=grid;
    link=connection;
    gate=null;
    nodes.clear();
    starts.length=0;
    networks.length=0;
    for(let i=0;i<grid.length;i++){
      if(grid[i]?.id!=='road')continue;
      const mask=TownRoads.mask(grid,i,cols);
      if(!mask)continue;
      const exits=[0,1,2,3].filter(d=>mask&(1<<d));
      const join=i===link?.anchor&&!(mask&4);
      const node={i,mask:join?mask|4:mask,exits,gate:join,junction:exits.length+(join?1:0)>=3};
      if(join)gate=node;
      nodes.set(i,node);
      if(!node.junction)starts.push(node);
    }
    // Leave room to turn on each disconnected network. Filling every
    // arm of a short T or cross would leave all cars waiting for an exit.
    function mapNetwork(first){
      const network={capacity:0};
      networks.push(network);
      const queue=[first];
      first.network=network;
      if(first===gate)first.hops=0;
      for(const node of queue){
        if(!node.junction)network.capacity++;
        for(const d of node.exits){
          const next=nodes.get(node.i+step[d]);
          if(next.network)continue;
          next.network=network;
          if(first===gate)next.hops=node.hops+1;
          queue.push(next);
        }
      }
      network.capacity=Math.max(1,network.capacity-1);
    }
    if(gate)mapNetwork(gate);
    for(const n of nodes.values())if(!n.network)mapNetwork(n);
    setPopulation(population);
  }
  function setPopulation(population){
    // A growing town gets busier without filling short streets bumper to bumper.
    const demand=population>0?Math.max(1,Math.round(Math.sqrt(population/3))):0;
    const budget=Math.min(limit,multiplier*Math.min(Math.ceil(nodes.size/4),demand));
    away=gate?Math.min(away,budget,gate.network.capacity):0;
    for(const network of networks)network.room=network.capacity;
    if(gate)gate.network.room-=away;
    link?.connect(!!gate&&budget>0,away);
    const count=budget-away;
    // Restore the retained cars' reservations first. Pedestrians reclaim
    // their crossings just afterwards, including on population-only changes.
    occupied.clear();
    let kept=0;
    const used=new Set();
    const serveGate=gate&&!away&&count>0;
    const commuter=serveGate&&cars.find(car=>{
      const n=nodes.get(car.node.i);
      return n?.hops!==undefined&&n.mask===car.node.mask&&n.gate===car.node.gate;
    });
    let reserve=serveGate?1:0;
    for(const car of cars){
      const node=nodes.get(car.node.i);
      if(car===commuter)reserve=0;
      if(kept>=count-reserve||node?.mask!==car.node.mask||node.gate!==car.node.gate||!node.network.room)continue;
      node.network.room--;
      car.node=node;
      const next=node.gate&&car.exit===2?null:nodes.get(node.i+step[car.exit]);
      if(car.reserved&&car.next?.mask!==next?.mask){
        car.reserved=false;
        car.distance=paths[car.turn]-stop;
      }
      car.next=next;
      if(car.reserved)occupied.add(slot(next,car.exit));
      // Never spawn into a car's chosen exit, even before it reaches
      // the stop line. A car on a short dead end could block it forever.
      if(next)used.add(next.i);
      if(car.reserved&&next?.junction){
        for(const d of next.exits)used.add(next.i+step[d]);
      }
      cars[kept++]=car;
      used.add(node.i);
      occupied.add(slot(node,car.dir));
    }
    cars.length=kept;
    if(kept===count)return;
    const free=starts.filter(n=>n.network.room&&!used.has(n.i));
    function spawn(node,from){
      const car={speed:.82+random()*.22,color:palette[Math.floor(random()*palette.length)]};
      enter(car,node,(from+2)%4,.25);
      cars.push(car);
    }
    if(reserve){
      const start=free.reduce((best,n,i)=>n.hops<(free[best]?.hops??Infinity)?i:best,-1);
      if(start>=0){
        const node=free.splice(start,1)[0];
        node.network.room--;
        spawn(node,node.exits.find(d=>nodes.get(node.i+step[d]).hops>node.hops)??node.exits[0]);
      }
    }
    const available=free.filter(node=>{
      if(!node.network.room)return false;
      node.network.room--;
      return true;
    });
    const add=Math.min(count-cars.length,available.length);
    // A new home often adds just one car. Vary its starting position
    // instead of always putting it in the middle of the road network.
    const offset=kept?random():.5;
    for(let j=0;j<add;j++){
      const node=available[Math.floor((j+offset)*available.length/add)];
      spawn(node,node.exits[Math.floor(random()*node.exits.length)]);
    }
    if(cars.length===count)return;
    // Population can grow when every tile is already in use. A straight
    // or curve may still have a free lane opposite the passing traffic.
    const incoming=new Set();
    for(const car of cars){
      if(!car.next)continue;
      incoming.add(slot(car.next,car.exit));
      if(car.reserved&&car.next.junction){
        for(const d of car.next.exits)incoming.add(slot(nodes.get(car.next.i+step[d]),d));
      }
    }
    for(const node of starts){
      if(!node.network.room||node.gate||node.exits.length!==2)continue;
      const from=node.exits.find(d=>{
        const key=slot(node,(d+2)%4);
        return !occupied.has(key)&&!incoming.has(key);
      });
      if(from===undefined)continue;
      node.network.room--;
      spawn(node,from);
      if(cars.length===count)break;
      const car=cars[cars.length-1];
      incoming.add(slot(car.next,car.exit));
    }
  }
  function advance(dt,seconds){
    if(!cars.length&&!away)return false;
    let changed=false;
    const lights=TownRoads.phases[TownRoads.phase(seconds)];
    // Opposite approaches share a green phase. Give the longest wait
    // priority when both exits are clear, independent of spawn order.
    waiting.clear();
    for(const car of cars){
      if(!car.wait||!car.next?.junction||lights[car.exit%2]!==0)continue;
      const first=waiting.get(car.next);
      if(!first||car.wait>first.wait)waiting.set(car.next,car);
    }
    for(let i=0;i<cars.length;i++){
      const car=cars[i];
      const {node,dir,turn,next,exit}=car,length=paths[turn];
      const speed=car.speed*(turn===2 ? .58 : turn===1 ? .72 : 1);
      const distance=car.distance+speed*Math.min(dt,.1);
      if(!next){
        if(distance>=length-stop&&!link.clear())car.distance=length-stop;
        else if(distance<length)car.distance=distance;
        else{
          occupied.delete(slot(node,dir));
          link.depart(car.color,distance-length);
          cars.splice(i--,1);
          away++;
          changed=true;
        }
        continue;
      }
      if(!car.reserved&&distance>=length-stop){
        // Don't block the box if all exits are taken (especially a
        // turnaround immediately beside a signal).
        const first=waiting.get(next);
        if(!canEnter(next,exit,lights)||first&&first!==car&&canEnter(next,first.exit,lights)){
          car.distance=length-stop;
          car.wait+=Math.min(dt,.1);
          continue;
        }
        car.wait=0;
        occupied.add(slot(next,exit));
        car.reserved=true;
      }
      if(distance<length)car.distance=distance;
      else{
        occupied.delete(slot(node,dir));
        enter(car,next,exit,distance-length);
      }
    }
    if(away&&canEnter(gate,0,lights)){
      const car=link.arrive();
      if(car){
        car.speed=.82+random()*.22;
        enter(car,gate,0,car.distance);
        cars.push(car);
        away--;
        changed=true;
      }
    }
    return changed;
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
  return {cars,nodes,rebuild,setPopulation,advance,claimCrossing,releaseCrossing};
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
    trim.block(s*.048,.052,.151,.04,.024,.006,trim.lampLight(0xffffc3,0xfff6cb,'head'));
    trim.block(s*.049,.055,-.151,.04,.024,.006,trim.lampLight(0xff190d,0xff240e,'tail'));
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
  let lastPopulation;
  function rebuild(grid,population,connection){
    sim.rebuild(grid,population,connection);
    refresh(population);
  }
  function setPopulation(population){
    if(population===lastPopulation)return;
    sim.setPopulation(population);
    refresh(population);
  }
  function refresh(population){
    lastPopulation=population;
    pedestrians.rebuild(population);
    paintCars();
  }
  function paintCars(){
    paint.count=details.count=sim.cars.length;
    paint.visible=details.visible=paint.count>0;
    sim.cars.forEach((car,i)=>paint.setColorAt(i,new THREE.Color(car.color)));
    if(paint.count)paint.instanceColor.needsUpdate=true;
  }
  function tick(dt,seconds){
    pedestrians.tick(dt,seconds);
    if(sim.advance(dt,seconds))paintCars();
    if(!sim.cars.length)return;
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
  return {rebuild,setPopulation,tick};
}
return {create,createFleet,simulation,pose,limit,multiplier};
})();
