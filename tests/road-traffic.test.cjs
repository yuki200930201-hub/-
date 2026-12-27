'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {simulation,pose}=vm.runInNewContext(read('road-designs.js')+'\n'+read('road-traffic.js')+'\nTownTraffic');
const road={id:'road'};
function rng(seed=1){return ()=>((seed=seed*16807%2147483647)/2147483647)}

function bridge(anchor){
  return {
    anchor,active:false,departures:[],arrivals:0,waiting:true,
    connect(active){this.active=active},
    clear(){return this.active},
    depart(color,distance){this.departures.push({color,distance})},
    arrive(){
      if(!this.waiting)return null;
      this.arrivals++;
      return {color:0x123456,distance:-.21};
    }
  };
}

test('a connected town exchanges actual cars and restores its budget on disconnection',()=>{
  const grid=[road,null,road,road,null,road,null,null,null,null];
  const link=bridge(0),sim=simulation(5,rng());
  sim.rebuild(grid,0,link);
  assert.ok(!link.active);
  assert.equal(sim.cars.length,0);
  sim.setPopulation(5);
  assert.ok(link.active);
  const car=sim.cars[0];
  assert.equal(car.node.i,0); // The other streets are disconnected.
  assert.equal(car.exit,2);
  link.waiting=false;
  for(let i=0;i<35;i++)sim.advance(.05,i*.05);
  assert.equal(sim.cars.length,0);
  assert.equal(link.departures[0].color,car.color);
  assert.ok(link.departures[0].distance>=0&&link.departures[0].distance<.06);
  sim.rebuild(grid,5,link);
  assert.equal(sim.cars.length,0);
  link.waiting=true;
  sim.advance(.05,2);
  assert.equal(sim.cars.length,1);
  assert.equal(sim.cars[0].color,0x123456);
  assert.equal(sim.cars[0].dir,0);
  assert.equal(sim.cars[0].next.i,5);
  assert.deepEqual([pose(sim.cars[0],{}).x,pose(sim.cars[0],{}).z],[.145,-.71]);
  grid[0]=null;
  sim.rebuild(grid,5,link);
  assert.ok(!link.active);
  assert.equal(sim.cars.length,1);
  for(let i=0;i<120;i++)sim.advance(.1,i*.1);
  assert.equal(link.departures.length,1);
  assert.equal(link.arrivals,1);
});

test('a motorway arrival waits for a green light and a clear pedestrian crossing',()=>{
  const sim=simulation(3,()=>0),link=bridge(1);
  sim.rebuild([road,road,road],5,link);
  const gate=sim.nodes.get(1);
  assert.equal(gate.mask,14);
  assert.equal(gate.junction,true);
  for(let i=0;i<80&&!link.departures.length;i++)sim.advance(.1,8);
  assert.equal(link.departures.length,1);
  assert.equal(link.arrivals,0);
  for(const red of [5.2,6.9,8,12.5,13.9])sim.advance(.1,red);
  assert.equal(link.arrivals,0);
  assert.ok(sim.claimCrossing(gate));
  sim.advance(.1,14.2);
  assert.equal(link.arrivals,0);
  sim.releaseCrossing(gate);
  sim.advance(.1,14.3);
  assert.equal(link.arrivals,1);
  assert.equal(sim.claimCrossing(gate),false);
  assert.ok([0,2].includes(sim.cars[0].next.i));
});

test('isolated tiles, diagonal neighbours and row wraps do not spawn cars',()=>{
  const sim=simulation(3);
  sim.rebuild([null,null,road,road,null,null,null,road,null],5000);
  assert.equal(sim.cars.length,0);
});

test('growth does not put two cars face to face on separate two-tile streets',()=>{
  const sim=simulation(24,()=>0);
  sim.rebuild(Array.from({length:24},(_,i)=>i%3===2?null:road),0);
  for(const n of [5,8,20,50]){
    sim.setPopulation(n);
    assert.equal(new Set(sim.cars.map(c=>Math.floor(c.node.i/3))).size,sim.cars.length);
    const starts=sim.cars.map(c=>c.node.i),moved=new Set();
    for(let i=0;i<80;i++){
      sim.advance(.05,.05*i);
      sim.cars.forEach((car,j)=>{if(car.node.i!==starts[j])moved.add(car)});
    }
    assert.equal(moved.size,sim.cars.length);
  }
  assert.equal(sim.cars.length,4);
});

