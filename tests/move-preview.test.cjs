'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const read=file=>readFileSync(join(__dirname,'..',file),'utf8');
const code=read('game.js');
function section(start,end){
  const i=code.indexOf(start),j=code.indexOf(end,i);
  assert.ok(i>=0&&j>i,start);
  return code.slice(i,j);
}
const source=['leisure.js','production-data.js','high-tech-data.js'].map(read).join('\n')+
  section('const BUILDINGS=','const FACTORY_MIN=')+
  section('function residentialLevel(','function residentialStats(')+
  section('function homeDesignId(','function openHousePicker(')+
  section('function makePlacedBuilding(','function startBuildingPlacement(')+
  section('function resolveAnchor(','function clearBuilding(')+
  section('function attemptMove(','function place(')+
  section('function confirmBuildingPlacement(','function updateTownNameDisplay(')+
  '({BUILDINGS,attemptMove,makePlacedBuilding,confirmBuildingPlacement})';
function setup(ctx={}){
  return vm.runInNewContext(source,{INDUSTRY_BUILD_LIMIT:1,PRODUCTION_FACILITIES:new Set(),...ctx});
}

test('every building opens the move preview from any occupied tile, excluding roads and empty land',()=>{
  const state={grid:[null,{id:'road'},null,{id:'occupied',anchor:2}]};
  const starts=[];
  const {attemptMove,BUILDINGS}=setup({
    state,toast(){},updateMoveHighlight(){},document:{getElementById:()=>({classList:{contains:()=>false}})},
    startBuildingPlacement:(b,index)=>starts.push([b.id,index])
  });
  attemptMove(0);
  attemptMove(1);
  assert.equal(starts.length,0);
  for(const b of BUILDINGS){
    state.grid[2]={id:b.id};
    attemptMove(b.rows*b.cols>1?3:2);
    assert.equal(state.moveSource,2);
    assert.deepEqual(starts.pop(),[b.id,2]);
  }
});

test('move models use the saved facade, variation, seed and level, including plots and legacy homes',()=>{
  const {makePlacedBuilding:model}=setup({makeBuilding:(...args)=>args});
  assert.deepEqual(model({id:'house',seed:32,residentialLevel:4,houseDesign:'brick',housePattern:'C'},7),
    ['house',32,4,'brick','C']);
  assert.deepEqual(model({id:'tower',seed:76,residentialLevel:3,towerDesign:'marina',towerPattern:'D'},7),
    ['tower',76,3,'marina','D']);
  assert.deepEqual(model({id:'future_home',seed:52,residentialLevel:5,smartHomeDesign:'ring',smartHomePattern:'E'},7),
    ['future_home',52,5,'ring','E']);
  assert.deepEqual(model({id:'future_home',residentialLevel:0,smartHomeDesign:'garden'},7),
    ['future_home',8,0,'garden',undefined]);
  assert.deepEqual(model({id:'eco_tower',residentialLevel:5,ecoTowerDesign:'wind'},7),
    ['eco_tower',8,5,'wind',undefined]);
  assert.deepEqual(model({id:'mega_tower'},7),['mega_tower',8,1,undefined,undefined]);
});

test('a move rechecks the destination on confirmation and cannot commit mid-drag',()=>{
  const item={id:'factory',seed:22},site={id:item.id},calls=[];
  const previewGesture={grabbed:true};
  let valid=true;
  const {confirmBuildingPlacement:confirm}=setup({
    state:{grid:[item],selected:'move',moveSource:0},facilityMove:{source:0,site},placementIndex:5,
    placementBuildingId:item.id,previewGesture,checkMoveDestination:()=>({valid}),toast(){},
    updatePlacementPreview:i=>calls.push(i),clearPlacementPreview:()=>calls.push('clear'),
    moveBuildingTo:(...args)=>calls.push(args)
  });
  confirm();
  assert.deepEqual(calls,[]);
  previewGesture.grabbed=false;
  valid=false;
  confirm();
  assert.deepEqual(calls,[5]);
  valid=true;
  confirm();
  assert.deepEqual(calls,[5,'clear',[0,5,item,site]]);
});
