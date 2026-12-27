'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const scripts=['road-designs.js','road-pedestrians.js','road-traffic.js'];
const {TownTraffic,TownPedestrians,TownRoads}=vm.runInNewContext(
  scripts.map(read).join('\n')+'\n({TownTraffic,TownPedestrians,TownRoads})');
const {route,sample,pose}=TownPedestrians;
const road={id:'road'};
const dx=[0,1,0,-1],dz=[1,0,-1,0];
function town(cols,random=()=>0){
  const t=TownTraffic.simulation(cols,random),p=TownPedestrians.simulation(t,cols,random);
  function rebuild(grid,population=5){t.rebuild(grid,population);p.rebuild(population)}
  function setPopulation(population){t.setPopulation(population);p.rebuild(population)}
  return {t,p,rebuild,setPopulation};
}
function samePose(a,b){
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);
  assert.ok(Math.cos(a.yaw-b.yaw)>.999999);
  assert.ok(Math.abs(a.y-b.y)<1e-8);
}

test('load street models and walkers before the traffic renderer',()=>{
  const html=read('index.html');
  let prior=-1;
  for(const script of [...scripts,'game.js']){
    const i=html.indexOf('<script src="'+script+'?');
    assert.ok(i>prior,script);
    prior=i;
  }
});

test('current population scales both groups on the same streets without resetting trips',()=>{
  const {p,t,rebuild,setPopulation}=town(160);
  const grid=Array(160).fill(road);
  rebuild(grid,0);
  const street=t.nodes.get(80);
  const counts=()=>[t.cars.length,p.walkers.length];
  assert.deepEqual(counts(),[0,0]);
  setPopulation(5);
  assert.deepEqual(counts(),[3,2]);
  t.advance(.05,0);
  p.advance(.05,0);
  const car=t.cars[0],person=p.walkers[0],distance=car.distance,stride=person.stride;
  for(const [population,cars,walkers] of [
    [8,6,3],[100,18,10],[1000,54,32],[5000,108,48],[500000,108,48],[5,3,2]
  ]){
    setPopulation(population);
    assert.deepEqual(counts(),[cars,walkers]);
    assert.equal(t.nodes.get(80),street);
    assert.equal(t.cars[0],car);
    assert.equal(p.walkers[0],person);
    assert.equal(car.distance,distance);
    assert.equal(person.stride,stride);
  }
  setPopulation(0);
  assert.deepEqual(counts(),[0,0]);
  assert.deepEqual(grid,Array(160).fill(road));
});

test('a dense population still needs connected streets and room to manoeuvre',()=>{
  const {p,t,rebuild,setPopulation}=town(24);
  const grid=Array(24).fill(road);
  rebuild(grid,5000);
  assert.equal(t.cars.length,18);
  assert.equal(p.walkers.length,12);
  rebuild([road,road],5000);
  assert.equal(t.cars.length,1);
  assert.equal(p.walkers.length,1);
  rebuild([road,null,road],5000);
  setPopulation(10000);
  assert.equal(t.cars.length+p.walkers.length,0);
});

test('walkers never follow a car onto the northern approach, for every entrance shape',()=>{
  for(const arms of [1,2,3,8,9,10,11]){
    const grid=[arms&8?road:null,road,arms&2?road:null,null,arms&1?road:null,null];
    let seed=3;
    const {t,p}=town(3,()=>((seed=seed*16807%2147483647)/2147483647));
    const link={anchor:1,waiting:true,connect(){},clear:()=>true,depart(){},arrive:()=>({color:1,distance:-.21})};
    t.rebuild(grid,25,link);
    p.rebuild(25);
    for(let i=0;i<1500;i++){
      p.advance(.05,.05*i);
      t.advance(.05,.05*i);
      for(const w of p.walkers){
        assert.ok(grid[w.node.i]);
        if(w.node.i!==1)continue;
        assert.notEqual(w.path.exit,2);
        if(w.crossing)assert.ok(!t.cars.some(c=>c.node.i===1||c.reserved&&c.next.i===1));
      }
    }
  }
});