test('a new car cannot take the short exit already chosen by a turning car',()=>{
  const sim=simulation(3,()=>0);
  sim.rebuild([null,road,null,road,road,road,null,road,null],5);
  const car=sim.cars[0];
  for(let i=0;i<80&&!car.node.junction;i++)sim.advance(.05,8);
  assert.equal(car.node.i,4);
  const exit=car.next.i;
  sim.setPopulation(8);
  assert.equal(sim.cars.length,2);
  assert.notEqual(sim.cars[1].node.i,exit);
  for(let i=0;i<40&&car.node.junction;i++)sim.advance(.05,8);
  assert.equal(car.node.i,exit);
});

test('cars stay on connected mixed roads and turn around after edits without changing saves',()=>{
  const grid=['standard','smart','avenue','brick','sakura'].map(roadStyle=>({id:'road',roadStyle}));
  const sim=simulation(5,rng()),seen=new Set();
  const before=JSON.stringify(grid);
  sim.rebuild(grid,5);
  assert.equal(sim.cars.length,1);
  for(let i=0;i<450;i++){
    sim.advance(.05,i*.05);
    seen.add(sim.cars[0].node.i);
  }
  assert.equal(seen.size,5);
  assert.equal(JSON.stringify(grid),before);
  grid[2]=null;
  sim.rebuild(grid,5);
  for(let i=0;i<200;i++){
    sim.advance(.05,i*.05);
    assert.ok(grid[sim.cars[0].node.i]&&grid[sim.cars[0].next.i]);
  }
  sim.rebuild([],5);
  assert.equal(sim.cars.length,0);
});

test('all turns join the left lane continuously in position and heading',()=>{
  const lengths=[1,.355*Math.PI/2,1+.145*Math.PI,.645*Math.PI/2];
  const dx=[0,1,0,-1],dz=[1,0,-1,0];
  for(let dir=0;dir<4;dir++)for(let turn=0;turn<4;turn++){
    const exit=(dir+turn)%4;
    const a=pose({dir,turn,distance:lengths[turn]},{}),b=pose({dir:exit,turn:0,distance:0},{});
    assert.ok(Math.hypot(a.x-b.x-dx[exit],a.z-b.z-dz[exit])<1e-8);
    assert.ok(Math.cos(a.yaw-b.yaw)>.999999);
    for(let i=0;i<=100;i++){
      const p=pose({dir,turn,distance:lengths[turn]*i/100},{});
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<.50001);
    }
  }
});

test('wait before a crossing on red and amber, resume on green',()=>{
  const sim=simulation(3,rng());
  sim.rebuild([null,road,null,road,road,road,null,road,null],5);
  const car=sim.cars[0];
  assert.equal(car.next.i,4);
  const horizontal=car.exit%2===1;
  for(let i=0;i<50;i++)sim.advance(.1,horizontal?1:8);
  const stopped=car.distance;
  assert.ok(!car.reserved&&car.node.i!==4);
  sim.advance(.1,horizontal?12.1:5.1);
  assert.equal(car.distance,stopped);
  for(let i=0;i<6;i++)sim.advance(.1,horizontal?8:1);
  assert.equal(car.node.i,4);
});

test('a dense grid with short dead ends keeps moving and shares junctions exclusively',()=>{
  const sim=simulation(24,rng(42));
  const grid=Array.from({length:24*24},(_,i)=>i%2===0||Math.floor(i/24)%2===0?road:null);
  sim.rebuild(grid,5000);
  assert.equal(sim.cars.length,36);
  const last=new Map();
  for(let i=0;i<6000;i++){
    sim.advance(.05,i*.05);
    const taken=new Set();
    for(const car of sim.cars){
      if(car.node.junction){
        assert.ok(!taken.has(car.node.i));
        taken.add(car.node.i);
      }
      const prev=last.get(car);
      if(!prev||prev.node!==car.node)last.set(car,{node:car.node,t:i});
      else assert.ok(i-prev.t<800,'car should not stall for 40 seconds');
    }
  }
});
