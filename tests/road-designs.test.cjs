'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const roads=vm.runInNewContext(read('road-designs.js')+'\nTownRoads');
const game=read('game.js');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const {designs,cell,mask,forms,phase,phases}=roads;

test('all sixteen neighbourhoods rotate the correct road shape, including mixed designs',()=>{
  const grid=Array(9).fill(null);
  grid[4]=cell('standard');
  const patterns=[0,1,1,3,1,5,3,7,1,3,5,7,3,7,7,15];
  for(let bits=0;bits<16;bits++){
    [7,5,1,3].forEach((index,dir)=>grid[index]=(bits&(1<<dir))?cell(designs[dir+1].id):{id:'house'});
    const actual=mask(grid,4,3);
    assert.equal(actual,bits);
    const {pattern,turn}=forms[actual];
    assert.equal(pattern,patterns[bits]);
    assert.equal(((pattern<<turn)|(pattern>>(4-turn)))&15,bits);
  }
  grid[1]=null;assert.equal(forms[mask(grid,4,3)].pattern,7);
  grid[3]=null;assert.equal(forms[mask(grid,4,3)].pattern,3);
});

test('no connections around the map boundary or across diagonals',()=>{
  const grid=Array(9).fill(null);
  grid[2]=grid[3]=grid[7]=cell('sakura');
  assert.equal(mask(grid,2,3),0);
  assert.equal(mask(grid,3,3),0);
  assert.equal(mask(grid,7,3),0);
  assert.equal(mask(Array(9).fill(cell('brick')),0,3),3);
  assert.equal(mask(Array(9).fill(cell('brick')),8,3),12);
});

test('signals on both axes pass through amber and all-red before giving way',()=>{
  const cycle=[[0,0,2],[5,1,2],[6.4,2,2],[7,2,0],[12,2,1],[13.4,2,2],[14,0,2]];
  for(const [time,z,x] of cycle)assert.deepEqual([...phases[phase(time)]],[z,x]);
  for(let i=0;i<2800;i++){
    const [z,x]=phases[phase(i/100)];
    assert.ok(z===2||x===2);
  }
});

test('old and unknown styles default to standard while all five survive save and grid migration',()=>{
  const state={grid:Array(36).fill(null)};
  const api=vm.runInNewContext(section('function normalizeCell(','function applyTownSave(')+
    '({normalizeCell,putMigratedCell,rebuildOccupancy})',{TownRoads:roads,state,MAP_COLS:6,MAP_ROWS:6,TOTAL:36});
  for(const item of ['road',{id:'road'},{id:'road',roadStyle:'missing'},{id:'road',roadStyle:'__proto__'}]){
    assert.equal(JSON.stringify(api.normalizeCell(item)),'{"id":"road"}');
  }
  assert.equal(new Set(designs.map(d=>d.id)).size,5);
  designs.forEach(({id},i)=>api.putMigratedCell(JSON.parse(JSON.stringify(cell(id))),0,i,1));
  api.rebuildOccupancy();
  designs.forEach(({id},i)=>assert.equal(state.grid[i].roadStyle??'standard',id));
  api.putMigratedCell(cell('sakura'),2,1,2);
  for(const i of [13,14,19,20])assert.equal(state.grid[i].roadStyle,'sakura');
});

test('all five designs meet building road requirements and turn entrances towards the road',()=>{
  const state={grid:Array(25).fill(null)};
  const api=vm.runInNewContext(game.match(/^function isRoad\(i\).*$/m)[0]+'\n'+
    section('function roadContacts(','function resolveAnchor(')+
    '\n({hasAdjacentRoad,faceEntranceToRoad})',{state,MAP_COLS:5,MAP_ROWS:5});
  const home={rows:2,cols:2};
  for(const {id} of designs){
    [16,8,1,5].forEach((i,dir)=>{
      state.grid.fill(null);
      state.grid[i]=cell(id);
      const mesh={rotation:{}};
      assert.equal(api.hasAdjacentRoad(6,home),true);
      api.faceEntranceToRoad(mesh,6,home);
      assert.equal(mesh.rotation.y,dir*Math.PI/2);
      state.grid[i]=null;
      assert.equal(api.hasAdjacentRoad(6,home),false);
    });
  }
});