test('all approaches and turns follow connected sidewalks with continuous position and heading',()=>{
  for(let mask=1;mask<16;mask++)for(let from=0;from<4;from++){
    if(!(mask&(1<<from)))continue;
    for(const cross of [false,true]){
      const {segments,exit}=route(mask,from,cross);
      assert.ok(mask&(1<<exit));
      const {pattern,turn}=TownRoads.forms[mask];
      assert.equal(segments.filter(s=>s.crossing).length,cross&&pattern>=7?1:0);
      let last;
      for(const s of segments){
        if(last)samePose(last,sample(s,0,{}));
        for(let i=0;i<=40;i++){
          const {x,z}=sample(s,s.length*i/40,{});
          assert.ok(Math.max(Math.abs(x),Math.abs(z))<=.500001);
          const u=x*dz[turn]-z*dx[turn],v=z*dz[turn]+x*dx[turn];
          if(pattern===3){
            assert.ok(Math.abs(Math.hypot(.5-u,.5-v)-.5)>.36);
          }else if(pattern===1){
            assert.ok(Math.abs(u)>.36||v<-.39);
          }else if(pattern===5){
            assert.ok(Math.abs(u)>.36);
          }else{
            assert.ok(Math.max(Math.abs(u),Math.abs(v))>.35);
            if(!s.crossing)assert.ok(Math.min(Math.abs(u),Math.abs(v))>.35||pattern===7&&u<-.35);
          }
        }
        last=sample(s,s.length,{});
      }
      const back=(exit+2)%4,next=route(1<<back,back,false);
      const start=sample(next.segments[0],0,{});
      start.x+=dx[exit];start.z+=dz[exit];
      samePose(last,start);
    }
  }
});

test('a pedestrian waits for green, keeps the junction across edits and population changes, then releases it',()=>{
  const {p,t,rebuild,setPopulation}=town(3);
  const grid=[null,road,null,road,road,road,null,null,null];
  rebuild(grid,1);
  const [w]=p.walkers;
  assert.equal(w.node.i,4);
  for(let i=0;i<8;i++)p.advance(.05,1);
  assert.equal(w.moving,false);
  const stopped=pose(w,{});
  for(const seconds of [1,5.5,6.8,11.8,12.1,13.7]){
    p.advance(.05,seconds);
    assert.equal(w.crossing,false);
    samePose(stopped,pose(w,{}));
  }
  assert.ok(t.claimCrossing(w.node));
  p.advance(.05,7);
  assert.equal(w.crossing,false);
  t.releaseCrossing(w.node);
  p.advance(.05,7.05);
  assert.equal(w.crossing,true);
  const before=pose(w,{});
  rebuild(grid,1);
  samePose(before,pose(w,{}));
  const junction=t.nodes.get(4);
  assert.equal(t.claimCrossing(junction),false);
  setPopulation(8);
  assert.equal(p.walkers.length,2);
  assert.equal(p.walkers[0],w);
  samePose(before,pose(w,{}));
  assert.equal(t.claimCrossing(junction),false);
  for(let i=0;i<55;i++)p.advance(.05,7.1+i*.05);
  assert.equal(w.crossing,false);
  assert.ok(t.claimCrossing(junction));
});

test('walkers use both sidewalks, follow mixed roads, and disappear on demolition without changing saves',()=>{
  const {p,rebuild}=town(5);
  const grid=TownRoads.designs.map(d=>TownRoads.cell(d.id)),before=JSON.stringify(grid);
  rebuild(grid);
  const sides=new Set(),seen=new Set();
  for(let i=0;i<1500;i++){
    p.advance(.05,i*.05);
    for(const w of p.walkers){
      seen.add(w.node.i);
      if(w.node.i===2)sides.add(Math.sign(pose(w,{}).z));
    }
  }
  assert.equal(seen.size,5);
  assert.equal(sides.size,2);
  assert.equal(JSON.stringify(grid),before);
  grid[2]=null;
  rebuild(grid);
  for(let i=0;i<1000;i++){
    p.advance(.05,i*.05);
    for(const w of p.walkers)assert.ok(grid[w.node.i]);
  }
  rebuild([null,null,null,null,road,road,null,null,null,null]);
  assert.equal(p.walkers.length,0);
  rebuild([road,road]);assert.equal(p.walkers.length,1);
  rebuild([]);assert.equal(p.walkers.length,0);
});

test('cars and walkers share busy intersections without conflicting reservations or permanent stalls',()=>{
  let seed=42;
  const {p,t,rebuild}=town(16,()=>((seed=seed*16807%2147483647)/2147483647));
  rebuild(Array.from({length:256},(_,i)=>i%2===0||Math.floor(i/16)%2===0?road:null),5000);
  assert.equal(t.cars.length,108);
  assert.equal(p.walkers.length,48);
  const last=new Map();
  let crossed=0;
  for(let i=0;i<1400;i++){
    const seconds=.05*i;
    p.advance(.05,seconds);t.advance(.05,seconds);
    const busy=new Set();
    for(const c of t.cars){
      if(c.node.junction)busy.add(c.node.i);
      if(c.reserved&&c.next.junction)busy.add(c.next.i);
    }
    for(const w of p.walkers){
      if(!w.crossing)continue;
      crossed++;
      assert.ok(!busy.has(w.node.i));
      busy.add(w.node.i);
    }
    for(const actor of [...p.walkers,...t.cars]){
      if(last.get(actor)?.node!==actor.node)last.set(actor,{node:actor.node,seconds});
      assert.ok(seconds-last.get(actor).seconds<40);
    }
  }
  assert.ok(crossed>100);
});
